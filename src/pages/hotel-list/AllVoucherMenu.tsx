import { useRef, useState } from "react";
import { ChevronDown, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { downloadAuthenticatedFile } from "@/services/itineraryPdf";
import type { VoucherBrand } from "@/services/combinedVoucherPdf";

export function AllVoucherMenu({ planId, groupType, disabled, guestDetailsValid }: {
  planId: number; groupType: number; disabled?: boolean; guestDetailsValid: boolean;
}) {
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const validateGuest = () => {
    if (guestDetailsValid) return true;
    toast.warning("Please fill in the guest details first.");
    return false;
  };
  const download = async (brand: VoucherBrand) => {
    setOpen(false);
    if (!validateGuest() || disabled || busyRef.current || !Number.isSafeInteger(planId) || planId <= 0 ||
        !Number.isSafeInteger(groupType) || groupType <= 0) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await downloadAuthenticatedFile(
        `itineraries/${planId}/provisional-all-voucher-pdf/${groupType}/${brand}`,
        `${brand}-provisional-voucher-${planId}.pdf`,
      );
      toast.success("Provisional voucher downloaded.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to download voucher.");
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  return (
    <div className="ml-auto shrink-0">
      <DropdownMenu modal={false} open={open && guestDetailsValid && !disabled && !busy}
        onOpenChange={next => setOpen(next && validateGuest() && !disabled && !busy)}>
        <DropdownMenuTrigger asChild>
          <Button type="button" size="sm" variant="outline"
            className="gap-1.5 border-violet-200 text-violet-800 hover:bg-violet-50 hover:text-violet-900"
            disabled={busy || (guestDetailsValid && disabled)} aria-label="All Voucher" title="Download provisional itinerary vouchers">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <FileText className="size-4" aria-hidden="true" />}
            All Voucher
            <ChevronDown className="size-3" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="z-[100]">
          <DropdownMenuItem disabled={!guestDetailsValid || disabled || busy} onSelect={() => void download("agent")}>Download Agent Voucher</DropdownMenuItem>
          <DropdownMenuItem disabled={!guestDetailsValid || disabled || busy} onSelect={() => void download("dvi")}>Download DVI Voucher</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
