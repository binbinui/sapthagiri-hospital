package com.sapthagiri.hospital.ui.assistant

import com.sapthagiri.hospital.ui.AppTab

/**
 * The patient app's navigation assistant: a fixed keyword table, no model and
 * no network. English, Kannada, Hindi, Telugu and Tamil (script and romanised)
 * phrases map to one tab, or to a short fixed answer.
 */
enum class Lang(val label: String) {
    EN("English"),
    KN("ಕನ್ನಡ"),
    HI("हिन्दी"),
    TE("తెలుగు"),
    TA("தமிழ்"),
}

data class NavIntent(
    val tab: AppTab,
    val label: String,
    val keywords: List<String>,
    val reply: Map<Lang, String>,
)

sealed interface AssistantReply {
    val lang: Lang

    data class Navigate(override val lang: Lang, val intent: NavIntent) : AssistantReply
    data class Message(override val lang: Lang, val text: String) : AssistantReply
}

private fun replies(en: String, kn: String, hi: String, te: String, ta: String): Map<Lang, String> =
    mapOf(Lang.EN to en, Lang.KN to kn, Lang.HI to hi, Lang.TE to te, Lang.TA to ta)

private fun opening(en: String, kn: String, hi: String, te: String, ta: String): Map<Lang, String> =
    replies(
        "Opening $en…",
        "$kn ತೆರೆಯುತ್ತಿದ್ದೇನೆ…",
        "$hi खोल रहा हूँ…",
        "$te తెరుస్తున్నాను…",
        "$ta திறக்கிறேன்…",
    )

object AssistantEngine {

    val intents: List<NavIntent> = listOf(
        NavIntent(
            tab = AppTab.Visits,
            label = "Book an appointment",
            keywords = listOf(
                "book appointment", "book an appointment", "appointment", "apointment", "doctor",
                "daktar", "vydya", "veydya", "अपॉइंटमेंट", "डॉक्टर", "दिखाना",
                "ಅಪಾಯಿಂಟ್ಮೆಂಟ್", "ಡಾಕ್ಟರ್", "ವೈದ್ಯರು", "ಭೇಟಿ",
                "అపాయింట్మెంట్", "డాక్టర్", "సందర్శన", "சந்திப்பு", "மருத்துவர்",
                "appointment maadbeku", "appointment cheyali", "appointment book karna",
            ),
            reply = opening(
                "Appointments",
                "ಅಪಾಯಿಂಟ್ಮೆಂಟ್ ಪುಟ",
                "अपॉइंटमेंट पेज",
                "అపాయింట్మెంట్ పేజీ",
                "சந்திப்பு பக்கம்",
            ),
        ),
        NavIntent(
            tab = AppTab.Records,
            label = "My medical records",
            keywords = listOf(
                "records", "record", "medical record", "medical records", "report", "reports",
                "prescription", "test result", "रिपोर्ट", "रिकॉर्ड", "पर्ची",
                "ವರದಿ", "ದಾಖಲೆ", "రిపోర్ట్", "రికార్డ్", "నివేదిక",
                "அறிக்கை", "பதிவு",
            ),
            reply = opening(
                "Medical records",
                "ವೈದ್ಯಕೀಯ ದಾಖಲೆಗಳು",
                "मेडिकल रिकॉर्ड",
                "వైద్య రికార్డులు",
                "மருத்துவப் பதிவுகள்",
            ),
        ),
        NavIntent(
            tab = AppTab.Bills,
            label = "My bills",
            keywords = listOf(
                "bill", "bills", "billu", "pay", "payment", "balance", "dues", "outstanding",
                "बिल", "भुगतान", "पैसा", "ಬಿಲ್", "ಬಿಲ್ಲು", "ಹಣ", "ಪಾವತಿ",
                "బిల్", "బిల్లు", "చెల్లింపు", "బాకీ", "பில்", "கட்டணம்",
                "paisa", "dabbu", "dabbulu",
            ),
            reply = opening("Bills", "ಬಿಲ್ಗಳು", "बिल", "బిల్లులు", "பில்கள்"),
        ),
        NavIntent(
            tab = AppTab.Profile,
            label = "My profile",
            keywords = listOf(
                "profile", "my details", "my info", "account", "my address", "my phone",
                "प्रोफ़ाइल", "जानकारी", "ಪ್ರೊಫೈಲ್", "ಮಾಹಿತಿ", "ప్రొఫైల్", "விவரம்", "சுயவிவரம்",
            ),
            reply = opening("Profile", "ಪ್ರೊಫೈಲ್", "प्रोफ़ाइल", "ప్రొఫైల్", "சுயவிவரம்"),
        ),
        NavIntent(
            tab = AppTab.Home,
            label = "Home",
            keywords = listOf("home", "start", "main page", "dashboard", "होम", "ಮುಖಪುಟ", "హోమ్", "முகப்பு"),
            reply = opening("Home", "ಮುಖಪುಟ", "होम", "హోమ్", "முகப்பு"),
        ),
    )

    private val helpReply = replies(
        "I only guide you around this app — no internet lookups. Ask for a screen, for example “book an appointment”, “my bills” or “records”.",
        "ನಾನು ಈ ಆ್ಯಪ್ನಲ್ಲಿ ಮಾತ್ರ ಮಾರ್ಗದರ್ಶನ ಮಾಡುತ್ತೇನೆ — ಇಂಟರ್ನೆಟ್ ಹುಡುಕಾಟ ಇಲ್ಲ. ಉದಾ: “ಅಪಾಯಿಂಟ್ಮೆಂಟ್”, “ಬಿಲ್”, “ದಾಖಲೆಗಳು”.",
        "मैं सिर्फ़ इस ऐप में रास्ता दिखाता हूँ — इंटरनेट पर कुछ नहीं ढूँढता। जैसे “अपॉइंटमेंट”, “बिल”, “रिकॉर्ड”।",
        "నేను ఈ యాప్లోనే మార్గనిర్దేశం చేస్తాను — ఇంటర్నెట్ వెతుకుడు లేదు. ఉదా: “అపాయింట్మెంట్”, “బిల్లు”, “రికార్డులు”.",
        "நான் இந்த ஆப்ஸில் மட்டும் வழிகாட்டுவேன் — இணையத் தேடல் இல்லை. எ.கா: “சந்திப்பு”, “பில்”, “பதிவுகள்”.",
    )

    private val greetingReply = replies(
        "Namaskara! Tell me where you want to go and I'll take you there.",
        "ನಮಸ್ಕಾರ! ನೀವು ಎಲ್ಲಿಗೆ ಹೋಗಬೇಕು ಎಂದು ಹೇಳಿ, ನಾನು ಕರೆದೊಯ್ಯುತ್ತೇನೆ.",
        "नमस्ते! आप कहाँ जाना चाहते हैं बताइए, मैं वहाँ ले चलूँगा।",
        "నమస్కారం! మీరు ఎక్కడికి వెళ్లాలనుకుంటున్నారో చెప్పండి, నేను తీసుకెళ్తాను.",
        "வணக்கம்! எங்கு செல்ல வேண்டும் என்று சொல்லுங்கள், நான் அழைத்துச் செல்கிறேன்.",
    )

    private val unknownReply = replies(
        "I didn't catch that. Try “book an appointment”, “my bills”, “records” or “profile”.",
        "ಅರ್ಥವಾಗಲಿಲ್ಲ. “ಅಪಾಯಿಂಟ್ಮೆಂಟ್”, “ಬಿಲ್”, “ದಾಖಲೆಗಳು” ಎಂದು ಹೇಳಿ.",
        "समझ नहीं आया। “अपॉइंटमेंट”, “बिल”, “रिकॉर्ड” कहिए।",
        "అర్థం కాలేదు. “అపాయింట్మెంట్”, “బిల్లు”, “రికార్డులు” అని చెప్పండి.",
        "புரியவில்லை. “சந்திப்பு”, “பில்”, “பதிவுகள்” என்று சொல்லுங்கள்.",
    )

    private val helpWords = listOf("help", "what can you do", "options", "menu", "guide", "सहायता", "ಮದದ", "ಸಹಾಯ", "సహాయం", "உதவி")
    private val greetings = listOf("hi", "hello", "hey", "namaste", "namaskara", "namaskaram", "vanakkam", "ನಮಸ್ಕಾರ", "नमस्ते", "నమస్కారం", "வணக்கம்")

    private val scriptPatterns = listOf(
        Lang.KN to Regex("[\\u0C80-\\u0CFF]"),
        Lang.TE to Regex("[\\u0C00-\\u0C7F]"),
        Lang.TA to Regex("[\\u0B80-\\u0BFF]"),
        Lang.HI to Regex("[\\u0900-\\u097F]"),
    )

    private val latinOnly = Regex("^[\\x20-\\x7E]+$")
    private val punctuation = Regex("[^\\p{L}\\p{N}\\s]")
    private val whitespace = Regex("\\s+")

    fun detectLanguage(text: String): Lang {
        var best = Lang.EN
        var bestCount = 0
        for ((lang, pattern) in scriptPatterns) {
            val count = pattern.findAll(text).count()
            if (count > bestCount) {
                best = lang
                bestCount = count
            }
        }
        return best
    }

    private fun normalize(text: String): String =
        text.lowercase().replace(punctuation, " ").replace(whitespace, " ").trim()

    private fun matches(keyword: String, haystack: String): Boolean =
        if (latinOnly.matches(keyword)) {
            " $haystack ".contains(" $keyword ")
        } else {
            haystack.contains(keyword)
        }

    fun respond(text: String): AssistantReply {
        val lang = detectLanguage(text)
        val haystack = normalize(text)

        var best: NavIntent? = null
        var bestScore = 0
        for (intent in intents) {
            var score = 0
            for (keyword in intent.keywords) {
                val normalized = normalize(keyword)
                if (normalized.isNotEmpty() && matches(normalized, haystack)) {
                    score += normalized.length + if (normalized.contains(" ")) 4 else 0
                }
            }
            if (score > bestScore) {
                best = intent
                bestScore = score
            }
        }

        if (best != null) return AssistantReply.Navigate(lang, best)

        val padded = " $haystack "
        if (helpWords.any { padded.contains(" $it ") }) {
            return AssistantReply.Message(lang, helpReply[lang] ?: helpReply.getValue(Lang.EN))
        }
        if (greetings.any { padded.contains(" $it ") }) {
            return AssistantReply.Message(lang, greetingReply[lang] ?: greetingReply.getValue(Lang.EN))
        }
        return AssistantReply.Message(lang, unknownReply[lang] ?: unknownReply.getValue(Lang.EN))
    }

    private val voiceFailedReply = replies(
        "I didn't hear anything. Tap the mic and speak again.",
        "ಏನೂ ಕೇಳಿಸಲಿಲ್ಲ. ಮೈಕ್ ಒತ್ತಿ ಮತ್ತೆ ಹೇಳಿ.",
        "कुछ सुनाई नहीं दिया। माइक दबाकर फिर बोलिए।",
        "ఏమీ వినిపించలేదు. మైక్ నొక్కి మళ్లీ చెప్పండి.",
        "எதுவும் கேட்கவில்லை. மைக்கை அழுத்தி மீண்டும் சொல்லுங்கள்.",
    )

    /** Shown when a voice turn ended without any words being recognised. */
    fun voiceFailed(lang: Lang): String =
        voiceFailedReply[lang] ?: voiceFailedReply.getValue(Lang.EN)
}
