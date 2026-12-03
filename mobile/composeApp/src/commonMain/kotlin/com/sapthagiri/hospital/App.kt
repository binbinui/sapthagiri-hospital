package com.sapthagiri.hospital

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.sapthagiri.hospital.ui.AppTab
import com.sapthagiri.hospital.ui.Brand
import com.sapthagiri.hospital.ui.OnBackPressed
import com.sapthagiri.hospital.ui.SapthagiriTheme
import com.sapthagiri.hospital.ui.assistant.NavigationAssistant
import com.sapthagiri.hospital.ui.components.BrandLogo
import com.sapthagiri.hospital.ui.screens.BillsScreen
import com.sapthagiri.hospital.ui.screens.HomeScreen
import com.sapthagiri.hospital.ui.screens.ProfileScreen
import com.sapthagiri.hospital.ui.screens.RecordsScreen
import com.sapthagiri.hospital.ui.screens.VisitsScreen
import kotlinx.coroutines.launch

/**
 * Sapthagiri patient app — shared Compose Multiplatform UI for Android and iOS.
 * All content comes from SyntheticData; nothing is fetched from a live record.
 */
@Composable
fun App() {
    SapthagiriTheme {
        val snackbar = remember { SnackbarHostState() }
        val scope = rememberCoroutineScope()
        var tab by remember { mutableStateOf(AppTab.Home) }
        val toast: (String) -> Unit = { message -> scope.launch { snackbar.showSnackbar(message) } }

        // Back returns to Home from any other tab; back on Home leaves the app.
        // The assistant's own handler is composed later, so an open sheet closes
        // first and only the next back navigates.
        OnBackPressed(enabled = tab != AppTab.Home) { tab = AppTab.Home }

        Box(Modifier.fillMaxSize()) {
        Scaffold(
            containerColor = MaterialTheme.colorScheme.background,
            snackbarHost = { SnackbarHost(hostState = snackbar) },
            topBar = { BrandBar() },
            bottomBar = {
                NavigationBar(containerColor = Color.White, tonalElevation = 0.dp) {
                    AppTab.entries.forEach { item ->
                        NavigationBarItem(
                            selected = item == tab,
                            onClick = { tab = item },
                            icon = {
                                Icon(
                                    imageVector = item.icon,
                                    contentDescription = item.label,
                                    modifier = Modifier.size(21.dp),
                                )
                            },
                            label = {
                                Text(item.label, style = MaterialTheme.typography.labelSmall)
                            },
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = Brand.Navy,
                                selectedTextColor = Brand.Navy,
                                indicatorColor = Brand.NavyTint,
                                unselectedIconColor = Brand.Muted,
                                unselectedTextColor = Brand.Muted,
                            ),
                        )
                    }
                }
            },
        ) { padding ->
            AnimatedContent(
                targetState = tab,
                transitionSpec = {
                    (fadeIn() + slideInHorizontally { it / 14 }) togetherWith
                        (fadeOut() + slideOutHorizontally { -it / 14 })
                },
                label = "tab",
                // The Scaffold's bars already cover the bottom; consume that
                // padding so the IME padding below adds only the keyboard's
                // own height and the focused field can scroll above it.
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .consumeWindowInsets(padding)
                    .imePadding(),
            ) { current ->
                when (current) {
                    AppTab.Home -> HomeScreen(onNavigate = { tab = it }, onToast = toast)
                    AppTab.Records -> RecordsScreen(onToast = toast)
                    AppTab.Bills -> BillsScreen(onToast = toast)
                    AppTab.Visits -> VisitsScreen(onNavigate = { tab = it }, onToast = toast)
                    AppTab.Profile -> ProfileScreen(onToast = toast)
                }
            }
        }
        NavigationAssistant(onNavigate = { tab = it })
        }
    }
}

@Composable
private fun BrandBar() {
    Surface(color = Color.White) {
        Row(
            // The Android window draws edge to edge, so the bar pads itself
            // clear of the status bar instead of sliding under the clock.
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .padding(horizontal = 18.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            BrandLogo(height = 30)
            Icon(
                imageVector = Icons.Filled.Notifications,
                contentDescription = "Notifications",
                tint = Brand.Muted,
                modifier = Modifier.size(20.dp),
            )
        }
    }
}
