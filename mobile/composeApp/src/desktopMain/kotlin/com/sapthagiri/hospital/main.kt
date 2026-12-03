package com.sapthagiri.hospital

import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Window
import androidx.compose.ui.window.application
import androidx.compose.ui.window.rememberWindowState

/**
 * Desktop target: handy for reviewing the shared UI on a laptop without an
 * emulator. `./gradlew :composeApp:run`.
 */
fun main() = application {
    Window(
        onCloseRequest = ::exitApplication,
        title = "Sapthagiri Patient",
        state = rememberWindowState(size = DpSize(420.dp, 900.dp)),
    ) {
        App()
    }
}
