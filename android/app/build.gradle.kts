plugins {
    id("com.android.application")
}

val configuredServerUrl = providers.gradleProperty("LINGJING_SERVER_URL")
    .orElse("https://lingjing-role-chat.n2zhsh00.chatgpt.site")
    .get()
val escapedServerUrl = configuredServerUrl.replace("\\", "\\\\").replace("\"", "\\\"")

android {
    namespace = "com.lingjing.trial"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.lingjing.trial"
        minSdk = 24
        targetSdk = 35
        versionCode = 3
        versionName = "0.3.0-public-trial"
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
