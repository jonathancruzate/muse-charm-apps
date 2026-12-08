// Passes (Charm App): a wallet for QR passes at Charm scale.
//
// Two views: the pass list (upcoming count as the hero, passes as
// large pill rows, soonest first, used and past dimmed below), and
// the scan view: tapping a pass opens its QR full screen on white,
// as large as the screen allows, with mark-used and delete alongside
// the one Close button. There is no on-device add form: the Charm
// WebView's image picker does not function, so the bottom pill is
// "Ask Muse to add a pass". Tapping it records a durable handoff
// through createAgentRequest, which fires an agent task to open the
// pass-details conversation in the main chat, where the user can
// send the QR as text or as a photo; Muse then adds the pass
// through the addPass action. The pill confirms in place with
// "Muse is on it, check chat". QR codes render from the bundled
// qrcode-generator, uploaded QR images are the app's own blobs.

import { useEffect, useMemo, useState } from "react";
import {
useMutation,
useQuery,
useQueryClient,
} from "@tanstack/react-query";
import {
Check,
RotateCcw,
Sparkles,
Ticket,
Trash2,
X,
} from "lucide-react";
import qrcode from "qrcode-generator";
import { api } from "./api";
import { formatWhen, splitPasses, type Pass } from "./passUtils";

type View = { kind: "list" } | { kind: "scan"; passId: number };

const TOP_PAD = "max(48px, env(safe-area-inset-top))";
const SIDE_PAD = 24;

export function App() {
  const [view, setView] = useState<View>({ kind: "list" });
  const [now, setNow] = useState(() => Date.now());
  const [askSent, setAskSent] = useState(false);
  const [askNotice, setAskNotice] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const passesQuery = useQuery({
    queryKey: ["passes"],
    queryFn: () => api.listPasses({}),
  });
  const passes = useMemo(
    () => passesQuery.data?.passes ?? [],
    [passesQuery.data],
  );

  const askMuse = useMutation({
    mutationFn: async () => api.createAgentRequest({}),
    onSuccess: () => {
      setAskSent(true);
      setAskNotice(null);
    },
    onError: (e) =>
      setAskNotice(
        e instanceof Error ? e.message : "That did not send to Muse.",
      ),
  });

  if (view.kind === "scan") {
    const pass = passes.find((p) => p.id === view.passId);
    if (pass) {
      return (
        <ScanView
          key={pass.id}
          pass={pass}
          onClose={() => setView({ kind: "list" })}
        />
      );
    }
  }

  return (
    <div
      className="min-h-screen"
      style={{ background: "var(--bg)", color: "var(--text)" }}
    >
      <main
        style={{
          paddingTop: TOP_PAD,
          paddingLeft: SIDE_PAD,
          paddingRight: SIDE_PAD,
          paddingBottom: 170,
        }}
      >
        {passesQuery.isPending ? (
          <p style={{ fontSize: 24, color: "var(--dim)" }}>Loading…</p>
        ) : passesQuery.isError ? (
          <div>
            <p style={{ fontSize: 27, fontWeight: 600 }}>
              Passes could not load.
            </p>
            <button
              type="button"
              className="pressable"
              onClick={() => void passesQuery.refetch()}
              style={{
                marginTop: 20,
                height: 80,
                padding: "0 36px",
                borderRadius: 999,
                background: "var(--primary)",
                color: "var(--primary-text)",
                fontSize: 26,
                fontWeight: 600,
              }}
            >
              Try again
            </button>
          </div>
        ) : (
          <PassList
            passes={passes}
            now={now}
            onOpen={(id) => setView({ kind: "scan", passId: id })}
          />
        )}
      </main>

      <div
        style={{
          position: "fixed",
          // Inset past the content padding so the pill's lower rim
          // clears the Charm's 144px corner curve (corner-clip audit:
          // cap centre + radius must stay inside the corner circle).
          left: 32,
          right: 32,
          bottom: "max(30px, env(safe-area-inset-bottom))",
        }}
      >
        {askNotice && (
          <p
            role="alert"
            style={{
              marginBottom: 12,
              fontSize: 22,
              color: "#ff9d97",
              textAlign: "center",
            }}
          >
            {askNotice}
          </p>
        )}
        <button
          type="button"
          className="pressable"
          onClick={() => askMuse.mutate()}
          disabled={askSent || askMuse.isPending}
          aria-label={
            askSent
              ? "Muse is on it, check chat"
              : "Ask Muse to add a pass"
          }
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            width: "100%",
            height: 96,
            padding: "0 16px",
            borderRadius: 999,
            background: "var(--primary)",
            color: "var(--primary-text)",
            fontSize: 25,
            fontWeight: 600,
            lineHeight: 1.2,
            textAlign: "center",
            opacity: askMuse.isPending ? 0.6 : 1,
          }}
        >
          {askSent ? (
            <Check size={32} strokeWidth={2.5} aria-hidden />
          ) : (
            <Sparkles size={30} aria-hidden />
          )}
          {askSent
            ? "Muse is on it, check chat"
            : askMuse.isPending
              ? "Sending…"
              : "Ask Muse to add a pass"}
        </button>
      </div>
    </div>
  );
}

function PassList({
  passes,
  now,
  onOpen,
}: {
  passes: Pass[];
  now: number;
  onOpen: (id: number) => void;
}) {
  const { upcoming, past } = splitPasses(passes, now);

  if (passes.length === 0) {
    return (
      <div
        className="flex flex-col items-center text-center"
        style={{ paddingTop: 56 }}
      >
        <span
          aria-hidden
          style={{
            display: "grid",
            placeItems: "center",
            width: 120,
            height: 120,
            borderRadius: 36,
            background: "var(--surface)",
          }}
        >
          <Ticket size={64} color="var(--accent)" />
        </span>
        <p style={{ marginTop: 28, fontSize: 30, fontWeight: 600 }}>
          No passes yet
        </p>
        <p style={{ marginTop: 10, fontSize: 24, color: "var(--dim)" }}>
          Movie tickets and other QR passes live here.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div>
        <p
          style={{ fontSize: 104, fontWeight: 700, lineHeight: 1 }}
          aria-label={`${upcoming.length} passes coming up`}
        >
          {upcoming.length}
        </p>
        <p style={{ marginTop: 6, fontSize: 24, color: "var(--dim)" }}>
          {upcoming.length === 1 ? "pass coming up" : "passes coming up"}
        </p>
      </div>

      <div
        className="flex flex-col"
        style={{ gap: 14, marginTop: 26 }}
      >
        {upcoming.map((pass) => (
          <PassRow key={pass.id} pass={pass} dimmed={false} onOpen={onOpen} />
        ))}
      </div>

      {past.length > 0 && (
        <>
          <h2
            style={{
              marginTop: 36,
              fontSize: 30,
              fontWeight: 600,
            }}
          >
            Used and past
          </h2>
          <div
            className="flex flex-col"
            style={{ gap: 14, marginTop: 16 }}
          >
            {past.map((pass) => (
              <PassRow key={pass.id} pass={pass} dimmed onOpen={onOpen} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function PassRow({
  pass,
  dimmed,
  onOpen,
}: {
  pass: Pass;
  dimmed: boolean;
  onOpen: (id: number) => void;
}) {
  const meta = [formatWhen(pass), pass.venue].filter(Boolean).join(" · ");
  return (
    <button
      type="button"
      className="pressable"
      onClick={() => onOpen(pass.id)}
      aria-label={`Open pass: ${pass.title}`}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 16,
        width: "100%",
        minHeight: 112,
        padding: "16px 20px",
        borderRadius: 28,
        background: dimmed ? "var(--surface-dim)" : "var(--surface)",
        color: "var(--text)",
        opacity: dimmed ? 0.62 : 1,
        textAlign: "left",
      }}
    >
      <span
        aria-hidden
        style={{
          display: "grid",
          placeItems: "center",
          flexShrink: 0,
          width: 56,
          height: 56,
          borderRadius: 999,
          background: "rgba(0,0,0,0.28)",
        }}
      >
        {pass.usedAt ? (
          <Check size={30} color="#8f9191" />
        ) : (
          <Ticket size={30} color="#8f9191" />
        )}
      </span>
      <span style={{ minWidth: 0 }}>
        <span
          className="line-clamp-2"
          style={{ display: "block", fontSize: 27, fontWeight: 600, lineHeight: 1.3 }}
        >
          {pass.title}
        </span>
        <span
          className="line-clamp-1"
          style={{ display: "block", marginTop: 4, fontSize: 22, color: "var(--dim)" }}
        >
          {meta}
        </span>
        {pass.detail && (
          <span
            className="line-clamp-1"
            style={{ display: "block", fontSize: 22, color: "var(--dim)" }}
          >
            {pass.detail}
          </span>
        )}
      </span>
    </button>
  );
}

function QrCodeSvg({ payload, label }: { payload: string; label: string }) {
  const svg = useMemo(() => {
    try {
      const qr = qrcode(0, "M");
      qr.addData(payload);
      qr.make();
      return qr.createSvgTag({ cellSize: 8, margin: 0, scalable: true });
    } catch {
      return null;
    }
  }, [payload]);

  if (!svg) {
    return (
      <p style={{ fontSize: 24, color: "#333", textAlign: "center" }}>
        This code could not be drawn.
      </p>
    );
  }
  return (
    <div
      className="qr-render"
      role="img"
      aria-label={label}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

function PassQr({
  pass,
  width,
}: {
  pass: Pass;
  width: string;
}) {
  return (
    <div
      style={{
        width,
        margin: "0 auto",
        padding: 14,
        background: "#ffffff",
        borderRadius: 10,
      }}
    >
      {pass.qrImageUrl ? (
        <img
          src={pass.qrImageUrl}
          alt={`QR code for ${pass.title}`}
          style={{ display: "block", width: "100%", height: "auto" }}
        />
      ) : pass.qrPayload ? (
        <QrCodeSvg payload={pass.qrPayload} label={`QR code for ${pass.title}`} />
      ) : (
        <p style={{ fontSize: 24, color: "#333", textAlign: "center" }}>
          No QR code saved for this pass.
        </p>
      )}
    </div>
  );
}

type WakeLockSentinelLike = { release: () => Promise<void> };

async function requestWakeLock(): Promise<WakeLockSentinelLike | null> {
  try {
    const nav = navigator as Navigator & {
      wakeLock?: {
        request: (type: "screen") => Promise<WakeLockSentinelLike>;
      };
    };
    if (!nav.wakeLock) return null;
    return await nav.wakeLock.request("screen");
  } catch {
    return null;
  }
}

function ScanView({ pass, onClose }: { pass: Pass; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;
    void requestWakeLock().then((s) => {
      if (cancelled) {
        void s?.release();
      } else {
        sentinel = s;
      }
    });
    return () => {
      cancelled = true;
      void sentinel?.release();
    };
  }, []);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["passes"] });

  const markUsed = useMutation({
    mutationFn: async () => api.markPassUsed({ id: pass.id }),
    onSuccess: invalidate,
    onError: (e) =>
      setNotice(e instanceof Error ? e.message : "That did not save."),
  });
  const markUnused = useMutation({
    mutationFn: async () => api.markPassUnused({ id: pass.id }),
    onSuccess: invalidate,
    onError: (e) =>
      setNotice(e instanceof Error ? e.message : "That did not save."),
  });
  const deletePass = useMutation({
    mutationFn: async () => api.deletePass({ id: pass.id }),
    onSuccess: () => {
      void invalidate();
      onClose();
    },
    onError: (e) =>
      setNotice(e instanceof Error ? e.message : "That did not delete."),
  });

  const meta = [formatWhen(pass), pass.venue].filter(Boolean).join(" · ");

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col"
      style={{ background: "#ffffff", color: "#000000", overflowY: "auto" }}
      role="dialog"
      aria-modal="true"
      aria-label={`Pass: ${pass.title}`}
    >
      <div
        style={{
          paddingTop: TOP_PAD,
          paddingLeft: SIDE_PAD,
          paddingRight: SIDE_PAD,
        }}
      >
        <PassQr pass={pass} width="min(82vw, 44vh)" />
        <h2
          className="line-clamp-2"
          style={{
            marginTop: 18,
            fontSize: 30,
            fontWeight: 700,
            lineHeight: 1.3,
            textAlign: "center",
          }}
        >
          {pass.title}
        </h2>
        {meta && (
          <p style={{ marginTop: 6, fontSize: 24, color: "#333", textAlign: "center" }}>
            {meta}
          </p>
        )}
        {pass.detail && (
          <p style={{ marginTop: 4, fontSize: 24, color: "#333", textAlign: "center" }}>
            {pass.detail}
          </p>
        )}
        {pass.usedAt && (
          <p
            style={{
              marginTop: 8,
              fontSize: 22,
              fontWeight: 600,
              color: "#666",
              textAlign: "center",
            }}
          >
            Used
          </p>
        )}
      </div>

      <div style={{ flex: 1 }} />

      <div
        style={{
          // Same corner-curve inset as the list's bottom pill.
          paddingLeft: 32,
          paddingRight: 32,
          paddingBottom: "max(30px, env(safe-area-inset-bottom))",
        }}
      >
        {notice && (
          <p
            role="alert"
            style={{
              marginBottom: 14,
              fontSize: 22,
              color: "#b3261e",
              textAlign: "center",
            }}
          >
            {notice}
          </p>
        )}
        <div style={{ display: "flex", gap: 12 }}>
          {pass.usedAt ? (
            <button
              type="button"
              className="pressable"
              onClick={() => markUnused.mutate()}
              disabled={markUnused.isPending}
              style={{
                display: "flex",
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                height: 80,
                padding: "0 8px",
                borderRadius: 999,
                background: "var(--primary)",
                color: "var(--primary-text)",
                fontSize: 22,
                fontWeight: 600,
              }}
            >
              <RotateCcw size={26} aria-hidden />
              Not used
            </button>
          ) : (
            <button
              type="button"
              className="pressable"
              onClick={() => markUsed.mutate()}
              disabled={markUsed.isPending}
              style={{
                display: "flex",
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                height: 80,
                padding: "0 8px",
                borderRadius: 999,
                background: "var(--primary)",
                color: "var(--primary-text)",
                fontSize: 22,
                fontWeight: 600,
              }}
            >
              <Check size={26} aria-hidden />
              Mark used
            </button>
          )}
          <button
            type="button"
            className="pressable"
            onClick={() => {
              if (confirmingDelete) {
                deletePass.mutate();
              } else {
                setConfirmingDelete(true);
              }
            }}
            disabled={deletePass.isPending}
            aria-label={confirmingDelete ? "Tap again to delete this pass" : "Delete this pass"}
            style={{
              display: "flex",
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              height: 80,
              padding: "0 8px",
              borderRadius: 999,
              background: confirmingDelete ? "#b3261e" : "var(--primary)",
              color: confirmingDelete ? "#fff" : "var(--primary-text)",
              fontSize: 22,
              fontWeight: 600,
            }}
          >
            <Trash2 size={26} aria-hidden />
            {confirmingDelete ? "Tap again" : "Delete"}
          </button>
        </div>
        <button
          type="button"
          className="pressable"
          onClick={onClose}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            width: "100%",
            height: 96,
            marginTop: 12,
            borderRadius: 999,
            background: "#707070",
            color: "#f5f6fa",
            fontSize: 31,
            fontWeight: 600,
          }}
        >
          <X size={32} aria-hidden />
          Close
        </button>
      </div>
    </div>
  );
}
