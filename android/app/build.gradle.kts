plugins {
    id("com.android.application")
}

val configuredServerUrl = providers.gradleProperty("LINGJING_SERVER_URL").orElse("").get()
val escapedServerUrl = configuredServerUrl.replace("\\", "\\\\").replace("\"", "\\\"")

android {
    namespace = "com.lingjing.trial"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.lingjing.trial"
        minSdk = 24
        targetSdk = 35
        versionCode = 2
        versionName = "0.2.0-trial"
        buildConfigField("String", "DEFAULT_SERVER_URL", "\"$escapedServerUrl\"")
    }

    buildFeatures {
        buildConfig = true
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
