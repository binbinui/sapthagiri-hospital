package com.sapthagiri.hospital.ui

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Event
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.ui.graphics.vector.ImageVector

/** The five destinations of the patient app, mirroring the web portal. */
enum class AppTab(val label: String, val icon: ImageVector) {
    Home("Home", Icons.Filled.Home),
    Records("Records", Icons.Filled.Description),
    Bills("Bills", Icons.AutoMirrored.Filled.ReceiptLong),
    Visits("Visits", Icons.Filled.Event),
    Profile("Profile", Icons.Filled.Person),
}
