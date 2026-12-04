/**
 * The Store Engine: one ranking function for everything the OS can open.
 *
 * WHY THIS EXISTS
 * ---------------
 * Search used to be two different, equally shallow things:
 *
 *   YOUR APPS   `searchApps` in pinned-apps.ts -- three tiers of substring
 *               match over `display_name` and `extension_id`. Nothing else
 *               was even read.
 *   THE STORE   `search=` forwarded to the gateway, which decides. From the
 *               panel's side it is a black box, and it is not ours to change.
 *
 * So "vikunja" found Vikunja, and "todo list", "kanban", "task tracker" or
 * "vikuna" found nothing at all -- while the app's own description said
 * exactly those words. The catalog knew the answer; the search could not read
 * it.
 *
 * This module reads everything an app publishes -- name, id, tags, category,
 * summary, description, the names of its tools, its developer -- and scores
 * them against a query with weights, prefix/infix tiers, synonyms, acronyms
 * and typo tolerance. One engine, one document shape: your installed apps and
 * the marketplace catalog go through the SAME function, which is what makes
 * the launchpad's single box able to answer for both without two competing
 * notions of "relevant".
 *
 * WHY IT RUNS IN THE BROWSER
 * --------------------------
 * The catalog is small and already fetched in full (measured: 28 apps, one
 * page under the gateway's per_page=50 ceiling). Ranking locally means every
 * keystroke re-ranks in microseconds with no network in the loop, and typo
 * tolerance does not need the gateway to grow a feature. If the catalog ever
 * outgrows a couple of pages, the fetch layer pages it; this function does
 * not care where the documents came from.
 *
 * IT IS PURE. No React, no fetch, no DOM -- which is why it can be tested
 * exhaustively, and why the launchpad, the storefront and anything later can
 * share it without inheriting each other's state.
 */

/** Everything the engine can read about one app. All optional but `id`+`name`:
 *  a document with only those two still ranks, just with less to match on. */
export interface SearchDoc {
  id: string;
  name: string;
  /** Publisher-declared tags/keywords. */
  keywords?: string[];
  /** Human-readable category name ("Productivity"), not the slug. */
  category?: string;
  /** One-liner shown on the card. */
  summary?: string;
  /** Long description. Matched, but weighted low: everything says "app". */
  description?: string;
  /** Tool/action names the app exposes -- often what people actually want. */
  tools?: string[];
  developer?: string;
  /** Quality signals. Used only to break ties between comparable matches. */
  installs?: number;
  rating?: number;
  featured?: boolean;
  /** Whether the acting user already has it. The engine does not filter on
   *  this; callers decide what to do with it. */
  installed?: boolean;
}

export interface Scored<T> {
  doc: T;
  score: number;
  /** Which fields carried the match, best first -- the UI can explain itself
   *  ("matched: description") instead of looking magic. */
  fields: string[];
}

/* ── normalisation ────────────────────────────────────────────────────────
 *
 * Case, accents and punctuation are noise for matching. "Café", "cafe" and
 * "CAFE" are one word; "e-mail", "e mail" and "email" are one word. Doing
 * this once per string, in one place, is what keeps every comparison below
 * honest -- a scorer that lowercases in some branches and not others fails
 * in ways that look random from the outside.
 */
export function normalize(s: string): string {
  return (s || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')  // strip combining accents
    .toLowerCase()
    .replace(/[_\-.,/\\|:;()[\]{}'"`!?*+@#$%^&~<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Multi-word expressions that mean ONE thing, collapsed before ranking.
 *
 * WHY THIS EXISTS (measured, not theoretical)
 * -------------------------------------------
 * "todo list" ranked the actual task manager FOURTH on the live catalog. Not
 * a weighting bug: the tokenizer had split a single idea into two words, and
 * then scored them as independent evidence. The word "list" appears in 16 of
 * 77 apps -- almost always inside "listings", where it says nothing about
 * lists -- so three apps that merely contain the substring outvoted the one
 * app that IS a todo list.
 *
 * Weights cannot fix that, and IDF only softens it: as long as "todo list" is
 * two facts instead of one, matching both halves of an accident beats
 * matching the whole meaning. A phrase dictionary is the standard answer --
 * recognise the expression, then search for what it MEANS.
 *
 * Deliberately narrow. Only expressions whose parts mislead on their own go
 * here. "task manager", for one, is left alone precisely because it already
 * works: both words are honest, and Vikunja wins it by a mile. A phrase list
 * that grows past the failures it was measured against becomes a second,
 * invisible ranking system nobody can debug.
 */
const PHRASES: ReadonlyArray<{ words: string[]; as: string }> = [
  { words: ['todo', 'list'], as: 'todo' },
  { words: ['to', 'do', 'list'], as: 'todo' },
  { words: ['to', 'do'], as: 'todo' },
  { words: ['task', 'list'], as: 'todo' },
  { words: ['e', 'mail'], as: 'email' },
  { words: ['data', 'base'], as: 'database' },
  { words: ['word', 'press'], as: 'wordpress' },
  { words: ['spread', 'sheet'], as: 'spreadsheet' },
  { words: ['help', 'desk'], as: 'helpdesk' },
];

export function tokenize(s: string): string[] {
  const n = normalize(s);
  const words = n ? n.split(' ').filter(Boolean) : [];
  if (words.length < 2) return words;

  // Longest phrase first, so "to do list" is not eaten by "to do".
  const out: string[] = [];
  for (let i = 0; i < words.length; ) {
    let matched = false;
    for (const p of PHRASES) {
      if (p.words.length > words.length - i) continue;
      if (p.words.every((w, k) => words[i + k] === w)) {
        out.push(p.as);
        i += p.words.length;
        matched = true;
        break;
      }
    }
    if (!matched) out.push(words[i++]);
  }
  return out;
}

/**
 * Words people type vs. words publishers write.
 *
 * This is deliberately SMALL and hand-picked. A big auto-generated thesaurus
 * makes a store search feel drunk -- it starts returning "close enough"
 * results for precise queries, which is worse than returning nothing. Every
 * entry here is a real vocabulary gap between how the catalog describes
 * itself and how someone looking for it would say it.
 *
 * Bidirectional by construction: each group's members all expand to each
 * other, so the direction of the gap never has to be predicted.
 */
const SYNONYM_GROUPS: string[][] = [
  ['task', 'tasks', 'todo', 'todos', 'kanban', 'board', 'project', 'projects', 'tracker'],
  ['mail', 'email', 'inbox', 'smtp', 'imap', 'newsletter'],
  ['analytics', 'analytic', 'stats', 'statistics', 'metrics', 'traffic', 'insights', 'reporting', 'reports'],
  ['chat', 'messaging', 'messenger', 'message', 'messages'],
  ['ai', 'llm', 'gpt', 'assistant', 'agent', 'agents', 'automation', 'automations'],
  ['storage', 'files', 'file', 'drive', 'bucket', 's3', 'backup', 'backups'],
  ['db', 'database', 'sql', 'postgres', 'postgresql', 'mysql', 'mariadb', 'redis'],
  ['vpn', 'wireguard', 'tunnel', 'network', 'networking'],
  ['dns', 'domain', 'domains', 'nameserver'],
  ['monitor', 'monitoring', 'uptime', 'observability', 'alerts', 'alerting'],
  ['docs', 'documentation', 'wiki', 'notes', 'knowledge'],
  ['crm', 'customers', 'contacts', 'leads', 'sales'],
  ['billing', 'invoice', 'invoices', 'payments', 'payment', 'subscription', 'pricing'],
  ['calendar', 'schedule', 'scheduling', 'events', 'meetings'],
  ['social', 'facebook', 'instagram', 'meta', 'twitter', 'x'],
  ['seo', 'search', 'ranking', 'keywords'],
  ['git', 'github', 'gitlab', 'repo', 'repository', 'repositories', 'code'],
  ['security', 'auth', 'authentication', 'sso', 'oauth', 'permissions', 'rbac'],
  ['support', 'helpdesk', 'tickets', 'ticketing'],
  ['cms', 'blog', 'wordpress', 'website', 'site', 'pages'],
];

const SYNONYMS: Map<string, string[]> = (() => {
  const m = new Map<string, string[]>();
  for (const group of SYNONYM_GROUPS) {
    for (const word of group) {
      const others = group.filter((w) => w !== word);
      m.set(word, [...(m.get(word) || []), ...others]);
    }
  }
  return m;
})();

export function expandSynonyms(token: string): string[] {
  return SYNONYMS.get(token) || [];
}

/* ── typo tolerance ───────────────────────────────────────────────────────
 *
 * Damerau-Levenshtein (edits + TRANSPOSITION) rather than plain Levenshtein,
 * because the overwhelmingly common real-world typo is two swapped letters --
 * "vikjuna", "anaytlics". Plain Levenshtein charges 2 for a swap and would
 * reject exactly the mistakes people actually make.
 *
 * Bounded on purpose: the loop exits as soon as the whole row exceeds `max`,
 * so a long word never costs a full grid, and the allowance scales with
 * length (short words get none -- at 3 letters, one edit is a different word:
 * "dns" vs "dna").
 */
export function editDistance(a: string, b: string, max: number): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;

  let prev2: number[] = [];
  let prev: number[] = Array.from({ length: b.length + 1 }, (_, j) => j);
  let cur: number[] = [];

  for (let i = 1; i <= a.length; i++) {
    cur = new Array(b.length + 1);
    cur[0] = i;
    let rowMin = cur[0];

    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(cur[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
      // transposition: "ab" -> "ba" costs 1, not 2
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prev2[j - 2] + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }

    if (rowMin > max) return max + 1;   // cannot recover: bail out early
    prev2 = prev;
    prev = cur;
  }

  return prev[b.length];
}

/** How many edits a word of this length may absorb before it stops being the
 *  same word. Tuned conservatively: precision beats generosity in a store. */
export function typoBudget(len: number): number {
  if (len <= 3) return 0;
  if (len <= 5) return 1;
  return 2;
}

/* ── field weights ────────────────────────────────────────────────────────
 *
 * A hit in a name is not a hit in a paragraph. These numbers encode one
 * belief: the more deliberately a publisher had to choose a word, the more it
 * means. A name is chosen once and agonised over; a description is prose and
 * every app in the store says "simple", "powerful" and "your data".
 *
 * The spread is wide on purpose. If description matches scored anywhere near
 * name matches, a long-winded listing would outrank the app you typed the
 * name of -- the single most common way store search loses trust.
 */
const WEIGHTS = {
  name: 100,
  id: 70,
  keyword: 55,
  tool: 45,
  category: 30,
  developer: 25,
  summary: 22,
  description: 9,
} as const;

type FieldName = keyof typeof WEIGHTS;

/** How a token matched a field, as a multiplier on that field's weight. */
const MATCH = {
  exact: 1,      // the whole field, or a whole word in it
  prefix: 0.78,  // "anal" -> "analytics": what live typing looks like
  infix: 0.42,   // "lytic" -> "analytics": real, but much weaker evidence
  fuzzy: 0.34,   // within the typo budget
  synonym: 0.6,  // matched through the vocabulary map
} as const;

/**
 * Score ONE query token against ONE field's text.
 *
 * Returns the best evidence found, not the sum: a token that appears eight
 * times in a description is not eight times more relevant, and rewarding
 * repetition is how keyword-stuffed listings float to the top of a store.
 * This is the anti-spam property, and it is structural rather than a filter.
 */
/**
 * Where a TYPO may be forgiven.
 *
 * Only in fields that are essentially NAMES a person types FROM MEMORY and
 * can misremember: the app's name, its id, its tags, its tool names, its
 * developer.
 *
 * Not in prose. Measured on the live catalog: allowing edit distance inside
 * summaries made "chart" match the word "chat" (distance 1) and answered a
 * question about graphs with three messaging apps. A description is hundreds
 * of words the user never typed, so every one of them is another chance to
 * be accidentally within one keystroke of the query. The longer the text, the
 * more certain that coincidence becomes -- fuzzy matching over prose is not a
 * feature with a tuning problem, it is noise with a probability.
 *
 * Not in `category` either, for a different reason: categories are not typed
 * at all, they are 22 clickable pills sitting directly above the grid. Nobody
 * misspells a button. Measured: leaving it in was the last thing keeping
 * "chart" bound to the "chat" category.
 */
const FUZZY_FIELDS: ReadonlySet<FieldName> = new Set<FieldName>([
  'name', 'id', 'keyword', 'tool', 'developer',
]);

/**
 * Where a SYNONYM may be believed -- the same argument as FUZZY_FIELDS, for
 * the same reason, and it was the missing half of it.
 *
 * A synonym is an inference: the user typed one word, we search for a
 * different one they did not type. Applying an inference to a NAME is safe --
 * names are short, deliberate, and a hit means the publisher really did call
 * it that. Applying it to a DESCRIPTION is not: prose is hundreds of generic
 * words, so an expanded token will eventually appear in almost any listing,
 * and the match says nothing about what the app IS.
 *
 * Measured on the live catalog (2026-08-23): searching "crm" returned Mail
 * Client, Stripe Connector and WordPress Hub -- none of them a CRM. The group
 * ['crm','customers','contacts','leads','sales'] expanded into their
 * descriptions, where "customers" and "sales" are simply ordinary business
 * words. Three wrong answers, stated with total confidence, and the
 * cross-tab hint then stayed silent because the installed tab believed it had
 * already answered.
 *
 * `category` stays IN: it is a controlled 22-value vocabulary, not prose, so
 * "crm" -> a sales-ish category is a real inference rather than a coincidence.
 *
 * `tool` is OUT, and that was the other half of the same bug. Tool names are
 * internal API identifiers, not the app describing itself. Measured on the
 * live catalog (2026-08-23): "crm" reached Stripe through `list_customers`,
 * Mail Client through `sync_contacts`, and WordPress Hub through
 * `create_customer` -- WooCommerce and billing plumbing, not one CRM among
 * them. Expanding a typed word into a synonym and then matching THAT against
 * a function name stacks two inferences on top of each other, which is
 * exactly the mistake the fuzzy rules above already refuse to make.
 *
 * Typing a tool name DIRECTLY still works. This restricts inference, not the
 * literal search.
 */
const SYNONYM_FIELDS: ReadonlySet<FieldName> = new Set<FieldName>([
  'name', 'id', 'keyword', 'category',
]);

function scoreToken(
  token: string,
  fieldWords: string[],
  fieldText: string,
  allowFuzzy: boolean,
): number {
  if (!token || !fieldText) return 0;

  // Whole-field or whole-word equality: the strongest signal there is.
  if (fieldText === token) return MATCH.exact;
  if (fieldWords.includes(token)) return MATCH.exact;

  let best = 0;
  for (const w of fieldWords) {
    if (w.startsWith(token)) { best = Math.max(best, MATCH.prefix); continue; }
    if (token.length >= 3 && w.includes(token)) best = Math.max(best, MATCH.infix);
  }
  if (best >= MATCH.prefix) return best;

  // Acronyms: "ga" -> "Google Analytics", "wp" -> "WordPress Blogger".
  if (token.length >= 2 && fieldWords.length >= 2) {
    const initials = fieldWords.map((w) => w[0]).join('');
    if (initials === token) return MATCH.exact;
    if (initials.startsWith(token)) return MATCH.prefix;
  }

  // Typos, last: only when nothing cleaner matched, only within budget, and
  // only in name-like fields (see FUZZY_FIELDS -- prose is excluded because
  // any long text is eventually one keystroke away from any short query).
  const budget = allowFuzzy ? typoBudget(token.length) : 0;
  if (budget > 0) {
    for (const w of fieldWords) {
      if (Math.abs(w.length - token.length) > budget) continue;
      if (editDistance(token, w, budget) <= budget) {
        best = Math.max(best, MATCH.fuzzy);
        break;
      }
    }
  }

  return best;
}

/** Pre-split a document's fields once per search, not once per token. */
interface PreparedField {
  field: FieldName;
  words: string[];
  text: string;
}

function prepare(doc: SearchDoc): PreparedField[] {
  const out: PreparedField[] = [];
  const push = (field: FieldName, raw?: string | null) => {
    const text = normalize(raw || '');
    if (text) out.push({ field, words: text.split(' '), text });
  };

  push('name', doc.name);
  push('id', doc.id);
  push('category', doc.category);
  push('developer', doc.developer);
  push('summary', doc.summary);
  // Long text is capped: past a few hundred characters a description is
  // boilerplate, and scanning all of it per keystroke buys nothing.
  push('description', (doc.description || '').slice(0, 600));
  for (const k of doc.keywords || []) push('keyword', k);
  for (const t of doc.tools || []) push('tool', t);

  return out;
}

/**
 * Score one document against one query.
 *
 * COVERAGE IS THE POINT. Every query token must find SOMETHING, or the
 * document loses hard: for "task tracker", an app matching only "task" is a
 * weaker answer than one matching both words, no matter how heavily that one
 * word scored. Multi-word queries are how people describe what they want
 * rather than name it, so getting this wrong makes the engine feel dumb
 * exactly when someone is asking it something interesting.
 */
export function scoreDoc(
  doc: SearchDoc,
  tokens: string[],
): { score: number; fields: string[]; hits: boolean[]; per: number[] } {
  if (tokens.length === 0) return { score: 0, fields: [], hits: [], per: [] };

  const fields = prepare(doc);
  const hitFields = new Map<FieldName, number>();
  /** Per-query-token: did THIS document understand that word at all? */
  const hits: boolean[] = new Array(tokens.length).fill(false);
  /**
   * Per-query-token: how WELL it matched, kept separate instead of summed.
   *
   * `searchDocs` re-weights these by how rare each word is in the catalog, and
   * that is impossible once the contributions have been added together.
   */
  const per: number[] = new Array(tokens.length).fill(0);
  let total = 0;
  let covered = 0;

  for (let ti = 0; ti < tokens.length; ti++) {
    const token = tokens[ti];
    let bestForToken = 0;
    let bestField: FieldName | null = null;

    for (const f of fields) {
      const m = scoreToken(token, f.words, f.text, FUZZY_FIELDS.has(f.field));
      if (m > 0) {
        const v = m * WEIGHTS[f.field];
        if (v > bestForToken) { bestForToken = v; bestField = f.field; }
      }
    }

    // Synonyms are tried only when the token itself found nothing: they are a
    // safety net for vocabulary gaps, not a way to widen an already-good hit.
    if (bestForToken === 0) {
      for (const syn of expandSynonyms(token)) {
        for (const f of fields) {
          // Prose is excluded (see SYNONYM_FIELDS): an inferred word found in
          // a description is a coincidence, not evidence about the app.
          if (!SYNONYM_FIELDS.has(f.field)) continue;
          // `false`: a synonym is already an inference. Allowing a TYPO of an
          // inferred word stacks two guesses and starts matching things the
          // user never asked for.
          const m = scoreToken(syn, f.words, f.text, false);
          if (m > 0) {
            const v = m * MATCH.synonym * WEIGHTS[f.field];
            if (v > bestForToken) { bestForToken = v; bestField = f.field; }
          }
        }
      }
    }

    if (bestForToken > 0 && bestField) {
      total += bestForToken;
      covered++;
      hits[ti] = true;
      per[ti] = bestForToken;
      hitFields.set(bestField, Math.max(hitFields.get(bestField) || 0, bestForToken));
    }
  }

  if (covered === 0) return { score: 0, fields: [], hits, per };

  // NOTE: no coverage penalty here. It cannot be applied correctly from
  // inside a single document -- see `searchDocs`, which knows which query
  // words the CATALOG as a whole understands.
  const ordered = [...hitFields.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([f]) => f);

  return { score: total, fields: ordered, hits, per };
}

/**
 * Quality signal, used ONLY to separate documents that already matched
 * comparably well.
 *
 * Deliberately tiny and logarithmic. Popularity must never outrank relevance
 * -- that is how a store starts answering "the thing everyone installs"
 * instead of "the thing you asked for" -- but between two equally good
 * matches, the one 400 people use and rate 4.8 is the better suggestion.
 */
function qualityBoost(doc: SearchDoc): number {
  const installs = Math.log10(1 + Math.max(0, doc.installs || 0)) * 1.6;
  const rating = doc.rating ? (doc.rating - 3) * 0.8 : 0;
  const featured = doc.featured ? 1.2 : 0;
  return installs + rating + featured;
}

/**
 * Rank documents against a query.
 *
 * An EMPTY query is not "no results": it is browsing, and the right order for
 * browsing is quality, not alphabet. This is what lets one search box serve
 * both the launcher's resting state and an active search.
 *
 * WHY THE COVERAGE PENALTY LIVES HERE AND NOT IN `scoreDoc`
 * ---------------------------------------------------------
 * Multi-word queries should demand ALL their words: for "task tracker", an
 * app matching only "task" is a weaker answer than one matching both. That
 * rule is right, and it used to be applied per document -- which made it
 * wrong in one specific, very common case.
 *
 * Measured on the live catalog: "todo list" failed to surface the Vikunja
 * task manager. Not because "todo" missed -- it hit, through the synonym
 * group -- but because the word "list" appears in NO app in the catalog, and
 * every candidate was then penalised to a quarter of its score for missing a
 * word that was impossible to match. The steepest penalty in the engine was
 * being applied for the catalog's vocabulary gap, not the document's.
 *
 * A single document cannot tell "I am missing this word" from "this word does
 * not exist here". The corpus can. So the pass below first asks which query
 * words ANY document understood, then scores coverage against only those.
 * A word nobody knows stops being a penalty and quietly becomes context;
 * a word somebody knows still costs everyone who missed it.
 */
export function searchDocs<T extends SearchDoc>(docs: T[], query: string): Scored<T>[] {
  const tokens = tokenize(query);

  if (tokens.length === 0) {
    return docs
      .map((doc, i) => ({ doc, score: qualityBoost(doc), fields: [] as string[], i }))
      .sort((a, b) => (b.score - a.score) || (a.i - b.i))
      .map(({ doc, score, fields }) => ({ doc, score, fields }));
  }

  // Pass 1: raw per-token scores, plus which tokens each document understood.
  const raw = docs.map((doc, i) => ({ ...scoreDoc(doc, tokens), doc, i }));

  /**
   * How many documents understood each query word.
   *
   * This is the corpus knowledge a single document cannot have, and it answers
   * two different questions at once:
   *   - df = 0  -> nobody knows this word; it must not penalise anyone.
   *   - df high -> everybody knows it; it barely narrows anything, so it
   *                must not outvote the rare word next to it.
   */
  const df: number[] = new Array(tokens.length).fill(0);
  for (const r of raw) {
    if (r.score <= 0) continue;
    for (let t = 0; t < tokens.length; t++) if (r.hits[t]) df[t]++;
  }

  const n = docs.length || 1;
  /**
   * Inverse document frequency, the standard retrieval weight, and the reason
   * "todo list" now finds the task manager.
   *
   * Measured on the live 77-app catalog: "todo" is understood by a handful of
   * apps, while "list" appears in 16 -- inside words like "listings", where it
   * means nothing about lists. Scored as equals, the common word dominated the
   * rare one and the actual answer (Vikunja) ranked fourth behind three apps
   * that merely say "list" somewhere in their prose.
   *
   * log(1 + n/df) keeps this gentle: a word half the catalog knows still
   * counts, it just stops shouting over the word that identifies the intent.
   */
  const idf = df.map((d) => (d > 0 ? Math.log(1 + n / d) : 0));
  const idfTotal = idf.reduce((a, b) => a + b, 0);

  // Pass 2: weight each token's contribution by its rarity, then penalise
  // coverage against the words that were actually gettable.
  return raw
    .map((r) => {
      if (r.score <= 0) return { ...r, score: 0 };

      let weighted = 0;
      let gotIdf = 0;
      for (let t = 0; t < tokens.length; t++) {
        if (!r.hits[t]) continue;
        weighted += r.per[t] * idf[t];
        gotIdf += idf[t];
      }

      // Coverage measured in MEANING, not in word count: missing the word that
      // carries the query costs far more than missing a filler word.
      const coverage = idfTotal > 0 ? gotIdf / idfTotal : 1;
      return { ...r, score: weighted * coverage * coverage + qualityBoost(r.doc) };
    })
    .filter((r) => r.score > 0)
    // Stable ties: equal scores keep input order rather than reshuffling as
    // the user types another character.
    .sort((a, b) => (b.score - a.score) || (a.i - b.i))
    .map(({ doc, score, fields }) => ({ doc, score, fields }));
}
