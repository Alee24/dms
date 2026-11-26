allprojects {
    repositories {
        google()
        mavenCentral()
    }
}

val newBuildDir: Directory =
    rootProject.layout.buildDirectory
        .dir("../../build")
        .get()
rootProject.layout.buildDirectory.value(newBuildDir)

subprojects {
    val newSubprojectBuildDir: Directory = newBuildDir.dir(project.name)
    project.layout.buildDirectory.value(newSubprojectBuildDir)

    // Ensure third-party Flutter plugin Android libraries compile against SDK 36
    // when transitive AndroidX / flutter_plugin_android_lifecycle requires API 36+.
    if (project.name != "app") {
        afterEvaluate {
            if (plugins.hasPlugin("com.android.library")) {
                extensions.findByName("android")?.let { ext ->
                    val setter = ext.javaClass.methods.find {
                        it.name == "setCompileSdk" && it.parameterCount == 1
                    }
                    val vSetter = ext.javaClass.methods.find {
                        it.name == "compileSdkVersion" && it.parameterCount == 1 &&
                            it.parameterTypes[0] == Int::class.javaPrimitiveType
                    }
                    if (setter != null) {
                        setter.invoke(ext, 36)
                    } else {
                        vSetter?.invoke(ext, 36)
                    }
                }
            }
        }
    }
}
subprojects {
    project.evaluationDependsOn(":app")
}

tasks.register<Delete>("clean") {
    delete(rootProject.layout.buildDirectory)
}
