package com.sapthagiri.hospital.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier

/** iOS: the shared UI has no navigation bar or IME inset to avoid here. */
@Composable
actual fun sheetInsetsPadding(): Modifier = Modifier
