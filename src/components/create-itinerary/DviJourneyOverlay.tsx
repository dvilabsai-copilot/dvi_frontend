import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useLocation } from "react-router-dom";
import {
  cancelDviJourney, dismissArrivedDviJourney, getDviJourneySnapshot,
  subscribeDviJourney, type DviJourneySnapshot,
} from "@/lib/dviJourneyEvents";
import { ARRIVAL_MS, DEPARTURE_MS, SUCCESS_MS, MIN_ROAD_MS, cinematicStage, placeTransport, type JourneyTransport } from "./cinematicJourneyPolicy";
import "./dviJourneyOverlay.css";

const assetBase = `${import.meta.env.BASE_URL}assets/dvi-cinematic/`;
const vehicleBase = `${import.meta.env.BASE_URL}assets/dvi-journey/`;


function useReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!media) return;
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

function Scene({ stage, transport }: { stage: "arrival" | "road" | "departure"; transport: JourneyTransport }) {
  const airport = transport === "plane";
  const car = transport === "car";
  const [backgroundFailed, setBackgroundFailed] = useState(false);
  const [vehicleFailed, setVehicleFailed] = useState(false);
  const rollingCar = car && stage === "road" && !vehicleFailed;
  const background = `${assetBase}${airport ? "v6-airport" : "v6-highway"}.webp`;
  const vehicle = (vehicleFailed && !airport) || (!airport && !car)
    ? `${vehicleBase}dvi-${transport}.png`
    : `${assetBase}${airport ? "v6-plane" : rollingCar ? "v7-crysta-rolling-frames" : "v7-crysta"}.webp`;
  const motion = airport ? stage === "departure" ? "takeoff" : "landing" : "drive";
  return <div className={`dvi-cinema-scene dvi-cinema-${motion}`} data-stage={stage} aria-hidden="true" style={{ "--dvi-arrival-time": `${ARRIVAL_MS}ms`, "--dvi-departure-time": `${DEPARTURE_MS}ms` } as CSSProperties}>
    {!backgroundFailed && <img className="dvi-cinema-landscape" src={background} alt="" draggable={false} onError={() => setBackgroundFailed(true)} />}
    {!airport && <><div className="dvi-cinema-coast" style={{ backgroundImage: `url(${assetBase}v7-coast-track.webp)` }} /><div className="dvi-cinema-speed-road" style={{ backgroundImage: `url(${assetBase}v7-asphalt.webp)` }} /></>}
    {airport && <div className="dvi-cinema-runway-mist"><i /><i /><i /></div>}
    <div className={`dvi-cinema-vehicle dvi-cinema-${transport}`}>
      <div className="dvi-cinema-shadow" />
      <img className={rollingCar ? "dvi-cinema-rolling-car" : undefined} src={vehicle} alt="" draggable={false} onError={event => { if (airport || vehicleFailed || (!airport && !car)) event.currentTarget.hidden = true; else setVehicleFailed(true); }} />
      {car && !vehicleFailed && !rollingCar && <><img className="dvi-cinema-wheel dvi-cinema-wheel-rear" src={`${assetBase}v7-wheel-rear.webp`} alt="" onError={event => { event.currentTarget.hidden = true; }} /><img className="dvi-cinema-wheel dvi-cinema-wheel-front" src={`${assetBase}v7-wheel-front.webp`} alt="" onError={event => { event.currentTarget.hidden = true; }} /></>}
    </div>
  </div>;
}


// Flight-only location notice. The snapshot is the sole source of location names.
function AirportLocationPopup({ kind, place }: { kind: "arrival" | "departure"; place: string }) {
  return <div className="dvi-airport-popup" data-airport-popup={kind}>
    <span className="dvi-airport-popup-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s7-5 7-11a7 7 0 1 0-14 0c0 6 7 11 7 11Z"/><circle cx="12" cy="10" r="2.4"/></svg></span>
    <div className="dvi-airport-popup-copy">
      <span className="dvi-airport-popup-label">{kind === "arrival" ? "ARRIVAL AIRPORT" : "DEPARTURE AIRPORT"}</span>
      <strong className="dvi-airport-popup-place">{place}</strong>
    </div>
  </div>;
}

function JourneyCard({ journey }: { journey: DviJourneySnapshot }) {
  const reduced = useReducedMotion();
  const [introDone, setIntroDone] = useState(false);
  const [roadDone, setRoadDone] = useState(false);
  const [outroDone, setOutroDone] = useState(false);
  const [touchdown, setTouchdown] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  // Keep landing and the first road movement visible even if the API resolves immediately.
  // Actual API cancellation still unmounts the overlay at once.
  const phase = !reduced && (!introDone || !roadDone) ? "saving" : journey.phase;
  const stage = cinematicStage(phase, introDone, outroDone, reduced);
  const sceneStage = stage === "complete" ? "departure" : stage;
  const metadata = journey as DviJourneySnapshot & { arrivalType?: string; departureType?: string };
  const transport = sceneStage === "arrival" ? placeTransport(journey.from, metadata.arrivalType) : sceneStage === "road" ? "car" : placeTransport(journey.to, metadata.departureType);
  const airportKind = transport === "plane" && stage === "arrival" && touchdown ? "arrival"
    : transport === "plane" && stage === "departure" ? "departure" : null;
  const airportPlace = airportKind === "arrival" ? journey.from : journey.to;
  const status = stage === "arrival" ? "Preparing your arrival" : stage === "road" ? "Building your itinerary" : stage === "departure" ? "Preparing your departure" : "Your journey is ready!";
  useEffect(() => {
    const previous = document.activeElement;
    const dialog = dialogRef.current;
    dialog?.focus();
    return () => { if (previous instanceof HTMLElement && previous.isConnected && document.activeElement === dialog) previous.focus(); };
  }, []);
  useEffect(() => {
    if (stage !== "arrival" || transport !== "plane" || reduced) return;
    // The unchanged V7 landing keyframe touches the runway at 60%.
    const timer = window.setTimeout(() => setTouchdown(true), Math.round(ARRIVAL_MS * .60));
    return () => window.clearTimeout(timer);
  }, [stage, transport, reduced]);
  useEffect(() => {
    if (introDone || reduced) return;
    const timer = window.setTimeout(() => setIntroDone(true), ARRIVAL_MS);
    return () => window.clearTimeout(timer);
  }, [introDone, reduced]);
  useEffect(() => {
    if (!introDone || roadDone || reduced) return;
    const timer = window.setTimeout(() => setRoadDone(true), MIN_ROAD_MS);
    return () => window.clearTimeout(timer);
  }, [introDone, roadDone, reduced]);
  useEffect(() => {
    if (stage !== "departure" || outroDone || reduced) return;
    const timer = window.setTimeout(() => setOutroDone(true), DEPARTURE_MS);
    return () => window.clearTimeout(timer);
  }, [stage, outroDone, reduced]);
  useEffect(() => {
    if (stage !== "complete" || journey.phase !== "arrived") return;
    const timer = window.setTimeout(() => dismissArrivedDviJourney(journey.id), SUCCESS_MS);
    return () => window.clearTimeout(timer);
  }, [stage, journey.id, journey.phase]);
  return <div className={`dvi-cinema-overlay${reduced ? " dvi-cinema-reduced" : ""}`} role="presentation">
    <div className={`dvi-cinema-card${airportKind ? " dvi-cinema-airport-notice" : ""}`} role="dialog" aria-modal="true" aria-label="Preparing your journey" aria-describedby="dvi-cinema-status" tabIndex={-1} ref={dialogRef} onKeyDown={event => { if (event.key === "Tab" || event.key === "Escape") { event.preventDefault(); event.stopPropagation(); } }}>
      <span id="dvi-cinema-status" className="dvi-cinema-sr" role="status" aria-live="polite">{airportKind ? `${status}: ${airportPlace}` : status}</span>
      {airportKind && <AirportLocationPopup key={airportKind} kind={airportKind} place={airportPlace} />}
      <Scene key={`${sceneStage}-${transport}`} stage={sceneStage} transport={transport} />
    </div>
  </div>;
}

export function DviJourneyOverlay() {
  const journey = useSyncExternalStore(subscribeDviJourney, getDviJourneySnapshot, () => null);
  const location = useLocation();
  useEffect(() => {
    if (!journey || journey.phase === "arrived") return;
    if (!location.pathname.startsWith("/create-itinerary") && !location.pathname.startsWith("/itinerary-details/")) cancelDviJourney();
  }, [location.pathname, journey]);
  return journey ? <JourneyCard key={journey.id} journey={journey} /> : null;
}
