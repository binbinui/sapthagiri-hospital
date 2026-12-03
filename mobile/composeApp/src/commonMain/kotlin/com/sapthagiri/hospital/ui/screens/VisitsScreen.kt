package com.sapthagiri.hospital.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccessTime
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.Event
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.sapthagiri.hospital.data.Appointment
import com.sapthagiri.hospital.data.SyntheticData
import com.sapthagiri.hospital.data.VisitStatus
import com.sapthagiri.hospital.ui.AppTab
import com.sapthagiri.hospital.ui.Brand
import com.sapthagiri.hospital.ui.components.ScreenTitle
import com.sapthagiri.hospital.ui.components.StatusPill
import com.sapthagiri.hospital.ui.components.SyntheticBanner

@Composable
fun VisitsScreen(onNavigate: (AppTab) -> Unit, onToast: (String) -> Unit) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 16.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            ScreenTitle(
                title = "Appointments",
                subtitle = "Your visits with the care team.",
            )
        }
        item { SyntheticBanner("Sample appointments — nothing is actually booked.") }

        items(SyntheticData.appointments) { appointment ->
            AppointmentCard(appointment)
        }

        item { BookingCard(onToast = onToast) }

        item {
            Text(
                "Need help? Call the hospital on +91 88844 39132.",
                style = MaterialTheme.typography.bodySmall,
                color = Brand.Muted,
                modifier = Modifier.clickable { onNavigate(AppTab.Profile) },
            )
        }
    }
}

@Composable
private fun AppointmentCard(appointment: Appointment) {
    val scheduled = appointment.status == VisitStatus.Scheduled
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        appointment.dateTime,
                        style = MaterialTheme.typography.titleMedium,
                        color = Brand.NavyDeep,
                    )
                    Text(
                        "${appointment.doctor} · ${appointment.department}",
                        style = MaterialTheme.typography.bodySmall,
                        color = Brand.Muted,
                    )
                }
                StatusPill(
                    text = appointment.status.label,
                    contentColor = when (appointment.status) {
                        VisitStatus.Scheduled -> Brand.Navy
                        VisitStatus.Completed -> Brand.Settled
                        VisitStatus.Cancelled -> Brand.Alert
                    },
                    background = when (appointment.status) {
                        VisitStatus.Scheduled -> Brand.NavyTint
                        VisitStatus.Completed -> Brand.SettledTint
                        VisitStatus.Cancelled -> Brand.AlertTint
                    },
                )
            }
            if (scheduled) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(
                        Icons.Filled.AccessTime,
                        contentDescription = null,
                        tint = Brand.Mustard,
                        modifier = Modifier.size(14.dp),
                    )
                    Text(
                        appointment.relative,
                        style = MaterialTheme.typography.labelSmall,
                        color = Brand.Mustard,
                    )
                }
            }
        }
    }
}

@Composable
private fun BookingCard(onToast: (String) -> Unit) {
    var department by remember { mutableStateOf(SyntheticData.departments.first()) }
    var menuOpen by remember { mutableStateOf(false) }
    var preferred by remember { mutableStateOf("") }

    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Filled.Event, contentDescription = null, tint = Brand.Navy, modifier = Modifier.size(20.dp))
                Text("Book a consultation", style = MaterialTheme.typography.titleMedium, color = Brand.NavyDeep)
            }

            Box {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(Brand.Background)
                        .clickable { menuOpen = true }
                        .padding(horizontal = 14.dp, vertical = 13.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(department, style = MaterialTheme.typography.bodyMedium, color = Brand.Slate)
                    Icon(Icons.Filled.ArrowDropDown, contentDescription = null, tint = Brand.Muted)
                }
                DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                    SyntheticData.departments.forEach { option ->
                        DropdownMenuItem(
                            text = { Text(option) },
                            onClick = {
                                department = option
                                menuOpen = false
                            },
                        )
                    }
                }
            }

            OutlinedTextField(
                value = preferred,
                onValueChange = { preferred = it },
                label = { Text("Preferred date & time") },
                placeholder = { Text("e.g. 05 Dec 2026, 10:30 AM") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
            )

            Button(
                onClick = {
                    if (preferred.isBlank()) {
                        onToast("Add a preferred date and time")
                    } else {
                        onToast("Request sent for $department (demo)")
                        preferred = ""
                    }
                },
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Brand.Navy),
            ) {
                Text("Request appointment")
            }
        }
    }
}
