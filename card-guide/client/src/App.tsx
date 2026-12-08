import { useEffect, useState, type ComponentType } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ArrowLeftRight,
Check,
Clapperboard,
CreditCard,
Gauge,
ShoppingBasket,
Sparkles,
Store,
TrendingDown,
UtensilsCrossed,
Wallet,
X,
Zap,
type LucideProps,
} from "lucide-react";
import { api, type ApiResponse } from "./api";

type Guide = ApiResponse<typeof api, "getGuide">;
type Category = Guide["categories"][number];
type LocationRow = Guide["locations"][number];
type Cap = Guide["caps"][number];
type Partner = Guide["partners"][number];
type Miss = Guide["misses"][number];
type WalletCard = Guide["walletCards"][number];

type Detail = {
  title: string;
  pct?: string;
  rows: { label: string; value: string }[];
  barPct?: number;
};

type View = { kind: "home" } | { kind: "cards" } | { kind: "detail"; detail: Detail };

const GLANCE_ORDER = ["Groceries", "Dining", "Entertainment", "Everything else"];
const GLANCE_CARD_LABEL: Record<string, string> = {
  Groceries: "Sample Freedom Card",
  Dining: "Sample Cashback Card",
  Entertainment: "Sample Cashback Card",
  "Everything else": "Sample Everyday Card",
};

const CATEGORY_ICON: Record<string, ComponentType<LucideProps>> = {
  Groceries: ShoppingBasket,
  Dining: UtensilsCrossed,
  Entertainment: Clapperboard,
  Utilities: Zap,
  "Everything else": CreditCard,
};

function categoryDetail(cat: Category): Detail {
  return {
    title: cat.name,
    pct: cat.pct,
    rows: [
      { label: "Use", value: cat.cardSuffix ? `${cat.cardRef} ${cat.cardSuffix}` : cat.cardRef },
      { label: "Earns", value: cat.pctLabel },
      ...(cat.tag ? [{ label: "Period", value: cat.tag }] : []),
    ],
  };
}

function locationDetail(loc: LocationRow): Detail {
  return {
    title: loc.merchant,
    pct: loc.pct,
    rows: [
      { label: "Use", value: loc.cardRef },
      { label: "Earns", value: loc.pctLabel },
      { label: "Spent", value: loc.spendLabel },
      ...(loc.tag ? [{ label: "Category", value: loc.tag }] : []),
    ],
  };
}

function capDetail(cap: Cap): Detail {
  return {
    title: cap.title,
    rows: [
      { label: "Used", value: `${cap.usedLabel} of ${cap.capLabel}` },
      { label: "Progress", value: cap.usedText },
      { label: "Left", value: cap.leftText },
    ],
    barPct: cap.pctUsed,
  };
}

function cardDetail(card: WalletCard): Detail {
  return {
    title: `${card.name} ${card.last4}`,
    rows: [
      { label: "Spent in 90 days", value: card.spendLabel },
      { label: "Transactions", value: String(card.txCount) },
      { label: "Role", value: card.role },
    ],
  };
}

function partnerDetail(partner: Partner): Detail {
  return {
    title: partner.name,
    rows: [
      { label: "Value", value: `${partner.valueLabel} ${partner.valueSub}` },
      { label: "Balance", value: partner.meta },
      ...(partner.tag ? [{ label: "Standing", value: partner.tag }] : []),
    ],
  };
}

function missDetail(miss: Miss): Detail {
  return {
    title: miss.label,
    rows: [{ label: "Missed", value: miss.amountLabel }],
  };
}

function IconChip({ Icon }: { Icon: ComponentType<LucideProps> }) {
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full"
      style={{
        width: 52,
        height: 52,
        background: "rgba(255,255,255,0.12)",
        color: "#f5f6fa",
      }}
    >
      <Icon size={28} strokeWidth={2} />
    </span>
  );
}

function SlateRow({
  label,
  children,
  onClick,
}: {
  label: string;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="pressable flex w-full items-center text-left"
      style={{
        minHeight: 112,
        gap: 14,
        padding: "18px",
        borderRadius: 26,
        background: "#2c3a52",
        color: "#f5f6fa",
      }}
    >
      {children}
    </button>
  );
}

function RowText({
  title,
  sub,
  clampTitle,
}: {
  title: string;
  sub?: string;
  clampTitle?: boolean;
}) {
  return (
    <span className="min-w-0 flex-1">
      <span
        className="block font-semibold"
        style={{
          fontSize: 27,
          lineHeight: 1.3,
          ...(clampTitle
            ? {
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical" as const,
                overflow: "hidden",
              }
            : {}),
        }}
      >
        {title}
      </span>
      {sub ? (
        <span className="block" style={{ fontSize: 22, lineHeight: 1.35, color: "#b8c0cf" }}>
          {sub}
        </span>
      ) : null}
    </span>
  );
}

function PctText({ pct }: { pct: string }) {
  return (
    <span className="shrink-0 font-bold" style={{ fontSize: 36, lineHeight: 1.1 }}>
      {pct}
    </span>
  );
}

function SectionName({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="font-semibold" style={{ fontSize: 30, lineHeight: 1.3, margin: "36px 0 16px" }}>
      {children}
    </h2>
  );
}

function ClosePill({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      aria-label="Close"
      onClick={onClose}
      className="pressable flex w-full items-center justify-center"
      style={{
        height: 96,
        gap: 12,
        borderRadius: 999,
        background: "#6b7280",
        color: "#f5f6fa",
        fontSize: 31,
        fontWeight: 600,
        marginTop: 28,
      }}
    >
      <X size={32} strokeWidth={2.5} />
      Close
    </button>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const [view, setView] = useState<View>({ kind: "home" });
  const [askSent, setAskSent] = useState(false);
  const [askNotice, setAskNotice] = useState<string | null>(null);

  const guide = useQuery({
    queryKey: ["guide"],
    queryFn: () => api.getGuide({}),
  });

  const askMuse = useMutation({
    mutationFn: async () => api.createAgentRequest({}),
    onSuccess: () => {
      setAskSent(true);
      setAskNotice(null);
    },
    onError: (e) =>
      setAskNotice(e instanceof Error ? e.message : "That did not send to Muse."),
  });

  const seed = useMutation({
    mutationFn: () => api.seedGuide({}),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["guide"] }),
  });

  const data = guide.data;
  useEffect(() => {
    if (data && !data.seeded && !seed.isPending && !seed.isSuccess) {
      seed.mutate();
    }
  }, [data, seed]);

  if (guide.isPending || (data && !data.seeded)) {
    return (
      <div style={{ background: "#000000", minHeight: "100vh", padding: "48px 22px 32px" }}>
        <p style={{ fontSize: 27, color: "#f5f6fa" }}>Loading…</p>
      </div>
    );
  }

  if (guide.error || !data || !data.meta) {
    return (
      <div style={{ background: "#000000", minHeight: "100vh", padding: "48px 22px 32px" }}>
        <p style={{ fontSize: 27, color: "#f5f6fa", lineHeight: 1.4 }}>
          The guide could not be loaded.
        </p>
        <button
          type="button"
          aria-label="Try again"
          onClick={() => guide.refetch()}
          className="pressable flex w-full items-center justify-center"
          style={{
            height: 96,
            borderRadius: 999,
            background: "#f5f6fa",
            color: "#111827",
            fontSize: 31,
            fontWeight: 600,
            marginTop: 28,
          }}
        >
          Try again
        </button>
      </div>
    );
  }

  const meta = data.meta;
  const glance = GLANCE_ORDER.map((name) => data.categories.find((c) => c.name === name)).filter(
    (c): c is Category => c != null,
  );

  if (view.kind === "detail") {
    const d = view.detail;
    return (
      <div style={{ background: "#000000", minHeight: "100vh", padding: "48px 22px 32px" }}>
        <main>
          <h1 className="font-semibold" style={{ fontSize: 30, lineHeight: 1.3 }}>
            {d.title}
          </h1>
          {d.pct ? (
            <p className="font-bold" style={{ fontSize: 64, lineHeight: 1.1, marginTop: 16 }}>
              {d.pct}
            </p>
          ) : null}
          <div className="flex flex-col" style={{ gap: 14, marginTop: 24 }}>
            {d.rows.map((row) => (
              <div
                key={row.label}
                style={{
                  background: "#2c3a52",
                  borderRadius: 26,
                  padding: "20px 22px",
                }}
              >
                <p style={{ fontSize: 22, color: "#b8c0cf", lineHeight: 1.35 }}>{row.label}</p>
                <p style={{ fontSize: 27, lineHeight: 1.35, marginTop: 4 }}>{row.value}</p>
              </div>
            ))}
          </div>
          {d.barPct != null ? (
            <div
              aria-hidden
              style={{
                height: 18,
                borderRadius: 999,
                background: "rgba(255,255,255,0.18)",
                marginTop: 24,
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  height: "100%",
                  width: `${Math.min(100, Math.max(0, d.barPct))}%`,
                  background: "#f5f6fa",
                  borderRadius: 999,
                }}
              />
            </div>
          ) : null}
          <ClosePill onClose={() => setView({ kind: "home" })} />
        </main>
      </div>
    );
  }

  if (view.kind === "cards") {
    return (
      <div style={{ background: "#000000", minHeight: "100vh", padding: "48px 22px 32px" }}>
        <main>
          <h1 className="font-semibold" style={{ fontSize: 30, lineHeight: 1.3 }}>
            All cards
          </h1>
          <div className="flex flex-col" style={{ gap: 14, marginTop: 20 }}>
            {data.walletCards.map((card) => (
              <SlateRow
                key={card.id}
                label={`${card.name} ${card.last4}`}
                onClick={() => setView({ kind: "detail", detail: cardDetail(card) })}
              >
                <IconChip Icon={CreditCard} />
                <RowText title={`${card.name} ${card.last4}`} sub={card.role} />
              </SlateRow>
            ))}
          </div>
          <ClosePill onClose={() => setView({ kind: "home" })} />
        </main>
      </div>
    );
  }

  return (
    <div style={{ background: "#000000", minHeight: "100vh", padding: "48px 22px 32px" }}>
      <main>
        <h1 className="font-semibold" style={{ fontSize: 30, lineHeight: 1.3 }}>
          Which card
        </h1>
        <div className="flex flex-col" style={{ gap: 14, marginTop: 20 }}>
          {glance.map((cat) => {
            const Icon = CATEGORY_ICON[cat.name] ?? CreditCard;
            return (
              <SlateRow
                key={cat.id}
                label={`${cat.name}: ${GLANCE_CARD_LABEL[cat.name] ?? cat.cardRef}, ${cat.pct}`}
                onClick={() => setView({ kind: "detail", detail: categoryDetail(cat) })}
              >
                <IconChip Icon={Icon} />
                <RowText title={cat.name} sub={GLANCE_CARD_LABEL[cat.name] ?? cat.cardRef} clampTitle />
                <PctText pct={cat.pct} />
              </SlateRow>
            );
          })}
        </div>

        <button
          type="button"
          aria-label="All cards"
          onClick={() => setView({ kind: "cards" })}
          className="pressable flex w-full items-center justify-center"
          style={{
            height: 96,
            gap: 12,
            borderRadius: 999,
            background: "#f5f6fa",
            color: "#111827",
            fontSize: 31,
            fontWeight: 600,
            marginTop: 20,
          }}
        >
          <Wallet size={32} strokeWidth={2.5} />
          All cards
        </button>

        <SectionName>Categories</SectionName>
        <div className="flex flex-col" style={{ gap: 14 }}>
          {data.categories.map((cat) => {
            const Icon = CATEGORY_ICON[cat.name] ?? CreditCard;
            return (
              <SlateRow
                key={cat.id}
                label={`${cat.name}: ${cat.cardRef}, ${cat.pct}`}
                onClick={() => setView({ kind: "detail", detail: categoryDetail(cat) })}
              >
                <IconChip Icon={Icon} />
                <RowText
                  title={cat.name}
                  sub={cat.cardSuffix ? `${cat.cardRef} ${cat.cardSuffix}` : cat.cardRef}
                />
                <PctText pct={cat.pct} />
              </SlateRow>
            );
          })}
        </div>

        <SectionName>Top places</SectionName>
        <div className="flex flex-col" style={{ gap: 14 }}>
          {data.locations.map((loc) => (
            <SlateRow
              key={loc.id}
              label={`${loc.merchant}: use ${loc.cardRef}, ${loc.pct}`}
              onClick={() => setView({ kind: "detail", detail: locationDetail(loc) })}
            >
              <IconChip Icon={Store} />
              <RowText title={loc.merchant} sub={`${loc.cardRef} · ${loc.spendLabel}`} />
              <PctText pct={loc.pct} />
            </SlateRow>
          ))}
        </div>

        <SectionName>Q4 2026 caps</SectionName>
        <div className="flex flex-col" style={{ gap: 14 }}>
          {data.caps.map((cap) => (
            <SlateRow
              key={cap.id}
              label={`${cap.title}: ${cap.usedLabel} of ${cap.capLabel}`}
              onClick={() => setView({ kind: "detail", detail: capDetail(cap) })}
            >
              <IconChip Icon={Gauge} />
              <span className="min-w-0 flex-1">
                <RowText title={cap.title} sub={cap.leftText} />
                {cap.hasBar ? (
                  <span
                    aria-hidden
                    className="block"
                    style={{
                      height: 14,
                      borderRadius: 999,
                      background: "rgba(255,255,255,0.18)",
                      marginTop: 12,
                      overflow: "hidden",
                    }}
                  >
                    <span
                      className="block"
                      style={{
                        height: "100%",
                        width: `${Math.min(100, Math.max(0, cap.pctUsed))}%`,
                        background: "#f5f6fa",
                        borderRadius: 999,
                      }}
                    />
                  </span>
                ) : null}
              </span>
              <span className="shrink-0 font-bold" style={{ fontSize: 27, lineHeight: 1.2 }}>
                {cap.usedLabel}
                <span className="block font-semibold" style={{ fontSize: 22, color: "#b8c0cf" }}>
                  of {cap.capLabel}
                </span>
              </span>
            </SlateRow>
          ))}
        </div>

        <SectionName>Your cards</SectionName>
        <div className="flex flex-col" style={{ gap: 14 }}>
          {data.walletCards.map((card) => (
            <SlateRow
              key={card.id}
              label={`${card.name} ${card.last4}`}
              onClick={() => setView({ kind: "detail", detail: cardDetail(card) })}
            >
              <IconChip Icon={CreditCard} />
              <RowText title={`${card.name} ${card.last4}`} sub={card.role} />
              <span className="shrink-0 font-bold" style={{ fontSize: 27, lineHeight: 1.2 }}>
                {card.spendLabel}
              </span>
            </SlateRow>
          ))}
        </div>

        <SectionName>Partner upside</SectionName>
        <div className="flex flex-col" style={{ gap: 14 }}>
          {data.partners.map((partner) => (
            <SlateRow
              key={partner.id}
              label={`${partner.name}: ${partner.valueLabel} ${partner.valueSub}`}
              onClick={() => setView({ kind: "detail", detail: partnerDetail(partner) })}
            >
              <IconChip Icon={ArrowLeftRight} />
              <RowText title={partner.name} sub={partner.meta} />
              <span className="shrink-0 font-bold" style={{ fontSize: 27, lineHeight: 1.2 }}>
                {partner.valueLabel}
                <span className="block font-semibold" style={{ fontSize: 22, color: "#b8c0cf" }}>
                  {partner.valueSub}
                </span>
              </span>
            </SlateRow>
          ))}
        </div>

        <SectionName>Recent misses</SectionName>
        <div className="flex flex-col" style={{ gap: 14 }}>
          {data.misses.map((miss) => (
            <SlateRow
              key={miss.id}
              label={`${miss.label}: ${miss.amountLabel}`}
              onClick={() => setView({ kind: "detail", detail: missDetail(miss) })}
            >
              <IconChip Icon={TrendingDown} />
              <RowText title={miss.label} />
              <span className="shrink-0 font-bold" style={{ fontSize: 27, lineHeight: 1.2 }}>
                {miss.amountLabel.replace(" missed", "")}
              </span>
            </SlateRow>
          ))}
        </div>

        <p style={{ fontSize: 22, color: "#b8c0cf", lineHeight: 1.4, marginTop: 32 }}>
          Data as of {meta.dataAsOf} · {meta.periodLabel} · {meta.missedTotal} missed
        </p>

        {askNotice ? (
          <p
            role="alert"
            style={{ fontSize: 22, color: "#ff9d97", lineHeight: 1.4, marginTop: 20 }}
          >
            {askNotice}
          </p>
        ) : null}
        <button
          type="button"
          aria-label={askSent ? "Muse is on it, check chat" : "Ask Muse to update guide"}
          onClick={() => askMuse.mutate()}
          disabled={askSent || askMuse.isPending}
          className="pressable flex w-full items-center justify-center"
          style={{
            height: 96,
            gap: 12,
            borderRadius: 999,
            background: "#f5f6fa",
            color: "#111827",
            fontSize: 31,
            fontWeight: 600,
            marginTop: 20,
            opacity: askMuse.isPending ? 0.6 : 1,
          }}
        >
          {askSent ? (
            <Check size={32} strokeWidth={2.5} />
          ) : (
            <Sparkles size={32} strokeWidth={2} />
          )}
          {askSent
            ? "Muse is on it, check chat"
            : askMuse.isPending
              ? "Sending…"
              : "Ask Muse to update guide"}
        </button>
      </main>
    </div>
  );
}
