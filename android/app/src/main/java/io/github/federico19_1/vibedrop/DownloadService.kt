package io.github.federico19_1.vibedrop

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat

/**
 * Keeps the app awake while the queue is working, with the notification Android
 * asks for in exchange. The work itself is done by the Python queue. Every
 * function here runs on the main thread.
 */
class DownloadService : Service() {
    private var wakeLock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?) = null

    @SuppressLint("WakelockTimeout") // released in onDestroy, when the queue is empty
    override fun onCreate() {
        super.onCreate()
        wakeLock = getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "VibeDrop:downloads")
            .apply { acquire() }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // Android wants this call even when the work ended before the service began.
        try {
            ServiceCompat.startForeground(
                this, ID, build(this, title, text, percent),
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC,
            )
            instance = this
        } catch (error: IllegalStateException) {
            Log.w("VibeDrop", "not allowed to keep working in the background", error)
            stopSelf()
        }
        if (!wanted) stop()
        return START_NOT_STICKY
    }

    /** Android 15 and newer: a data-sync service may run for six hours a day. */
    override fun onTimeout(startId: Int, fgsType: Int) = stop()

    override fun onDestroy() {
        if (instance === this) instance = null
        wakeLock?.release()
        wakeLock = null
        super.onDestroy()
    }

    companion object {
        private const val ID = 1
        private const val CHANNEL = "downloads"

        private var instance: DownloadService? = null
        private var wanted = false
        private var title = ""
        private var text = ""
        private var percent = -1

        fun start(context: Context, newTitle: String) {
            wanted = true
            if (instance != null) return
            title = newTitle
            text = ""
            percent = -1
            try {
                ContextCompat.startForegroundService(
                    context, Intent(context, DownloadService::class.java),
                )
            } catch (error: IllegalStateException) {
                // Not allowed from the background: the song still downloads, just without the
                // guarantee that Android lets it finish.
                Log.w("VibeDrop", "no foreground service", error)
            }
        }

        fun show(context: Context, newTitle: String, newText: String, newPercent: Int) {
            title = newTitle
            text = newText
            percent = newPercent
            if (instance == null || !wanted) return
            context.getSystemService(NotificationManager::class.java)
                .notify(ID, build(context, title, text, percent))
        }

        fun stop() {
            wanted = false
            instance?.stopSelf()
            instance = null // so that a start right after this one really starts it again
        }

        private fun build(context: Context, title: String, text: String, percent: Int): Notification {
            context.getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(
                    CHANNEL, context.getString(R.string.channel_downloads),
                    NotificationManager.IMPORTANCE_LOW,
                ),
            )
            val open = PendingIntent.getActivity(
                context, 0, Intent(context, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE,
            )
            return NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_notification)
                .setColor(context.getColor(R.color.sky))
                .setContentTitle(title)
                .setContentText(text)
                .setProgress(100, percent.coerceAtLeast(0), percent < 0)
                .setContentIntent(open)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
                .build()
        }
    }
}
