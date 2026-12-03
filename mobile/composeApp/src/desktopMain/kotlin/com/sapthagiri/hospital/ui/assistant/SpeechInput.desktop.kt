package com.sapthagiri.hospital.ui.assistant

import androidx.compose.runtime.Composable

/** The desktop build has no bundled recogniser, so the mic stays hidden. */
@Composable
actual fun rememberSpeechInput(): SpeechInput = UnavailableSpeechInput