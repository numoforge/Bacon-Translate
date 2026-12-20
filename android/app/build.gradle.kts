plugins {
    id("com.android.application")
}
// Plugin versions come from the root buildscript classpath.

android {
    namespace = "id.bacontranslate.app"
    compileSdk = 37

    defaultConfig {
        applicationId = "id.bacontranslate.app"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
    }

    // Test builds are signed with a local persistent debug key so a newer
    // test APK can install over an older one. Public releases are signed
    // with the maintainer's release keystore, supplied from outside the
    // repository through environment variables (never committed):
    //   BACON_RELEASE_KEYSTORE       path to the release keystore file
    //   BACON_RELEASE_STORE_PASSWORD keystore password
    //   BACON_RELEASE_KEY_ALIAS      key alias (default: bacontranslate)
    //   BACON_RELEASE_KEY_PASSWORD   key password (default: store password)
    // Without those variables, the release build type falls back to the
    // persistent debug key for local testing only; such an APK must not
    // be published as a public release.
    val releaseKeystorePath = System.getenv("BACON_RELEASE_KEYSTORE")
    val releaseStorePassword = System.getenv("BACON_RELEASE_STORE_PASSWORD")
    signingConfigs {
        create("persistentDebug") {
            storeFile = file("persistent-debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
        if (!releaseKeystorePath.isNullOrBlank() && !releaseStorePassword.isNullOrBlank()) {
            create("release") {
                storeFile = file(releaseKeystorePath)
                storePassword = releaseStorePassword
                keyAlias = System.getenv("BACON_RELEASE_KEY_ALIAS") ?: "bacontranslate"
                keyPassword = System.getenv("BACON_RELEASE_KEY_PASSWORD") ?: releaseStorePassword
            }
        }
    }

    buildTypes {
        debug {
            signingConfig = signingConfigs.getByName("persistentDebug")
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfig = signingConfigs.findByName("release")
                ?: signingConfigs.getByName("persistentDebug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    // No AndroidX, no analytics, no ads, no crash reporting, no Firebase.
    // The app is one Activity plus the system WebView. Kotlin stdlib only.
    implementation(kotlin("stdlib"))
}
