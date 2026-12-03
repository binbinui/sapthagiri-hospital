import { HOSPITAL } from "../hospital";

/**
 * The hospital's own location, rendered from the address published on
 * sapthagirihospitals.com (15, Hesarghatta Rd, Chikkabanavara). The map is a
 * plain Google Maps embed, so it needs no API key; `loading="lazy"` keeps the
 * iframe off the network until the card scrolls into view.
 */
export function HospitalMap({ height = 200 }: { height?: number }) {
  const { contact, location } = HOSPITAL;

  return (
    <div className="map-card">
      <div className="map-frame" style={{ height }}>
        <iframe
          title={`Map to ${HOSPITAL.name}, Chikkabanavara`}
          src={location.embed}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
        />
      </div>
      <div className="map-foot">
        <div>
          <strong>{contact.address}</strong>
          <span className="muted small">
            Open 24 hours · Emergency{" "}
            <a href={`tel:${contact.emergency.replace(/\s/g, "")}`}>{contact.emergency}</a>
          </span>
        </div>
        <a className="link-btn" href={location.directions} target="_blank" rel="noreferrer">
          Directions
        </a>
      </div>
    </div>
  );
}
