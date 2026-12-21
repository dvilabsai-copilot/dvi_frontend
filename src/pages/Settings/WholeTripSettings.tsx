import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api, isImpersonationBrowserSession } from "@/lib/api";
import { USER_ROLES } from "@/constants/systemRoles";
import { getAuthenticatedRoleId } from "@/services/accessControl";
import { clock } from "../itinerary-details/utils/smartAddTime";

type GlobalPolicy = {
  create: boolean; edit: boolean; showPreview: boolean; recordReasons: boolean; flexibleLunch: boolean;
  earliestLunch: number; latestLunch: number;
};
type HotspotPolicy = {
  importance: number; preferredDay: string; preferredTime: string; lastEntry: number | null;
  bookingRequired: boolean; approach: boolean;
};
type Policy = GlobalPolicy | HotspotPolicy;

export function WholeTripSettings({ hotspotId }: { hotspotId?: number }) {
  if (window.location.hostname !== "staging.dvi.travel" || isImpersonationBrowserSession() ||
      getAuthenticatedRoleId() !== USER_ROLES.ADMIN) return null;
  const scope = hotspotId ? "hotspot/" + hotspotId : "global";
  return <PolicyForm key={scope} scope={scope} />;
}

function Toggle({ name, title, value }: { name: string; title: string; value: boolean }) {
  return <label className="flex items-center gap-2">
    <input name={name} type="checkbox" defaultChecked={value} className="h-4 w-4 accent-pink-600" />{title}
  </label>;
}

function PolicyForm({ scope }: { scope: string }) {
  const path = `itineraries/whole-trip/settings/${scope}`;
  const [policy, setPolicy] = useState<Policy>();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    api(path, { cache: "no-store", signal: controller.signal, redirectOnForbidden: false })
      .then(data => { if (!controller.signal.aborted) setPolicy(data); })
      .catch(() => { if (!controller.signal.aborted) setError("Could not load planning preferences."); });
    return () => controller.abort();
  }, [path, attempt]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!policy || saving) return;
    const values = new FormData(event.currentTarget);
    function time(name: string) {
      const [h, m] = String(values.get(name)).split(":").map(Number);
      return h * 60 + m;
    }
    const body: Policy = "create" in policy ? {
      create: values.has("create"), edit: values.has("edit"), showPreview: values.has("showPreview"),
      recordReasons: values.has("recordReasons"), flexibleLunch: values.has("flexibleLunch"),
      earliestLunch: time("earliestLunch"), latestLunch: time("latestLunch"),
    } : {
      importance: Number(values.get("importance")), lastEntry: values.get("lastEntry") ? time("lastEntry") : null,
      preferredDay: String(values.get("preferredDay")), preferredTime: String(values.get("preferredTime")),
      bookingRequired: values.has("bookingRequired"), approach: values.has("approach"),
    };
    if ("earliestLunch" in body && body.latestLunch < body.earliestLunch) {
      setError("Latest lunch must be at or after the earliest lunch time.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      await api(path, { method: "PUT", body, redirectOnForbidden: false });
      setSaved(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to save these preferences.");
    } finally {
      setSaving(false);
    }
  }
  return <Card className="mt-5">
    <CardHeader><CardTitle className="text-pink-600">Whole-trip planning</CardTitle>
      <p className="text-sm text-slate-600">Save these preferences separately. Existing quotes stay unchanged.</p>
    </CardHeader>
    <CardContent>
      {error && <p role="alert" className="mb-2 text-sm text-red-700">{error}</p>}
      {!policy ? error
        ? <Button type="button" variant="outline" onClick={() => setAttempt(n => n+1)}>Retry</Button>
        : <p role="status">Loading preferences…</p>
        : <form onSubmit={save} onChange={() => { setSaved(false); setError(""); }}>
          <fieldset className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3" disabled={saving}>
            {"create" in policy ? <>
              <Toggle name="create" title="Optimize on creation" value={policy.create} />
              <Toggle name="edit" title="Optimize on edit" value={policy.edit} />
              <Toggle name="showPreview" title="Show trip preview" value={policy.showPreview} />
              <Toggle name="recordReasons" title="Record selection reasons" value={policy.recordReasons} />
              <Toggle name="flexibleLunch" title="Allow flexible lunch" value={policy.flexibleLunch} />
              <div className="col-span-full flex flex-wrap items-end gap-3">
                <label>Earliest lunch<Input required type="time" name="earliestLunch" min="12:00" max="15:00" defaultValue={clock(policy.earliestLunch)} /></label>
                <label>Latest lunch<Input required type="time" name="latestLunch" min="12:00" max="15:00" defaultValue={clock(policy.latestLunch)} /></label>
                <span className="py-2 text-xs text-slate-600">Lunch lasts 45 minutes.</span>
              </div>
            </> : <>
              <label>Importance (0–100)<Input name="importance" required type="number" min="0" max="100" defaultValue={policy.importance} /></label>
              <label>Preferred day<select name="preferredDay" className="block h-10 w-full rounded-md border px-2" defaultValue={policy.preferredDay}>
                <option value="any">Any day</option><option value="arrival">Arrival</option>
                <option value="local">Local sightseeing</option><option value="departure">Departure</option>
              </select></label>
              <label>Preferred time<select name="preferredTime" className="block h-10 w-full rounded-md border px-2" defaultValue={policy.preferredTime}>
                <option value="any">Any time</option><option value="morning">Morning</option><option value="evening">Evening</option>
              </select></label>
              <label>Last entry (optional)<Input name="lastEntry" type="time" defaultValue={policy.lastEntry == null ? "" : clock(policy.lastEntry)} /></label>
              <Toggle name="bookingRequired" title="Advance booking required" value={policy.bookingRequired} />
              <Toggle name="approach" title="Prefer on approach to the city" value={policy.approach} />
            </>}
            <div className="col-span-full flex items-center gap-3">
              <Button type="submit">{saving ? "Saving…" : "Save planning preferences"}</Button>
              {saved && <span role="status" className="text-emerald-800">Preferences saved.</span>}
            </div>
          </fieldset>
        </form>}
    </CardContent>
  </Card>;
}
