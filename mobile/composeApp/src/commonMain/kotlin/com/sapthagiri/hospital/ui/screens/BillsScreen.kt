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
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.sapthagiri.hospital.data.Bill
import com.sapthagiri.hospital.data.BillStatus
import com.sapthagiri.hospital.data.SyntheticData
import com.sapthagiri.hospital.ui.Brand
import com.sapthagiri.hospital.ui.components.AnimatedMoney
import com.sapthagiri.hospital.ui.components.ScreenTitle
import com.sapthagiri.hospital.ui.components.StatusPill
import com.sapthagiri.hospital.ui.components.SyntheticBanner
import com.sapthagiri.hospital.ui.components.formatMoney

private val FILTERS = listOf("All", "Pending", "Paid")

@Composable
fun BillsScreen(onToast: (String) -> Unit) {
    var filter by remember { mutableStateOf("All") }
    var expandedId by remember { mutableStateOf<String?>(null) }

    val visible = SyntheticData.bills.filter { bill ->
        when (filter) {
            "Pending" -> bill.status == BillStatus.Pending
            "Paid" -> bill.status == BillStatus.Paid
            else -> true
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 16.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            ScreenTitle(
                title = "Bills",
                subtitle = "Pharmacy bills are raised the moment medicines are dispensed.",
            )
        }
        item { SyntheticBanner("Sample billing data for demonstration.") }
        item { SummaryCard() }

        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FILTERS.forEach { option ->
                    val selected = option == filter
                    Text(
                        text = option,
                        style = MaterialTheme.typography.labelLarge,
                        color = if (selected) Color.White else Brand.Muted,
                        modifier = Modifier
                            .clip(RoundedCornerShape(999.dp))
                            .background(if (selected) Brand.Navy else Color.White)
                            .clickable { filter = option }
                            .padding(horizontal = 14.dp, vertical = 7.dp),
                    )
                }
            }
        }

        items(visible) { bill ->
            val open = expandedId == bill.id
            BillCard(bill = bill, open = open) {
                expandedId = if (open) null else bill.id
                if (!open && bill.status == BillStatus.Pending) {
                    onToast("Pay at the billing counter — this build has no payment gateway")
                }
            }
        }

        if (visible.isEmpty()) {
            item {
                Text(
                    "No bills in this filter.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = Brand.Muted,
                    modifier = Modifier.padding(vertical = 24.dp),
                )
            }
        }
    }
}

@Composable
private fun SummaryCard() {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .background(Brush.linearGradient(listOf(Brand.Navy, Brand.NavyDeep)))
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text(
            "TOTAL TO PAY",
            style = MaterialTheme.typography.labelSmall,
            color = Color.White.copy(alpha = 0.7f),
        )
        AnimatedMoney(
            amount = SyntheticData.outstanding,
            style = MaterialTheme.typography.headlineMedium,
            color = Color.White,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                "${SyntheticData.bills.count { it.status == BillStatus.Pending }} pending",
                style = MaterialTheme.typography.bodySmall,
                color = Color.White.copy(alpha = 0.75f),
            )
            Text("·", style = MaterialTheme.typography.bodySmall, color = Color.White.copy(alpha = 0.5f))
            Text(
                "₹${formatMoney(SyntheticData.paidTotal)} settled",
                style = MaterialTheme.typography.bodySmall,
                color = Color.White.copy(alpha = 0.75f),
            )
        }
    }
}

@Composable
private fun BillCard(bill: Bill, open: Boolean, onToggle: () -> Unit) {
    val pending = bill.status == BillStatus.Pending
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
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        Icons.AutoMirrored.Filled.ReceiptLong,
                        contentDescription = null,
                        tint = if (pending) Brand.MustardDeep else Brand.Settled,
                        modifier = Modifier.size(20.dp),
                    )
                    Column {
                        Text(
                            "₹" + formatMoney(bill.total),
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = Brand.NavyDeep,
                        )
                        Text(
                            "${bill.kind} · ${bill.date}",
                            style = MaterialTheme.typography.bodySmall,
                            color = Brand.Muted,
                        )
                    }
                }
                StatusPill(
                    text = bill.status.label,
                    contentColor = if (pending) Brand.MustardDeep else Brand.Settled,
                    background = if (pending) Brand.MustardTint else Brand.SettledTint,
                )
            }

            AnimatedVisibility(
                visible = open,
                enter = fadeIn() + expandVertically(),
                exit = fadeOut() + shrinkVertically(),
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    bill.lines.forEach { line ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                "${line.label} × ${line.quantity}",
                                style = MaterialTheme.typography.bodySmall,
                                color = Brand.Slate,
                                modifier = Modifier.weight(1f),
                            )
                            Text(
                                "₹" + formatMoney(line.quantity * line.unitPrice),
                                style = MaterialTheme.typography.bodySmall,
                                color = Brand.Slate,
                            )
                        }
                    }
                    if (bill.note != null) {
                        Text(
                            bill.note,
                            style = MaterialTheme.typography.bodySmall,
                            color = Brand.Muted,
                        )
                    }
                }
            }
        }
    }
}
