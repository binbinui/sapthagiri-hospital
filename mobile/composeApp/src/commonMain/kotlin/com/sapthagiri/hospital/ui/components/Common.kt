package com.sapthagiri.hospital.ui.components

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Info
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.sapthagiri.hospital.generated.resources.Res
import com.sapthagiri.hospital.generated.resources.sapthagiri_logo
import com.sapthagiri.hospital.ui.Brand
import org.jetbrains.compose.resources.painterResource
import kotlin.math.roundToLong

/** Real hospital wordmark, contained in a white chip so it reads on any surface. */
@Composable
fun BrandLogo(modifier: Modifier = Modifier, height: Int = 30) {
    Surface(
        color = Color.White,
        shape = RoundedCornerShape(10.dp),
        modifier = modifier,
    ) {
        Image(
            painter = painterResource(Res.drawable.sapthagiri_logo),
            contentDescription = "Sapthagiri Super Speciality Hospital",
            contentScale = ContentScale.Fit,
            modifier = Modifier.height(height.dp).padding(horizontal = 8.dp, vertical = 5.dp),
        )
    }
}

/** Always-visible reminder that nothing here is a real patient record. */
@Composable
fun SyntheticBanner(text: String) {
    Surface(
        color = Brand.MustardTint,
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Icon(
                imageVector = Icons.Filled.Info,
                contentDescription = null,
                tint = Brand.MustardDeep,
                modifier = Modifier.size(16.dp),
            )
            Text(
                text = text,
                style = MaterialTheme.typography.bodySmall,
                color = Brand.MustardDeep,
            )
        }
    }
}

@Composable
fun ScreenTitle(title: String, subtitle: String? = null) {
    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Text(title, style = MaterialTheme.typography.headlineMedium, color = Brand.NavyDeep)
        if (subtitle != null) {
            Text(subtitle, style = MaterialTheme.typography.bodySmall, color = Brand.Muted)
        }
    }
}

@Composable
fun SectionHeader(
    title: String,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(title, style = MaterialTheme.typography.titleMedium, color = Brand.NavyDeep)
        if (actionLabel != null && onAction != null) {
            Text(
                text = actionLabel,
                style = MaterialTheme.typography.labelLarge,
                color = Brand.Navy,
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .background(Brand.NavyTint)
                    .clickable(onClick = onAction)
                    .padding(horizontal = 10.dp, vertical = 5.dp),
            )
        }
    }
}

@Composable
fun StatusPill(text: String, contentColor: Color, background: Color) {
    Surface(color = background, shape = RoundedCornerShape(999.dp)) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelSmall,
            color = contentColor,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
        )
    }
}

@Composable
fun Dot(color: Color, size: Int = 6) {
    Box(
        Modifier
            .size(size.dp)
            .clip(RoundedCornerShape(999.dp))
            .background(color),
    )
}

/** Amount that counts up when it appears, so balances feel alive without noise. */
@Composable
fun AnimatedMoney(
    amount: Double,
    style: TextStyle = MaterialTheme.typography.titleLarge,
    color: Color = Brand.NavyDeep,
) {
    val animated by animateFloatAsState(
        targetValue = amount.toFloat(),
        animationSpec = tween(durationMillis = 850),
        label = "amount",
    )
    Text(text = "₹" + formatMoney(animated.toDouble()), style = style, color = color)
}

@Composable
fun LabeledValue(label: String, value: String) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(label.uppercase(), style = MaterialTheme.typography.labelSmall, color = Brand.Muted)
        Text(value, style = MaterialTheme.typography.bodyMedium, color = Brand.Slate)
    }
}

@Composable
fun SoftDivider() {
    Box(
        Modifier
            .fillMaxWidth()
            .height(1.dp)
            .background(Brand.Line),
    )
}

@Composable
fun Avatar(name: String, size: Int = 40) {
    val initials = name
        .split(" ")
        .filter { it.isNotBlank() }
        .take(2)
        .joinToString("") { it.first().uppercase() }

    Box(
        modifier = Modifier
            .size(size.dp)
            .clip(RoundedCornerShape(999.dp))
            .background(Brand.NavyTint),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = initials.ifBlank { "?" },
            style = MaterialTheme.typography.labelLarge,
            fontWeight = FontWeight.Bold,
            color = Brand.Navy,
        )
    }
}

fun formatMoney(value: Double): String {
    val rounded = (value * 100).roundToLong()
    val whole = rounded / 100
    val cents = (rounded % 100).toInt().coerceAtLeast(0)
    return "${groupThousands(whole)}.${cents.toString().padStart(2, '0')}"
}

private fun groupThousands(value: Long): String {
    if (value == 0L) return "0"
    val digits = value.toString()
    val out = StringBuilder()
    var count = 0
    for (i in digits.indices.reversed()) {
        out.append(digits[i])
        count++
        if (count % 3 == 0 && i != 0) out.append(',')
    }
    return out.reverse().toString()
}

@Composable
fun SpacerHeight(height: Int) {
    Box(Modifier.height(height.dp).width(1.dp))
}
