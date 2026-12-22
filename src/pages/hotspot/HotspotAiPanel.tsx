import { useState } from "react";
import { Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { HotspotAiPreview, HotspotAiSource } from "@/services/hotspotService";
import type { HotspotAiEnrichment } from "./useHotspotAiEnrichment";

export function HotspotAiAction({ ai, disabled }: { ai: HotspotAiEnrichment; disabled: boolean }) {
  return (
    <Button type="button" variant="outline" size="sm" className="mt-1.5 min-h-9 gap-1.5"
      disabled={disabled || ai.name.length < 2 || ai.current?.pending} onClick={() => void ai.preview()}>
      <Sparkles className="h-4 w-4" aria-hidden="true" />
      {ai.current?.pending ? "Searching…" : "Auto-fill with AI"}
    </Button>
  );
}

function SourceLink({ source }: { source: HotspotAiSource }) {
  if (!/^https?:\/\//i.test(source.url)) return null;
  return <a className="break-words text-primary underline underline-offset-2" href={source.url}
    target="_blank" rel="noopener noreferrer" title={"Retrieved " + source.retrievedAt}>{source.title}</a>;
}

function ReviewSuggestions({ ai, result, disabled }: {
  ai: HotspotAiEnrichment; result: HotspotAiPreview; disabled: boolean;
}) {
  const [selection, setSelection] = useState<Record<string, boolean>>({});
  const isSelected = (id: string) => selection[id] ?? (!ai.editing && id !== "name");
  const selected = new Set(ai.rows.filter(row => isSelected(row.id)).map(row => row.id));
  const conflicts = result.fieldEvidence.filter(item => item.status === "conflicting");
  return <>
    {ai.rows.length > 0 && (
      <fieldset className="space-y-2">
        <legend className="mb-2 font-medium">Choose suggestions to apply</legend>
        {ai.editing && <p className="text-muted-foreground">Select the changes to put in the form, then choose Update to save.</p>}
        <ul className="grid gap-2 sm:grid-cols-2">
          {ai.rows.map(row => {
            const evidence = result.fieldEvidence.find(item => item.field === row.id);
            return (
              <li key={row.id} className="min-w-0 rounded-md border bg-background p-2.5">
                <label className="flex items-start gap-2">
                  <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                    checked={isSelected(row.id)} onChange={e => setSelection({ ...selection, [row.id]: e.target.checked })} />
                  <span className="min-w-0">
                    <span className="block font-medium">{row.label}</span>
                    {row.currentValue !== undefined && (
                      <span className="block break-words text-muted-foreground">Current · {row.currentValue || "Empty"}</span>
                    )}
                    <span className="block break-words">{ai.editing && "Suggested · "}{row.value}</span>
                  </span>
                </label>
                {evidence && (
                  <p className="ml-6 mt-1 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                    <span>{evidence.status === "verified" ? "Sourced" : "Suggested"}</span>
                    {evidence.sources.map(source => <SourceLink source={source} key={source.url} />)}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        <Button type="button" size="sm" onClick={() => ai.apply(selected)} disabled={disabled || !selected.size}>
          Apply selected suggestions
        </Button>
      </fieldset>
    )}
    {ai.editing && ai.rows.length === 0 && <p>The form already contains the available suggestions.</p>}
    {conflicts.flatMap(item => item.sources.map(source => (
      <p key={item.field + source.url} className="text-xs">Conflicting {item.field.split(".")[1]} hours · <SourceLink source={source} /></p>
    )))}
  </>;
}

export function HotspotAiPanel({ ai, disabled, onUseExisting, className }: {
  ai: HotspotAiEnrichment;
  disabled: boolean;
  onUseExisting?: (record: { id: number; name: string }) => void;
  className?: string;
}) {
  const result = ai.current?.result;
  if (!result && !ai.current?.error && !ai.current?.pending && !ai.showCityInput) return null;
  return (
    <section aria-label="Hotspot suggestions" className={cn("min-w-0 space-y-3 rounded-md border bg-muted/40 p-3 text-sm", className)}>
      <div aria-live="polite" className="space-y-1">
        {ai.current?.pending && <p>Searching for the venue and its sources…</p>}
        {ai.current?.error && <p className="text-destructive">{ai.current.error}</p>}
        {result?.venue && (
          <p className="break-words">
            <strong>{result.venue.name}</strong> · {result.venue.city}
            {result.venue.address && <> · {result.venue.address}</>} · <SourceLink source={result.venue.source} />
          </p>
        )}
        {result?.warnings.map(warning => <p key={warning} className="text-muted-foreground">{warning}</p>)}
        {ai.disclaimerSources.length > 0 && (
          <p className="flex flex-wrap gap-x-2"><strong>Hotspot Disclaimer sources</strong>
            {ai.disclaimerSources.map(source => <SourceLink source={source} key={source.url} />)}
          </p>
        )}
        {result?.venue && result.status !== "duplicate" && result.accessNote && (
          <p><strong>Published visitor access</strong> · {result.accessNote.text} · <SourceLink source={result.accessNote.source} /></p>
        )}
        {result?.venue && result.status !== "duplicate" && !Object.keys(result.suggestions.openingHours ?? {}).length && (
          <p className="font-medium">No verified opening and closing times found for this venue.</p>
        )}
        {result?.status === "duplicate" && <p className="font-medium">
          {ai.editing ? "Another Hotspot Master record matches this venue." : "This venue is already in Hotspot Master."}
        </p>}
      </div>
      {ai.editing && result?.status === "partial" && !result.venue && (
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => void ai.preview()}>
          Try again
        </Button>
      )}
      {ai.showCityInput && (
        <div className="max-w-sm space-y-1">
          <Label htmlFor="hotspot-ai-city">City for AI search</Label>
          <Input id="hotspot-ai-city" value={ai.city} maxLength={160}
            placeholder={ai.cityHint || "Enter the venue’s city"}
            onChange={e => ai.setCity(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void ai.preview(); } }} />
        </div>
      )}
      {result?.duplicates.map(record => (
        <div key={record.id} className="flex flex-wrap items-center gap-2">
          <Link className="text-primary underline underline-offset-2" to={"/hotspots/" + record.id + "/preview"}>
            View {record.name} (#{record.id})
          </Link>
          {onUseExisting && <Button type="button" variant="outline" size="sm" disabled={disabled}
            onClick={() => onUseExisting(record)}>Use existing hotspot</Button>}
        </div>
      ))}
      {result?.candidates.map(candidate => (
        <div key={candidate.id} className="flex flex-wrap items-center gap-2 rounded-md border bg-background p-2">
          <span className="min-w-0 break-words">{candidate.name} · {candidate.city}
            {candidate.address && <> · {candidate.address}</>} · <SourceLink source={candidate.source} /></span>
          <Button type="button" variant="outline" size="sm" disabled={disabled}
            onClick={() => void ai.preview(candidate.id)}>Select venue</Button>
        </div>
      ))}
      {result?.venue && result.status !== "duplicate" && (
        <>
          <Button type="button" variant="outline" size="sm" disabled={disabled}
            onClick={() => {
              document.getElementById("hotspot-gallery-photos")?.focus();
              document.getElementById("hotspot-gallery-search")?.click();
            }}>
            Go to gallery photos and video
          </Button>
          <ReviewSuggestions key={result.requestId} ai={ai} result={result} disabled={disabled} />
        </>
      )}
    </section>
  );
}
