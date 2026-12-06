import { useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, isImpersonationBrowserSession } from "@/lib/api";
import { getAuthenticatedRoleId } from "@/services/accessControl";
import { TripAdvisorCommitments, type Commitments } from "./TripAdvisorCommitments";

type Advice = {
  id: number;
  markdown: string;
  model: string;
  generatedAt: string;
  expiresAt?: string;
  reused: boolean;
  apiRequests: number;
  travelEvidence: {
    day: number;
    from: string;
    to: string;
    via: (string | null)[];
    scheduledDriveMinutes: number | null;
    savedDviRoute: { kilometres: number | null; driveDuration: string | null } | null;
    roadEstimate: { driveMinutes: number; roadKm: number } | null;
  }[];
  usage: {
    inputTokens: number | null;
    cachedInputTokens: number | null;
    outputTokens: number | null;
    reasoningTokens: number | null;
    totalTokens: number | null;
    webSearchCalls: number;
    estimatedCostUsd: number | null;
  } | null;
};

const format = (value: number | null | undefined) => value == null ? "—" : new Intl.NumberFormat("en-IN").format(value);
const reviewTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
});

function sections(markdown: string) {
  const headings = [...markdown.matchAll(/^##[ \t]+(Recommended sightseeing|Reasons and alternatives|Technical findings)[ \t]*\r?$/gim)];
  if (headings.map(heading => heading[1].toLowerCase()).join("|") !==
      "recommended sightseeing|reasons and alternatives|technical findings") return { sightseeing: markdown };
  const [sightseeing, alternatives, technical] = headings;
  const preamble = markdown.slice(0, sightseeing.index).trim();
  return {
    sightseeing: [preamble, markdown.slice(sightseeing.index + sightseeing[0].length, alternatives.index).trim()].filter(Boolean).join("\n\n"),
    alternatives: markdown.slice(alternatives.index + alternatives[0].length, technical.index).trim(),
    technical: markdown.slice(technical.index + technical[0].length).trim(),
  };
}

function AdviceMarkdown({ value }: { value: string }) {
  return <div className="space-y-3 break-words text-sm leading-6 text-slate-800 [&_a]:text-[#983178] [&_a]:underline [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:border-t [&_h2]:pt-3 [&_h2]:text-base [&_h2]:font-semibold [&_h3]:border-t [&_h3]:pt-3 [&_h3]:text-base [&_h3]:font-semibold [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_td]:border-b [&_td]:px-2 [&_td]:py-1 [&_th]:border-b [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_ul]:list-disc [&_ul]:pl-6">
    <Markdown remarkPlugins={[remarkGfm]} skipHtml disallowedElements={["img", "input"]}
      urlTransform={url => /^https:\/\//i.test(url) ? url : ""}
      components={{
        a: ({ href, children }) => href ? <a href={href} target="_blank" rel="noreferrer">{children}</a> : <span>{children}</span>,
        table: ({ children }) => <div className="overflow-x-auto"><table className="w-full text-sm">{children}</table></div>,
      }}>
      {value}
    </Markdown>
  </div>;
}

function TechnicalFindings({ value, travel }: { value?: string; travel: Advice["travelEvidence"] }) {
  return <details className="mb-2 border-t border-slate-200 py-2 text-sm">
    <summary className="cursor-pointer font-medium text-slate-950">Technical findings</summary>
    {value && <div className="mt-3"><AdviceMarkdown value={value} /></div>}
    {travel.length > 0 && <div className="mt-3">
      <p className="mb-2 text-xs leading-relaxed text-slate-600">Saved DVi drive slots come from the quote timeline. The stored route is DVi’s reference. OSRM estimates use endpoint and via coordinates and exclude live traffic.</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[31rem] text-left text-sm">
          <thead className="border-b text-xs text-slate-600"><tr>
            <th scope="col" className="px-2 py-2 font-medium">Route</th>
            <th scope="col" className="px-2 py-2 font-medium">Saved DVi travel</th>
            <th scope="col" className="px-2 py-2 font-medium">OSRM road estimate</th>
          </tr></thead>
          <tbody>{travel.map(({ day, from, to, via, scheduledDriveMinutes, savedDviRoute, roadEstimate }) => <tr key={day} className="border-b align-top">
            <th scope="row" className="px-2 py-2 font-medium">
              Day {day} · {from} → {to}
              {via.length > 0 && <span className="block text-xs font-normal text-slate-600">Via {via.filter(Boolean).join(", ")}</span>}
            </th>
            <td className="px-2 py-2 tabular-nums">
              {scheduledDriveMinutes == null ? "No saved drive slot" : `${format(scheduledDriveMinutes)} min scheduled`}
              {savedDviRoute && <span className="block text-xs text-slate-600">Stored route · {[savedDviRoute.driveDuration,
                savedDviRoute.kilometres == null ? null : `${format(Math.round(savedDviRoute.kilometres * 10) / 10)} km`].filter(Boolean).join(" · ") || "Unavailable"}</span>}
            </td>
            <td className="px-2 py-2 tabular-nums">{roadEstimate ? `${format(roadEstimate.driveMinutes)} min · ${format(roadEstimate.roadKm)} km` : "Unavailable"}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </div>}
  </details>;
}

export function TripAdvisor({ quoteId }: { quoteId: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [commitments, setCommitments] = useState<Commitments | null>(null);
  const [commitmentsError, setCommitmentsError] = useState("");
  if (!quoteId || isImpersonationBrowserSession() || getAuthenticatedRoleId() !== 1 ||
      (window.location.hostname !== "staging.dvi.travel" && !import.meta.env.DEV)) return null;

  const path = `itineraries/${encodeURIComponent(quoteId)}/trip-advisor`;
  const presentation = advice ? sections(advice.markdown) : null;

  async function requestCommitments() {
    setCommitmentsError("");
    try {
      const value = await api(`${path}/commitments`, { cache: "no-store", redirectOnForbidden: false });
      setCommitments(value as Commitments);
    } catch {
      setCommitmentsError("The saved trip commitments could not be loaded.");
    }
  }

  async function requestAdvice(regenerate = false) {
    setBusy(true);
    setError("");
    try {
      const result = await api(path, { method: "POST", body: { regenerate }, cache: "no-store", redirectOnForbidden: false });
      setAdvice(result as Advice);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The Trip Advisor is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  async function downloadRun() {
    if (!advice) return;
    setDownloading(true);
    setError("");
    try {
      const run = await api(`${path}/runs/${advice.id}`, { cache: "no-store", redirectOnForbidden: false });
      const url = URL.createObjectURL(new Blob([JSON.stringify(run, null, 2)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${quoteId}-trip-advisor-run-${advice.id}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not download the advisor run.");
    } finally {
      setDownloading(false);
    }
  }

  return <Dialog open={open} onOpenChange={next => {
    setOpen(next);
    if (next) {
      void requestCommitments();
      if (!busy) void requestAdvice();
    }
  }}>
    <DialogTrigger asChild>
      <Button variant="outline" className="border-[#d546ab] text-[#983178] hover:bg-[#fdf6ff]">AI Trip Advisor</Button>
    </DialogTrigger>
    <DialogContent data-ui="trip-advisor" className="flex max-h-[90dvh] max-w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl">
      <DialogHeader className="shrink-0 border-b px-5 py-4 pr-12 sm:px-7">
        <DialogTitle className="text-lg">AI Trip Advisor</DialogTitle>
        <DialogDescription>{quoteId} · Read-only sightseeing advice</DialogDescription>
      </DialogHeader>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-7">
        <TripAdvisorCommitments value={commitments} error={commitmentsError} />
        {busy && <p role="status" className="mb-3 text-sm text-slate-600">Reviewing the itinerary…</p>}
        {error && <p role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
        {error && !advice && !busy && <Button variant="outline" size="sm" onClick={() => { void requestCommitments(); void requestAdvice(); }}>Retry advisor</Button>}
        {advice && presentation && <>
          <div className="mb-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
            <span className="font-medium text-slate-900">{advice.reused ? "Saved recommendation reused" : "Generated with AI"}</span>
            <span title={advice.expiresAt ? `Cache expires ${reviewTime.format(new Date(advice.expiresAt))} IST` : undefined}>
              Last AI review · <time dateTime={advice.generatedAt}>{reviewTime.format(new Date(advice.generatedAt))} IST</time>
            </span>
            <span>{advice.model}</span>
            <span>{advice.apiRequests} new API {advice.apiRequests === 1 ? "request" : "requests"}</span>
            <span>{format(advice.usage?.totalTokens)} tokens</span>
            <span>{format(advice.usage?.webSearchCalls)} web {advice.usage?.webSearchCalls === 1 ? "search" : "searches"}</span>
            <span>{advice.usage?.estimatedCostUsd == null ? "Cost unavailable" : `$${advice.usage.estimatedCostUsd.toFixed(4)} estimated`}</span>
          </div>
          <TechnicalFindings value={presentation.technical} travel={advice.travelEvidence ?? []} />
          {presentation.alternatives ? <Tabs defaultValue="sightseeing">
            <TabsList aria-label="Advisor recommendations" className="flex h-auto w-full flex-wrap justify-start gap-x-3 rounded-none border-b bg-transparent p-0">
              <TabsTrigger value="sightseeing" className="-mb-px rounded-none border-b-2 border-transparent px-0 py-2.5 text-xs data-[state=active]:border-[#983178] data-[state=active]:shadow-none sm:text-sm">Recommended sightseeing</TabsTrigger>
              <TabsTrigger value="alternatives" className="-mb-px rounded-none border-b-2 border-transparent px-0 py-2.5 text-xs data-[state=active]:border-[#983178] data-[state=active]:shadow-none sm:text-sm">Reasons and alternatives</TabsTrigger>
            </TabsList>
            <TabsContent value="sightseeing" className="mt-3"><AdviceMarkdown value={presentation.sightseeing} /></TabsContent>
            <TabsContent value="alternatives" className="mt-3"><AdviceMarkdown value={presentation.alternatives} /></TabsContent>
          </Tabs> : <article aria-label="Sightseeing recommendations" className="mt-3"><AdviceMarkdown value={presentation.sightseeing} /></article>}
        </>}
      </div>
      {advice && <footer className="flex shrink-0 flex-wrap justify-between gap-2 border-t px-5 py-3 sm:px-7">
        <Button variant="outline" size="sm" disabled={downloading || busy} onClick={() => void downloadRun()}>
          {downloading ? "Downloading…" : "Download API run"}
        </Button>
        <Button size="sm" disabled={busy || downloading} onClick={() => { void requestCommitments(); void requestAdvice(true); }}>Regenerate with AI</Button>
      </footer>}
    </DialogContent>
  </Dialog>;
}
