package io.github.federico19_1.vibedrop

import android.app.Application
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.ContentUris
import android.content.ContentValues
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.DocumentsContract
import android.provider.MediaStore
import android.util.Log
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException

/** What the Python side (vibedrop_android/phone.py) asks of Android. Called from any thread. */
object Bridge {
    lateinit var app: Application

    private const val TAG = "VibeDrop"
    private const val MP3 = "audio/mpeg"
    const val STORAGE = "com.android.externalstorage.documents"
    private val FOLDER = "${Environment.DIRECTORY_MUSIC}/VibeDrop"
    private val main = Handler(Looper.getMainLooper())

    // ------------------------------------------------------------------- songs

    /** Copies a finished MP3 to the Music folder, or to the folder chosen by the user. */
    @JvmStatic
    fun saveSong(path: String, name: String, folder: String): String {
        val source = File(path)
        val uri = if (folder.isEmpty()) saveToMusic(source, name) else saveToFolder(source, name, folder)
        return uri.toString()
    }

    private fun saveToMusic(source: File, name: String): Uri {
        // Like the PC: downloading a song again replaces the file instead of adding "(1)".
        findInMusic(name)?.let { old ->
            try {
                return old.also { write(source, it) }
            } catch (error: FileNotFoundException) {
                Log.i(TAG, "the old copy is gone, saving a new one", error)
            }
        }
        val resolver = app.contentResolver
        val uri = resolver.insert(music(), ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, name)
            put(MediaStore.MediaColumns.MIME_TYPE, MP3)
            put(MediaStore.MediaColumns.RELATIVE_PATH, FOLDER)
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }) ?: throw IOException("the media library refused the file")
        try {
            write(source, uri)
            resolver.update(
                uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null,
            )
        } catch (error: Exception) {
            resolver.delete(uri, null, null) // never leave half a song behind
            throw error
        }
        return uri
    }

    private fun music(): Uri =
        MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)

    private fun findInMusic(name: String): Uri? = app.contentResolver.query(
        music(),
        arrayOf(MediaStore.MediaColumns._ID),
        "${MediaStore.MediaColumns.DISPLAY_NAME} = ? AND ${MediaStore.MediaColumns.RELATIVE_PATH} = ?",
        arrayOf(name, "$FOLDER/"),
        null,
    )?.use { if (it.moveToFirst()) ContentUris.withAppendedId(music(), it.getLong(0)) else null }

    private fun saveToFolder(source: File, name: String, folder: String): Uri {
        val resolver = app.contentResolver
        val tree = Uri.parse(folder)
        val id = DocumentsContract.getTreeDocumentId(tree)
        val old: Uri?
        try {
            old = resolver.query(
                DocumentsContract.buildChildDocumentsUriUsingTree(tree, id),
                arrayOf(
                    DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                    DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                ),
                null, null, null,
            )!!.use { row ->
                var found: Uri? = null
                while (found == null && row.moveToNext()) {
                    if (row.getString(1) == name) {
                        found = DocumentsContract.buildDocumentUriUsingTree(tree, row.getString(0))
                    }
                }
                found
            }
        } catch (error: Exception) {
            // deleted, unplugged, or the permission was taken back
            throw SecurityException("Permission: the folder is not accessible", error)
        }
        if (old != null) return old.also { write(source, it) }

        val uri = DocumentsContract.createDocument(
            resolver, DocumentsContract.buildDocumentUriUsingTree(tree, id), MP3, name,
        ) ?: throw SecurityException("Permission: the folder is read-only")
        try {
            write(source, uri)
        } catch (error: Exception) {
            runCatching { DocumentsContract.deleteDocument(resolver, uri) }
            throw error
        }
        return uri
    }

    private fun write(source: File, target: Uri) {
        val output = app.contentResolver.openOutputStream(target, "wt")
            ?: throw FileNotFoundException(target.toString())
        output.use { out -> source.inputStream().use { it.copyTo(out, 256 * 1024) } }
    }

    /** Copies a saved song to [path]; false when the user has deleted it meanwhile. */
    @JvmStatic
    fun fetchSong(uri: String, path: String): Boolean = try {
        app.contentResolver.openInputStream(Uri.parse(uri))!!.use { input ->
            File(path).outputStream().use { input.copyTo(it, 256 * 1024) }
        }
        true
    } catch (error: FileNotFoundException) {
        false
    } catch (error: SecurityException) {
        false
    }

    @JvmStatic
    fun songExists(uri: String): Boolean = try {
        app.contentResolver.openFileDescriptor(Uri.parse(uri), "r")!!.close()
        true
    } catch (error: Exception) {
        false
    }

    // -------------------------------------------------------------- other apps

    @JvmStatic
    fun play(uri: String): Boolean = open(
        Intent(Intent.ACTION_VIEW)
            .setDataAndType(Uri.parse(uri), MP3)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION),
    )

    @JvmStatic
    fun openFolder(folder: String): Boolean {
        val place = if (folder.isEmpty()) {
            DocumentsContract.buildDocumentUri(STORAGE, "primary:$FOLDER")
        } else {
            val tree = Uri.parse(folder)
            DocumentsContract.buildDocumentUri(tree.authority, DocumentsContract.getTreeDocumentId(tree))
        }
        val top = DocumentsContract.buildRootUri(STORAGE, "primary")
        return open(
            Intent(Intent.ACTION_VIEW)
                .setDataAndType(place, DocumentsContract.Document.MIME_TYPE_DIR),
        ) || open(
            Intent(Intent.ACTION_VIEW).setDataAndType(top, DocumentsContract.Root.MIME_TYPE_ITEM),
        )
    }

    private fun open(intent: Intent): Boolean = try {
        app.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
    } catch (error: ActivityNotFoundException) {
        false
    } catch (error: SecurityException) {
        Log.w(TAG, "refused: $intent", error)
        false
    }

    /** Opens a web address in the phone's browser. Only http(s) ever gets through. */
    @JvmStatic
    fun openWeb(url: String): Boolean {
        val address = Uri.parse(url)
        if (address.scheme != "https" && address.scheme != "http") return false
        return open(Intent(Intent.ACTION_VIEW, address))
    }

    @JvmStatic
    fun pickFolder() = onWindow { it.pickFolder() }

    @JvmStatic
    fun pickCookies() = onWindow { it.pickCookies() }

    private fun onWindow(action: (MainActivity) -> Unit) {
        main.post { MainActivity.current.get()?.let(action) }
    }

    // --------------------------------------------------------------- clipboard

    @JvmStatic
    fun readClipboard(): String =
        app.getSystemService(ClipboardManager::class.java).primaryClip
            ?.takeIf { it.itemCount > 0 }
            ?.getItemAt(0)?.coerceToText(app)?.toString().orEmpty()

    @JvmStatic
    fun writeClipboard(text: String) {
        app.getSystemService(ClipboardManager::class.java)
            .setPrimaryClip(ClipData.newPlainText("VibeDrop", text))
    }

    // --------------------------------------------------------- background work

    // All three go through the main thread, so a stop can never overtake its start.

    @JvmStatic
    fun workStarted(title: String) {
        main.post {
            DownloadService.start(app, title)
            MainActivity.current.get()?.askNotifications()
        }
    }

    @JvmStatic
    fun workProgress(title: String, text: String, percent: Int) {
        main.post { DownloadService.show(app, title, text, percent) }
    }

    @JvmStatic
    fun workFinished() {
        main.post { DownloadService.stop() }
    }
}
