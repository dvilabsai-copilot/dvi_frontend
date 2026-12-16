// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { useState, type ComponentProps } from "react";
import { HotspotDialogListColumn } from "./HotspotDialogListColumn";
import type { AvailableHotspot } from "../itinerary-details.types";
const mocks = vi.hoisted(() => ({ role: 1, legacy: false, api: vi.fn() }));
vi.mock("@/services/accessControl", () => ({ getAuthenticatedRoleId: () => mocks.role, isTravelExpertUIAccount: () => mocks.role === 8 || mocks.legacy }));
vi.mock("@/lib/api", () => ({ api: mocks.api }));
vi.mock("./ManualAiFitDialog", () => ({ ManualAiFitDialog: () => null }));
// Render the real HotspotSelectionCard: exercise actual Preview and AI action wiring.
const stop = (id: number, name: string, rank: number): AvailableHotspot => ({ id, name, amount: 0, description: "", timeSpend: 30, locationMap: null, priority: rank, timings: "08:00 AM - 05:00 PM" });
const source = [stop(4,"Extra",4), stop(3,"Third",3), stop(1,"First",1), stop(5,"Third tie",3), stop(2,"Second",2), stop(6,"Unranked",0)];
const destination = [stop(7,"Destination top",1), stop(8,"Destination extra",5)];
type Props = ComponentProps<typeof HotspotDialogListColumn>;
function props(): Props { return {
  hotspotListRef: {current:null}, routeIsDifferentCity:true,
  hotspotCityTabs:[{key:"SOURCE_CITY",label:"Cochin Hotspots",count:6},{key:"DESTINATION_CITY",label:"Munnar Hotspots",count:2}],
  activeHotspotCityTab:"SOURCE_CITY",setActiveHotspotCityTab:vi.fn(),loadingHotspots:false,hotspotSearchQuery:"",
  visibleHotspotsForActiveTab:source,excludedHotspotIds:[],currentRouteAttractionHotspotIds:new Set(),currentRouteManualHotspotIds:new Set(),addedInModalHotspotIds:new Set(),currentRouteManualHotspotMetaById:new Map(),previewTimelinesByHotspot:{},
  isFitHereSelectionMode:true,isPreviewingHotspotId:null,isBuildingMatrix:false,isApplyingPreviewHotspot:false,autoPreviewLoading:false,
  toImgSrc:()=>undefined,openGalleryModal:vi.fn(),openVideoModal:vi.fn(),onDeleteManual:vi.fn(),onSelectFitHotspot:vi.fn(),onPreviewHotspot:vi.fn(),onAutoPreviewFitHere:vi.fn(),toast:{error:vi.fn(),info:vi.fn()},
  returnContext:{planId:1,routeId:2,locationId:3,locationName:"Cochin"},
}; }
function Harness({ base }: { base: Props }) {
  const [tab,setTab]=useState(base.activeHotspotCityTab);
  return <HotspotDialogListColumn {...base} activeHotspotCityTab={tab} setActiveHotspotCityTab={setTab} visibleHotspotsForActiveTab={tab==="DESTINATION_CITY"?destination:base.visibleHotspotsForActiveTab}/>;
}
function mount(base:Props){return render(<MemoryRouter><Harness base={base}/></MemoryRouter>);}
const cards=()=>Array.from(document.querySelectorAll("[data-hotspot-id] h4")).map(card=>card.textContent);
beforeEach(()=>{mocks.role=1;mocks.legacy=false;mocks.api.mockReset();}); afterEach(cleanup);
describe("Fit Here list priority UI",()=>{
  it.each([1,8,3])("role %s shows all top rank values, expands and collapses without changing card actions",role=>{
    mocks.role=role;mocks.legacy=role===3;const p=props();mount(p);
    expect(cards()).toEqual(["Third","First","Third tie","Second"]);
    expect(screen.queryByRole("checkbox")).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:"Add More Hotspots"}));
    expect(cards()).toEqual(["Third","First","Third tie","Second","Extra","Unranked"]);
    fireEvent.click(within(screen.getByRole("heading",{name:"Extra"}).closest("[data-hotspot-id]") as HTMLElement).getByRole("button",{name:"Preview"}));
    expect(p.onSelectFitHotspot).toHaveBeenCalledWith(source[0]);
    fireEvent.click(screen.getByRole("button",{name:"Show Less"}));
    expect(cards()).toEqual(["Third","First","Third tie","Second"]);
  });
  it("resets expanded scope on a tab change",()=>{
    mount(props());fireEvent.click(screen.getByRole("button",{name:"Add More Hotspots"}));
    fireEvent.click(screen.getByRole("button",{name:"Munnar Hotspots (2)"}));
    expect(cards()).toEqual(["Destination top"]);
    fireEvent.click(screen.getByRole("button",{name:"Cochin Hotspots (6)"}));
    expect(cards()).toEqual(["Third","First","Third tie","Second"]);
  });
  it("allows existing search results of any priority",()=>{
    mount({...props(),hotspotSearchQuery:"Extra",visibleHotspotsForActiveTab:[source[0]]});
    expect(cards()).toEqual(["Extra"]);expect(screen.queryByRole("button",{name:"Add More Hotspots"})).toBeNull();
  });
  it("keeps the reveal button when no top-priority hotspot exists",()=>{
    mount({...props(),visibleHotspotsForActiveTab:[source[0]]});
    expect(cards()).toEqual([]);expect(screen.queryByText(/No hotspots available/)).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:"Add More Hotspots"}));expect(cards()).toEqual(["Extra"]);
  });
  it.each([4,6,3])("role %s outside Super Admin/Travel Expert retains the full list",role=>{
    mocks.role=role;mount(props());expect(cards()).toEqual(source.map(h=>h.name));
    expect(screen.queryByRole("button",{name:"Add More Hotspots"})).toBeNull();
  });
  it("leaves batch scheduling and non-Fit Here workflows unchanged",()=>{
    const p=props();const view=mount({...p,onScheduleSelected:vi.fn().mockResolvedValue(true)});
    expect(cards()).toEqual(source.map(h=>h.name));expect(screen.getByRole("button",{name:"Schedule selected"})).toBeVisible();
    expect(screen.queryByRole("button",{name:"Add More Hotspots"})).toBeNull();view.unmount();
    mount({...p,isFitHereSelectionMode:false});expect(cards()).toEqual(source.map(h=>h.name));
    expect(screen.queryByRole("button",{name:"Add More Hotspots"})).toBeNull();
  });
  it("calls the actual card AI preview endpoint for an extra hotspot without saving", async () => {
    const p=props(); mocks.api.mockResolvedValue({}); mount(p);
    fireEvent.click(screen.getByRole("button",{name:"Add More Hotspots"}));
    const card=screen.getByRole("heading",{name:"Extra"}).closest("[data-hotspot-id]") as HTMLElement;
    fireEvent.click(within(card).getByRole("button",{name:"Find fit with AI"}));
    await waitFor(()=>expect(mocks.api).toHaveBeenCalledWith("itineraries/1/manual-ai-fit/routes/2/preview",{method:"POST",body:{selectedHotspotId:4}}));
    expect(p.onSelectFitHotspot).not.toHaveBeenCalled();
  });
});
