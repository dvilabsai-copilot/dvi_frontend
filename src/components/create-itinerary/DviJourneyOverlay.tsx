import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { useLocation } from "react-router-dom";
import {
  cancelDviJourney, dismissArrivedDviJourney, getDviJourneySnapshot,
  subscribeDviJourney, type DviJourneySnapshot,
} from "@/lib/dviJourneyEvents";
import { ARRIVAL_MS, DEPARTURE_MS, SUCCESS_MS, MIN_ROAD_MS, FAST_ARRIVAL_MS, FAST_ROAD_MS, FAST_DEPARTURE_MS, REDUCED_SUCCESS_MS, RECOVERY_MS, OVERLAY_TIMEOUT_MS, cinematicStage, placeTransport, type JourneyTransport } from "./cinematicJourneyPolicy";
import { airportScenery, roadScenery, roadStops, ROAD_SCENE_MS } from "./journeyScenery";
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

const destinationGreetings = {
  coast: { emoji: "🌊", message: "Enjoy the sea breeze!" },
  hills: { emoji: "🏞️", message: "Fresh mountain air awaits!" },
  backwaters: { emoji: "🌴", message: "Enjoy the peaceful backwaters!" },
  city: { emoji: "🌆", message: "A new city adventure awaits!" },
};
function RoadBackdrop({ stops, destinations, place, reduced }: { stops: string[]; destinations: string[]; place: string; reduced: boolean }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (reduced || stops.length < 2) return;
    const timer = window.setInterval(() => setIndex(current => (current + 1) % stops.length), ROAD_SCENE_MS);
    return () => window.clearInterval(timer);
  }, [reduced, stops.length]);

  const isDestination = (stop: string) =>
    destinations.some(destination => destination.toLowerCase() === stop.toLowerCase());
  const activeStop = reduced
    ? stops.find(isDestination) ?? stops[0]
    : stops[index];
  const activeDestination = destinations.find(
    destination => destination.toLowerCase() === activeStop?.toLowerCase()
  );
  const activeScenery = roadScenery(activeStop ?? place);
  const greeting = activeDestination ? destinationGreetings[roadScenery(activeDestination)] : null;
  const scenery = new Set(stops.map(roadScenery));
  scenery.add(activeScenery);

  return <>
    {[...scenery].map(view => (
      <div key={view} className="dvi-cinema-road-view" data-scenery={view} data-active={view === activeScenery}>
        <div className="dvi-cinema-road-track" style={{
          backgroundImage: `url(${assetBase}${view === "coast" ? "v7-coast-track" : `road-${view}`}.webp)`,
        }} />
        {view === "coast" && <div className="dvi-cinema-asphalt" style={{ backgroundImage: `url(${assetBase}v7-asphalt.webp)` }} />}
        {view === "hills" && <div className="dvi-cinema-fog" />}
      </div>
    ))}
    <div className="dvi-cinema-speed-road" />
    {activeScenery === "backwaters" && <div className="dvi-cinema-rain" />}
    {activeDestination && greeting && (
      <div key={activeDestination} className="dvi-cinema-road-stop dvi-cinema-location-message" data-road-stop>
        <strong>{activeDestination}</strong>
        <span><span className="dvi-cinema-location-emoji" aria-hidden="true">{greeting.emoji}</span> {greeting.message}</span>
      </div>
    )}
  </>;
}

function Scene({ stage, transport, journey, departureMs, reduced }: {
  stage: "arrival" | "road" | "departure";
  transport: JourneyTransport;
  journey: DviJourneySnapshot;
  departureMs: number;
  reduced: boolean;
}) {
  const airport = transport === "plane";
  const car = transport === "car";
  const [vehicleFailed, setVehicleFailed] = useState(false);
  const rollingCar = car && stage === "road" && !vehicleFailed;
  const background = `${assetBase}${airport ? "v6-airport" : "v6-highway"}.webp`;
  const place = stage === "arrival" ? journey.from : journey.to;
  const airportView = airport && stage !== "road" ? airportScenery(place, stage) : null;
  const vehicle = vehicleFailed || (!airport && !car)
    ? `${vehicleBase}dvi-${transport}.png`
    : `${assetBase}${airport ? "v6-plane" : rollingCar ? "v7-crysta-rolling-frames" : "v7-crysta"}.webp`;
  const motion = airport ? stage === "departure" ? "takeoff" : "landing" : "drive";
  return <div className={`dvi-cinema-scene dvi-cinema-${motion}`} data-stage={stage} aria-hidden="true" style={{
    "--dvi-arrival-time": `${ARRIVAL_MS}ms`,
    "--dvi-departure-time": `${departureMs}ms`,
    "--dvi-rain-image": `url(${assetBase}rain-streaks.webp)`,
  } as CSSProperties}>
    <img className="dvi-cinema-landscape" src={background} alt="" draggable={false} onError={event => { event.currentTarget.hidden = true; }} />
    {airportView && <div className="dvi-cinema-airport-view" data-scenery={airportView}>
      <img className="dvi-cinema-landscape" src={`${assetBase}${airportView}.webp`} alt="" draggable={false} onError={event => { event.currentTarget.hidden = true; }} />
      {airportView === "airport-rain" && <div className="dvi-cinema-rain" />}
    </div>}
    {!airport && <RoadBackdrop
      stops={stage === "road" ? roadStops(journey.legs) : []}
      destinations={stage === "road" ? journey.legs.map(leg => leg.to).filter(to =>
        to.toLowerCase() !== journey.from.toLowerCase() && to.toLowerCase() !== journey.to.toLowerCase()) : []}
      place={place}
      reduced={reduced}
    />}
    {airport && <div className="dvi-cinema-runway-mist"><i /><i /><i /></div>}
    <div className={`dvi-cinema-vehicle dvi-cinema-${transport}`}>
      <div className="dvi-cinema-shadow" />
      <img className={rollingCar ? "dvi-cinema-rolling-car" : undefined} src={vehicle} alt="" draggable={false} onError={event => { if (vehicleFailed || (!airport && !car)) event.currentTarget.hidden = true; else setVehicleFailed(true); }} />
      {car && !vehicleFailed && !rollingCar && <><img className="dvi-cinema-wheel dvi-cinema-wheel-rear" src={`${assetBase}v7-wheel-rear.webp`} alt="" onError={event => { event.currentTarget.hidden = true; }} /><img className="dvi-cinema-wheel dvi-cinema-wheel-front" src={`${assetBase}v7-wheel-front.webp`} alt="" onError={event => { event.currentTarget.hidden = true; }} /></>}
    </div>
  </div>;
}


// Flight-only location notice. The snapshot is the sole source of location names.
function AirportLocationPopup({ kind, place }: { kind: "arrival" | "departure"; place: string }) {
  return <div className="dvi-airport-popup" data-airport-popup={kind}>
    <span className="dvi-airport-popup-icon" aria-hidden="true">
      <span className="dvi-cinema-location-emoji">{kind === "arrival" ? "🎉" : "✈️"}</span>
    </span>
    <div className="dvi-airport-popup-copy">
      <span className="dvi-airport-popup-label">{kind === "arrival" ? "ARRIVAL AIRPORT" : "DEPARTURE AIRPORT"}</span>
      <strong className="dvi-airport-popup-place">{place}</strong>
      <span className="dvi-airport-popup-message">{kind === "arrival" ? "Welcome! Your adventure begins here." : "Safe travels and see you soon!"}</span>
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
  const recoveryRef = useRef<HTMLButtonElement>(null);
  const started = useRef(Date.now());
  const roadStarted = useRef<number | null>(null);
  const [fastFinish, setFastFinish] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const ready = journey.phase === "arrived";
  const departureMs = fastFinish ? FAST_DEPARTURE_MS : DEPARTURE_MS;
  // Dismiss the decorative overlay, never the save request. Guard against stale timers.
  const hide = () => { if (getDviJourneySnapshot()?.id === journey.id) cancelDviJourney(); };
  // Keep landing and the first road movement visible even if the API resolves immediately.
  // Actual API cancellation still unmounts the overlay at once.
  const phase = !reduced && (!introDone || !roadDone) ? "saving" : journey.phase;
  const stage = cinematicStage(phase, introDone, outroDone, reduced);
  const sceneStage = stage === "complete" ? "departure" : stage;
  const arrivalMode = placeTransport(journey.from, journey.arrivalType);
  const departureMode = placeTransport(journey.to, journey.departureType);
  const transport = sceneStage === "arrival" ? arrivalMode : sceneStage === "road" ? "car" : departureMode;
  const airportKind = reduced
    ? ready && departureMode === "plane" ? "departure" : arrivalMode === "plane" ? "arrival" : null
    : transport === "plane" && stage === "arrival" && touchdown ? "arrival"
    : transport === "plane" && stage === "departure" ? "departure" : null;
  const airportPlace = airportKind === "arrival" ? journey.from : journey.to;
  const status = stage === "arrival" ? "Preparing your arrival" : stage === "road" ? "Building your itinerary" : stage === "departure" ? "Preparing your departure" : "Your journey is ready!";
  useEffect(() => {
    const previous = document.activeElement;
    const dialog = dialogRef.current;
    dialog?.focus();
    return () => { if (previous instanceof HTMLElement && previous.isConnected && dialog?.contains(document.activeElement)) previous.focus(); };
  }, []);
  useEffect(() => {
    if (stage !== "arrival" || transport !== "plane" || reduced) return;
    // The unchanged V7 landing keyframe touches the runway at 60%.
    const timer = window.setTimeout(() => setTouchdown(true), Math.round(ARRIVAL_MS * .60));
    return () => window.clearTimeout(timer);
  }, [stage, transport, reduced]);
  useEffect(() => {
    if (ready && (!introDone || !roadDone) && !reduced) setFastFinish(true);
  }, [ready, introDone, roadDone, reduced]);
  useEffect(() => {
    if (introDone || reduced) return;
    const target = ready ? FAST_ARRIVAL_MS : ARRIVAL_MS;
    const timer = window.setTimeout(() => setIntroDone(true), Math.max(0, target - (Date.now() - started.current)));
    return () => window.clearTimeout(timer);
  }, [introDone, reduced, ready]);
  useEffect(() => {
    if (!introDone || roadDone || reduced) return;
    roadStarted.current ??= Date.now();
    const target = ready ? FAST_ROAD_MS : MIN_ROAD_MS;
    const timer = window.setTimeout(() => setRoadDone(true), Math.max(0, target - (Date.now() - roadStarted.current)));
    return () => window.clearTimeout(timer);
  }, [introDone, roadDone, reduced, ready]);
  useEffect(() => {
    if (ready) return;
    const elapsed = Date.now() - started.current;
    const reveal = window.setTimeout(() => setShowRecovery(true), Math.max(0, RECOVERY_MS - elapsed));
    const timeout = window.setTimeout(() => {
      const snapshot = getDviJourneySnapshot();
      if (snapshot?.id === journey.id && snapshot.phase !== "arrived") cancelDviJourney();
    }, Math.max(0, OVERLAY_TIMEOUT_MS - elapsed));
    return () => { window.clearTimeout(reveal); window.clearTimeout(timeout); };
  }, [journey.id, ready]);
  useEffect(() => {
    if (stage !== "departure" || outroDone || reduced) return;
    const timer = window.setTimeout(() => setOutroDone(true), departureMs);
    return () => window.clearTimeout(timer);
  }, [stage, outroDone, reduced, departureMs]);
  useEffect(() => {
    if (stage !== "complete" || journey.phase !== "arrived") return;
    const timer = window.setTimeout(() => dismissArrivedDviJourney(journey.id), reduced ? REDUCED_SUCCESS_MS : SUCCESS_MS);
    return () => window.clearTimeout(timer);
  }, [stage, journey.id, journey.phase, reduced]);
  return <div className={`dvi-cinema-overlay${reduced ? " dvi-cinema-reduced" : ""}`} role="presentation">
    <div className={`dvi-cinema-card${airportKind || (showRecovery && !ready) ? " dvi-cinema-airport-notice" : ""}`} role="dialog" aria-modal="true" aria-label="Preparing your journey" aria-describedby="dvi-cinema-status" tabIndex={-1} ref={dialogRef} onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); hide(); } else if (event.key === "Tab") { event.preventDefault(); event.stopPropagation(); if (showRecovery && !ready) { if (document.activeElement === recoveryRef.current) dialogRef.current?.focus(); else recoveryRef.current?.focus(); } } }}>
      <span id="dvi-cinema-status" className="dvi-cinema-sr" role="status" aria-live="polite">{airportKind ? `${status}: ${airportPlace}` : status}</span>
      {airportKind && <AirportLocationPopup key={airportKind} kind={airportKind} place={airportPlace} />}
      <Scene key={`${sceneStage}-${transport}`} stage={sceneStage} transport={transport} journey={journey} departureMs={departureMs} reduced={reduced} />
      {showRecovery && !ready && <button ref={recoveryRef} type="button" className="dvi-cinema-recovery" onClick={hide}>Hide animation — itinerary processing continues</button>}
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
