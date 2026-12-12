// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { awaitDviJourneyDetails, cancelDviJourney, completeDviJourneyForDetails, startDviJourney } from "@/lib/dviJourneyEvents";
import { DviJourneyOverlay } from "./DviJourneyOverlay";
import { ARRIVAL_MS, DEPARTURE_MS, SUCCESS_MS, MIN_ROAD_MS } from "./cinematicJourneyPolicy";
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
    expect(screen.queryByText("Trivandrum Airport")).toBeNull();
    expect(document.querySelector(".dvi-cinema-card footer")).toBeNull();
    expect(screen.getByRole("status").className).toBe("dvi-cinema-sr");
    expect(document.querySelector(".dvi-cinema-runway-mist")).not.toBeNull();
    expect(document.querySelector(".dvi-cinema-plane img")?.getAttribute("src")).toContain("v6-plane.webp");
  });
  it("shows selected airport only at touchdown, then the selected departure on success", () => {
    mount(); start();
    const touchdown = Math.round(ARRIVAL_MS * .60);
    tick(touchdown - 1); expect(screen.queryByText("Trivandrum Airport")).toBeNull();
    tick(1); expect(screen.getByText("Trivandrum Airport")).toBeTruthy();
    expect(screen.getByText("ARRIVAL AIRPORT")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Trivandrum Airport");
    tick(ARRIVAL_MS - touchdown); expect(screen.queryByText("Trivandrum Airport")).toBeNull();
    tick(MIN_ROAD_MS); expect(screen.queryByText("Madurai Airport")).toBeNull();
    act(() => { awaitDviJourneyDetails("A"); completeDviJourneyForDetails("B"); });
    expect(screen.queryByText("Madurai Airport")).toBeNull();
    act(() => completeDviJourneyForDetails("A"));
    expect(screen.getByText("DEPARTURE AIRPORT")).toBeTruthy();
    expect(screen.getByText("Madurai Airport")).toBeTruthy();
    tick(DEPARTURE_MS); expect(screen.queryByText("Madurai Airport")).toBeNull();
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
    expect(screen.getByText("Trivandrum Airport")).toBeTruthy();
    act(() => cancelDviJourney()); expect(document.querySelector(".dvi-airport-popup")).toBeNull();
  });
  it("waits for real matching completion, then takes off and dismisses", () => {
    mount(); start(); tick(ARRIVAL_MS); expect(scene()).toBe("road");
    expect(document.querySelectorAll(".dvi-cinema-wheel")).toHaveLength(0);
    expect(document.querySelectorAll(".dvi-cinema-rolling-car")).toHaveLength(1);
    expect(document.querySelector(".dvi-cinema-car > img")?.getAttribute("src")).toContain("v7-crysta-rolling-frames.webp");
    expect(document.querySelector(".dvi-cinema-coast")).not.toBeNull();
    expect(document.querySelector(".dvi-cinema-speed-road")).not.toBeNull();
    expect(document.querySelector(".dvi-cinema-runway-mist")).toBeNull();
    tick(MIN_ROAD_MS);
    tick(360000); expect(scene()).toBe("road");
    act(() => { awaitDviJourneyDetails("A"); completeDviJourneyForDetails("B"); }); expect(scene()).toBe("road");
    act(() => completeDviJourneyForDetails("A")); expect(scene()).toBe("departure");
    tick(DEPARTURE_MS); expect(screen.getByRole("status").textContent).toBe("Your journey is ready!");
    tick(SUCCESS_MS); expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("preserves landing and road even on immediate API completion", () => {
    mount(); start(); act(() => { awaitDviJourneyDetails("A"); completeDviJourneyForDetails("A"); });
    expect(scene()).toBe("arrival"); tick(ARRIVAL_MS); expect(scene()).toBe("road");
    tick(MIN_ROAD_MS); expect(scene()).toBe("departure");
  });
  it("cancels immediately and resets for a new journey", () => {
    mount(); start(); tick(ARRIVAL_MS); act(() => cancelDviJourney()); tick(10000);
    expect(screen.queryByRole("dialog")).toBeNull(); start(); expect(scene()).toBe("arrival");
  });
});
