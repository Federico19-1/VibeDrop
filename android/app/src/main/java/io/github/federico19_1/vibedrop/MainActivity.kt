package io.github.federico19_1.vibedrop

import android.Manifest
import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.DocumentsContract
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.chaquo.python.Python
import java.lang.ref.WeakReference
import kotlin.concurrent.thread
import org.json.JSONObject

/** One window with one WebView: the interface is the desktop's own, from /ui. */
class MainActivity : ComponentActivity() {
    private lateinit var root: FrameLayout
    private var web: WebView? = null
    private var home: Uri = Uri.EMPTY
    private var shown = false

    private val folderPicker = registerForActivityResult(ActivityResultContracts.OpenDocumentTree()) {
        if (it != null) useFolder(it)
    }
    private val cookiesPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) {
        if (it != null) importCookies(it)
    }
    private val notifications = registerForActivityResult(ActivityResultContracts.RequestPermission()) {}

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen().setKeepOnScreenCondition { !shown }
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false
        current = WeakReference(this)

        root = FrameLayout(this)
        setContentView(root)
        // The page never draws under the bars, the notch or the keyboard.
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val safe = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or
                    WindowInsetsCompat.Type.displayCutout() or
                    WindowInsetsCompat.Type.ime(),
            )
            view.setPadding(safe.left, safe.top, safe.right, safe.bottom)
            WindowInsetsCompat.CONSUMED
        }
        paint(light = getPreferences(MODE_PRIVATE).getBoolean("light", false), dim = false)

        onBackPressedDispatcher.addCallback(this) {
            val page = web
            if (page == null) moveTaskToBack(true)
            // An open sheet closes first; then the app steps aside, still working.
            else page.evaluateJavascript("window.vibedropBack ? window.vibedropBack() : false") {
                if (it != "true") moveTaskToBack(true)
            }
        }

        Engine.whenSettled { state ->
            if (isDestroyed) return@whenSettled
            when (state) {
                is Engine.State.Ready -> open(state.url)
                is Engine.State.Failed -> fail(state.reason)
                Engine.State.Starting -> Unit
            }
        }
    }

    override fun onDestroy() {
        if (current.get() === this) current.clear()
        web?.destroy()
        web = null
        super.onDestroy()
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        // The theme may have changed with the phone's: the page knows, let it say so.
        web?.evaluateJavascript("window.vibedropTheme && window.vibedropTheme()", null)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun open(url: String) {
        home = Uri.parse(url)
        CookieManager.getInstance().setCookie(
            url, "${Engine.COOKIE}=${Engine.secret}; Path=/; HttpOnly; SameSite=Strict",
        )
        val page = WebView(this)
        web = page
        page.setBackgroundColor(0)
        page.overScrollMode = View.OVER_SCROLL_NEVER
        page.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            userAgentString += " VibeDropAndroid/" +
                packageManager.getPackageInfo(packageName, 0).versionName
        }
        page.addJavascriptInterface(Page(), "VibeDropPhone")
        page.webViewClient = Client()
        root.addView(page, MATCH_PARENT, MATCH_PARENT)
        page.loadUrl(url)
    }

    private fun fail(reason: String) {
        shown = true
        val margin = (24 * resources.displayMetrics.density).toInt()
        root.addView(TextView(this).apply {
            text = getString(R.string.start_failed) + "\n\n" + reason
            setTextColor(0xFFE9EDF3.toInt())
            setTextIsSelectable(true)
            setPadding(margin, margin, margin, margin)
        })
    }

    /** The colour behind the status and navigation bars follows the page. */
    private fun paint(light: Boolean, dim: Boolean) {
        val colour = when {
            light -> if (dim) R.color.day_dim else R.color.day
            else -> if (dim) R.color.night_dim else R.color.night
        }
        root.setBackgroundColor(getColor(colour))
        WindowCompat.getInsetsController(window, root).apply {
            isAppearanceLightStatusBars = light
            isAppearanceLightNavigationBars = light
        }
    }

    /** What the page may ask this window for; everything else goes through the server. */
    private inner class Page {
        @JavascriptInterface
        fun theme(light: Boolean, dim: Boolean) = runOnUiThread {
            paint(light, dim)
            getPreferences(MODE_PRIVATE).edit().putBoolean("light", light).apply()
        }

        @JavascriptInterface
        fun ready() = runOnUiThread { shown = true }

        /** The one address the page cannot reach on its own: an outside web page. */
        @JavascriptInterface
        fun openLink(url: String) {
            thread { Bridge.openWeb(url) }
        }
    }

    private inner class Client : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            val url = request.url
            // The built-in browser shows YouTube inside a frame: only the page
            // itself may ever be handed to another app.
            if (!request.isForMainFrame) return false
            if (url.scheme == home.scheme && url.authority == home.authority) return false
            try {
                startActivity(Intent(Intent.ACTION_VIEW, url))
            } catch (_: ActivityNotFoundException) {
            }
            return true
        }

        override fun onPageFinished(view: WebView, url: String) {
            shown = true
        }

        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            // Android reclaimed the page's memory: start a new one, the queue is safe in Engine.
            web = null
            root.removeView(view)
            view.destroy()
            open(home.toString())
            return true
        }
    }

    // ---------------------------------------------------------- asked by Bridge

    fun askNotifications() {
        val permission = Manifest.permission.POST_NOTIFICATIONS
        if (Build.VERSION.SDK_INT >= 33 && !asked &&
            checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED
        ) {
            asked = true
            notifications.launch(permission)
        }
    }

    fun pickFolder() = launchPicker {
        folderPicker.launch(DocumentsContract.buildDocumentUri(Bridge.STORAGE, "primary:Music"))
    }

    fun pickCookies() = launchPicker { cookiesPicker.launch(arrayOf("*/*")) }

    private fun launchPicker(launch: () -> Unit) {
        try {
            launch()
        } catch (_: ActivityNotFoundException) {
            // a phone without the system file picker: nothing to choose from
        }
    }

    private fun useFolder(tree: Uri) {
        contentResolver.takePersistableUriPermission(
            tree,
            Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION,
        )
        // "primary:Music/VibeDrop" on the phone, "1A2B-3C4D:Music" on a memory card
        val id = DocumentsContract.getTreeDocumentId(tree)
        val path = id.substringAfter(':').trim('/')
        val label = when {
            id.startsWith("primary:") -> path.ifEmpty { Build.MODEL }
            id.contains(':') -> "SD/$path".trim('/')
            else -> id
        }
        thread { python("settings").callAttr("set_folder", tree.toString(), label) }
    }

    private fun importCookies(file: Uri) = thread {
        val text = try {
            contentResolver.openInputStream(file)?.use { stream ->
                String(stream.readNBytesCompat(1_000_000))
            }.orEmpty()
        } catch (_: Exception) {
            ""
        }
        val message = python("settings").callAttr("import_cookies", text).toString()
        runOnUiThread {
            web?.evaluateJavascript(
                "window.vibedropMessage && window.vibedropMessage(${JSONObject.quote(message)})", null,
            )
        }
    }

    private fun python(module: String) = Python.getInstance().getModule("vibedrop_android.$module")

    companion object {
        var current = WeakReference<MainActivity>(null)
            private set
        private var asked = false
    }
}

/** At most [limit] bytes: InputStream.readNBytes needs a newer Android. */
private fun java.io.InputStream.readNBytesCompat(limit: Int): ByteArray {
    val out = java.io.ByteArrayOutputStream()
    val buffer = ByteArray(16 * 1024)
    while (out.size() < limit) {
        val count = read(buffer, 0, minOf(buffer.size, limit - out.size()))
        if (count < 0) break
        out.write(buffer, 0, count)
    }
    return out.toByteArray()
}
