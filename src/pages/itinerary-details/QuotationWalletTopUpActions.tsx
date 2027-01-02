import type { Dispatch, SetStateAction } from "react";
import { Button } from "@/components/ui/button";
import { USER_ROLES } from "@/constants/systemRoles";
import { isImpersonationBrowserSession } from "@/lib/api";
import { canManuallyCreditWallet, getAuthenticatedRoleId, getAuthenticatedUser } from "@/services/accessControl";

type QuotationWalletTopUpActionsProps = {
  amount: string;
  setAmount: Dispatch<SetStateAction<string>>;
  remark: string;
  setRemark: Dispatch<SetStateAction<string>>;
  submitting: boolean;
  agentId?: number;
  onSubmit: () => void | Promise<void>;
  onRefresh: (agentId: number) => void | Promise<unknown>;
};

export function QuotationWalletTopUpActions({
  amount,
  setAmount,
  remark,
  setRemark,
  submitting,
  agentId,
  onSubmit,
  onRefresh,
}: QuotationWalletTopUpActionsProps) {
  const user = getAuthenticatedUser();
  const allowManualCredit = canManuallyCreditWallet();
  const canRecharge = !isImpersonationBrowserSession() &&
    getAuthenticatedRoleId(user) === USER_ROLES.AGENT &&
    Number(user?.agentId) === agentId;
  return (
    <>
      {allowManualCredit && <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-sm font-medium text-[#4a4260] mb-1 block">Add Cash Amount</label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="Enter amount"
            className="w-full px-3 py-2 border border-[#e5d9f2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#d546ab]"
          />
        </div>
        <div>
          <label className="text-sm font-medium text-[#4a4260] mb-1 block">Remark</label>
          <input
            type="text"
            value={remark}
            onChange={(event) => setRemark(event.target.value)}
            placeholder="Wallet top-up remark"
            className="w-full px-3 py-2 border border-[#e5d9f2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#d546ab]"
          />
        </div>
      </div>}

      {!allowManualCredit && !canRecharge && (
        <p role="status" className="text-xs text-slate-600">
          Recharge is not permitted for this login or selected wallet. Ask the booking agent to recharge their own wallet, or contact a Super Admin for an authorized cash top-up. Refresh the wallet afterwards.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {allowManualCredit && (
          <Button type="button" onClick={onSubmit} disabled={submitting} className="bg-[#d546ab] hover:bg-[#be3f97]">
            {submitting ? "Adding Cash..." : "Add Cash Wallet"}
          </Button>
        )}
        {canRecharge && (
          <Button asChild className="bg-[#d546ab] hover:bg-[#be3f97]">
            <a href="/wallet" target="_blank" rel="noopener noreferrer">Recharge via Razorpay</a>
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          onClick={() => void (agentId && onRefresh(agentId))}
          disabled={submitting}
          className="border-[#d546ab] text-[#d546ab]"
        >
          Refresh Wallet
        </Button>
      </div>
    </>
  );
}
