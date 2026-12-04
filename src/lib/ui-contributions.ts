/**
 * What an extension may contribute to the Panel shell — and how the shell
 * orders it.
 *
 * This file is the Panel-side mirror of `imperal_sdk.types.contributions`
 * (SDK >= 5.10.0). The journey of one tray item is:
 *
 *     @ext.tray(zone="status")        extension, Python
 *          -> imperal.json            manifest
 *          -> config.ui.tray          backend, gateway publisher
 *          -> GET /v1/users/../extensions   auth-gateway
 *          -> here
 *
 * Two rules make the difference between a contract and a convention, and
 * both are enforced below rather than assumed:
 *
 * 1. ORDERING IS THE HOST'S JOB. An extension says which zone it belongs to
 *    and roughly where; it never decides what sits next to it. Zones render
 *    in a fixed order, and within a zone items sort by `order` then by id —
 *    a total order, so two extensions with the same `order` still render
 *    identically on every machine and every reload.
 *
 * 2. THE PAYLOAD IS UNTRUSTED. It reaches us through a manifest that can be
 *    hand-edited and a gateway that can be rolled forward independently of
 *    this bundle. Anything unrecognised is coerced to a sane default rather
 *    than thrown away silently or allowed to crash the shell: a malformed
 *    tray item must never be able to take the top bar down with it.
 */

// ── Tray zones ─────────────────────────────────────────────────────────────
//
// The tray is not a row of icons; it is three groups that happen to sit next
// to each other, rendered left to right in exactly this order:
//
//   status  — passive, at-a-glance state (connection, running tasks, balance)
//   actions — things the user flips or triggers
//   system  — the platform's own furniture at the far right (clock, settings)
//
// The platform's OWN items travel through this same contract. That is the
// whole point: before 5.10.0 the clock and the gear were hardcoded JSX and an
// extension had no way into the top bar at all.
export const TRAY_ZONE_ORDER = ['status', 'actions', 'system'] as const;
export type TrayZone = (typeof TRAY_ZONE_ORDER)[number];

// ── User-menu sections ─────────────────────────────────────────────────────
//
//   account — identity + theme      (platform-owned)
//   main    — where an extension's entry normally goes
//   admin   — admin-only tools; the host hides the whole section for
//             non-admins, so an item here inherits that gate for free
//   footer  — sign out              (platform-owned)
export const MENU_SECTION_ORDER = ['account', 'main', 'admin', 'footer'] as const;
export type MenuSection = (typeof MENU_SECTION_ORDER)[number];

/**
 * Sections an extension may NOT contribute to. `account` and `footer` sit at
 * the two ends of the menu, where muscle memory lives — an item landing in
 * `footer` would push "Sign out" under a cursor already travelling towards
 * it. The SDK refuses these at decoration time and again at manifest
 * validation; this is the third gate, for a payload that reached us anyway.
 */
export const RESERVED_MENU_SECTIONS: readonly string[] = ['account', 'footer'];

/** Sections that survive `normalizeMenuItem`. */
export type ContributableMenuSection = Extract<MenuSection, 'main' | 'admin'>;

/**
 * Where the platform's own tray items sit. Extensions default to 100, so
 * built-ins keep 0-99 to themselves and a contributed item lands after them
 * without either side having to know the other's numbers.
 */
export const PLATFORM_ORDER_CEILING = 100;

/**
 * How a contributed badge is drawn. `zone` says WHERE the item sits; this says
 * what its NUMBER looks like, and the host cannot infer the second from the
 * first — it depends on what the number means.
 *
 *   'corner' — small overlay disc on the icon. The OS convention for a count
 *              you act on and clear (unread mail). Deliberately tiny.
 *   'inline' — the value beside the glyph, same baseline, tabular figures. For
 *              a measurement the user READS: a credit balance, an agent count.
 *              '1.2M' is legible here and unreadable on a 14px disc.
 *
 * Mirrors `TRAY_BADGE_STYLES` in the SDK (`types/contributions.py`) exactly.
 */
export const TRAY_BADGE_STYLES = ['corner', 'inline'] as const;
export type TrayBadgeStyle = (typeof TRAY_BADGE_STYLES)[number];

/** Conservative default: unchanged rendering for every manifest emitted before Ф3.1. */
export const DEFAULT_TRAY_BADGE_STYLE: TrayBadgeStyle = 'corner';

/**
 * What colour a tray GLYPH is drawn in (Ф3.2).
 *
 * Mirrors `TRAY_ICON_COLORS` in the SDK (`types/contributions.py`) exactly.
 *
 * WHY THE TRAY NEEDED THIS AT ALL. The platform's own tray items were
 * hardcoded React and every one of them was tinted — the agent bot went green
 * while agents were armed, the credit mark went amber then red as the balance
 * ran down. Colour was carrying meaning at a glance. When those items moved
 * out to their own extensions the contract had no word for it, so every
 * contributed glyph arrived neutral grey. That is why the handover from
 * built-in to contribution was VISIBLE: not because the swap was slow, but
 * because the thing that replaced it had lost a channel of information.
 */
export const TRAY_ICON_COLORS = [
  'default', 'primary', 'success', 'warning', 'danger', 'muted',
] as const;
export type TrayIconColor = (typeof TRAY_ICON_COLORS)[number];

/** Inherit the strip's own ink — exactly how every pre-Ф3.2 item rendered. */
export const DEFAULT_TRAY_ICON_COLOR: TrayIconColor = 'default';

/**
 * The badge-colour words, accepted as aliases for the icon colours.
 *
 * An author who already coloured a badge 'red' should not have to learn a
 * second vocabulary to colour the glyph beside it. The SDK folds these at the
 * decorator, so a canonical name is what normally arrives; this is the third
 * gate, for a payload that came from somewhere else.
 */
const TRAY_ICON_COLOR_ALIASES: Record<string, TrayIconColor> = {
  red: 'danger',
  green: 'success',
  blue: 'primary',
  yellow: 'warning',
  amber: 'warning',
  gray: 'muted',
  grey: 'muted',
};

export interface TrayContribution {
  appId: string;
  trayId: string;
  icon: string;
  tooltip: string;
  zone: TrayZone;
  order: number;
  /** How the badge value is drawn — see `TRAY_BADGE_STYLES`. */
  badgeStyle: TrayBadgeStyle;
  /**
   * The glyph's RESTING colour, as declared in the manifest.
   *
   * A live handler may override it per reading (a balance that just went
   * empty), so this is the item's colour when it has no opinion — not its
   * final colour.
   */
  iconColor: TrayIconColor;
  /** Stable DOM/React key — `app_id` alone is not unique across items. */
  key: string;
}

export interface MenuContribution {
  appId: string;
  itemId: string;
  label: string;
  icon: string;
  section: ContributableMenuSection;
  /** Set = plain navigation link. Empty = dispatch `__menu__{itemId}`. */
  path: string;
  order: number;
  danger: boolean;
  key: string;
}

/** The `ui` block the gateway now attaches to each extension record. */
export interface ExtensionUiBlock {
  panels?: unknown[];
  tray?: unknown[];
  menu?: unknown[];
}

export interface ExtensionRecord {
  app_id?: string;
  name?: string;
  has_access?: boolean;
  enabled?: boolean;
  ui?: ExtensionUiBlock | null;
}

// ── Coercion helpers ───────────────────────────────────────────────────────

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

/**
 * `order` arrives as JSON, so it can be a float, a numeric string, NaN, or
 * absent. Anything that is not a finite number becomes the default rather
 * than poisoning the comparator — `NaN` in a sort makes the result depend on
 * the input order, which is exactly the non-determinism this module exists
 * to prevent.
 */
function asOrder(value: unknown, fallback = PLATFORM_ORDER_CEILING): number {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
}

export function normalizeTrayZone(value: unknown): TrayZone {
  return (TRAY_ZONE_ORDER as readonly string[]).includes(value as string)
    ? (value as TrayZone)
    : 'status';
}

/**
 * An unknown style falls back to the default rather than dropping the item.
 *
 * The SDK already refuses a bad `badge_style` at the decorator AND in the
 * manifest schema, so a wrong value cannot reach us through the supported
 * path. This is the third gate, for a payload that arrived anyway — and the
 * honest reading of a typo is "draw it the normal way", not "hide the icon".
 */
export function normalizeTrayBadgeStyle(value: unknown): TrayBadgeStyle {
  return (TRAY_BADGE_STYLES as readonly string[]).includes(value as string)
    ? (value as TrayBadgeStyle)
    : DEFAULT_TRAY_BADGE_STYLE;
}

/**
 * An unknown colour word inherits the strip's own ink.
 *
 * Same bargain as `normalizeTrayBadgeStyle`: the SDK already refuses a bad
 * name at the decorator and in the manifest schema, so this is the third
 * gate. The honest reading of a typo is "no opinion about the colour" — which
 * renders exactly like every pre-Ф3.2 item — never a hidden or blanked glyph.
 *
 * Aliases are folded here as well as in the SDK: a payload can reach the
 * Panel from a manifest written by hand, and 'red' should mean the same thing
 * wherever it was typed.
 */
export function normalizeTrayIconColor(value: unknown): TrayIconColor {
  if (typeof value !== 'string') return DEFAULT_TRAY_ICON_COLOR;
  if ((TRAY_ICON_COLORS as readonly string[]).includes(value)) {
    return value as TrayIconColor;
  }
  return TRAY_ICON_COLOR_ALIASES[value] ?? DEFAULT_TRAY_ICON_COLOR;
}

/**
 * Unknown or reserved sections fall back to `main`, which is the honest
 * reading of the author's intent: they wanted the item in the menu. Dropping
 * it would make a typo look like a broken extension.
 */
export function normalizeMenuSection(value: unknown): ContributableMenuSection {
  if (value === 'admin') return 'admin';
  return 'main';
}

// ── Normalisation ──────────────────────────────────────────────────────────

export function normalizeTrayItem(appId: string, raw: unknown): TrayContribution | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const trayId = asString(r.tray_id ?? r.trayId);
  if (!trayId) return null; // no id = no stable key = not renderable
  return {
    appId,
    trayId,
    icon: asString(r.icon, 'Circle'),
    tooltip: asString(r.tooltip),
    zone: normalizeTrayZone(r.zone),
    order: asOrder(r.order),
    badgeStyle: normalizeTrayBadgeStyle(r.badge_style ?? r.badgeStyle),
    iconColor: normalizeTrayIconColor(r.icon_color ?? r.iconColor),
    key: `${appId}:${trayId}`,
  };
}

export function normalizeMenuItem(appId: string, raw: unknown): MenuContribution | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const itemId = asString(r.item_id ?? r.itemId);
  if (!itemId) return null;
  return {
    appId,
    itemId,
    label: asString(r.label, itemId),
    icon: asString(r.icon),
    section: normalizeMenuSection(r.section),
    path: asString(r.path),
    order: asOrder(r.order),
    danger: r.danger === true,
    key: `${appId}:${itemId}`,
  };
}

// ── Ordering ───────────────────────────────────────────────────────────────

/**
 * Total order: `order` ascending, ties broken by key. Never returns 0 for two
 * distinct items, so the result cannot depend on the engine's sort stability
 * or on the order the gateway happened to serialise the apps in.
 */
export function compareContributions(
  a: { order: number; key: string },
  b: { order: number; key: string },
): number {
  if (a.order !== b.order) return a.order - b.order;
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

// ── Collection ─────────────────────────────────────────────────────────────

/**
 * Pull every tray/menu contribution out of an `/api/me/extensions` payload.
 *
 * Only apps the user can actually reach are considered: an extension the
 * user has no access to, or has disabled, must not be able to put an icon in
 * their top bar.
 */

// Canonical fallback tray items for core platform apps when manifest does not declare ui.tray
const CORE_APP_TRAY_DEFAULTS: Record<string, {
  trayId: string;
  icon: string;
  tooltip: string;
  order: number;
  badgeStyle?: TrayBadgeStyle;
}> = {
  mail:        { trayId: "unread",  icon: "Mail",        tooltip: "Mail",        order: 25, badgeStyle: "corner" },
  notes:       { trayId: "notes",   icon: "StickyNote",  tooltip: "Notes",       order: 26, badgeStyle: "corner" },
  tasks:       { trayId: "pending", icon: "CheckSquare", tooltip: "Tasks",       order: 27, badgeStyle: "corner" },
  automations: { trayId: "active",  icon: "Bot",         tooltip: "Automations", order: 22, badgeStyle: "corner" },
};

export function collectContributions(extensions: ExtensionRecord[] | null | undefined): {
  tray: TrayContribution[];
  menu: MenuContribution[];
} {
  const tray: TrayContribution[] = [];
  const menu: MenuContribution[] = [];
  if (!Array.isArray(extensions)) return { tray, menu };

  for (const ext of extensions) {
    if (!ext || typeof ext !== 'object') continue;
    if (ext.has_access === false || ext.enabled === false) continue;

    const appId = asString(ext.app_id);
    if (!appId) continue;

    const ui = ext.ui;
    if (!ui || typeof ui !== 'object') continue;

    if (Array.isArray(ui.tray) && ui.tray.length > 0) {
      for (const raw of ui.tray) {
        const item = normalizeTrayItem(appId, raw);
        if (item) tray.push(item);
      }
    } else if (CORE_APP_TRAY_DEFAULTS[appId]) {
      const def = CORE_APP_TRAY_DEFAULTS[appId];
      tray.push({
        appId,
        trayId: def.trayId,
        icon: def.icon,
        tooltip: def.tooltip,
        zone: "status",
        order: def.order,
        badgeStyle: def.badgeStyle ?? "corner",
        iconColor: "default",
        key: `${appId}:${def.trayId}`,
      });
    }
    if (Array.isArray(ui.menu)) {
      for (const raw of ui.menu) {
        const item = normalizeMenuItem(appId, raw);
        if (item) menu.push(item);
      }
    }
  }

  tray.sort(compareContributions);
  menu.sort(compareContributions);
  return { tray, menu };
}

/** Group tray contributions by zone, each zone already ordered. */
export function groupTrayByZone(
  items: TrayContribution[],
): Record<TrayZone, TrayContribution[]> {
  const out = { status: [], actions: [], system: [] } as Record<TrayZone, TrayContribution[]>;
  for (const item of items) out[item.zone].push(item);
  for (const zone of TRAY_ZONE_ORDER) out[zone].sort(compareContributions);
  return out;
}

/** Group menu contributions by section, each section already ordered. */
export function groupMenuBySection(
  items: MenuContribution[],
): Record<ContributableMenuSection, MenuContribution[]> {
  const out = { main: [], admin: [] } as Record<ContributableMenuSection, MenuContribution[]>;
  for (const item of items) out[item.section].push(item);
  out.main.sort(compareContributions);
  out.admin.sort(compareContributions);
  return out;
}
