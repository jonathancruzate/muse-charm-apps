// Mail (Charm App): a native Charm glance app for physical mail.
//
// Glance: hero count of waiting packages, the two newest pickups as neutral-grey
// pill rows, a one-tap Pickup QR row, a Muse blue View all pill, and a Muse blue
// "Ask Muse to add a pickup" pill. Pickup detail sheet: large QR on a
// pure-white tile, PIN, a Muse blue "Mark picked up" pill, and a grey Close
// pill. Picked-up pickups move to a dimmed Picked up section with an
// undo. Full list (View all): every waiting pickup (with its own Ask
// Muse pill at the end of the section), in-transit packages, mail
// days, open returns, picked up.
//
// QR codes are data-driven: getState resolves each pickup row's own
// stored QR image to qrImageUrl, so pickups Muse adds at runtime show
// their QR in the sheet and the full-screen view with no rebuild.
// There is no on-device add form and no camera, scanner, or file
// picker: the Ask Muse pill records a durable handoff through
// createAgentRequest, which fires an agent task to pull the newest
// delivery from the live mail sources and add it via addPickup.
//
// Design: local-charm-design skill. Page ground true black #000000, main
// rows neutral grey #2c2c2c, action pills Muse blue #007FFD with
// white labels/icons, Close grey, neutral icons,
// 48px top inset, nothing below 18px text, primary pills 96px.

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
Check,
ChevronRight,
Mail as MailIcon,
Package,
PackageCheck,
QrCode,
RotateCcw,
Sparkles,
Truck,
Undo2,
X,
} from "lucide-react";
import { api, type ApiResponse } from "./api";

type State = ApiResponse<typeof api, "getState">;
type Pickup = State["waiting"][number];

const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone; // viewer-local timezone; pin a zone here if you prefer

function fmtDayTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    timeZone: TZ,
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function fmtDay(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    timeZone: TZ,
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function fmtMailDay(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function pickupTitle(p: Pickup): string {
  return p.contents ?? "Package";
}

// The QR tile used in the detail sheet: the pickup's own QR image on a
// pure-white tile. A pickup whose QR image is missing (never saved)
// shows a plain message on the tile instead of a broken image.
function PickupQrTile({
  pickup,
  onShowQr,
}: {
  pickup: Pickup;
  onShowQr: () => void;
}) {
  if (!pickup.qrImageUrl) {
    return (
      <div
        style={{
          background: "#ffffff",
          borderRadius: 28,
          padding: 18,
          width: "100%",
          boxSizing: "border-box",
        }}
      >
        <p
          style={{
            fontSize: 24,
            color: "#333333",
            textAlign: "center",
            margin: "48px 12px",
            lineHeight: 1.4,
          }}
        >
          No QR code saved for this pickup yet. Ask Muse to add it again
          from the delivery notice.
        </p>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onShowQr}
      aria-label="Open QR code full screen"
      style={{
        background: "#ffffff",
        border: "none",
        borderRadius: 28,
        padding: 18,
        width: "100%",
        cursor: "pointer",
        display: "block",
      }}
    >
      <img
        src={pickup.qrImageUrl}
        alt={`Pickup QR code, PIN ${pickup.pin}`}
        style={{ width: "100%", display: "block" }}
      />
    </button>
  );
}

const rowStyle: React.CSSProperties = {
  background: "#2c2c2c",
  color: "#f2f5fa",
  borderRadius: 28,
  width: "100%",
  textAlign: "left",
  border: "none",
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  gap: 14,
  padding: "16px 20px",
  minHeight: 88,
};

const clamp2: React.CSSProperties = {
  display: "-webkit-box",
  WebkitLineClamp: 2,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
};

function PickupRow({
  pickup,
  onOpen,
}: {
  pickup: Pickup;
  onOpen: (p: Pickup) => void;
}) {
  return (
    <button
      type="button"
      style={rowStyle}
      onClick={() => onOpen(pickup)}
      aria-label={`Pickup details, ${pickupTitle(pickup)}, PIN ${pickup.pin}`}
    >
      <Package size={34} color="#8f9191" style={{ flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span
          style={{
            ...clamp2,
            fontSize: 24,
            fontWeight: 600,
            lineHeight: 1.3,
          }}
        >
          {pickupTitle(pickup)}
        </span>
        <span
          style={{
            display: "block",
            fontSize: 20,
            color: "#b9bec6",
            lineHeight: 1.35,
          }}
        >
          {pickup.packageCount} pkg · {pickup.locations} ·{" "}
          {fmtDay(pickup.deliveredAt)}
        </span>
      </span>
      <ChevronRight size={30} color="#b9bec6" style={{ flexShrink: 0 }} />
    </button>
  );
}

// The Muse blue Ask Muse pill: one tap records the add-a-pickup handoff;
// once sent it confirms in place and disables so it can't double-fire.
function AskMusePill({
  sent,
  sending,
  notice,
  onAsk,
}: {
  sent: boolean;
  sending: boolean;
  notice: string | null;
  onAsk: () => void;
}) {
  return (
    <div style={{ marginTop: 16 }}>
      {notice && (
        <p
          role="alert"
          style={{
            fontSize: 22,
            color: "#ff9d97",
            textAlign: "center",
            margin: "0 4px 12px",
          }}
        >
          {notice}
        </p>
      )}
      <button
        type="button"
        onClick={onAsk}
        disabled={sent || sending}
        aria-label={
          sent ? "Muse is on it, check chat" : "Ask Muse to add a pickup"
        }
        style={{
          background: "#007FFD",
          color: "#ffffff",
          border: "none",
          borderRadius: 999,
          minHeight: 96,
          width: "100%",
          fontSize: 31,
          fontWeight: 600,
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 12,
          opacity: sending ? 0.6 : 1,
        }}
      >
        {sent ? (
          <Check size={32} color="#ffffff" />
        ) : (
          <Sparkles size={30} color="#ffffff" />
        )}
        {sent
          ? "Muse is on it, check chat"
          : sending
            ? "Sending…"
            : "Ask Muse to add a pickup"}
      </button>
    </div>
  );
}

function SectionName({ children }: { children: React.ReactNode }) {
  return (
    <h2
      style={{
        fontSize: 30,
        fontWeight: 700,
        color: "#f2f5fa",
        margin: "26px 4px 12px",
      }}
    >
      {children}
    </h2>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({
    queryKey: ["mail-state"],
    queryFn: () => api.getState({}),
  });
  const [view, setView] = useState<"glance" | "all">("glance");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [qrPickupId, setQrPickupId] = useState<string | null>(null);
  const [askSent, setAskSent] = useState(false);
  const [askNotice, setAskNotice] = useState<string | null>(null);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["mail-state"] });

  const markPickedUp = useMutation({
    mutationFn: async (pickupId: string) => await api.markPickedUp({ pickupId }),
    onSuccess: invalidate,
    onError: () => {},
  });
  const markNotPickedUp = useMutation({
    mutationFn: async (pickupId: string) =>
      await api.markNotPickedUp({ pickupId }),
    onSuccess: invalidate,
    onError: () => {},
  });
  const askMuse = useMutation({
    mutationFn: async () => await api.createAgentRequest({}),
    onSuccess: () => {
      setAskSent(true);
      setAskNotice(null);
    },
    onError: (e) =>
      setAskNotice(
        e instanceof Error ? e.message : "That did not send to Muse.",
      ),
  });

  const data = state.data;
  const allPickups = data ? [...data.waiting, ...data.pickedUp] : [];
  const selected = allPickups.find((p) => p.id === selectedId) ?? null;
  const qrPickup = allPickups.find((p) => p.id === qrPickupId) ?? null;
  const newest = data?.waiting[0] ?? null;

  return (
    <div
      // Standard Charm setup: long-press must never summon a context
      // menu on the device; touch handling lives in theme.css.
      onContextMenu={(e) => e.preventDefault()}
      style={{
        background: "#000000",
        color: "#f2f5fa",
        minHeight: "100vh",
        fontFamily: "system-ui, -apple-system, sans-serif",
        touchAction: "manipulation",
        userSelect: "none",
        WebkitTapHighlightColor: "transparent",
      }}
    >
      <main
        style={{
          padding: "48px 16px 40px",
          maxWidth: 560,
          margin: "0 auto",
        }}
      >
        {state.isPending && (
          <p style={{ fontSize: 24, color: "#a7b0c0", padding: "24px 4px" }}>
            Loading…
          </p>
        )}
        {state.error && (
          <div style={{ padding: "24px 4px" }}>
            <p style={{ fontSize: 24, marginBottom: 16 }}>
              Mail could not load.
            </p>
            <button
              type="button"
              onClick={() => state.refetch()}
              style={{
                background: "#007FFD",
                color: "#ffffff",
                border: "none",
                borderRadius: 999,
                minHeight: 96,
                width: "100%",
                fontSize: 31,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Try again
            </button>
          </div>
        )}

        {data && view === "glance" && (
          <>
            <div style={{ textAlign: "center", padding: "8px 0 4px" }}>
              <div
                style={{ fontSize: 104, fontWeight: 700, lineHeight: 1 }}
                aria-label={`${data.waitingPackages} packages waiting`}
              >
                {data.waitingPackages}
              </div>
              <div style={{ fontSize: 27, color: "#b9bec6", marginTop: 6 }}>
                {data.waitingPackages === 1
                  ? "package waiting"
                  : "packages waiting"}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 12,
                marginTop: 22,
              }}
            >
              {data.waiting.slice(0, 2).map((p) => (
                <PickupRow
                  key={p.id}
                  pickup={p}
                  onOpen={(pickup) => setSelectedId(pickup.id)}
                />
              ))}
              {newest && (
                <button
                  type="button"
                  style={rowStyle}
                  onClick={() => setQrPickupId(newest.id)}
                  aria-label="Show pickup QR code"
                >
                  <QrCode size={34} color="#8f9191" style={{ flexShrink: 0 }} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span
                      style={{
                        display: "block",
                        fontSize: 24,
                        fontWeight: 600,
                        lineHeight: 1.3,
                      }}
                    >
                      Pickup QR
                    </span>
                    <span
                      style={{
                        display: "block",
                        fontSize: 20,
                        color: "#b9bec6",
                        lineHeight: 1.35,
                      }}
                    >
                      PIN {newest.pin} · {fmtDay(newest.deliveredAt)}
                    </span>
                  </span>
                  <ChevronRight
                    size={30}
                    color="#b9bec6"
                    style={{ flexShrink: 0 }}
                  />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setView("all")}
              style={{
                background: "#007FFD",
                color: "#ffffff",
                border: "none",
                borderRadius: 999,
                minHeight: 96,
                width: "100%",
                fontSize: 31,
                fontWeight: 600,
                cursor: "pointer",
                marginTop: 26,
              }}
            >
              View all
            </button>

            <AskMusePill
              sent={askSent}
              sending={askMuse.isPending}
              notice={askNotice}
              onAsk={() => askMuse.mutate()}
            />

            {data.pickedUp.length > 0 && (
              <>
                <SectionName>Picked up</SectionName>
                <PickedUpList
                  pickups={data.pickedUp}
                  onOpen={(p) => setSelectedId(p.id)}
                />
              </>
            )}
          </>
        )}

        {data && view === "all" && (
          <>
            <SectionName>Waiting</SectionName>
            {data.waiting.length === 0 && (
              <p style={{ fontSize: 22, color: "#a7b0c0", padding: "0 4px" }}>
                Nothing waiting.
              </p>
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {data.waiting.map((p) => (
                <PickupRow
                  key={p.id}
                  pickup={p}
                  onOpen={(pickup) => setSelectedId(pickup.id)}
                />
              ))}
            </div>

            <AskMusePill
              sent={askSent}
              sending={askMuse.isPending}
              notice={askNotice}
              onAsk={() => askMuse.mutate()}
            />

            <SectionName>On the way</SectionName>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {data.transit.map((t) => (
                <div key={t.id} style={{ ...rowStyle, cursor: "default" }}>
                  <Truck size={34} color="#8f9191" style={{ flexShrink: 0 }} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span
                      style={{
                        ...clamp2,
                        fontSize: 24,
                        fontWeight: 600,
                        lineHeight: 1.3,
                      }}
                    >
                      {t.description ?? t.carrier}
                    </span>
                    <span
                      style={{
                        display: "block",
                        fontSize: 20,
                        color: "#b9bec6",
                        lineHeight: 1.35,
                      }}
                    >
                      {t.carrier}
                      {t.estimatedDelivery
                        ? ` · Due ${t.estimatedDelivery}`
                        : t.statusText
                          ? ` · ${t.statusText}`
                          : ""}
                    </span>
                  </span>
                </div>
              ))}
            </div>

            <SectionName>Mail</SectionName>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {data.mailDays.map((d) => (
                <div key={d.id} style={{ ...rowStyle, cursor: "default" }}>
                  <MailIcon
                    size={34}
                    color="#8f9191"
                    style={{ flexShrink: 0 }}
                  />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span
                      style={{
                        display: "block",
                        fontSize: 24,
                        fontWeight: 600,
                        lineHeight: 1.3,
                      }}
                    >
                      {fmtMailDay(d.digestDate)}
                    </span>
                    <span
                      style={{
                        display: "block",
                        fontSize: 20,
                        color: "#b9bec6",
                        lineHeight: 1.35,
                      }}
                    >
                      {d.mailpieceCount} mail · {d.packageCount} pkg
                      {d.senders ? ` · ${d.senders}` : ""}
                    </span>
                  </span>
                </div>
              ))}
            </div>

            <SectionName>Returns</SectionName>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {data.returns.map((r) => (
                <div key={r.id} style={{ ...rowStyle, cursor: "default" }}>
                  <RotateCcw
                    size={34}
                    color="#8f9191"
                    style={{ flexShrink: 0 }}
                  />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span
                      style={{
                        ...clamp2,
                        fontSize: 24,
                        fontWeight: 600,
                        lineHeight: 1.3,
                      }}
                    >
                      {r.merchant}: {r.item}
                    </span>
                    <span
                      style={{
                        display: "block",
                        fontSize: 20,
                        color: "#b9bec6",
                        lineHeight: 1.35,
                      }}
                    >
                      {r.status === "on_hold" ? "On hold" : "To return"}
                      {r.refund ? ` · ${r.refund}` : ""}
                      {r.deadline ? ` · By ${r.deadline}` : ""}
                    </span>
                  </span>
                </div>
              ))}
            </div>

            {data.pickedUp.length > 0 && (
              <>
                <SectionName>Picked up</SectionName>
                <PickedUpList
                  pickups={data.pickedUp}
                  onOpen={(p) => setSelectedId(p.id)}
                />
              </>
            )}

            <button
              type="button"
              onClick={() => setView("glance")}
              aria-label="Close full list"
              style={{
                background: "#6e6e73",
                color: "#f5f6fa",
                border: "none",
                borderRadius: 999,
                minHeight: 96,
                width: "100%",
                fontSize: 31,
                fontWeight: 600,
                cursor: "pointer",
                marginTop: 26,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 12,
              }}
            >
              <X size={32} color="#f5f6fa" />
              Close
            </button>
          </>
        )}
      </main>

      {selected && (
        <PickupSheet
          pickup={selected}
          onClose={() => setSelectedId(null)}
          onShowQr={() => setQrPickupId(selected.id)}
          onMarkPickedUp={() => markPickedUp.mutate(selected.id)}
          onUndo={() => markNotPickedUp.mutate(selected.id)}
          marking={markPickedUp.isPending || markNotPickedUp.isPending}
        />
      )}

      {qrPickup && (
        <div
          role="button"
          aria-label="Close QR code"
          onClick={() => setQrPickupId(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "#ffffff",
            zIndex: 60,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
        >
          {qrPickup.qrImageUrl ? (
            <img
              src={qrPickup.qrImageUrl}
              alt={`Pickup QR code, PIN ${qrPickup.pin}`}
              style={{ width: "94%", maxWidth: 600, display: "block" }}
            />
          ) : (
            <p
              style={{
                fontSize: 24,
                color: "#333333",
                textAlign: "center",
                margin: "0 32px",
                lineHeight: 1.4,
              }}
            >
              No QR code saved for this pickup yet.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function PickedUpList({
  pickups,
  onOpen,
}: {
  pickups: Pickup[];
  onOpen: (p: Pickup) => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {pickups.map((p) => (
        <button
          key={p.id}
          type="button"
          style={{ ...rowStyle, opacity: 0.55 }}
          onClick={() => onOpen(p)}
          aria-label={`Picked up, ${pickupTitle(p)}, tap for options`}
        >
          <PackageCheck size={34} color="#8f9191" style={{ flexShrink: 0 }} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span
              style={{
                ...clamp2,
                fontSize: 24,
                fontWeight: 600,
                lineHeight: 1.3,
              }}
            >
              {pickupTitle(p)}
            </span>
            <span
              style={{
                display: "block",
                fontSize: 20,
                color: "#b9bec6",
                lineHeight: 1.35,
              }}
            >
              {p.pickedUpAt ? fmtDayTime(p.pickedUpAt) : ""}
            </span>
          </span>
          <ChevronRight size={30} color="#b9bec6" style={{ flexShrink: 0 }} />
        </button>
      ))}
    </div>
  );
}

function PickupSheet({
  pickup,
  onClose,
  onShowQr,
  onMarkPickedUp,
  onUndo,
  marking,
}: {
  pickup: Pickup;
  onClose: () => void;
  onShowQr: () => void;
  onMarkPickedUp: () => void;
  onUndo: () => void;
  marking: boolean;
}) {
  const isPickedUp = pickup.pickedUpAt != null;
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "#000000",
        zIndex: 50,
        overflowY: "auto",
      }}
      role="dialog"
      aria-label={`Pickup details, ${pickupTitle(pickup)}`}
    >
      <div
        style={{
          padding: "48px 22px 40px",
          maxWidth: 560,
          margin: "0 auto",
        }}
      >
        {/* The 14px left inset keeps the title's first glyph clear of
            the 144px corner curve: at the sheet's 22px side padding the
            glyph's top-left (x≈24, y≈56) falls outside the squircle
            (distance ≈149 from the (144,144) curve centre); inset to
            x≈38 it sits at distance ≈137, inside the clip. */}
        <h2
          style={{
            ...clamp2,
            fontSize: 30,
            fontWeight: 700,
            lineHeight: 1.3,
            margin: "0 0 6px 14px",
          }}
        >
          {pickupTitle(pickup)}
        </h2>
        <p style={{ fontSize: 22, color: "#b9bec6", margin: "0 0 20px 14px" }}>
          {pickup.packageCount}{" "}
          {pickup.packageCount === 1 ? "package" : "packages"} ·{" "}
          {pickup.locations} · {fmtDay(pickup.deliveredAt)}
          {pickup.contentsRef ? (
            <>
              <br />
              {pickup.contentsRef}
            </>
          ) : null}
          {isPickedUp && pickup.pickedUpAt ? (
            <>
              <br />
              Picked up {fmtDayTime(pickup.pickedUpAt)}
            </>
          ) : null}
        </p>

        <PickupQrTile pickup={pickup} onShowQr={onShowQr} />

        <div
          style={{
            textAlign: "center",
            fontSize: 44,
            fontWeight: 700,
            letterSpacing: 6,
            margin: "22px 0 26px",
          }}
          aria-label={`PIN ${pickup.pin}`}
        >
          {pickup.pin}
        </div>

        {isPickedUp ? (
          <button
            type="button"
            onClick={onUndo}
            disabled={marking}
            style={{
              background: "#007FFD",
              color: "#ffffff",
              border: "none",
              borderRadius: 999,
              minHeight: 96,
              width: "100%",
              fontSize: 31,
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              opacity: marking ? 0.6 : 1,
            }}
          >
            <Undo2 size={32} color="#ffffff" />
            {marking ? "Saving…" : "Not picked up"}
          </button>
        ) : (
          <button
            type="button"
            onClick={onMarkPickedUp}
            disabled={marking}
            style={{
              background: "#007FFD",
              color: "#ffffff",
              border: "none",
              borderRadius: 999,
              minHeight: 96,
              width: "100%",
              fontSize: 31,
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              opacity: marking ? 0.6 : 1,
            }}
          >
            <Check size={32} color="#ffffff" />
            {marking ? "Saving…" : "Mark picked up"}
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          aria-label="Close pickup details"
          style={{
            background: "#6e6e73",
            color: "#f5f6fa",
            border: "none",
            borderRadius: 999,
            minHeight: 96,
            width: "100%",
            fontSize: 31,
            fontWeight: 600,
            cursor: "pointer",
            marginTop: 16,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
          }}
        >
          <X size={32} color="#f5f6fa" />
          Close
        </button>
      </div>
    </div>
  );
}
