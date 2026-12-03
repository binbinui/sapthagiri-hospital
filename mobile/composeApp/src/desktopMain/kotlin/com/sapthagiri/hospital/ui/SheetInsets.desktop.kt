package com.sapthagiri.hospital.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

/** Desktop: windows have no navigation bar or IME inset to avoid. */
@Composable
actual fun sheetInsetsPadding(): Modifier = Modifier
