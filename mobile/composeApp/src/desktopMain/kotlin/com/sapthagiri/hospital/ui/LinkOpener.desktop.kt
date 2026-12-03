package com.sapthagiri.hospital.ui

import androidx.compose.runtime.Composable
import java.awt.Desktop
import java.net.URI

/** Desktop: hand the link to the default browser or mail client. */
@Composable
actual fun rememberLinkOpener(): (String) -> Unit = { url ->
    if (Desktop.isDesktopSupported()) {
        runCatching { Desktop.getDesktop().browse(URI(url)) }
    }
}
