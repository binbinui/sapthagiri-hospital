package com.sapthagiri.hospital.ui

import androidx.compose.runtime.Composable

/**
 * Routes the system back gesture to [onBack] while [enabled].
 *
 * Android has a back button and a back gesture, so an open assistant sheet
 * closes instead of the whole app leaving; the desktop and iOS builds have no
 * system back, so they do nothing.
 */
@Composable
expect fun OnBackPressed(enabled: Boolean, onBack: () -> Unit)
