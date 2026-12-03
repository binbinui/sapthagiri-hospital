package com.sapthagiri.hospital.ui.assistant

import androidx.compose.runtime.Composable

/**
 * Voice search for the navigation assistant.
 *
 * Each platform hands the turn to its own recogniser and returns plain text;
 * the text is then matched by [AssistantEngine], the same offline keyword table
 * that typing uses. Nothing is uploaded by the app itself.
 */
interface SpeechInput {
    /** False when the platform has no recogniser (desktop and iOS builds today). */
    val available: Boolean

    /** Opens the platform's speech input; [onResult] gets null if nothing was heard. */
    fun start(langTag: String, onResult: (String?) -> Unit)
}

/** BCP-47 tag handed to the recogniser so regional speech is decoded correctly. */
val Lang.speechTag: String
    get() = when (this) {
        Lang.EN -> "en-IN"
        Lang.KN -> "kn-IN"
        Lang.HI -> "hi-IN"
        Lang.TE -> "te-IN"
        Lang.TA -> "ta-IN"
    }

/** Stand-in for platforms without a recogniser binding: the mic stays hidden. */
object UnavailableSpeechInput : SpeechInput {
    override val available: Boolean = false
    override fun start(langTag: String, onResult: (String?) -> Unit) = Unit
}

@Composable
expect fun rememberSpeechInput(): SpeechInput