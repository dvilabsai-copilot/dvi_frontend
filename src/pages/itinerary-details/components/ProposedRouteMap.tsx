import { sameRouteEndpoint, routeDirectionPoint } from '../utils/readableRouteMap';
type Point = { lat: number; lon: number };
export type RoadShape = { coordinates: [number, number][]; km: number; estimated?: boolean };
const legColors = ['#7c3aed', '#2563eb', '#0e7490', '#059669', '#d35400', '#475569'];
export type MapStop = {
  kind: 'start' | 'via' | 'visit' | 'fixed' | 'lunch' | 'end';
  name: string;
  point: Point | null;
  hotspotId: number | null;
  manual?: boolean;
  start: number | null;
  end: number | null;
  incoming: { start: number | null; end: number | null; km: number | null } | null;
};

// Only presentation coordinates; never change the itinerary or road geometry.
type RouteLabelPin = { x: number; y: number; pin: { x: number; y: number } };
type RouteLabel = { index: number; pin: RouteLabelPin; badge: string; name: string; timing: string; distance: string; color: string };
function routeLabelLines(value: string): string[] {
  const words = value.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const chunks = word.match(/.{1,24}/gu) ?? [];
    for (const part of chunks) {
      if (line && (line + ' ' + part).length > 24) { lines.push(line); line = ''; }
      line = line ? line + ' ' + part : part;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : ['Unnamed stop'];
}
function routeLabelLayout(items: RouteLabel[]) {
  const sorted = [...items].sort((a,b) => a.pin.pin.x - b.pin.pin.x || a.index - b.index);
  const half = Math.ceil(sorted.length / 2);
  const groups = [sorted.slice(0,half), sorted.slice(half)].map(group =>
    group.sort((a,b) => a.pin.pin.y - b.pin.pin.y || a.index - b.index).map(item => {
      const lines = routeLabelLines(item.name);
      return { ...item, lines, height: 23 + lines.length * 14 + (item.distance ? 13 : 0) };
    })
  );
  const totals = groups.map(group => group.reduce((n,item) => n + item.height + 8, 0));
  const height = Math.max(300, 16 + Math.max(...totals));
  const top = (300 - height) / 2;
  const cards = groups.flatMap((group, side) => {
    let y = top + 8 + Math.max(0, (height - 16 - totals[side]) / 2);
    return group.map(item => {
      const card = {...item, x: side ? 525 : -195, y, side};
      y += item.height + 8;
      return card;
    });
  });
  return { cards, height, top };
}
function usable(point: Point | null): point is Point {
  return !!point && Number.isFinite(point.lat) && Math.abs(point.lat) <= 90 &&
    Number.isFinite(point.lon) && Math.abs(point.lon) <= 180;
}

// Project nearby places at the same scale along both axes, with north at the top.
type DetourOverlay = { name: string; point: Point | null; roads: RoadShape[] | null };

function plot(stops: MapStop[], roads: (RoadShape | null)[], detour?: DetourOverlay) {
  const points = stops.map(stop => stop.point).filter(usable);
  if (detour && usable(detour.point)) points.push(detour.point);
  if (!points.length) return { pins: [], legs: [] };
  const long = (lon: number) => ((lon - points[0].lon + 540) % 360) - 180;
  let west = 0, east = 0, south = points[0].lat, north = south;
  const bound = (lon: number, lat: number) => {
    west = Math.min(west, long(lon)); east = Math.max(east, long(lon));
    south = Math.min(south, lat); north = Math.max(north, lat);
  };
  points.forEach(p => bound(p.lon, p.lat));
  roads.forEach(leg => leg?.coordinates.forEach(([lon, lat]) => bound(lon, lat)));
  detour?.roads?.forEach(leg => leg.coordinates.forEach(([lon, lat]) => bound(lon, lat)));
  const midLat = (north + south) / 2;
  const lonScale = Math.cos(midLat * Math.PI / 180);
  const scale = Math.min(380 / Math.max(0.00001, (east - west) * lonScale), 212 / Math.max(0.00001, north - south));
  const project = (lon: number, lat: number) => ({
    x: 260 + (long(lon) - (east + west) / 2) * lonScale * scale, y: 150 - (lat - midLat) * scale,
  });
  const legs = roads.map(leg => leg?.coordinates.map(([lon, lat]) => project(lon, lat)));
  const pins: { x: number; y: number }[] = [];
  const marker = (point: Point | null) => {
    if (!usable(point)) return null;
    const { x, y } = project(point.lon, point.lat);
    // Keep nearby or co-located labels readable and tether each label to its true coordinate.
    let pin = { x, y };
    for (let i = 1; i <= 320 && pins.some(p => Math.hypot(p.x - pin.x, p.y - pin.y) < 30); i++) {
      const angle = i * 2.4;
      const radius = 7 * Math.sqrt(i);
      pin = { x: Math.max(14, Math.min(506, x + radius * Math.cos(angle))),
        y: Math.max(14, Math.min(286, y + radius * Math.sin(angle))) };
    }
    pins.push(pin);
    return { x, y, pin };
  };
  const sharedEndpoint = !detour && sameRouteEndpoint(stops);
  const markers = stops.map(({ point }, index) => sharedEndpoint && index === stops.length - 1 ? null : marker(point));
  const detourPaths = detour?.roads?.map(road => road.coordinates.map(([lon, lat]) => project(lon, lat)));
  const detourPin = detour ? marker(detour.point) : null;
  return { pins: markers, legs, detourPaths, detourPin };
}

export function ProposedRouteMap({ stops, roads, onRetry, selectedId, selectedIds, clock, saved = false, overLimit = false, expanded = false, mapId, detour }: {
  mapId?: string;
  detour?: DetourOverlay;
  overLimit?: boolean;
  expanded?: boolean;
  stops: MapStop[]; roads?: (RoadShape | null)[] | null; onRetry: () => void; selectedId?: number; selectedIds?: number[]; saved?: boolean; clock: (minutes: number) => string;
}) {
  const time = (value: number | null) => value == null ? '—' : clock(value);
  const highlighted = (stop: MapStop) => saved ? stop.manual === true : selectedIds ? selectedIds.includes(stop.hotspotId ?? 0) : stop.hotspotId === selectedId;
  const accent = overLimit ? '#b91c1c' : '#047857';
  const { pins: points, legs, detourPaths, detourPin } = plot(stops, roads ?? [], detour);
  const compactPins = !detour;
  const sharedEndpoint = compactPins && sameRouteEndpoint(stops);
  const displayedLegs = legs;
  let visit = 0;
  const labels = stops.map(stop => {
    if (stop.kind === 'start') return 'S';
    if (stop.kind === 'end') return 'E';
    if (stop.kind === 'via') return 'V';
    if (stop.kind === 'lunch') return 'L';
    return String(++visit);
  });
  // Named callouts live in dedicated gutters, not on the road drawing.
  const namedItems: RouteLabel[] = compactPins ? points.flatMap((p, i) => {
    const stop = stops[i];
    if (!p || !stop || !Number.isFinite(p.pin.x) || !Number.isFinite(p.pin.y)) return [];
    const combined = sharedEndpoint && i === 0;
    const last = stops[stops.length - 1];
    const name = String(stop.name ?? 'Unnamed stop');
    const displayName = combined && last?.name && last.name !== stop.name ? name + ' / ' + String(last.name) : name;
    const timing = combined ? 'Start ' + time(stop.start) + ' · End ' + time(last?.start ?? null) :
      time(stop.start) + (stop.end !== stop.start ? '–' + time(stop.end) : '');
    const km = combined ? last?.incoming?.km : stop.incoming?.km;
    return [{
      index: i, pin: p, badge: combined ? 'S/E' : labels[i],
      name: displayName, timing, distance: km == null ? '' : (combined ? 'Return · ' : 'Drive · ') + String(km) + ' km',
      color: stop.kind === 'start' ? '#047857' : stop.kind === 'end' ? '#b91c1c' : highlighted(stop) ? accent : '#403773',
    }];
  }) : [];
  const namedLayout = routeLabelLayout(namedItems);
  // Use the side margins for callouts so close city-centre stops can have distinct labels.
  const callouts = points.map((pin, i) => ({ pin, i })).filter(item => item.pin && !['start', 'end'].includes(stops[item.i].kind));
  const sides = [callouts.filter(item => item.pin!.pin.x < 260), callouts.filter(item => item.pin!.pin.x >= 260)];
  const figureId = mapId ?? (saved ? 'learn-route-map' : 'fit-route-map');
  const detourLabel = detour && (detour.name.length > 38 ? detour.name.slice(0, 37).trimEnd() + '…' : detour.name);
  return <figure id={figureId} aria-label={detour ? 'Saved route and detour map' : saved ? 'Saved route map' : 'Proposed route map'} className="rounded-xl border bg-white">
    <figcaption className="px-4 pt-3 text-sm font-semibold">{stops.length ? stops[0].name + ' → ' + stops[stops.length - 1].name : detour?.name}</figcaption>
    <div className={"grid items-start gap-3 p-3 " + (expanded ? "xl:grid-cols-[minmax(0,1fr)_minmax(15rem,25%)]" : "lg:grid-cols-[3fr_2fr]")}>
      <div className="min-w-0 rounded-lg bg-slate-50">
        {(points.length > 0 || detourPin) && <svg viewBox={compactPins && namedItems.length ? "-200 " + namedLayout.top + " 920 " + namedLayout.height : "0 0 520 300"} className={"block w-full rounded-t-lg bg-white" +
          (expanded && !compactPins ? " h-auto lg:max-h-[clamp(12rem,calc(96dvh_-_31rem),30rem)]" : " h-auto")} role="img"
          aria-label={detour && detourPin ? 'Road map with ' + detour.name + ' marked as the requested detour stop' : 'Numbered stops at their route coordinates'}>
          <defs><pattern id={figureId + '-grid'} width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M20 0H0V20" fill="none" stroke="#e2e8f0" strokeWidth="0.8" />
          </pattern></defs>
          <rect width="520" height="300" fill={`url(#${figureId}-grid)`} />
          <text x="12" y="20" fontSize="12" fontWeight="bold" fill="#475569">↑ N</text>
          {compactPins && namedLayout.cards.map(card => <path key={'named-leader-' + card.index}
            d={'M' + card.pin.pin.x + ',' + card.pin.pin.y + ' L' + (card.side ? 516 : 4) + ',' + (card.y + card.height / 2) + ' H' + (card.side ? card.x : card.x + 190)}
            fill="none" stroke="#94a3b8" strokeWidth="0.8" strokeDasharray="2 3" aria-hidden="true" />)}
          {displayedLegs.map((path, i) => {
            if (!path?.length) return null;
            const color = legColors[i % legColors.length];
            return <polyline key={i} aria-label={`Road from ${stops[i].name} to ${stops[i + 1].name}`}
              points={path.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')}
              fill="none" stroke={color} strokeDasharray={roads?.[i]?.estimated ? (compactPins ? "2 4" : "5 4") : compactPins && i > 0 ? "9 3" : undefined} strokeWidth={compactPins ? 2 : 3.5} strokeLinecap="round" strokeLinejoin="round" />;
          })}
          {detourPaths?.map((path, index) => (
            <polyline key={index} aria-label={`Attempted detour leg ${index + 1}`}
              points={path.map(p => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')}
              fill="none" stroke="#b91c1c" strokeDasharray="6 4" strokeWidth="4" strokeLinecap="round" />
          ))}
          {displayedLegs.map((path, i) => {
            if (!path?.length) return null;
            const p = routeDirectionPoint(path, i % 2 ? 0.64 : 0.36);
            if (!p || points.some(pin => pin && Math.hypot(pin.pin.x - p.x, pin.pin.y - p.y) < 18)) return null;
            const angle = p.angle;
            const color = legColors[i % legColors.length];
            return <g key={i}>
              <path d="M6 0L-4 -4L-2 0L-4 4Z" fill={color} transform={`translate(${p.x} ${p.y}) rotate(${angle})`} />
              {!compactPins && <text x={p.x} y={p.y - 7} textAnchor="middle" fontSize="10" fontWeight="bold" stroke="white" strokeWidth="3"
                paintOrder="stroke" fill={color}>{roads?.[i]?.km} km</text>}
            </g>;
          })}
          {points.map((p, i) => p && <g key={i}>
            <title>{sharedEndpoint && i === 0 ? "Start / End" : labels[i]} · {stops[i].name}</title>
            <line x1={p.x} y1={p.y} x2={p.pin.x} y2={p.pin.y} stroke="#64748b" />
            <circle cx={p.x} cy={p.y} r="2" fill="#334155" />
            <circle cx={p.pin.x} cy={p.pin.y} r={sharedEndpoint && i === 0 ? 13 : 10} stroke="white" strokeWidth="1.5"
              fill={stops[i].kind === "start" ? "#047857" : stops[i].kind === "end" ? "#b91c1c" : highlighted(stops[i]) ? accent : "#403773"} />
            <text x={p.pin.x} y={p.pin.y + 3.5} fontSize={sharedEndpoint && i === 0 ? "9" : "11"} textAnchor="middle" fill="white" fontWeight="bold">{sharedEndpoint && i === 0 ? "S/E" : labels[i]}</text>
          </g>)}
          {!compactPins && sides.map((side, sideIndex) => {
            if (side.length > 6) return null;
            const sorted = [...side].sort((a, b) => a.pin!.pin.y - b.pin!.pin.y);
            let previous = 0;
            return sorted.map(({ pin, i }, rank) => {
              const y = Math.min(252 - 30 * (sorted.length - rank - 1), Math.max(48, previous + 30, pin!.pin.y));
              previous = y;
              const x = sideIndex ? 514 : 6;
              const name = stops[i].name;
              const title = name.length > 24 ? name.slice(0, 23).trimEnd() + '…' : name;
              return <text key={i} x={x} y={y} textAnchor={sideIndex ? 'end' : 'start'} fontSize="9" fontWeight="bold"
                stroke="white" strokeWidth="3" paintOrder="stroke" fill={highlighted(stops[i]) ? accent : '#1e293b'}>
                <tspan>{labels[i]} · {title}</tspan><tspan x={x} dy="11" fontWeight="normal">{time(stops[i].start)}</tspan>
              </text>;
            });
          })}
          {!compactPins && points.map((p, i) => {
            const stop = stops[i];
            if (!p || (stop.kind !== 'start' && stop.kind !== 'end')) return null;
            const end = stop.kind === 'end';
            const y = end ? 18 : 274;
            const x = Math.max(115, Math.min(405, p.pin.x));
            const color = end ? '#b91c1c' : '#047857';
            const name = stop.name.length > 39 ? stop.name.slice(0, 38) + '…' : stop.name;
            return <g key={'endpoint-' + i}>
              <title>{stop.name}</title>
              <line x1={p.pin.x} y1={p.pin.y} x2={x} y2={y} stroke={color} strokeWidth="1.3" strokeDasharray="3 2" />
              <rect x={x-110} y={y-12} width="220" height="29" rx="5" fill="white" stroke={color}/>
              <text x={x} y={y-1} textAnchor="middle" fontSize="9" fontWeight="bold" fill={color}>{end ? 'End' : 'Start'} · {name}</text>
              <text x={x} y={y+10} textAnchor="middle" fontSize="9" fill="#334155">{time(stop.start)}</text>
            </g>;
          })}
          {compactPins && namedLayout.cards.map(card => <g key={'named-card-' + card.index}
            transform={'translate(' + card.x + ' ' + card.y + ')'} data-route-label={card.index}>
            <title>{card.name + ' · ' + card.timing + (card.distance ? ' · ' + card.distance : '')}</title>
            <rect width="190" height={card.height} rx="6" fill="#ffffff" stroke="#cbd5e1" />
            <rect x="0" y="5" width="3" height={card.height - 10} rx="1.5" fill={card.color} />
            <circle cx="16" cy="13" r="9" fill={card.color} />
            <text x="16" y="16.5" textAnchor="middle" fill="#fff" fontSize={card.badge === 'S/E' ? 7 : 10} fontWeight="700">{card.badge}</text>
            {card.lines.map((line, j) => <text key={j} x="30" y={15 + j * 14} fill="#1e293b" fontSize="11.5" fontWeight="600"
              textLength={line.length > 20 ? 150 : undefined} lengthAdjust={line.length > 20 ? 'spacingAndGlyphs' : undefined}>{line}</text>)}
            <text x="10" y={17 + card.lines.length * 14} fontSize="10.5" fill="#334155">{card.timing}</text>
            {card.distance && <text x="10" y={30 + card.lines.length * 14} fontSize="10" fill="#64748b">{card.distance}</text>}
          </g>)}
          {detourPin && detour && <g>
            <title>{detour.name}</title>
            <line x1={detourPin.x} y1={detourPin.y} x2={detourPin.pin.x} y2={detourPin.pin.y} stroke="#b91c1c" strokeWidth="1.5" />
            <circle cx={detourPin.x} cy={detourPin.y} r="2" fill="#b91c1c" />
            <circle cx={detourPin.pin.x} cy={detourPin.pin.y} r="10" stroke="white" strokeWidth="2" fill="#b91c1c" />
            <text x={detourPin.pin.x} y={detourPin.pin.y + 3.5} textAnchor="middle" fill="white" fontSize="10" fontWeight="bold">!</text>
            <text x={detourPin.pin.x + (detourPin.pin.x < 260 ? 14 : -14)} y={detourPin.pin.y - 5}
              textAnchor={detourPin.pin.x < 260 ? 'start' : 'end'} fill="#991b1b" fontSize="11" fontWeight="bold"
              stroke="white" strokeWidth="4" paintOrder="stroke">{detourLabel}</text>
          </g>}
        </svg>}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs text-slate-600">
          {detour && <span className="font-medium text-red-800">{detourPaths?.length ? 'Red dashes show the attempted detour' : 'Detour road geometry unavailable'}</span>}
          {roads === undefined ? <span role="status">Loading driving route…</span> : !roads?.some(Boolean) ?
            <><span>Road geometry unavailable for this route.</span><button type="button" className="underline" onClick={onRetry}>Retry map</button></> :
            <>{saved && roads.some(road => !road) && <span className="text-amber-800">Partial map · missing road segments are left blank.</span>}
              <span>{detour ? 'Saved route · OSRM' : roads.some(road => road?.estimated) ? "Short dotted roads show current estimates · OSRM" : "Driving route · OSRM"}</span><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">© OpenStreetMap contributors</a></>}
        </div>
      </div>
      <div className={"min-w-0 space-y-2 " + (expanded ? "lg:max-h-[min(63dvh,36rem)] lg:overflow-y-auto lg:pr-2" : "")}>
        {compactPins && <p className="px-2 pb-1 text-xs text-slate-600">{sharedEndpoint ? "S/E = same start and end. " : ""}Colored lines show driving legs; shared roads can overlap.</p>}
        {detour && <div aria-label="Requested detour stop" role="group" className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-950">
          <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-700 text-xs font-semibold text-white">!</span>
          <div className="min-w-0">
            <p className="font-semibold">{detour.name}</p>
            <p className="text-xs">{detourPin ? 'Requested detour stop' : 'Map pin unavailable'}</p>
          </div>
        </div>}
        <ol aria-label="Map stops in route order" className="space-y-0 divide-y divide-slate-100">
          {stops.map((stop, i) => {
            const inserted = highlighted(stop);
            const road = roads?.[i - 1];
            const highlight = overLimit ? 'border border-red-500 bg-red-50' : 'border border-emerald-500 bg-emerald-50';
            return <li key={i} className={`flex gap-2 rounded-md px-2 py-1 text-xs leading-snug ${inserted ? highlight : ''}`}>
              <span aria-hidden="true" className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                style={{ backgroundColor: stop.kind === "start" ? "#047857" : stop.kind === "end" ? "#b91c1c" : inserted ? accent : "#403773" }}>{labels[i]}</span>
              <div className="min-w-0 break-words"><p className="font-semibold">{stop.name}  {inserted && <span className={overLimit ? 'text-xs text-red-800' : 'text-xs text-emerald-800'}>{saved ? 'Manual' : overLimit ? 'Proposed · Over limit' : 'Inserted'}</span>}</p>
                <p className="tabular-nums">{time(stop.start)}{stop.end !== stop.start && '–' + time(stop.end)}</p>
                {stop.incoming && <p className="text-xs text-slate-600 pl-2 border-l-[3px]" style={{borderColor: legColors[Math.max(0,i-1) % legColors.length]}}>Drive {time(stop.incoming.start)}–{time(stop.incoming.end)}{stop.incoming.km != null && ` · ${stop.incoming.km} km`}</p>}
                {saved && i > 0 && !road && <p className="text-xs text-slate-600">Road geometry unavailable for this saved leg</p>}
                {road && stop.incoming && road.km !== stop.incoming.km &&
                  <p className="text-xs text-slate-600">{road.estimated ? "Current road estimate" : "Mapped road"} · {road.km} km</p>}
                {!usable(stop.point) && <p className="text-xs text-slate-600">Coordinates unavailable</p>}
              </div>
            </li>;
          })}
        </ol>
      </div>
    </div>
  </figure>;
}


export function focusRouteStop(timeline: HTMLElement | null, stop: MapStop) {
  const key = stop.hotspotId ? 'visit-' + stop.hotspotId : stop.kind + '-' + stop.start;
  const row = timeline?.querySelector<HTMLElement>('[data-map-stop="' + key + '"]');
  row?.focus({ preventScroll: true });
  row?.scrollIntoView?.({ block: 'nearest' });
}
