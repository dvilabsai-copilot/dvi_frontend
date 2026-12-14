import React from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { DviJourneyOverlay } from "@/components/create-itinerary/DviJourneyOverlay";
import { startDviJourney, awaitDviJourneyDetails, completeDviJourneyForDetails } from "@/lib/dviJourneyEvents";
createRoot(document.getElementById("root")!).render(<MemoryRouter initialEntries={["/create-itinerary"]}>
  <button id="start" onClick={() => startDviJourney({from:"Terminal 2",to:"Madurai Airport",arrivalType:"By Flight",departureType:"By Flight",preference:"vehicle"})}>Start</button>
  <button id="ready" onClick={() => {awaitDviJourneyDetails("fixture");completeDviJourneyForDetails("fixture");}}>Ready</button>
  <DviJourneyOverlay />
</MemoryRouter>);
