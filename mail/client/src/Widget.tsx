// Widget: the glanceable face of Mail (Charm App) — how many packages are
// waiting at the package room, and the newest pickup. One focal point, no
// scrolling, filled box on the OLED black ground.

import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { widgetId, widgetSize } from "./spaceTarget";

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone; // viewer-local timezone; pin a zone here if you prefer

export function Widget() {
  const state = useQuery({
    queryKey: ["mail-state"],
    queryFn: () => api.getState({}),
  });
  const data = state.data;
  const newest = data?.waiting[0] ?? null;
  const size = widgetSize ?? "small";
  const big = size === "large" || size === "medium";
  const small = size === "small" || size === "watch" || size === "watch_round";

  return (
    <div
      data-widget={widgetId ?? "default"}
      data-widget-size={size}
      style={{
        background: "#000000",
        color: "#f2f5fa",
        height: "100vh",
        width: "100vw",
        boxSizing: "border-box",
        padding: 14,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 8,
        fontFamily: "system-ui, -apple-system, sans-serif",
        overflow: "hidden",
      }}
    >
      {state.isPending && <p style={{ fontSize: 16, color: "#a7b0c0" }}>Loading…</p>}
      {state.error && <p style={{ fontSize: 16, color: "#a7b0c0" }}>Mail unavailable</p>}
      {data && (
        <>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span
              style={{
                fontSize: small ? 44 : big ? 64 : 52,
                fontWeight: 700,
                lineHeight: 1,
              }}
            >
              {data.waitingPackages}
            </span>
            <span
              style={{
                fontSize: small ? 16 : big ? 20 : 17,
                color: "#b9bec6",
                whiteSpace: "nowrap",
              }}
            >
              {small
                ? "waiting"
                : data.waitingPackages === 1
                  ? "pkg waiting"
                  : "pkgs waiting"}
            </span>
          </div>
          {newest ? (
            <div
              style={{
                background: "#2c2c2c",
                borderRadius: 18,
                padding: small ? "8px 12px" : "10px 14px",
                fontSize: small ? 14 : big ? 18 : 15,
                lineHeight: 1.35,
                overflow: "hidden",
              }}
            >
              <span
                style={{
                  display: "block",
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {newest.contents ?? "Package"}
              </span>
              <span
                style={{
                  display: "block",
                  color: "#b9bec6",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                PIN {newest.pin} ·{" "}
                {new Date(newest.deliveredAt).toLocaleDateString("en-US", {
                  timeZone: TZ,
                  weekday: "short",
                })}
              </span>
            </div>
          ) : (
            <p style={{ fontSize: big ? 18 : 15, color: "#b9bec6" }}>
              Nothing waiting
            </p>
          )}
        </>
      )}
    </div>
  );
}
