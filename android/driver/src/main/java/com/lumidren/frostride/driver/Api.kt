package com.lumidren.frostride.driver

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.webkit.CookieManager
import com.lumidren.frostride.shell.ServerAddress
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * The few server calls the service makes on its own, with the page's sign-in cookie. Call
 * from a background thread.
 */
class Api(private val base: String) {
    companion object {
        /** The server the app uses now: a test build may have been given another address. */
        fun forApp(c: Context) = Api(ServerAddress.current(c, BuildConfig.SERVER_URL))
    }

    /** What the service should do: run while online or on a trip, stop when signed out. */
    data class State(val signedIn: Boolean, val online: Boolean, val onTrip: Boolean) {
        val needed get() = signedIn && (online || onTrip)
    }

    /** Null when the server cannot be reached. */
    fun state(): State? = try {
        val (code, me) = get("/api/driver/me")
        when {
            code == 401 || code == 403 -> State(signedIn = false, online = false, onTrip = false)
            code != 200 || me == null -> null
            else -> {
                val online = me.optJSONObject("me")?.optBoolean("online") == true
                val (tripCode, trip) = get("/api/driver/trip")
                if (tripCode != 200) null else State(signedIn = true, online = online, onTrip = trip?.optJSONObject("trip") != null)
            }
        }
    } catch (_: IOException) {
        null
    }

    fun get(path: String): Pair<Int, JSONObject?> {
        val c = open(path)
        try {
            val code = c.responseCode
            val body = if (code in 200..299) c.inputStream.bufferedReader().use { it.readText() } else null
            return code to body?.let { runCatching { JSONObject(it) }.getOrNull() }
        } finally {
            c.disconnect()
        }
    }

    fun post(path: String, body: JSONObject): Int {
        val c = open(path)
        try {
            c.requestMethod = "POST"
            c.doOutput = true
            c.setRequestProperty("Content-Type", "application/json")
            c.outputStream.use { it.write(body.toString().toByteArray()) }
            return c.responseCode
        } finally {
            c.disconnect()
        }
    }

    fun open(path: String, readTimeoutMs: Int = 15_000): HttpURLConnection {
        val c = URL(base + path).openConnection() as HttpURLConnection
        c.connectTimeout = 10_000
        c.readTimeout = readTimeoutMs
        c.instanceFollowRedirects = false
        c.useCaches = false
        cookie()?.let { c.setRequestProperty("Cookie", it) }
        return c
    }

    /** The driver's session cookie, read on the main thread where the WebView's cookie store lives. */
    private fun cookie(): String? {
        val url = "$base/api/driver/"
        if (Looper.myLooper() == Looper.getMainLooper()) return CookieManager.getInstance().getCookie(url)
        var value: String? = null
        val done = CountDownLatch(1)
        Handler(Looper.getMainLooper()).post {
            value = runCatching { CookieManager.getInstance().getCookie(url) }.getOrNull()
            done.countDown()
        }
        done.await(3, TimeUnit.SECONDS)
        return value
    }
}
