package com.sapthagiri.hospital

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.webkit.CookieManager
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView

/** The live hospital app. A tunnel address changes, so the app keeps it editable. */
private const val DEFAULT_SERVER = "https://angle-knives-serves-highest.trycloudflare.com/"

private const val PREFS = "sapthagiri"
private const val KEY_SERVER = "server_url"

/**
 * The installed app is the real hospital workspace, not the bundled sample: it
 * opens the live server, so the same role-based sign-in works here as on the
 * web, and an administrator can change hospital content from the phone.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun LiveSite() {
    val context = LocalContext.current
    val prefs = remember { context.getSharedPreferences(PREFS, 0) }
    var server by remember {
        mutableStateOf(prefs.getString(KEY_SERVER, DEFAULT_SERVER) ?: DEFAULT_SERVER)
    }
    var draft by remember { mutableStateOf(server) }
    var showServer by remember { mutableStateOf(false) }
    var web by remember { mutableStateOf<WebView?>(null) }
    var canGoBack by remember { mutableStateOf(false) }

    // The system back button leaves the site page by page, like a browser.
    BackHandler(enabled = canGoBack) { web?.goBack() }

    MaterialTheme {
        Box(Modifier.fillMaxSize()) {
            AndroidView(
                modifier = Modifier.fillMaxSize().safeDrawingPadding(),
                factory = { ctx ->
                    WebView(ctx).apply {
                        settings.javaScriptEnabled = true
                        settings.domStorageEnabled = true
                        settings.loadWithOverviewMode = true
                        settings.useWideViewPort = true
                        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                        CookieManager.getInstance().setAcceptCookie(true)
                        CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
                        webViewClient = object : WebViewClient() {
                            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                                canGoBack = view?.canGoBack() == true
                            }

                            override fun onPageFinished(view: WebView?, url: String?) {
                                canGoBack = view?.canGoBack() == true
                            }
                        }
                        loadUrl(server)
                        web = this
                    }
                },
                update = { view ->
                    web = view
                    canGoBack = view.canGoBack()
                },
            )

            TextButton(
                onClick = {
                    draft = server
                    showServer = true
                },
                modifier = Modifier.align(Alignment.TopEnd).padding(top = 8.dp, end = 4.dp),
            ) {
                Text("Server")
            }
        }
    }

    if (showServer) {
        AlertDialog(
            onDismissRequest = { showServer = false },
            title = { Text("Hospital server") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = draft,
                        onValueChange = { draft = it },
                        singleLine = true,
                        label = { Text("Address") },
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "Sign in with your own account — admin, doctor, nurse, front desk, " +
                            "pharmacy or patient. The server address changes when the tunnel restarts.",
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    val typed = draft.trim()
                    val url = if (typed.startsWith("http")) typed else "https://$typed/"
                    server = url
                    prefs.edit().putString(KEY_SERVER, url).apply()
                    showServer = false
                    web?.loadUrl(url)
                }) { Text("Open") }
            },
            dismissButton = {
                TextButton(onClick = { showServer = false }) { Text("Cancel") }
            },
        )
    }
}
