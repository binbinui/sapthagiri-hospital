package com.sapthagiri.hospital.ui

import androidx.compose.runtime.Composable

/** iPhone has no system back button, so there is nothing to intercept. */
@Composable
@Suppress("UNUSED_PARAMETER")
actual fun OnBackPressed(enabled: Boolean, onBack: () -> Unit) = Unit
