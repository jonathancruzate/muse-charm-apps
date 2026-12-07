// Passes (Charm App): a wallet for QR passes at Charm scale.
//
// Three views: the pass list (upcoming count as the hero, passes as
// large pill rows, soonest first, used and past dimmed below), the
// add flow (title, venue, date and time, detail line, and the QR as
// pasted text or an uploaded image), and the scan view: tapping a
// pass opens its QR full screen on white, as large as the screen
// allows, with mark-used and delete alongside the one Close button.
// Fully self-contained: QR codes render from the bundled
// qrcode-generator, uploaded QR images are the app's own blobs.

import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import {
useMutation,
useQuery,
useQueryClient,
} from "@tanstack/react-query";
import {
Check,
ChevronLeft,
ImagePlus,
Plus,
RotateCcw,
Ticket,
Trash2,
Type,
X,
} from "lucide-react";
import qrcode from "qrcode-generator";
import { fileToBase64 } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiRequest } from "./api";
import { formatWhen, splitPasses, type Pass } from "./passUtils";

const FIELDS = actionFields<typeof Actions>();

type AddInput = ApiRequest<typeof api, "addPass">;
type View = { kind: "list" } | { kind: "add" } | { kind: "scan"; passId: number };

const TOP_PAD = "max(48px, env(safe-area-inset-top))";
const SIDE_PAD = 24;

export function App() {
  const [view, setView] = useState<View>({ kind: "list" });
  const [now, setNow] = useState(() => Date.now());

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

  if (view.kind === "add") {
    return <AddView onDone={() => setView({ kind: "list" })} />;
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
          left: SIDE_PAD,
          right: SIDE_PAD,
          bottom: "max(26px, env(safe-area-inset-bottom))",
        }}
      >
        <button
          type="button"
          className="pressable"
          onClick={() => setView({ kind: "add" })}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 12,
            width: "100%",
            height: 96,
            borderRadius: 999,
            background: "var(--primary)",
            color: "var(--primary-text)",
            fontSize: 31,
            fontWeight: 600,
          }}
        >
          <Plus size={34} strokeWidth={2.5} aria-hidden />
          Add a pass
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
          <Check size={30} color="var(--accent)" />
        ) : (
          <Ticket size={30} color="var(--accent)" />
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
          paddingLeft: SIDE_PAD,
          paddingRight: SIDE_PAD,
          paddingBottom: "max(28px, env(safe-area-inset-bottom))",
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
                background: "#f5f6fa",
                color: "#0b0e14",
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
                background: "#f5f6fa",
                color: "#0b0e14",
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
              background: confirmingDelete ? "#b3261e" : "#f5f6fa",
              color: confirmingDelete ? "#fff" : "#0b0e14",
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

function AddView({ onDone }: { onDone: () => void }) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [venue, setVenue] = useState("");
  const [detail, setDetail] = useState("");
  const [date, setDate] = useState(() =>
    new Date().toLocaleDateString("en-CA"),
  );
  const [time, setTime] = useState("");
  const [mode, setMode] = useState<"text" | "image">("text");
  const [payload, setPayload] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async (input: AddInput) => api.addPass(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["passes"] });
      onDone();
    },
    onError: (e) =>
      setError(e instanceof Error ? e.message : "The pass did not save."),
  });

  function handleImagePick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setImageFile(file);
    setImagePreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return file ? URL.createObjectURL(file) : null;
    });
  }

  async function handleSave() {
    setError(null);
    if (!title.trim()) {
      setError("Give the pass a title.");
      return;
    }
    const input: AddInput = { title: title.trim() };
    if (venue.trim()) input.venue = venue.trim();
    if (detail.trim()) input.detail = detail.trim();
    if (date) {
      input.eventAt = new Date(`${date}T${time || "12:00"}:00`).toISOString();
    }
    if (mode === "text") {
      if (!payload.trim()) {
        setError("Paste the code text, or switch to Use a photo.");
        return;
      }
      input.qrPayload = payload.trim();
    } else {
      if (!imageFile) {
        setError("Choose the QR image, or switch to Type the code.");
        return;
      }
      const { dataBase64, mimeType } = await fileToBase64(imageFile);
      input.qrImageBase64 = dataBase64;
      input.qrImageMimeType = mimeType;
    }
    save.mutate(input);
  }

  const labelStyle = {
    display: "block",
    marginBottom: 8,
    fontSize: 22,
    color: "var(--dim)",
  } as const;
  const inputStyle = {
    width: "100%",
    minHeight: 64,
    padding: "14px 18px",
    borderRadius: 20,
    background: "var(--surface)",
    color: "var(--text)",
    fontSize: 27,
    border: "none",
    outline: "none",
  } as const;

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
          paddingBottom: 40,
        }}
      >
        <button
          type="button"
          className="pressable"
          onClick={onDone}
          aria-label="Back to passes"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            height: 64,
            padding: "0 22px 0 14px",
            borderRadius: 999,
            background: "#707070",
            color: "#f5f6fa",
            fontSize: 24,
            fontWeight: 600,
          }}
        >
          <ChevronLeft size={28} aria-hidden />
          Back
        </button>

        <h2 style={{ marginTop: 26, fontSize: 30, fontWeight: 600 }}>
          Add a pass
        </h2>

        <div className="flex flex-col" style={{ gap: 22, marginTop: 24 }}>
          <div>
            <label htmlFor="pass-title" style={labelStyle}>
              Title
            </label>
            <input
              id="pass-title"
              aria-label="Title"
              {...FIELDS.addPass.title}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Movie or event name"
              style={inputStyle}
            />
          </div>

          <div>
            <label htmlFor="pass-venue" style={labelStyle}>
              Place
            </label>
            <input
              id="pass-venue"
              aria-label="Place"
              {...FIELDS.addPass.venue}
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              placeholder="Theater or venue"
              style={inputStyle}
            />
          </div>

          <div style={{ display: "flex", gap: 12 }}>
            <div style={{ flex: 1.15, minWidth: 0 }}>
              <label htmlFor="pass-date" style={labelStyle}>
                Date
              </label>
              <input
                id="pass-date"
                type="date"
                aria-label="Date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                style={{ ...inputStyle, fontSize: 24 }}
              />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <label htmlFor="pass-time" style={labelStyle}>
                Time
              </label>
              <input
                id="pass-time"
                type="time"
                aria-label="Time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                style={{ ...inputStyle, fontSize: 24 }}
              />
            </div>
          </div>

          <div>
            <label htmlFor="pass-detail" style={labelStyle}>
              Detail
            </label>
            <input
              id="pass-detail"
              aria-label="Detail"
              {...FIELDS.addPass.detail}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder="Seat, section, or order number"
              style={inputStyle}
            />
          </div>

          <div>
            <span style={labelStyle}>QR code</span>
            <div style={{ display: "flex", gap: 12 }} role="group" aria-label="QR code source">
              <button
                type="button"
                className="pressable"
                onClick={() => setMode("text")}
                aria-pressed={mode === "text"}
                style={{
                  display: "flex",
                  flex: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                  height: 72,
                  borderRadius: 999,
                  background: mode === "text" ? "var(--primary)" : "var(--surface-dim)",
                  color: mode === "text" ? "var(--primary-text)" : "var(--text)",
                  fontSize: 24,
                  fontWeight: 600,
                }}
              >
                <Type size={26} aria-hidden />
                Type the code
              </button>
              <button
                type="button"
                className="pressable"
                onClick={() => setMode("image")}
                aria-pressed={mode === "image"}
                style={{
                  display: "flex",
                  flex: 1,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 10,
                  height: 72,
                  borderRadius: 999,
                  background: mode === "image" ? "var(--primary)" : "var(--surface-dim)",
                  color: mode === "image" ? "var(--primary-text)" : "var(--text)",
                  fontSize: 24,
                  fontWeight: 600,
                }}
              >
                <ImagePlus size={26} aria-hidden />
                Use a photo
              </button>
            </div>

            {mode === "text" ? (
              <textarea
                aria-label="QR code text"
                value={payload}
                onChange={(e) => setPayload(e.target.value)}
                maxLength={FIELDS.addPass.qrPayload.maxLength}
                placeholder="Paste the code text here"
                rows={3}
                style={{ ...inputStyle, marginTop: 14, minHeight: 110, fontSize: 24, resize: "vertical" }}
              />
            ) : (
              <div style={{ marginTop: 14 }}>
                <label
                  htmlFor="pass-qr-image"
                  className="pressable"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 12,
                    width: "100%",
                    height: 96,
                    borderRadius: 999,
                    background: "var(--surface)",
                    color: "var(--text)",
                    fontSize: 26,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <ImagePlus size={30} color="var(--accent)" aria-hidden />
                  {imageFile ? "Choose a different image" : "Choose QR image"}
                </label>
                <input
                  id="pass-qr-image"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleImagePick}
                  style={{ display: "none" }}
                />
                {imagePreview && (
                  <div
                    style={{
                      marginTop: 14,
                      padding: 14,
                      background: "#ffffff",
                      borderRadius: 20,
                    }}
                  >
                    <img
                      src={imagePreview}
                      alt="QR image you picked"
                      style={{
                        display: "block",
                        width: "100%",
                        maxHeight: 240,
                        objectFit: "contain",
                      }}
                    />
                  </div>
                )}
                {imageFile && (
                  <p
                    className="line-clamp-1"
                    style={{ marginTop: 10, fontSize: 22, color: "var(--dim)" }}
                  >
                    {imageFile.name}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {error && (
          <p role="alert" style={{ marginTop: 22, fontSize: 22, color: "#ff9d97" }}>
            {error}
          </p>
        )}

        <button
          type="button"
          className="pressable"
          onClick={() => void handleSave()}
          disabled={save.isPending}
          style={{
            width: "100%",
            height: 96,
            marginTop: 28,
            borderRadius: 999,
            background: "var(--primary)",
            color: "var(--primary-text)",
            fontSize: 31,
            fontWeight: 600,
            opacity: save.isPending ? 0.6 : 1,
          }}
        >
          {save.isPending ? "Saving…" : "Save pass"}
        </button>
      </main>
    </div>
  );
}
