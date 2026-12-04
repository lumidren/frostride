package com.lumidren.frostride.driver

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.webkit.JavascriptInterface
import com.lumidren.frostride.shell.ShellActivity

/** Frostride Driver: get loads near you, drive them, get paid. */
class DriverActivity : ShellActivity() {
    companion object {
        /** True while the app is on screen; then a new request chimes instead of ringing. */
        @Volatile var visible = false
            private set

        private const val REQ_NOTIFY = 51
    }

    override val builtInServerUrl = BuildConfig.SERVER_URL
    override val startPath = "/driver/"
    override val debuggable = BuildConfig.DEBUG

    private val waitingForNotifications = mutableListOf<() -> Unit>()

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        showOverLockScreen(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        showOverLockScreen(intent)
    }

    override fun onResume() {
        super.onResume()
        visible = true
        Alerts.cancelRequest(this)
        DriverService.onFix = ::sendFix
        DriverService.onFixError = ::sendFixError
    }

    override fun onPause() {
        visible = false
        DriverService.onFix = null
        DriverService.onFixError = null
        super.onPause()
    }

    override fun onStop() {
        super.onStop()
        leaveLockScreen()
    }

    /** True while the app shows over the lock screen for a ringing request. */
    private var overLockScreen = false
    private val endLockScreen = Runnable { leaveLockScreen() }

    /**
     * Opened from a ringing request: show it over the lock screen. Only that notification
     * can, only the request screen works there, and only for a minute: the rest of the app
     * (earnings, account, trips) needs the phone unlocked.
     */
    private fun showOverLockScreen(intent: Intent?) {
        if (!Alerts.takeLockScreenToken(intent?.getStringExtra(Alerts.EXTRA_REQUEST))) return
        overLockScreen = true
        setShowWhenLocked(true)
        setTurnScreenOn(true)
        web.removeCallbacks(endLockScreen)
        web.postDelayed(endLockScreen, 60_000)
    }

    override fun onRouteChanged(url: String) {
        if (!overLockScreen) return
        val route = Uri.parse(url).fragment.orEmpty()
        if (route != "" && route != "/") leaveLockScreen()
    }

    /** Back behind the lock screen: what is open shows again once the phone is unlocked. */
    private fun leaveLockScreen() {
        web.removeCallbacks(endLockScreen)
        if (!overLockScreen) return
        overLockScreen = false
        setShowWhenLocked(false)
        setTurnScreenOn(false)
    }

    inner class DriverBridge : Bridge() {
        /**
         * The page says something changed: going online or offline, a trip, signing in or out.
         * The app asks the server whether to run, and only then asks for permissions.
         */
        @JavascriptInterface
        fun check() = onPage { prepare() }
    }

    override fun bridge(): Any = DriverBridge()

    override fun onLanguage() {
        Alerts.channels(this)
        DriverService.relabel(this)
    }

    private fun prepare() {
        DriverService.lastFix?.let(::sendFix)
        DriverService.needed(this) { state ->
            when {
                state == null -> Unit // Server not reachable; the page will ask again.
                !state.needed -> DriverService.stop(this)
                else -> withLocationPermission { ok ->
                    if (!ok) {
                        sendFixError("denied")
                    } else {
                        withNotifications { DriverService.start(this) }
                    }
                }
            }
        }
    }

    /** Requests ring through notifications, so ask once. Going online works either way. */
    private fun withNotifications(then: () -> Unit) {
        if (Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
            return then()
        }
        waitingForNotifications += then
        if (waitingForNotifications.size == 1) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_NOTIFY)
    }

    override fun onPermissionsAnswered(requestCode: Int) {
        if (requestCode != REQ_NOTIFY) return
        val waiting = waitingForNotifications.toList()
        waitingForNotifications.clear()
        waiting.forEach { it() }
    }
}
