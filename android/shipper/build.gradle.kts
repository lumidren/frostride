plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val frostrideUrl: String by rootProject.extra
val frostrideNetworkConfig: String by rootProject.extra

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
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "SERVER_URL", "\"$frostrideUrl\"")
    }

    buildFeatures {
        buildConfig = true
    }

    sourceSets["main"].java.srcDir("../common/java")
    sourceSets["main"].res.srcDirs("../common/res", generatedRes)

    buildTypes {
        // Signed with this PC's debug key so the APK installs straight away. See android/README.md
        // for making a release key before the apps go to Google Play or to many phones.
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("debug")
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
