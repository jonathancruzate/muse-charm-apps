import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
/* Material Symbols (Google Fonts Icons) only, per the fleet icon
   rule (local-material-design-3, Dec 28, 2026): outlined, weight
   400, grade 0, optical size 24. Paths inlined from
   google/material-design-icons (Apache-2.0), the bundled pattern
   the Example Space uses, so icons render with no runtime font or
   CDN dependency. Each component keeps the size/color props the
   call sites already pass. */
const MS_PATHS = {
  calculate:
    "M320-240h60v-80h80v-60h-80v-80h-60v80h-80v60h80v80Zm200-30h200v-60H520v60Zm0-100h200v-60H520v60Zm44-152 56-56 56 56 42-42-56-58 56-56-42-42-56 56-56-56-42 42 56 56-56 58 42 42Zm-314-70h200v-60H250v60Zm-50 472q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h560q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Zm0-80h560v-560H200v560Zm0-560v560-560Z",
  history:
    "M480-120q-138 0-240.5-91.5T122-440h82q14 104 92.5 172T480-200q117 0 198.5-81.5T760-480q0-117-81.5-198.5T480-760q-69 0-129 32t-101 88h110v80H120v-240h80v94q51-64 124.5-99T480-840q75 0 140.5 28.5t114 77q48.5 48.5 77 114T840-480q0 75-28.5 140.5t-77 114q-48.5 48.5-114 77T480-120Zm112-192L440-464v-216h80v184l128 128-56 56Z",
  percent:
    "M300-520q-58 0-99-41t-41-99q0-58 41-99t99-41q58 0 99 41t41 99q0 58-41 99t-99 41Zm0-80q25 0 42.5-17.5T360-660q0-25-17.5-42.5T300-720q-25 0-42.5 17.5T240-660q0 25 17.5 42.5T300-600Zm360 440q-58 0-99-41t-41-99q0-58 41-99t99-41q58 0 99 41t41 99q0 58-41 99t-99 41Zm0-80q25 0 42.5-17.5T720-300q0-25-17.5-42.5T660-360q-25 0-42.5 17.5T600-300q0 25 17.5 42.5T660-240Zm-444 80-56-56 584-584 56 56-584 584Z",
  swap_horiz:
    "M280-160 80-360l200-200 56 57-103 103h287v80H233l103 103-56 57Zm400-240-56-57 103-103H440v-80h287L624-743l56-57 200 200-200 200Z",
  close:
    "m256-200-56-56 224-224-224-224 56-56 224 224 224-224 56 56-224 224 224 224-56 56-224-224-224 224Z",
  check: "M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z",
  chevron_left: "M560-240 320-480l240-240 56 56-184 184 184 184-56 56Z",
  chevron_right: "M504-480 320-664l56-56 240 240-240 240-56-56 184-184Z",
  backspace:
    "M360-200q-20 0-37.5-9T294-234L120-480l174-246q11-16 28.5-25t37.5-9h400q33 0 56.5 23.5T840-680v400q0 33-23.5 56.5T760-200H360Zm400-80v-400 400Zm-400 0h400v-400H360L218-480l142 200Zm96-40 104-104 104 104 56-56-104-104 104-104-56-56-104 104-104-104-56 56 104 104-104 104 56 56Z",
  add: "M440-440H200v-80h240v-240h80v240h240v80H520v240h-80v-240Z",
  remove: "M200-440v-80h560v80H200Z",
  group:
    "M40-160v-112q0-34 17.5-62.5T104-378q62-31 126-46.5T360-440q66 0 130 15.5T616-378q29 15 46.5 43.5T680-272v112H40Zm720 0v-120q0-44-24.5-84.5T666-434q51 6 96 20.5t84 35.5q36 20 55 44.5t19 53.5v120H760ZM360-480q-66 0-113-47t-47-113q0-66 47-113t113-47q66 0 113 47t47 113q0 66-47 113t-113 47Zm400-160q0 66-47 113t-113 47q-11 0-28-2.5t-28-5.5q27-32 41.5-71t14.5-81q0-42-14.5-81T544-792q14-5 28-6.5t28-1.5q66 0 113 47t47 113ZM120-240h480v-32q0-11-5.5-20T580-306q-54-27-109-40.5T360-360q-56 0-111 13.5T140-306q-9 5-14.5 14t-5.5 20v32Zm240-320q33 0 56.5-23.5T440-640q0-33-23.5-56.5T360-720q-33 0-56.5 23.5T280-640q0 33 23.5 56.5T360-560Zm0 320Zm0-400Z",
  refresh:
    "M480-160q-134 0-227-93t-93-227q0-134 93-227t227-93q69 0 132 28.5T720-690v-110h80v280H520v-80h168q-32-56-87.5-88T480-720q-100 0-170 70t-70 170q0 100 70 170t170 70q77 0 139-44t87-116h84q-28 106-114 173t-196 67Z",
} as const;

type MsIconProps = { size?: number; color?: string };

function msIcon(d: string) {
  return function MsIcon({ size = 24, color }: MsIconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 -960 960 960"
        fill={color ?? "currentColor"}
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <path d={d} />
      </svg>
    );
  };
}

const CalculatorIcon = msIcon(MS_PATHS.calculate);
const History = msIcon(MS_PATHS.history);
const Percent = msIcon(MS_PATHS.percent);
const ArrowLeftRight = msIcon(MS_PATHS.swap_horiz);
const X = msIcon(MS_PATHS.close);
const Check = msIcon(MS_PATHS.check);
const ChevronLeft = msIcon(MS_PATHS.chevron_left);
const ChevronRight = msIcon(MS_PATHS.chevron_right);
const Delete = msIcon(MS_PATHS.backspace);
const Plus = msIcon(MS_PATHS.add);
const Minus = msIcon(MS_PATHS.remove);
const Users = msIcon(MS_PATHS.group);
const RefreshIcon = msIcon(MS_PATHS.refresh);
import { api, type ApiResponse } from "./api";
import {
  effectiveViewport,
  readViewportEnv,
  type EffectiveViewport,
} from "./breakpoints";
import { spaceTarget } from "./spaceTarget";

type HistoryItem = ApiResponse<typeof api, "listHistory">["items"][number];
type View = "calc" | "history" | "tips" | "units" | "convert" | "picker" | "numpad";

/* Device accent from the icon-seeded scheme (Phase 2, Dec 31,
   2026; seed #6C8FB3, SchemeTonalSpot spec 2025, palette note in
   theme.css): ACCENT is the dark scheme's primary role; text and
   caret accent and filled accent share it, and filled surfaces
   pair it with the on-primary foreground. KEY_BG is the surface
   container role, GREY the on-surface variant, HINT the outline. */
const ACCENT = "#acc9ea";
const KEY_BG = "#161A1F";
const GREY = "#a6abb4";
const HINT = "#70767e";

/* Assist drawer (Tips / Units), Samsung WearableDrawer style: a bottom
   peek bar that pulls up into the panel. The panel is always mounted;
   progress 0 leaves only the peek strip showing below the keypad,
   progress 1 is fully open. */
const DRAWER_HEIGHT = 252;
const DRAWER_PEEK = 34;
const DRAWER_TRAVEL = DRAWER_HEIGHT - DRAWER_PEEK;

/* One shared spacing token for the vertical rhythm inside a view:
   the gap between button/control rows equals the gap from the lowest
   button row to the bottom bar/shelf. The main keypad (row gaps and
   the gap to the drawer peek bar) and the Tips view (price row to
   stepper row, and stepper buttons to the results shelf) all derive
   from it, so the spacing cannot drift apart. */
const ROW_GAP = 8;
/* Button size tokens (Material 3 Expressive Wear OS roles, dense
   reference exception: this app keeps its Samsung-derived keypad
   geometry instead of the cross-Charm native tokens).
   Key grid (dense): 73 x 51.2, radius 60. Drawer tool: 116 circle.
   IconButton, formula row: 61 circle, 30 icon. IconButton, in-view:
   56 circle, 26 icon. Compact secondary pill: 52 tall, 19/600 label,
   24 icon. List row: 60. Same role, same size in every view. */
const ICON_FORMULA = 61;
const ICON_IN_VIEW = 56;
const PILL_HEIGHT = 52;
const STAGE_SIZE = 480;
const KEYPAD_TOP = 150;
const KEY_HEIGHT =
  (STAGE_SIZE - DRAWER_PEEK - KEYPAD_TOP - 5 * ROW_GAP) / 5;
const TIPS_PRICE_TOP = 118;
const TIPS_PRICE_HEIGHT = 60;
const TIPS_STEPPER_TOP = TIPS_PRICE_TOP + TIPS_PRICE_HEIGHT + ROW_GAP;
/* icon 24 + gap 2 + label line 20 + gap 2 + button 56 */
const TIPS_STEPPER_HEIGHT = 104;
const TIPS_SHELF_TOP = TIPS_STEPPER_TOP + TIPS_STEPPER_HEIGHT + ROW_GAP;

/* ---------- formatting ---------- */

function formatResult(n: number): string {
  if (!Number.isFinite(n)) return "Error";
  const rounded = parseFloat(n.toPrecision(10));
  if (Object.is(rounded, -0)) return "0";
  const s = String(rounded);
  if (s.length <= 13) return s;
  return rounded
    .toExponential(7)
    .replace(/(\.\d*?)0+e/, "$1e")
    .replace(/\.e/, "e");
}

function groupDisplay(raw: string): string {
  if (raw === "Error" || raw.includes("e")) return raw;
  const neg = raw.startsWith("-") || raw.startsWith("−");
  const body = neg ? raw.slice(1) : raw;
  const dot = body.indexOf(".");
  const intPart = dot === -1 ? body : body.slice(0, dot);
  const fracPart = dot === -1 ? null : body.slice(dot + 1);
  if (!/^\d+$/.test(intPart)) return raw;
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "−" : "") + grouped + (fracPart !== null ? `.${fracPart}` : "");
}

/** Group thousands inside every number in a formula string. */
function groupFormula(expr: string): string {
  return expr.replace(/\d[\d,]*(?:\.\d*)?/g, (m) =>
    groupDisplay(m.replace(/,/g, "")),
  );
}

/** Grouped display text plus, for every caret boundary in the raw
 *  expression (0..expr.length), the matching boundary index in the
 *  grouped text. A boundary just before a digit that follows a comma
 *  sits after the comma, next to that digit. */
function groupedWithBoundaries(expr: string): {
  text: string;
  boundaries: number[];
} {
  const chars: string[] = [];
  const boundaries: number[] = [0];
  let i = 0;
  while (i < expr.length) {
    const c = expr[i] ?? "";
    if (/[0-9]/.test(c)) {
      let j = i;
      while (j < expr.length && /[0-9]/.test(expr[j] ?? "")) j++;
      const intLen = j - i;
      // Only the integer portion groups; a digit run right after a
      // decimal point is fractional and never takes commas.
      const groupable = expr[i - 1] !== ".";
      for (let k = i; k < j; k++) {
        if (groupable && k > i && (intLen - (k - i)) % 3 === 0)
          chars.push(",");
        boundaries[k] = chars.length;
        chars.push(expr[k] ?? "");
        boundaries[k + 1] = chars.length;
      }
      i = j;
    } else {
      boundaries[i] = chars.length;
      chars.push(c);
      boundaries[i + 1] = chars.length;
      i++;
    }
  }
  boundaries[expr.length] = chars.length;
  return { text: chars.join(""), boundaries };
}

function buzz(ms = 10) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch {
    // Haptics are best-effort only.
  }
}

/* ---------- expression evaluation ----------
   Formula-first, Samsung style: the display holds the whole typed
   expression. Recursive descent over + − × ÷ ^, parentheses, postfix
   % and !, prefix √ and scientific functions (trig in Deg or Rad,
   ln, log, ∛), constants π, e, and Ans, unary minus, and implicit
   multiplication. */

type Tok =
  | { t: "num"; v: number }
  | { t: "const"; v: number }
  | { t: "func"; v: string }
  | { t: "op"; v: string }
  | { t: "(" }
  | { t: ")" }
  | { t: "%" }
  | { t: "!" }
  | { t: "√" };

type AngleMode = "deg" | "rad";

/* Scientific function names as they appear in the formula string,
   longest first so sin⁻¹ wins over sin. ∛ is the cube root. */
const FUNC_NAMES = [
  "sin⁻¹",
  "cos⁻¹",
  "tan⁻¹",
  "sin",
  "cos",
  "tan",
  "ln",
  "log",
  "∛",
];

function tokenize(expr: string): Tok[] | null {
  const toks: Tok[] = [];
  let i = 0;
  while (i < expr.length) {
    const c = expr[i] ?? "";
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < expr.length && /[0-9.]/.test(expr[j] ?? "")) j++;
      const v = parseFloat(expr.slice(i, j));
      if (!Number.isFinite(v)) return null;
      toks.push({ t: "num", v });
      i = j;
    } else if (expr.startsWith("Ans", i)) {
      toks.push({ t: "const", v: Number.NaN });
      i += 3;
    } else if (FUNC_NAMES.some((f) => expr.startsWith(f, i))) {
      const f = FUNC_NAMES.find((name) => expr.startsWith(name, i)) ?? "";
      toks.push({ t: "func", v: f });
      i += f.length;
    } else if (c === "π") {
      toks.push({ t: "const", v: Math.PI });
      i++;
    } else if (
      c === "+" ||
      c === "−" ||
      c === "-" ||
      c === "×" ||
      c === "÷" ||
      c === "^"
    ) {
      toks.push({ t: "op", v: c === "-" ? "−" : c });
      i++;
    } else if (c === "(") {
      toks.push({ t: "(" });
      i++;
    } else if (c === ")") {
      toks.push({ t: ")" });
      i++;
    } else if (c === "%") {
      toks.push({ t: "%" });
      i++;
    } else if (c === "!") {
      toks.push({ t: "!" });
      i++;
    } else if (c === "√") {
      toks.push({ t: "√" });
      i++;
    } else if (c === "e" || c === "E") {
      // Exponential results recalled into a new formula, e.g. 1.5e+21,
      // keep their meaning; a bare e is Euler's number. The signed
      // exponent is what tells them apart.
      const prev = toks[toks.length - 1];
      const m = /^[eE][+-]\d+/.exec(expr.slice(i));
      if (prev && prev.t === "num" && m) {
        prev.v = parseFloat(`${prev.v}${m[0]}`);
        i += m[0].length;
      } else {
        toks.push({ t: "const", v: Math.E });
        i++;
      }
    } else {
      return null;
    }
  }
  return toks;
}

/** Factorial via the gamma function, so non-integers work too. */
function factorial(v: number): number | null {
  if (v < 0 && Number.isInteger(v)) return null;
  if (v > 170) return null;
  // Lanczos approximation of Gamma(v + 1).
  const p = [
    0.9999999999998099, 676.5203681218851, -1259.1392167224028,
    771.3234287776531, -176.6150291621406, 12.507343278686905,
    -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7,
  ];
  const z = v + 1;
  if (z < 0.5) {
    const reflected = factorial(-z);
    if (reflected === null) return null;
    return Math.PI / (Math.sin(Math.PI * z) * reflected);
  }
  const zz = z - 1;
  let x = p[0] ?? 1;
  for (let k = 1; k < p.length; k++) x += (p[k] ?? 0) / (zz + k);
  const t = zz + p.length - 1.5;
  const result = Math.sqrt(2 * Math.PI) * Math.pow(t, zz + 0.5) * Math.exp(-t) * x;
  return Number.isFinite(result) ? result : null;
}

function applyFunction(
  name: string,
  v: number,
  angleMode: AngleMode,
): number | null {
  const toRad = angleMode === "deg" ? (v * Math.PI) / 180 : v;
  const fromRad = (r: number) =>
    angleMode === "deg" ? (r * 180) / Math.PI : r;
  switch (name) {
    case "sin":
      return Math.sin(toRad);
    case "cos":
      return Math.cos(toRad);
    case "tan": {
      if (angleMode === "deg" && Math.abs(((v % 180) + 180) % 180 - 90) < 1e-12)
        return null;
      return Math.tan(toRad);
    }
    case "sin⁻¹":
      return v < -1 || v > 1 ? null : fromRad(Math.asin(v));
    case "cos⁻¹":
      return v < -1 || v > 1 ? null : fromRad(Math.acos(v));
    case "tan⁻¹":
      return fromRad(Math.atan(v));
    case "ln":
      return v <= 0 ? null : Math.log(v);
    case "log":
      return v <= 0 ? null : Math.log10(v);
    case "∛":
      return Math.cbrt(v);
    default:
      return null;
  }
}

function evaluate(
  expr: string,
  angleMode: AngleMode = "deg",
  ans: number = 0,
): number | null {
  const toks = tokenize(expr);
  if (!toks || toks.length === 0) return null;
  let pos = 0;
  const peek = (): Tok | undefined => toks[pos];

  function parseExpr(): number | null {
    let left = parseTerm();
    if (left === null) return null;
    for (;;) {
      const tk = peek();
      if (!tk || tk.t !== "op" || (tk.v !== "+" && tk.v !== "−")) return left;
      pos++;
      const right = parseTerm();
      if (right === null) return null;
      left = tk.v === "+" ? left + right : left - right;
    }
  }
  function parseTerm(): number | null {
    let left = parseFactor();
    if (left === null) return null;
    for (;;) {
      const tk = peek();
      if (tk && tk.t === "op" && (tk.v === "×" || tk.v === "÷")) {
        pos++;
        const right = parseFactor();
        if (right === null) return null;
        if (tk.v === "÷") {
          if (right === 0) return null;
          left = left / right;
        } else {
          left = left * right;
        }
      } else if (
        tk &&
        (tk.t === "(" ||
          tk.t === "√" ||
          tk.t === "func" ||
          tk.t === "const" ||
          tk.t === "num")
      ) {
        // Implicit multiplication: 2π, 3sin(30), (1+2)(3+4), 2Ans.
        const right = parseFactor();
        if (right === null) return null;
        left = left * right;
      } else {
        return left;
      }
    }
  }
  function parseFactor(): number | null {
    return parsePower();
  }
  /* Postfix % and ! bind tightest, so they can be the base of a
     power: 3!^2 is 36 and 50%^2 is 0.25. */
  function parsePostfix(): number | null {
    let v = parseUnary();
    if (v === null) return null;
    for (;;) {
      const tk = peek();
      if (tk?.t === "%") {
        pos++;
        v = v / 100;
      } else if (tk?.t === "!") {
        pos++;
        const f = factorial(v);
        if (f === null) return null;
        v = f;
      } else {
        return v;
      }
    }
  }
  function parsePower(): number | null {
    const base = parsePostfix();
    if (base === null) return null;
    const tk = peek();
    if (tk && tk.t === "op" && tk.v === "^") {
      pos++;
      // Right-associative, and the exponent may carry its own sign,
      // percent, or factorial: 2^3^2, 2^−2, 2^50%.
      const exponent = parseFactor();
      if (exponent === null) return null;
      const result = Math.pow(base, exponent);
      return Number.isFinite(result) ? result : null;
    }
    return base;
  }
  function parseUnary(): number | null {
    const tk = peek();
    if (tk && tk.t === "op" && tk.v === "−") {
      pos++;
      const v = parseUnary();
      return v === null ? null : -v;
    }
    if (tk && tk.t === "op" && tk.v === "+") {
      pos++;
      return parseUnary();
    }
    if (tk?.t === "√") {
      pos++;
      const v = parseUnary();
      if (v === null || v < 0) return null;
      return Math.sqrt(v);
    }
    if (tk?.t === "func") {
      pos++;
      let v: number | null;
      if (peek()?.t === "(") {
        pos++;
        v = parseExpr();
        if (v === null || peek()?.t !== ")") return null;
        pos++;
      } else {
        v = parseUnary();
        if (v === null) return null;
      }
      const result = applyFunction(tk.v, v, angleMode);
      return result === null || !Number.isFinite(result) ? null : result;
    }
    return parsePrimary();
  }
  function parsePrimary(): number | null {
    const tk = peek();
    if (!tk) return null;
    if (tk.t === "num") {
      pos++;
      return tk.v;
    }
    if (tk.t === "const") {
      pos++;
      // Ans rides in as a NaN constant; substitute the last answer.
      return Number.isNaN(tk.v) ? ans : tk.v;
    }
    if (tk.t === "(") {
      pos++;
      const v = parseExpr();
      if (v === null) return null;
      if (peek()?.t !== ")") return null;
      pos++;
      return v;
    }
    return null;
  }

  const result = parseExpr();
  if (result === null || pos !== toks.length || !Number.isFinite(result)) {
    return null;
  }
  return result;
}

function autoClose(expr: string): string {
  let depth = 0;
  for (const c of expr) {
    if (c === "(") depth++;
    else if (c === ")") depth = Math.max(0, depth - 1);
  }
  return expr + ")".repeat(depth);
}

/** Last top-level binary operation, for repeat-equals. */
function lastOperation(
  expr: string,
  angleMode: AngleMode = "deg",
  ans: number = 0,
): { op: string; operand: number } | null {
  let depth = 0;
  let idx = -1;
  let op = "";
  for (let i = 0; i < expr.length; i++) {
    const c = expr[i] ?? "";
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (
      depth === 0 &&
      i > 0 &&
      (c === "+" || c === "−" || c === "×" || c === "÷" || c === "^")
    ) {
      const prev = expr[i - 1] ?? "";
      if (/[0-9)%!πe]/.test(prev) || expr.slice(i - 3, i) === "Ans") {
        idx = i;
        op = c;
      }
    }
  }
  if (idx === -1) return null;
  const operand = evaluate(autoClose(expr.slice(idx + 1)), angleMode, ans);
  return operand === null ? null : { op, operand };
}

const OPS = ["+", "−", "×", "÷"];

/* ---------- unit converter data ---------- */

interface UnitDef {
  name: string;
  abbr: string;
  /** Multiply by this to get the category base unit (temperature aside). */
  factor: number;
}
interface CategoryDef {
  name: string;
  units: UnitDef[];
  from: number;
  to: number;
}

const CATEGORIES: CategoryDef[] = [
  {
    name: "Length",
    from: 7,
    to: 3,
    units: [
      { name: "Millimeter", abbr: "mm", factor: 0.001 },
      { name: "Centimeter", abbr: "cm", factor: 0.01 },
      { name: "Meter", abbr: "m", factor: 1 },
      { name: "Kilometer", abbr: "km", factor: 1000 },
      { name: "Inch", abbr: "inch", factor: 0.0254 },
      { name: "Foot", abbr: "ft", factor: 0.3048 },
      { name: "Yard", abbr: "yd", factor: 0.9144 },
      { name: "Mile", abbr: "mi", factor: 1609.344 },
      { name: "Nautical mile", abbr: "NM", factor: 1852 },
      { name: "Mil", abbr: "mil", factor: 0.0000254 },
    ],
  },
  {
    name: "Area",
    from: 3,
    to: 1,
    units: [
      { name: "Square centimeter", abbr: "cm²", factor: 0.0001 },
      { name: "Square meter", abbr: "m²", factor: 1 },
      { name: "Square inch", abbr: "inch²", factor: 0.00064516 },
      { name: "Square foot", abbr: "ft²", factor: 0.09290304 },
      { name: "Hectare", abbr: "ha", factor: 10000 },
      { name: "Are", abbr: "a", factor: 100 },
      { name: "Acre", abbr: "ac", factor: 4046.8564224 },
    ],
  },
  {
    name: "Volume",
    from: 6,
    to: 1,
    units: [
      { name: "Milliliter", abbr: "ml", factor: 1e-6 },
      { name: "Liter", abbr: "l", factor: 0.001 },
      { name: "Cubic centimeter", abbr: "cm³", factor: 1e-6 },
      { name: "Cubic meter", abbr: "m³", factor: 1 },
      { name: "Cubic inch", abbr: "inch³", factor: 1.6387064e-5 },
      { name: "Cubic foot", abbr: "ft³", factor: 0.028316846592 },
      { name: "Gallon (US)", abbr: "gal(us)", factor: 0.003785411784 },
      { name: "Gallon (UK)", abbr: "gal(uk)", factor: 0.00454609 },
    ],
  },
  {
    name: "Mass",
    from: 3,
    to: 1,
    units: [
      { name: "Gram", abbr: "g", factor: 0.001 },
      { name: "Kilogram", abbr: "kg", factor: 1 },
      { name: "Ounce", abbr: "oz", factor: 0.028349523125 },
      { name: "Pound", abbr: "lb", factor: 0.45359237 },
    ],
  },
  {
    name: "Temperature",
    from: 1,
    to: 0,
    units: [
      { name: "Celsius", abbr: "℃", factor: 1 },
      { name: "Fahrenheit", abbr: "℉", factor: 1 },
      { name: "Kelvin", abbr: "K", factor: 1 },
    ],
  },
  {
    name: "Speed",
    from: 4,
    to: 1,
    units: [
      { name: "Meter per second", abbr: "m/s", factor: 1 },
      { name: "Kilometer per hour", abbr: "km/h", factor: 1 / 3.6 },
      { name: "Foot per second", abbr: "ft/s", factor: 0.3048 },
      { name: "Inch per second", abbr: "inch/s", factor: 0.0254 },
      { name: "Mile per hour", abbr: "mi/h", factor: 0.44704 },
      { name: "Knot", abbr: "kn", factor: 1852 / 3600 },
      { name: "Centimeter per second", abbr: "cm/s", factor: 0.01 },
      { name: "Meter per minute", abbr: "m/min", factor: 1 / 60 },
      { name: "Kilometer per second", abbr: "km/s", factor: 1000 },
      { name: "Mile per second", abbr: "mi/s", factor: 1609.344 },
    ],
  },
  {
    name: "Time",
    from: 3,
    to: 2,
    units: [
      { name: "Millisecond", abbr: "ms", factor: 0.001 },
      { name: "Second", abbr: "s", factor: 1 },
      { name: "Minute", abbr: "min", factor: 60 },
      { name: "Hour", abbr: "h", factor: 3600 },
      { name: "Day", abbr: "d", factor: 86400 },
      { name: "Week", abbr: "wk", factor: 604800 },
    ],
  },
  {
    name: "Data",
    from: 3,
    to: 2,
    units: [
      { name: "Bit", abbr: "bit", factor: 1 },
      { name: "Byte", abbr: "B", factor: 8 },
      { name: "Kilobyte", abbr: "KB", factor: 8000 },
      { name: "Megabyte", abbr: "MB", factor: 8e6 },
      { name: "Gigabyte", abbr: "GB", factor: 8e9 },
      { name: "Terabyte", abbr: "TB", factor: 8e12 },
      { name: "Kibibyte", abbr: "KiB", factor: 8192 },
      { name: "Mebibyte", abbr: "MiB", factor: 8388608 },
      { name: "Gibibyte", abbr: "GiB", factor: 8589934592 },
      { name: "Tebibyte", abbr: "TiB", factor: 8796093022208 },
    ],
  },
];

function convertValue(
  category: string,
  value: number,
  from: UnitDef,
  to: UnitDef,
): number {
  if (category === "Temperature") {
    const celsius =
      from.abbr === "℃"
        ? value
        : from.abbr === "℉"
          ? ((value - 32) * 5) / 9
          : value - 273.15;
    return to.abbr === "℃"
      ? celsius
      : to.abbr === "℉"
        ? (celsius * 9) / 5 + 32
        : celsius + 273.15;
  }
  return (value * from.factor) / to.factor;
}

function formatConverted(n: number): string {
  if (!Number.isFinite(n)) return "Error";
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e12 || abs < 1e-6) return formatResult(n);
  return groupDisplay(String(parseFloat(n.toPrecision(8))));
}

/* ---------- app ---------- */

interface NumpadState {
  target: "tip" | "unit";
  value: string;
  allowSign: boolean;
}

export function App() {
  const stageRef = useRef<HTMLDivElement>(null);
  const lastPressRef = useRef(0);
  const formulaWrapRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<HTMLSpanElement>(null);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const caretPointerRef = useRef<number | null>(null);
  const drawerProgressRef = useRef(0);
  const drawerDragRef = useRef<{
    pointerId: number;
    startY: number;
    startT: number;
    startProgress: number;
    lastY: number;
    lastT: number;
    /** Stage px per ms, positive while moving down. */
    velocity: number;
    moved: number;
    tapAction: "toggle" | "close" | "none";
  } | null>(null);

  /* Breakpoint shell: Charm (host target only, never width or
     shape) keeps the original fixed stage; above it the Material 3
     classes govern (compact/medium single column + bottom bar,
     expanded dual pane 50/50 with the bottom bar in the left pane
     and no rail, large dual pane + expanded rail, extra-large
     three panes). On Samsung DeX the width is density-compensated
     before the class is chosen; see breakpoints.ts. */
  const mouseSeenRef = useRef(false);
  const [layout, setLayout] = useState<EffectiveViewport>(() =>
    effectiveViewport(readViewportEnv(false), spaceTarget === "charm"),
  );
  const formulaBoxRef = useRef<HTMLDivElement>(null);
  const [toolSection, setToolSection] = useState<"tips" | "units">("tips");
  /* Large and up: the rail starts expanded; tapping its blank
     space collapses it to the icon rail and tapping again expands
     it (fleet rail rule, Dec 28, 2026). */
  const [railOpen, setRailOpen] = useState(true);

  const [view, setView] = useState<View>("calc");
  const [drawerProgress, setDrawerProgress] = useState(0);
  const [drawerDragging, setDrawerDragging] = useState(false);
  const [expr, setExpr] = useState("");
  /* Caret position as a character boundary in expr (0..expr.length).
     Tapping or dragging in the formula moves it; every key inserts,
     applies, or deletes at the caret. */
  const [caret, setCaret] = useState(0);
  const [caretDragging, setCaretDragging] = useState(false);
  const [error, setError] = useState(false);
  const [justEvaluated, setJustEvaluated] = useState(false);
  const [repeat, setRepeat] = useState<{ op: string; operand: number } | null>(
    null,
  );
  const [symbolPage, setSymbolPage] = useState(false);
  /* Scientific panel: angle mode for trig, the last answer for Ans,
     whether the fluid panel is open, and copy feedback. On the Charm
     stage the scientific keys are a third keypad page instead. */
  const [angleMode, setAngleMode] = useState<AngleMode>("deg");
  const [ansValue, setAnsValue] = useState(0);
  const [sciOpen, setSciOpen] = useState(false);
  const [charmSci, setCharmSci] = useState(false);
  const [copied, setCopied] = useState(false);
  const copiedTimerRef = useRef<number | null>(null);

  // Tips
  const [tipPrice, setTipPrice] = useState("");
  const [tipPct, setTipPct] = useState(18);
  const [split, setSplit] = useState(1);

  // Units
  const [catIdx, setCatIdx] = useState(0);
  const [fromIdx, setFromIdx] = useState(CATEGORIES[0]?.from ?? 0);
  const [toIdx, setToIdx] = useState(CATEGORIES[0]?.to ?? 0);
  const [unitValue, setUnitValue] = useState("1");
  const [pickerSide, setPickerSide] = useState<"from" | "to">("from");
  const [numpad, setNumpad] = useState<NumpadState>({
    target: "tip",
    value: "",
    allowSign: false,
  });

  const queryClient = useQueryClient();
  const history = useQuery({
    queryKey: ["history"],
    queryFn: () => api.listHistory({ limit: 50 }),
  });
  const addHistory = useMutation({
    mutationFn: async (args: { expression: string; result: string }) =>
      await api.addHistory(args),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["history"] }),
    onError: () => undefined,
  });
  const clearHistory = useMutation({
    mutationFn: async () => await api.clearHistory({}),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["history"] }),
    onError: () => undefined,
  });

  /* Track the effective viewport. Re-checks on resize, on the first
     real mouse or wheel input (a DeX signal), and periodically,
     because the WebView can drop the resize event when the window
     moves between the phone screen and DeX. */
  useEffect(() => {
    const update = () => {
      const next = effectiveViewport(
        readViewportEnv(mouseSeenRef.current),
        spaceTarget === "charm",
      );
      setLayout((prev) =>
        prev.bp === next.bp &&
        prev.width === next.width &&
        prev.height === next.height &&
        prev.dex === next.dex &&
        prev.factor === next.factor
          ? prev
          : next,
      );
    };
    const onMouse = () => {
      if (!mouseSeenRef.current) {
        mouseSeenRef.current = true;
        update();
      }
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    window.addEventListener("mousemove", onMouse, { passive: true });
    window.addEventListener("wheel", onMouse, { passive: true });
    const timer = window.setInterval(update, 1500);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
      window.removeEventListener("mousemove", onMouse);
      window.removeEventListener("wheel", onMouse);
      window.clearInterval(timer);
    };
  }, []);

  const isCharm = layout.bp === "charm";
  const isDual =
    layout.bp === "expanded" || layout.bp === "large" || layout.bp === "xl";
  const shortShell = !isCharm && layout.height < 560;

  // Charm only: 480 by 480 stage, fixed and translate-centred, scaled
  // to the viewport. Above the Charm breakpoint the fluid shell below
  // fills the viewport instead.
  useEffect(() => {
    if (!isCharm) return;
    const stage = stageRef.current;
    if (!stage) return;
    const fit = () => {
      const s = Math.min(window.innerWidth, window.innerHeight) / 480;
      stage.style.transform = `translate(-50%, -50%) scale(${s})`;
    };
    fit();
    window.addEventListener("resize", fit);
    const blockMenu = (e: Event) => e.preventDefault();
    document.addEventListener("contextmenu", blockMenu);
    return () => {
      window.removeEventListener("resize", fit);
      document.removeEventListener("contextmenu", blockMenu);
    };
  }, [isCharm]);

  /* Press handling: fire on pointerdown for instant feedback, dedupe the
     click that follows; keyboard-activated clicks (detail 0) still fire. */
  const press = (fn: () => void) => ({
    onPointerDown: (e: ReactPointerEvent) => {
      e.preventDefault();
      lastPressRef.current = Date.now();
      fn();
    },
    onClick: (e: { detail: number }) => {
      if (e.detail === 0) fn();
    },
  });

  /* ----- assist drawer pull-up gesture -----
     Dragging the peek bar (or the open panel / backdrop) tracks the
     finger 1:1; release snaps open or closed from the projected
     resting point (position plus flick velocity). A short tap on the
     bar toggles it, so the tap fallback animates the same way. */

  const updateDrawerProgress = (p: number) => {
    const clamped = Math.min(1, Math.max(0, p));
    drawerProgressRef.current = clamped;
    setDrawerProgress(clamped);
  };

  const stageScale = () =>
    Math.min(window.innerWidth, window.innerHeight) / 480 || 1;

  const drawerPointerDown = (
    e: ReactPointerEvent,
    tapAction: "toggle" | "close" | "none",
  ) => {
    if (drawerDragRef.current) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Capture is best-effort; moves still land on the stage children.
    }
    const now = performance.now();
    drawerDragRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startT: now,
      startProgress: drawerProgressRef.current,
      lastY: e.clientY,
      lastT: now,
      velocity: 0,
      moved: 0,
      tapAction,
    };
    setDrawerDragging(true);
  };

  const drawerPointerMove = (e: ReactPointerEvent) => {
    const drag = drawerDragRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    const scale = stageScale();
    const now = performance.now();
    const dt = Math.max(1, now - drag.lastT);
    const dyStage = (e.clientY - drag.startY) / scale;
    drag.moved = Math.max(drag.moved, Math.abs(dyStage));
    const instantVelocity = (e.clientY - drag.lastY) / scale / dt;
    drag.velocity = drag.velocity * 0.65 + instantVelocity * 0.35;
    drag.lastY = e.clientY;
    drag.lastT = now;
    updateDrawerProgress(drag.startProgress - dyStage / DRAWER_TRAVEL);
  };

  const drawerPointerUp = (e: ReactPointerEvent, cancelled = false) => {
    const drag = drawerDragRef.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    drawerDragRef.current = null;
    setDrawerDragging(false);
    const isTap =
      !cancelled && drag.moved < 7 && performance.now() - drag.startT < 450;
    if (isTap && drag.tapAction !== "none") {
      buzz();
      updateDrawerProgress(
        drag.tapAction === "close" || drag.startProgress >= 0.5 ? 0 : 1,
      );
      return;
    }
    // Project where the flick would carry the panel, then snap.
    const projected =
      drawerProgressRef.current - (drag.velocity * 170) / DRAWER_TRAVEL;
    const open = projected > 0.5;
    if (open !== (drag.startProgress >= 0.5)) buzz();
    updateDrawerProgress(open ? 1 : 0);
  };

  const drawerDragHandlers = (
    tapAction: "toggle" | "close" | "none",
  ) => ({
    onPointerDown: (e: ReactPointerEvent) => drawerPointerDown(e, tapAction),
    onPointerMove: drawerPointerMove,
    onPointerUp: (e: ReactPointerEvent) => drawerPointerUp(e),
    onPointerCancel: (e: ReactPointerEvent) => drawerPointerUp(e, true),
  });

  /* ----- calculator input ----- */

  const clampedCaret = Math.max(0, Math.min(caret, expr.length));

  const applyExpr = (next: string, nextCaret: number) => {
    setExpr(next);
    setCaret(Math.max(0, Math.min(nextCaret, next.length)));
  };

  const insertAtCaret = (text: string) =>
    applyExpr(
      expr.slice(0, clampedCaret) + text + expr.slice(clampedCaret),
      clampedCaret + text.length,
    );

  /** The number or parenthesised group at the caret, for sign toggle
   *  and square root. Includes a trailing % the caret sits after. */
  const operandAtCaret = (
    pos: number = clampedCaret,
  ): { start: number; end: number } | null => {
    let start = pos;
    let end = pos;
    while (start > 0 && /[0-9.]/.test(expr[start - 1] ?? "")) start--;
    while (end < expr.length && /[0-9.]/.test(expr[end] ?? "")) end++;
    if (end > start) {
      while ((expr[end] === "%" || expr[end] === "!") && pos > start) end++;
      return { start, end };
    }
    if (expr.slice(pos - 3, pos) === "Ans") {
      let ansEnd = pos;
      while (expr[ansEnd] === "%" || expr[ansEnd] === "!") ansEnd++;
      return { start: pos - 3, end: ansEnd };
    }
    if (expr[pos - 1] === "π" || expr[pos - 1] === "e") {
      let constEnd = pos;
      while (expr[constEnd] === "%" || expr[constEnd] === "!") constEnd++;
      return { start: pos - 1, end: constEnd };
    }
    if (expr[pos - 1] === ")") {
      let depth = 0;
      for (let i = pos - 1; i >= 0; i--) {
        if (expr[i] === ")") depth++;
        else if (expr[i] === "(") {
          depth--;
          if (depth === 0) {
            // Include a function name or √ riding on the group, so
            // sign toggle and wrapping act on sin(30) as a whole.
            let groupStart = i;
            const fn = FUNC_NAMES.find((name) =>
              expr.slice(0, i).endsWith(name),
            );
            if (fn) groupStart = i - fn.length;
            else if (expr[i - 1] === "√") groupStart = i - 1;
            let groupEnd = pos;
            while (expr[groupEnd] === "%" || expr[groupEnd] === "!")
              groupEnd++;
            return { start: groupStart, end: groupEnd };
          }
        }
      }
      return null;
    }
    if (expr[pos] === "(") {
      let depth = 0;
      for (let i = pos; i < expr.length; i++) {
        if (expr[i] === "(") depth++;
        else if (expr[i] === ")") {
          depth--;
          if (depth === 0) return { start: pos, end: i + 1 };
        }
      }
      return { start: pos, end: expr.length };
    }
    if (expr[pos - 1] === "%") {
      const inner = operandAtCaret(pos - 1);
      if (inner) return { start: inner.start, end: pos };
    }
    return null;
  };

  const resetCalc = () => {
    setExpr("");
    setCaret(0);
    setError(false);
    setJustEvaluated(false);
    setRepeat(null);
  };

  const inputDigit = (d: string) => {
    buzz();
    if (error || justEvaluated) {
      applyExpr(d, 1);
      setError(false);
      setJustEvaluated(false);
      setRepeat(null);
      return;
    }
    if (expr.length >= 26) return;
    const before = expr[clampedCaret - 1] ?? "";
    const prevPrev = expr[clampedCaret - 2] ?? "";
    const next = expr[clampedCaret] ?? "";
    // A lone 0 before the caret is replaced, not extended (0 -> 5,
    // 1+0 -> 1+5), matching the old end-of-expression behaviour.
    if (
      before === "0" &&
      (clampedCaret - 1 === 0 ||
        OPS.includes(prevPrev) ||
        prevPrev === "(" ||
        prevPrev === "√") &&
      !/[0-9.]/.test(next)
    ) {
      applyExpr(
        expr.slice(0, clampedCaret - 1) + d + expr.slice(clampedCaret),
        clampedCaret,
      );
      return;
    }
    insertAtCaret(d);
  };

  const inputDot = () => {
    buzz();
    if (error || justEvaluated) {
      applyExpr("0.", 2);
      setError(false);
      setJustEvaluated(false);
      setRepeat(null);
      return;
    }
    let start = clampedCaret;
    let end = clampedCaret;
    while (start > 0 && /[0-9.]/.test(expr[start - 1] ?? "")) start--;
    while (end < expr.length && /[0-9.]/.test(expr[end] ?? "")) end++;
    if (expr.slice(start, end).includes(".")) return;
    const before = expr[clampedCaret - 1] ?? "";
    insertAtCaret(/[0-9]/.test(before) ? "." : "0.");
  };

  const inputOperator = (op: string) => {
    buzz();
    if (error) return;
    if (expr === "") {
      if (op === "−") applyExpr("−", 1);
      return;
    }
    if (justEvaluated) {
      // Chain from the result, whatever the caret position.
      setJustEvaluated(false);
      applyExpr(expr + op, expr.length + 1);
      return;
    }
    const before = expr[clampedCaret - 1] ?? "";
    const next = expr[clampedCaret] ?? "";
    if (clampedCaret === 0) {
      if (op === "−") insertAtCaret(op);
      return;
    }
    if (OPS.includes(before)) {
      const prevPrev = expr[clampedCaret - 2] ?? "";
      const unaryMinus =
        before === "−" &&
        (clampedCaret - 1 === 0 || OPS.includes(prevPrev) || prevPrev === "(");
      if (unaryMinus) return;
      // Swap the operator before the caret; "×−" style negatives stay
      // possible only right after an opening parenthesis.
      applyExpr(
        expr.slice(0, clampedCaret - 1) + op + expr.slice(clampedCaret),
        clampedCaret,
      );
      return;
    }
    if (before === "(") {
      if (op === "−") insertAtCaret(op);
      return;
    }
    if (before === "√") return;
    if (OPS.includes(next)) {
      // Caret right before an operator: replace that operator and
      // step over it.
      applyExpr(
        expr.slice(0, clampedCaret) + op + expr.slice(clampedCaret + 1),
        clampedCaret + 1,
      );
      return;
    }
    insertAtCaret(op);
  };

  const inputParen = () => {
    buzz();
    if (error) return;
    if (justEvaluated) {
      applyExpr("(", 1);
      setJustEvaluated(false);
      setRepeat(null);
      return;
    }
    let depth = 0;
    for (let i = 0; i < clampedCaret; i++) {
      if (expr[i] === "(") depth++;
      else if (expr[i] === ")") depth--;
    }
    const before = expr[clampedCaret - 1] ?? "";
    const next = expr[clampedCaret] ?? "";
    const close =
      /[0-9)%]/.test(before) &&
      depth > 0 &&
      (next === "" || OPS.includes(next));
    insertAtCaret(close ? ")" : "(");
  };

  const inputPercent = () => {
    buzz();
    if (error) return;
    const before = expr[clampedCaret - 1] ?? "";
    if (
      /[0-9)%!πe]/.test(before) ||
      expr.slice(clampedCaret - 3, clampedCaret) === "Ans"
    ) {
      setJustEvaluated(false);
      insertAtCaret("%");
    }
  };

  const toggleSign = () => {
    buzz();
    if (error || expr === "") return;
    const operand = operandAtCaret();
    if (!operand) return;
    setJustEvaluated(false);
    const { start } = operand;
    const prev = expr[start - 1] ?? "";
    const prevPrev = expr[start - 2] ?? "";
    if (
      prev === "−" &&
      (start - 1 === 0 || OPS.includes(prevPrev) || prevPrev === "(")
    ) {
      applyExpr(expr.slice(0, start - 1) + expr.slice(start), clampedCaret - 1);
    } else {
      applyExpr(
        expr.slice(0, start) + "−" + expr.slice(start),
        clampedCaret + 1,
      );
    }
  };

  const inputRoot = () => {
    buzz();
    if (error) return;
    const before = expr[clampedCaret - 1] ?? "";
    if (before === "√") return;
    setJustEvaluated(false);
    if (
      expr === "" ||
      clampedCaret === 0 ||
      OPS.includes(before) ||
      before === "("
    ) {
      insertAtCaret("√(");
      return;
    }
    // Wrap the operand at the caret in √( ).
    const operand = operandAtCaret();
    if (!operand) {
      insertAtCaret("√(");
      return;
    }
    const { start, end } = operand;
    applyExpr(
      expr.slice(0, start) +
        "√(" +
        expr.slice(start, end) +
        ")" +
        expr.slice(end),
      clampedCaret >= end ? end + 3 : clampedCaret + 2,
    );
  };

  /* ----- scientific input -----
     Functions wrap the operand at the caret when there is one
     (30 then sin gives sin(30), like √), and otherwise open at the
     caret. Constants insert at the caret and multiply implicitly.
     Factorial and powers are postfix/infix on the operand before
     the caret. All of it edits at the caret, like every other key. */

  const operandEndsAtCaret = () => {
    const before = expr[clampedCaret - 1] ?? "";
    return (
      /[0-9)%!πe]/.test(before) ||
      expr.slice(clampedCaret - 3, clampedCaret) === "Ans"
    );
  };

  const insertFunction = (fn: string) => {
    buzz();
    if (error) {
      applyExpr(`${fn}(`, fn.length + 1);
      setError(false);
      setJustEvaluated(false);
      setRepeat(null);
      return;
    }
    setJustEvaluated(false);
    if (justEvaluated) {
      const wrapped = `${fn}(${expr})`;
      applyExpr(wrapped, wrapped.length);
      return;
    }
    if (operandEndsAtCaret()) {
      const operand = operandAtCaret();
      if (operand) {
        const { start, end } = operand;
        const next =
          expr.slice(0, start) +
          `${fn}(` +
          expr.slice(start, end) +
          ")" +
          expr.slice(end);
        applyExpr(next, end + fn.length + 2);
        return;
      }
    }
    insertAtCaret(`${fn}(`);
  };

  const insertConstant = (text: string) => {
    buzz();
    if (error || justEvaluated) {
      applyExpr(text, text.length);
      setError(false);
      setJustEvaluated(false);
      setRepeat(null);
      return;
    }
    insertAtCaret(text);
  };

  const inputFactorial = () => {
    buzz();
    if (error) return;
    if (justEvaluated) {
      setJustEvaluated(false);
      applyExpr(`${expr}!`, expr.length + 1);
      return;
    }
    if (operandEndsAtCaret()) insertAtCaret("!");
  };

  const inputPower = (suffix: string) => {
    buzz();
    if (error) return;
    if (justEvaluated) {
      setJustEvaluated(false);
      applyExpr(expr + suffix, expr.length + suffix.length);
      return;
    }
    if (operandEndsAtCaret()) insertAtCaret(suffix);
  };

  const toggleAngleMode = () => {
    buzz();
    setAngleMode(angleMode === "deg" ? "rad" : "deg");
  };

  /* Copy the current result: the finished answer, else the live
     preview value, else the typed number. Plain ungrouped text. */
  const copyResult = async () => {
    buzz();
    if (error) return;
    const value =
      expr === "" ? 0 : evaluate(autoClose(expr), angleMode, ansValue);
    const text =
      value !== null
        ? formatResult(value)
        : expr.replace(/−/g, "-") || "0";
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      area.remove();
    }
    if (!ok) return;
    setCopied(true);
    if (copiedTimerRef.current !== null)
      window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => setCopied(false), 1600);
  };

  const backspace = () => {
    buzz();
    if (error) {
      resetCalc();
      return;
    }
    if (clampedCaret === 0) return;
    setJustEvaluated(false);
    // A function name, Ans, or √( deletes as one token.
    const beforeText = expr.slice(0, clampedCaret);
    const token =
      FUNC_NAMES.find((name) => beforeText.endsWith(`${name}(`)) ??
      (beforeText.endsWith("Ans") ? "Ans" : null) ??
      (beforeText.endsWith("√(") ? "√" : null);
    const remove = token ? token.length + (token === "Ans" ? 0 : 1) : 1;
    applyExpr(
      expr.slice(0, clampedCaret - remove) + expr.slice(clampedCaret),
      clampedCaret - remove,
    );
  };

  const deleteForward = () => {
    if (error || clampedCaret >= expr.length) return;
    setJustEvaluated(false);
    const rest = expr.slice(clampedCaret);
    const token =
      FUNC_NAMES.find((name) => rest.startsWith(`${name}(`)) ??
      (rest.startsWith("Ans") ? "Ans" : null) ??
      (rest.startsWith("√(") ? "√" : null);
    const remove = token ? token.length + (token === "Ans" ? 0 : 1) : 1;
    applyExpr(
      expr.slice(0, clampedCaret) + expr.slice(clampedCaret + remove),
      clampedCaret,
    );
  };

  const clearAll = () => {
    buzz(14);
    resetCalc();
  };

  const finishEvaluation = (formula: string, value: number | null) => {
    if (value === null) {
      setError(true);
      setJustEvaluated(false);
      setRepeat(null);
      return;
    }
    const result = formatResult(value);
    if (result === "Error") {
      setError(true);
      setJustEvaluated(false);
      setRepeat(null);
      return;
    }
    setRepeat(lastOperation(formula, angleMode, ansValue));
    setAnsValue(value);
    const shown = result.replace("-", "−");
    applyExpr(shown, shown.length);
    setError(false);
    setJustEvaluated(true);
    addHistory.mutate({ expression: formula, result });
  };

  const handleEquals = () => {
    buzz(14);
    if (error || expr === "") return;
    if (justEvaluated) {
      // Repeat equals: apply the last operation to the running result.
      if (!repeat) return;
      const current = evaluate(expr, angleMode, ansValue);
      if (current === null) return;
      const formula = `${expr}${repeat.op}${formatResult(repeat.operand).replace("-", "−")}`;
      finishEvaluation(formula, evaluate(formula, angleMode, ansValue));
      return;
    }
    const formula = autoClose(expr);
    finishEvaluation(formula, evaluate(formula, angleMode, ansValue));
  };

  const recall = (item: HistoryItem) => {
    buzz();
    const recalled = parseFloat(item.result);
    if (Number.isFinite(recalled)) setAnsValue(recalled);
    const shown = item.result.replace("-", "−");
    applyExpr(shown, shown.length);
    setError(false);
    setJustEvaluated(true);
    setRepeat(null);
    setView("calc");
  };

  // Physical keyboard support for desktop use. In the dual-pane
  // classes the calculator stays visible beside the context pane, so
  // keys keep working while History is showing; the number pad takes
  // digits, Enter, and Escape in every class.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (view === "numpad") {
        if (/^[0-9]$/.test(e.key)) padDigit(e.key);
        else if (e.key === ".") padDot();
        else if (e.key === "Backspace") padBackspace();
        else if (e.key === "Enter" || e.key === "=") numpadDone();
        else if (e.key === "Escape")
          setView(numpad.target === "tip" ? "tips" : "convert");
        return;
      }
      const calcVisible =
        view === "calc" || (isDual && view === "history");
      if (!calcVisible || drawerProgress > 0.02) return;
      if (/^[0-9]$/.test(e.key)) inputDigit(e.key);
      else if (e.key === ".") inputDot();
      else if (e.key === "+") inputOperator("+");
      else if (e.key === "-") inputOperator("−");
      else if (e.key === "*" || e.key === "x") inputOperator("×");
      else if (e.key === "/") {
        e.preventDefault();
        inputOperator("÷");
      } else if (e.key === "(" || e.key === ")") inputParen();
      else if (e.key === "%") inputPercent();
      else if (e.key === "^") inputPower("^");
      else if (e.key === "!") inputFactorial();
      else if (e.key === "Enter" || e.key === "=") handleEquals();
      else if (e.key === "Backspace") backspace();
      else if (e.key === "Delete") deleteForward();
      else if (e.key === "ArrowLeft") {
        setJustEvaluated(false);
        setCaret(Math.max(0, clampedCaret - 1));
      } else if (e.key === "ArrowRight") {
        setJustEvaluated(false);
        setCaret(Math.min(expr.length, clampedCaret + 1));
      } else if (e.key === "Home") {
        setJustEvaluated(false);
        setCaret(0);
      } else if (e.key === "End") {
        setJustEvaluated(false);
        setCaret(expr.length);
      } else if (e.key === "Escape") clearAll();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /* ----- tips / units helpers ----- */

  const openTips = () => {
    buzz();
    setToolSection("tips");
    updateDrawerProgress(0);
    const plain = /^-?[\d.]+$/.test(expr.replace("−", "-"));
    if (plain && expr !== "" && expr !== "0") {
      setTipPrice(expr.replace("−", ""));
    }
    setView("tips");
  };

  const openUnits = () => {
    buzz();
    setToolSection("units");
    updateDrawerProgress(0);
    setView("units");
  };

  const openCategory = (idx: number) => {
    buzz();
    const cat = CATEGORIES[idx];
    if (!cat) return;
    setCatIdx(idx);
    setFromIdx(cat.from);
    setToIdx(cat.to);
    setUnitValue(cat.name === "Temperature" ? "32" : "1");
    setView("convert");
  };

  const openNumpad = (target: "tip" | "unit") => {
    buzz();
    const cat = CATEGORIES[catIdx];
    setNumpad({
      target,
      value: target === "tip" ? tipPrice : unitValue,
      allowSign: target === "unit" && cat?.name === "Temperature",
    });
    setView("numpad");
  };

  const numpadDone = () => {
    buzz();
    const v = numpad.value === "" || numpad.value === "-" ? "0" : numpad.value;
    if (numpad.target === "tip") {
      setTipPrice(v);
      setView("tips");
    } else {
      setUnitValue(v);
      setView("convert");
    }
  };

  /* ----- shared bits ----- */

  const backPill = (label: string, go: () => void) => (
    <button
      type="button"
      aria-label={label}
      className="pill-btn"
      style={{
        position: "absolute",
        left: 56,
        top: 64,
        height: PILL_HEIGHT,
        padding: "0 20px",
        fontSize: 19,
        fontWeight: 600,
        zIndex: 5,
      }}
      {...press(go)}
    >
      <ChevronLeft size={24} />
      Back
    </button>
  );

  const screenTitle = (text: string) => (
    <div
      style={{
        position: "absolute",
        top: 70,
        left: text.length > 8 ? 176 : 0,
        right: text.length > 8 ? 48 : 0,
        textAlign: "center",
        fontSize: text.length > 8 ? 24 : 26,
        fontWeight: 600,
        color: "#e1e6ef",
        pointerEvents: "none",
      }}
    >
      {text}
    </div>
  );

  const divider = (top: number) => (
    <div
      style={{
        position: "absolute",
        left: 48,
        right: 48,
        top,
        height: 1,
        background: "rgba(255,255,255,0.15)",
      }}
    />
  );

  /* ----- calculator screen ----- */

  const formulaDisplay = error
    ? { text: "Error", boundaries: [5] }
    : expr === ""
      ? { text: "0", boundaries: [1] }
      : groupedWithBoundaries(expr);
  const formulaText = formulaDisplay.text;
  const formulaSize =
    formulaText.length <= 9
      ? 38
      : formulaText.length <= 12
        ? 32
        : formulaText.length <= 16
          ? 26
          : 21;
  const pendingOp =
    !justEvaluated && OPS.includes(expr[clampedCaret - 1] ?? "")
      ? expr[clampedCaret - 1]
      : null;

  /* Position the caret bar at its character boundary and, for long
     expressions that overflow the display, shift the formula so the
     caret stays visible. The shift freezes while dragging so the
     text does not move under the finger; it settles on release. */
  useLayoutEffect(() => {
    const wrap = formulaWrapRef.current;
    const caretEl = caretRef.current;
    if (!wrap || !caretEl) return;
    const displayIdx =
      formulaDisplay.boundaries[clampedCaret] ?? formulaText.length;
    const charEl = charRefs.current[displayIdx];
    let caretX = 0;
    if (charEl) {
      caretX = charEl.offsetLeft;
    } else {
      const last = charRefs.current[formulaText.length - 1];
      if (last) caretX = last.offsetLeft + last.offsetWidth;
    }
    caretEl.style.left = `${caretX + 1}px`;
    if (!caretDragging) {
      // Charm display box is 228 wide with a 7px right inset; the
      // fluid display measures its own box (16px padding + 7px inset).
      const boxWidth = formulaBoxRef.current?.clientWidth ?? 228;
      const availRight = boxWidth - (isCharm ? 7 : 23);
      const baseLeft = availRight - wrap.offsetWidth;
      const caretScreen = baseLeft + caretX;
      const leftFloor = isCharm ? 8 : 16;
      const shift = caretScreen < leftFloor ? leftFloor - caretScreen : 0;
      wrap.style.transform = shift > 0 ? `translateX(${shift}px)` : "";
    }
  });

  /* Tap or drag in the formula: place the caret at the nearest
     character boundary. Client coordinates are compared against the
     rendered character boxes, so the stage scale is handled by the
     browser's own geometry. */
  const placeCaretFromClientX = (clientX: number) => {
    if (error) return;
    let best = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    formulaDisplay.boundaries.forEach((displayIdx, exprIdx) => {
      const el =
        charRefs.current[displayIdx] ??
        charRefs.current[formulaText.length - 1];
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const x = displayIdx < formulaText.length ? rect.left : rect.right;
      const dist = Math.abs(clientX - x);
      if (dist < bestDist) {
        bestDist = dist;
        best = exprIdx;
      }
    });
    setCaret(best);
    // Placing the caret in a result switches to editing it; an
    // untouched result keeps the new-entry and chaining behaviour.
    if (justEvaluated) setJustEvaluated(false);
  };

  const formulaPointerDown = (e: ReactPointerEvent) => {
    if (error || caretPointerRef.current !== null) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Capture is best-effort; moves still land on the display.
    }
    caretPointerRef.current = e.pointerId;
    setCaretDragging(true);
    placeCaretFromClientX(e.clientX);
    buzz(5);
  };
  const formulaPointerMove = (e: ReactPointerEvent) => {
    if (caretPointerRef.current !== e.pointerId) return;
    placeCaretFromClientX(e.clientX);
  };
  const formulaPointerUp = (e: ReactPointerEvent) => {
    if (caretPointerRef.current !== e.pointerId) return;
    caretPointerRef.current = null;
    setCaretDragging(false);
  };

  interface KeyDef {
    label: string;
    aria: string;
    cls: string;
    size: number;
    act: () => void;
    expanded?: boolean;
  }
  const digit = (d: string): KeyDef => ({
    label: d,
    aria: d,
    cls: "skey",
    size: 40,
    act: () => inputDigit(d),
  });
  const operator = (op: string, aria: string): KeyDef => ({
    label: op,
    aria,
    cls: pendingOp === op ? "skey skey-pending" : "skey skey-op",
    size: 56,
    act: () => inputOperator(op),
  });
  const symbol = (
    label: string,
    aria: string,
    size: number,
    act: () => void,
  ): KeyDef => ({ label, aria, cls: "skey skey-op", size, act });

  const keyRows: (KeyDef | null)[][] = [
    [
      { label: "C", aria: "Clear", cls: "skey skey-clear", size: 41, act: clearAll },
      {
        label: symbolPage ? "2/2" : "1/2",
        aria: symbolPage ? "Symbol keyboard 2 of 2" : "Symbol keyboard 1 of 2",
        cls: "skey skey-half",
        size: 28,
        act: () => {
          buzz();
          setSymbolPage(!symbolPage);
        },
      },
      symbolPage
        ? symbol("( )", "Parentheses", 34, inputParen)
        : operator("÷", "Divide"),
      symbolPage
        ? symbol("%", "Percent", 40, inputPercent)
        : operator("×", "Multiply"),
    ],
    [
      digit("7"),
      digit("8"),
      digit("9"),
      symbolPage
        ? symbol("+/-", "Change sign", 30, toggleSign)
        : operator("−", "Subtract"),
    ],
    [
      digit("4"),
      digit("5"),
      digit("6"),
      symbolPage
        ? symbol("√", "Square root", 40, inputRoot)
        : operator("+", "Add"),
    ],
    [
      digit("1"),
      digit("2"),
      digit("3"),
      {
        label: "=",
        aria: "Equals",
        cls: "skey skey-eq",
        size: 48,
        act: handleEquals,
      },
    ],
    [
      {
        label: "fx",
        aria: "Scientific panel",
        cls: "skey skey-half",
        size: 30,
        expanded: isCharm ? charmSci : sciOpen,
        act: () => {
          buzz();
          if (isCharm) setCharmSci(!charmSci);
          else setSciOpen(!sciOpen);
        },
      },
      digit("0"),
      { label: ".", aria: "Decimal point", cls: "skey", size: 40, act: inputDot },
      {
        label: copied ? "Copied" : "Copy",
        aria: copied ? "Copied" : "Copy result",
        cls: "skey skey-half",
        size: copied ? 21 : 25,
        act: () => void copyResult(),
      },
    ],
  ];

  /* Scientific keys, shared by the fluid panel (6 across) and the
     Charm keypad page (4 across, with a 123 key back). */
  const sciKey = (
    label: string,
    aria: string,
    act: () => void,
    size = 30,
    cls = "skey skey-op",
  ): KeyDef => ({ label, aria, cls, size, act });
  const angleKey = sciKey(
    angleMode === "deg" ? "Deg" : "Rad",
    angleMode === "deg"
      ? "Angle mode degrees, switch to radians"
      : "Angle mode radians, switch to degrees",
    toggleAngleMode,
    26,
    "skey skey-half",
  );
  const fnKey = (fn: string, aria: string, size = 28) =>
    sciKey(fn, aria, () => insertFunction(fn), size);
  const fluidSciKeys: KeyDef[] = [
    angleKey,
    fnKey("sin", "Sine"),
    fnKey("cos", "Cosine"),
    fnKey("tan", "Tangent"),
    sciKey("π", "Pi", () => insertConstant("π"), 32),
    sciKey("e", "Euler's number", () => insertConstant("e"), 30),
    fnKey("sin⁻¹", "Inverse sine", 24),
    fnKey("cos⁻¹", "Inverse cosine", 24),
    fnKey("tan⁻¹", "Inverse tangent", 24),
    fnKey("ln", "Natural logarithm"),
    fnKey("log", "Logarithm base 10"),
    sciKey("Ans", "Last answer", () => insertConstant("Ans"), 26),
    sciKey("x²", "Square", () => inputPower("^2")),
    sciKey("x³", "Cube", () => inputPower("^3")),
    sciKey("xʸ", "Power", () => inputPower("^")),
    sciKey("√", "Square root", inputRoot, 32),
    fnKey("∛", "Cube root", 32),
    sciKey("x!", "Factorial", inputFactorial),
    sciKey("10ˣ", "Ten to the power", () => insertConstant("10^("), 26),
    sciKey("eˣ", "e to the power", () => insertConstant("e^("), 26),
    symbol("( )", "Parentheses", 28, inputParen),
    symbol("%", "Percent", 30, inputPercent),
    symbol("+/-", "Change sign", 24, toggleSign),
    sciKey("1/x", "Reciprocal", () => inputPower("^−1"), 26),
  ];
  const charmSciRows: KeyDef[][] = [
    [angleKey, fnKey("sin", "Sine", 32), fnKey("cos", "Cosine", 32), fnKey("tan", "Tangent", 32)],
    [
      fnKey("sin⁻¹", "Inverse sine", 27),
      fnKey("cos⁻¹", "Inverse cosine", 27),
      fnKey("tan⁻¹", "Inverse tangent", 27),
      fnKey("ln", "Natural logarithm", 32),
    ],
    [
      fnKey("log", "Logarithm base 10", 32),
      sciKey("π", "Pi", () => insertConstant("π"), 38),
      sciKey("e", "Euler's number", () => insertConstant("e"), 34),
      sciKey("Ans", "Last answer", () => insertConstant("Ans"), 30),
    ],
    [
      sciKey("x²", "Square", () => inputPower("^2"), 34),
      sciKey("xʸ", "Power", () => inputPower("^"), 34),
      sciKey("√", "Square root", inputRoot, 38),
      sciKey("x!", "Factorial", inputFactorial, 32),
    ],
    [
      sciKey(
        "123",
        "Back to number pad",
        () => {
          buzz();
          setCharmSci(false);
        },
        30,
        "skey skey-half",
      ),
      fnKey("∛", "Cube root", 38),
      symbol("( )", "Parentheses", 32, inputParen),
      {
        label: copied ? "Copied" : "Copy",
        aria: copied ? "Copied" : "Copy result",
        cls: "skey skey-eq",
        size: copied ? 22 : 26,
        act: () => void copyResult(),
      },
    ],
  ];

  const calcScreen = (
    <div style={{ position: "absolute", inset: 0 }}>
      {/* Formula row */}
      <button
        type="button"
        aria-label="Open history"
        className="icon-btn"
        style={{
          position: "absolute",
          left: 61,
          top: 75,
          width: ICON_FORMULA,
          height: ICON_FORMULA,
        }}
        {...press(() => {
          buzz();
          setView("history");
        })}
      >
        <History size={30} />
      </button>
      <div
        ref={formulaBoxRef}
        role="textbox"
        tabIndex={0}
        aria-label={`Display: ${formulaText}, cursor at position ${clampedCaret} of ${expr.length}`}
        aria-live="polite"
        className="formula-display"
        style={{
          position: "absolute",
          left: 121,
          top: 29,
          width: 228,
          height: 102,
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "flex-end",
          paddingBottom: 6,
          boxSizing: "border-box",
          fontSize: formulaSize,
          fontWeight: 400,
          color: error ? "#E5484D" : "#e1e6ef",
          fontVariantNumeric: "tabular-nums",
          whiteSpace: "nowrap",
          overflow: "hidden",
          cursor: "text",
          touchAction: "none",
        }}
        onPointerDown={formulaPointerDown}
        onPointerMove={formulaPointerMove}
        onPointerUp={formulaPointerUp}
        onPointerCancel={formulaPointerUp}
      >
        <div
          ref={formulaWrapRef}
          className="formula-wrap"
          style={{
            position: "relative",
            whiteSpace: "nowrap",
            flexShrink: 0,
            marginRight: 7,
            lineHeight: 1.15,
            transition: caretDragging ? "none" : undefined,
          }}
        >
          {formulaText.split("").map((ch, i) => (
            <span
              key={i}
              ref={(el) => {
                charRefs.current[i] = el;
              }}
              style={{ display: "inline-block" }}
            >
              {ch}
            </span>
          ))}
          <span
            key={`${clampedCaret}-${expr}-${caretDragging ? "drag" : "idle"}`}
            ref={caretRef}
            aria-hidden="true"
            className="formula-caret"
            style={{
              position: "absolute",
              top: "50%",
              left: 0,
              width: 3,
              height: Math.round(formulaSize * 0.95),
              borderRadius: 2,
              background: ACCENT,
              transform: "translateY(-50%)",
              visibility: error ? "hidden" : "visible",
              animation: caretDragging ? "none" : undefined,
              pointerEvents: "none",
            }}
          />
        </div>
      </div>
      <button
        type="button"
        aria-label="Backspace"
        className="icon-btn"
        style={{
          position: "absolute",
          left: 361,
          top: 75,
          width: ICON_FORMULA,
          height: ICON_FORMULA,
          color: ACCENT,
        }}
        {...press(backspace)}
      >
        <Delete size={30} />
      </button>

      {divider(141)}

      {/* Keypad: 4 x 5 pills, Samsung geometry at 2x */}
      <div
        style={{
          position: "absolute",
          left: 53,
          top: KEYPAD_TOP,
          display: "grid",
          gridTemplateColumns: "repeat(4, 73px)",
          columnGap: 29,
          rowGap: ROW_GAP,
        }}
      >
        {(charmSci ? charmSciRows : keyRows).flatMap((row, r) =>
          row.map((key, c) =>
            key === null ? (
              <div key={`${r}-${c}`} style={{ width: 73, height: KEY_HEIGHT }} />
            ) : (
              <button
                key={`${r}-${c}`}
                type="button"
                aria-label={key.aria}
                aria-expanded={key.expanded}
                className={key.cls}
                style={{
                  width: 73,
                  height: KEY_HEIGHT,
                  fontSize: key.size,
                  fontWeight: 400,
                  lineHeight: 1,
                }}
                {...press(key.act)}
              >
                {key.label}
              </button>
            ),
          ),
        )}
      </div>

      {/* Assist drawer backdrop: dims the keypad as the panel rises;
          tapping it, or dragging it down, closes the drawer. */}
      <div
        aria-hidden="true"
        className={
          drawerDragging ? "assist-backdrop dragging" : "assist-backdrop"
        }
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 9,
          background: "#000000",
          opacity: drawerProgress * 0.45,
          pointerEvents: drawerProgress > 0.02 ? "auto" : "none",
          touchAction: "none",
        }}
        {...drawerDragHandlers("close")}
      />

      {/* Assist drawer panel: always mounted, translated by progress.
          Closed, only the peek strip with the grab bar shows below the
          keypad; pulling it up reveals Tips and Units with the bar
          riding the panel's top edge. */}
      <div
        role="dialog"
        aria-label="Tips and Units"
        className={drawerDragging ? "assist-drawer dragging" : "assist-drawer"}
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: DRAWER_HEIGHT,
          zIndex: 10,
          background: "#101418",
          borderRadius: "36px 36px 0 0",
          boxShadow: `0 -12px 32px rgba(0,0,0,${0.55 * drawerProgress})`,
          transform: `translateY(${(1 - drawerProgress) * DRAWER_TRAVEL}px)`,
          touchAction: "none",
          boxSizing: "border-box",
        }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          drawerPointerDown(
            e,
            drawerProgressRef.current < 0.5 ? "toggle" : "none",
          );
        }}
        onPointerMove={drawerPointerMove}
        onPointerUp={(e) => drawerPointerUp(e)}
        onPointerCancel={(e) => drawerPointerUp(e, true)}
      >
        <button
          type="button"
          aria-label={
            drawerProgress >= 0.5
              ? "Tips and Units drawer, pull down to close"
              : "Open Tips and Units"
          }
          aria-expanded={drawerProgress >= 0.5}
          style={{
            position: "absolute",
            left: 152,
            right: 152,
            top: 0,
            height: DRAWER_PEEK,
            border: "none",
            background: "transparent",
            cursor: "grab",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 0,
            minHeight: 0,
            touchAction: "none",
            zIndex: 2,
          }}
          {...drawerDragHandlers("toggle")}
          onClick={(e) => {
            // Keyboard activation only; pointer taps toggle on release.
            if (e.detail === 0) {
              buzz();
              updateDrawerProgress(drawerProgressRef.current >= 0.5 ? 0 : 1);
            }
          }}
        >
          <span
            aria-hidden="true"
            style={{
              width: 84 - drawerProgress * 16,
              height: 7,
              borderRadius: 999,
              background: drawerProgress >= 0.5 ? "#a6abb4" : "#70767e",
            }}
          />
        </button>
        <div
          aria-hidden={drawerProgress < 0.05}
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "center",
            gap: 56,
            paddingTop: 44,
            visibility: drawerProgress > 0.02 ? "visible" : "hidden",
            pointerEvents:
              drawerProgress > 0.85 && !drawerDragging ? "auto" : "none",
          }}
        >
          {(
            [
              { label: "Tips", icon: <Percent size={52} />, act: openTips },
              {
                label: "Units",
                icon: <ArrowLeftRight size={52} />,
                act: openUnits,
              },
            ] as const
          ).map((item) => (
            <div
              key={item.label}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 10,
              }}
            >
              <button
                type="button"
                aria-label={item.label}
                tabIndex={drawerProgress > 0.85 ? 0 : -1}
                className="drawer-btn"
                style={{ width: 116, height: 116 }}
                {...press(item.act)}
              >
                {item.icon}
              </button>
              <span style={{ fontSize: 29, color: "#e1e6ef" }}>
                {item.label}
              </span>
            </div>
          ))}
        </div>
        <button
          type="button"
          aria-label="Close Tips and Units"
          aria-hidden={drawerProgress < 0.05}
          tabIndex={drawerProgress > 0.85 ? 0 : -1}
          className="icon-btn"
          style={{
            position: "absolute",
            right: 50,
            top: 10,
            width: ICON_IN_VIEW,
            height: ICON_IN_VIEW,
            zIndex: 3,
            opacity: Math.min(1, Math.max(0, (drawerProgress - 0.25) / 0.5)),
            visibility: drawerProgress > 0.25 ? "visible" : "hidden",
            pointerEvents:
              drawerProgress > 0.85 && !drawerDragging ? "auto" : "none",
          }}
          {...press(() => {
            buzz();
            updateDrawerProgress(0);
          })}
        >
          <X size={26} />
        </button>
      </div>
    </div>
  );

  /* ----- history screen ----- */

  const historyScreen = (
    <div style={{ position: "absolute", inset: 0 }}>
      <div
        className="hist-scroll"
        style={{
          position: "absolute",
          inset: 0,
          overflowY: "auto",
          padding: "96px 54px 150px",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          gap: 18,
        }}
      >
        {history.isPending ? (
          <p style={{ color: GREY, fontSize: 20, textAlign: "center" }}>
            Loading…
          </p>
        ) : history.error ? (
          <p style={{ color: GREY, fontSize: 20, textAlign: "center" }}>
            History could not load.
          </p>
        ) : (history.data?.items.length ?? 0) === 0 ? (
          <p style={{ color: GREY, fontSize: 20, textAlign: "center" }}>
            No calculations yet
          </p>
        ) : (
          history.data?.items.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Recall ${item.expression} equals ${item.result}`}
              className="row-btn"
              style={{
                borderRadius: 20,
                padding: "8px 10px",
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
                gap: 2,
              }}
              {...press(() => recall(item))}
            >
              <span
                style={{
                  fontSize: 24,
                  color: "#e1e6ef",
                  fontVariantNumeric: "tabular-nums",
                  maxWidth: "100%",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {groupFormula(item.expression)}
              </span>
              <span
                style={{
                  fontSize: 28,
                  color: ACCENT,
                  fontVariantNumeric: "tabular-nums",
                  maxWidth: "100%",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                ={groupDisplay(item.result)}
              </span>
            </button>
          ))
        )}
      </div>
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          left: 54,
          right: 54,
          bottom: 96,
          height: 36,
          background: "linear-gradient(to bottom, transparent, #000000)",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 40,
          display: "flex",
          justifyContent: "center",
          gap: 14,
        }}
      >
        {(history.data?.items.length ?? 0) > 0 && (
          <button
            type="button"
            aria-label="Clear history"
            className="pill-btn"
            style={{ height: PILL_HEIGHT, padding: "0 30px", fontSize: 19, fontWeight: 600 }}
            {...press(() => {
              buzz();
              clearHistory.mutate();
            })}
          >
            Clear
          </button>
        )}
        <button
          type="button"
          aria-label="Close history"
          className="pill-btn"
          style={{ height: PILL_HEIGHT, padding: "0 30px", fontSize: 19, fontWeight: 600 }}
          {...press(() => {
            buzz();
            setView("calc");
          })}
        >
          <X size={24} />
          Close
        </button>
      </div>
    </div>
  );

  /* ----- tips screen ----- */

  const priceNum = parseFloat(tipPrice) || 0;
  const tipAmount = Math.round(priceNum * tipPct) / 100;
  const tipTotal = Math.round((priceNum + tipAmount) * 100) / 100;
  const tipEach = Math.round((tipTotal / split) * 100) / 100;
  const money = (n: number) => `$${groupDisplay(n.toFixed(2))}`;

  const stepper = (
    label: string,
    icon: React.ReactNode,
    value: string,
    dec: () => void,
    inc: () => void,
    decDisabled: boolean,
    incDisabled: boolean,
  ) => (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 2,
      }}
    >
      <span style={{ color: ACCENT, display: "flex" }}>{icon}</span>
      <span style={{ fontSize: 16, lineHeight: "20px", color: GREY }}>
        {label}
      </span>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          className="icon-btn"
          disabled={decDisabled}
          style={{
            width: ICON_IN_VIEW,
            height: ICON_IN_VIEW,
            opacity: decDisabled ? 0.35 : 1,
          }}
          {...press(dec)}
        >
          <Minus size={26} />
        </button>
        <span
          aria-label={`${label}: ${value}`}
          style={{
            fontSize: 32,
            color: "#e1e6ef",
            minWidth: 60,
            textAlign: "center",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {value}
        </span>
        <button
          type="button"
          aria-label={`Increase ${label}`}
          className="icon-btn"
          disabled={incDisabled}
          style={{
            width: ICON_IN_VIEW,
            height: ICON_IN_VIEW,
            opacity: incDisabled ? 0.35 : 1,
          }}
          {...press(inc)}
        >
          <Plus size={26} />
        </button>
      </div>
    </div>
  );

  const tipsScreen = (
    <div style={{ position: "absolute", inset: 0 }}>
      {backPill("Back to calculator", () => {
        buzz();
        setView("calc");
      })}
      {screenTitle("Tips")}
      <button
        type="button"
        aria-label="Enter price"
        className="row-btn"
        style={{
          position: "absolute",
          left: 64,
          right: 64,
          top: TIPS_PRICE_TOP,
          height: TIPS_PRICE_HEIGHT,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 6px",
          borderRadius: 16,
        }}
        {...press(() => openNumpad("tip"))}
      >
        <span
          style={{
            fontSize: 40,
            fontVariantNumeric: "tabular-nums",
            color: tipPrice ? "#e1e6ef" : HINT,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {tipPrice ? money(priceNum) : "Enter price"}
        </span>
      </button>
      {tipPrice !== "" && (
        <button
          type="button"
          aria-label="Clear price"
          className="icon-btn"
          style={{
            position: "absolute",
            right: 64,
            top: 120,
            width: ICON_IN_VIEW,
            height: ICON_IN_VIEW,
            color: GREY,
          }}
          {...press(() => {
            buzz();
            setTipPrice("");
          })}
        >
          <X size={26} />
        </button>
      )}
      {divider(TIPS_PRICE_TOP + TIPS_PRICE_HEIGHT + ROW_GAP / 2)}
      <div
        style={{
          position: "absolute",
          left: 48,
          right: 48,
          top: TIPS_STEPPER_TOP,
          height: TIPS_STEPPER_HEIGHT,
          display: "flex",
          gap: 8,
        }}
      >
        {stepper(
          "Tip percent",
          <Percent size={24} />,
          `${tipPct}%`,
          () => {
            buzz();
            setTipPct((p) => Math.max(0, p - 1));
          },
          () => {
            buzz();
            setTipPct((p) => Math.min(100, p + 1));
          },
          tipPct <= 0,
          tipPct >= 100,
        )}
        {stepper(
          "People",
          <Users size={24} />,
          String(split),
          () => {
            buzz();
            setSplit((s) => Math.max(1, s - 1));
          },
          () => {
            buzz();
            setSplit((s) => Math.min(20, s + 1));
          },
          split <= 1,
          split >= 20,
        )}
      </div>
      <div
        style={{
          position: "absolute",
          left: 48,
          right: 48,
          top: TIPS_SHELF_TOP,
          background: "#21262d",
          borderRadius: 28,
          padding: "12px 20px 10px",
          boxSizing: "border-box",
        }}
      >
        <div style={{ display: "flex" }}>
          {[
            { label: "Tip amount", value: money(tipAmount) },
            { label: "Each", value: money(tipEach) },
          ].map((r) => (
            <div
              key={r.label}
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 2,
              }}
            >
              <span
                style={{ fontSize: 16, lineHeight: "20px", color: GREY }}
              >
                {r.label}
              </span>
              <span
                style={{
                  fontSize: 24,
                  lineHeight: "30px",
                  color: "#e1e6ef",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {r.value}
              </span>
            </div>
          ))}
        </div>
        <div
          style={{
            marginTop: 6,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <span
            aria-label={`Total: ${money(tipTotal)}`}
            style={{
              fontSize: 32,
              fontWeight: 600,
              color: "#e1e6ef",
              fontVariantNumeric: "tabular-nums",
              lineHeight: 1.1,
            }}
          >
            {money(tipTotal)}
          </span>
          <span style={{ fontSize: 16, lineHeight: "20px", color: GREY }}>
            Total
          </span>
        </div>
      </div>
    </div>
  );

  /* ----- units screens ----- */

  const category = CATEGORIES[catIdx] ?? CATEGORIES[0];
  const fromUnit = category?.units[fromIdx] ?? category?.units[0];
  const toUnit = category?.units[toIdx] ?? category?.units[0];
  const unitNum = parseFloat(unitValue) || 0;
  const converted =
    category && fromUnit && toUnit
      ? convertValue(category.name, unitNum, fromUnit, toUnit)
      : 0;

  const unitsScreen = (
    <div style={{ position: "absolute", inset: 0 }}>
      {backPill("Back to calculator", () => {
        buzz();
        setView("calc");
      })}
      {screenTitle("Units")}
      <div
        className="hist-scroll"
        style={{
          position: "absolute",
          left: 64,
          right: 64,
          top: 132,
          bottom: 44,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {CATEGORIES.map((cat, i) => (
          <button
            key={cat.name}
            type="button"
            aria-label={cat.name}
            className="row-btn"
            style={{
              height: 60,
              flexShrink: 0,
              fontSize: 26,
              padding: "0 14px",
              borderRadius: 16,
              borderBottom: "1px solid rgba(255,255,255,0.08)",
            }}
            {...press(() => openCategory(i))}
          >
            {cat.name}
          </button>
        ))}
      </div>
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          left: 64,
          right: 64,
          bottom: 44,
          height: 40,
          background: "linear-gradient(to bottom, transparent, #000000)",
          pointerEvents: "none",
        }}
      />
    </div>
  );

  const unitBlock = (
    side: "from" | "to",
    unit: UnitDef | undefined,
    valueText: string,
    editable: boolean,
  ) => (
    <div
      style={{
        position: "absolute",
        left: 64,
        right: 64,
        top: side === "from" ? 150 : 272,
      }}
    >
      <button
        type="button"
        aria-label={`Choose ${side} unit, currently ${unit?.name ?? ""}`}
        className="row-btn"
        style={{
          height: 52,
          fontSize: 22,
          color: ACCENT,
          padding: "0 6px",
          borderRadius: 14,
        }}
        {...press(() => {
          buzz();
          setPickerSide(side);
          setView("picker");
        })}
      >
        {unit?.name}
      </button>
      <button
        type="button"
        aria-label={
          editable
            ? `Enter value, currently ${valueText} ${unit?.abbr ?? ""}`
            : `Converted value ${valueText} ${unit?.abbr ?? ""}`
        }
        className="row-btn"
        style={{
          width: "100%",
          height: 64,
          display: "flex",
          alignItems: "baseline",
          gap: 12,
          padding: "0 6px",
          borderRadius: 16,
        }}
        {...press(() => {
          if (editable) openNumpad("unit");
        })}
      >
        <span
          style={{
            fontSize: 42,
            color: "#e1e6ef",
            fontVariantNumeric: "tabular-nums",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {valueText}
        </span>
        <span style={{ fontSize: 24, color: GREY }}>{unit?.abbr}</span>
      </button>
    </div>
  );

  const convertScreen = (
    <div style={{ position: "absolute", inset: 0 }}>
      {backPill("Back to unit categories", () => {
        buzz();
        setView("units");
      })}
      {screenTitle(category?.name ?? "")}
      {unitBlock("from", fromUnit, groupDisplay(unitValue || "0"), true)}
      {divider(262)}
      {unitBlock("to", toUnit, formatConverted(converted), false)}
      <button
        type="button"
        aria-label="Swap units"
        className="icon-btn"
        style={{
          position: "absolute",
          right: 64,
          top: 236,
          width: ICON_IN_VIEW,
          height: ICON_IN_VIEW,
          color: ACCENT,
          background: KEY_BG,
        }}
        {...press(() => {
          buzz();
          setFromIdx(toIdx);
          setToIdx(fromIdx);
          setUnitValue(formatResult(converted));
        })}
      >
        <ArrowLeftRight size={26} />
      </button>
    </div>
  );

  const pickerScreen = (
    <div style={{ position: "absolute", inset: 0 }}>
      {backPill("Back to converter", () => {
        buzz();
        setView("convert");
      })}
      {screenTitle(category?.name ?? "")}
      <div
        className="hist-scroll"
        style={{
          position: "absolute",
          left: 64,
          right: 64,
          top: 132,
          bottom: 44,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {category?.units.map((unit, i) => {
          const selected =
            pickerSide === "from" ? i === fromIdx : i === toIdx;
          return (
            <button
              key={unit.abbr}
              type="button"
              aria-label={`${unit.name} (${unit.abbr})`}
              aria-pressed={selected}
              className="row-btn"
              style={{
                height: 60,
                flexShrink: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0 14px",
                borderRadius: 16,
                borderBottom: "1px solid rgba(255,255,255,0.08)",
                color: selected ? ACCENT : "#e1e6ef",
              }}
              {...press(() => {
                buzz();
                if (pickerSide === "from") setFromIdx(i);
                else setToIdx(i);
                setView("convert");
              })}
            >
              <span style={{ fontSize: 24 }}>{unit.name}</span>
              <span style={{ fontSize: 20, color: selected ? ACCENT : GREY }}>
                {unit.abbr}
              </span>
            </button>
          );
        })}
      </div>
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          left: 64,
          right: 64,
          bottom: 44,
          height: 40,
          background: "linear-gradient(to bottom, transparent, #000000)",
          pointerEvents: "none",
        }}
      />
    </div>
  );

  /* ----- number entry pad (tips price / unit value) ----- */

  const padDigit = (d: string) => {
    buzz();
    setNumpad((p) => {
      if (p.value.replace(/[-.]/g, "").length >= 12) return p;
      const value =
        p.value === "0" ? d : p.value === "-0" ? `-${d}` : p.value + d;
      return { ...p, value };
    });
  };
  const padDot = () => {
    buzz();
    setNumpad((p) =>
      p.value.includes(".")
        ? p
        : { ...p, value: p.value === "" || p.value === "-" ? `${p.value}0.` : `${p.value}.` },
    );
  };
  const padBackspace = () => {
    buzz();
    setNumpad((p) => ({ ...p, value: p.value.slice(0, -1) }));
  };
  const padClear = () => {
    buzz();
    setNumpad((p) => ({ ...p, value: "" }));
  };
  const padSign = () => {
    buzz();
    setNumpad((p) => ({
      ...p,
      value: p.value.startsWith("-") ? p.value.slice(1) : `-${p.value}`,
    }));
  };

  interface PadKey {
    label: React.ReactNode;
    aria: string;
    cls: string;
    size: number;
    act: () => void;
  }
  const padNum = (d: string): PadKey => ({
    label: d,
    aria: d,
    cls: "skey",
    size: 40,
    act: () => padDigit(d),
  });
  const padRows: (PadKey | null)[][] = [
    [
      padNum("7"),
      padNum("8"),
      padNum("9"),
      { label: "C", aria: "Clear", cls: "skey skey-clear", size: 41, act: padClear },
    ],
    [
      padNum("4"),
      padNum("5"),
      padNum("6"),
      numpad.allowSign
        ? {
            label: "+/-",
            aria: "Change sign",
            cls: "skey skey-op",
            size: 30,
            act: padSign,
          }
        : null,
    ],
    [
      padNum("1"),
      padNum("2"),
      padNum("3"),
      {
        label: <Check size={34} />,
        aria: "Enter",
        cls: "skey skey-eq",
        size: 40,
        act: numpadDone,
      },
    ],
    [
      null,
      padNum("0"),
      { label: ".", aria: "Decimal point", cls: "skey", size: 40, act: padDot },
      null,
    ],
  ];

  const numpadScreen = (
    <div style={{ position: "absolute", inset: 0 }}>
      <button
        type="button"
        aria-label="Cancel entry"
        className="icon-btn"
        style={{
          position: "absolute",
          left: 61,
          top: 75,
          width: ICON_FORMULA,
          height: ICON_FORMULA,
        }}
        {...press(() => {
          buzz();
          setView(numpad.target === "tip" ? "tips" : "convert");
        })}
      >
        <X size={30} />
      </button>
      <div
        aria-label={`Entered value: ${numpad.value || "0"}`}
        aria-live="polite"
        style={{
          position: "absolute",
          left: 121,
          top: 29,
          width: 228,
          height: 102,
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "flex-end",
          paddingBottom: 6,
          boxSizing: "border-box",
          fontSize: numpad.value.length <= 9 ? 38 : 28,
          color: "#e1e6ef",
          fontVariantNumeric: "tabular-nums",
          whiteSpace: "nowrap",
          overflow: "hidden",
        }}
      >
        {groupDisplay(numpad.value || "0")}
        <span
          aria-hidden="true"
          style={{
            width: 3,
            height: 36,
            background: ACCENT,
            marginLeft: 4,
            flexShrink: 0,
          }}
        />
      </div>
      <button
        type="button"
        aria-label="Backspace"
        className="icon-btn"
        style={{
          position: "absolute",
          left: 361,
          top: 75,
          width: ICON_FORMULA,
          height: ICON_FORMULA,
          color: ACCENT,
        }}
        {...press(padBackspace)}
      >
        <Delete size={30} />
      </button>
      {divider(141)}
      <div
        style={{
          position: "absolute",
          left: 53,
          top: 177,
          display: "grid",
          gridTemplateColumns: "repeat(4, 73px)",
          columnGap: 29,
          rowGap: ROW_GAP,
        }}
      >
        {padRows.flatMap((row, r) =>
          row.map((key, c) =>
            key === null ? (
              <div key={`${r}-${c}`} style={{ width: 73, height: KEY_HEIGHT }} />
            ) : (
              <button
                key={`${r}-${c}`}
                type="button"
                aria-label={key.aria}
                className={key.cls}
                style={{
                  width: 73,
                  height: KEY_HEIGHT,
                  fontSize: key.size,
                  fontWeight: 400,
                  lineHeight: 1,
                }}
                {...press(key.act)}
              >
                {key.label}
              </button>
            ),
          ),
        )}
      </div>
    </div>
  );

  /* ----- fluid shell: Compact through Extra-large -----
     Above the Charm breakpoint the same calculator, history, tips,
     and units run in a fluid shell. Compact and Medium are a single
     column with a bottom navigation bar; Expanded is a true 50/50
     dual pane, the left pane keeping the phone layout with its
     bottom navigation bar and the right pane carrying the context
     at full height, with no rail; Large is dual pane with a
     standard expanded rail; Extra-large adds a third pane,
     splitting the context into History and Tools because both have
     real content. The assist drawer is a Charm pattern only;
     navigation replaces it here. */

  type Section = "calc" | "history" | "tips" | "units";
  const section: Section =
    view === "calc"
      ? "calc"
      : view === "history"
        ? "history"
        : view === "tips" || (view === "numpad" && numpad.target === "tip")
          ? "tips"
          : "units";
  const goSection = (s: Section) => {
    if (s === "calc") {
      buzz();
      setView("calc");
    } else if (s === "history") {
      buzz();
      setView("history");
    } else if (s === "tips") openTips();
    else openUnits();
  };
  const navItems: { id: Section; label: string; icon: React.ReactNode }[] = [
    { id: "calc", label: "Calculator", icon: <CalculatorIcon size={24} /> },
    { id: "history", label: "History", icon: <History size={24} /> },
    { id: "tips", label: "Tips", icon: <Percent size={24} /> },
    { id: "units", label: "Units", icon: <ArrowLeftRight size={24} /> },
  ];

  const previewValue =
    !error &&
    !justEvaluated &&
    expr.length > 1 &&
    (/[+−×÷%^!√π(]|sin|cos|tan|ln|log|Ans|∛/.test(expr.slice(1)) ||
      /^(sin|cos|tan|ln|log|√|∛)/.test(expr))
      ? evaluate(autoClose(expr), angleMode, ansValue)
      : null;

  const fluidHeader = (
    title: string,
    back?: { label: string; go: () => void },
    trailing?: React.ReactNode,
  ) => (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        minHeight: 52,
        flexShrink: 0,
      }}
    >
      {back && (
        <button
          type="button"
          aria-label={back.label}
          className="pill-btn"
          style={{ height: 44, padding: "0 16px", fontSize: 15, fontWeight: 600 }}
          {...press(back.go)}
        >
          <ChevronLeft size={20} />
          Back
        </button>
      )}
      <h2
        style={{
          margin: 0,
          fontSize: 22,
          fontWeight: 600,
          color: "#e1e6ef",
          flex: 1,
          minWidth: 0,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {title}
      </h2>
      {trailing}
    </div>
  );

  const fluidPaneStyle: CSSProperties = {
    height: "100%",
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    gap: 12,
    padding: "20px 20px 16px",
    width: "100%",
    margin: "0 auto",
  };

  /* Fluid calculator: same formula, caret, and keys as the Charm
     stage, sized to the pane, with a live preview line. */
  const fluidFormulaSize =
    formulaText.length <= 9
      ? shortShell
        ? 40
        : 56
      : formulaText.length <= 12
        ? shortShell
          ? 34
          : 44
        : formulaText.length <= 16
          ? 32
          : 25;
  const fluidCalc = (
    <div
      style={{
        ...fluidPaneStyle,
        maxWidth: isDual ? 500 : layout.bp === "medium" ? 580 : 540,
        padding: shortShell ? "12px 16px" : "20px 20px 16px",
      }}
    >
      <div
        ref={formulaBoxRef}
        role="textbox"
        tabIndex={0}
        aria-label={`Display: ${formulaText}, cursor at position ${clampedCaret} of ${expr.length}`}
        aria-live="polite"
        className="formula-display"
        style={{
          height: shortShell ? 64 : 104,
          flexShrink: 0,
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "flex-end",
          padding: "0 16px 6px",
          boxSizing: "border-box",
          fontSize: fluidFormulaSize,
          fontWeight: 400,
          color: error ? "#E5484D" : "#e1e6ef",
          fontVariantNumeric: "tabular-nums",
          whiteSpace: "nowrap",
          overflow: "hidden",
          cursor: "text",
          touchAction: "none",
        }}
        onPointerDown={formulaPointerDown}
        onPointerMove={formulaPointerMove}
        onPointerUp={formulaPointerUp}
        onPointerCancel={formulaPointerUp}
      >
        <div
          ref={formulaWrapRef}
          className="formula-wrap"
          style={{
            position: "relative",
            whiteSpace: "nowrap",
            flexShrink: 0,
            marginRight: 7,
            lineHeight: 1.15,
            transition: caretDragging ? "none" : undefined,
          }}
        >
          {formulaText.split("").map((ch, i) => (
            <span
              key={i}
              ref={(el) => {
                charRefs.current[i] = el;
              }}
              style={{ display: "inline-block" }}
            >
              {ch}
            </span>
          ))}
          <span
            key={`${clampedCaret}-${expr}-${caretDragging ? "drag" : "idle"}`}
            ref={caretRef}
            aria-hidden="true"
            className="formula-caret"
            style={{
              position: "absolute",
              top: "50%",
              left: 0,
              width: 3,
              height: Math.round(fluidFormulaSize * 0.95),
              borderRadius: 2,
              background: ACCENT,
              transform: "translateY(-50%)",
              visibility: error ? "hidden" : "visible",
              animation: caretDragging ? "none" : undefined,
              pointerEvents: "none",
            }}
          />
        </div>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          minHeight: 48,
          flexShrink: 0,
        }}
      >
        {isDual ? (
          <span style={{ width: 48, flexShrink: 0 }} />
        ) : (
          <button
            type="button"
            aria-label="Open history"
            className="icon-btn"
            style={{ width: 48, height: 48, flexShrink: 0 }}
            {...press(() => goSection("history"))}
          >
            <History size={24} />
          </button>
        )}
        <div
          aria-live="polite"
          style={{
            flex: 1,
            textAlign: "right",
            fontSize: 20,
            color: GREY,
            fontVariantNumeric: "tabular-nums",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            paddingRight: 16,
          }}
        >
          {copied
            ? "Copied"
            : previewValue !== null
              ? `= ${groupDisplay(formatResult(previewValue))}`
              : ""}
        </div>
        <button
          type="button"
          aria-label="Backspace"
          className="icon-btn"
          style={{ width: 48, height: 48, flexShrink: 0, color: ACCENT }}
          {...press(backspace)}
        >
          <Delete size={24} />
        </button>
      </div>
      <div
        style={{
          height: 1,
          background: "rgba(255,255,255,0.15)",
          flexShrink: 0,
        }}
      />
      {sciOpen && (
        <div
          role="group"
          aria-label="Scientific panel"
          style={{
            flexShrink: 0,
            background: "#101418",
            borderRadius: 20,
            padding: 10,
            display: "grid",
            gridTemplateColumns: "repeat(6, 1fr)",
            gap: 8,
          }}
        >
          {fluidSciKeys.map((key) => (
            <button
              key={key.aria}
              type="button"
              aria-label={key.aria}
              className={key.cls}
              style={{
                height: shortShell ? 38 : 46,
                fontSize: Math.round(key.size * 0.62),
                fontWeight: 400,
                lineHeight: 1,
                minWidth: 0,
              }}
              {...press(key.act)}
            >
              {key.label}
            </button>
          ))}
        </div>
      )}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          maxHeight: shortShell ? undefined : 560,
          marginTop: "auto",
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gridTemplateRows: "repeat(5, 1fr)",
          gap: 10,
        }}
      >
        {keyRows.flatMap((row, r) =>
          row.map((key, c) =>
            key === null ? (
              <div key={`${r}-${c}`} />
            ) : (
              <button
                key={`${r}-${c}`}
                type="button"
                aria-label={key.aria}
                aria-expanded={key.expanded}
                className={key.cls}
                style={{
                  fontSize: Math.round(key.size * 0.8),
                  fontWeight: 400,
                  lineHeight: 1,
                  minHeight: 48,
                }}
                {...press(key.act)}
              >
                {key.label}
              </button>
            ),
          ),
        )}
      </div>
    </div>
  );

  const fluidHistory = (embedded: boolean) => (
    <div
      style={{
        ...fluidPaneStyle,
        maxWidth: embedded ? undefined : 640,
      }}
    >
      {fluidHeader(
        "History",
        undefined,
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {/* Refresh lives in the header (app bar) per the fleet
              rule, never only in a menu: it refetches the saved
              history and spins while the fetch runs. */}
          <button
            type="button"
            aria-label="Refresh"
            title="Refresh"
            className="icon-btn"
            disabled={history.isFetching}
            style={{
              width: 44,
              height: 44,
              color: ACCENT,
              opacity: history.isFetching ? 0.5 : 1,
            }}
            {...press(() => {
              buzz();
              void history.refetch();
            })}
          >
            <span
              className={history.isFetching ? "refresh-spin" : undefined}
              style={{ display: "flex" }}
            >
              <RefreshIcon size={22} />
            </span>
          </button>
          {(history.data?.items.length ?? 0) > 0 && (
            <button
              type="button"
              aria-label="Clear history"
              className="pill-btn"
              style={{ height: 44, padding: "0 18px", fontSize: 15, fontWeight: 600 }}
              {...press(() => {
                buzz();
                clearHistory.mutate();
              })}
            >
              Clear
            </button>
          )}
        </div>,
      )}
      <div
        className="hist-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: 6,
          paddingBottom: 12,
        }}
      >
        {history.isPending ? (
          <p style={{ color: GREY, fontSize: 16, textAlign: "center", paddingTop: 40 }}>
            Loading…
          </p>
        ) : history.error ? (
          <p style={{ color: GREY, fontSize: 16, textAlign: "center", paddingTop: 40 }}>
            History could not load.
          </p>
        ) : (history.data?.items.length ?? 0) === 0 ? (
          <p style={{ color: GREY, fontSize: 16, textAlign: "center", paddingTop: 40 }}>
            No calculations yet. Results you finish with equals land here.
          </p>
        ) : (
          history.data?.items.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Recall ${item.expression} equals ${item.result}`}
              className="row-btn"
              style={{
                borderRadius: 16,
                padding: "10px 12px",
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
                gap: 2,
                flexShrink: 0,
              }}
              {...press(() => recall(item))}
            >
              <span
                style={{
                  fontSize: 18,
                  color: "#e1e6ef",
                  fontVariantNumeric: "tabular-nums",
                  maxWidth: "100%",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {groupFormula(item.expression)}
              </span>
              <span
                style={{
                  fontSize: 24,
                  color: ACCENT,
                  fontVariantNumeric: "tabular-nums",
                  maxWidth: "100%",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                ={groupDisplay(item.result)}
              </span>
            </button>
          ))
        )}
      </div>
    </div>
  );

  const fluidStepper = (
    label: string,
    icon: React.ReactNode,
    value: string,
    dec: () => void,
    inc: () => void,
    decDisabled: boolean,
    incDisabled: boolean,
  ) => (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 4,
      }}
    >
      <span style={{ color: ACCENT, display: "flex" }}>{icon}</span>
      <span style={{ fontSize: 14, color: GREY }}>{label}</span>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          className="icon-btn"
          disabled={decDisabled}
          style={{ width: 44, height: 44, opacity: decDisabled ? 0.35 : 1 }}
          {...press(dec)}
        >
          <Minus size={22} />
        </button>
        <span
          aria-label={`${label}: ${value}`}
          style={{
            fontSize: 26,
            color: "#e1e6ef",
            minWidth: 54,
            textAlign: "center",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {value}
        </span>
        <button
          type="button"
          aria-label={`Increase ${label}`}
          className="icon-btn"
          disabled={incDisabled}
          style={{ width: 44, height: 44, opacity: incDisabled ? 0.35 : 1 }}
          {...press(inc)}
        >
          <Plus size={22} />
        </button>
      </div>
    </div>
  );

  const fluidTips = (embedded: boolean) => (
    <div
      className="hist-scroll"
      style={{
        ...fluidPaneStyle,
        maxWidth: embedded ? undefined : 640,
        overflowY: "auto",
      }}
    >
      {fluidHeader("Tips")}
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <button
          type="button"
          aria-label="Enter price"
          className="row-btn"
          style={{
            flex: 1,
            minWidth: 0,
            height: 72,
            display: "flex",
            alignItems: "center",
            padding: "0 12px",
            borderRadius: 16,
            background: KEY_BG,
          }}
          {...press(() => openNumpad("tip"))}
        >
          <span
            style={{
              fontSize: 36,
              fontVariantNumeric: "tabular-nums",
              color: tipPrice ? "#e1e6ef" : HINT,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {tipPrice ? money(priceNum) : "Enter price"}
          </span>
        </button>
        {tipPrice !== "" && (
          <button
            type="button"
            aria-label="Clear price"
            className="icon-btn"
            style={{ width: 48, height: 48, color: GREY, flexShrink: 0 }}
            {...press(() => {
              buzz();
              setTipPrice("");
            })}
          >
            <X size={24} />
          </button>
        )}
      </div>
      <div style={{ display: "flex", gap: 8 }} role="group" aria-label="Tip presets">
        {[15, 18, 20, 25].map((pct) => (
          <button
            key={pct}
            type="button"
            aria-label={`Tip ${pct} percent`}
            aria-pressed={tipPct === pct}
            className="pill-btn"
            style={{
              flex: 1,
              height: 44,
              fontSize: 16,
              fontWeight: 600,
              background: tipPct === pct ? ACCENT : "#1b2026",
              color: tipPct === pct ? "#25425d" : "#e1e6ef",
            }}
            {...press(() => {
              buzz();
              setTipPct(pct);
            })}
          >
            {pct}%
          </button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        {fluidStepper(
          "Tip percent",
          <Percent size={20} />,
          `${tipPct}%`,
          () => {
            buzz();
            setTipPct((p) => Math.max(0, p - 1));
          },
          () => {
            buzz();
            setTipPct((p) => Math.min(100, p + 1));
          },
          tipPct <= 0,
          tipPct >= 100,
        )}
        {fluidStepper(
          "People",
          <Users size={20} />,
          String(split),
          () => {
            buzz();
            setSplit((s) => Math.max(1, s - 1));
          },
          () => {
            buzz();
            setSplit((s) => Math.min(20, s + 1));
          },
          split <= 1,
          split >= 20,
        )}
      </div>
      <div
        style={{
          background: "#21262d",
          borderRadius: 24,
          padding: "16px 20px",
          boxSizing: "border-box",
        }}
      >
        <div style={{ display: "flex" }}>
          {[
            { label: "Tip amount", value: money(tipAmount) },
            { label: "Each", value: money(tipEach) },
          ].map((r) => (
            <div
              key={r.label}
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 2,
              }}
            >
              <span style={{ fontSize: 14, color: GREY }}>{r.label}</span>
              <span
                style={{
                  fontSize: 24,
                  color: "#e1e6ef",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {r.value}
              </span>
            </div>
          ))}
        </div>
        <div
          style={{
            marginTop: 10,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <span
            aria-label={`Total: ${money(tipTotal)}`}
            style={{
              fontSize: 34,
              fontWeight: 600,
              color: "#e1e6ef",
              fontVariantNumeric: "tabular-nums",
              lineHeight: 1.1,
            }}
          >
            {money(tipTotal)}
          </span>
          <span style={{ fontSize: 14, color: GREY }}>Total</span>
        </div>
      </div>
    </div>
  );

  const fluidUnits = (embedded: boolean) => (
    <div
      style={{
        ...fluidPaneStyle,
        maxWidth: embedded ? undefined : 640,
      }}
    >
      {fluidHeader("Units")}
      <div
        className="hist-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          paddingBottom: 12,
        }}
      >
        {CATEGORIES.map((cat, i) => (
          <button
            key={cat.name}
            type="button"
            aria-label={cat.name}
            className="row-btn"
            style={{
              height: 56,
              flexShrink: 0,
              fontSize: 20,
              padding: "0 12px",
              borderRadius: 14,
              borderBottom: "1px solid rgba(255,255,255,0.08)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
            {...press(() => openCategory(i))}
          >
            {cat.name}
            <ChevronRight size={20} color={GREY} />
          </button>
        ))}
      </div>
    </div>
  );

  const fluidUnitBlock = (
    side: "from" | "to",
    unit: UnitDef | undefined,
    valueText: string,
    editable: boolean,
  ) => (
    <div
      style={{
        background: KEY_BG,
        borderRadius: 20,
        padding: "12px 16px",
        display: "flex",
        flexDirection: "column",
        gap: 2,
      }}
    >
      <button
        type="button"
        aria-label={`Choose ${side} unit, currently ${unit?.name ?? ""}`}
        className="row-btn"
        style={{
          minHeight: 44,
          fontSize: 18,
          color: ACCENT,
          padding: "0 4px",
          borderRadius: 12,
          display: "flex",
          alignItems: "center",
          gap: 6,
        }}
        {...press(() => {
          buzz();
          setPickerSide(side);
          setView("picker");
        })}
      >
        {unit?.name}
        <ChevronRight size={18} />
      </button>
      <button
        type="button"
        aria-label={
          editable
            ? `Enter value, currently ${valueText} ${unit?.abbr ?? ""}`
            : `Converted value ${valueText} ${unit?.abbr ?? ""}`
        }
        className="row-btn"
        style={{
          minHeight: 56,
          display: "flex",
          alignItems: "baseline",
          gap: 10,
          padding: "0 4px",
          borderRadius: 12,
        }}
        {...press(() => {
          if (editable) openNumpad("unit");
        })}
      >
        <span
          style={{
            fontSize: 36,
            color: "#e1e6ef",
            fontVariantNumeric: "tabular-nums",
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {valueText}
        </span>
        <span style={{ fontSize: 20, color: GREY }}>{unit?.abbr}</span>
      </button>
    </div>
  );

  const fluidConvert = (embedded: boolean) => (
    <div
      className="hist-scroll"
      style={{
        ...fluidPaneStyle,
        maxWidth: embedded ? undefined : 640,
        overflowY: "auto",
      }}
    >
      {fluidHeader(category?.name ?? "", {
        label: "Back to unit categories",
        go: () => {
          buzz();
          setView("units");
        },
      })}
      {fluidUnitBlock("from", fromUnit, groupDisplay(unitValue || "0"), true)}
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button
          type="button"
          aria-label="Swap units"
          className="icon-btn"
          style={{ width: 48, height: 48, color: ACCENT, background: KEY_BG }}
          {...press(() => {
            buzz();
            setFromIdx(toIdx);
            setToIdx(fromIdx);
            setUnitValue(formatResult(converted));
          })}
        >
          <ArrowLeftRight size={24} />
        </button>
      </div>
      {fluidUnitBlock("to", toUnit, formatConverted(converted), false)}
    </div>
  );

  const fluidPicker = (embedded: boolean) => (
    <div
      style={{
        ...fluidPaneStyle,
        maxWidth: embedded ? undefined : 640,
      }}
    >
      {fluidHeader(category?.name ?? "", {
        label: "Back to converter",
        go: () => {
          buzz();
          setView("convert");
        },
      })}
      <div
        className="hist-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          paddingBottom: 12,
        }}
      >
        {category?.units.map((unit, i) => {
          const selected = pickerSide === "from" ? i === fromIdx : i === toIdx;
          return (
            <button
              key={unit.abbr}
              type="button"
              aria-label={`${unit.name} (${unit.abbr})`}
              aria-pressed={selected}
              className="row-btn"
              style={{
                height: 54,
                flexShrink: 0,
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "0 12px",
                borderRadius: 14,
                borderBottom: "1px solid rgba(255,255,255,0.08)",
                color: selected ? ACCENT : "#e1e6ef",
              }}
              {...press(() => {
                buzz();
                if (pickerSide === "from") setFromIdx(i);
                else setToIdx(i);
                setView("convert");
              })}
            >
              <span style={{ fontSize: 20, flex: 1 }}>{unit.name}</span>
              <span style={{ fontSize: 16, color: selected ? ACCENT : GREY }}>
                {unit.abbr}
              </span>
              {selected && <Check size={20} />}
            </button>
          );
        })}
      </div>
    </div>
  );

  const fluidNumpad = (embedded: boolean) => (
    <div
      style={{
        ...fluidPaneStyle,
        maxWidth: embedded ? undefined : 540,
      }}
    >
      {fluidHeader(
        numpad.target === "tip" ? "Enter price" : "Enter value",
        {
          label: "Cancel entry",
          go: () => {
            buzz();
            setView(numpad.target === "tip" ? "tips" : "convert");
          },
        },
        <button
          type="button"
          aria-label="Backspace"
          className="icon-btn"
          style={{ width: 48, height: 48, color: ACCENT }}
          {...press(padBackspace)}
        >
          <Delete size={24} />
        </button>,
      )}
      <div
        aria-label={`Entered value: ${numpad.value || "0"}`}
        aria-live="polite"
        style={{
          height: 72,
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-end",
          padding: "0 16px",
          fontSize: numpad.value.length <= 9 ? 40 : 30,
          color: "#e1e6ef",
          fontVariantNumeric: "tabular-nums",
          whiteSpace: "nowrap",
          overflow: "hidden",
        }}
      >
        {groupDisplay(numpad.value || "0")}
        <span
          aria-hidden="true"
          style={{
            width: 3,
            height: 36,
            background: ACCENT,
            marginLeft: 6,
            flexShrink: 0,
          }}
        />
      </div>
      <div
        style={{
          flex: 1,
          minHeight: 0,
          maxHeight: 500,
          marginTop: "auto",
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gridTemplateRows: "repeat(4, 1fr)",
          gap: 10,
        }}
      >
        {padRows.flatMap((row, r) =>
          row.map((key, c) =>
            key === null ? (
              <div key={`${r}-${c}`} />
            ) : (
              <button
                key={`${r}-${c}`}
                type="button"
                aria-label={key.aria}
                className={key.cls}
                style={{
                  fontSize: Math.round(key.size * 0.8),
                  fontWeight: 400,
                  lineHeight: 1,
                  minHeight: 52,
                }}
                {...press(key.act)}
              >
                {key.label}
              </button>
            ),
          ),
        )}
      </div>
    </div>
  );

  const fluidScreen = (embedded: boolean): React.ReactNode => {
    switch (view) {
      case "history":
        return fluidHistory(embedded);
      case "tips":
        return fluidTips(embedded);
      case "units":
        return fluidUnits(embedded);
      case "convert":
        return fluidConvert(embedded);
      case "picker":
        return fluidPicker(embedded);
      case "numpad":
        return fluidNumpad(embedded);
      default:
        return fluidHistory(embedded);
    }
  };

  /* Bottom navigation bar: Compact and Medium full width, and
     confined to the left pane at Expanded. */
  const bottomNav = (
    <nav
      aria-label="Primary"
      className="pb-safe"
      style={{
        flexShrink: 0,
        background: "#0c0e12",
        borderTop: "1px solid rgba(255,255,255,0.1)",
      }}
    >
      <div
        style={{
          display: "flex",
          maxWidth: layout.bp === "medium" ? 560 : undefined,
          margin: "0 auto",
          padding: "8px 8px 10px",
        }}
      >
        {navItems.map((item) => {
          const selected = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-label={item.label}
              aria-current={selected ? "page" : undefined}
              className="nav-btn"
              style={{
                flex: 1,
                minHeight: 56,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 3,
                color: selected ? "#e1e6ef" : GREY,
              }}
              {...press(() => goSection(item.id))}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 56,
                  height: 32,
                  borderRadius: 999,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: selected ? ACCENT : "transparent",
                  color: selected ? "#25425d" : GREY,
                }}
              >
                {item.icon}
              </span>
              <span style={{ fontSize: 12, fontWeight: selected ? 600 : 400 }}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );

  /* Navigation rail: Large and Extra-large only (Expanded has no
     rail; it is the 50/50 dual pane below). Tapping the rail's
     blank space, never a destination or control, collapses it to
     the icon rail; tapping the blank space again expands it. */
  const railCollapsed = !railOpen;
  const rail = (
    <nav
      aria-label="Primary"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          buzz();
          setRailOpen((open) => !open);
        }
      }}
      style={{
        width: railCollapsed ? 76 : 288,
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        gap: 8,
        padding: railCollapsed ? "20px 10px" : "20px 16px",
        boxSizing: "border-box",
        background: "#0c0e12",
        borderRight: "1px solid rgba(255,255,255,0.1)",
      }}
    >
      {navItems.map((item) => {
        const selected = section === item.id;
        return railCollapsed ? (
          <button
            key={item.id}
            type="button"
            aria-label={item.label}
            aria-current={selected ? "page" : undefined}
            className="nav-btn"
            style={{
              minHeight: 64,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 3,
              color: selected ? "#e1e6ef" : GREY,
            }}
            {...press(() => goSection(item.id))}
          >
            <span
              aria-hidden="true"
              style={{
                width: 56,
                height: 32,
                borderRadius: 999,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: selected ? ACCENT : "transparent",
                color: selected ? "#25425d" : GREY,
              }}
            >
              {item.icon}
            </span>
            <span style={{ fontSize: 11, fontWeight: selected ? 600 : 400 }}>
              {item.label}
            </span>
          </button>
        ) : (
          <button
            key={item.id}
            type="button"
            aria-label={item.label}
            aria-current={selected ? "page" : undefined}
            className="nav-btn"
            style={{
              minHeight: 56,
              display: "flex",
              alignItems: "center",
              gap: 14,
              padding: "0 18px",
              borderRadius: 999,
              background: selected ? ACCENT : "transparent",
              color: selected ? "#25425d" : "#e1e6ef",
              fontSize: 17,
              fontWeight: selected ? 600 : 400,
              textAlign: "left",
            }}
            {...press(() => goSection(item.id))}
          >
            {item.icon}
            {item.label}
          </button>
        );
      })}
      {!railCollapsed && (
        <div
          style={{
            marginTop: "auto",
            background: KEY_BG,
            borderRadius: 20,
            padding: "14px 18px",
          }}
        >
          <div style={{ fontSize: 13, color: GREY, marginBottom: 4 }}>
            Current
          </div>
          <div
            style={{
              fontSize: 22,
              color: "#e1e6ef",
              fontVariantNumeric: "tabular-nums",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {error ? "Error" : groupFormula(expr || "0")}
          </div>
          {previewValue !== null && (
            <div
              style={{
                fontSize: 16,
                color: ACCENT,
                fontVariantNumeric: "tabular-nums",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              = {groupDisplay(formatResult(previewValue))}
            </div>
          )}
        </div>
      )}
    </nav>
  );

  const toolsScreen: React.ReactNode =
    view === "tips" ||
    view === "units" ||
    view === "convert" ||
    view === "picker" ||
    view === "numpad"
      ? fluidScreen(true)
      : toolSection === "tips"
        ? fluidTips(true)
        : fluidUnits(true);

  const fluidShell = (
    <div
      data-bp={layout.bp}
      data-dex={layout.dex ? "true" : undefined}
      style={{
        position: "fixed",
        left: 0,
        top: 0,
        width: layout.width,
        height: layout.height,
        transform:
          layout.factor !== 1 ? `scale(${1 / layout.factor})` : undefined,
        transformOrigin: "0 0",
        display: "flex",
        background: "#000000",
        color: "#e1e6ef",
        overflow: "hidden",
        fontFamily:
          "Roboto, system-ui, -apple-system, 'Segoe UI', sans-serif",
      }}
    >
      {(layout.bp === "large" || layout.bp === "xl") && rail}
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          width: "100%",
          maxWidth: layout.bp === "xl" ? 1920 : undefined,
          margin: "0 auto",
        }}
      >
        {layout.bp === "expanded" ? (
          /* Expanded: true 50/50 dual pane, no rail. The left pane
             keeps the phone layout, calculator plus the bottom
             navigation bar confined to that pane; the right pane
             is the selected context at full height. */
          <>
            <div
              style={{
                width: "50%",
                flexShrink: 0,
                minWidth: 0,
                height: "100%",
                display: "flex",
                flexDirection: "column",
              }}
            >
              <main
                aria-label="Calculator"
                style={{ flex: 1, minHeight: 0 }}
              >
                {fluidCalc}
              </main>
              {bottomNav}
            </div>
            <section
              aria-label="Context"
              style={{
                width: "50%",
                flexShrink: 0,
                height: "100%",
                borderLeft: "1px solid rgba(255,255,255,0.1)",
              }}
            >
              {fluidScreen(true)}
            </section>
          </>
        ) : isDual ? (
          <>
            <main
              aria-label="Calculator"
              style={{ flex: 1, minWidth: 340, height: "100%" }}
            >
              {fluidCalc}
            </main>
            {layout.bp === "xl" ? (
              <>
                <section
                  aria-label="History"
                  style={{
                    width: 380,
                    flexShrink: 0,
                    height: "100%",
                    borderLeft: "1px solid rgba(255,255,255,0.1)",
                  }}
                >
                  {fluidHistory(true)}
                </section>
                <section
                  aria-label="Tools"
                  style={{
                    flex: 1,
                    minWidth: 340,
                    height: "100%",
                    borderLeft: "1px solid rgba(255,255,255,0.1)",
                  }}
                >
                  {toolsScreen}
                </section>
              </>
            ) : (
              <section
                aria-label="Context"
                style={{
                  width: 400,
                  flexShrink: 0,
                  height: "100%",
                  borderLeft: "1px solid rgba(255,255,255,0.1)",
                }}
              >
                {fluidScreen(true)}
              </section>
            )}
          </>
        ) : (
          <main
            style={{
              flex: 1,
              minWidth: 0,
              height: "100%",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div style={{ flex: 1, minHeight: 0 }}>
              {view === "calc" ? fluidCalc : fluidScreen(false)}
            </div>
            {bottomNav}
          </main>
        )}
      </div>
    </div>
  );

  /* ----- stage ----- */

  const stageStyle: CSSProperties = {
    position: "fixed",
    left: "50%",
    top: "50%",
    width: 480,
    height: 480,
    overflow: "hidden",
    background: "#000000",
    fontFamily:
      "Roboto, system-ui, -apple-system, 'Segoe UI', sans-serif",
  };

  if (!isCharm) return fluidShell;

  return (
    <div ref={stageRef} style={stageStyle}>
      {view === "calc" && calcScreen}
      {view === "history" && historyScreen}
      {view === "tips" && tipsScreen}
      {view === "units" && unitsScreen}
      {view === "convert" && convertScreen}
      {view === "picker" && pickerScreen}
      {view === "numpad" && numpadScreen}
    </div>
  );
}
