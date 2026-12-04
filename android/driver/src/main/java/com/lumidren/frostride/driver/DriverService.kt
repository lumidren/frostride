package com.lumidren.frostride.driver

import android.annotation.SuppressLint
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationManager
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import com.lumidren.frostride.shell.Locator
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

/**
 * Runs while the driver is online or on a trip, with a quiet notification. It sends GPS
 * positions and listens for new requests while the screen is off or the app is in the
 * background, which a browser tab cannot do. It stops by itself when the server says the
 * driver is offline with no trip, or signed out.
 *
 * It is started only from the app on screen, after the driver allowed the location, so it
 * needs no "allow all the time" location permission.
 */
class DriverService : Service() {
    companion object {
        private const val ACTION_CHECK = "check"
        private const val ACTION_STOP = "stop"
        private const val ACTION_RELABEL = "relabel"
        private const val SEND_EVERY_MS = 10_000L
        private const val SEND_AFTER_M = 100f

        @Volatile var running = false
            private set

        /** The page on screen, when there is one: it shows the position and GPS problems. */
        @Volatile var onFix: ((Location) -> Unit)? = null
        @Volatile var onFixError: ((String) -> Unit)? = null
        @Volatile var lastFix: Location? = null
            private set

        /** Starts the service, or makes a running one ask the server again. From the app on screen only. */
        fun start(c: Context) {
            c.startForegroundService(Intent(c, DriverService::class.java).setAction(ACTION_CHECK))
        }

        fun stop(c: Context) {
            if (running) c.startService(Intent(c, DriverService::class.java).setAction(ACTION_STOP))
        }

        /** After the driver changes the app's language: the notification and its channels follow. */
        fun relabel(c: Context) {
            if (running) c.startService(Intent(c, DriverService::class.java).setAction(ACTION_RELABEL))
        }

        /** Whether the driver needs the service now; null when the server cannot be reached. */
        fun needed(c: Context, then: (Api.State?) -> Unit) {
            val main = Handler(Looper.getMainLooper())
            val api = Api.forApp(c.applicationContext)
            thread(name = "frostride-state") {
                val state = api.state()
                main.post { then(state) }
            }
        }
    }

    private val main = Handler(Looper.getMainLooper())
    private val api by lazy { Api.forApp(this) }
    private var io: ScheduledExecutorService? = null
    private var stream: HttpURLConnection? = null
    private var onTrip = false
    private var sentAt = 0L
    private var sent: Location? = null
    private var gpsAt = 0L

    private val listener = Locator.Listener(
        onOff = { on -> if (!on && Locator.enabledProviders(this).isEmpty()) onFixError?.invoke("off") },
        onFix = ::onLocation,
    )

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> shutDown()
            ACTION_RELABEL -> if (running) {
                Alerts.channels(this)
                getSystemService(android.app.NotificationManager::class.java).notify(Alerts.ONLINE_ID, Alerts.online(this, onTrip))
            }
            else -> {
                if (!running) begin()
                checkSoon()
            }
        }
        // Not restarted by the system: it may only start from the app on screen.
        return START_NOT_STICKY
    }

    private fun begin() {
        Alerts.channels(this)
        try {
            startForeground(Alerts.ONLINE_ID, Alerts.online(this, onTrip), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        } catch (_: RuntimeException) {
            // Location not allowed, or started from the background: nothing to run.
            stopSelf()
            return
        }
        running = true
        io = Executors.newSingleThreadScheduledExecutor()
        io?.scheduleWithFixedDelay(::check, 60, 60, TimeUnit.SECONDS)
        follow()
        listen()
    }

    // ------------------------------------------------------------------ GPS

    @SuppressLint("MissingPermission")
    private fun follow() {
        val lm = getSystemService(LocationManager::class.java)
        var any = false
        for (p in listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)) {
            if (p !in lm.allProviders) continue
            try {
                lm.requestLocationUpdates(p, 5_000L, 0f, listener, Looper.getMainLooper())
                any = true
            } catch (_: SecurityException) {
                onFixError?.invoke("denied")
            } catch (_: IllegalArgumentException) {
            }
        }
        if (!any || Locator.enabledProviders(this).isEmpty()) onFixError?.invoke("off")
    }

    private fun onLocation(l: Location) {
        // An app that fakes the location could deliver a load from home. Those positions stay here.
        if (Locator.isMock(l)) {
            onFixError?.invoke("mock")
            return
        }
        val now = System.currentTimeMillis()
        // A network position only stands in when GPS has been quiet for 20 s.
        if (l.provider == LocationManager.GPS_PROVIDER) gpsAt = now else if (now - gpsAt < 20_000) return
        lastFix = l
        onFix?.invoke(l)
        val before = sent
        if (before == null || now - sentAt >= SEND_EVERY_MS || before.distanceTo(l) >= SEND_AFTER_M) {
            sentAt = now
            sent = l
            send(l)
        }
    }

    private fun send(l: Location) {
        val body = JSONObject()
            .put("lat", l.latitude)
            .put("lng", l.longitude)
            .put("accuracy", l.accuracy.toDouble())
        if (l.hasBearing()) body.put("heading", l.bearing.toDouble())
        if (l.hasSpeed()) body.put("speed", l.speed.toDouble())
        io?.execute {
            val code = runCatching { api.post("/api/driver/location", body) }.getOrNull()
            if (code == 401) main.post(::shutDown)
        }
    }

    // ------------------------------------------------------------------ live events

    /** The same live stream the page uses: offers ring, other changes make the service ask again. */
    private fun listen() = thread(name = "frostride-events") {
        var wait = 1_000L
        while (running) {
            try {
                val c = api.open("/api/driver/events", readTimeoutMs = 70_000)
                c.setRequestProperty("Accept", "text/event-stream")
                stream = c
                val code = c.responseCode
                if (code == 401 || code == 403) {
                    main.post(::shutDown)
                    break
                }
                if (code != 200) throw IOException("HTTP $code")
                wait = 1_000L
                // Anything missed while disconnected.
                checkSoon()
                var event = "message"
                val data = StringBuilder()
                c.inputStream.bufferedReader().forEachLine { line ->
                    when {
                        line.isEmpty() -> {
                            if (event == "message" && data.isNotEmpty()) onEvent(data.toString())
                            event = "message"
                            data.setLength(0)
                        }
                        line.startsWith("event:") -> event = line.substring(6).trim()
                        line.startsWith("data:") -> data.append(line.substring(5).trim())
                    }
                }
            } catch (_: IOException) {
            } finally {
                stream?.disconnect()
                stream = null
            }
            if (!running) break
            try {
                Thread.sleep(wait)
            } catch (_: InterruptedException) {
                break
            }
            wait = (wait * 2).coerceAtMost(30_000L)
        }
    }

    private fun onEvent(data: String) {
        when (runCatching { JSONObject(data).optString("type") }.getOrDefault("")) {
            "offer" -> ring()
            "me", "trip" -> checkSoon()
        }
    }

    private fun ring() {
        if (DriverActivity.visible) {
            main.post { Alerts.chime(this) }
            return
        }
        io?.execute {
            val offer = runCatching { api.get("/api/driver/offer").second?.optJSONObject("offer") }.getOrNull()
            main.post { if (running) Alerts.request(this, offer) }
        }
    }

    // ------------------------------------------------------------------ keep running or stop

    private fun checkSoon() {
        io?.execute(::check)
    }

    private fun check() {
        val state = api.state() ?: return
        main.post {
            if (!running) return@post
            if (!state.needed) {
                shutDown()
            } else if (state.onTrip != onTrip) {
                onTrip = state.onTrip
                getSystemService(android.app.NotificationManager::class.java).notify(Alerts.ONLINE_ID, Alerts.online(this, onTrip))
            }
        }
    }

    private fun shutDown() {
        if (running) {
            running = false
            runCatching { getSystemService(LocationManager::class.java).removeUpdates(listener) }
            val s = stream
            io?.execute { s?.disconnect() }
            io?.shutdown()
            io = null
            Alerts.cancelRequest(this)
            lastFix = null
        }
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() {
        if (running) shutDown()
        super.onDestroy()
    }
}
