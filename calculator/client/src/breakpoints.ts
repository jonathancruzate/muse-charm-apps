/* Breakpoints for Calculator as a regular Space.
 *
 * One Space serves every screen, so there is no separate companion
 * " (Charm App)" duplicate: the same Space serves the Charm itself.
 *
 * Classes (canonical: local-material-design-3 references/breakpoints.md):
 *   Charm       480px and under: Muse Charm layout, host-gated only
 *   Compact     under 600px: single column, bottom navigation bar
 *   Medium      600-839px: single column, bottom navigation bar
 *   Expanded    840-1199px: dual pane 50/50, left pane phone layout
 *               with bottom navigation, no rail
 *   Large       1200-1599px: dual pane, standard expanded rail
 *   Extra-large 1600px and wider: three panes (calculator, history,
 *               tools) because real context content exists for each
 *
 * The Charm layout is selected only by the host target
 * (#hatch_target=charm), never by width or viewport shape (fleet
 * rule, Dec 27, 2026): a phone, floating window, or desktop window
 * at any size, square ones included, gets the Compact through
 * Extra-large classes above. The literal
 * `@media (max-width: 480px)` block lives in theme.css, scoped to
 * the Charm target.
 *
 * Samsung DeX: the WebView can keep phone density on the external
 * display (measured: about 840 CSS px at devicePixelRatio about 2.13
 * in a window about 1,781 physical px wide). Breakpoints are then
 * evaluated on the density-compensated width (about 1,789px,
 * Extra-large) and the shell is scaled down by the same factor so CSS
 * pixels land at desktop size. Detection never gates on a fine
 * primary pointer or primary hover, which never fire on DeX; it uses
 * any-pointer / any-hover, real mouse or wheel input, and the
 * external display geometry. Phone, foldable-unfolded, tablet, and
 * retina-desktop geometries must not trigger it; the stubbed cases
 * are exercised against detectDex in verification.
 */

export type Breakpoint =
  | "charm"
  | "compact"
  | "medium"
  | "expanded"
  | "large"
  | "xl";

export interface ViewportEnv {
  innerWidth: number;
  innerHeight: number;
  devicePixelRatio: number;
  screenWidth: number;
  screenHeight: number;
  /** Primary pointer is coarse (touch stays primary on DeX). */
  pointerCoarse: boolean;
  anyPointerFine: boolean;
  anyHover: boolean;
  /** A real mouse move or wheel event has been seen. */
  mouseSeen: boolean;
}

export function detectDex(env: ViewportEnv): boolean {
  const dpr = env.devicePixelRatio || 1;
  // Phone density kept on a big display is the whole bug; a desktop
  // CSS width this large is already a desktop layout.
  if (dpr < 1.75) return false;
  if (env.innerWidth > 1100) return false;
  if (env.screenWidth <= 0 || env.screenHeight <= 0) return false;
  const screenAspect = env.screenWidth / env.screenHeight;
  // External display geometry: 16:9-ish, short CSS height at phone
  // density. This excludes phones (portrait or very wide landscape),
  // foldables unfolded (near square), and tablets (taller CSS screen,
  // and usually a wider CSS viewport than the gate above).
  if (screenAspect < 1.45 || screenAspect > 1.95) return false;
  if (env.screenHeight > 640) return false;
  if (env.screenWidth < 680) return false;
  // Retina desktops report a fine primary pointer; DeX keeps touch
  // primary while a mouse is present as an additional pointer.
  if (!env.pointerCoarse) return false;
  if (!env.anyPointerFine && !env.anyHover && !env.mouseSeen) return false;
  // The compensated window must actually be desktop sized.
  if (env.innerWidth * dpr < 1000) return false;
  return true;
}

export function breakpointForWidth(width: number): Exclude<Breakpoint, "charm"> {
  if (width < 600) return "compact";
  if (width < 840) return "medium";
  if (width < 1200) return "expanded";
  if (width < 1600) return "large";
  return "xl";
}

export interface EffectiveViewport {
  bp: Breakpoint;
  /** Width breakpoints were evaluated on (compensated on DeX). */
  width: number;
  height: number;
  dex: boolean;
  /** Layout scale divisor: shell is laid out at width x height and
   *  transformed down by 1/factor. 1 when not compensating. */
  factor: number;
}

export function effectiveViewport(
  env: ViewportEnv,
  charmTarget: boolean,
): EffectiveViewport {
  const dex = !charmTarget && detectDex(env);
  const factor = dex ? Math.min(env.devicePixelRatio || 1, 2.75) : 1;
  const width = env.innerWidth * factor;
  const height = env.innerHeight * factor;
  const bp: Breakpoint = charmTarget ? "charm" : breakpointForWidth(width);
  return { bp, width, height, dex, factor };
}

export function readViewportEnv(mouseSeen: boolean): ViewportEnv {
  const mq = (q: string) =>
    typeof window !== "undefined" && window.matchMedia(q).matches;
  return {
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    devicePixelRatio: window.devicePixelRatio || 1,
    screenWidth: window.screen?.width ?? window.innerWidth,
    screenHeight: window.screen?.height ?? window.innerHeight,
    pointerCoarse: mq("(pointer: coarse)"),
    anyPointerFine: mq("(any-pointer: fine)"),
    anyHover: mq("(any-hover: hover)"),
    mouseSeen,
  };
}
