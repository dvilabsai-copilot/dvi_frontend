import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { USER_ROLES } from "@/constants/systemRoles";
import { clearImpersonationBrowserState, clearToken, setImpersonationBrowserState, setToken } from "@/lib/api";
import { canManuallyCreditWallet } from "@/services/accessControl";
import { AgentAPI } from "@/services/agentService";
import { paymentService } from "@/services/paymentService";
import AgentFormPage from "@/pages/agent/AgentFormPage";
import WalletHistory from "@/pages/agent/WalletHistory";
import { QuotationWalletTopUpActions } from "@/pages/itinerary-details/QuotationWalletTopUpActions";

vi.mock("@/services/agentService", () => ({
  AgentAPI: {
    get: async () => ({ firstName: "Test", lastName: "Agent" }),
    getStaff: async () => [],
    getTravelExperts: async () => [],
    addCashWallet: vi.fn(),
    addCouponWallet: vi.fn(),
  },
}));
vi.mock("@/api/walletService", () => ({
  walletService: { getWallet: async () => ({ summary: {}, cashTransactions: [], couponTransactions: [] }) },
}));
vi.mock("@/services/paymentService", () => ({
  paymentService: {
    createWalletTopupOrder: vi.fn(async () => ({ orderId: "order_test", amount: 15000, currency: "INR" })),
    confirmWalletTopup: vi.fn(),
  },
}));
vi.mock("@/hooks/useRazorpayCheckout", () => ({
  useRazorpayCheckout: () => ({
    openCheckout: async ({ onSuccess }: any) => onSuccess({ razorpay_payment_id: "pay_test" }),
  }),
}));

function signIn(roleID: number) {
  setToken(`test.${btoa(JSON.stringify({ roleID, agentId: 42 }))}.test`);
}

afterEach(() => {
  cleanup();
  clearToken();
  clearImpersonationBrowserState();
  vi.clearAllMocks();
});

async function openAgentWallet() {
  render(
    <MemoryRouter initialEntries={["/agent/42/edit"]}>
      <Routes><Route path="/agent/:id/edit" element={<AgentFormPage />} /></Routes>
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole("button", { name: /Wallet/ }));
  expect(screen.getByText("List of Cash wallet History")).toBeVisible();
}

describe("wallet permissions", () => {
  it("denies missing roles, non-admins and impersonation", () => {
    expect(canManuallyCreditWallet()).toBe(false);
    for (const role of [...Object.values(USER_ROLES), 7, 99]) {
      signIn(role);
      expect(canManuallyCreditWallet()).toBe(role === USER_ROLES.ADMIN);
    }
    signIn(USER_ROLES.ADMIN);
    setImpersonationBrowserState({ roleID: USER_ROLES.ADMIN });
    expect(canManuallyCreditWallet()).toBe(false);
  });

  it.each([USER_ROLES.AGENT, USER_ROLES.ACCOUNTS, USER_ROLES.VENDOR])(
    "keeps wallet history but hides both manual actions for role %i", async role => {
      signIn(role);
      await openAgentWallet();
      expect(screen.queryByRole("button", { name: /Add (Cash|Coupon) Wallet/ })).toBeNull();
    },
  );

  it.each(["Cash", "Coupon"] as const)("allows a Super Admin to submit a %s credit", async type => {
    signIn(USER_ROLES.ADMIN);
    await openAgentWallet();
    fireEvent.click(screen.getByRole("button", { name: `Add ${type} Wallet` }));
    fireEvent.change(screen.getByPlaceholderText("Enter the Amount"), { target: { value: "150" } });
    fireEvent.change(screen.getByPlaceholderText("Enter the Remarks"), { target: { value: "Deposit" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(AgentAPI[`add${type}Wallet`]).toHaveBeenCalledWith(42, 150, "Deposit"));
  });

  it("keeps quotation refresh and limits the Razorpay link to the agent's own wallet", () => {
    const props = {
      amount: "150", remark: "Deposit", submitting: false, agentId: 42,
      setAmount: vi.fn(), setRemark: vi.fn(), onSubmit: vi.fn(), onRefresh: vi.fn(),
    };
    signIn(USER_ROLES.AGENT);
    const view = render(<QuotationWalletTopUpActions {...props} />);
    expect(screen.queryByRole("spinbutton")).toBeNull();
    expect(screen.queryByRole("button", { name: "Add Cash Wallet" })).toBeNull();
    expect(screen.getByRole("link", { name: /Razorpay/ })).toHaveAttribute("href", "/wallet");
    fireEvent.click(screen.getByRole("button", { name: "Refresh Wallet" }));
    expect(props.onRefresh).toHaveBeenCalledWith(42);
    view.rerender(<QuotationWalletTopUpActions {...props} agentId={99} />);
    expect(screen.queryByRole("link")).toBeNull();
    signIn(USER_ROLES.ADMIN);
    view.rerender(<QuotationWalletTopUpActions {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Add Cash Wallet" }));
    expect(props.onSubmit).toHaveBeenCalledOnce();
  });

  it("sends agent recharges through Razorpay order creation and confirmation only", async () => {
    signIn(USER_ROLES.AGENT);
    render(<MemoryRouter><WalletHistory /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: /via Razorpay/ }));
    fireEvent.change(screen.getByLabelText("Amount (INR)"), { target: { value: "150" } });
    fireEvent.click(screen.getByRole("button", { name: "Pay Now" }));
    await waitFor(() => expect(paymentService.confirmWalletTopup).toHaveBeenCalledWith({ razorpay_payment_id: "pay_test" }));
    expect(paymentService.createWalletTopupOrder).toHaveBeenCalledWith(150);
    expect(AgentAPI.addCashWallet).not.toHaveBeenCalled();
    expect(AgentAPI.addCouponWallet).not.toHaveBeenCalled();
  });
});
