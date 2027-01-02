import { describe, expect, it } from "vitest";
import { onlineHotelPaymentBlockReason } from "./onlineHotelPaymentGate";

describe("online hotel payment eligibility", () => {
  const ready = { state: "READY", paymentEnabled: true };
  it("does not block ordinary packages", () => expect(onlineHotelPaymentBlockReason(undefined, 0, false)).toBeUndefined());
  it("allows a ready, reviewed hotel quote with verified total", () => expect(onlineHotelPaymentBlockReason(ready, 6750, true)).toBeUndefined());
  it("does not enable supplier payment solely because the wallet is funded", () => expect(onlineHotelPaymentBlockReason({...ready, paymentEnabled: false}, 6750, true)).toMatch(/disabled/));
  it("rejects a non-ready quote", () => expect(onlineHotelPaymentBlockReason({...ready, state: "RECONCILE"}, 6750, true)).toMatch(/not ready/));
  it.each([0, -1, NaN, Infinity])("rejects an invalid payable total: %s", total => expect(onlineHotelPaymentBlockReason(ready, total, true)).toMatch(/total/));
  it("requires explicit hotel review", () => expect(onlineHotelPaymentBlockReason(ready, 6750, false)).toMatch(/accept/));
});
