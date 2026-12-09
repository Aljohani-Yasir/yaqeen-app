plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// GitHub Actions sets GITHUB_RUN_NUMBER, so every cloud build gets a higher version code.
val buildNumber = System.getenv("GITHUB_RUN_NUMBER")?.toIntOrNull() ?: 1

android {
    namespace = "com.yaqeen.rpw"
    compileSdk = 35

    defaultConfig {
        // Version 2 installs as a separate app next to Version 1 (com.yaqeen.rpw).
        applicationId = "com.yaqeen.rpw.v2"
        minSdk = 24
        targetSdk = 34
        versionCode = buildNumber
        versionName = "2.0.$buildNumber"
    }

    // A fixed test key kept in the repo, so a new build installs over the old one.
    // Prototype only: use a private key before any public release.
    signingConfigs {
        getByName("debug") {
            storeFile = file("debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }

    buildTypes {
        getByName("debug") {
            signingConfig = signingConfigs.getByName("debug")
        }
        getByName("release") {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
}
