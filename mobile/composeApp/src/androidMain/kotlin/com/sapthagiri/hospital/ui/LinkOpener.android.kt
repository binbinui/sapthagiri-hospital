package com.sapthagiri.hospital.ui

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import androidx.compose.runtime.Composable
import androidx.compose.ui.platform.LocalContext

/**
 * Android: a plain ACTION_VIEW for every link kind. The system routes `tel:` to
 * the dialer, `mailto:` to the mail app and the directions URL to Google Maps
 * (or the browser), so this app never needs to know which apps are installed.
 */
@Composable
actual fun rememberLinkOpener(): (String) -> Unit {
    val context = LocalContext.current
    return { url ->
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
        // A screen hosted by something other than an Activity (a service or
        // application context) cannot start an Activity without this flag, and
        // startActivity throws instead of opening the phone's app.
        if (context !is Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
            context.startActivity(intent)
        } catch (_: ActivityNotFoundException) {
            // Nothing on this device can handle that link; the text stays readable.
        }
    }
}
