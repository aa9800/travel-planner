import { useEffect, useMemo, useRef, useState } from "react";
import type { PlannerStop } from "@travel/shared";
import { getDayAccent } from "@/lib/dayAccent";
import { useT } from "@/i18n/LanguageProvider";

type GeoStop = PlannerStop & { lat: number; lng: number };

type SchematicRouteMapProps = {
  stops: GeoStop[];
  note: string;
};

type Box = { x1: number; y1: number; x2: number; y2: number };

const PAD = 40;
const RADIUS = 11;
const LABEL_HEIGHT = 16;
const LABEL_CHAR = 7.4; // rough width of one character at the label size; Hangul is wider
const FALLBACK = { width: 640, height: 360 };

function labelWidth(text: string) {
  let width = 0;
  for (const char of text) width += /[ㄱ-ㆎ가-힣]/.test(char) ? 13 : LABEL_CHAR;
  return width;
}

function overlaps(a: Box, b: Box) {
  return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
}

// Drawn from the stops' own coordinates when no map provider can load (for example, no API key),
// so a route still reads as a route instead of an empty box. The viewBox follows the element's
// pixel size, so the type sizes in CSS are the sizes on screen.
export function SchematicRouteMap({ stops, note }: SchematicRouteMapProps) {
  const t = useT();
  const frameRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(FALLBACK);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) setSize({ width: Math.round(width), height: Math.round(height) });
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const layout = useMemo(() => {
    const { width, height } = size;
    const midLat = stops.reduce((sum, stop) => sum + stop.lat, 0) / stops.length;
    const kx = Math.cos((midLat * Math.PI) / 180);
    const xs = stops.map((stop) => stop.lng * kx);
    const ys = stops.map((stop) => -stop.lat);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    // An axis with no spread (one stop, or stops in a straight line) is centred, not scaled.
    const spanX = Math.max(...xs) - minX;
    const spanY = Math.max(...ys) - minY;
    const scales = [
      spanX > 1e-9 ? Math.max(width - PAD * 2, 1) / spanX : Infinity,
      spanY > 1e-9 ? Math.max(height - PAD * 2, 1) / spanY : Infinity,
    ];
    const scale = Number.isFinite(Math.min(...scales)) ? Math.min(...scales) : 0;
    const offsetX = (width - spanX * scale) / 2;
    const offsetY = (height - spanY * scale) / 2;

    const points = stops.map((stop, index) => ({
      stop,
      x: offsetX + (xs[index] - minX) * scale,
      y: offsetY + (ys[index] - minY) * scale,
    }));

    // Every marker is an obstacle; each label takes the first side (right, left, below, above)
    // that stays inside the frame and clear of markers and earlier labels.
    const taken: Box[] = points.map((p) => ({
      x1: p.x - RADIUS,
      y1: p.y - RADIUS,
      x2: p.x + RADIUS,
      y2: p.y + RADIUS,
    }));
    taken.push({ x1: width - 40, y1: 10, x2: width - 8, y2: 54 }); // compass
    const placed = points.map((point, pointIndex) => {
      const w = labelWidth(point.stop.name);
      const gap = RADIUS + 6;
      const vertical = gap + LABEL_HEIGHT / 2;
      const candidates = [
        { x: gap, y: 0, anchor: "start" as const },
        { x: -gap, y: 0, anchor: "end" as const },
        { x: 0, y: vertical, anchor: "middle" as const },
        { x: 0, y: -vertical, anchor: "middle" as const },
        { x: RADIUS, y: vertical, anchor: "start" as const },
        { x: -RADIUS, y: vertical, anchor: "end" as const },
        { x: RADIUS, y: -vertical, anchor: "start" as const },
        { x: -RADIUS, y: -vertical, anchor: "end" as const },
      ];
      const boxFor = (c: (typeof candidates)[number]): Box => {
        const left = c.anchor === "start" ? point.x + c.x : c.anchor === "end" ? point.x + c.x - w : point.x - w / 2;
        const top = point.y + c.y - LABEL_HEIGHT / 2;
        return { x1: left, y1: top, x2: left + w, y2: top + LABEL_HEIGHT };
      };
      const inside = (b: Box) => b.x1 >= 2 && b.x2 <= width - 2 && b.y1 >= 2 && b.y2 <= height - 2;
      const ownMarker = taken[pointIndex];
      const isOwnMarker = (box: Box) => box === ownMarker;
      // Area shared with markers and earlier labels; leaving the frame costs more than any overlap.
      const cost = (c: (typeof candidates)[number]) => {
        const b = boxFor(c);
        let total = inside(b) ? 0 : 1e9;
        for (const t of taken) {
          if (isOwnMarker(t) || !overlaps(b, t)) continue;
          total += (Math.min(b.x2, t.x2) - Math.max(b.x1, t.x1)) * (Math.min(b.y2, t.y2) - Math.max(b.y1, t.y1));
        }
        return total;
      };
      let choice = candidates[0];
      let best = Infinity;
      for (const c of candidates) {
        const value = cost(c);
        if (value < best) {
          best = value;
          choice = c;
        }
        if (value === 0) break;
      }
      taken.push(boxFor(choice));
      return { ...point, label: choice };
    });

    const days = new Map<number, typeof placed>();
    placed.forEach((point) => {
      const day = point.stop.dayNumber ?? 1;
      days.set(day, [...(days.get(day) ?? []), point]);
    });

    return [...days.entries()].sort(([a], [b]) => a - b);
  }, [stops, size]);

  const summary = layout
    .map(([day, points]) =>
      t("planner.canvas.schematicDay", { day, stops: points.map((point) => point.stop.name).join(", ") }),
    )
    .join(". ");

  return (
    <figure className="schematic-map">
      <div ref={frameRef} className="schematic-map__frame">
        <svg
          viewBox={`0 0 ${size.width} ${size.height}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={summary}
        >
          {layout.map(([day, points]) => {
            const color = getDayAccent(day).solid;
            return (
              <g key={day}>
                <polyline
                  className="schematic-map__line"
                  points={points.map((point) => `${point.x},${point.y}`).join(" ")}
                  stroke={color}
                />
                {points.map((point, index) => (
                  <g key={point.stop.id} transform={`translate(${point.x} ${point.y})`}>
                    <title>{`Day ${day} · ${index + 1}. ${point.stop.name}`}</title>
                    <circle className="schematic-map__stop" r={RADIUS} stroke={color} />
                    <text className="schematic-map__num" fill={color} dy="4">
                      {index + 1}
                    </text>
                    <text
                      className="schematic-map__label"
                      x={point.label.x}
                      y={point.label.y}
                      dy="4.5"
                      textAnchor={point.label.anchor}
                    >
                      {point.stop.name}
                    </text>
                  </g>
                ))}
              </g>
            );
          })}
          <g
            className="schematic-map__compass"
            transform={`translate(${size.width - 24} 30)`}
            aria-hidden="true"
          >
            <path d="M0 -14 L5 4 L0 1 L-5 4 Z" />
            <text dy="18">N</text>
          </g>
        </svg>
      </div>
      <figcaption className="schematic-map__note">{note}</figcaption>
    </figure>
  );
}
