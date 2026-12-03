package com.sapthagiri.hospital.ui.assistant

import androidx.compose.runtime.Composable

/**
 * iOS would bind SFSpeechRecognizer here (it needs the macOS toolchain to
 * build); until then the mic stays hidden and typing still works.
 */
@Composable
actual fun rememberSpeechInput(): SpeechInput = UnavailableSpeechInput