package com.sapthagiri.hospital.ui

import androidx.activity.compose.BackHandler
import androidx.compose.runtime.Composable

/** Android: the back button and back gesture call [onBack] while [enabled]. */
@Composable
actual fun OnBackPressed(enabled: Boolean, onBack: () -> Unit) {
    BackHandler(enabled = enabled, onBack = onBack)
}
