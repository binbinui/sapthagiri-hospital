package com.sapthagiri.hospital.ui

import androidx.compose.runtime.Composable

/**
 * Opens any `http(s)`, `tel:` or `mailto:` link in whatever app the device uses.
 *
 * The profile card hands over the hospital's directions URL, dial link and mail
 * link through this one door, so each platform decides how to launch them and
 * the shared UI stays platform-free.
 */
@Composable
expect fun rememberLinkOpener(): (String) -> Unit
