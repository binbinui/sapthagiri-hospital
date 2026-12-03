package com.sapthagiri.hospital.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Directions
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.sapthagiri.hospital.data.HospitalInfo
import com.sapthagiri.hospital.data.SyntheticData
import com.sapthagiri.hospital.generated.resources.Res
import com.sapthagiri.hospital.generated.resources.hospital_map
import com.sapthagiri.hospital.ui.Brand
import com.sapthagiri.hospital.ui.components.Avatar
import com.sapthagiri.hospital.ui.components.LabeledValue
import com.sapthagiri.hospital.ui.components.ScreenTitle
import com.sapthagiri.hospital.ui.components.StatusPill
import com.sapthagiri.hospital.ui.components.SyntheticBanner
import com.sapthagiri.hospital.ui.rememberLinkOpener
import org.jetbrains.compose.resources.painterResource

@Composable
fun ProfileScreen(onToast: (String) -> Unit) {
    val patient = SyntheticData.patient

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 16.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item { ScreenTitle("Profile", "Your identity in the patient portal.") }
        item { SyntheticBanner("This is a fictional patient profile created for the demo.") }

        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 0.dp),
            ) {
                Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Avatar(patient.fullName, size = 52)
                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                patient.fullName,
                                style = MaterialTheme.typography.titleLarge,
                                color = Brand.NavyDeep,
                            )
                            Text(
                                patient.mrNumber,
                                style = MaterialTheme.typography.bodySmall,
                                color = Brand.Muted,
                            )
                        }
                    }

                    // Two-column grid of patient attributes.
                    Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        LabeledValue("Date of birth", patient.dateOfBirth)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(28.dp)) {
                        LabeledValue("Blood group", patient.bloodGroup)
                        LabeledValue("Phone", patient.phone)
                    }
                    LabeledValue("Address", patient.address)
                    LabeledValue("Primary doctor", patient.primaryDoctor)
                }
            }
        }

        item {
            val openLink = rememberLinkOpener()
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                elevation = CardDefaults.cardElevation(defaultElevation = 0.dp),
            ) {
                Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            "Sapthagiri Super Speciality Hospital",
                            style = MaterialTheme.typography.titleMedium,
                            color = Brand.NavyDeep,
                        )
                        StatusPill("24/7", Color.White, Brand.Navy)
                    }

                    // A still of the campus map; tapping it (or Directions) hands
                    // the coordinates to the phone's own map app.
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(150.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .clickable(
                                role = Role.Button,
                                onClickLabel = "Open directions in Maps",
                                onClick = { openLink(HospitalInfo.directionsUrl) },
                            ),
                        contentAlignment = Alignment.Center,
                    ) {
                        Image(
                            painter = painterResource(Res.drawable.hospital_map),
                            contentDescription = "Map of Sapthagiri Hospital, Chikkabanavara",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize(),
                        )
                        // Marker pinned to the crop's centre, where the campus sits.
                        Box(
                            modifier = Modifier
                                .size(30.dp)
                                .clip(RoundedCornerShape(999.dp))
                                .background(Color.White),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                Icons.Filled.Place,
                                contentDescription = null,
                                tint = Brand.Navy,
                                modifier = Modifier.size(22.dp),
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        // Weighted so the credit wraps instead of pushing the chip
                        // off narrow phones.
                        Text(
                            "© OpenStreetMap contributors",
                            style = MaterialTheme.typography.labelSmall,
                            color = Brand.Muted,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier
                                .weight(1f)
                                .padding(end = 8.dp),
                        )
                        Row(
                            modifier = Modifier
                                .clip(RoundedCornerShape(10.dp))
                                .background(Brand.NavyTint)
                                .clickable(role = Role.Button) { openLink(HospitalInfo.directionsUrl) }
                                .heightIn(min = 44.dp)
                                .padding(horizontal = 12.dp),
                            horizontalArrangement = Arrangement.spacedBy(5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(
                                Icons.Filled.Directions,
                                contentDescription = null,
                                tint = Brand.Navy,
                                modifier = Modifier.size(17.dp),
                            )
                            Text(
                                "Directions",
                                style = MaterialTheme.typography.labelLarge,
                                color = Brand.Navy,
                            )
                        }
                    }

                    ContactRow(Icons.Filled.Place, HospitalInfo.address)
                    ContactRow(
                        icon = Icons.Filled.Phone,
                        text = "Emergency ${HospitalInfo.emergency}",
                        onClickLabel = "Call the emergency line",
                        onClick = { openLink(HospitalInfo.emergencyDialUrl) },
                    )
                    ContactRow(
                        icon = Icons.Filled.Email,
                        text = HospitalInfo.helpdesk,
                        onClickLabel = "Email the helpdesk",
                        onClick = { openLink(HospitalInfo.helpdeskMailUrl) },
                    )
                }
            }
        }

        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = Brand.MustardTint),
                elevation = CardDefaults.cardElevation(defaultElevation = 0.dp),
            ) {
                Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(
                            Icons.Filled.VerifiedUser,
                            contentDescription = null,
                            tint = Brand.Mustard,
                            modifier = Modifier.size(20.dp),
                        )
                        Text(
                            "Record privacy",
                            style = MaterialTheme.typography.titleMedium,
                            color = Brand.NavyDeep,
                        )
                    }
                    Text(
                        "This demo build shows invented records stored in the app. In the live portal, " +
                            "diagnosis and prescriptions would be sealed on the patient's device and opened " +
                            "only by the patient and their treating doctor.",
                        style = MaterialTheme.typography.bodySmall,
                        color = Brand.Slate,
                    )
                    Button(
                        onClick = { onToast("Demo build — no live session to lock") },
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Brand.Navy),
                    ) {
                        Icon(Icons.Filled.Lock, contentDescription = null, modifier = Modifier.size(16.dp))
                        Text("  Lock app (demo)")
                    }
                }
            }
        }

        item {
            Text(
                "Version 1.1.0 · Kotlin Multiplatform · synthetic data only",
                style = MaterialTheme.typography.labelSmall,
                color = Brand.Muted,
                modifier = Modifier.padding(top = 6.dp),
            )
        }
    }
}

/**
 * One line of contact detail. When [onClick] is given the whole row becomes a
 * thumb-sized target that hands the matching tel:/mailto: link to the phone,
 * and the text turns navy so it reads as actionable.
 */
@Composable
private fun ContactRow(
    icon: ImageVector,
    text: String,
    onClickLabel: String? = null,
    onClick: (() -> Unit)? = null,
) {
    val actionable = onClick != null
    Row(
        modifier = if (actionable) {
            Modifier
                .fillMaxWidth()
                .heightIn(min = 44.dp)
                .clip(RoundedCornerShape(10.dp))
                .clickable(role = Role.Button, onClickLabel = onClickLabel, onClick = onClick)
        } else {
            Modifier
        },
        horizontalArrangement = Arrangement.spacedBy(9.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icon, contentDescription = null, tint = Brand.Navy, modifier = Modifier.size(16.dp))
        Text(
            text,
            style = MaterialTheme.typography.bodySmall,
            color = if (actionable) Brand.Navy else Brand.Slate,
        )
    }
}
