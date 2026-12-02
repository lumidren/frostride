package com.lumidren.frostride.shipper

import com.lumidren.frostride.shell.ShellActivity

/** Frostride for shippers: book a truck and follow it. */
class ShipperActivity : ShellActivity() {
    override val builtInServerUrl = BuildConfig.SERVER_URL
    override val startPath = "/shipper/"
    override val debuggable = BuildConfig.DEBUG
}
