package com.sapthagiri.hospital.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

/**
 * Brand system taken from the hospital's public site
 * (sapthagirihospitals.com/assets/css/style.css):
 *
 *   #1A4D93  navy    — dominant brand colour (buttons, links, headings)
 *   #002359  deep    — footer / deepest contrast
 *   mustard-gold    — the logo emblem's second colour, used sparingly as the
 *                     accent (highlights, "sealed / verified" cue, CTA chips)
 *   #233645  slate   — body copy
 *   #F3F7FB          — light surface for app backgrounds
 *
 * Only those two brand colours are used; settled/active states read as blue and
 * overdue/alert states as deep mustard, so status stays legible without a
 * third hue.
 */
object Brand {
    val Navy = Color(0xFF1A4D93)
    val NavyDeep = Color(0xFF002359)
    val NavyTint = Color(0xFFE7EEFA)
    val Mustard = Color(0xFFB07D10)
    val MustardDeep = Color(0xFF8A6008)
    val MustardTint = Color(0xFFFBF3DD)
    val Slate = Color(0xFF233645)
    val Muted = Color(0xFF6B7C8F)
    val Background = Color(0xFFF3F7FB)
    val Surface = Color(0xFFFFFFFF)
    val Line = Color(0xFFE2EAF3)
    // No extra hues: status reads through depth, blue = settled/active and
    // deep mustard = overdue/alert.
    val Settled = Navy
    val SettledTint = NavyTint
    val Alert = MustardDeep
    val AlertTint = MustardTint
}

private val SapthagiriColors = lightColorScheme(
    primary = Brand.Navy,
    onPrimary = Color.White,
    primaryContainer = Brand.NavyTint,
    onPrimaryContainer = Brand.NavyDeep,
    secondary = Brand.Mustard,
    onSecondary = Color.White,
    secondaryContainer = Brand.MustardTint,
    onSecondaryContainer = Brand.MustardDeep,
    tertiary = Brand.MustardDeep,
    onTertiary = Color.White,
    background = Brand.Background,
    onBackground = Brand.Slate,
    surface = Brand.Surface,
    onSurface = Brand.Slate,
    surfaceVariant = Color(0xFFEDF2F8),
    onSurfaceVariant = Brand.Muted,
    outline = Brand.Line,
    outlineVariant = Brand.Line,
    error = Brand.Alert,
    onError = Color.White,
    errorContainer = Brand.AlertTint,
    onErrorContainer = Brand.Alert,
)

private val SapthagiriType = Typography(
    headlineMedium = TextStyle(
        fontSize = 27.sp,
        lineHeight = 33.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = (-0.5).sp,
    ),
    titleLarge = TextStyle(
        fontSize = 19.sp,
        lineHeight = 25.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = (-0.2).sp,
    ),
    titleMedium = TextStyle(
        fontSize = 16.sp,
        lineHeight = 22.sp,
        fontWeight = FontWeight.SemiBold,
    ),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 21.sp),
    bodySmall = TextStyle(fontSize = 12.5.sp, lineHeight = 17.sp),
    labelLarge = TextStyle(fontSize = 13.sp, fontWeight = FontWeight.SemiBold),
    labelSmall = TextStyle(
        fontSize = 10.5.sp,
        lineHeight = 14.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = 0.5.sp,
    ),
)

@Composable
fun SapthagiriTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = SapthagiriColors,
        typography = SapthagiriType,
        content = content,
    )
}
