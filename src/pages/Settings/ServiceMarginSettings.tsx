import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { MarginRate, MarginRule, ServiceMarginConfig } from "@/services/GlobalSettingsService";

const GST_RATES = [0, 5, 12, 18, 28];
export const emptyServiceMarginConfig = (): ServiceMarginConfig => ({
  transportDefault: { percentage: 0, gstIncluded: false, gstPercentage: 0 }, hotelRules: [], transportRules: [],
});
const newRule = (defaultRate: MarginRate): MarginRule => ({ fromDate: "", toDate: "", ...defaultRate });
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && s >= "1000-01-01" && Number.isFinite(Date.parse(s + "T00:00:00Z")) && new Date(s + "T00:00:00Z").toISOString().slice(0,10) === s;
const validRate = (r: MarginRate) => Number.isFinite(r.percentage) && r.percentage >= 0 && r.percentage <= 100 && Math.abs(r.percentage * 100 - Math.round(r.percentage * 100)) < 1e-7 && GST_RATES.includes(r.gstPercentage);
const dateLabel = (s: string) => s.split("-").reverse().join("-");

function RateFields<T extends MarginRate>({ prefix, value, onChange, disabled }: { prefix: string; value: T; onChange: (value: T) => void; disabled: boolean }) {
  return <>
    <div><Label>{prefix} Margin (In Percentage) *</Label><Input type="number" min={0} max={100} step="0.01" value={Number.isFinite(value.percentage) ? value.percentage : ""} disabled={disabled} onChange={e => onChange({ ...value, percentage: e.target.value === "" ? NaN : Number(e.target.value) })} /></div>
    <div><Label>{prefix} Margin GST Type *</Label><Select disabled={disabled} value={value.gstIncluded ? "true" : "false"} onValueChange={v => onChange({ ...value, gstIncluded: v === "true" })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="true">Included</SelectItem><SelectItem value="false">Excluded</SelectItem></SelectContent></Select></div>
    <div><Label>{prefix} Margin GST Percentage *</Label><Select disabled={disabled} value={String(value.gstPercentage)} onValueChange={v => onChange({ ...value, gstPercentage: Number(v) })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{GST_RATES.map(n => <SelectItem key={n} value={String(n)}>{n}% GST</SelectItem>)}</SelectContent></Select></div>
  </>;
}

export function DateMarginRules({ category, rules, defaultRate, onChange, disabled, onEditingChange }: { category: "Hotel" | "Transport"; rules: MarginRule[]; defaultRate: MarginRate; onChange: (rules: MarginRule[]) => void; disabled: boolean; onEditingChange: (editing: boolean) => void }) {
  const [draft, setDraft] = useState<MarginRule | null>(null);
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [error, setError] = useState("");
  const open = (index: number | null) => { setEditIndex(index); setDraft(index === null ? newRule(defaultRate) : { ...rules[index] }); setError(""); onEditingChange(true); };
  const cancel = () => { setDraft(null); setEditIndex(null); setError(""); onEditingChange(false); };
  const apply = () => {
    if (!draft || disabled) return;
    if (!validDate(draft.fromDate) || !validDate(draft.toDate) || draft.fromDate > draft.toDate) { setError("Select valid From and To dates."); return; }
    if (!validRate(draft)) { setError("Enter a margin from 0 to 100% (up to 2 decimals) and a valid GST rate."); return; }
    if (rules.some((r,i) => i !== editIndex && r.fromDate <= draft.toDate && draft.fromDate <= r.toDate)) { setError("Date ranges must not overlap."); return; }
    if (editIndex === null && rules.length >= 100) { setError("Maximum 100 date rules."); return; }
    onChange([...rules.filter((_,i) => i !== editIndex), draft].sort((a,b) => a.fromDate.localeCompare(b.fromDate)));
    cancel();
  };
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="text-pink-600">{category} Date-wise Margin</CardTitle><Button type="button" variant="outline" disabled={disabled || draft !== null} onClick={() => open(null)}>+ Add Date-wise Margin</Button></div>
    {draft && <div className="space-y-3 rounded-md border p-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2"><div><Label>From Date *</Label><Input type="date" value={draft.fromDate} disabled={disabled} onChange={e => setDraft({ ...draft, fromDate: e.target.value })} /></div><div><Label>To Date *</Label><Input type="date" min={draft.fromDate || undefined} value={draft.toDate} disabled={disabled} onChange={e => setDraft({ ...draft, toDate: e.target.value })} /></div></div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3"><RateFields prefix={category} value={draft} onChange={setDraft} disabled={disabled} /></div>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={cancel}>Cancel</Button><Button type="button" disabled={disabled} onClick={apply}>{editIndex === null ? "Add Rule" : "Apply Edit"}</Button></div>
    </div>}
    <div className="overflow-x-auto rounded-md border"><table className="w-full text-sm"><thead className="bg-muted/50"><tr>{["From Date","To Date","Margin","GST Type","GST %","Action"].map(h => <th key={h} className="whitespace-nowrap px-3 py-2 text-left font-medium">{h}</th>)}</tr></thead><tbody>
      {!rules.length && <tr><td colSpan={6} className="px-3 py-4 text-center text-muted-foreground">No date-wise rules configured.</td></tr>}
      {rules.map((rule,i) => <tr key={rule.fromDate + ":" + rule.toDate} className="border-t"><td className="whitespace-nowrap px-3 py-2">{dateLabel(rule.fromDate)}</td><td className="whitespace-nowrap px-3 py-2">{dateLabel(rule.toDate)}</td><td className="px-3 py-2">{rule.percentage}%</td><td className="px-3 py-2">{rule.gstIncluded ? "Included" : "Excluded"}</td><td className="px-3 py-2">{rule.gstPercentage}%</td><td className="whitespace-nowrap px-3 py-2"><Button type="button" size="sm" variant="ghost" disabled={disabled || draft !== null} onClick={() => open(i)}>Edit</Button><Button type="button" size="sm" variant="ghost" className="text-red-600" disabled={disabled || draft !== null} onClick={() => onChange(rules.filter((_,j) => i !== j))}>Delete</Button></td></tr>)}
    </tbody></table></div>
  </div>;
}

export function TransportMarginCard({ config, onChange, disabled, onEditingChange }: { config: ServiceMarginConfig; onChange: (value: ServiceMarginConfig) => void; disabled: boolean; onEditingChange: (editing: boolean) => void }) {
  return <Card><CardContent className="pt-6"><DateMarginRules category="Transport" rules={config.transportRules} defaultRate={config.transportDefault} onChange={transportRules => onChange({ ...config, transportRules })} disabled={disabled} onEditingChange={onEditingChange}/></CardContent></Card>;
}
