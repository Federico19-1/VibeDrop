package io.github.federico19_1.vibedrop

import android.app.Application

class VibeDropApp : Application() {
    override fun onCreate() {
        super.onCreate()
        Bridge.app = this
        Engine.start(this)
    }
}
