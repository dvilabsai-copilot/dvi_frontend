// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://staging.dvi.travel/"}
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { api, isImpersonationBrowserSession } from "@/lib/api";
import { USER_ROLES } from "@/constants/systemRoles";
import { getAuthenticatedRoleId } from "@/services/accessControl";
import { WholeTripSettings } from "./WholeTripSettings";

vi.mock("@/lib/api", () => ({ api: vi.fn(), isImpersonationBrowserSession: vi.fn() }));
vi.mock("@/services/accessControl", () => ({ getAuthenticatedRoleId: vi.fn() }));

it("does not load settings for impersonation or non-admin users", () => {
  vi.mocked(isImpersonationBrowserSession).mockReturnValue(true);
  vi.mocked(getAuthenticatedRoleId).mockReturnValue(USER_ROLES.ADMIN);
  const panel = render(<WholeTripSettings />);
  vi.mocked(isImpersonationBrowserSession).mockReturnValue(false);
  vi.mocked(getAuthenticatedRoleId).mockReturnValue(USER_ROLES.AGENT);
  panel.rerender(<WholeTripSettings />);
  expect(api).not.toHaveBeenCalled();
});

it("updates the selected hotspot only on explicit submission", async () => {
  vi.mocked(getAuthenticatedRoleId).mockReturnValue(USER_ROLES.ADMIN);
  vi.mocked(isImpersonationBrowserSession).mockReturnValue(false);
  const policy = { importance: 60, lastEntry: null, preferredDay: "any", preferredTime: "any", bookingRequired: false, approach: false };
  vi.mocked(api).mockResolvedValue(policy);
  render(<WholeTripSettings hotspotId={28} />);
  fireEvent.change(await screen.findByLabelText(/Last entry/), { target: { value: "16:15" } });
  expect(api).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("Save planning preferences"));
  expect(await screen.findByText("Preferences saved.")).toBeVisible();
  expect(api).toHaveBeenLastCalledWith("itineraries/whole-trip/settings/hotspot/28",
    expect.objectContaining({ method: "PUT", body: { ...policy, lastEntry: 975 } }));
});
