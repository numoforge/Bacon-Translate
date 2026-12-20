// Legacy buildscript classpath (instead of plugin markers) so the build
// also works fully offline from a warm Gradle cache.
buildscript {
    repositories {
        google()
        mavenCentral()
    }
    dependencies {
        classpath("com.android.tools.build:gradle:9.2.1")
        // AGP 9.2.1 asks for Kotlin 2.2.10; pin the cached 2.3.21.
        classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:2.3.21")
    }
}
