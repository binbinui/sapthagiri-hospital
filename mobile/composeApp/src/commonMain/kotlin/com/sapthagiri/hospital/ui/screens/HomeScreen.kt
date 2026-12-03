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
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Event
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.sapthagiri.hospital.data.Appointment
import com.sapthagiri.hospital.data.Bill
import com.sapthagiri.hospital.data.BillStatus
import com.sapthagiri.hospital.data.HospitalInfo
import com.sapthagiri.hospital.data.MedicalRecord
import com.sapthagiri.hospital.data.Patient
import com.sapthagiri.hospital.data.SyntheticData
import com.sapthagiri.hospital.data.VisitStatus
import com.sapthagiri.hospital.ui.AppTab
import com.sapthagiri.hospital.ui.Brand
import com.sapthagiri.hospital.ui.components.AnimatedMoney
import com.sapthagiri.hospital.ui.components.Avatar
import com.sapthagiri.hospital.ui.components.SectionHeader
import com.sapthagiri.hospital.ui.components.SoftDivider
import com.sapthagiri.hospital.ui.components.StatusPill
import com.sapthagiri.hospital.ui.components.SyntheticBanner
import com.sapthagiri.hospital.ui.components.formatMoney

@Composable
fun HomeScreen(onNavigate: (AppTab) -> Unit, onToast: (String) -> Unit) {
    val patient = SyntheticData.patient
    val next = SyntheticData.appointments.firstOrNull { it.status == VisitStatus.Scheduled }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 16.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text(
                        text = "PATIENT PORTAL",
                        style = MaterialTheme.typography.labelSmall,
                        color = Brand.Muted,
                    )
                    Text(
                        text = patient.fullName,
                        style = MaterialTheme.typography.headlineMedium,
                        color = Brand.NavyDeep,
                    )
                }
                Avatar(patient.fullName)
            }
        }

        item { SyntheticBanner(SyntheticData.demoNotice) }

        item { HeroCard(patient = patient, next = next) }

        item { QuickActions(onNavigate = onNavigate) }

        item { HospitalGlance() }

        item {
            SectionHeader("Recent records", "See all") { onNavigate(AppTab.Records) }
        }
        items(SyntheticData.records.take(2)) { record ->
            RecordPreview(record) { onNavigate(AppTab.Records) }
        }

        item {
            SectionHeader("Bills", "All bills") { onNavigate(AppTab.Bills) }
        }
        items(SyntheticData.bills.take(2)) { bill ->
            BillPreview(bill) { onNavigate(AppTab.Bills) }
        }
    }
}

@Composable
private fun HeroCard(patient: Patient, next: Appointment?) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(24.dp))
            .background(Brush.linearGradient(listOf(Brand.Navy, Brand.NavyDeep))),
    ) {
        Box(
            modifier = Modifier
                .size(190.dp)
                .align(Alignment.TopEnd)
                .background(
                    Brush.radialGradient(
                        listOf(Brand.Mustard.copy(alpha = 0.55f), Color.Transparent),
                    ),
                ),
        )

        Column(
            modifier = Modifier.padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(
                text = "OUTSTANDING",
                style = MaterialTheme.typography.labelSmall,
                color = Color.White.copy(alpha = 0.7f),
            )
            AnimatedMoney(
                amount = SyntheticData.outstanding,
                style = MaterialTheme.typography.headlineMedium,
                color = Color.White,
            )
            Text(
                text = "${SyntheticData.bills.count { it.status == BillStatus.Pending }} unpaid bill · pay at the billing counter",
                style = MaterialTheme.typography.bodySmall,
                color = Color.White.copy(alpha = 0.75f),
            )

            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                modifier = Modifier.padding(top = 2.dp),
            ) {
                listOf(patient.mrNumber, patient.bloodGroup, "Synthetic").forEach { chip ->
                    Box(
                        Modifier
                            .clip(RoundedCornerShape(999.dp))
                            .background(Color.White.copy(alpha = 0.14f))
                            .padding(horizontal = 10.dp, vertical = 4.dp),
                    ) {
                        Text(
                            text = chip,
                            style = MaterialTheme.typography.labelSmall,
                            color = Color.White,
                        )
                    }
                }
            }

            if (next != null) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 4.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(Color.White.copy(alpha = 0.1f))
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Icon(
                        imageVector = Icons.Filled.Event,
                        contentDescription = null,
                        tint = Brand.Mustard,
                        modifier = Modifier.size(18.dp),
                    )
                    Column(Modifier.weight(1f)) {
                        Text(
                            text = "Next visit ${next.relative}",
                            style = MaterialTheme.typography.labelLarge,
                            color = Color.White,
                        )
                        Text(
                            text = "${next.dateTime} · ${next.doctor}",
                            style = MaterialTheme.typography.bodySmall,
                            color = Color.White.copy(alpha = 0.72f),
                        )
                    }
                }
            }
        }
    }
}

/**
 * Public hospital profile: the published figures, the five departments and the
 * emergency line. No patient data here — the footer says so.
 */
@Composable
private fun HospitalGlance() {
    Card(
        colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(18.dp),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(11.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = "Hospital at a glance",
                    style = MaterialTheme.typography.titleMedium,
                    color = Brand.NavyDeep,
                )
                Text(
                    text = HospitalInfo.tagline,
                    style = MaterialTheme.typography.bodySmall,
                    color = Brand.Muted,
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(7.dp),
            ) {
                HospitalInfo.stats.forEach { stat ->
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(12.dp))
                            .background(Brand.NavyTint)
                            .padding(vertical = 8.dp, horizontal = 4.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(1.dp),
                    ) {
                        Text(
                            text = stat.value,
                            style = MaterialTheme.typography.labelLarge,
                            color = Brand.NavyDeep,
                        )
                        Text(
                            text = stat.label,
                            style = MaterialTheme.typography.labelSmall,
                            color = Brand.Muted,
                        )
                    }
                }
            }

            HospitalInfo.departments.forEach { dept ->
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.Top,
                ) {
                    Box(
                        Modifier
                            .padding(top = 6.dp)
                            .size(6.dp)
                            .clip(RoundedCornerShape(3.dp))
                            .background(Brand.Mustard),
                    )
                    Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                        Text(
                            text = dept.name,
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.SemiBold,
                            color = Brand.NavyDeep,
                        )
                        Text(
                            text = dept.blurb,
                            style = MaterialTheme.typography.bodySmall,
                            color = Brand.Muted,
                        )
                    }
                }
            }

            SoftDivider()

            Text(
                text = "Emergency ${HospitalInfo.emergency} · 24/7 · ${HospitalInfo.helpdesk}",
                style = MaterialTheme.typography.bodySmall,
                color = Brand.Navy,
            )
            Text(
                text = HospitalInfo.note,
                style = MaterialTheme.typography.labelSmall,
                color = Brand.Muted,
            )
        }
    }
}

@Composable
private fun QuickActions(onNavigate: (AppTab) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        QuickAction(Icons.Filled.Description, "Records", Brand.Navy, Brand.NavyTint, Modifier.weight(1f)) {
            onNavigate(AppTab.Records)
        }
        QuickAction(Icons.Filled.Payments, "Bills", Brand.Settled, Brand.SettledTint, Modifier.weight(1f)) {
            onNavigate(AppTab.Bills)
        }
        QuickAction(Icons.Filled.Event, "Book", Brand.MustardDeep, Brand.MustardTint, Modifier.weight(1f)) {
            onNavigate(AppTab.Visits)
        }
        QuickAction(Icons.Filled.Lock, "Security", Brand.Navy, Brand.NavyTint, Modifier.weight(1f)) {
            onNavigate(AppTab.Profile)
        }
    }
}

@Composable
private fun QuickAction(
    icon: ImageVector,
    label: String,
    tint: Color,
    background: Color,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(16.dp))
            .background(Color.White)
            .clickable(onClick = onClick)
            .padding(vertical = 12.dp, horizontal = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Box(
            modifier = Modifier
                .size(32.dp)
                .clip(RoundedCornerShape(11.dp))
                .background(background),
            contentAlignment = Alignment.Center,
        ) {
            Icon(icon, contentDescription = null, tint = tint, modifier = Modifier.size(17.dp))
        }
        Text(label, style = MaterialTheme.typography.labelSmall, color = Brand.Slate)
    }
}

@Composable
private fun RecordPreview(record: MedicalRecord, onClick: () -> Unit) {
    Card(
        modifier = Modifier.fillMaxWidth().clickable(onClick = onClick),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp),
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(Brand.NavyTint),
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.Filled.Description, contentDescription = null, tint = Brand.Navy, modifier = Modifier.size(18.dp))
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(record.date, style = MaterialTheme.typography.titleMedium, color = Brand.NavyDeep)
                Text(
                    "${record.doctor} · ${record.department}",
                    style = MaterialTheme.typography.bodySmall,
                    color = Brand.Muted,
                )
            }
            Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null, tint = Brand.Muted, modifier = Modifier.size(16.dp))
        }
    }
}

@Composable
private fun BillPreview(bill: Bill, onClick: () -> Unit) {
    val pending = bill.status == BillStatus.Pending
    Card(
        modifier = Modifier.fillMaxWidth().clickable(onClick = onClick),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp),
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                modifier = Modifier
                    .size(38.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(Brand.SettledTint),
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.AutoMirrored.Filled.ReceiptLong, contentDescription = null, tint = Brand.Settled, modifier = Modifier.size(18.dp))
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text("₹" + formatMoney(bill.total), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = Brand.NavyDeep)
                Text(
                    "${bill.kind} · ${bill.date}",
                    style = MaterialTheme.typography.bodySmall,
                    color = Brand.Muted,
                )
            }
            StatusPill(
                text = bill.status.label,
                contentColor = if (pending) Brand.MustardDeep else Brand.Settled,
                background = if (pending) Brand.MustardTint else Brand.SettledTint,
            )
        }
    }
}
