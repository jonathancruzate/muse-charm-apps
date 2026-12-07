import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { widgetSize } from "./spaceTarget";

function fmtDuration(sec: number): string {
  const mins = Math.round(sec / 60);
  if (mins < 60) return `${mins} min`;
  return `${Math.floor(mins / 60)} hr ${mins % 60} min`;
}

export function Widget() {
  const tripsQuery = useQuery({ queryKey: ["trips"], queryFn: () => api.listTrips({}) });
  const work = tripsQuery.data?.trips.find((t) => t.slug === "to-work") ?? tripsQuery.data?.trips[0];
  const firstStep = work?.steps[0];
  const large = widgetSize === "large";
  const tiny = widgetSize === "small" || widgetSize === "watch" || widgetSize === "watch_round";
  const nameSize = large ? 27 : 22;
  const durationSize = large ? 72 : 48;

  return (
    <div
      className="flex h-screen w-screen flex-col justify-center gap-1 overflow-hidden p-4"
      style={{ color: "var(--text)", background: "#000000" }}
    >
      {tripsQuery.isPending ? (
        <p style={{ fontSize: nameSize }}>Loading trips…</p>
      ) : !work ? (
        <p style={{ fontSize: nameSize }}>No trips saved yet</p>
      ) : (
        <>
          <p style={{ fontSize: nameSize, color: "var(--dim)", fontWeight: 600 }}>
            {tiny
              ? work.name
              : `${work.name} · ${work.originLabel} → ${work.destLabel}${work.status !== "verified" ? " · check pending" : ""}`}
          </p>
          <p style={{ fontSize: durationSize, fontWeight: 700, lineHeight: 1.1 }}>
            {work.durationSec != null ? fmtDuration(work.durationSec) : "—"}
          </p>
          {large && firstStep ? (
            <p style={{ fontSize: 27, lineHeight: 1.4 }}>
              {firstStep.instruction} · {firstStep.detail}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
