// Muse Dash (Charm App): a native-scale glance app over the Dash payload
// served by this artifact's own actions (getState). Design per the Create
// Charm Apps skill: true-black OLED ground, neutral-grey main rows, Muse blue
// action pills, grey Close pills, neutral icons, no tints, 48px top inset,
// hero numeral ~104px, headlines 30px, body 27px, floor 22px, rows ~112px,
// primary pills ~96px. First screen fits without scroll: the needs-you
// count, the top 2 needs-you items, and one Muse blue Review pill.

import { useState, type ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
Check,
Circle,
Cog,
Eye,
Hand,
HeartPulse,
Home as HomeIcon,
Hourglass,
KeyRound,
Plane,
Sparkles,
Users,
Wallet,
X,
} from "lucide-react";
import { api } from "./api";
import {
STATUS_LABELS,
STATUS_ORDER,
needsYouItems,
statusCounts,
thumbUrl,
type DashModule,
type DashState,
type ItemRef,
} from "./dash";

const SLATE = "#2c2c2c";
const INK = "#f5f6fa";
const INK_DIM = "#b9bec6";
const PAGE_DIM = "#9aa0a8";
const PILL_BG = "var(--accent)";
const PILL_FG = "var(--on-accent)";
const CLOSE_BG = "#5a5e66";
const CLOSE_FG = "#f2f3f5";

type View =
  | { name: "home" }
  | { name: "needs" }
  | { name: "item"; ref: ItemRef; from: "home" | "needs" }
  | { name: "module"; module: DashModule };

function StatusIcon({ status, size = 30 }: { status: string; size?: number }) {
  const props = { size, strokeWidth: 2.2, color: "currentColor" } as const;
  switch (status) {
    case "needs_you":
      return <Hand {...props} />;
    case "working":
      return <Cog {...props} />;
    case "watching":
      return <Eye {...props} />;
    case "waiting":
      return <Hourglass {...props} />;
    default:
      return <Circle {...props} />;
  }
}

function GroupIcon({ area, size = 30 }: { area: string; size?: number }) {
  const props = { size, strokeWidth: 2.2, color: "currentColor" } as const;
  switch (area) {
    case "Money":
      return <Wallet {...props} />;
    case "Health":
      return <HeartPulse {...props} />;
    case "Home":
      return <HomeIcon {...props} />;
    case "Family":
      return <Users {...props} />;
    case "Travel":
      return <Plane {...props} />;
    case "Accounts":
      return <KeyRound {...props} />;
    default:
      return <Circle {...props} />;
  }
}

function ItemRow({
  itemRef,
  onOpen,
}: {
  itemRef: ItemRef;
  onOpen: (ref: ItemRef) => void;
}) {
  const { item } = itemRef;
  return (
    <button
      type="button"
      aria-label={item.headline}
      onClick={() => onOpen(itemRef)}
      className="charm-tap flex w-full items-center gap-4 rounded-[28px] px-5 text-left"
      style={{ background: SLATE, color: INK, minHeight: 112 }}
    >
      <span
        className="grid shrink-0 place-items-center rounded-full"
        style={{ width: 56, height: 56, background: "#1c1c1c", color: "#8f9191" }}
      >
        <StatusIcon status={item.status} />
      </span>
      <span
        className="line-clamp-2 font-medium"
        style={{ fontSize: 26, lineHeight: 1.3 }}
      >
        {item.headline}
      </span>
    </button>
  );
}

function ActionPill({
  label,
  onClick,
  icon,
  disabled,
  dim,
}: {
  label: string;
  onClick?: () => void;
  icon?: ReactNode;
  disabled?: boolean;
  dim?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="charm-tap flex w-full items-center justify-center gap-3 rounded-full font-semibold"
      style={{
        background: PILL_BG,
        color: PILL_FG,
        height: 96,
        fontSize: 31,
        opacity: dim ? 0.6 : 1,
      }}
    >
      {icon}
      {label}
    </button>
  );
}

function ClosePill({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label="Close"
      onClick={onClick}
      className="charm-tap flex w-full items-center justify-center gap-3 rounded-full font-semibold"
      style={{ background: CLOSE_BG, color: CLOSE_FG, height: 96, fontSize: 31 }}
    >
      <X size={32} strokeWidth={2.4} color="currentColor" />
      Close
    </button>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="font-semibold" style={{ fontSize: 30, lineHeight: 1.25, color: INK }}>
      {children}
    </h2>
  );
}

/** The Continue with Muse handoff button, with the skill's standard mark:
 *  Sparkles at 32px, "Sending…" dimmed while pending, Check + "Muse is on it"
 *  on success. The request is recorded durably server-side before the agent
 *  task fires. */
function ContinueWithClaude({
  payload,
}: {
  payload: {
    kind: string;
    headline: string;
    summary: string;
    details: string;
    status: string;
    groupArea: string;
  };
}) {
  const [phase, setPhase] = useState<"idle" | "sending" | "sent">("idle");
  const [failed, setFailed] = useState(false);
  const mutation = useMutation({
    mutationFn: async () => await api.createAgentRequest({ ...payload, note: "" }),
    onSuccess: () => setPhase("sent"),
    onError: () => {
      setPhase("idle");
      setFailed(true);
    },
  });

  if (phase === "sent") {
    return (
      <ActionPill
        label="Muse is on it"
        disabled
        icon={<Check size={32} strokeWidth={2.6} color="currentColor" />}
      />
    );
  }
  return (
    <div className="flex w-full flex-col gap-3">
      <ActionPill
        label={phase === "sending" ? "Sending…" : "Continue with Muse"}
        dim={phase === "sending"}
        disabled={phase === "sending"}
        onClick={() => {
          setFailed(false);
          setPhase("sending");
          mutation.mutate();
        }}
        icon={<Sparkles size={32} strokeWidth={2.2} color="currentColor" />}
      />
      {failed ? (
        <p style={{ fontSize: 22, color: PAGE_DIM }}>That did not send. Try again.</p>
      ) : null}
    </div>
  );
}

function ItemDetail({
  itemRef,
  onClose,
}: {
  itemRef: ItemRef;
  onClose: () => void;
}) {
  const { item, area } = itemRef;
  const img = thumbUrl(item.thumb);
  return (
    <div className="flex min-h-dvh flex-col gap-5 px-5 pb-8" style={{ paddingTop: 48 }}>
      <div className="flex items-center gap-3" style={{ color: INK_DIM }}>
        <StatusIcon status={item.status} size={28} />
        <span style={{ fontSize: 22 }}>
          {STATUS_LABELS[item.status] ?? item.status}
          {item.date ? ` · ${item.date}` : ""}
          {area ? ` · ${area}` : ""}
        </span>
      </div>
      <h1 className="font-semibold" style={{ fontSize: 30, lineHeight: 1.3, color: INK }}>
        {item.headline}
      </h1>
      {img ? (
        <img
          src={img}
          alt={item.thumbAlt ?? ""}
          className="w-full rounded-[28px] object-cover"
          style={{ maxHeight: "33vh" }}
        />
      ) : null}
      {item.summary ? (
        <p style={{ fontSize: 27, lineHeight: 1.4, color: INK }}>{item.summary}</p>
      ) : null}
      {item.details && item.details !== item.summary ? (
        <p style={{ fontSize: 24, lineHeight: 1.45, color: INK_DIM }}>{item.details}</p>
      ) : null}
      <div className="mt-auto flex flex-col gap-4 pt-4">
        <ContinueWithClaude
          payload={{
            kind: "item",
            headline: item.headline,
            summary: item.summary,
            details: item.details,
            status: item.status,
            groupArea: area,
          }}
        />
        <ClosePill onClick={onClose} />
      </div>
    </div>
  );
}

function ModuleDetail({
  module,
  onClose,
}: {
  module: DashModule;
  onClose: () => void;
}) {
  return (
    <div className="flex min-h-dvh flex-col gap-5 px-5 pb-8" style={{ paddingTop: 48 }}>
      <div style={{ fontSize: 22, color: INK_DIM }}>
        For you{module.updatedAt ? ` · ${module.updatedAt}` : ""}
      </div>
      <h1 className="font-semibold" style={{ fontSize: 30, lineHeight: 1.3, color: INK }}>
        {module.title}
      </h1>
      {module.summary ? (
        <p style={{ fontSize: 27, lineHeight: 1.4, color: INK }}>{module.summary}</p>
      ) : null}
      {module.details && module.details !== module.summary ? (
        <p style={{ fontSize: 24, lineHeight: 1.45, color: INK_DIM }}>{module.details}</p>
      ) : null}
      {module.source ? (
        <p style={{ fontSize: 22, color: PAGE_DIM }}>{module.source}</p>
      ) : null}
      <div className="mt-auto flex flex-col gap-4 pt-4">
        <ContinueWithClaude
          payload={{
            kind: "module",
            headline: module.title,
            summary: module.summary,
            details: module.details,
            status: "",
            groupArea: "For you",
          }}
        />
        <ClosePill onClick={onClose} />
      </div>
    </div>
  );
}

function NeedsList({
  state,
  onOpen,
  onClose,
}: {
  state: DashState;
  onOpen: (ref: ItemRef) => void;
  onClose: () => void;
}) {
  const needs = needsYouItems(state);
  return (
    <div className="flex min-h-dvh flex-col gap-4 px-5 pb-8" style={{ paddingTop: 48 }}>
      <SectionTitle>Needs you</SectionTitle>
      {needs.map((ref) => (
        <ItemRow key={`${ref.area}-${ref.item.headline}`} itemRef={ref} onOpen={onOpen} />
      ))}
      <div className="mt-auto pt-4">
        <ClosePill onClick={onClose} />
      </div>
    </div>
  );
}

function Home({
  state,
  onOpen,
  onOpenModule,
  onReview,
}: {
  state: DashState;
  onOpen: (ref: ItemRef) => void;
  onOpenModule: (module: DashModule) => void;
  onReview: () => void;
}) {
  const needs = needsYouItems(state);
  const counts = statusCounts(state);
  const top = needs.slice(0, 2);

  return (
    <div className="flex flex-col gap-10 px-5 pb-10">
      {/* Glance: the whole first screen, no scroll. */}
      <section
        className="flex flex-col"
        style={{ minHeight: "100dvh", paddingTop: 48, paddingBottom: 24 }}
      >
        <div className="flex items-end gap-4">
          <span
            className="font-semibold"
            style={{ fontSize: 104, lineHeight: 1, color: INK }}
          >
            {needs.length}
          </span>
          <span
            className="font-semibold"
            style={{ fontSize: 30, lineHeight: 1.2, color: INK, paddingBottom: 14 }}
          >
            need you
          </span>
        </div>
        <p style={{ fontSize: 22, color: PAGE_DIM, marginTop: 10 }}>
          {state.profile.dateLabel}
          {state.profile.updatedAt ? ` · Updated ${state.profile.updatedAt}` : ""}
        </p>
        <div className="flex flex-col gap-3" style={{ marginTop: 28 }}>
          {top.map((ref) => (
            <ItemRow key={`${ref.area}-${ref.item.headline}`} itemRef={ref} onOpen={onOpen} />
          ))}
        </div>
        {/* Corner-clip audit: at the pill's vertical centre (~72px from
            the stage bottom) the 144px squircle boundary sits at x≈19.3,
            so the pill's edge at the page's 20px inset clears by <1px.
            This wrapper's extra 4px inline inset is the one targeted
            fix; every other element cleared the clip with room. */}
        <div className="mt-auto" style={{ paddingTop: 24, paddingInline: 4 }}>
          <ActionPill label="Review" onClick={onReview} />
        </div>
      </section>

      {/* Status counts */}
      <section className="flex flex-col gap-3">
        <SectionTitle>Status</SectionTitle>
        {STATUS_ORDER.map((status) => (
          <div
            key={status}
            className="flex items-center gap-4 rounded-[28px] px-5"
            style={{ background: SLATE, color: INK, minHeight: 88 }}
          >
            <span className="flex shrink-0" style={{ color: "#8f9191" }}>
              <StatusIcon status={status} size={28} />
            </span>
            <span style={{ fontSize: 27 }}>{STATUS_LABELS[status]}</span>
            <span className="ml-auto font-semibold" style={{ fontSize: 30 }}>
              {counts[status] ?? 0}
            </span>
          </div>
        ))}
      </section>

      {/* Agenda */}
      {state.agenda.today.length > 0 ? (
        <section className="flex flex-col gap-3">
          <SectionTitle>Today</SectionTitle>
          {state.agenda.today.map((entry, i) => (
            <div
              key={`today-${i}`}
              className="flex items-center gap-4 rounded-[28px] px-5"
              style={{ background: SLATE, color: INK, minHeight: 88 }}
            >
              <span className="shrink-0 font-semibold" style={{ fontSize: 24 }}>
                {entry.time}
              </span>
              <span className="line-clamp-2" style={{ fontSize: 26, lineHeight: 1.3 }}>
                {entry.title}
              </span>
            </div>
          ))}
        </section>
      ) : null}

      {state.agenda.upcoming.length > 0 ? (
        <section className="flex flex-col gap-3">
          <SectionTitle>Coming up</SectionTitle>
          {state.agenda.upcoming.map((entry, i) => (
            <div
              key={`upcoming-${i}`}
              className="flex flex-col justify-center gap-1 rounded-[28px] px-5 py-4"
              style={{ background: SLATE, color: INK, minHeight: 88 }}
            >
              <span style={{ fontSize: 22, color: INK_DIM }}>
                {entry.date} · {entry.time}
              </span>
              <span className="line-clamp-2" style={{ fontSize: 26, lineHeight: 1.3 }}>
                {entry.title}
              </span>
              {entry.detail ? (
                <span className="line-clamp-2" style={{ fontSize: 22, color: INK_DIM }}>
                  {entry.detail}
                </span>
              ) : null}
            </div>
          ))}
        </section>
      ) : null}

      {/* Basics */}
      {state.basics.length > 0 ? (
        <section className="flex flex-col gap-3">
          <SectionTitle>Basics</SectionTitle>
          {state.basics.map((line, i) => (
            <div
              key={`basic-${i}`}
              className="flex items-center rounded-[28px] px-5 py-4"
              style={{ background: SLATE, color: INK, minHeight: 88, fontSize: 25, lineHeight: 1.35 }}
            >
              {line}
            </div>
          ))}
        </section>
      ) : null}

      {/* For you modules */}
      {state.modules.length > 0 ? (
        <section className="flex flex-col gap-3">
          <SectionTitle>For you</SectionTitle>
          {state.modules.map((module, i) => (
            <button
              key={`module-${i}`}
              type="button"
              aria-label={module.title}
              onClick={() => onOpenModule(module)}
              className="charm-tap flex w-full flex-col justify-center gap-2 rounded-[28px] px-5 py-4 text-left"
              style={{ background: SLATE, color: INK, minHeight: 112 }}
            >
              <span className="line-clamp-2 font-medium" style={{ fontSize: 26, lineHeight: 1.3 }}>
                {module.title}
              </span>
              {module.teams && module.teams.length > 0 ? (
                <span style={{ fontSize: 24, color: INK_DIM }}>
                  {module.teams.map((team) => `${team.name} ${team.score}`).join(" · ")}
                </span>
              ) : module.metrics && module.metrics.length > 0 ? (
                <span className="line-clamp-2" style={{ fontSize: 24, color: INK_DIM }}>
                  {module.metrics.map((m) => `${m.label}: ${m.value}`).join(" · ")}
                </span>
              ) : module.summary ? (
                <span className="line-clamp-2" style={{ fontSize: 24, color: INK_DIM }}>
                  {module.summary}
                </span>
              ) : null}
            </button>
          ))}
        </section>
      ) : null}

      {/* Topical groups */}
      {state.groups.map((group) => (
        <section key={group.area} className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <span style={{ color: INK }}>
              <GroupIcon area={group.area} size={28} />
            </span>
            <SectionTitle>{group.area}</SectionTitle>
            <span style={{ fontSize: 24, color: PAGE_DIM }}>{group.items.length}</span>
          </div>
          {group.items.map((item) => (
            <ItemRow
              key={`${group.area}-${item.headline}`}
              itemRef={{ item, area: group.area }}
              onOpen={onOpen}
            />
          ))}
        </section>
      ))}

      {/* Crossword */}
      {state.crossword.grid.length > 0 ? (
        <section className="flex flex-col gap-3">
          <SectionTitle>Crossword</SectionTitle>
          <div className="rounded-[28px] px-5 py-5" style={{ background: SLATE, color: INK }}>
            <div className="flex flex-col gap-2">
              {state.crossword.grid.map((row, i) => (
                <div key={`grid-${i}`} className="flex gap-2">
                  {row.split("").map((letter, j) => (
                    <span
                      key={`cell-${i}-${j}`}
                      className="grid flex-1 place-items-center rounded-[14px] font-semibold"
                      style={{ background: "rgba(0,0,0,0.3)", fontSize: 30, height: 64 }}
                    >
                      {letter}
                    </span>
                  ))}
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-2" style={{ marginTop: 20 }}>
              {state.crossword.across.map((clue, i) => (
                <p key={`across-${i}`} style={{ fontSize: 22, lineHeight: 1.35 }}>
                  {i + 1}. {clue}
                </p>
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}

export function App() {
  const [view, setView] = useState<View>({ name: "home" });
  const stateQuery = useQuery({
    queryKey: ["dash-state"],
    queryFn: () => api.getState({}),
  });

  const openItemFrom = (from: "home" | "needs") => (ref: ItemRef) =>
    setView({ name: "item", ref, from });

  return (
    <div
      id="stage"
      className="min-h-dvh"
      style={{ background: "#000000", color: INK }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {stateQuery.isPending ? (
        <div
          className="grid min-h-dvh place-items-center px-5"
          style={{ paddingTop: 48 }}
        >
          <p style={{ fontSize: 27, color: PAGE_DIM }}>Loading…</p>
        </div>
      ) : stateQuery.isError ? (
        <div
          className="flex min-h-dvh flex-col items-center justify-center gap-6 px-5"
          style={{ paddingTop: 48 }}
        >
          <p style={{ fontSize: 27, color: INK }}>Could not load your dash.</p>
          <ActionPill label="Try again" onClick={() => void stateQuery.refetch()} />
        </div>
      ) : !stateQuery.data.state ? (
        <div
          className="flex min-h-dvh flex-col items-center justify-center gap-4 px-5 text-center"
          style={{ paddingTop: 48 }}
        >
          <Hand size={56} strokeWidth={2} color={PAGE_DIM} />
          <p style={{ fontSize: 27, color: INK }}>Nothing needs you right now.</p>
        </div>
      ) : view.name === "needs" ? (
        <NeedsList
          state={stateQuery.data.state}
          onOpen={openItemFrom("needs")}
          onClose={() => setView({ name: "home" })}
        />
      ) : view.name === "item" ? (
        <ItemDetail
          itemRef={view.ref}
          onClose={() =>
            setView(view.from === "needs" ? { name: "needs" } : { name: "home" })
          }
        />
      ) : view.name === "module" ? (
        <ModuleDetail module={view.module} onClose={() => setView({ name: "home" })} />
      ) : (
        <Home
          state={stateQuery.data.state}
          onOpen={openItemFrom("home")}
          onOpenModule={(module) => setView({ name: "module", module })}
          onReview={() => setView({ name: "needs" })}
        />
      )}
    </div>
  );
}
