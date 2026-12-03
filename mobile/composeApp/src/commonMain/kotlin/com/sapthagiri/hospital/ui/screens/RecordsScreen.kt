package com.sapthagiri.hospital.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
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
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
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
import com.sapthagiri.hospital.data.MedicalRecord
import com.sapthagiri.hospital.data.SyntheticData
import com.sapthagiri.hospital.ui.Brand
import com.sapthagiri.hospital.ui.components.ScreenTitle
import com.sapthagiri.hospital.ui.components.StatusPill
import com.sapthagiri.hospital.ui.components.SyntheticBanner

@Composable
fun RecordsScreen(onToast: (String) -> Unit) {
    var expandedId by remember { mutableStateOf<String?>(null) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 16.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            ScreenTitle(
                title = "Medical records",
                subtitle = "Sample notes bundled with this demo build — not a live medical feed.",
            )
        }
        item { SyntheticBanner("Synthetic clinical notes — demo only, not medical advice.") }

        items(SyntheticData.records) { record ->
            val open = expandedId == record.id
            RecordCard(record = record, open = open) {
                expandedId = if (open) null else record.id
                if (!open) onToast("Demo record — sample data, not encrypted")
            }
        }

        item { PrivacyNote() }
    }
}

@Composable
private fun RecordCard(record: MedicalRecord, open: Boolean, onToggle: () -> Unit) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .animateContentSize()
            .clickable(onClick = onToggle),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top,
            ) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(record.date, style = MaterialTheme.typography.titleMedium, color = Brand.NavyDeep)
                    Text(
                        "${record.doctor} · ${record.department}",
                        style = MaterialTheme.typography.bodySmall,
                        color = Brand.Muted,
                    )
                }
                StatusPill(
                    text = if (open) "opened" else "sample",
                    contentColor = if (open) Brand.Settled else Brand.Mustard,
                    background = if (open) Brand.SettledTint else Brand.MustardTint,
                )
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Icon(
                    imageVector = Icons.Filled.Info,
                    contentDescription = null,
                    tint = Brand.Muted,
                    modifier = Modifier.size(14.dp),
                )
                Text(
                    text = if (open) "Tap to close" else "Tap to read the sample note",
                    style = MaterialTheme.typography.labelSmall,
                    color = Brand.Muted,
                )
                if (record.discharged) {
                    Box(Modifier.weight(1f))
                    StatusPill("discharged", Brand.Navy, Brand.NavyTint)
                }
            }

            AnimatedVisibility(
                visible = open,
                enter = fadeIn() + expandVertically(),
                exit = fadeOut() + shrinkVertically(),
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    NoteBlock(title = "Diagnosis", body = record.diagnosis)
                    NoteBlock(title = "Prescription", body = record.prescription)
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Info,
                            contentDescription = null,
                            tint = Brand.Muted,
                            modifier = Modifier.size(13.dp),
                        )
                        Text(
                            text = "Sample data from the app bundle · this build does not encrypt records",
                            style = MaterialTheme.typography.labelSmall,
                            color = Brand.Muted,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun NoteBlock(title: String, body: String) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .background(Brand.Background)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text(title.uppercase(), style = MaterialTheme.typography.labelSmall, color = Brand.Muted)
        Text(body, style = MaterialTheme.typography.bodyMedium, color = Brand.Slate)
    }
}

@Composable
private fun PrivacyNote() {
    Card(
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = Brand.NavyTint),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Icon(
                imageVector = Icons.Filled.Shield,
                contentDescription = null,
                tint = Brand.Navy,
                modifier = Modifier.size(20.dp),
            )
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(
                    "About these records",
                    style = MaterialTheme.typography.titleMedium,
                    color = Brand.NavyDeep,
                )
                Text(
                    "This demo ships invented notes inside the app. In a live deployment, diagnosis and " +
                        "prescriptions would be sealed to you and your treating doctor; administrators, " +
                        "reception and pharmacy would see visit metadata only.",
                    style = MaterialTheme.typography.bodySmall,
                    color = Brand.Slate,
                )
            }
        }
    }
}
