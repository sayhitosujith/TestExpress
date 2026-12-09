import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChartFrame, DataTable, MARK, Tooltip } from "./HomePageAnalyticsCharts";

// Where landing-page visits came from, as a shaded world map with a table twin.
//
// Its own module rather than another chart in HomePageAnalyticsCharts: it is
// the one chart with a data file of its own (the country outlines), and it
// loads that file only when the panel draws it, so the outlines never reach
// the landing page's bundle or the Super Admin page's first paint.

/** The two readings: the picture, and the same rows as text. */
const MAP_VIEWS = [
  { value: "map", label: "Map", hint: "Each country shaded by its visits" },
  { value: "table", label: "Table", hint: "Every country and its visits, as text" },
];

/** Floor for a shaded country, so one visit is visibly different from none. */
const MIN_OPACITY = 0.2;

/**
 * "IN" -> "India", using the browser's own country names.
 *
 * Intl rather than a table of names shipped here: every supported browser has
 * one, and it is already in the reader's language.
 */
const regionNames = (() => {
  try {
    return new Intl.DisplayNames(undefined, { type: "region" });
  } catch {
    return null;
  }
})();
const countryName = (code) => {
  if (!code) return "Unknown";
  try {
    return (regionNames && regionNames.of(code)) || code;
  } catch {
    return code;
  }
};

/**
 * How dark a country is drawn.
 *
 * Square-root rather than linear: traffic is lopsided, and on a linear scale
 * one busy country turns every other visited country the same pale shade as an
 * unvisited one would be if it were shaded at all.
 */
const shade = (visits, max) => MIN_OPACITY + (1 - MIN_OPACITY) * Math.sqrt(visits / Math.max(1, max));

/**
 * The visitor map.
 *
 * @param {{countries?: {country: string|null, visits: number}[], visits: number}} props
 *   `countries` as the summary reports it, ranked, with a null country for
 *   visits that could not be placed; `visits` is the window's total, which the
 *   rows add up to. Undefined `countries` means a backend from before countries
 *   were recorded.
 */
export default function VisitorMap({ countries, visits }) {
  const [view, setView] = useState("map");
  const [outlines, setOutlines] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [hover, setHover] = useState(null); // { code, left, top }
  const frame = useRef(null);

  useEffect(() => {
    let alive = true;
    import("./assets/worldMap.json")
      .then((m) => alive && setOutlines(m.default || m))
      .catch((err) => alive && setLoadError(err.message));
    return () => {
      alive = false;
    };
  }, []);

  const placed = useMemo(() => (countries || []).filter((r) => r.country), [countries]);
  const byCode = useMemo(() => new Map(placed.map((r) => [r.country, r.visits])), [placed]);
  const max = useMemo(() => Math.max(1, ...placed.map((r) => r.visits)), [placed]);
  const unplaced = (countries || []).filter((r) => !r.country).reduce((n, r) => n + r.visits, 0);

  const title = "Where they came from";

  if (!countries) {
    return (
      <ChartFrame title={title} view={view} onView={setView} views={MAP_VIEWS}>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          This backend does not report countries yet. Deploy the current backend and new visits
          will appear here.
        </p>
      </ChartFrame>
    );
  }

  const onMove = (code) => (e) => {
    const box = frame.current && frame.current.getBoundingClientRect();
    if (!box) return;
    setHover({ code, left: e.clientX - box.left, top: e.clientY - box.top + 14 });
  };

  return (
    <ChartFrame title={title} view={view} onView={setView} views={MAP_VIEWS}>
      {view === "table" ? (
        <DataTable
          head={["Country", "Visits"]}
          rows={countries.map((r) => [
            r.country ? countryName(r.country) : "Unknown (not recorded)",
            r.visits.toLocaleString() + " · " + Math.round((r.visits / Math.max(1, visits)) * 100) + "%",
          ])}
        />
      ) : loadError ? (
        <p className="text-xs text-red-700 dark:text-red-300">The map could not be loaded: {loadError}</p>
      ) : !outlines ? (
        <p className="text-xs text-gray-500 dark:text-gray-400">Loading the map…</p>
      ) : (
        <div ref={frame} className="relative" onMouseLeave={() => setHover(null)}>
          <svg
            viewBox={`0 0 ${outlines.width} ${outlines.height}`}
            className="block h-auto w-full"
            role="img"
            aria-label={
              placed.length
                ? "World map of visits. Most visits: " +
                  placed
                    .slice(0, 3)
                    .map((r) => countryName(r.country) + " " + r.visits)
                    .join(", ") +
                  ". The Table view lists every country."
                : "World map of visits. No visit in this window has a known country."
            }
          >
            {outlines.countries.map((c, i) => {
              const n = c.id ? byCode.get(c.id) || 0 : 0;
              return (
                <path
                  key={c.id || c.name || i}
                  d={c.d}
                  onMouseMove={c.id ? onMove(c.id) : undefined}
                  // Unvisited countries are drawn in the neutral, visited ones
                  // in the panel's one mark colour at a strength set by count.
                  className={
                    "stroke-white dark:stroke-gray-800 " +
                    (n ? "" : "fill-gray-200 dark:fill-gray-700") +
                    (hover && hover.code === c.id ? " opacity-70" : "")
                  }
                  style={n ? { fill: MARK, fillOpacity: shade(n, max) } : undefined}
                  strokeWidth={0.5}
                />
              );
            })}
          </svg>
          {hover && (
            <Tooltip
              left={hover.left}
              top={hover.top}
              value={(byCode.get(hover.code) || 0).toLocaleString() + " visits"}
              label={countryName(hover.code)}
            />
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-gray-500 dark:text-gray-400">
            <span className="flex items-center gap-1.5">
              1
              <span
                aria-hidden="true"
                className="inline-block h-2 w-24 rounded"
                style={{
                  background: `linear-gradient(to right, color-mix(in srgb, ${MARK} ${MIN_OPACITY * 100}%, transparent), ${MARK})`,
                }}
              />
              {max.toLocaleString()} visits
            </span>
            <span>
              {placed.length} countr{placed.length === 1 ? "y" : "ies"}
              {unplaced
                ? " · " +
                  unplaced.toLocaleString() +
                  " visit" +
                  (unplaced === 1 ? "" : "s") +
                  " without a country (logged before countries were recorded, or from a private address)"
                : ""}
            </span>
          </div>
        </div>
      )}
      {/* Required by the country database's licence (CC BY 4.0) wherever its
          results are shown. */}
      <p className="text-[10px] text-gray-400 dark:text-gray-500">
        Countries from{" "}
        <a href="https://db-ip.com" target="_blank" rel="noreferrer" className="underline">
          IP Geolocation by DB-IP
        </a>
      </p>
    </ChartFrame>
  );
}
