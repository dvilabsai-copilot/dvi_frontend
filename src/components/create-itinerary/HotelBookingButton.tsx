import type { ComponentPropsWithoutRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function HotelBookingButton({ onClick, ...props }: ComponentPropsWithoutRef<"button">) {
  if (import.meta.env.VITE_ENABLE_HOTEL_BOOKING !== "false") {
    return <button {...props} onClick={onClick} />;
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button {...props} />
      </DialogTrigger>
      <DialogContent
        className="z-[3101] max-w-[calc(100%-2rem)] rounded-lg sm:max-w-sm"
        overlayClassName="z-[3100] bg-black/50"
        hideClose
      >
        <DialogHeader>
          <DialogTitle>Hotels</DialogTitle>
          <DialogDescription>This feature is coming soon.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button">OK</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
