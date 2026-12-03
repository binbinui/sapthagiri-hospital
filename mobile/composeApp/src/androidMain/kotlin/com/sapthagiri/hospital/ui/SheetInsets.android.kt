package com.sapthagiri.hospital.ui

import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

/**
 * Android: pad by the larger of the keyboard and the navigation bar. The IME
 * inset is measured from the screen bottom, so stacking both would leave a gap
 * the height of the gesture handle above the keyboard.
 */
@Composable
actual fun sheetInsetsPadding(): Modifier =
    Modifier.windowInsetsPadding(WindowInsets.ime.union(WindowInsets.navigationBars))
