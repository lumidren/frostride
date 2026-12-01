package com.lumidren.frostride.shell

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper

/**
 * Positions from the phone itself. The pages cannot always ask the browser: a WebView only
 * shares the location with https pages, and dev builds use plain http.
 */
object Locator {
    private val PROVIDERS = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)

    fun enabledProviders(c: Context): List<String> {
        val lm = c.getSystemService(LocationManager::class.java) ?: return emptyList()
        return PROVIDERS.filter { runCatching { lm.isProviderEnabled(it) }.getOrDefault(false) }
    }

    /** A position made up by an app that fakes the location. */
    fun isMock(l: Location): Boolean =
        if (Build.VERSION.SDK_INT >= 31) l.isMock else @Suppress("DEPRECATION") l.isFromMockProvider

    /** One position, for the shipper's "My location". Needs the location permission. */
    @SuppressLint("MissingPermission")
    fun once(c: Context, ok: (Location) -> Unit, fail: (String) -> Unit) {
        val lm = c.getSystemService(LocationManager::class.java) ?: return fail("off")
        val providers = enabledProviders(c)
        if (providers.isEmpty()) return fail("off")
        val recent = providers
            .mapNotNull { runCatching { lm.getLastKnownLocation(it) }.getOrNull() }
            .filter { System.currentTimeMillis() - it.time < 60_000 }
            .minByOrNull { it.accuracy }
        if (recent != null) return ok(recent)

        val main = Handler(Looper.getMainLooper())
        var done = false
        val listeners = mutableListOf<LocationListener>()
        fun finish(l: Location?) {
            if (done) return
            done = true
            listeners.forEach { runCatching { lm.removeUpdates(it) } }
            if (l != null) ok(l) else fail("timeout")
        }
        for (p in providers) {
            if (Build.VERSION.SDK_INT >= 30) {
                lm.getCurrentLocation(p, null, c.mainExecutor) { l -> if (l != null) finish(l) }
            } else {
                val listener = Listener { finish(it) }
                listeners += listener
                @Suppress("DEPRECATION")
                lm.requestSingleUpdate(p, listener, Looper.getMainLooper())
            }
        }
        main.postDelayed({ finish(null) }, 20_000)
    }

    /**
     * A listener with every method written out: before Android 11 the other three have no
     * default, and the system calls them.
     */
    class Listener(
        private val onOff: (Boolean) -> Unit = {},
        private val onFix: (Location) -> Unit,
    ) : LocationListener {
        constructor(onFix: (Location) -> Unit) : this({}, onFix)

        override fun onLocationChanged(location: Location) = onFix(location)
        override fun onProviderEnabled(provider: String) = onOff(true)
        override fun onProviderDisabled(provider: String) = onOff(false)

        @Deprecated("Deprecated in Java")
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
    }
}
