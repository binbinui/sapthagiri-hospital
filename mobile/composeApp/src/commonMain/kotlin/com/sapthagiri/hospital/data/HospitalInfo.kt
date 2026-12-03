package com.sapthagiri.hospital.data

/**
 * Public, institution-level facts from the hospital's website
 * (sapthagirihospitals.com): bed and staffing figures, the five departments
 * and the public contact channels. No patient stories, staff biographies or
 * photos are reproduced — and every record in this app is synthetic.
 */
object HospitalInfo {

    data class Department(val name: String, val blurb: String)

    data class Stat(val value: String, val label: String)

    const val name = "Sapthagiri Super Speciality Hospital"
    const val tagline = "Where excellence meets compassionate care"
    const val established = 2005
    const val website = "https://sapthagirihospitals.com"

    val stats = listOf(
        Stat("1,700+", "beds"),
        Stat("800+", "doctors"),
        Stat("2,700+", "staff"),
        Stat("24/7", "emergency & ICU"),
    )

    val departments = listOf(
        Department("General Medicine", "Everyday health, chronic conditions and preventive check-ups."),
        Department("General Surgery", "Minimally invasive and complex surgery, with recovery care."),
        Department("Orthopaedics", "Joint replacement, fractures, sports injuries and rehabilitation."),
        Department("Obstetrics & Gynaecology", "Maternity, gynaecological care and women's wellness."),
        Department("Paediatrics", "Newborn to teen care, vaccinations and growth checks."),
    )

    const val address = "15, Hesarghatta Rd, Navy Layout, Chikkasandra, Chikkabanavara, Bengaluru 560090"

    /** Chikkabanavara campus: the coordinates the hospital's contact page maps to. */
    const val latitude = 13.0706389
    const val longitude = 77.5024795

    /**
     * Handed to the phone's map app, so directions open in Google Maps when it
     * is installed and in the browser when it is not.
     */
    val directionsUrl = "https://www.google.com/maps/dir/?api=1&destination=$latitude,$longitude"

    /** Dial and mail links, so the contact rows can hand off to the phone's apps. */
    val emergencyDialUrl = "tel:" + emergency.filter { !it.isWhitespace() }
    val helpdeskMailUrl = "mailto:$helpdesk"
    const val emergency = "+91 88844 39132"
    const val helpdesk = "helpdesk@simsrc.edu.in"

    const val note =
        "Public information from the hospital's website. Every record, bill and appointment in this demo is synthetic."
}