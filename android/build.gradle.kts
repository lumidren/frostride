plugins {
    id("com.android.application") version "8.7.0" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
}

// The server both apps open, as an origin: https://your-domain, no path.
// -PfrostrideUrl=... wins. Otherwise PUBLIC_URL from the repository's .env is used, the
// address the production server runs on. There is no built-in default on purpose: an app
// pointing at a domain Frostride does not own would hand that domain the drivers' sessions.
fun publicUrlFromEnv(): String? {
    val env = rootDir.resolve("../.env")
    if (!env.isFile) return null
    return env.readLines()
        .map { it.trim() }
        .firstOrNull { it.startsWith("PUBLIC_URL=") }
        ?.substringAfter("=")?.trim()?.trim('"', '\'')
        ?.takeIf { it.isNotEmpty() }
}

// The release version lives in one place: the repository's root package.json
// (docs/RELEASING.md). versionCode follows from it: 1.2.3 is 10203, so every
// release installs over the one before.
val frostrideVersion: String by extra(
    Regex("\"version\"\\s*:\\s*\"(\\d+\\.\\d+\\.\\d+)\"")
        .find(rootDir.resolve("../package.json").readText())?.groupValues?.get(1)
        ?: throw GradleException("No x.y.z version in the repository's package.json."),
)
val frostrideVersionCode: Int by extra(
    frostrideVersion.split('.').map { it.toInt() }.let { (major, minor, patch) -> major * 10_000 + minor * 100 + patch },
)

val frostrideUrl: String by extra(
    run {
        val url = ((findProperty("frostrideUrl") as String?)?.trim()?.takeIf { it.isNotEmpty() } ?: publicUrlFromEnv())
            ?.trimEnd('/')
            ?: throw GradleException(
                "Which server should the apps open? Build with -PfrostrideUrl=https://your-domain, " +
                    "or set PUBLIC_URL in the repository's .env.",
            )
        if (!Regex("^https?://[A-Za-z0-9.-]+(:[0-9]{1,5})?$").matches(url)) {
            throw GradleException("frostrideUrl must be an origin like https://frostride.example or http://192.168.1.20:8787, not \"$url\".")
        }
        // Plain http sends the sign-in cookie in the clear, so it is allowed only for a test
        // server on the local network, never for a public address. Not localhost or 127.x
        // either: on a phone that is any app on the phone itself.
        val host = url.substringAfter("://").substringBefore(":")
        val testHost = Regex("^(10\\.\\d+|192\\.168|172\\.(1[6-9]|2\\d|3[01]))\\.\\d+\\.\\d+$").matches(host)
        if (url.startsWith("http://") && !testHost) {
            throw GradleException("Plain http is only for a test server on a private address (10.x, 172.16-31.x, 192.168.x; the emulator reaches this PC at 10.0.2.2). Use https://$host.")
        }
        url
    },
)

// Plain http is allowed only in a test build (see below); a release build allows none.
val frostrideNetworkConfig: String by extra(
    run {
        val http = frostrideUrl.startsWith("http://")
        // A release build (https) allows no plain http at all. A test build (http) must reach
        // whichever private address `npm run phone` prints on the day, which a list of hosts
        // cannot know ahead, so it allows plain http; the app itself only ever opens private
        // Wi-Fi addresses (ServerAddress.kt), and links to other sites go to the browser.
        buildString {
            appendLine("""<?xml version="1.0" encoding="utf-8"?>""")
            appendLine("<network-security-config>")
            appendLine("""    <base-config cleartextTrafficPermitted="$http" />""")
            appendLine("</network-security-config>")
        }
    },
)

// A production build (https) must be signed with the release key: phones only take
// updates signed with the same key, and this PC's debug key is not one to ship.
gradle.taskGraph.whenReady {
    val releasing = allTasks.any { t -> t.name.endsWith("Release") && (t.name.startsWith("assemble") || t.name.startsWith("bundle") || t.name.startsWith("package")) }
    if (releasing && frostrideUrl.startsWith("https://") && System.getenv("FROSTRIDE_KEYSTORE").isNullOrBlank()) {
        throw GradleException("A release build for $frostrideUrl needs the release key: set FROSTRIDE_KEYSTORE and FROSTRIDE_KEYSTORE_PASSWORD (android/README.md, \"Release key\").")
    }
}
