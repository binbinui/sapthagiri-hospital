package com.sapthagiri.hospital.ui.assistant

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import com.sapthagiri.hospital.ui.AppTab
import com.sapthagiri.hospital.ui.Brand
import com.sapthagiri.hospital.ui.OnBackPressed
import com.sapthagiri.hospital.ui.sheetInsetsPadding
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private data class ChatLine(val text: String, val fromUser: Boolean)

/**
 * Bottom sheet style assistant with a floating trigger. Answers come from
 * [AssistantEngine]; a match closes the sheet and switches tab.
 */
@Composable
fun NavigationAssistant(onNavigate: (AppTab) -> Unit) {
    var open by remember { mutableStateOf(false) }
    var input by remember { mutableStateOf("") }
    var thinking by remember { mutableStateOf(false) }
    var lang by remember { mutableStateOf(Lang.EN) }
    var voiceLang by remember { mutableStateOf(Lang.EN) }
    var listening by remember { mutableStateOf(false) }
    var messages by remember { mutableStateOf(listOf<ChatLine>()) }
    val speech = rememberSpeechInput()
    val scope = rememberCoroutineScope()
    val listState = rememberLazyListState()

    // The system back gesture closes the sheet rather than leaving the app.
    OnBackPressed(enabled = open) { open = false }

    LaunchedEffect(open) {
        if (!open) listening = false
        if (open && messages.isEmpty()) {
            messages = listOf(
                ChatLine("Namaskara! Tell me where you want to go and I'll take you there.", fromUser = false),
            )
        }
    }

    LaunchedEffect(messages.size, thinking) {
        if (messages.isNotEmpty()) listState.animateScrollToItem(messages.size - 1)
    }

    fun send(raw: String) {
        val text = raw.trim()
        if (text.isEmpty()) return
        messages = messages + ChatLine(text, fromUser = true)
        input = ""
        thinking = true

        val reply = AssistantEngine.respond(text)
        lang = reply.lang

        scope.launch {
            delay(260)
            val answer = when (reply) {
                is AssistantReply.Navigate ->
                    reply.intent.reply[reply.lang] ?: reply.intent.reply.getValue(Lang.EN)
                is AssistantReply.Message -> reply.text
            }
            messages = messages + ChatLine(answer, fromUser = false)
            thinking = false
            if (reply is AssistantReply.Navigate) {
                delay(750)
                onNavigate(reply.intent.tab)
                open = false
            }
        }
    }

    fun startVoice() {
        if (!speech.available) return
        listening = true
        speech.start(voiceLang.speechTag) { heard ->
            listening = false
            if (heard.isNullOrBlank()) {
                messages = messages + ChatLine(AssistantEngine.voiceFailed(voiceLang), fromUser = false)
            } else {
                send(heard)
            }
        }
    }

    Box(Modifier.fillMaxSize()) {
        FloatingActionButton(
            onClick = { open = !open },
            containerColor = Brand.Mustard,
            contentColor = Color.White,
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(end = 18.dp, bottom = 92.dp),
        ) {
            Icon(Icons.AutoMirrored.Filled.Chat, contentDescription = "Open navigation assistant")
        }

        AnimatedVisibility(
            visible = open,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier.fillMaxSize(),
        ) {
            Box(
                Modifier
                    .fillMaxSize()
                    .background(Color.Black.copy(alpha = 0.32f))
                    .clickable { open = false },
            )
        }

        AnimatedVisibility(
            visible = open,
            enter = slideInVertically { it / 3 } + fadeIn(),
            exit = slideOutVertically { it / 3 } + fadeOut(),
            modifier = Modifier
                .align(Alignment.BottomCenter)
                // Clear of the larger of the IME and the navigation bar, so the
                // sheet is not floated twice while typing.
                .then(sheetInsetsPadding())
                .padding(horizontal = 12.dp, vertical = 12.dp),
        ) {
            Surface(
                color = Color.White,
                shape = RoundedCornerShape(22.dp),
                shadowElevation = 18.dp,
            ) {
                Column(
                    Modifier
                        .fillMaxWidth()
                        .heightIn(max = 540.dp)
                        .padding(bottom = 12.dp),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Brand.NavyTint)
                            .padding(horizontal = 16.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(30.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(Brand.Navy),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text("✚", color = Color.White, style = MaterialTheme.typography.labelLarge)
                        }
                        Column(Modifier.weight(1f)) {
                            Text(
                                "Sapthagiri assistant",
                                style = MaterialTheme.typography.titleMedium,
                                color = Brand.NavyDeep,
                            )
                            Text(
                                "Guides you inside the app · offline",
                                style = MaterialTheme.typography.labelSmall,
                                color = Brand.Muted,
                            )
                        }
                        Text(
                            "×",
                            style = MaterialTheme.typography.titleLarge,
                            color = Brand.Muted,
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .clickable { open = false }
                                .padding(horizontal = 8.dp),
                        )
                    }

                    LazyColumn(
                        state = listState,
                        modifier = Modifier.weight(1f, fill = false),
                        contentPadding = androidx.compose.foundation.layout.PaddingValues(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        items(messages) { line ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = if (line.fromUser) Arrangement.End else Arrangement.Start,
                            ) {
                                Surface(
                                    color = if (line.fromUser) Brand.Navy else Brand.Background,
                                    shape = RoundedCornerShape(14.dp),
                                    modifier = Modifier.widthIn(max = 280.dp),
                                ) {
                                    Text(
                                        text = line.text,
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = if (line.fromUser) Color.White else Brand.Slate,
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                                    )
                                }
                            }
                        }
                        if (thinking) {
                            item {
                                Text(
                                    "…",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = Brand.Muted,
                                    modifier = Modifier.padding(horizontal = 12.dp),
                                )
                            }
                        }
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState())
                            .padding(horizontal = 14.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        listOf("Book an appointment", "My bills", "My medical records").forEach { chip ->
                            Text(
                                text = chip,
                                style = MaterialTheme.typography.labelSmall,
                                color = Brand.Navy,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(999.dp))
                                    .background(Brand.NavyTint)
                                    .clickable { send(chip) }
                                    .padding(horizontal = 10.dp, vertical = 6.dp),
                            )
                        }
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState())
                            .padding(horizontal = 14.dp)
                            .padding(bottom = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            "Speak",
                            style = MaterialTheme.typography.labelSmall,
                            color = Brand.Muted,
                        )
                        Lang.entries.forEach { option ->
                            Text(
                                text = option.label,
                                style = MaterialTheme.typography.labelSmall,
                                color = if (option == voiceLang) Brand.MustardDeep else Brand.Muted,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(999.dp))
                                    .background(
                                        if (option == voiceLang) Brand.MustardTint else Color.White,
                                    )
                                    .clickable {
                                        voiceLang = option
                                        lang = option
                                    }
                                    .padding(horizontal = 8.dp, vertical = 4.dp),
                            )
                        }
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        if (speech.available) {
                            Surface(
                                color = if (listening) Brand.Navy else Brand.NavyTint,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier
                                    .size(48.dp)
                                    .clickable { startVoice() },
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = Icons.Filled.Mic,
                                        contentDescription = if (listening) {
                                            "Stop listening"
                                        } else {
                                            "Speak your question"
                                        },
                                        tint = if (listening) Color.White else Brand.Navy,
                                    )
                                }
                            }
                        }
                        OutlinedTextField(
                            value = input,
                            onValueChange = { input = it },
                            placeholder = {
                                Text(
                                    if (listening) "Listening…" else "Book an appointment / ಬಿಲ್",
                                )
                            },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                            keyboardActions = KeyboardActions(onSend = { send(input) }),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.weight(1f),
                        )
                        Surface(
                            color = Brand.Mustard,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .size(48.dp)
                                .clickable { send(input) },
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(Icons.AutoMirrored.Filled.Send, contentDescription = "Send", tint = Color.White)
                            }
                        }
                    }

                    Text(
                        text = if (lang == Lang.EN) {
                            "English · ಕನ್ನಡ · हिन्दी · తెలుగు · தமிழ்"
                        } else {
                            "Replying in ${lang.label}"
                        },
                        style = MaterialTheme.typography.labelSmall,
                        color = Brand.Muted,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                    )
                }
            }
        }
    }
}
