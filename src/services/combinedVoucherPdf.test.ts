import { describe, expect, it, vi } from "vitest";
import { getVoucherDocuments } from "./combinedVoucherPdf";

vi.mock("./itineraryPdf", () => ({ fetchPdfDocument: vi.fn() }));

describe("confirmed voucher branding and document order", () => {
  it.each([
    [1, ["agent-pluck-card", "agent-hotel-voucher"], ["dvi-pluck-card", "hotel-voucher"]],
    [2, ["agent-pluck-card", "agent-vehicle-voucher"], ["dvi-pluck-card", "dvi-vehicle-voucher"]],
    [3, ["agent-pluck-card", "agent-vehicle-voucher", "agent-hotel-voucher"], ["dvi-pluck-card", "dvi-vehicle-voucher", "hotel-voucher"]],
  ] as const)("keeps the correct document selection for preference %s", (preference, agent, dvi) => {
    expect(getVoucherDocuments(preference, "agent")).toEqual(agent);
    expect(getVoucherDocuments(preference, "dvi")).toEqual(dvi);
  });
  it("keeps legacy callers unchanged and rejects unsupported preferences", () => {
    expect(getVoucherDocuments(3)).toEqual(["pluck-card", "vehicle-voucher", "hotel-voucher"]);
    expect(() => getVoucherDocuments(0, "agent")).toThrow("Invalid itinerary preference");
  });
});
