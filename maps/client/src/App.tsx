// Maps (Charm App): fully self-contained at runtime.
//
// No live map, no runtime route lookups, no external requests, and
// no location feature of any kind. The map view is an in-app SVG
// schematic generated in-page from each trip's stored step and
// polyline data. Step-by-step navigation (transit and walking) is
// manual Next / Back only. Trip data freshness comes from Claude
// republishing stored data through the app's server actions; the
// client only ever re-reads its own stored trips.
//
// There is no on-device add form and no text input anywhere: the
// Charm is touch-only, so "Ask Muse to add a trip" records a
// durable handoff through createAgentRequest, which fires an
// agent task to open the trip-details conversation in the main
// chat; Muse then adds the trip through the addTrip action.
// Arrive-by is set with tap-only stepper chips, never a native
// time picker.

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";

type Trip = ApiResponse<typeof api, "listTrips">["trips"][number];
type Step = Trip["steps"][number];

const WALK_MPH = 3.0;

function fmtDuration(sec: number): string {
  const mins = Math.round(sec / 60);
  if (mins < 60) return `${mins} min`;
  return `${Math.floor(mins / 60)} hr ${mins % 60} min`;
}

function fmtMiles(m: number): string {
  return `${(m / 1609.34).toFixed(1)} mi`;
}

function fmtLegDistance(m: number): string {
  if (m < 160) return `${Math.max(10, Math.round((m * 3.28084) / 10) * 10)} ft`;
  return `${(m / 1609.34).toFixed(1)} mi`;
}

function walkSeconds(distanceM: number): number {
  return (distanceM / 1609.34 / WALK_MPH) * 3600;
}

function decodePolyline(encoded: string): { lat: number; lng: number }[] {
  const points: { lat: number; lng: number }[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let byte = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;
    result = 0;
    shift = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

function fmtClock(d: Date): string {
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function fmtMinutesOfDay(total: number): string {
  const m = ((total % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const min = m % 60;
  const ampm = h24 < 12 ? "AM" : "PM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(min).padStart(2, "0")} ${ampm}`;
}

function minutesToHHMM(total: number): string {
  const m = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

function parseHHMM(value: string): number | null {
  const parts = value.split(":").map(Number);
  const h = parts[0];
  const m = parts[1];
  if (h == null || m == null || Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function leaveBy(trip: Trip): Date | null {
  if (!trip.targetArrival || trip.durationSec == null) return null;
  const parts = trip.targetArrival.split(":").map(Number);
  const h = parts[0] ?? 0;
  const m = parts[1] ?? 0;
  const arrival = new Date();
  arrival.setHours(h, m, 0, 0);
  const leave = new Date(arrival.getTime() - trip.durationSec * 1000);
  if (leave.getTime() < Date.now() - 60000) {
    arrival.setDate(arrival.getDate() + 1);
    return new Date(arrival.getTime() - trip.durationSec * 1000);
  }
  return leave;
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

function NavArrow({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2 L19 21 L12 16.5 L5 21 Z" />
    </svg>
  );
}

function RefreshIcon({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <path d="M20 12a8 8 0 1 1-2.34-5.66" />
      <path d="M20 3v4h-4" />
    </svg>
  );
}

// In-app schematic for a transit trip: a vertical route line with a
// labelled node per stored step. Built entirely from the trip's own
// step data, dark-styled to match the app. Drawn entirely in-page.
function TransitSchematic({ trip }: { trip: Trip }) {
  const steps: Step[] = trip.steps.length > 0 ? trip.steps : [];
  const rowH = 54;
  const top = 28;
  const height = Math.max(120, top * 2 + Math.max(0, steps.length - 1) * rowH);
  const cx = 30;
  return (
    <div>
      <svg
        viewBox={`0 0 400 ${height}`}
        width="100%"
        height={height}
        role="img"
        aria-label={`Route schematic for ${trip.name}: ${trip.originLabel} to ${trip.destLabel}, ${steps.length} steps`}
        style={{ display: "block", background: "#111418", borderRadius: 16 }}
      >
        {steps.length > 1 ? (
          <line x1={cx} y1={top} x2={cx} y2={top + (steps.length - 1) * rowH} stroke="#2dd4bf" strokeWidth="4" strokeLinecap="round" />
        ) : null}
        {steps.map((s, i) => {
          const y = top + i * rowH;
          const isFirst = i === 0;
          const isLast = i === steps.length - 1;
          const fill = isLast ? "#007ffd" : s.kind === "transit" ? "#2dd4bf" : "#3d3d3d";
          const textFill = isLast ? "#ffffff" : s.kind === "transit" ? "#042f2e" : "#f5f5f5";
          return (
            <g key={i}>
              <circle cx={cx} cy={y} r="13" fill={fill} stroke="#000000" strokeWidth="2" />
              <text x={cx} y={y + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill={textFill}>
                {i + 1}
              </text>
              <text x={cx + 26} y={y - 2} fontSize="15" fontWeight="600" fill="#f2f2f2">
                {truncate(s.instruction, 30)}
              </text>
              <text x={cx + 26} y={y + 16} fontSize="12" fill="#b9bec6">
                {truncate(s.detail, 36)}
              </text>
              {s.kind === "transit" ? (
                <g>
                  <rect x={cx + 26} y={y + 22} width="52" height="16" rx="8" fill="#2c2c2c" />
                  <text x={cx + 52} y={y + 34} textAnchor="middle" fontSize="10" fontWeight="700" fill="#f5f5f5">
                    TRAIN
                  </text>
                </g>
              ) : null}
              {isFirst ? (
                <text x={400 - 12} y={y + 4} textAnchor="end" fontSize="12" fontWeight="700" fill="#2dd4bf">
                  START
                </text>
              ) : null}
              {isLast ? (
                <text x={400 - 12} y={y + 4} textAnchor="end" fontSize="12" fontWeight="700" fill="#f5f5f5">
                  ARRIVE
                </text>
              ) : null}
            </g>
          );
        })}
        {steps.length === 0 ? (
          <text x="200" y={height / 2 + 5} textAnchor="middle" fontSize="15" fill="#a3a3a3">
            No route steps stored yet
          </text>
        ) : null}
      </svg>
      <p className="mt-3 text-[22px] leading-[1.4] text-[var(--dim)]">
        {trip.originLabel} → {trip.destLabel}
        {trip.durationSec != null ? ` · ${fmtDuration(trip.durationSec)}` : ""}
        {trip.distanceM != null ? ` · ${fmtMiles(trip.distanceM)}` : ""}
      </p>
    </div>
  );
}

// In-app schematic for a walking route: the stored polyline is
// projected in-page to an SVG path, with start and end markers.
// Falls back to a step-node line when no polyline is stored.
function WalkSchematic({ trip }: { trip: Trip }) {
  const points = useMemo(
    () => (trip.walkPolyline ? decodePolyline(trip.walkPolyline) : []),
    [trip.walkPolyline],
  );
  const steps = trip.mode === "WALK" ? trip.steps : trip.walkSteps;

  if (points.length < 2) {
    return <TransitSchematic trip={{ ...trip, steps }} />;
  }

  const W = 400;
  const H = 240;
  const pad = 28;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of points) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }
  const spanLat = Math.max(0.0001, maxLat - minLat);
  const spanLng = Math.max(0.0001, maxLng - minLng);
  const project = (p: { lat: number; lng: number }) => ({
    x: pad + ((p.lng - minLng) / spanLng) * (W - pad * 2),
    y: pad + (1 - (p.lat - minLat) / spanLat) * (H - pad * 2),
  });
  // Downsample long polylines so the path stays light to render.
  const stepN = Math.max(1, Math.floor(points.length / 220));
  const sampled = points.filter((_, i) => i % stepN === 0 || i === points.length - 1);
  const d = sampled
    .map((p, i) => {
      const q = project(p);
      return `${i === 0 ? "M" : "L"}${q.x.toFixed(1)},${q.y.toFixed(1)}`;
    })
    .join(" ");
  const first = points[0];
  const last = points[points.length - 1];
  const startPt = first ? project(first) : { x: pad, y: H - pad };
  const endPt = last ? project(last) : { x: W - pad, y: pad };

  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height={H}
        role="img"
        aria-label={`Walking route schematic for ${trip.name}: ${trip.originLabel} to ${trip.destLabel}`}
        style={{ display: "block", background: "#111418", borderRadius: 16 }}
      >
        <path d={d} fill="none" stroke="#2dd4bf" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" opacity="0.95" />
        <circle cx={startPt.x} cy={startPt.y} r="10" fill="#3d3d3d" stroke="#f5f5f5" strokeWidth="2" />
        <circle cx={endPt.x} cy={endPt.y} r="10" fill="#007ffd" stroke="#000000" strokeWidth="2" />
        <text x={startPt.x} y={Math.max(14, startPt.y - 16)} textAnchor="middle" fontSize="12" fontWeight="700" fill="#f2f2f2">
          {truncate(trip.originLabel, 14)}
        </text>
        <text x={endPt.x} y={Math.min(H - 6, endPt.y + 24)} textAnchor="middle" fontSize="12" fontWeight="700" fill="#f2f2f2">
          {truncate(trip.destLabel, 14)}
        </text>
      </svg>
      <p className="mt-3 text-[22px] leading-[1.4] text-[var(--dim)]">
        Walking route drawn from the stored route line. Follow the steps below.
      </p>
    </div>
  );
}

export function App() {
  const queryClient = useQueryClient();

  useEffect(() => {
    const block = (e: Event) => e.preventDefault();
    document.addEventListener("contextmenu", block);
    return () => document.removeEventListener("contextmenu", block);
  }, []);

  const tripsQuery = useQuery({ queryKey: ["trips"], queryFn: () => api.listTrips({}) });
  const trips = useMemo(() => tripsQuery.data?.trips ?? [], [tripsQuery.data]);
  const sync = tripsQuery.data?.sync;

  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [walkingSlug, setWalkingSlug] = useState<string | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [askSent, setAskSent] = useState(false);
  const [askNotice, setAskNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const selected = trips.find((t) => t.slug === selectedSlug) ?? null;
  const walking = trips.find((t) => t.slug === walkingSlug) ?? null;
  const overviewTrip = trips.find((t) => t.slug === "to-work") ?? trips[0] ?? null;

  useEffect(() => {
    setStepIdx(0);
    setConfirmDelete(false);
  }, [selectedSlug]);

  const askMuse = useMutation({
    mutationFn: async () => api.createAgentRequest({}),
    onSuccess: () => {
      setAskSent(true);
      setAskNotice(null);
    },
    onError: (e) =>
      setAskNotice(e instanceof Error ? e.message : "That did not send to Muse."),
  });

  // Refresh only re-reads this app's own stored trips. It never
  // triggers a route fetch; new route data arrives when Muse
  // republishes it through the server actions.
  const refreshStored = () => {
    void queryClient.invalidateQueries({ queryKey: ["trips"] });
    void tripsQuery.refetch();
  };

  const mapBlock = overviewTrip ? (
    <section aria-label="Route map" className="rounded-[28px] bg-[var(--surface)] p-5">
      <h3 className="text-[27px] leading-[1.4] font-semibold">Route map</h3>
      <p className="mb-4 text-[22px] leading-[1.4] text-[var(--dim)]">
        Schematic drawn in the app from stored route steps. No live map is loaded.
      </p>
      <TransitSchematic trip={selected ?? overviewTrip} />
      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          aria-label="Refresh saved trips"
          onClick={refreshStored}
          disabled={tripsQuery.isFetching}
          className="grid h-24 w-24 shrink-0 place-items-center rounded-full bg-[var(--pill)] text-[var(--text)] disabled:opacity-50"
        >
          <RefreshIcon />
        </button>
        <p className="text-[22px] leading-[1.4] text-[var(--dim)]">
          {sync?.lastSyncAt
            ? `Saved routes updated ${new Date(sync.lastSyncAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
            : "Saved routes stored in this app"}
        </p>
      </div>
    </section>
  ) : null;

  return (
    <div
      className="charm-root min-h-screen bg-[var(--bg)] text-[var(--text)]"
      onContextMenu={(e) => e.preventDefault()}
    >
      <main className="charm-main mx-auto w-full max-w-[1100px] px-[22px] pt-[48px] pb-12">
        {tripsQuery.isPending ? (
          <p className="py-16 text-center text-[27px] text-[var(--dim)]">Loading your trips…</p>
        ) : tripsQuery.error ? (
          <div className="py-16 text-center">
            <p className="text-[27px]">Trips did not load.</p>
            <button
              type="button"
              aria-label="Retry loading trips"
              onClick={() => tripsQuery.refetch()}
              className="mt-6 h-24 rounded-full bg-[var(--primary)] px-10 text-[31px] font-semibold text-[var(--primary-text)]"
            >
              Retry
            </button>
          </div>
        ) : walking ? (
          <WalkView
            key={walking.slug}
            trip={walking}
            onBack={() => setWalkingSlug(null)}
            onTransit={() => {
              setWalkingSlug(null);
              setSelectedSlug(walking.slug);
            }}
          />
        ) : selected ? (
          <NavigateView
            trip={selected}
            stepIdx={stepIdx}
            setStepIdx={setStepIdx}
            onBack={() => setSelectedSlug(null)}
            onWalk={() => {
              setSelectedSlug(null);
              setWalkingSlug(selected.slug);
            }}
            confirmDelete={confirmDelete}
            setConfirmDelete={setConfirmDelete}
          />
        ) : (
          <div className="flex flex-col gap-4 min-[900px]:grid min-[900px]:grid-cols-2 min-[900px]:items-start">
            <div className="flex flex-col gap-4">
              <h2 className="text-[30px] leading-[1.4] font-semibold">Your trips</h2>
              {trips.map((trip) => {
                const leave = leaveBy(trip);
                const walkDist = trip.walkDistanceM ?? (trip.mode === "WALK" ? trip.distanceM : null);
                return (
                  <div
                    key={trip.slug}
                    className="flex min-h-[112px] w-full items-stretch gap-3 rounded-[28px] bg-[var(--row)] p-5 text-[var(--row-text)]"
                  >
                    <button
                      type="button"
                      aria-label={`Navigate: ${trip.name}, ${trip.originLabel} to ${trip.destLabel}`}
                      onClick={() => setSelectedSlug(trip.slug)}
                      className="flex min-w-0 flex-1 items-center gap-4 text-left"
                    >
                      <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-[var(--row-chip)] text-[var(--row-icon)]">
                        <NavArrow size={30} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[27px] leading-[1.4] font-semibold">{trip.name}</span>
                        <span className="block break-words text-[22px] leading-[1.4] text-[var(--row-dim)]">
                          {trip.originLabel} → {trip.destLabel}
                          {trip.durationSec != null ? ` · ${fmtDuration(trip.durationSec)}` : " · time not saved yet"}
                          {trip.distanceM != null ? ` · ${fmtMiles(trip.distanceM)}` : ""}
                        </span>
                        <span className="block text-[22px] leading-[1.4] text-[var(--row-dim)]">
                          {trip.status === "verified"
                            ? leave
                              ? `Leave by ${fmtClock(leave)}`
                              : "Route saved"
                            : trip.status === "stale"
                              ? "Last saved time shown"
                              : trip.status === "unavailable"
                                ? "Route not saved yet"
                                : "Route stored in this app"}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Walk: ${trip.name}, ${trip.originLabel} to ${trip.destLabel}${walkDist != null ? `, ${fmtMiles(walkDist)}, about ${fmtDuration(walkSeconds(walkDist))} at your pace` : ""}`}
                      onClick={() => setWalkingSlug(trip.slug)}
                      className="grid w-[136px] shrink-0 place-items-center rounded-[20px] bg-[var(--row-alt)] px-2 py-3 text-center text-[var(--row-text)]"
                    >
                      <span>
                        <span className="block text-[27px] leading-[1.3] font-semibold">Walk</span>
                        <span className="block text-[22px] leading-[1.3] text-[var(--row-dim)]">
                          {walkDist != null ? fmtMiles(walkDist) : "No route yet"}
                        </span>
                      </span>
                    </button>
                  </div>
                );
              })}
              {askNotice ? (
                <p role="alert" className="text-[22px] leading-[1.4] text-[var(--dim)]">
                  {askNotice}
                </p>
              ) : null}
              <button
                type="button"
                aria-label={askSent ? "Muse is on it, check chat" : "Ask Muse to add a trip"}
                onClick={() => askMuse.mutate()}
                disabled={askSent || askMuse.isPending}
                className="h-24 w-full rounded-full bg-[var(--primary)] text-[31px] font-semibold text-[var(--primary-text)] disabled:opacity-60"
              >
                {askSent ? "Muse's on it, check chat" : askMuse.isPending ? "Sending…" : "Ask Muse to add a trip"}
              </button>
            </div>
            <div className="flex flex-col gap-4">{mapBlock}</div>
          </div>
        )}
      </main>
    </div>
  );
}

function NavigateView(props: {
  trip: Trip;
  stepIdx: number;
  setStepIdx: (n: number) => void;
  onBack: () => void;
  onWalk: () => void;
  confirmDelete: boolean;
  setConfirmDelete: (b: boolean) => void;
}) {
  const { trip, stepIdx, setStepIdx } = props;
  const queryClient = useQueryClient();
  const steps = trip.steps;
  const step = steps[Math.min(stepIdx, Math.max(0, steps.length - 1))];
  const leave = leaveBy(trip);
  const eta =
    trip.durationSec != null ? new Date(Date.now() + trip.durationSec * 1000) : null;

  const targetMutation = useMutation({
    mutationFn: async (v: string | null) => api.setTargetArrival({ slug: trip.slug, targetArrival: v }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["trips"] }),
    onError: () => setTargetError("That time did not save. Try again."),
  });
  const deleteMutation = useMutation({
    mutationFn: async () => api.deleteTrip({ slug: trip.slug }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trips"] });
      props.onBack();
    },
  });
  const [targetError, setTargetError] = useState<string | null>(null);
  const savedMinutes = trip.targetArrival ? parseHHMM(trip.targetArrival) : null;
  const [draftMinutes, setDraftMinutes] = useState<number>(savedMinutes ?? 540);
  useEffect(() => {
    setDraftMinutes(savedMinutes ?? 540);
    setTargetError(null);
  }, [trip.slug, savedMinutes]);

  const stepArriveBy = (delta: number) => {
    const next = (((draftMinutes + delta) % 1440) + 1440) % 1440;
    setDraftMinutes(next);
    setTargetError(null);
    targetMutation.mutate(minutesToHHMM(next));
  };

  const stepperChip = (delta: number, label: string) => (
    <button
      key={label}
      type="button"
      aria-label={`Move arrive by time ${label}`}
      disabled={targetMutation.isPending}
      onClick={() => stepArriveBy(delta)}
      className="h-[72px] flex-1 rounded-full bg-[var(--pill)] px-2 text-[24px] font-semibold text-[var(--text)] disabled:opacity-50"
    >
      {label}
    </button>
  );

  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        aria-label="Back to all trips"
        onClick={props.onBack}
        className="h-24 w-full rounded-full bg-[var(--pill)] text-[31px] font-semibold text-[var(--text)]"
      >
        ← All trips
      </button>

      <section aria-label="Trip summary" className="rounded-[28px] bg-[var(--surface)] p-5">
        <h2 className="text-[30px] leading-[1.4] font-semibold">{trip.name}</h2>
        <p className="text-[22px] leading-[1.4] text-[var(--dim)]">
          {trip.originAddress} → {trip.destAddress}
        </p>
        <p className="mt-2 text-[27px] leading-[1.4]">
          {trip.durationSec != null ? fmtDuration(trip.durationSec) : "Time not saved yet"}
          {trip.distanceM != null ? ` · ${fmtMiles(trip.distanceM)}` : ""}
          {eta ? ` · Arrive about ${fmtClock(eta)} if you leave now` : ""}
        </p>
        <p className="text-[22px] leading-[1.4] text-[var(--dim)]">
          {trip.status === "verified"
            ? `Saved route${trip.syncedAt ? ` · updated ${new Date(trip.syncedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : ""}`
            : trip.status === "stale"
              ? "Showing the last saved time."
              : "Route stored in this app."}
        </p>
        <div className="mt-4">
          <p className="text-[22px] font-semibold">Arrive by</p>
          <p aria-live="polite" className="mt-1 text-[40px] leading-[1.25] font-bold">
            {fmtMinutesOfDay(draftMinutes)}
          </p>
          <p className="text-[22px] leading-[1.4] text-[var(--dim)]">
            {trip.targetArrival
              ? `Saved arrive by: ${fmtMinutesOfDay(savedMinutes ?? draftMinutes)}. Tap a step to change it.`
              : "Not set yet. Tap a step to set it."}
          </p>
          <div className="mt-3 flex flex-wrap gap-3" role="group" aria-label="Adjust arrive by time">
            {stepperChip(-60, "-1 hr")}
            {stepperChip(-15, "-15 min")}
            {stepperChip(15, "+15 min")}
            {stepperChip(60, "+1 hr")}
          </div>
          {trip.targetArrival ? (
            <button
              type="button"
              aria-label="Clear arrive by time"
              disabled={targetMutation.isPending}
              onClick={() => {
                setTargetError(null);
                targetMutation.mutate(null);
              }}
              className="mt-3 h-[72px] w-full rounded-full px-6 text-[24px] font-semibold disabled:opacity-50"
              style={{ background: "var(--dismiss)", color: "var(--dismiss-text)", border: "1px solid var(--border)" }}
            >
              Clear arrive by
            </button>
          ) : null}
        </div>
        {targetError ? (
          <p className="mt-2 text-[22px] text-[var(--dim)]">{targetError}</p>
        ) : null}
        {leave ? (
          <p className="mt-3 text-[27px] leading-[1.4] font-semibold">Leave by {fmtClock(leave)}</p>
        ) : null}
      </section>

      <section aria-label="Route map" className="rounded-[28px] bg-[var(--surface)] p-5">
        <h3 className="text-[27px] leading-[1.4] font-semibold">Route map</h3>
        <p className="mb-4 text-[22px] leading-[1.4] text-[var(--dim)]">
          Schematic drawn in the app from stored route steps.
        </p>
        <TransitSchematic trip={trip} />
      </section>

      <button
        type="button"
        aria-label={`Walk this trip: ${trip.name}`}
        onClick={props.onWalk}
        className="h-24 w-full rounded-full bg-[var(--pill)] text-[31px] font-semibold text-[var(--text)]"
      >
        Walk this trip
        {trip.walkDistanceM != null
          ? ` · ${fmtMiles(trip.walkDistanceM)} · ${fmtDuration(walkSeconds(trip.walkDistanceM))}`
          : ""}
      </button>

      {steps.length > 0 && step ? (
        <section aria-label="Step by step" className="rounded-[28px] bg-[var(--surface)] p-5">
          <p className="text-[22px] font-semibold text-[var(--dim)]">
            Step {Math.min(stepIdx + 1, steps.length)} of {steps.length}
          </p>
          <p className="mt-2 text-[30px] leading-[1.4] font-semibold">{step.instruction}</p>
          <p className="text-[27px] leading-[1.4] text-[var(--dim)]">{step.detail}</p>
          <ol className="mt-4 flex flex-col gap-2">
            {steps.map((s, i) => (
              <li key={i}>
                <button
                  type="button"
                  aria-label={`Go to step ${i + 1}: ${s.instruction}`}
                  aria-current={i === stepIdx ? "step" : undefined}
                  onClick={() => setStepIdx(i)}
                  className="flex min-h-[72px] w-full items-center gap-3 rounded-full px-5 text-left text-[24px]"
                  style={{
                    background: i === stepIdx ? "var(--primary)" : "var(--row)",
                    color: i === stepIdx ? "var(--primary-text)" : "var(--row-text)",
                    fontWeight: i === stepIdx ? 700 : 500,
                  }}
                >
                  <span aria-hidden="true">{i + 1}.</span>
                  <span className="truncate">{s.instruction}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              aria-label="Previous step"
              disabled={stepIdx <= 0}
              onClick={() => setStepIdx(stepIdx - 1)}
              className="h-24 flex-1 rounded-full bg-[var(--pill)] text-[31px] font-semibold disabled:opacity-40"
            >
              Back
            </button>
            <button
              type="button"
              aria-label="Next step"
              disabled={stepIdx >= steps.length - 1}
              onClick={() => setStepIdx(stepIdx + 1)}
              className="h-24 flex-1 rounded-full text-[31px] font-semibold disabled:opacity-40"
              style={{ background: "var(--primary)", color: "var(--primary-text)" }}
            >
              Next step
            </button>
          </div>
        </section>
      ) : (
        <section className="rounded-[28px] bg-[var(--surface)] p-5">
          <p className="text-[27px] leading-[1.4]">No steps saved for this trip yet. Ask Muse in chat to add them.</p>
        </section>
      )}

      {props.confirmDelete ? (
        <button
          type="button"
          aria-label="Confirm removing this trip"
          disabled={deleteMutation.isPending}
          onClick={() => deleteMutation.mutate()}
          className="h-24 w-full rounded-full bg-[#7a2020] text-[31px] font-semibold text-white disabled:opacity-50"
        >
          Tap again to remove {trip.name}
        </button>
      ) : (
        <button
          type="button"
          aria-label="Remove this trip"
          onClick={() => props.setConfirmDelete(true)}
          className="h-24 w-full rounded-full bg-[var(--pill)] text-[31px] font-semibold text-[var(--text)]"
        >
          Remove trip
        </button>
      )}
      {deleteMutation.error ? (
        <p className="text-[22px] text-[var(--dim)]">The trip was not removed. Try again.</p>
      ) : null}
    </div>
  );
}

function WalkView(props: {
  trip: Trip;
  onBack: () => void;
  onTransit: () => void;
}) {
  const { trip } = props;
  const [stepIdx, setStepIdx] = useState(0);

  const steps = trip.mode === "WALK" ? trip.steps : trip.walkSteps;
  const totalDistanceM =
    trip.walkDistanceM ?? (trip.mode === "WALK" ? trip.distanceM : null);
  const arrived = steps.length > 0 && stepIdx >= steps.length;
  const step = !arrived && steps.length > 0 ? steps[stepIdx] : undefined;
  const nextStep = step && stepIdx + 1 < steps.length ? steps[stepIdx + 1] : undefined;

  const remainingM = useMemo(() => {
    let sum = 0;
    for (let i = stepIdx; i < steps.length; i++) sum += steps[i]?.distanceM ?? 0;
    return sum;
  }, [steps, stepIdx]);

  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        aria-label="Back to all trips"
        onClick={props.onBack}
        className="h-24 w-full rounded-full bg-[var(--pill)] text-[31px] font-semibold text-[var(--text)]"
      >
        ← All trips
      </button>

      <section aria-label="Walking summary" className="rounded-[28px] bg-[var(--surface)] p-5">
        <h2 className="text-[30px] leading-[1.4] font-semibold">
          Walking to {trip.destLabel}
        </h2>
        <p className="text-[22px] leading-[1.4] text-[var(--dim)]">
          {trip.originAddress} → {trip.destAddress}
        </p>
        <p className="mt-2 text-[27px] leading-[1.4]">
          {totalDistanceM != null
            ? `${fmtMiles(totalDistanceM)} · about ${fmtDuration(walkSeconds(totalDistanceM))} at your pace`
            : "Distance not saved yet"}
        </p>
        <p className="text-[22px] leading-[1.4] text-[var(--dim)]">
          {trip.walkStatus === "verified"
            ? `Walking route saved${trip.walkSyncedAt ? ` · updated ${new Date(trip.walkSyncedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : ""}`
            : trip.walkStatus === "stale"
              ? "Showing the last saved walking route."
              : "Walking route stored in this app."}
        </p>
        <p className="mt-2 text-[22px] leading-[1.4] text-[var(--dim)]">
          Steps advance by hand with Next step. Tap any step to jump to it.
        </p>
        {trip.mode !== "WALK" ? (
          <button
            type="button"
            aria-label={`Take transit instead: ${trip.name}`}
            onClick={props.onTransit}
            className="mt-4 h-[72px] w-full rounded-full bg-[var(--pill)] px-6 text-[24px] font-semibold"
          >
            Take transit instead
          </button>
        ) : null}
      </section>

      <section aria-label="Walking route map" className="rounded-[28px] bg-[var(--surface)] p-5">
        <h3 className="text-[27px] leading-[1.4] font-semibold">Route map</h3>
        <p className="mb-4 text-[22px] leading-[1.4] text-[var(--dim)]">
          Schematic drawn in the app from the stored route line.
        </p>
        <WalkSchematic trip={trip} />
      </section>

      {steps.length === 0 ? (
        <section aria-label="Walking directions" className="rounded-[28px] bg-[var(--surface)] p-5">
          <p className="text-[27px] leading-[1.4]">
            Turn-by-turn walking directions for this trip have not been saved yet. Ask Muse in chat to add them and they will appear here.
          </p>
        </section>
      ) : arrived ? (
        <section aria-label="Arrival" className="rounded-[28px] bg-[var(--surface)] p-5">
          <p className="text-[40px] leading-[1.25] font-bold">You have arrived</p>
          <p className="mt-2 text-[30px] leading-[1.4] font-semibold">{trip.destLabel}</p>
          <p className="text-[27px] leading-[1.4] text-[var(--dim)]">{trip.destAddress}</p>
          <p className="mt-3 text-[27px] leading-[1.4]">
            {totalDistanceM != null
              ? `${fmtMiles(totalDistanceM)} walked · about ${fmtDuration(walkSeconds(totalDistanceM))} at your pace`
              : "Walk complete"}
          </p>
          <button
            type="button"
            aria-label="Done walking, back to all trips"
            onClick={props.onBack}
            className="mt-5 h-24 w-full rounded-full text-[31px] font-semibold"
            style={{ background: "var(--primary)", color: "var(--primary-text)" }}
          >
            Done
          </button>
          <button
            type="button"
            aria-label="Review the walking steps again"
            onClick={() => setStepIdx(0)}
            className="mt-3 h-24 w-full rounded-full bg-[var(--pill)] text-[31px] font-semibold"
          >
            Review steps
          </button>
        </section>
      ) : step ? (
        <section aria-label="Turn by turn walking directions" className="rounded-[28px] bg-[var(--surface)] p-5">
          <p className="text-[22px] font-semibold text-[var(--dim)]">
            Step {stepIdx + 1} of {steps.length}
          </p>
          <div
            aria-hidden="true"
            className="mt-3 h-3 w-full overflow-hidden rounded-full bg-[var(--pill)]"
          >
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.round(((stepIdx + 1) / steps.length) * 100)}%`,
                background: "var(--accent)",
              }}
            />
          </div>
          <p className="mt-4 text-[40px] leading-[1.25] font-bold">{step.instruction}</p>
          {step.detail ? (
            <p className="mt-2 text-[27px] leading-[1.4] text-[var(--dim)]">{step.detail}</p>
          ) : null}
          <p className="mt-3 text-[30px] leading-[1.4] font-semibold">
            {step.distanceM != null ? `For ${fmtLegDistance(step.distanceM)}` : ""}
          </p>
          <p className="text-[22px] leading-[1.4] text-[var(--dim)]">
            {remainingM > 0
              ? `About ${fmtLegDistance(remainingM)} to go · ${fmtDuration(walkSeconds(remainingM))} at your pace`
              : ""}
            {nextStep ? ` · Next: ${nextStep.instruction}` : " · Last step"}
          </p>
          <ol className="mt-4 flex flex-col gap-2">
            {steps.map((s, i) => (
              <li key={i}>
                <button
                  type="button"
                  aria-label={`Go to walking step ${i + 1}: ${s.instruction}`}
                  aria-current={i === stepIdx ? "step" : undefined}
                  onClick={() => setStepIdx(i)}
                  className="flex min-h-[72px] w-full items-center gap-3 rounded-full px-5 text-left text-[24px]"
                  style={{
                    background: i === stepIdx ? "var(--primary)" : "var(--row)",
                    color: i === stepIdx ? "var(--primary-text)" : "var(--row-text)",
                    fontWeight: i === stepIdx ? 700 : 500,
                  }}
                >
                  <span aria-hidden="true">{i + 1}.</span>
                  <span className="min-w-0 flex-1 truncate">{s.instruction}</span>
                  {s.distanceM != null ? (
                    <span aria-hidden="true" className="shrink-0">
                      {fmtLegDistance(s.distanceM)}
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
          </ol>
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              aria-label="Previous walking step"
              disabled={stepIdx <= 0}
              onClick={() => setStepIdx(stepIdx - 1)}
              className="h-24 flex-1 rounded-full bg-[var(--pill)] text-[31px] font-semibold disabled:opacity-40"
            >
              Back
            </button>
            <button
              type="button"
              aria-label={stepIdx >= steps.length - 1 ? "Finish walk and show arrival" : "Next walking step"}
              onClick={() => setStepIdx(stepIdx + 1)}
              className="h-24 flex-1 rounded-full text-[31px] font-semibold"
              style={{ background: "var(--primary)", color: "var(--primary-text)" }}
            >
              {stepIdx >= steps.length - 1 ? "Arrive" : "Next step"}
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
