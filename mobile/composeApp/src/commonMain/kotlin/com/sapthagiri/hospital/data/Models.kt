package com.sapthagiri.hospital.data

/**
 * Patient-facing domain model for the Sapthagiri patient app.
 *
 * Everything surfaced in this build is SYNTHETIC: the names, MR numbers,
 * diagnoses and prescriptions below are invented for demonstration and must
 * never be treated as clinical data. When this app is wired to the hospital
 * API, these types become the DTOs for the encrypted records endpoint —
 * diagnosis and prescription arrive as ciphertext and are opened on-device.
 */

data class Patient(
    val fullName: String,
    val mrNumber: String,
    val dateOfBirth: String,
    val bloodGroup: String,
    val phone: String,
    val address: String,
    val primaryDoctor: String,
)

enum class BillStatus(val label: String) { Pending("Pending"), Paid("Paid") }

enum class VisitStatus(val label: String) {
    Scheduled("Scheduled"),
    Completed("Completed"),
    Cancelled("Cancelled"),
}

data class MedicalRecord(
    val id: String,
    val date: String,
    val doctor: String,
    val department: String,
    val diagnosis: String,
    val prescription: String,
    val discharged: Boolean = false,
)

data class BillLine(
    val label: String,
    val quantity: Int,
    val unitPrice: Double,
)

data class Bill(
    val id: String,
    val date: String,
    val kind: String,
    val status: BillStatus,
    val lines: List<BillLine>,
    val note: String? = null,
) {
    val total: Double get() = lines.sumOf { it.quantity * it.unitPrice }
}

data class Appointment(
    val id: String,
    val doctor: String,
    val department: String,
    val dateTime: String,
    val relative: String,
    val status: VisitStatus,
)
