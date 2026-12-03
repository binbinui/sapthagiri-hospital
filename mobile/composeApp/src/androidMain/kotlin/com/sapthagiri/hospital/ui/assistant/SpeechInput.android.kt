package com.sapthagiri.hospital.ui.assistant

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.speech.RecognizerIntent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext

/**
 * Android voice search.
 *
 * The turn is handed to the device's own recogniser through RecognizerIntent,
 * so this app never records audio itself and needs no microphone permission;
 * regional decoding follows the phone's installed language packs, and
 * EXTRA_LANGUAGE asks for the language the user picked in the sheet.
 */
@Composable
actual fun rememberSpeechInput(): SpeechInput {
    val context = LocalContext.current
    var pending by remember { mutableStateOf<((String?) -> Unit)?>(null) }

    val launcher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult(),
    ) { result ->
        val callback = pending
        pending = null
        val heard = if (result.resultCode == Activity.RESULT_OK) {
            result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
        } else {
            null
        }
        callback?.invoke(heard)
    }

    @Suppress("DEPRECATION")
    val canListen = remember(context) {
        context.packageManager
            .queryIntentActivities(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH), 0)
            .isNotEmpty()
    }

    return remember(canListen, launcher) {
        object : SpeechInput {
            override val available: Boolean = canListen

            override fun start(langTag: String, onResult: (String?) -> Unit) {
                if (!canListen) {
                    onResult(null)
                    return
                }
                pending = onResult
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(
                        RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                        RecognizerIntent.LANGUAGE_MODEL_FREE_FORM,
                    )
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, langTag)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, langTag)
                    putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak your question")
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                }
                try {
                    launcher.launch(intent)
                } catch (error: ActivityNotFoundException) {
                    pending = null
                    onResult(null)
                }
            }
        }
    }
}