import java.util.Properties

plugins {
    id("com.android.application")
    id("com.chaquo.python")
}

// The desktop app is the source of truth: its version, its Python, its interface.
val desktop: File = rootDir.parentFile
val versionText = Regex("""__version__\s*=\s*"([^"]+)"""")
    .find(desktop.resolve("app/__init__.py").readText())!!.groupValues[1]
val versionNumber = versionText.split(".").map { it.toInt() }
    .let { (major, minor, patch) -> major * 10_000 + minor * 100 + patch }

// android/signing/signing.properties: storeFile, storePassword, keyAlias, keyPassword.
val signing = Properties().apply {
    val file = rootDir.resolve("signing/signing.properties")
    if (file.isFile) file.inputStream().use { load(it) }
}

android {
    namespace = "io.github.federico19_1.vibedrop"
    compileSdk = 36

    defaultConfig {
        applicationId = "io.github.federico19_1.vibedrop"
        minSdk = 29
        targetSdk = 36
        versionCode = versionNumber
        versionName = versionText
    }

    // Two APKs: Chaquopy ships Python 3.12+ only for 64-bit, and some phones with a
    // 64-bit chip still run a 32-bit Android (Galaxy A13, for one).
    flavorDimensions += "abi"
    productFlavors {
        create("standard") {
            dimension = "abi"
            ndk { abiFilters += listOf("arm64-v8a", "x86_64") }
        }
        create("legacy32") {
            dimension = "abi"
            ndk { abiFilters += listOf("armeabi-v7a") }
        }
    }

    signingConfigs {
        if (signing.containsKey("storeFile")) create("release") {
            storeFile = rootDir.resolve("signing").resolve(signing.getProperty("storeFile"))
            storePassword = signing.getProperty("storePassword")
            keyAlias = signing.getProperty("keyAlias")
            keyPassword = signing.getProperty("keyPassword")
        }
    }

    buildTypes {
        release { signingConfig = signingConfigs.findByName("release") }
    }

    packaging {
        // libffmpeg.so is a program: Android must unpack it, or it cannot be run.
        jniLibs.useLegacyPackaging = true
    }

    androidResources {
        // en is the default; Python and the interface carry their own translations.
        localeFilters += listOf("en", "it", "es")
    }
}

// Only these two folders of the desktop app go in: never its .venv, build or bin.
val desktopSources = tasks.register<Sync>("desktopSources") {
    from(desktop.resolve("app")) { into("app"); include("**/*.py") }
    from(desktop.resolve("ui")) { into("ui") }
    into(layout.buildDirectory.dir("desktop"))
}

chaquopy {
    defaultConfig {
        version = "3.14"
        pip { install("-r", "requirements.txt") }
    }
    productFlavors {
        getByName("legacy32") { version = "3.11" }
    }
    sourceSets {
        getByName("main") { srcDir("build/desktop") }
    }
}
// Chaquopy takes a plain path above, so the order has to be spelled out.
tasks.matching { it.name.startsWith("merge") && it.name.endsWith("PythonSources") }
    .configureEach { dependsOn(desktopSources) }

dependencies {
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.activity:activity-ktx:1.11.0")
    implementation("androidx.core:core-splashscreen:1.0.1")
}

// Fail early and clearly instead of shipping an app that cannot convert anything.
val checkFfmpeg = tasks.register("checkFfmpeg") {
    val files = listOf("arm64-v8a", "armeabi-v7a", "x86_64").map { file("src/main/jniLibs/$it/libffmpeg.so") }
    doLast {
        val missing = files.filterNot { it.isFile }
        if (missing.isNotEmpty()) throw GradleException(
            "FFmpeg is missing (${missing.joinToString()}). Run native/build-ffmpeg.sh first."
        )
    }
}
tasks.named("preBuild") { dependsOn(checkFfmpeg) }

// gradlew apk -> dist/VibeDrop.apk and dist/VibeDrop-32bit.apk, next to the Windows executable
tasks.register<Copy>("apk") {
    dependsOn("assembleRelease")
    from(layout.buildDirectory.file("outputs/apk/standard/release/app-standard-release.apk")) {
        rename { "VibeDrop.apk" }
    }
    from(layout.buildDirectory.file("outputs/apk/legacy32/release/app-legacy32-release.apk")) {
        rename { "VibeDrop-32bit.apk" }
    }
    into(desktop.resolve("dist"))
}
