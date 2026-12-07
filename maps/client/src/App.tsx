import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MapViewer, type MapViewerPlace } from "@hatch/space-sdk/map";
import { api, type ApiResponse } from "./api";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import mapFallback from "./assets/map-fallback.png";

const FIELDS = actionFields<typeof Actions>();

type Trip = ApiResponse<typeof api, "listTrips">["trips"][number];

type GpsPos = { lat: number; lng: number; accuracy: number; ts: number };
type GeoState = "starting" | "watching" | "denied" | "unavailable";

const WALK_MPH = 3.0;

function useGeolocation() {
  const [pos, setPos] = useState<GpsPos | null>(null);
  const [state, setState] = useState<GeoState>("starting");
  const watchRef = useRef<number | null>(null);

  useEffect(() => {
    if (!("geolocation" in navigator)) {
      setState("unavailable");
      return;
    }
    watchRef.current = navigator.geolocation.watchPosition(
      (p) => {
        setPos({
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: p.coords.accuracy,
          ts: p.timestamp,
        });
        setState("watching");
      },
      (err) => {
        setState(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable");
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    return () => {
      if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current);
    };
  }, []);

  return { pos, state };
}

function haversineMiles(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 3958.8;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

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

export function App() {
  const queryClient = useQueryClient();
  const { pos, state: geoState } = useGeolocation();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  const tripsQuery = useQuery({ queryKey: ["trips"], queryFn: () => api.listTrips({}) });
  const trips = useMemo(() => tripsQuery.data?.trips ?? [], [tripsQuery.data]);
  const sync = tripsQuery.data?.sync;

  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [walkingSlug, setWalkingSlug] = useState<string | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [follow, setFollow] = useState(true);
  const [mapFailed, setMapFailed] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const selected = trips.find((t) => t.slug === selectedSlug) ?? null;
  const walking = trips.find((t) => t.slug === walkingSlug) ?? null;

  useEffect(() => {
    setStepIdx(0);
    setConfirmDelete(false);
  }, [selectedSlug]);

  const syncMutation = useMutation({
    mutationFn: async () => api.syncTrips({}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["trips"] }),
  });

  const gpsStale = pos != null && now - pos.ts > 30000;

  const places: MapViewerPlace[] = useMemo(() => {
    const out: MapViewerPlace[] = [];
    const seen = new Set<string>();
    const focus = selected ? [selected] : trips;
    for (const t of focus) {
      if (t.originLat != null && t.originLng != null) {
        const key = `o${t.originLat},${t.originLng}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ label: t.originLabel, lat: t.originLat, lng: t.originLng });
        }
      }
      if (t.destLat != null && t.destLng != null) {
        const key = `d${t.destLat},${t.destLng}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push({ label: t.destLabel, lat: t.destLat, lng: t.destLng });
        }
      }
    }
    if (pos) out.push({ label: "You", lat: pos.lat, lng: pos.lng });
    return out;
  }, [trips, selected, pos]);

  const mapCenter = follow && pos ? { lat: pos.lat, lng: pos.lng } : undefined;

  const gpsCard = (
    <section aria-label="Your live location" className="rounded-[28px] bg-[var(--surface)] p-5">
      <div className="flex items-center gap-4">
        <span
          aria-hidden="true"
          className="gps-dot inline-block h-6 w-6 shrink-0 rounded-full"
          style={{
            background: geoState === "watching" ? "var(--accent)" : "var(--dim)",
            opacity: gpsStale ? 0.45 : 1,
          }}
        />
        <div className="min-w-0">
          <p className="text-[27px] leading-[1.4] font-semibold text-[var(--text)]">
            {geoState === "watching" && pos
              ? gpsStale
                ? "Last known position"
                : "You are here"
              : geoState === "denied"
                ? "Location off"
                : geoState === "unavailable"
                  ? "GPS unavailable"
                  : "Finding you…"}
          </p>
          <p className="text-[22px] leading-[1.4] text-[var(--dim)]">
            {pos
              ? `Within ${Math.max(10, Math.round(pos.accuracy))} m · updated ${fmtClock(new Date(pos.ts))}`
              : geoState === "denied"
                ? "Turn on location for this app to navigate live."
                : "Your position appears on the map when GPS locks on."}
          </p>
        </div>
      </div>
      {pos && selected && selected.destLat != null && selected.destLng != null ? (
        <p className="mt-3 text-[22px] leading-[1.4] text-[var(--dim)]">
          {haversineMiles(pos, { lat: selected.destLat, lng: selected.destLng }).toFixed(1)} mi straight-line to{" "}
          {selected.destLabel}
          {selected.durationSec != null
            ? ` · about ${fmtDuration((haversineMiles(pos, { lat: selected.destLat, lng: selected.destLng }) / WALK_MPH) * 3600)} at your walk pace if you walked it`
            : ""}
        </p>
      ) : null}
    </section>
  );

  const mapBlock = (
    <section aria-label="Live map" className="overflow-hidden rounded-[28px] bg-[var(--surface)]">
      {mapFailed ? (
        <div style={{ background: "#000000" }}>
          <img
            src={mapFallback}
            alt="Sample map with pins for Maple Street Home and Downtown Office"
            className="block h-auto w-full"
            width={800}
            height={600}
          />
          <p className="p-5 text-[22px] leading-[1.4] text-[var(--dim)]">
            Live map unavailable here. Your saved places: Maple Street Home, 100 Maple St. Downtown Office,
            500 Main St.
          </p>
          <p className="px-5 pb-5">
            <a
              href="https://www.facebook.com/maps/attribution_terms"
              target="_blank"
              rel="noopener"
              className="text-[22px] text-[var(--dim)] underline"
            >
              © OpenStreetMap contributors, Map Data Legal Notices
            </a>
          </p>
        </div>
      ) : (
        <div
          className="relative"
          style={{ background: "#000000", height: selected ? "38vh" : "44vh", minHeight: 300 }}
        >
          <p
            aria-hidden="true"
            className="absolute inset-0 grid place-items-center"
            style={{ color: "#a3a3a3", fontSize: 22 }}
          >
            Loading map…
          </p>
          <MapViewer
            places={places}
            baseStyle="dark"
            center={mapCenter}
            zoom={follow && pos ? 15 : undefined}
            onUnavailable={() => setMapFailed(true)}
            style={{ height: "100%", width: "100%" }}
          />
        </div>
      )}
      <div className="flex flex-wrap gap-3 p-4">
        <button
          type="button"
          aria-label="Follow my location on the map"
          aria-pressed={follow}
          onClick={() => setFollow((f) => !f)}
          className="h-24 flex-1 rounded-full text-[31px] font-semibold"
          style={{
            background: follow ? "var(--primary)" : "var(--pill)",
            color: follow ? "var(--primary-text)" : "var(--text)",
            minWidth: 200,
          }}
        >
          {follow && pos ? "Following you" : "Follow me"}
        </button>
        <button
          type="button"
          aria-label="Refresh routes"
          onClick={() => syncMutation.mutate()}
          disabled={syncMutation.isPending}
          className="grid h-24 w-24 shrink-0 place-items-center rounded-full bg-[var(--pill)] text-[var(--text)] disabled:opacity-50"
        >
          <RefreshIcon />
        </button>
      </div>
      {sync ? (
        <p className="px-5 pb-5 text-[22px] leading-[1.4] text-[var(--dim)]">
          {sync.lastStatus === "running"
            ? "Refreshing routes from Google Maps…"
            : sync.lastSyncAt
              ? `Routes checked ${new Date(sync.lastSyncAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
              : "Route times from Google Maps"}
          {syncMutation.data?.message ? ` · ${syncMutation.data.message}` : ""}
        </p>
      ) : null}
    </section>
  );

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <main className="mx-auto w-full max-w-[1100px] px-[22px] pt-[48px] pb-10">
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
            pos={pos}
            gpsCard={gpsCard}
            onBack={() => setWalkingSlug(null)}
            onTransit={() => {
              setWalkingSlug(null);
              setSelectedSlug(walking.slug);
            }}
          />
        ) : selected ? (
          <NavigateView
            trip={selected}
            pos={pos}
            mapBlock={mapBlock}
            gpsCard={gpsCard}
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
              {mapBlock}
              {gpsCard}
            </div>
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
                      <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-[var(--row-alt)] text-[var(--row-text)]">
                        <NavArrow size={30} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[27px] leading-[1.4] font-semibold">{trip.name}</span>
                        <span className="block break-words text-[22px] leading-[1.4] text-[var(--row-dim)]">
                          {trip.originLabel} → {trip.destLabel}
                          {trip.durationSec != null ? ` · ${fmtDuration(trip.durationSec)}` : " · time not checked yet"}
                          {trip.distanceM != null ? ` · ${fmtMiles(trip.distanceM)}` : ""}
                        </span>
                        <span className="block text-[22px] leading-[1.4] text-[var(--row-dim)]">
                          {trip.status === "verified"
                            ? leave
                              ? `Leave by ${fmtClock(leave)}`
                              : "Route checked"
                            : trip.status === "stale"
                              ? "Last checked time, refresh pending"
                              : trip.status === "unavailable"
                                ? "Route check failed, try refresh"
                                : "Tap Refresh to check the route"}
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
              {showAdd ? (
                <AddTripForm
                  onDone={() => {
                    setShowAdd(false);
                    syncMutation.mutate();
                  }}
                  onCancel={() => setShowAdd(false)}
                />
              ) : (
                <button
                  type="button"
                  aria-label="Add a trip"
                  onClick={() => setShowAdd(true)}
                  className="h-24 w-full rounded-full bg-[var(--primary)] text-[31px] font-semibold text-[var(--primary-text)]"
                >
                  Add a trip
                </button>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function NavigateView(props: {
  trip: Trip;
  pos: GpsPos | null;
  mapBlock: React.ReactNode;
  gpsCard: React.ReactNode;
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
  });
  const deleteMutation = useMutation({
    mutationFn: async () => api.deleteTrip({ slug: trip.slug }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trips"] });
      props.onBack();
    },
  });
  const [timeVal, setTimeVal] = useState(trip.targetArrival ?? "");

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
      {props.mapBlock}
      {props.gpsCard}

      <section aria-label="Trip summary" className="rounded-[28px] bg-[var(--surface)] p-5">
        <h2 className="text-[30px] leading-[1.4] font-semibold">{trip.name}</h2>
        <p className="text-[22px] leading-[1.4] text-[var(--dim)]">
          {trip.originAddress} → {trip.destAddress}
        </p>
        <p className="mt-2 text-[27px] leading-[1.4]">
          {trip.durationSec != null ? fmtDuration(trip.durationSec) : "Time not checked yet"}
          {trip.distanceM != null ? ` · ${fmtMiles(trip.distanceM)}` : ""}
          {eta ? ` · Arrive about ${fmtClock(eta)} if you leave now` : ""}
        </p>
        <p className="text-[22px] leading-[1.4] text-[var(--dim)]">
          {trip.status === "verified"
            ? `Checked ${trip.syncedAt ? new Date(trip.syncedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""} with live traffic`
            : trip.status === "stale"
              ? "Showing the last checked time. Refresh for live traffic."
              : "Use Refresh on the trips screen to check this route."}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label htmlFor="arrive-by" className="text-[22px] font-semibold">
            Arrive by
          </label>
          <input
            id="arrive-by"
            aria-label="Arrive by time"
            type="time"
            value={timeVal}
            onChange={(e) => setTimeVal(e.target.value)}
            className="h-[72px] rounded-full bg-[var(--pill)] px-5 text-[27px] text-[var(--text)]"
          />
          <button
            type="button"
            aria-label="Save arrive by time"
            disabled={!timeVal || targetMutation.isPending}
            onClick={() => targetMutation.mutate(timeVal)}
            className="h-[72px] rounded-full bg-[var(--pill)] px-6 text-[24px] font-semibold disabled:opacity-50"
          >
            Save
          </button>
          {trip.targetArrival ? (
            <button
              type="button"
              aria-label="Clear arrive by time"
              onClick={() => {
                setTimeVal("");
                targetMutation.mutate(null);
              }}
              className="h-[72px] rounded-full px-6 text-[24px] font-semibold"
              style={{ background: "var(--dismiss)", color: "var(--dismiss-text)", border: "1px solid var(--border)" }}
            >
              Clear
            </button>
          ) : null}
        </div>
        {targetMutation.error ? (
          <p className="mt-2 text-[22px] text-[var(--dim)]">That time did not save. Try again.</p>
        ) : null}
        {leave ? (
          <p className="mt-3 text-[27px] leading-[1.4] font-semibold">Leave by {fmtClock(leave)}</p>
        ) : null}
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
          <p className="text-[27px] leading-[1.4]">No steps saved for this trip yet. They arrive with the next route check.</p>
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
  pos: GpsPos | null;
  gpsCard: React.ReactNode;
  onBack: () => void;
  onTransit: () => void;
}) {
  const { trip, pos } = props;
  const queryClient = useQueryClient();
  const [stepIdx, setStepIdx] = useState(0);
  const [mapFailed, setMapFailed] = useState(false);

  const syncMutation = useMutation({
    mutationFn: async () => api.syncTrips({}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["trips"] }),
  });

  const steps = trip.mode === "WALK" ? trip.steps : trip.walkSteps;
  const totalDistanceM =
    trip.walkDistanceM ?? (trip.mode === "WALK" ? trip.distanceM : null);
  const arrived = steps.length > 0 && stepIdx >= steps.length;
  const step = !arrived && steps.length > 0 ? steps[stepIdx] : undefined;
  const nextStep = step && stepIdx + 1 < steps.length ? steps[stepIdx + 1] : undefined;

  // Live GPS auto-advance: when the walker gets within 30 m of the current
  // leg's maneuver point, move to the next step. Manual Next/Back always
  // works, with or without a GPS fix.
  useEffect(() => {
    if (!pos || arrived || !step || step.lat == null || step.lng == null) return;
    const dM = haversineMiles(pos, { lat: step.lat, lng: step.lng }) * 1609.34;
    if (dM < 30) setStepIdx(stepIdx + 1);
  }, [pos, step, stepIdx, arrived]);

  const remainingM = useMemo(() => {
    let sum = 0;
    for (let i = stepIdx; i < steps.length; i++) sum += steps[i]?.distanceM ?? 0;
    return sum;
  }, [steps, stepIdx]);

  const toTurnM =
    pos && step && step.lat != null && step.lng != null
      ? haversineMiles(pos, { lat: step.lat, lng: step.lng }) * 1609.34
      : null;

  const routePoints = useMemo(
    () => (trip.walkPolyline ? decodePolyline(trip.walkPolyline) : []),
    [trip.walkPolyline],
  );

  const walkPlaces: MapViewerPlace[] = useMemo(() => {
    const out: MapViewerPlace[] = [];
    if (trip.originLat != null && trip.originLng != null)
      out.push({ label: trip.originLabel, lat: trip.originLat, lng: trip.originLng });
    if (trip.destLat != null && trip.destLng != null)
      out.push({ label: trip.destLabel, lat: trip.destLat, lng: trip.destLng });
    if (step && step.lat != null && step.lng != null)
      out.push({ label: "Next turn", lat: step.lat, lng: step.lng });
    if (pos) out.push({ label: "You", lat: pos.lat, lng: pos.lng });
    return out;
  }, [trip, step, pos]);

  const walkOverlays = useMemo(() => {
    if (routePoints.length < 2) return undefined;
    return [
      {
        id: "walk-route",
        data: {
          type: "Feature",
          properties: {},
          geometry: {
            type: "LineString",
            coordinates: routePoints.map((p) => [p.lng, p.lat]),
          },
        },
        layers: [
          {
            id: "walk-route-line",
            type: "line",
            source: "walk-route",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#2dd4bf", "line-width": 6, "line-opacity": 0.9 },
          },
        ],
      },
    ];
  }, [routePoints]);

  const walkMapBlock = (
    <section aria-label="Walking route map" className="overflow-hidden rounded-[28px] bg-[var(--surface)]">
      {mapFailed ? (
        <div style={{ background: "#000000" }}>
          <img
            src={mapFallback}
            alt="Sample map with pins for Maple Street Home and Downtown Office"
            className="block h-auto w-full"
            width={800}
            height={600}
          />
          <p className="p-5 text-[22px] leading-[1.4] text-[var(--dim)]">
            Live map unavailable here. Follow the steps below; they work without the map.
          </p>
          <p className="px-5 pb-5">
            <a
              href="https://www.facebook.com/maps/attribution_terms"
              target="_blank"
              rel="noopener"
              className="text-[22px] text-[var(--dim)] underline"
            >
              © OpenStreetMap contributors, Map Data Legal Notices
            </a>
          </p>
        </div>
      ) : (
        <div className="relative" style={{ background: "#000000", height: "38vh", minHeight: 300 }}>
          <p
            aria-hidden="true"
            className="absolute inset-0 grid place-items-center"
            style={{ color: "#a3a3a3", fontSize: 22 }}
          >
            Loading map…
          </p>
          <MapViewer
            places={walkPlaces}
            overlays={walkOverlays}
            baseStyle="dark"
            center={pos ? { lat: pos.lat, lng: pos.lng } : undefined}
            zoom={pos ? 16 : undefined}
            onUnavailable={() => setMapFailed(true)}
            style={{ height: "100%", width: "100%" }}
          />
        </div>
      )}
    </section>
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
      {walkMapBlock}
      {props.gpsCard}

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
            : "Distance not checked yet"}
        </p>
        <p className="text-[22px] leading-[1.4] text-[var(--dim)]">
          {trip.walkStatus === "verified"
            ? `Walking route checked ${trip.walkSyncedAt ? new Date(trip.walkSyncedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""} with Google Maps`
            : trip.walkStatus === "stale"
              ? "Showing the last checked walking route. Refresh for a new one."
              : "Walking route has not loaded yet."}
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

      {steps.length === 0 ? (
        <section aria-label="Walking directions" className="rounded-[28px] bg-[var(--surface)] p-5">
          <p className="text-[27px] leading-[1.4]">
            Turn-by-turn walking directions for this trip have not loaded yet. Refresh the routes and
            they will appear here.
          </p>
          <button
            type="button"
            aria-label="Refresh routes to load walking directions"
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
            className="mt-4 h-24 w-full rounded-full text-[31px] font-semibold disabled:opacity-50"
            style={{ background: "var(--primary)", color: "var(--primary-text)" }}
          >
            {syncMutation.isPending ? "Refreshing…" : "Refresh routes"}
          </button>
          {syncMutation.data?.message ? (
            <p className="mt-3 text-[22px] leading-[1.4] text-[var(--dim)]">{syncMutation.data.message}</p>
          ) : null}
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
            {toTurnM != null
              ? `In ${fmtLegDistance(toTurnM)}`
              : step.distanceM != null
                ? `For ${fmtLegDistance(step.distanceM)}`
                : ""}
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

function AddTripForm(props: { onDone: () => void; onCancel: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [mode, setMode] = useState<"TRANSIT" | "WALK">("TRANSIT");
  const [error, setError] = useState<string | null>(null);

  const addMutation = useMutation({
    mutationFn: async () =>
      api.addTrip({ name: name.trim(), originAddress: from.trim(), destAddress: to.trim(), mode }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trips"] });
      props.onDone();
    },
    onError: (e) => setError(e instanceof Error ? e.message : "The trip did not save."),
  });

  const fieldCls =
    "h-[72px] w-full rounded-[20px] bg-[var(--pill)] px-5 text-[27px] text-[var(--text)]";

  return (
    <form
      className="flex flex-col gap-3 rounded-[28px] bg-[var(--surface)] p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return setError("Give the trip a name.");
        if (from.trim().length < 3) return setError("Add the starting address.");
        if (to.trim().length < 3) return setError("Add the destination address.");
        setError(null);
        addMutation.mutate();
      }}
    >
      <h3 className="text-[30px] font-semibold">Add a trip</h3>
      <label className="text-[22px] font-semibold" htmlFor="trip-name">
        Trip name
      </label>
      <input id="trip-name" aria-label="Trip name" className={fieldCls} value={name} onChange={(e) => setName(e.target.value)} {...FIELDS.addTrip.name} />
      <label className="text-[22px] font-semibold" htmlFor="trip-from">
        From (street address)
      </label>
      <input id="trip-from" aria-label="Starting address" className={fieldCls} value={from} onChange={(e) => setFrom(e.target.value)} {...FIELDS.addTrip.originAddress} />
      <label className="text-[22px] font-semibold" htmlFor="trip-to">
        To (street address)
      </label>
      <input id="trip-to" aria-label="Destination address" className={fieldCls} value={to} onChange={(e) => setTo(e.target.value)} {...FIELDS.addTrip.destAddress} />
      <div className="flex gap-3" role="group" aria-label="Travel mode">
        {(["TRANSIT", "WALK"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-label={m === "TRANSIT" ? "Travel by transit" : "Travel by walking"}
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className="h-[72px] flex-1 rounded-full text-[24px] font-semibold"
            style={{
              background: mode === m ? "var(--primary)" : "var(--pill)",
              color: mode === m ? "var(--primary-text)" : "var(--text)",
            }}
          >
            {m === "TRANSIT" ? "Transit" : "Walk"}
          </button>
        ))}
      </div>
      {error ? <p className="text-[22px] text-[var(--dim)]">{error}</p> : null}
      <button
        type="submit"
        aria-label="Save the new trip"
        disabled={addMutation.isPending}
        className="h-24 w-full rounded-full text-[31px] font-semibold disabled:opacity-50"
        style={{ background: "var(--primary)", color: "var(--primary-text)" }}
      >
        Save trip
      </button>
      <button
        type="button"
        aria-label="Cancel adding a trip"
        onClick={props.onCancel}
        className="h-24 w-full rounded-full text-[31px] font-semibold"
        style={{ background: "var(--dismiss)", color: "var(--dismiss-text)", border: "1px solid var(--border)" }}
      >
        Cancel
      </button>
    </form>
  );
}
