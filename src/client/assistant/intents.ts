/**
 * Navigation assistant — deterministic, offline intent matching.
 *
 * There is no model and no network call here: a hand-written keyword table
 * (English, Kannada, Hindi, Telugu, Tamil, plus romanised spellings) maps a
 * phrase to one destination in the app. If nothing matches, the assistant says
 * so and offers the destinations it does know.
 */

export type Lang = "en" | "kn" | "hi" | "te" | "ta";

export type Localized = Record<Lang, string>;

export interface Intent {
  id: string;
  /** Key inside the staff or portal navigation, e.g. "appointments". */
  key: string;
  /** English label shown on the chip. */
  label: string;
  keywords: string[];
  reply: Localized;
}

export const LANG_LABEL: Record<Lang, string> = {
  en: "English",
  kn: "ಕನ್ನಡ",
  hi: "हिन्दी",
  te: "తెలుగు",
  ta: "தமிழ்",
};

/** Order used by the voice language picker. */
export const LANGS: Lang[] = ["en", "kn", "hi", "te", "ta"];

/** Fixed answers for the four ways a voice turn can go wrong. */
export const VOICE_REPLIES: Record<"unsupported" | "blocked" | "nospeech" | "error", Localized> = {
  unsupported: {
    en: "Voice search needs Chrome or Edge. You can still type your question.",
    kn: "ಧ್ವನಿ ಹುಡುಕಾಟ Chrome ಅಥವಾ Edge ನಲ್ಲಿ ಮಾತ್ರ ಲಭ್ಯ. ಟೈಪ್ ಮಾಡಿಯೂ ಕೇಳಬಹುದು.",
    hi: "वॉइस सर्च Chrome या Edge में ही चलता है। आप टाइप करके भी पूछ सकते हैं।",
    te: "వాయిస్ సెర్చ్ Chrome లేదా Edge లోనే పనిచేస్తుంది. టైప్ చేసి కూడా అడగవచ్చు.",
    ta: "குரல் தேடல் Chrome அல்லது Edge இல் மட்டுமே. தட்டச்சு செய்தும் கேட்கலாம்.",
  },
  blocked: {
    en: "The microphone is blocked. Allow mic access for this site, then tap the mic again — or type instead.",
    kn: "ಮೈಕ್ರೊಫೋನ್ ನಿರ್ಬಂಧಿಸಲಾಗಿದೆ. ಸೈಟ್‌ಗೆ ಮೈಕ್ ಅನುಮತಿ ನೀಡಿ, ನಂತರ ಮತ್ತೆ ಮೈಕ್ ಒತ್ತಿ — ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.",
    hi: "माइक्रोफ़ोन ब्लॉक है। इस साइट को माइक की अनुमति दें, फिर माइक दबाएँ — या टाइप करें।",
    te: "మైక్రోఫోన్ నిరోధించబడింది. ఈ సైట్‌కు మైక్ అనుమతి ఇచ్చి, మళ్లీ మైక్ నొక్కండి — లేదా టైప్ చేయండి.",
    ta: "மைக்ரோஃபோன் தடுக்கப்பட்டுள்ளது. இந்த தளத்திற்கு மைக் அனுமதி தந்து, மீண்டும் மைக்கை அழுத்துங்கள் — அல்லது தட்டச்சு செய்யுங்கள்.",
  },
  nospeech: {
    en: "I didn't hear anything. Tap the mic and speak again.",
    kn: "ಏನೂ ಕೇಳಿಸಲಿಲ್ಲ. ಮೈಕ್ ಒತ್ತಿ ಮತ್ತೆ ಹೇಳಿ.",
    hi: "कुछ सुनाई नहीं दिया। माइक दबाकर फिर बोलिए।",
    te: "ఏమీ వినిపించలేదు. మైక్ నొక్కి మళ్లీ చెప్పండి.",
    ta: "எதுவும் கேட்கவில்லை. மைக்கை அழுத்தி மீண்டும் சொல்லுங்கள்.",
  },
  error: {
    en: "Voice search stopped. Please try again or type your question.",
    kn: "ಧ್ವನಿ ಹುಡುಕಾಟ ನಿಂತಿತು. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.",
    hi: "वॉइस सर्च रुक गया। फिर कोशिश करें या टाइप करें।",
    te: "వాయిస్ సెర్చ్ ఆగిపోయింది. మళ్లీ ప్రయత్నించండి లేదా టైప్ చేయండి.",
    ta: "குரல் தேடல் நின்றது. மீண்டும் முயலுங்கள் அல்லது தட்டச்சு செய்யுங்கள்.",
  },
};

const SCRIPT_RANGES: Array<[Lang, RegExp]> = [
  ["kn", /[\u0C80-\u0CFF]/g],
  ["te", /[\u0C00-\u0C7F]/g],
  ["ta", /[\u0B80-\u0BFF]/g],
  ["hi", /[\u0900-\u097F]/g],
];

/** Picks the script with the most characters; falls back to English. */
export function detectLanguage(text: string): Lang {
  let best: Lang = "en";
  let bestCount = 0;
  for (const [lang, pattern] of SCRIPT_RANGES) {
    const count = (text.match(pattern) ?? []).length;
    if (count > bestCount) {
      best = lang;
      bestCount = count;
    }
  }
  return best;
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hits(keyword: string, haystack: string): boolean {
  const ascii = /^[\x20-\x7E]+$/.test(keyword);
  // Latin words must match whole words ("bill" should not fire on "billingx").
  return ascii
    ? ` ${haystack} `.includes(` ${keyword} `)
    : haystack.includes(keyword);
}

function replyOf(en: string, kn: string, hi: string, te: string, ta: string): Localized {
  return {
    en: `Opening ${en}…`,
    kn: `${kn} ತೆರೆಯುತ್ತಿದ್ದೇನೆ…`,
    hi: `${hi} खोल रहा हूँ…`,
    te: `${te} తెరుస్తున్నాను…`,
    ta: `${ta} திறக்கிறேன்…`,
  };
}

const APPOINTMENTS: Localized = {
  en: "Appointments",
  kn: "ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಪುಟ",
  hi: "अपॉइंटमेंट पेज",
  te: "అపాయింట్‌మెంట్ పేజీ",
  ta: "சந்திப்பு பக்கம்",
};

const RECORDS: Localized = {
  en: "Medical records",
  kn: "ವೈದ್ಯಕೀಯ ದಾಖಲೆಗಳು",
  hi: "मेडिकल रिकॉर्ड",
  te: "వైద్య రికార్డులు",
  ta: "மருத்துவப் பதிவுகள்",
};

const BILLS: Localized = {
  en: "Bills",
  kn: "ಬಿಲ್‌ಗಳು",
  hi: "बिल",
  te: "బిల్లులు",
  ta: "பில்கள்",
};

const PROFILE: Localized = {
  en: "Profile",
  kn: "ಪ್ರೊಫೈಲ್",
  hi: "प्रोफ़ाइल",
  te: "ప్రొఫైల్",
  ta: "சுயவிவரம்",
};

const HOME: Localized = {
  en: "Home",
  kn: "ಮುಖಪುಟ",
  hi: "होम",
  te: "హోమ్",
  ta: "முகப்பு",
};

const PATIENTS: Localized = {
  en: "Patients",
  kn: "ರೋಗಿಗಳ ಪಟ್ಟಿ",
  hi: "मरीज़ सूची",
  te: "రోగుల జాబితా",
  ta: "நோயாளர் பட்டியல்",
};

const PHARMACY: Localized = {
  en: "Pharmacy",
  kn: "ಔಷಧಿ ವಿಭಾಗ",
  hi: "फार्मेसी",
  te: "ఫార్మసీ",
  ta: "மருந்தகம்",
};

const BILLING: Localized = {
  en: "Billing",
  kn: "ಬಿಲ್ಲಿಂಗ್",
  hi: "बिलिंग",
  te: "బిల్లింగ్",
  ta: "பில்லிங்",
};

const ADMIN: Localized = {
  en: "Administration",
  kn: "ನಿರ್ವಹಣೆ",
  hi: "प्रशासन",
  te: "నిర్వహణ",
  ta: "நிர்வாகம்",
};

const DASHBOARD: Localized = {
  en: "Dashboard",
  kn: "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
  hi: "डैशबोर्ड",
  te: "డాష్‌బోర్డ్",
  ta: "டாஷ்போர்டு",
};

const opening = (label: Localized): Localized =>
  replyOf(label.en, label.kn, label.hi, label.te, label.ta);

export const PATIENT_INTENTS: Intent[] = [
  {
    id: "book",
    key: "visits",
    label: "Book an appointment",
    keywords: [
      "book appointment",
      "book an appointment",
      "book a visit",
      "new appointment",
      "schedule",
      "appointment",
      "apointment",
      "doctor",
      "daktar",
      "vydya",
      "veydya",
      "अपॉइंटमेंट",
      "अपॉइंटमेंट बुक",
      "डॉक्टर",
      "दिखाना",
      "ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್",
      "ಡಾಕ್ಟರ್",
      "ವೈದ್ಯರು",
      "ಭೇಟಿ",
      "అపాయింట్‌మెంట్",
      "డాక్టర్",
      "సందర్శన",
      "சந்திப்பு",
      "மருத்துவர்",
      "appointment book karna",
      "appointment maadbeku",
      "appointment cheyali",
      "appointment pannanum",
    ],
    reply: opening(APPOINTMENTS),
  },
  {
    id: "records",
    key: "records",
    label: "My medical records",
    keywords: [
      "records",
      "medical record",
      "medical records",
      "my records",
      "report",
      "reports",
      "prescription",
      "test result",
      "lab report",
      "रिपोर्ट",
      "रिकॉर्ड",
      "पर्ची",
      "दवा पर्ची",
      "ವರದಿ",
      "ದಾಖಲೆ",
      "ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್",
      "రిపోర్ట్",
      "రికార్డ్",
      "నివేదిక",
      "அறிக்கை",
      "பதிவு",
      "record",
      "report chahiye",
      "dakhale",
    ],
    reply: opening(RECORDS),
  },
  {
    id: "bills",
    key: "bills",
    label: "My bills",
    keywords: [
      "bill",
      "bills",
      "pay",
      "payment",
      "balance",
      "dues",
      "outstanding",
      "invoice",
      "बिल",
      "भुगतान",
      "पैसा",
      "ಬಿಲ್",
      "ಬಿಲ್ಲು",
      "ಹಣ",
      "ಪಾವತಿ",
      "బిల్",
      "బిల్లు",
      "చెల్లింపు",
      "బాకీ",
      "பில்",
      "கட்டணம்",
      "billu",
      "paisa",
      "dabbu",
      "dabbulu",
    ],
    reply: opening(BILLS),
  },
  {
    id: "profile",
    key: "profile",
    label: "My profile",
    keywords: [
      "profile",
      "my details",
      "my info",
      "account",
      "my address",
      "my phone",
      "प्रोफ़ाइल",
      "जानकारी",
      "ಪ್ರೊಫೈಲ್",
      "ಮಾಹಿತಿ",
      "ప్రొఫైల్",
      "விவரம்",
      "சுயவிவரம்",
    ],
    reply: opening(PROFILE),
  },
  {
    id: "home",
    key: "home",
    label: "Home",
    keywords: ["home", "start", "main page", "dashboard", "होम", "ಮುಖಪುಟ", "హోమ్", "முகப்பு"],
    reply: opening(HOME),
  },
  {
    id: "help",
    key: "help",
    label: "Contact the hospital",
    keywords: [
      "emergency",
      "ambulance",
      "contact",
      "phone number",
      "hospital number",
      "address",
      "आपातकाल",
      "एम्बुलेंस",
      "फोन",
      "पता",
      "ತುರ್ತು",
      "ಆಂಬ್ಯುಲೆನ್ಸ್",
      "ಫೋನ್",
      "విభాగం",
      "అత్యవసర",
      "అంబులెన్స్",
      "ఫోన్",
      "அவசர",
      "ஆம்புலன்ஸ்",
      "தொலைபேசி",
      "ambulance",
    ],
    reply: {
      en: "24/7 emergency: +91 88844 39132 · helpdesk@simsrc.edu.in — I can also open your profile, which shows the hospital address.",
      kn: "24/7 ತುರ್ತು ಸಹಾಯ: +91 88844 39132 · helpdesk@simsrc.edu.in — ಆಸ್ಪತ್ರೆಯ ವಿಳಾಸ ನಿಮ್ಮ ಪ್ರೊಫೈಲ್‌ನಲ್ಲಿದೆ.",
      hi: "24/7 आपातकाल: +91 88844 39132 · helpdesk@simsrc.edu.in — अस्पताल का पता आपकी प्रोफ़ाइल में है।",
      te: "24/7 అత్యవసరం: +91 88844 39132 · helpdesk@simsrc.edu.in — ఆసుపత్రి చిరునామా మీ ప్రొఫైల్‌లో ఉంది.",
      ta: "24/7 அவசரம்: +91 88844 39132 · helpdesk@simsrc.edu.in — மருத்துவமனை முகவரி உங்கள் சுயவிவரத்தில் உள்ளது.",
    },
  },
  {
    id: "security",
    key: "profile",
    label: "How records are protected",
    keywords: [
      "secure",
      "security",
      "private",
      "privacy",
      "encryption",
      "encrypted",
      "who can see",
      "सुरक्षित",
      "गोपनीयता",
      "ಭದ್ರತೆ",
      "ಗೋಪ್ಯತೆ",
      "భద్రత",
      "గోప్యత",
      "பாதுகாப்பு",
      "தனியுரிமை",
    ],
    reply: {
      en: "Only you and your treating doctor can unseal a record — it is decrypted on your device, never on the server. Opening your profile.",
      kn: "ನಿಮ್ಮ ಮತ್ತು ಚಿಕಿತ್ಸೆ ನೀಡುವ ವೈದ್ಯರಿಗೆ ಮಾತ್ರ ದಾಖಲೆ ತೆರೆಯಬಹುದು — ಅದು ನಿಮ್ಮ ಸಾಧನದಲ್ಲಿ ಮಾತ್ರ ಡೀಕ್ರಿಪ್ಟ್ ಆಗುತ್ತದೆ.",
      hi: "सिर्फ़ आप और आपके इलाज करने वाले डॉक्टर ही रिकॉर्ड खोल सकते हैं — यह आपके डिवाइस पर डिक्रिप्ट होता है।",
      te: "మీరు మరియు మీకు చికిత్స చేసే వైద్యుడు మాత్రమే రికార్డును తెరవగలరు — అది మీ పరికరంలోనే డీక్రిప్ట్ అవుతుంది.",
      ta: "நீங்களும் சிகிச்சை அளிக்கும் மருத்துவரும் மட்டுமே பதிவைத் திறக்க முடியும் — அது உங்கள் சாதனத்திலேயே பிரிக்கப்படுகிறது.",
    },
  },
];

export const STAFF_INTENTS: Intent[] = [
  {
    id: "dashboard",
    key: "dashboard",
    label: "Dashboard",
    keywords: ["dashboard", "home", "overview", "summary", "डैशबोर्ड", "ಡ್ಯಾಶ್‌ಬೋರ್ಡ್", "ಡ್ಯಾಶ್ಬೋರ್ಡ್", "డాష్‌బోర్డ్", "டாஷ்போர்டு"],
    reply: opening(DASHBOARD),
  },
  {
    id: "appointments",
    key: "appointments",
    label: "Appointments",
    keywords: [
      "appointment",
      "appointments",
      "booking",
      "schedule",
      "अपॉइंटमेंट",
      "ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್",
      "అపాయింట్‌మెంట్",
      "சந்திப்பு",
    ],
    reply: opening(APPOINTMENTS),
  },
  {
    id: "patients",
    key: "patients",
    label: "Patients",
    keywords: ["patient", "patients", "patient list", "रोगी", "मरीज़", "ರೋಗಿ", "రోగి", "நோயாளி"],
    reply: opening(PATIENTS),
  },
  {
    id: "records",
    key: "records",
    label: "Medical records",
    keywords: ["record", "records", "medical records", "notes", "prescription", "रिकॉर्ड", "रिपोर्ट", "ದಾಖಲೆ", "రికార్డ్", "பதிவுகள்"],
    reply: opening(RECORDS),
  },
  {
    id: "pharmacy",
    key: "pharmacy",
    label: "Pharmacy",
    keywords: [
      "pharmacy",
      "medicine",
      "medicines",
      "stock",
      "dispense",
      "दवा",
      "फार्मेसी",
      "स्टॉक",
      "ಔಷಧಿ",
      "ಫಾರ್ಮಸಿ",
      "మందు",
      "ఫార్మసీ",
      "மருந்து",
      "மருந்தகம்",
    ],
    reply: opening(PHARMACY),
  },
  {
    id: "billing",
    key: "billing",
    label: "Billing",
    keywords: ["billing", "bill", "bills", "payment", "invoice", "बिल", "बिलिंग", "ಬಿಲ್", "బిల్లు", "பில்"],
    reply: opening(BILLING),
  },
  {
    id: "admin",
    key: "admin",
    label: "Administration",
    keywords: ["admin", "administration", "users", "departments", "audit", "एडमिन", "प्रशासन", "ನಿರ್ವಹಣೆ", "అడ్మిన్", "நிர்வாகம்"],
    reply: opening(ADMIN),
  },
];

export const HELP_REPLY: Localized = {
  en: "I only guide you around this app — no internet lookups. Ask for a page, for example “book an appointment”, “my bills”, “records”, or “pharmacy”.",
  kn: "ನಾನು ಈ ಆ್ಯಪ್‌ನಲ್ಲಿ ಮಾರ್ಗದರ್ಶನ ಮಾಡುತ್ತೇನೆ — ಇಂಟರ್ನೆಟ್ ಹುಡುಕಾಟ ಇಲ್ಲ. ಉದಾಹರಣೆ: “ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್”, “ಬಿಲ್”, “ದಾಖಲೆಗಳು”.",
  hi: "मैं सिर्फ़ इस ऐप में रास्ता दिखाता हूँ — इंटरनेट पर कुछ नहीं ढूँढता। जैसे “अपॉइंटमेंट”, “बिल”, “रिकॉर्ड”।",
  te: "నేను ఈ యాప్‌లోనే మార్గనిర్దేశం చేస్తాను — ఇంటర్నెట్ వెతుకుడు లేదు. ఉదా: “అపాయింట్‌మెంట్”, “బిల్లు”, “రికార్డులు”.",
  ta: "நான் இந்த ஆப்ஸில் மட்டும் வழிகாட்டுவேன் — இணையத் தேடல் இல்லை. எ.கா: “சந்திப்பு”, “பில்”, “பதிவுகள்”.",
};

export const GREETING_REPLY: Localized = {
  en: "Hello! Tell me where you want to go and I'll take you there.",
  kn: "ನಮಸ್ಕಾರ! ನೀವು ಎಲ್ಲಿಗೆ ಹೋಗಬೇಕು ಎಂದು ಹೇಳಿ, ನಾನು ಕರೆದೊಯ್ಯುತ್ತೇನೆ.",
  hi: "नमस्ते! आप कहाँ जाना चाहते हैं बताइए, मैं वहाँ ले चलूँगा।",
  te: "నమస్కారం! మీరు ఎక్కడికి వెళ్లాలనుకుంటున్నారో చెప్పండి, నేను తీసుకెళ్తాను.",
  ta: "வணக்கம்! எங்கு செல்ல வேண்டும் என்று சொல்லுங்கள், நான் அழைத்துச் செல்கிறேன்.",
};

export const UNKNOWN_REPLY: Localized = {
  en: "I didn't catch that. I only guide you inside this app — try “book an appointment”, “my bills”, “records” or “pharmacy”.",
  kn: "ಅರ್ಥವಾಗಲಿಲ್ಲ. ನಾನು ಈ ಆ್ಯಪ್‌ನಲ್ಲಿ ಮಾತ್ರ ಮಾರ್ಗದರ್ಶನ ಮಾಡುತ್ತೇನೆ — “ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್”, “ಬಿಲ್”, “ದಾಖಲೆಗಳು” ಎಂದು ಹೇಳಿ.",
  hi: "समझ नहीं आया। मैं सिर्फ़ इस ऐप में रास्ता दिखाता हूँ — “अपॉइंटमेंट”, “बिल”, “रिकॉर्ड” कहिए।",
  te: "అర్థం కాలేదు. నేను ఈ యాప్‌లోనే మార్గనిర్దేశం చేస్తాను — “అపాయింట్‌మెంట్”, “బిల్లు”, “రికార్డులు” అని చెప్పండి.",
  ta: "புரியவில்லை. நான் இந்த ஆப்ஸில் மட்டும் வழிகாட்டுவேன் — “சந்திப்பு”, “பில்”, “பதிவுகள்” என்று சொல்லுங்கள்.",
};

const GREETINGS = ["hi", "hello", "hey", "namaste", "namaskara", "namaskaram", "vanakkam", "ನಮಸ್ಕಾರ", "नमस्ते", "నమస్కారం", "வணக்கம்"];

const HELP_WORDS = ["help", "what can you do", "options", "menu", "guide", "सहायता", "मदद", "ಸಹಾಯ", "సహాయం", "உதவி"];

export interface Understanding {
  intent: Intent | null;
  lang: Lang;
  /** Set when the phrase was a greeting or an explicit help request. */
  kind: "intent" | "greeting" | "help" | "unknown";
}

export function understand(text: string, intents: Intent[]): Understanding {
  const lang = detectLanguage(text);
  const haystack = normalize(text);

  let best: Intent | null = null;
  let bestScore = 0;
  for (const intent of intents) {
    let score = 0;
    for (const keyword of intent.keywords) {
      const normalized = normalize(keyword);
      if (normalized && hits(normalized, haystack)) {
        // Longer, multi-word phrases are more specific than single words.
        score += normalized.length + (normalized.includes(" ") ? 4 : 0);
      }
    }
    if (score > bestScore) {
      best = intent;
      bestScore = score;
    }
  }

  if (best) return { intent: best, lang, kind: "intent" };

  const words = ` ${haystack} `;
  if (HELP_WORDS.some((word) => words.includes(` ${word} `))) {
    return { intent: null, lang, kind: "help" };
  }
  if (GREETINGS.some((word) => words.includes(` ${word} `))) {
    return { intent: null, lang, kind: "greeting" };
  }
  return { intent: null, lang, kind: "unknown" };
}

export function localized(reply: Localized, lang: Lang): string {
  return reply[lang] ?? reply.en;
}
