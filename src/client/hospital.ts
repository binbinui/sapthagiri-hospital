/**
 * Public, institution-level facts about the hospital, taken from its own
 * website (sapthagirihospitals.com). Only non-personal information is kept
 * here: no patient stories, no staff biographies, no photos. Department
 * blurbs are short paraphrases of the published descriptions, not copies.
 *
 * Nothing in this file describes a real patient — every record, bill and
 * appointment in this demo is synthetic.
 */
export interface Department {
  name: string;
  blurb: string;
}

// The Chikkabanavara campus, as listed on the hospital's own contact page.
const LAT = 13.0706389;
const LNG = 77.5024795;
// A box about 1.6 km wide around the pin, framed the same way the map was tuned.
const BBOX = [LNG - 0.008, LAT - 0.005, LNG + 0.008, LAT + 0.005].map((n) => n.toFixed(5)).join("%2C");

export const HOSPITAL = {
  name: "Sapthagiri Super Speciality Hospital",
  shortName: "Sapthagiri",
  tagline: "Where excellence meets compassionate care",
  site: "https://sapthagirihospitals.com",
  since: 2005,
  stats: [
    { value: "1,700+", label: "beds" },
    { value: "800+", label: "doctors" },
    { value: "2,700+", label: "staff" },
    { value: "24/7", label: "emergency & ICU" },
  ] as const,
  departments: [
    { name: "General Medicine", blurb: "Everyday health, chronic conditions and preventive check-ups." },
    { name: "General Surgery", blurb: "Minimally invasive and complex surgery, with recovery care." },
    { name: "Orthopaedics", blurb: "Joint replacement, fractures, sports injuries and rehabilitation." },
    { name: "Obstetrics & Gynaecology", blurb: "Maternity, gynaecological care and women's wellness." },
    { name: "Paediatrics", blurb: "Newborn to teen care, vaccinations and growth checks." },
  ] as Department[],
  // Both map links come from the one pair of coordinates, so the pin can never
  // drift away from the address above.
  location: {
    // OpenStreetMap's keyless embed: static tiles, no cookies or consent wall,
    // which makes it the dependable one to ship inside the app.
    embed: `https://www.openstreetmap.org/export/embed.html?bbox=${BBOX}&layer=mapnik&marker=${LAT}%2C${LNG}`,
    directions: `https://www.google.com/maps/dir/?api=1&destination=${LAT},${LNG}`,
  },
  contact: {
    address: "15, Hesarghatta Rd, Navy Layout, Chikkasandra, Chikkabanavara, Bengaluru 560090",
    emergency: "+91 88844 39132",
    helpdesk: "helpdesk@simsrc.edu.in",
    frontDesk: ["+91 96069 97351", "+91 96069 97352", "+91 96069 97353", "+91 96069 97355"],
  },
  note:
    "Public information from the hospital's website. Every patient record, appointment and bill in this demo is synthetic.",
};