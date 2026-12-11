package io.github.federico19_1.vibedrop

import android.app.Application
import android.os.Handler
import android.os.Looper
import android.util.Log
import com.chaquo.python.Python
import com.chaquo.python.android.AndroidPlatform
import java.security.SecureRandom
import kotlin.concurrent.thread

/**
 * The desktop app's Python server, running inside this process.
 *
 * It belongs to the process and not to the window, so closing or rotating the
 * window never interrupts a download.
 */
object Engine {
    sealed interface State {
        data object Starting : State
        data class Ready(val url: String) : State
        data class Failed(val reason: String) : State
    }

    const val COOKIE = "vibedrop"

    /** Proves to the server that a request comes from this app. New at every launch. */
    val secret: String = ByteArray(32).also { SecureRandom().nextBytes(it) }
        .joinToString("") { "%02x".format(it) }

    private val main = Handler(Looper.getMainLooper())
    private val waiting = mutableListOf<(State) -> Unit>()
    private var state: State = State.Starting

    fun start(app: Application) {
        thread(name = "python-start") {
            val result = try {
                if (!Python.isStarted()) Python.start(AndroidPlatform(app))
                val url = Python.getInstance().getModule("vibedrop_android.main").callAttr(
                    "start",
                    app.filesDir.path,
                    app.cacheDir.path,
                    app.applicationInfo.nativeLibraryDir,
                    secret,
                ).toString()
                State.Ready(url)
            } catch (error: Throwable) {
                Log.e("VibeDrop", "start failed", error)
                State.Failed(error.message ?: error.toString())
            }
            main.post {
                state = result
                waiting.forEach { it(result) }
                waiting.clear()
            }
        }
    }

    /** Call [action] on the main thread once the server has started, or failed to. */
    fun whenSettled(action: (State) -> Unit) {
        val now = state
        if (now is State.Starting) waiting += action else action(now)
    }
}
