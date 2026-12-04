import { describe, it, expect } from 'vitest';
import {
  searchDocs,
  normalize,
  tokenize,
  editDistance,
  typoBudget,
  type SearchDoc,
} from './store-search';

/**
 * These tests are the specification of "search that actually helps".
 *
 * Each case below is a query that the OLD search (substring over name + id)
 * answered with NOTHING while the catalog plainly contained the answer. They
 * are written as behaviour -- "looking for X finds Y" -- rather than as
 * assertions about scores, so the weights can be retuned without rewriting
 * the suite. What must not change is which app wins.
 */

const CATALOG: SearchDoc[] = [
  {
    id: 'vikunja',
    name: 'Vikunja',
    summary: 'Self-hosted task management and kanban boards',
    description:
      'Organise work with lists, kanban boards, gantt charts and reminders. Assign tasks to teams and track deadlines.',
    keywords: ['tasks', 'todo', 'kanban', 'project management'],
    category: 'Productivity',
    tools: ['create_task', 'list_projects', 'upload_task_attachment'],
    developer: 'Imperal',
    installs: 420,
    rating: 4.6,
  },
  {
    id: 'matomo-analytics',
    name: 'Matomo Analytics',
    summary: 'Privacy-first web analytics',
    description:
      'Traffic reports, visitor behaviour, conversion goals and campaign attribution without third-party tracking.',
    keywords: ['analytics', 'statistics', 'traffic', 'visitors'],
    category: 'Analytics',
    tools: ['get_traffic', 'get_audience', 'get_goals'],
    developer: 'Imperal',
    installs: 310,
    rating: 4.4,
  },
  {
    id: 'meta-social',
    name: 'Meta Social',
    summary: 'Schedule posts to Facebook and Instagram',
    description:
      'Publish and schedule social media content, read comments and track engagement across pages.',
    keywords: ['social media', 'facebook', 'instagram', 'posts'],
    category: 'Marketing',
    tools: ['create_post', 'list_comments', 'get_insights'],
    developer: 'Imperal',
    installs: 190,
    rating: 4.1,
  },
  {
    id: 'mail-client',
    name: 'Mail Client',
    summary: 'Read and send email from the panel',
    description: 'A full mailbox: compose, reply, attachments, folders and search.',
    keywords: ['email', 'inbox', 'smtp', 'imap'],
    category: 'Productivity',
    tools: ['send_message', 'list_messages'],
    developer: 'Imperal',
    installs: 260,
    rating: 4.2,
  },
  {
    id: 'file-reader',
    name: 'File Reader',
    summary: 'Extract text from documents and images',
    description: 'Reads PDF, DOCX, XLSX and images with OCR, returning plain text.',
    keywords: ['ocr', 'pdf', 'documents'],
    category: 'Utilities',
    tools: ['read_file', 'render_file_content'],
    developer: 'Imperal',
    installs: 150,
    rating: 4.0,
  },
  {
    // The spam case: a listing that repeats a popular word many times and is
    // very widely installed, but is genuinely about something else.
    id: 'popular-crm',
    name: 'Popular CRM',
    summary: 'Customer relationship management',
    description:
      'analytics analytics analytics analytics analytics analytics reporting dashboards analytics',
    keywords: ['crm', 'sales'],
    category: 'Sales',
    tools: ['create_lead'],
    developer: 'Someone',
    installs: 9000,
    rating: 4.9,
    featured: true,
  },
];

const top = (q: string) => searchDocs(CATALOG, q)[0]?.doc.id;
const ids = (q: string) => searchDocs(CATALOG, q).map((r) => r.doc.id);

describe('normalisation', () => {
  it('folds case, accents and punctuation into one form', () => {
    expect(normalize('Café-Manager')).toBe('cafe manager');
    expect(normalize('E-Mail')).toBe('e mail');
    expect(normalize('  Multi   Space  ')).toBe('multi space');
  });

  it('tokenizes on the normalised form', () => {
    expect(tokenize('Meta-Social/Posts')).toEqual(['meta', 'social', 'posts']);
    expect(tokenize('   ')).toEqual([]);
  });
});

describe('typo tolerance', () => {
  it('charges ONE edit for a transposition, not two', () => {
    // The single most common real typo. Plain Levenshtein would say 2.
    expect(editDistance('vikjuna', 'vikunja', 2)).toBeLessThanOrEqual(2);
    expect(editDistance('ab', 'ba', 2)).toBe(1);
  });

  it('bails out early instead of computing a full grid', () => {
    expect(editDistance('short', 'a-completely-different-string', 2)).toBeGreaterThan(2);
  });

  it('gives short words no budget -- 3 letters apart is a different word', () => {
    expect(typoBudget(3)).toBe(0);
    expect(typoBudget(5)).toBe(1);
    expect(typoBudget(9)).toBe(2);
  });
});

describe('finding apps by what they DO, not what they are called', () => {
  it('"todo list" finds Vikunja (the word is in its keywords, not its name)', () => {
    expect(top('todo list')).toBe('vikunja');
  });

  it('"kanban" finds Vikunja through its summary', () => {
    expect(top('kanban')).toBe('vikunja');
  });

  it('"gantt" finds Vikunja through its long description', () => {
    expect(top('gantt')).toBe('vikunja');
  });

  it('"ocr" finds File Reader', () => {
    expect(top('ocr')).toBe('file-reader');
  });

  it('"instagram" finds Meta Social', () => {
    expect(top('instagram')).toBe('meta-social');
  });

  it('a tool name finds the app that exposes it', () => {
    expect(top('upload_task_attachment')).toBe('vikunja');
    expect(top('get_goals')).toBe('matomo-analytics');
  });
});

describe('vocabulary gaps between users and publishers', () => {
  it('"e-mail" finds the app that says "email"', () => {
    expect(top('e-mail')).toBe('mail-client');
  });

  it('"stats" finds the app that says "analytics"', () => {
    // Synonym expansion: nobody writes "stats" in a listing.
    expect(ids('stats')).toContain('matomo-analytics');
  });

  it('"task tracker" finds the task app', () => {
    expect(top('task tracker')).toBe('vikunja');
  });
});

describe('typos still find the app', () => {
  it('"vikuna" (missing letter) finds Vikunja', () => {
    expect(top('vikuna')).toBe('vikunja');
  });

  it('"vikjuna" (swapped letters) finds Vikunja', () => {
    expect(top('vikjuna')).toBe('vikunja');
  });

  it('"anaytlics" finds Matomo Analytics', () => {
    expect(top('anaytlics')).toBe('matomo-analytics');
  });
});

describe('live typing: prefixes rank before buried substrings', () => {
  it('"mat" puts Matomo first', () => {
    expect(top('mat')).toBe('matomo-analytics');
  });

  it('"file" puts File Reader first', () => {
    expect(top('file')).toBe('file-reader');
  });
});

describe('relevance beats popularity -- the trust property', () => {
  it('a keyword-stuffed 9000-install listing does NOT win "analytics"', () => {
    // Popular CRM says "analytics" nine times and has 20x the installs.
    // Matomo Analytics IS analytics. If this ever flips, the store has
    // started answering "what everyone installs" instead of "what you asked".
    expect(top('analytics')).toBe('matomo-analytics');
  });

  it('repetition inside one field does not stack', () => {
    const once: SearchDoc = { id: 'a', name: 'A', description: 'reporting' };
    const many: SearchDoc = {
      id: 'b',
      name: 'B',
      description: 'reporting reporting reporting reporting reporting',
    };
    const [first, second] = searchDocs([once, many], 'reporting');
    expect(first.score).toBe(second.score);
  });

  it('but popularity DOES break a tie between equal matches', () => {
    const quiet: SearchDoc = { id: 'quiet', name: 'Widget', installs: 1 };
    const loved: SearchDoc = { id: 'loved', name: 'Widget', installs: 5000, rating: 4.9 };
    expect(searchDocs([quiet, loved], 'widget')[0].doc.id).toBe('loved');
  });
});

describe('multi-word queries', () => {
  it('requires the query to be substantially covered', () => {
    // "social media scheduler" -> Meta Social, not everything with "media".
    expect(top('social media scheduler')).toBe('meta-social');
  });

  it('an unrelated query returns nothing rather than a weak guess', () => {
    // Precision matters more than recall in a store: a wrong answer with a
    // confident layout is worse than an honest empty state.
    expect(searchDocs(CATALOG, 'quantum cryptography mining rig')).toHaveLength(0);
  });
});

describe('browsing (empty query)', () => {
  it('orders by quality instead of returning nothing', () => {
    const all = searchDocs(CATALOG, '');
    expect(all).toHaveLength(CATALOG.length);
    expect(all[0].doc.id).toBe('popular-crm'); // 9000 installs, featured, 4.9
  });

  it('does not drop any document', () => {
    expect(searchDocs(CATALOG, '   ').map((r) => r.doc.id).sort())
      .toEqual(CATALOG.map((d) => d.id).sort());
  });
});

describe('explainability', () => {
  it('reports which fields carried the match', () => {
    const [hit] = searchDocs(CATALOG, 'kanban');
    expect(hit.fields.length).toBeGreaterThan(0);
    // It matched prose/keywords, not the name -- and can say so.
    expect(hit.fields.some((f) => ['keyword', 'summary', 'description'].includes(f))).toBe(true);
  });
});

/**
 * The three rules below were each written against a MEASURED failure on the
 * live 77-app catalog, not against a hypothetical. Every one of them was a
 * case where the engine returned something confidently wrong.
 */
describe('phrases are one idea, not two words', () => {
  it('"todo list" finds the task manager', () => {
    // Measured failure: Vikunja ranked FOURTH. "list" occurs in 16 of 77 live
    // apps -- nearly always inside "listings", meaning nothing about lists --
    // so apps that matched both halves of an accident beat the app that
    // matched the whole meaning.
    expect(searchDocs(CATALOG, 'todo list')[0].doc.id).toBe('vikunja');
  });

  it('collapses the expression before ranking sees it', () => {
    expect(tokenize('todo list')).toEqual(['todo']);
    expect(tokenize('to do list')).toEqual(['todo']);
    // Longest phrase wins: "to do list" must not be eaten by "to do".
    expect(tokenize('e mail')).toEqual(['email']);
  });

  it('leaves ordinary multi-word queries alone', () => {
    // The dictionary is narrow on purpose. "task manager" is two honest words
    // and already works; collapsing it would hide a working path behind a
    // second, invisible ranking system.
    expect(tokenize('task manager')).toEqual(['task', 'manager']);
    expect(searchDocs(CATALOG, 'task manager')[0].doc.id).toBe('vikunja');
  });
});

describe('typos are forgiven in names, never in prose', () => {
  it('still forgives a misspelled app name', () => {
    expect(searchDocs(CATALOG, 'vikunia')[0].doc.id).toBe('vikunja');
    expect(searchDocs(CATALOG, 'matomu')[0].doc.id).toBe('matomo-analytics');
  });

  it('does not invent a match from a near-miss inside a description', () => {
    // Measured failure: "chart" matched the word "chat" (edit distance 1) in
    // prose and answered a question about graphs with three messaging apps.
    // A description is hundreds of words the user never typed; each one is
    // another chance to land one keystroke from the query.
    expect(searchDocs(CATALOG, 'reminded')).toHaveLength(0);
  });
});

describe('a word the catalog does not know penalises nobody', () => {
  it('does not bury a good match behind an unmatchable word', () => {
    // Coverage is judged against the words that were actually gettable. A
    // single document cannot tell "I am missing this word" from "this word
    // exists nowhere"; the corpus can.
    const plain = searchDocs(CATALOG, 'kanban');
    const withGhost = searchDocs(CATALOG, 'kanban zzzqqq');
    expect(withGhost[0].doc.id).toBe('vikunja');
    expect(withGhost[0].score).toBeGreaterThan(plain[0].score * 0.9);
  });

  it('still demands every word the catalog DOES know', () => {
    // The rule must not become "any one word will do". Both of these words
    // exist in the catalog, and no single app has both.
    expect(searchDocs(CATALOG, 'kanban instagram')[0].score)
      .toBeLessThan(searchDocs(CATALOG, 'kanban')[0].score);
  });
});

/**
 * Regression: an inferred word found in PROSE is a coincidence, not evidence.
 *
 * Measured on the live catalog (2026-08-23): searching "crm" returned Mail
 * Client, Stripe Connector and WordPress Hub -- none of them a CRM. The
 * synonym group ['crm','customers','contacts','leads','sales'] was being
 * expanded into descriptions, where "customers" and "sales" are ordinary
 * business words that almost any listing happens to contain.
 *
 * Two things were wrong at once, which is why it mattered: the answers were
 * confidently wrong, AND the cross-tab hint went silent, because the
 * installed tab believed it had already answered the question.
 */
describe('synonyms are believed in names, not in prose', () => {
  const DOCS: SearchDoc[] = [
    {
      id: 'mail',
      name: 'Mail Client',
      summary: 'Read and send email',
      // "customers" and "sales" appear here purely as business prose.
      description:
        'Write to your customers, follow up on sales conversations and keep every thread in one inbox.',
      keywords: ['mail', 'email'],
      category: 'Communication',
      tools: ['send_mail'],
      developer: 'Imperal',
      installs: 900,
      rating: 4.8,
    },
    {
      id: 'hubspot-connector',
      name: 'HubSpot CRM Connector',
      summary: 'Sync contacts and deals with HubSpot',
      description: 'Two-way sync of companies, deals and pipeline stages.',
      keywords: ['crm', 'hubspot'],
      category: 'Sales',
      tools: ['sync_contacts'],
      developer: 'Imperal',
      installs: 120,
      rating: 4.3,
    },
  ];

  it('"crm" finds the CRM and not the mail app', () => {
    const hits = searchDocs(DOCS, 'crm');
    const ids = hits.map((h) => h.doc.id);
    expect(ids[0]).toBe('hubspot-connector');
    expect(ids).not.toContain('mail');
  });

  it('the real word still wins when it is genuinely the subject', () => {
    // Guard against over-correcting: "email" must still find the mail app.
    const ids = searchDocs(DOCS, 'email').map((h) => h.doc.id);
    expect(ids[0]).toBe('mail');
  });

  /**
   * The same bug arrived by a second road: TOOL NAMES.
   *
   * Measured on the live catalog, "crm" reached Stripe via `list_customers`,
   * Mail Client via `sync_contacts` and WordPress Hub via `create_customer`.
   * A tool name is an internal API identifier, not the app describing itself,
   * so believing a SYNONYM of it is two guesses stacked -- and it produced
   * three confident answers that were all wrong.
   */
  const TOOLED: SearchDoc[] = [
    {
      id: 'stripe-connector',
      name: 'Stripe',
      summary: 'Payments and billing',
      description: 'Charge cards, manage subscriptions and reconcile payouts.',
      keywords: [],
      category: 'Payments',
      // The trap: a synonym of "crm" sits inside these identifiers.
      tools: ['list_customers', 'create_customer', 'list_payment_intents'],
      developer: 'Imperal',
      installs: 800,
      rating: 4.7,
    },
    {
      id: 'lofty-connector',
      name: 'Lofty',
      summary: 'Real-estate CRM',
      description: 'Leads, pipelines and follow-ups for property teams.',
      keywords: ['crm'],
      category: 'CRM',
      tools: ['create_lead', 'list_leads'],
      developer: 'Imperal',
      installs: 60,
      rating: 4.1,
    },
  ];

  it('"crm" does not reach an app through its function names', () => {
    const ids = searchDocs(TOOLED, 'crm').map((h) => h.doc.id);
    expect(ids[0]).toBe('lofty-connector');
    expect(ids).not.toContain('stripe-connector');
  });

  it('typing a tool name directly still finds the app', () => {
    // Inference is restricted; the literal search must be untouched.
    const ids = searchDocs(TOOLED, 'list_customers').map((h) => h.doc.id);
    expect(ids[0]).toBe('stripe-connector');
  });
});
