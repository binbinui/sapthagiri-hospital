package com.sapthagiri.hospital.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

/**
 * Pads the assistant sheet clear of the navigation bar and the soft keyboard.
 *
 * Android's IME inset is measured from the screen bottom and already spans the
 * navigation bar, so their union is used: no double padding while typing, and
 * still clear of the gesture handle when the keyboard is closed. Desktop and
 * iOS have no system insets of this kind, so this adds nothing there.
 */
@Composable
expect fun sheetInsetsPadding(): Modifier
