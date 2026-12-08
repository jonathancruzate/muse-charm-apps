// Widget views for Muse Dash (Charm App): glanceable, no scroll, no forms.
// Small/watch: the needs-you count alone. Medium: count plus the top
// needs-you item. Large: count, the top 2 needs-you items as neutral-grey rows,
// and the other status counts. Ground is true black like the app.

import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { needsYouItems, statusCounts } from "./dash";
import { widgetId, widgetSize } from "./spaceTarget";

const SLATE = "#2c2c2c";
const INK = "#f5f6fa";
const INK_DIM = "#b9bec6";
const PAGE_DIM = "#9aa0a8";

export function Widget() {
  const size = widgetSize ?? "small";
  const stateQuery = useQuery({
    queryKey: ["dash-state"],
    queryFn: () => api.getState({}),
  });
  const state = stateQuery.data?.state ?? null;
  const needs = state ? needsYouItems(state) : [];
  const counts = state ? statusCounts(state) : null;
  const round = size === "watch_round";

  return (
    <div
      className="flex h-screen w-screen flex-col justify-center overflow-hidden"
      style={{
        background: "#000000",
        color: INK,
        padding: round ? 34 : 16,
        gap: 10,
      }}
      data-widget={widgetId ?? "default"}
      data-widget-size={size}
    >
      {stateQuery.isPending ? (
        <p style={{ fontSize: 18, color: PAGE_DIM }}>Loading…</p>
      ) : !state ? (
        <p style={{ fontSize: 18, color: PAGE_DIM }}>Nothing needs you</p>
      ) : size === "small" || size === "watch" || round ? (
        <div className="flex flex-col items-center text-center">
          <span className="font-semibold" style={{ fontSize: 64, lineHeight: 1 }}>
            {needs.length}
          </span>
          <span style={{ fontSize: 18, color: INK_DIM }}>need you</span>
        </div>
      ) : (
        <>
          <div className="flex items-end gap-3">
            <span className="font-semibold" style={{ fontSize: 56, lineHeight: 1 }}>
              {needs.length}
            </span>
            <span style={{ fontSize: 20, paddingBottom: 6 }}>need you</span>
          </div>
          {needs.slice(0, size === "large" ? 2 : 1).map((ref) => (
            <div
              key={`${ref.area}-${ref.item.headline}`}
              className="flex items-center rounded-[20px] px-4"
              style={{ background: SLATE, minHeight: 56 }}
            >
              <span
                className="line-clamp-2 font-medium"
                style={{ fontSize: 17, lineHeight: 1.3 }}
              >
                {ref.item.headline}
              </span>
            </div>
          ))}
          {size === "large" && counts ? (
            <p style={{ fontSize: 16, color: PAGE_DIM }}>
              {counts.working ?? 0} working · {counts.watching ?? 0} watching ·{" "}
              {counts.waiting ?? 0} waiting
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
