// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { awaitDviJourneyDetails, cancelDviJourney, completeDviJourneyForDetails, startDviJourney } from "@/lib/dviJourneyEvents";
import { DviJourneyOverlay } from "./DviJourneyOverlay";
import { ARRIVAL_MS, DEPARTURE_MS, SUCCESS_MS, MIN_ROAD_MS, FAST_ARRIVAL_MS, FAST_ROAD_MS, FAST_DEPARTURE_MS, RECOVERY_MS, OVERLAY_TIMEOUT_MS, REDUCED_SUCCESS_MS } from "./cinematicJourneyPolicy";
import { ROAD_SCENE_MS } from "./journeyScenery";
function start() { act(() => { startDviJourney({ from: "Trivandrum Airport", to: "Madurai Airport", preference: "vehicle", routes: [{ source: "Trivandrum", next: "Kanyakumari" }] }); }); }
function mount() { return render(<MemoryRouter initialEntries={["/create-itinerary"]}><DviJourneyOverlay /></MemoryRouter>); }
function tick(ms: number) { act(() => { vi.advanceTimersByTime(ms); }); }
function scene() { return document.querySelector(".dvi-cinema-scene")?.getAttribute("data-stage"); }
describe("DVI V7 edge-to-edge scene-only overlay", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { cleanup(); cancelDviJourney(); vi.useRealTimers(); });
  it("renders only the scene and an accessible hidden status", () => {
    mount(); start(); expect(scene()).toBe("arrival");
    expect(screen.queryByRole("heading")).toBeNull(); expect(screen.queryByRole("progressbar")).toBeNull();
    expect(document.querySelector(".dvi-cinema-road-stop")).toBeNull();
    expect(document.querySelector(".dvi-cinema-card footer")).toBeNull();
    expect(screen.getByRole("status").className).toBe("dvi-cinema-sr");
    expect(document.querySelector(".dvi-cinema-runway-mist")).not.toBeNull();
    expect(document.querySelector(".dvi-cinema-plane img")?.getAttribute("src")).toContain("v6-plane.webp");
  });
  it("shows selected airport only at touchdown, then the selected departure on success", () => {
    mount(); start();
    expect(document.querySelector(".dvi-cinema-road-stop")).toBeNull();
    const touchdown = Math.round(ARRIVAL_MS * .60);
    tick(touchdown - 1); expect(document.querySelector('[data-airport-popup="arrival"]')).toBeNull();
    tick(1); expect(document.querySelector('[data-airport-popup="arrival"]')?.textContent).toContain("Trivandrum Airport");
    expect(document.querySelector('[data-airport-popup="arrival"] .dvi-airport-popup-message')?.textContent).toContain("Your adventure begins here.");
    expect(screen.getByText("ARRIVAL AIRPORT")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Trivandrum Airport");
    tick(ARRIVAL_MS - touchdown); expect(document.querySelector('[data-road-stop] strong')?.textContent).toBe("Kanyakumari");
    tick(MIN_ROAD_MS); expect(screen.queryByText("Madurai Airport")).toBeNull();
    act(() => { awaitDviJourneyDetails("A"); completeDviJourneyForDetails("B"); });
    expect(screen.queryByText("Madurai Airport")).toBeNull();
    act(() => completeDviJourneyForDetails("A"));
    expect(screen.getByText("DEPARTURE AIRPORT")).toBeTruthy();
    expect(document.querySelector('[data-airport-popup="departure"]')?.textContent).toContain("Madurai Airport");
    expect(document.querySelector('[data-airport-popup="departure"] .dvi-airport-popup-message')?.textContent).toContain("Safe travels");
    expect(document.querySelector(".dvi-cinema-road-stop")).toBeNull();
    tick(DEPARTURE_MS); expect(document.querySelector('[data-airport-popup="departure"]')).toBeNull();
  });
  it("does not show flight notices for railway or road arrival/departure", () => {
    mount(); act(() => { startDviJourney({ from: "Chennai Central Railway Station", to: "Madurai Bus Stand", preference: "vehicle" }); });
    tick(Math.round(ARRIVAL_MS * .60)); expect(document.querySelector(".dvi-airport-popup")).toBeNull();
    tick(ARRIVAL_MS - Math.round(ARRIVAL_MS * .60)); tick(MIN_ROAD_MS);
    act(() => { awaitDviJourneyDetails("A"); completeDviJourneyForDetails("A"); });
    expect(scene()).toBe("departure"); expect(document.querySelector(".dvi-airport-popup")).toBeNull();
  });
  it("cancels airport notice immediately", () => {
    mount(); start(); tick(Math.round(ARRIVAL_MS * .60));
    expect(document.querySelector('[data-airport-popup="arrival"]')?.textContent).toContain("Trivandrum Airport");
    act(() => cancelDviJourney()); expect(document.querySelector(".dvi-airport-popup")).toBeNull();
  });
  it("waits for real matching completion, then takes off and dismisses", () => {
    mount(); start(); tick(ARRIVAL_MS); expect(scene()).toBe("road");
    expect(document.querySelectorAll(".dvi-cinema-wheel")).toHaveLength(0);
    expect(document.querySelectorAll(".dvi-cinema-rolling-car")).toHaveLength(1);
    expect(document.querySelector(".dvi-cinema-car > img")?.getAttribute("src")).toContain("v7-crysta-rolling-frames.webp");
    expect(document.querySelector('[data-scenery="coast"][data-active="true"]')).not.toBeNull();
    expect(document.querySelector(".dvi-cinema-speed-road")).not.toBeNull();
    expect(document.querySelector(".dvi-cinema-runway-mist")).toBeNull();
    tick(MIN_ROAD_MS);
    tick(RECOVERY_MS); expect(scene()).toBe("road");
    act(() => { awaitDviJourneyDetails("A"); completeDviJourneyForDetails("B"); }); expect(scene()).toBe("road");
    act(() => completeDviJourneyForDetails("A")); expect(scene()).toBe("departure");
    tick(DEPARTURE_MS); expect(screen.getByRole("status").textContent).toBe("Your journey is ready!");
    tick(SUCCESS_MS); expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("preserves landing and road even on immediate API completion", () => {
    mount(); start(); act(() => { awaitDviJourneyDetails("A"); completeDviJourneyForDetails("A"); });
    expect(scene()).toBe("arrival"); tick(FAST_ARRIVAL_MS); expect(scene()).toBe("road");
    tick(FAST_ROAD_MS); expect(scene()).toBe("departure");
    tick(FAST_DEPARTURE_MS); expect(screen.getByRole("status").textContent).toBe("Your journey is ready!");
    tick(SUCCESS_MS); expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("shows actual via stops and switches scenery without restarting the car", () => {
    mount();
    act(() => startDviJourney({
      from: "Cochin International Airport", to: "Madurai Airport", preference: "vehicle",
      routes: [
        { source: "Cochin International Airport", next: "Alleppey", via_routes: [{ itinerary_via_location_name: "Munnar" }] },
        { source: "Alleppey", next: "Alleppey" },
        { source: "Alleppey", next: "Madurai Airport" },
      ],
    }));
    expect(document.querySelector('[data-scenery="airport-rain"] .dvi-cinema-rain')).not.toBeNull();
    tick(ARRIVAL_MS);
    const rollingCar = document.querySelector(".dvi-cinema-rolling-car");
    expect(rollingCar).not.toBeNull();
    expect(document.querySelector('[data-road-stop] strong')?.textContent).toBe("Alleppey");
    expect(document.querySelector('[data-road-stop]')?.textContent).toContain("peaceful backwaters");
    expect(document.querySelector('[data-scenery="hills"][data-active="true"] .dvi-cinema-fog')).not.toBeNull();
    tick(ROAD_SCENE_MS);
    expect(document.querySelector('[data-road-stop] strong')?.textContent).toBe("Alleppey");
    expect(document.querySelector('[data-scenery="backwaters"][data-active="true"]')).not.toBeNull();
    expect(document.querySelector(".dvi-cinema-rolling-car")).toBe(rollingCar);
    tick(ROAD_SCENE_MS);
    expect(document.querySelector('[data-road-stop] strong')?.textContent).toBe("Alleppey");
    expect(document.querySelector('[data-scenery="city"][data-active="true"]')).not.toBeNull();
    act(() => { awaitDviJourneyDetails("A"); completeDviJourneyForDetails("A"); });
    expect(document.querySelector('[data-scenery="airport-sunset"]')).not.toBeNull();
  });
  it("shows only selected To routes when arrival and departure are the same airport", () => {
    mount();
    act(() => startDviJourney({
      from: "Cochin International Airport", to: "Cochin International Airport", preference: "vehicle",
      routes: [
        { source: "Cochin International Airport", next: "Alleppey" },
        { source: "Alleppey", next: "Cochin International Airport" },
      ],
    }));
    expect(document.querySelector(".dvi-cinema-road-stop")).toBeNull();
    tick(ARRIVAL_MS);
    expect(document.querySelector('[data-road-stop] strong')?.textContent).toBe("Alleppey");
    tick(ROAD_SCENE_MS);
    expect(document.querySelector('[data-road-stop] strong')?.textContent).toBe("Alleppey");
  });
  it("cancels immediately and resets for a new journey", () => {
    mount(); start(); tick(ARRIVAL_MS); act(() => cancelDviJourney()); tick(10000);
    expect(screen.queryByRole("dialog")).toBeNull(); start(); expect(scene()).toBe("arrival");
  });
  it("releases a stuck visual overlay without showing success", () => {
    mount(); start(); tick(ARRIVAL_MS); tick(MIN_ROAD_MS); tick(RECOVERY_MS);
    expect(screen.getByRole("button", {name: /Hide animation/})).toBeTruthy();
    tick(OVERLAY_TIMEOUT_MS - RECOVERY_MS - ARRIVAL_MS - MIN_ROAD_MS);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("allows Escape to dismiss the decorative overlay", () => {
    mount(); start(); fireEvent.keyDown(screen.getByRole("dialog"), {key: "Escape"});
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("uses the selected transport even for an ambiguous place name", () => {
    mount(); act(() => { startDviJourney({from: "Terminal 2", to: "Central", preference: "vehicle", arrivalType: "By Flight", departureType: "By Train"}); });
    expect(document.querySelector(".dvi-cinema-plane")).not.toBeNull();
    tick(ARRIVAL_MS); tick(MIN_ROAD_MS); act(() => {awaitDviJourneyDetails("A"); completeDviJourneyForDetails("A");});
    expect(document.querySelector(".dvi-cinema-train")).not.toBeNull();
  });
  it("uses the existing plane asset if the cinematic image fails", () => {
    mount(); start(); fireEvent.error(document.querySelector(".dvi-cinema-plane img")!);
    expect(document.querySelector(".dvi-cinema-plane img")?.getAttribute("src")).toContain("dvi-journey/dvi-plane.png");
  });
  it("preserves static airport notices for reduced motion", () => {
    const old = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation(query => ({matches: true, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn()}));
    try { mount(); start(); expect(document.querySelector('[data-road-stop] strong')?.textContent).toBe("Kanyakumari");
      act(() => {awaitDviJourneyDetails("A"); completeDviJourneyForDetails("A");});
      expect(document.querySelector(".dvi-cinema-road-stop")).toBeNull(); tick(REDUCED_SUCCESS_MS);
      expect(screen.queryByRole("dialog")).toBeNull();
    } finally { window.matchMedia = old; }
  });
});
