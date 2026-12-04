package com.lumidren.frostride.driver

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import com.lumidren.frostride.shell.Lang
import org.json.JSONObject
import java.text.NumberFormat
import java.util.Locale

/** The driver's notifications: a quiet one while online, and a ringing one for each new request. */
object Alerts {
    private const val ONLINE = "online"
    private const val REQUESTS = "requests"
    const val ONLINE_ID = 1
    private const val REQUEST_ID = 2
    const val EXTRA_REQUEST = "request"
    private const val BLUE = 0xFF1565C0.toInt()

    /**
     * Opening the app over the lock screen needs this one-time value, which only the
     * request notification carries. The activity is exported (it is the launcher), so
     * without it any app on the phone could show Frostride Driver over the lock screen.
     */
    @Volatile private var lockScreenToken: String? = null

    /** True once for the value the current request notification carries. */
    fun takeLockScreenToken(value: String?): Boolean {
        val expected = lockScreenToken ?: return false
        if (value == null || value != expected) return false
        lockScreenToken = null
        return true
    }

    fun channels(c: Context) {
        val nm = c.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(ONLINE, Lang.t(c, "While you're online", "وإنت متاح"), NotificationManager.IMPORTANCE_LOW).apply {
                description = Lang.t(c, "Shows that Frostride Driver shares your location and listens for loads.", "بيبيّن إن تطبيق السواق بيشارك مكانك ومستني طلبات النقلات.")
                setShowBadge(false)
            },
        )
        nm.createNotificationChannel(
            NotificationChannel(REQUESTS, Lang.t(c, "Load requests", "طلبات النقلات"), NotificationManager.IMPORTANCE_HIGH).apply {
                description = Lang.t(c, "Rings when a load near you is offered to you.", "بيرن لما نقلة قريبة منك تتعرض عليك.")
                setSound(
                    RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build(),
                )
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 600, 400, 600, 400, 600)
                lockscreenVisibility = Notification.VISIBILITY_PRIVATE
            },
        )
    }

    fun online(c: Context, onTrip: Boolean): Notification =
        Notification.Builder(c, ONLINE)
            .setSmallIcon(R.drawable.ic_notify)
            .setColor(BLUE)
            .setContentTitle(if (onTrip) Lang.t(c, "On a trip", "في نقلة") else Lang.t(c, "You're online", "إنت متاح"))
            .setContentText(
                if (onTrip) {
                    Lang.t(c, "Your location is shared with the shipper.", "مكانك ظاهر لصاحب الشحنة.")
                } else {
                    Lang.t(c, "New requests ring, even with the screen off.", "الطلبات الجديدة بترن، حتى والشاشة مقفولة.")
                },
            )
            .setContentIntent(open(c, request = false))
            .setOngoing(true)
            .setShowWhen(false)
            .build()

    /** Rings until the driver opens it or the offer runs out. Full screen when the phone is locked. */
    fun request(c: Context, offer: JSONObject?) {
        val nm = c.getSystemService(NotificationManager::class.java)
        val from = offer?.optJSONObject("pickup")?.optString("name")
        val to = offer?.optJSONObject("dropoff")?.optString("name")
        val route = offer?.let { Lang.t(c, "$from to $to", "من $from لـ$to") }
        val pay = offer?.optLong("pay", -1)?.takeIf { it >= 0 }?.let { NumberFormat.getIntegerInstance(Locale.US).format(it) }
        val km = offer?.optDouble("distanceKm", -1.0)?.takeIf { it >= 0 }?.let { Math.round(it) }
        val detail = listOfNotNull(km?.let { Lang.t(c, "$it km", "$it كم") }, pay?.let { Lang.t(c, "you earn EGP $it", "هتاخد $it جنيه") })
            .joinToString(" · ")
        // How long the offer lasts, from the server's own times: the phone's clock may be wrong.
        val left = offer?.let { it.optLong("expiresAt", 0) - it.optLong("offeredAt", 0) }?.takeIf { it > 0 } ?: 20_000L
        val tap = open(c, request = true)
        val n = Notification.Builder(c, REQUESTS)
            .setSmallIcon(R.drawable.ic_notify)
            .setColor(BLUE)
            .setContentTitle(route ?: Lang.t(c, "New load request", "طلب نقلة جديد"))
            .setContentText(
                if (detail.isNotEmpty()) {
                    Lang.t(c, "$detail. Open to accept.", "$detail. افتح عشان تقبل.")
                } else {
                    Lang.t(c, "Open to see the load and accept it.", "افتح عشان تشوف النقلة وتقبلها.")
                },
            )
            .setCategory(Notification.CATEGORY_CALL)
            .setContentIntent(tap)
            .setFullScreenIntent(tap, true)
            .setAutoCancel(true)
            .setTimeoutAfter(left.coerceIn(5_000L, 60_000L))
            // On the lock screen: no route or pay until the phone is unlocked or the request opened.
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setPublicVersion(
                Notification.Builder(c, REQUESTS)
                    .setSmallIcon(R.drawable.ic_notify)
                    .setColor(BLUE)
                    .setContentTitle(Lang.t(c, "New load request", "طلب نقلة جديد"))
                    .setContentText(Lang.t(c, "Open it to see the load and accept.", "افتحه عشان تشوف النقلة وتقبلها."))
                    .build(),
            )
            .build()
        n.flags = n.flags or Notification.FLAG_INSISTENT
        nm.notify(REQUEST_ID, n)
    }

    fun cancelRequest(c: Context) = c.getSystemService(NotificationManager::class.java).cancel(REQUEST_ID)

    /** A short sound when a request arrives while the app is on screen. */
    fun chime(c: Context) {
        runCatching { RingtoneManager.getRingtone(c, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION))?.play() }
    }

    private fun open(c: Context, request: Boolean): PendingIntent {
        val intent = Intent(c, DriverActivity::class.java)
        if (request) {
            val token = java.util.UUID.randomUUID().toString()
            lockScreenToken = token
            intent.putExtra(EXTRA_REQUEST, token)
        }
        return PendingIntent.getActivity(c, if (request) 2 else 1, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
}
