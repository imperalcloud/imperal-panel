/**
 * How the launchpad's "My apps" tab is divided into sections.
 *
 * WHY THIS IS A MODULE: it is the one piece of the redesign with real rules
 * in it, and rules deserve tests. The launchpad itself stays composition.
 *
 * WHAT THE DATA ACTUALLY SUPPORTS
 * -------------------------------
 * Measured against the live account (2026-08-23, /api/me/extensions, 30
 * records): every record carries `system`, and it is trustworthy -- 10 true,
 * 20 false. `category` also exists, but it is EMPTY on 26 of the 30; only
 * mail/notes/automations ("productivity"), admin ("administration") and
 * sharelock-v2 ("analysis") have one.
 *
 * So sections are built from what is real, in this order:
 *
 *   1. the user's own apps, grouped by category WHERE A CATEGORY EXISTS
 *   2. everything of theirs without one, under a single honest heading
 *   3. the platform's own apps, last, under "System"
 *
 * That is deliberate. Inventing a taxonomy to make the window look tidy
 * would mean captions that describe nothing -- and the moment the gateway
 * starts filling `category` in, real groups appear here on their own, with
 * no code change. The window gets tidier as the data gets better, which is
 * the only kind of tidy worth shipping.
 *
 * SYSTEM GOES LAST, AND IT GOES HERE AT ALL, because the launchpad is now
 * the ONLY door to it. The rail used to carry a separate Start menu for
 * platform apps; folding it in is what lets the rail's foot become one
 * button instead of two competing ones.
 */

export interface SectionApp {
  extension_id: string;
  display_name: string;
  system?: boolean;
  category?: string;
  /**
   * The category's human label ("Developer Tools"), when the caller resolved
   * one. Grouping keys on `category`; this is only what the divider SAYS, so
   * the launchpad and the marketplace pills use identical wording.
   */
  category_label?: string;
}

export interface LaunchpadSection {
  /** Stable key for React and for tests. */
  id: string;
  /** The caption drawn on the divider. */
  title: string;
  apps: SectionApp[];
}

/** "productivity" -> "Productivity", "ai-tools" -> "AI tools". */
export function prettyCategory(raw: string): string {
  const s = raw.trim().replace(/[-_]+/g, ' ');
  if (!s) return '';
  // "ai" is the one token that reads wrong in sentence case.
  const cased = s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  return cased.replace(/\bai\b/gi, 'AI');
}

/**
 * Divide apps into the sections the launchpad draws.
 *
 * `SYSTEM_TITLE` is separate from the user's own groups on purpose: platform
 * apps are not a category of the user's collection, they are the floor the
 * collection stands on.
 */
export const SYSTEM_TITLE = 'System';
export const OTHER_TITLE = 'Your apps';
/** The single heading a SEARCH gets, in place of category groups. */
export const RESULTS_TITLE = 'Results';

/**
 * Divide apps into sections -- unless dividing them would be noise.
 *
 * `searching` collapses the whole thing to ONE list, and that is not a
 * shortcut, it is the correct answer to a different question. Browsing, you
 * are looking for something you own and headings help you aim. Searching, you
 * already said what you want: three results split under three headings is
 * three captions for three tiles, and the eye has to reassemble a list the
 * engine already ranked best-first. Splitting also DESTROYS that ranking --
 * the best match ends up wherever its category landed.
 */
export function buildSections(
  apps: SectionApp[],
  { searching = false }: { searching?: boolean } = {},
): LaunchpadSection[] {
  const own = apps.filter((a) => !a.system);
  const system = apps.filter((a) => a.system);

  if (searching) {
    const out: LaunchpadSection[] = [];
    // Ranked order, untouched. System apps still come last: they are the
    // floor, not a result you were probably hunting for.
    if (own.length > 0) out.push({ id: 'results', title: RESULTS_TITLE, apps: own });
    if (system.length > 0) out.push({ id: 'system', title: SYSTEM_TITLE, apps: system });
    return out;
  }

  // Category buckets, in first-seen order so the layout is stable between
  // renders rather than reshuffling on every fetch.
  const buckets = new Map<string, SectionApp[]>();
  const uncategorised: SectionApp[] = [];

  for (const app of own) {
    const key = (app.category || '').trim().toLowerCase();
    if (!key) {
      uncategorised.push(app);
      continue;
    }
    const list = buckets.get(key);
    if (list) list.push(app);
    else buckets.set(key, [app]);
  }

  const sections: LaunchpadSection[] = [];

  // A category of ONE is not a group, it is a lonely tile under a heading.
  // Those fall back into the general bucket so the window keeps its rhythm.
  for (const [key, list] of buckets) {
    if (list.length < 2) {
      uncategorised.push(...list);
      continue;
    }
    // The divider says what the MARKETPLACE calls this category, when the
    // caller resolved a label. Slugifying it here is what produced
    // "Developer-tools" next to a pill reading "Developer Tools" -- the same
    // category wearing two names in one product. `prettyCategory` stays as
    // the fallback for apps that are not in the catalog at all.
    const label = list.find((a) => a.category_label)?.category_label;
    sections.push({
      id: `cat:${key}`,
      title: label || prettyCategory(key),
      apps: list,
    });
  }

  if (uncategorised.length > 0) {
    // When there are no category groups at all, this bucket IS the user's
    // collection -- and calling it "Your apps" next to nothing else reads
    // better than "Other", which implies a rest that does not exist.
    sections.push({ id: 'own', title: OTHER_TITLE, apps: uncategorised });
  }

  if (system.length > 0) {
    sections.push({ id: 'system', title: SYSTEM_TITLE, apps: system });
  }

  return sections;
}

/**
 * The sections flattened back into one list, in the order they are drawn.
 *
 * The launchpad's keyboard cursor is a single index over the visible tiles.
 * Deriving that list from the SAME sections that get rendered is what stops
 * the arrow keys from walking a different order than the eye does.
 */
export function flattenSections(sections: LaunchpadSection[]): SectionApp[] {
  return sections.flatMap((s) => s.apps);
}
