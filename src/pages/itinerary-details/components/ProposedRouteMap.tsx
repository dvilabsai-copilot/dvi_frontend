type Point = { lat: number; lon: number };
export type MapStop = {
  kind: 'start' | 'via' | 'visit' | 'fixed' | 'end';
  name: string;
  point: Point | null;
  hotspotId: number | null;
  start: number;
  end: number;
  incoming: { start: number; end: number; km: number } | null;
};

function usable(point: Point | null): point is Point {
  return !!point && Number.isFinite(point.lat) && Math.abs(point.lat) <= 90 &&
    Number.isFinite(point.lon) && Math.abs(point.lon) <= 180;
}

// Project nearby places at the same scale along both axes, with north at the top.
function plot(stops: MapStop[]) {
  const points = stops.map(stop => stop.point).filter(usable);
  if (!points.length) return [];
  const lats = points.map(p => p.lat);
  const midLat = (Math.max(...lats) + Math.min(...lats)) / 2;
  const east = (p: Point) => (((p.lon - points[0].lon + 540) % 360) - 180) * Math.cos(midLat * Math.PI / 180);
  const xs = points.map(east);
  const midX = (Math.max(...xs) + Math.min(...xs)) / 2;
  const scale = Math.min(310 / Math.max(0.00001, Math.max(...xs) - Math.min(...xs)),
    168 / Math.max(0.00001, Math.max(...lats) - Math.min(...lats)));
  const pins: { x: number; y: number }[] = [];
  return stops.map(({ point }) => {
    if (!usable(point)) return null;
    const x = 210 + (east(point) - midX) * scale;
    const y = 128 - (point.lat - midLat) * scale;
    // Keep nearby or co-located labels readable and tether each label to its true coordinate.
    let pin = { x, y };
    for (let i = 1; i <= 320 && pins.some(p => Math.hypot(p.x - pin.x, p.y - pin.y) < 24); i++) {
      const angle = i * 2.4;
      const radius = 7 * Math.sqrt(i);
      pin = { x: Math.max(14, Math.min(406, x + radius * Math.cos(angle))),
        y: Math.max(14, Math.min(242, y + radius * Math.sin(angle))) };
    }
    pins.push(pin);
    return { x, y, pin };
  });
}

export function ProposedRouteMap({ stops, selectedId, clock }: {
  stops: MapStop[]; selectedId: number; clock: (minutes: number) => string;
}) {
  const points = plot(stops);
  let visit = 0;
  const labels = stops.map(stop => {
    if (stop.kind === 'start') return 'S';
    if (stop.kind === 'end') return 'E';
    if (stop.kind === 'via') return 'V';
    return String(++visit);
  });
  return <figure id="fit-route-map" aria-label="Proposed route map" className="rounded-xl border bg-white">
    <figcaption className="px-4 pt-3 text-sm font-semibold">{stops[0].name} → {stops[stops.length - 1].name}</figcaption>
    <div className="grid items-start gap-3 p-3 md:grid-cols-2">
      <div className="rounded-lg bg-slate-50">
        {points.length > 0 && <svg viewBox="0 0 420 256" className="block w-full" role="img" aria-label="Numbered stops at their route coordinates">
          <text x="9" y="18" fontSize="11" fill="#475569">↑ N</text>
          {points.map((p, i) => {
            const prev = points[i - 1];
            return p && prev && <line key={i} x1={prev.x} y1={prev.y} x2={p.x} y2={p.y} stroke="#6355a4" strokeWidth="2.5" />;
          })}
          {points.map((p, i) => p && <g key={i}>
            <title>{labels[i]} · {stops[i].name}</title>
            <line x1={p.x} y1={p.y} x2={p.pin.x} y2={p.pin.y} stroke="#64748b" />
            <circle cx={p.x} cy={p.y} r="2" fill="#334155" />
            <circle cx={p.pin.x} cy={p.pin.y} r="10" stroke="white" strokeWidth="1.5"
              fill={stops[i].hotspotId === selectedId ? '#047857' : '#403773'} />
            <text x={p.pin.x} y={p.pin.y + 4} fontSize="11" textAnchor="middle" fill="white" fontWeight="bold">{labels[i]}</text>
          </g>)}
        </svg>}
        <p className="px-3 py-2 text-xs text-slate-600">{points.length ? 'Lines show visit order. Distances are by road.' : 'Coordinates unavailable for this route.'}</p>
      </div>
      <ol aria-label="Map stops in route order" className="space-y-1">
        {stops.map((stop, i) => {
          const inserted = stop.hotspotId === selectedId;
          return <li key={i} className={`flex gap-2 rounded-md px-2 py-1.5 text-sm ${inserted ? 'border border-emerald-500 bg-emerald-50' : ''}`}>
            <span aria-hidden="true" className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white ${inserted ? 'bg-emerald-700' : 'bg-[#403773]'}`}>{labels[i]}</span>
            <div><p className="font-semibold">{stop.name} {inserted && <span className="text-xs text-emerald-800">Inserted</span>}</p>
              <p className="tabular-nums">{clock(stop.start)}{stop.end !== stop.start && '–' + clock(stop.end)}</p>
              {stop.incoming && <p className="text-xs text-slate-600">Drive {clock(stop.incoming.start)}–{clock(stop.incoming.end)} · {stop.incoming.km} km</p>}
              {!usable(stop.point) && <p className="text-xs text-slate-600">Coordinates unavailable</p>}
            </div>
          </li>;
        })}
      </ol>
    </div>
  </figure>;
}
