import { USER_ROLES } from "../../constants/systemRoles";

// UX deterrent only. Never use this policy to authorize access to API data.
export function isInspectionDeterrentEnabled(
  hostname: string,
  production: boolean,
  explicitOptIn: boolean,
): boolean {
  return explicitOptIn || (production && /^(www\.|staging\.)?dvi\.travel$/i.test(hostname));
}

export function canUseInspectionShortcuts(
  roleId: number,
  hasToken: boolean,
  impersonating: boolean,
  expiresAt: unknown,
  nowSeconds = Date.now() / 1000,
): boolean {
  return hasToken && !impersonating && roleId === USER_ROLES.ADMIN &&
    typeof expiresAt === "number" && Number.isFinite(expiresAt) && expiresAt > nowSeconds;
}

type Shortcut = Pick<KeyboardEvent, "key" | "ctrlKey" | "shiftKey" | "altKey" | "metaKey">;
export function isInspectionShortcut(event: Shortcut): boolean {
  // A synthetic keydown can be a plain Event without a keyboard key.
  if (typeof event.key !== "string") return false;
  const key = event.key.toLowerCase();
  if (key === "f12") return true;
  if (event.ctrlKey && !event.altKey && !event.metaKey) {
    if (event.shiftKey && ["i", "j", "c", "k"].includes(key)) return true;
    if (!event.shiftKey && key === "u") return true;
  }
  return event.metaKey && event.altKey && !event.ctrlKey &&
    ["i", "j", "c", "u"].includes(key);
}

export function installInspectionDeterrent(
  target: Pick<Window, "addEventListener" | "removeEventListener">,
  canInspect: () => boolean,
): () => void {
  const onKeyDown = (event: KeyboardEvent) => {
    if (isInspectionShortcut(event) && !canInspect()) event.preventDefault();
  };
  const onContextMenu = (event: MouseEvent) => {
    if (!canInspect()) event.preventDefault();
  };
  target.addEventListener("keydown", onKeyDown, { capture: true });
  target.addEventListener("contextmenu", onContextMenu, { capture: true });
  return () => {
    target.removeEventListener("keydown", onKeyDown, { capture: true });
    target.removeEventListener("contextmenu", onContextMenu, { capture: true });
  };
}
