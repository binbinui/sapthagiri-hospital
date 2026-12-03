package com.sapthagiri.hospital.ui

import androidx.compose.runtime.Composable
import platform.Foundation.NSURL
import platform.UIKit.UIApplication

/** iOS: the system opens the link in Maps, Phone, Mail or the browser. */
@Composable
actual fun rememberLinkOpener(): (String) -> Unit = { url ->
    val target = NSURL.URLWithString(url)
    if (target != null) {
        UIApplication.sharedApplication.openURL(target)
    }
}
