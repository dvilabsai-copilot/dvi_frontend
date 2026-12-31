import { createContext } from "react";

export type OfflineBookingPanelBridge = {
  planId: number;
  groupType: number;
  ready: boolean;
  busy: boolean;
  guestPending: boolean;
  leadGuest: { name: string; salutation: string; contactNo?: string };
  setLeadGuest: (patch: Partial<{ name: string; salutation: string; contactNo?: string }>) => void;
  guestError?: string;
  retryGuestSave: () => void;
  error?: string;
  closedHost?: HTMLElement;
  register: (host: HTMLElement, planId: number, groupType: number) => void;
  unregister: (host: HTMLElement) => void;
  update: (host: HTMLElement, blocked: boolean, revision: number) => void;
};
export const OfflineBookingPanelContext = createContext<OfflineBookingPanelBridge | null>(null);
