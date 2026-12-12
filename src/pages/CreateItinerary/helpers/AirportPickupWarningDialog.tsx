import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export type AirportPickupNotice = {
  messages: string[];
  onContinue: () => void;
};

export function AirportPickupWarningDialog({ notice }: { notice: AirportPickupNotice | null }) {
  if (!notice) return null;

  return (
    <AlertDialog open>
      <AlertDialogContent onEscapeKeyDown={(event) => event.preventDefault()}>
        <AlertDialogHeader>
          <AlertDialogTitle>Review airport pickup</AlertDialogTitle>
          <AlertDialogDescription>
            Your itinerary is saved. You can review the airport transfer and change the pickup time in Itinerary Details.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          {notice.messages.map((message) => <li key={message}>{message}</li>)}
        </ul>
        <AlertDialogFooter>
          <AlertDialogAction onClick={notice.onContinue}>I understand and continue</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
