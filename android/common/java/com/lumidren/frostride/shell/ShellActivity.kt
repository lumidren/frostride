package com.lumidren.frostride.shell

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.location.Location
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.text.InputType
import android.view.Gravity
import android.view.inputmethod.EditorInfo
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import org.json.JSONObject

/**
 * The app: the Frostride page from the server in a WebView, plus what a browser tab cannot do
 * on its own here: the camera for photos, the phone's own location, the dialer for calls,
 * links to other sites in the browser, a back button that knows the app, and a plain screen
 * when there is no connection. Each app sets its address in a subclass.
 */
abstract class ShellActivity : Activity() {
    /** The server origin the app was built with, like https://frostride.example (no path). */
    protected abstract val builtInServerUrl: String

    /** The server origin in use: the built-in one, or for a test build the one typed in. */
    protected val serverUrl get() = ServerAddress.current(this, builtInServerUrl)
    private val testBuild get() = ServerAddress.isTestBuild(builtInServerUrl)

    /** Where this app lives on the server, like /driver/. */
    protected abstract val startPath: String

    /** Lets Chrome's inspector attach to the page; debug builds only. */
    protected abstract val debuggable: Boolean

    protected lateinit var web: WebView
    private lateinit var offline: View
    private lateinit var loading: View
    private lateinit var retryButton: Button
    private lateinit var offlineTitle: TextView
    private lateinit var offlineBody: TextView
    private var addressField: EditText? = null
    private var pageFailed = false

    // A server that does not answer at all (a PC that is off, an address on another Wi-Fi)
    // can keep the page loading for minutes. After this long the app says so instead.
    private val ui = Handler(Looper.getMainLooper())
    private var loadingMain = false
    private val giveUp = Runnable {
        if (loadingMain) {
            showOffline()
            web.stopLoading()
        }
    }
    private var chooser: ValueCallback<Array<Uri>>? = null
    private var photo: Uri? = null
    private val waitingForLocation = mutableListOf<(Boolean) -> Unit>()

    protected val home get() = serverUrl + startPath
    private val server get() = Uri.parse(serverUrl)

    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        web = WebView(this)
        offline = offlineView()
        offline.visibility = View.GONE
        loading = loadingView()
        setContentView(
            FrameLayout(this).apply {
                layoutDirection = Lang.direction(this@ShellActivity)
                addView(web, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
                addView(loading, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
                addView(offline, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            },
        )
        setUp()
        PhotoProvider.clean(this)
        // The screens need a WebView from 2023 or later. An older one loads the page and then
        // cannot run it, which looks like a white page: say what to update instead.
        val engine = WebView.getCurrentWebViewPackage()
        val major = engine?.versionName?.substringBefore('.')?.toIntOrNull()
        if (engine != null && major != null && major < MIN_WEBVIEW) {
            showWebViewTooOld(engine.packageName, engine.versionName ?: "$major")
            return
        }
        web.loadUrl(home)
    }

    private fun showWebViewTooOld(pkg: String, version: String) {
        loading.visibility = View.GONE
        offlineTitle.text = tr("Update Android System WebView", "حدّث Android System WebView")
        offlineBody.text = tr(
            "Frostride shows its screens with a part of Android called Android System WebView. " +
                "This phone has version $version, and Frostride needs $MIN_WEBVIEW or newer. Update it in Google Play, then open Frostride again.",
            "فروست رايد بتعرض شاشاتها بجزء من أندرويد اسمه Android System WebView. " +
                "الموبايل ده عليه نسخة $version، وفروست رايد محتاجة $MIN_WEBVIEW أو أحدث. حدّثه من Google Play، وبعدين افتح فروست رايد تاني.",
        )
        addressField?.visibility = View.GONE
        retryButton.text = tr("Open Google Play", "افتح Google Play")
        retryButton.setOnClickListener {
            val store = Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=$pkg"))
            try {
                startActivity(store)
            } catch (_: ActivityNotFoundException) {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=$pkg")))
            }
        }
        offline.visibility = View.VISIBLE
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
    }

    override fun onPause() {
        web.onPause()
        // Keeps the sign-in for the next launch.
        CookieManager.getInstance().flush()
        super.onPause()
    }

    override fun onDestroy() {
        ui.removeCallbacks(giveUp)
        web.destroy()
        super.onDestroy()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setUp() {
        WebView.setWebContentsDebuggingEnabled(debuggable)
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false)
        with(web.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            setGeolocationEnabled(true)
            allowFileAccess = false
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            userAgentString = "$userAgentString FrostrideApp/${appVersion()}"
        }
        web.addJavascriptInterface(bridge(), "FrostrideShell")
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = leave(request.url)

            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                pageFailed = false
                loadingMain = true
                ui.removeCallbacks(giveUp)
                ui.postDelayed(giveUp, LOAD_TIMEOUT_MS)
            }

            override fun onPageFinished(view: WebView, url: String?) {
                loadingMain = false
                ui.removeCallbacks(giveUp)
                resetRetryButton()
                if (!pageFailed) {
                    offline.visibility = View.GONE
                    loading.visibility = View.GONE
                }
            }

            // Called for screen changes inside the page too (#/earnings and the like).
            override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                if (url != null) onRouteChanged(url)
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) showOffline()
            }

            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                if (request.isForMainFrame && response.statusCode >= 500) showOffline()
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onGeolocationPermissionsShowPrompt(origin: String, callback: GeolocationPermissions.Callback) {
                if (!onServer(Uri.parse(origin))) return callback.invoke(origin, false, false)
                withLocationPermission { ok -> callback.invoke(origin, ok, false) }
            }

            override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>, params: FileChooserParams) =
                choosePhoto(callback, params.isCaptureEnabled)
        }
    }

    protected fun onServer(uri: Uri?) =
        uri != null && uri.scheme == server.scheme && uri.host == server.host && uri.port == server.port

    /** True when a link leaves the app: phone numbers go to the dialer, other sites to the browser. */
    private fun leave(uri: Uri): Boolean {
        if (onServer(uri)) return false
        val intent = when (uri.scheme?.lowercase()) {
            "tel" -> Intent(Intent.ACTION_DIAL, uri)
            "mailto", "sms", "smsto" -> Intent(Intent.ACTION_SENDTO, uri)
            "http", "https" -> Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE)
            // Nothing else leaves: intent:, javascript:, file: and other apps' own schemes
            // could open screens of other apps that were never meant to be opened by a link.
            else -> return true
        }
        try {
            startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            toast(tr("No app on this phone can open that.", "مفيش تطبيق على الموبايل ده يقدر يفتح ده."))
        }
        return true
    }

    // ------------------------------------------------------------------ no connection

    private fun showOffline() {
        pageFailed = true
        loadingMain = false
        ui.removeCallbacks(giveUp)
        if (testBuild) {
            offlineTitle.text = tr("Can't reach the test server", "مش قادرين نوصل لسيرفر التجربة")
            offlineBody.text = tr(
                "This test app opens Frostride on a PC on your Wi-Fi, at the address below. " +
                    "On that PC, run npm run phone. It shows the address to use here.",
                "نسخة التجربة دي بتفتح فروست رايد من كمبيوتر على نفس الواي فاي، على العنوان اللي تحت. " +
                    "على الكمبيوتر ده شغّل npm run phone، وهيظهر لك العنوان اللي تكتبه هنا.",
            )
            addressField?.setText(serverUrl)
        }
        loading.visibility = View.GONE
        offline.visibility = View.VISIBLE
        resetRetryButton()
    }

    private fun resetRetryButton() {
        retryButton.isEnabled = true
        retryButton.text = if (testBuild) tr("Connect", "اتصل") else tr("Try again", "جرّب تاني")
    }

    /** Try again; in a test build, first take the address typed in. */
    private fun retry() {
        addressField?.let { field ->
            val url = ServerAddress.parse(field.text.toString())
            if (url == null) {
                field.error = tr("Type the address npm run phone shows, like 192.168.1.12:8787", "اكتب العنوان اللي بيظهره npm run phone، زي 192.168.1.12:8787")
                return
            }
            ServerAddress.save(this, url)
        }
        retryButton.isEnabled = false
        retryButton.text = tr("Connecting…", "بنتصل…")
        offline.visibility = View.GONE
        loading.visibility = View.VISIBLE
        val url = web.url
        if (url != null && onServer(Uri.parse(url))) web.reload() else web.loadUrl(home)
    }

    /** What shows while the first page loads, instead of a blank white screen. */
    private fun loadingView(): View {
        val dp = resources.displayMetrics.density
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.WHITE)
            isClickable = true
            addView(
                TextView(context).apply {
                    text = "Frostride"
                    textSize = 24f
                    setTypeface(typeface, Typeface.BOLD)
                    setTextColor(0xFF0B1F33.toInt())
                    gravity = Gravity.CENTER
                },
                LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT),
            )
            addView(ProgressBar(context).apply { isIndeterminate = true }, LinearLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT).apply { topMargin = (20 * dp).toInt() })
            addView(
                TextView(context).apply {
                    text = tr("Connecting…", "بنتصل…")
                    textSize = 15f
                    setTextColor(0xFF536377.toInt())
                    gravity = Gravity.CENTER
                    setPadding(0, (12 * dp).toInt(), 0, 0)
                },
                LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT),
            )
        }
    }

    private fun offlineView(): View {
        val dp = resources.displayMetrics.density
        offlineTitle = TextView(this).apply {
            text = tr("No connection", "مفيش اتصال")
            textSize = 22f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(0xFF0B1F33.toInt())
            gravity = Gravity.CENTER
        }
        offlineBody = TextView(this).apply {
            text = tr("Check that mobile data or Wi-Fi is on, then try again.", "اتأكد إن الداتا أو الواي فاي شغالين، وجرّب تاني.")
            textSize = 16f
            setTextColor(0xFF536377.toInt())
            gravity = Gravity.CENTER
            setPadding(0, (8 * dp).toInt(), 0, (24 * dp).toInt())
        }
        retryButton = Button(this).apply {
            text = tr("Try again", "جرّب تاني")
            isAllCaps = false
            textSize = 16f
            setTextColor(Color.WHITE)
            stateListAnimator = null
            background = GradientDrawable().apply {
                setColor(0xFF1565C0.toInt())
                cornerRadius = 12 * dp
            }
            setPadding((32 * dp).toInt(), 0, (32 * dp).toInt(), 0)
            setOnClickListener { retry() }
        }
        if (testBuild) {
            addressField = EditText(this).apply {
                setText(serverUrl)
                hint = "192.168.1.12:8787"
                // An address reads left to right in either language.
                textDirection = View.TEXT_DIRECTION_LTR
                isSingleLine = true
                inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
                imeOptions = EditorInfo.IME_ACTION_GO
                gravity = Gravity.CENTER
                setOnEditorActionListener { _, action, _ ->
                    if (action == EditorInfo.IME_ACTION_GO) retry()
                    action == EditorInfo.IME_ACTION_GO
                }
            }
        }
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.WHITE)
            isClickable = true
            val pad = (32 * dp).toInt()
            setPadding(pad, pad, pad, pad)
            addView(offlineTitle, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
            addView(offlineBody, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
            addressField?.let { addView(it, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT).apply { bottomMargin = (16 * dp).toInt() }) }
            addView(retryButton, LinearLayout.LayoutParams(WRAP_CONTENT, (48 * dp).toInt()))
        }
    }

    // ------------------------------------------------------------------ back button

    /**
     * Back closes an open sheet or dialog first, then goes back in the app. It quits only from
     * a home tab, the screen the app opens on.
     */
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (offline.visibility == View.VISIBLE || !onServer(web.url?.let(Uri::parse))) {
            @Suppress("DEPRECATION")
            super.onBackPressed()
            return
        }
        web.evaluateJavascript(BACK) { result ->
            when (result?.trim('"')) {
                "closed" -> Unit
                "home" -> finish()
                else -> if (web.canGoBack()) web.goBack() else web.loadUrl(home)
            }
        }
    }

    // ------------------------------------------------------------------ photos

    private fun choosePhoto(callback: ValueCallback<Array<Uri>>, cameraOnly: Boolean): Boolean {
        chooser?.onReceiveValue(null)
        chooser = callback
        val target = PhotoProvider.newPhoto(this)
        photo = target
        val camera = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
            .putExtra(MediaStore.EXTRA_OUTPUT, target)
            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
        val pick = Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*")
        val intent = if (cameraOnly) camera else Intent.createChooser(pick, tr("Add a photo", "ضيف صورة")).putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(camera))
        try {
            startActivityForResult(intent, REQ_PHOTO)
        } catch (_: ActivityNotFoundException) {
            // No camera app: let them pick a photo instead.
            try {
                startActivityForResult(pick, REQ_PHOTO)
            } catch (_: ActivityNotFoundException) {
                chooser = null
                callback.onReceiveValue(null)
                toast(tr("No camera or photo app on this phone.", "مفيش كاميرا أو تطبيق صور على الموبايل ده."))
            }
        }
        return true
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != REQ_PHOTO) {
            @Suppress("DEPRECATION")
            super.onActivityResult(requestCode, resultCode, data)
            return
        }
        val callback = chooser ?: return
        chooser = null
        // Only content:// from the picker: a file:// address could point into this app's own
        // files (its cookies, for one).
        val picked = data?.data?.takeIf { it.scheme == "content" }
        val taken = photo
        val result = when {
            resultCode != RESULT_OK -> null
            picked != null -> arrayOf(picked)
            taken != null && PhotoProvider.hasContent(this, taken) -> arrayOf(taken)
            else -> null
        }
        callback.onReceiveValue(result)
    }

    // ------------------------------------------------------------------ location

    protected fun hasLocation() =
        checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
            checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    /**
     * Asks once, however many callers wait: Android cancels a second request while the first
     * dialog is open, which would read as a refusal.
     */
    protected fun withLocationPermission(then: (Boolean) -> Unit) {
        if (hasLocation()) return then(true)
        waitingForLocation += then
        if (waitingForLocation.size == 1) {
            requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), REQ_LOCATION)
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        if (requestCode == REQ_LOCATION) {
            val waiting = waitingForLocation.toList()
            waitingForLocation.clear()
            val ok = hasLocation()
            waiting.forEach { it(ok) }
        } else {
            onPermissionsAnswered(requestCode)
        }
    }

    /** For permissions a subclass asks for. */
    protected open fun onPermissionsAnswered(requestCode: Int) = Unit

    /** The page moved to another screen (a new address or #route). */
    protected open fun onRouteChanged(url: String) = Unit

    /** Hands a position to the page, as a `frostride:fix` event. Only to Frostride's own pages. */
    protected fun sendFix(l: Location) {
        if (!onServer(web.url?.let(Uri::parse))) return
        val detail = JSONObject().put("lat", l.latitude).put("lng", l.longitude).put("accuracy", l.accuracy.toDouble()).put("at", l.time)
        web.evaluateJavascript("window.dispatchEvent(new CustomEvent('frostride:fix',{detail:$detail}))", null)
    }

    /** Tells the page why there is no position: denied, off, mock or timeout. */
    protected fun sendFixError(code: String) {
        if (!onServer(web.url?.let(Uri::parse))) return
        web.evaluateJavascript("window.dispatchEvent(new CustomEvent('frostride:fix-error',{detail:${JSONObject.quote(code)}}))", null)
    }

    // ------------------------------------------------------------------ the page's side

    /** What the pages may ask of the phone. Each call first checks the page is Frostride's own. */
    open inner class Bridge {
        @JavascriptInterface
        fun version(): String = appVersion()

        /** The language the person chose in the pages ('ar' or 'en'), for the app's own screens and notifications. */
        @JavascriptInterface
        fun setLanguage(lang: String) = onPage {
            Lang.set(this@ShellActivity, lang)
            (offline.parent as? View)?.layoutDirection = Lang.direction(this@ShellActivity)
            onLanguage()
        }

        /** One position, answered with a frostride:fix or frostride:fix-error event. */
        @JavascriptInterface
        fun locate() = onPage {
            withLocationPermission { ok ->
                if (ok) Locator.once(this@ShellActivity, ::sendFix, ::sendFixError) else sendFixError("denied")
            }
        }
    }

    protected open fun bridge(): Any = Bridge()

    /** Runs on the main thread, only while the page shown is on the Frostride server. */
    protected fun onPage(block: () -> Unit) = runOnUiThread { if (onServer(web.url?.let(Uri::parse))) block() }

    protected fun toast(text: String) = Toast.makeText(this, text, Toast.LENGTH_LONG).show()

    /** The English or the Arabic text, in the language the person chose (Lang). */
    protected fun tr(en: String, ar: String) = Lang.t(this, en, ar)

    /** After the pages change the language: a subclass updates what it shows outside them. */
    protected open fun onLanguage() = Unit

    private fun appVersion(): String = runCatching { packageManager.getPackageInfo(packageName, 0).versionName }.getOrNull() ?: "?"

    companion object {
        private const val LOAD_TIMEOUT_MS = 12_000L
        // The UI library's oldest supported Chrome; the WebView shares Chrome's version numbers.
        private const val MIN_WEBVIEW = 109
        private const val REQ_PHOTO = 41
        private const val REQ_LOCATION = 42

        /** Closes an open MUI dialog or sheet with Escape, or says whether this is a home tab. */
        private val BACK = """
            (function () {
              var open = document.querySelector('.MuiModal-root:not(.MuiModal-hidden)');
              if (open) {
                var target = open.contains(document.activeElement) ? document.activeElement : open;
                target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
                return 'closed';
              }
              var route = location.hash.replace(/^#/, '');
              return route === '' || route === '/' ? 'home' : route;
            })()
        """.trimIndent()
    }
}
