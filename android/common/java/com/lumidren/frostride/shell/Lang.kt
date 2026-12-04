package com.lumidren.frostride.shell

import android.content.Context
import android.view.View

/**
 * The language of the app's own screens (Connecting, no connection) and of the driver's
 * notifications: the one the person chose in the app's pages, which tell the shell through
 * FrostrideShell.setLanguage. Arabic until then, as the pages are.
 */
object Lang {
    private const val PREFS = "lang"
    private const val KEY = "lang"

    fun arabic(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "ar") == "ar"

    fun set(c: Context, lang: String) {
        if (lang != "ar" && lang != "en") return
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, lang).apply()
    }

    /** The English or the Arabic text, as the app is set. */
    fun t(c: Context, en: String, ar: String) = if (arabic(c)) ar else en

    /** Lays a screen out from the right in Arabic. */
    fun direction(c: Context) = if (arabic(c)) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR
}
