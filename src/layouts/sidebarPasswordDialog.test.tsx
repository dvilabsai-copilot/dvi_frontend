import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api";
import { Sidebar } from "./Sidebar";
import { Sidebar as TravelExpertSidebar } from "./TravelExpertSidebar";

// Keep dropdown animation/focus transfer out of this test; the actual
// Radix password dialog and its inputs remain unmocked.
vi.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children }: { children: ReactNode }) => <>{children}</>,
  DropdownMenuContent: ({ children }: { children: ReactNode }) => <>{children}</>,
  DropdownMenuTrigger: ({ children }: { children: ReactNode }) => <>{children}</>,
  DropdownMenuItem: ({ children, onSelect, asChild, disabled }: { children: ReactNode; onSelect?: () => void; asChild?: boolean; disabled?: boolean }) =>
    asChild ? <>{children}</> : <button type="button" onClick={onSelect} disabled={disabled}>{children}</button>,
  DropdownMenuSeparator: () => null,
}));

vi.mock("@/lib/api", () => ({
  api: vi.fn(), API_BASE_URL: "/api/v1", clearToken: vi.fn(),
}));
vi.mock("@/services/accessControl", () => ({
  getAuthenticatedUser: () => ({ role: 4, agentId: 42, agentName: "Fixture Partner" }),
  getAuthenticatedRoleId: () => 4,
  filterMenuItemsForStaff: (items: unknown) => items,
  canCurrentUserAccessRoute: () => true,
  isTravelExpertUIAccount: () => false,
}));
vi.mock("@/api/walletService", () => ({
  walletService: { getWallet: async () => ({ summary: { cashWalletBalance: 0 } }) },
}));
vi.mock("@/services/legacySso", () => ({
  LEGACY_B2B_URL: "/legacy", LEGACY_SSO_ENABLED: false, openLegacyB2B: vi.fn(),
}));

describe.each([["Sidebar", Sidebar], ["TravelExpertSidebar", TravelExpertSidebar]] as const)("%s password dialog", (_, Panel) => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });
  async function open(mode: "change" | "set") {
    vi.mocked(api).mockImplementation(async (path) => path === "/auth/password-status" ? { mode } : {});
    render(<MemoryRouter><Panel mobileOpen={false} onMobileToggle={() => {}} /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: "Change Password" }));
    expect(api).toHaveBeenCalledWith("/auth/password-status", { method: "GET" });
    return { dialog: await screen.findByRole("dialog", { name: mode === "change" ? "Change Password" : "Set Password" }) };
  }

  it("preserves input identity, focus and complete typing before sending the existing change request", async () => {
    const { dialog } = await open("change");
    const current = within(dialog).getByLabelText("Current Password");
    current.focus();
    fireEvent.change(current, { target: { value: "o" } });
    expect(within(screen.getByRole("dialog")).getByLabelText("Current Password")).toBe(current);
    expect(current).toHaveFocus();
    fireEvent.change(current, { target: { value: "oldFixture!" } });
    expect(current).toHaveValue("oldFixture!");
    fireEvent.change(within(dialog).getByLabelText("New Password"), { target: { value: "newFixture!" } });
    fireEvent.change(within(dialog).getByLabelText("Confirm Password"), { target: { value: "newFixture!" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/auth/change-password", {
      method: "POST", body: { currentPassword: "oldFixture!", newPassword: "newFixture!", confirmPassword: "newFixture!" },
    }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("supports set-password mode and cancels without submitting", async () => {
    const { dialog } = await open("set");
    expect(within(dialog).queryByLabelText("Current Password")).not.toBeInTheDocument();
    const input = within(dialog).getByLabelText("New Password");
    input.focus();
    fireEvent.change(input, { target: { value: "n" } });
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: "newFixture!" } });
    expect(input).toHaveValue("newFixture!");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(vi.mocked(api).mock.calls.some(([path]) => path === "/auth/change-password")).toBe(false);
  });
});
