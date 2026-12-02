package com.lumidren.frostride.shell

import android.content.Context

/**
 * Where the app finds its server.
 *
 * A release build (https) always uses the address it was built with. A test build (plain
 * http, for a development PC running `npm run phone`) also takes the address that command
 * prints, typed in on the app's connection screen and remembered. The PC's Wi-Fi address
 * changes from network to network, and without this a test build was stuck on the address
 * of the day it was built. Only private Wi-Fi addresses are accepted, as at build time.
 */
object ServerAddress {
    private const val PREFS = "server"
    private const val KEY = "url"
    private const val DEFAULT_PORT = 8787
    private val PRIVATE = Regex("^(10\\.\\d+|192\\.168|172\\.(1[6-9]|2\\d|3[01]))\\.\\d+\\.\\d+$")

    fun isTestBuild(builtIn: String) = builtIn.startsWith("http://")

    /** The address to use now. */
    fun current(c: Context, builtIn: String): String {
        if (!isTestBuild(builtIn)) return builtIn
        val saved = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
        return saved?.let(::parse) ?: builtIn
    }

    /** "192.168.1.12", "192.168.1.12:8787" or "http://192.168.1.12:8787/" becomes http://192.168.1.12:8787; anything else null. */
    fun parse(input: String): String? {
        val s = input.trim().removePrefix("http://").trimEnd('/')
        val host = s.substringBefore(':')
        val port = if (':' in s) s.substringAfter(':').toIntOrNull() ?: return null else DEFAULT_PORT
        if (!PRIVATE.matches(host) || port !in 1..65535) return null
        return "http://$host:$port"
    }

    fun save(c: Context, url: String) {
        c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, url).apply()
    }
}
