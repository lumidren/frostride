plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val frostrideUrl: String by rootProject.extra
val frostrideVersion: String by rootProject.extra
val frostrideVersionCode: Int by rootProject.extra
val frostrideNetworkConfig: String by rootProject.extra

// The release key comes from the environment, never from git (android/README.md,
// "Release key"). Without it, builds are signed with this PC's debug key, which the
// root build allows only for test builds on a private address.
val releaseKeystore: String? = System.getenv("FROSTRIDE_KEYSTORE")?.takeIf { it.isNotBlank() }

// network_security_config.xml depends on the server address, so it is written at build time.
val generatedRes = layout.buildDirectory.dir("generated/networkConfig")
val writeNetworkConfig = tasks.register("writeNetworkConfig") {
    val out = generatedRes.map { it.file("xml/network_security_config.xml") }
    inputs.property("config", frostrideNetworkConfig)
    outputs.dir(generatedRes)
    doLast {
        val file = out.get().asFile
        file.parentFile.mkdirs()
        file.writeText(frostrideNetworkConfig)
    }
}

android {
    namespace = "com.lumidren.frostride.shipper"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.lumidren.frostride.shipper"
        minSdk = 29
        // 34 keeps the status bar outside the page; 35 would draw the page under it.
        targetSdk = 34
        versionCode = frostrideVersionCode
        versionName = frostrideVersion
        buildConfigField("String", "SERVER_URL", "\"$frostrideUrl\"")
    }

    buildFeatures {
        buildConfig = true
    }

    sourceSets["main"].java.srcDir("../common/java")
    sourceSets["main"].res.srcDirs("../common/res", generatedRes)

    signingConfigs {
        if (releaseKeystore != null) {
            create("release") {
                storeFile = file(releaseKeystore)
                storePassword = System.getenv("FROSTRIDE_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("FROSTRIDE_KEY_ALIAS")?.takeIf { it.isNotBlank() } ?: "frostride"
                keyPassword = System.getenv("FROSTRIDE_KEY_PASSWORD")?.takeIf { it.isNotBlank() } ?: System.getenv("FROSTRIDE_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName(if (releaseKeystore != null) "release" else "debug")
        }
    }
    lint {
        checkReleaseBuilds = false
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

tasks.named("preBuild") {
    dependsOn(writeNetworkConfig)
}
