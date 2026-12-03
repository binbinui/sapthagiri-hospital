package com.sapthagiri.hospital.data

/**
 * Synthetic fixtures. Deliberately fictional, obviously disposable:
 * no real patient identity, contact or clinical content is present.
 * Replace with the hospital API once the patient app is connected.
 */
object SyntheticData {

    const val demoNotice =
        "Synthetic demo data — not a real patient and not medical advice."

    val patient = Patient(
        fullName = "Aarav Rao",
        mrNumber = "MR-2026-0042",
        dateOfBirth = "12 Apr 1985",
        bloodGroup = "O+",
        phone = "+91 90000 00042",
        address = "Sample address, Bengaluru 560090",
        primaryDoctor = "Dr. Anil Rao · General Medicine",
    )

    val records = listOf(
        MedicalRecord(
            id = "rec-1042",
            date = "24 Nov 2026",
            doctor = "Dr. Anil Rao",
            department = "General Medicine",
            diagnosis = "Stage 1 hypertension. BP 148/94 mmHg on two readings. ECG shows normal sinus rhythm.",
            prescription = "Amlodipine 5 mg once daily for 30 days.\nLow-salt diet. Review in two weeks.",
        ),
        MedicalRecord(
            id = "rec-0987",
            date = "03 Oct 2026",
            doctor = "Dr. Priya Menon",
            department = "Orthopaedics",
            diagnosis = "Lateral meniscus sprain, right knee (synthetic finding). No fracture on X-ray.",
            prescription = "Physiotherapy 3 sessions per week for 4 weeks.\nIbuprofen 400 mg when required.",
        ),
        MedicalRecord(
            id = "rec-0911",
            date = "18 Aug 2026",
            doctor = "Dr. Kiran Shetty",
            department = "General Surgery",
            diagnosis = "Post-operative review after laparoscopic cholecystectomy. Wound healed well.",
            prescription = "No new medicines. Return if fever above 38°C or pain increases.",
            discharged = true,
        ),
    )

    val bills = listOf(
        Bill(
            id = "b-2201",
            date = "24 Nov 2026",
            kind = "Pharmacy",
            status = BillStatus.Pending,
            lines = listOf(
                BillLine("Amlodipine 5 mg (tablet)", 30, 3.5),
                BillLine("Paracetamol 500 mg (tablet)", 10, 2.5),
                BillLine("Pantoprazole 40 mg (tablet)", 10, 6.5),
            ),
            note = "Raised automatically when the pharmacy dispensed your medicines.",
        ),
        Bill(
            id = "b-2144",
            date = "03 Oct 2026",
            kind = "Consultation",
            status = BillStatus.Paid,
            lines = listOf(
                BillLine("Orthopaedics consultation", 1, 700.0),
            ),
        ),
        Bill(
            id = "b-2088",
            date = "18 Aug 2026",
            kind = "Pharmacy",
            status = BillStatus.Paid,
            lines = listOf(
                BillLine("IV Normal Saline 500 ml (bottle)", 1, 45.0),
            ),
        ),
    )

    val appointments = listOf(
        Appointment(
            id = "a-501",
            doctor = "Dr. Anil Rao",
            department = "General Medicine",
            dateTime = "05 Dec 2026 · 10:30 AM",
            relative = "in 5 days",
            status = VisitStatus.Scheduled,
        ),
        Appointment(
            id = "a-442",
            doctor = "Dr. Priya Menon",
            department = "Orthopaedics",
            dateTime = "21 Nov 2026 · 04:00 PM",
            relative = "completed",
            status = VisitStatus.Completed,
        ),
        Appointment(
            id = "a-398",
            doctor = "Dr. Anil Rao",
            department = "General Medicine",
            dateTime = "12 Nov 2026 · 11:15 AM",
            relative = "cancelled",
            status = VisitStatus.Cancelled,
        ),
    )

    val outstanding: Double
        get() = bills.filter { it.status == BillStatus.Pending }.sumOf { it.total }

    val paidTotal: Double
        get() = bills.filter { it.status == BillStatus.Paid }.sumOf { it.total }

    val departments = listOf(
        "General Medicine",
        "General Surgery",
        "Orthopaedics",
        "Obstetrics & Gynaecology",
        "Paediatrics",
    )
}
