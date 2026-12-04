import { gatewayUrl } from "@/lib/endpoints";
// Server-side marketplace API helpers
const SVC = process.env.IMPERAL_SERVICE_TOKEN || process.env.AUTH_SERVICE_TOKEN || '';

export interface MarketplaceApp {
  app_id: string;
  display_name: string;
  short_description: string;
  description?: string;
  long_description?: string;
  /** Raw stored category, kept as-is for anything that already reads it. */
  category: string;
  /** Canonical id + display text resolved by the gateway (see /v1/marketplace
   *  /categories). Prefer `category_name` over `category` for rendering:
   *  titlecasing the raw id here is what produced "Developer-tools". Optional,
   *  so an older gateway still renders via the fallback. */
  category_id?: string;
  category_name?: string;
  category_icon?: string;
  category_group?: string;
  icon?: string;
  screenshots?: string[];
  website_url?: string;
  support_url?: string;
  git_url?: string;
  pricing_model: string;
  pricing_config?: Record<string, any>;
  install_count: number;
  total_actions: number;
  avg_rating: number;
  review_count: number;
  featured: boolean;
  tags: string[];
  developer_id: string;
  developer_name: string;
  developer_nickname?: string;
  developer_email?: string;
  developer_tier?: string;
  developer_apps_count?: number;
  developer_joined?: string;
  tools?: Array<{ name: string; description?: string; price?: number }>;
  version?: string;
  changelog?: string;
  tool_count?: number;
  price_range?: [number, number] | null;
  is_installed?: boolean;
  created_at: string;
  updated_at?: string;
}

export interface MarketplaceListResponse {
  apps: MarketplaceApp[];
  total: number;
  page: number;
  per_page: number;
  pages: number;
}

export interface Review {
  id: number;
  app_id: string;
  user_id: string;
  user_name: string;
  rating: number;
  title: string;
  body: string;
  verified_usage: boolean;
  usage_actions: number;
  helpful_count: number;
  is_edited: boolean;
  is_own: boolean;
  editable: boolean;
  user_voted: boolean | null;
  created_at: string;
  updated_at: string;
}

export interface ReviewsResponse {
  reviews: Review[];
  total: number;
  page: number;
  per_page: number;
  distribution: Record<number, number>;
}

export interface DeveloperProfile {
  developer_id: string;
  name: string;
  tier: string;
  joined: string | null;
  apps_count: number;
  total_actions: number;
  total_installs: number;
  apps: MarketplaceApp[];
}

function headers(): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (SVC) h['X-Service-Token'] = SVC;
  return h;
}

function qs(userId?: string): string {
  return userId ? `user_id=${encodeURIComponent(userId)}` : '';
}

export async function fetchApps(params: {
  search?: string; category?: string; sort?: string;
  page?: number; per_page?: number; userId?: string;
}): Promise<MarketplaceListResponse> {
  const sp = new URLSearchParams();
  if (params.search) sp.set('search', params.search);
  if (params.category) sp.set('category', params.category);
  if (params.sort) sp.set('sort', params.sort);
  if (params.page) sp.set('page', String(params.page));
  if (params.per_page) sp.set('per_page', String(params.per_page));
  // Forward the acting user so the gateway populates per-user `is_installed`
  // on the listing (AA-FU-7: X-Acting-User header is the preferred form).
  const h = headers();
  if (params.userId) h['X-Acting-User'] = params.userId;
  const res = await fetch(`${gatewayUrl()}/v1/marketplace/apps?${sp}`, {
    headers: h, cache: 'no-store',
  });
  if (!res.ok) return { apps: [], total: 0, page: 1, per_page: 20, pages: 0 };
  return res.json();
}

export async function fetchApp(appId: string, userId?: string): Promise<MarketplaceApp | null> {
  const q = qs(userId);
  const res = await fetch(`${gatewayUrl()}/v1/marketplace/apps/${appId}${q ? '?' + q : ''}`, {
    headers: headers(), cache: 'no-store',
  });
  if (!res.ok) return null;
  return res.json();
}

export async function fetchFeatured(limit = 6): Promise<MarketplaceApp[]> {
  const res = await fetch(`${gatewayUrl()}/v1/marketplace/featured?limit=${limit}`, {
    headers: headers(), cache: 'no-store',
  });
  if (!res.ok) return [];
  return res.json();
}

/** One entry of GET /v1/marketplace/categories.
 *
 *  `category` is the canonical id used for filtering; `name`, `icon` and the
 *  group fields are display data the gateway resolves per language. They are
 *  optional so the panel still renders against an older gateway that returns
 *  only category+count.
 *
 *  Clients must NOT keep their own emoji/label map: a local map keyed by the
 *  raw string is what previously rendered the same category twice, decorated
 *  under one spelling and bare under another. */
export interface MarketplaceCategoryCount {
  category: string;
  count: number;
  name?: string;
  description?: string;
  icon?: string;
  group?: string;
  group_name?: string;
}

export async function fetchCategories(lang?: string, all = false): Promise<MarketplaceCategoryCount[]> {
  const params = new URLSearchParams();
  if (lang) params.set('lang', lang);
  if (all) params.set('all', 'true');
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await fetch(`${gatewayUrl()}/v1/marketplace/categories${qs}`, {
    headers: headers(), cache: 'no-store',
  });
  if (!res.ok) return [];
  return res.json();
}

export async function fetchReviews(appId: string, sort = 'helpful', page = 1, userId?: string): Promise<ReviewsResponse> {
  const sp = new URLSearchParams({ sort, page: String(page) });
  if (userId) sp.set('user_id', userId);
  const res = await fetch(`${gatewayUrl()}/v1/marketplace/apps/${appId}/reviews?${sp}`, {
    headers: headers(), cache: 'no-store',
  });
  if (!res.ok) return { reviews: [], total: 0, page: 1, per_page: 20, distribution: {} };
  return res.json();
}

export async function fetchDeveloper(developerId: string, userId?: string): Promise<DeveloperProfile | null> {
  // Forward the acting user so the gateway populates per-user is_installed on
  // the developer's apps (same as fetchApps), correct Install/Uninstall state.
  const h = headers();
  if (userId) h['X-Acting-User'] = userId;
  const res = await fetch(`${gatewayUrl()}/v1/marketplace/developer/${developerId}`, {
    headers: h, cache: 'no-store',
  });
  if (!res.ok) return null;
  return res.json();
}


export interface MarketplaceStats {
  total_apps: number;
  total_installs: number;
  total_actions: number;
}

export async function fetchMarketplaceStats(): Promise<MarketplaceStats> {
  const res = await fetch(`${gatewayUrl()}/v1/marketplace/stats`, { headers: headers(), cache: 'no-store' });
  if (!res.ok) return { total_apps: 0, total_installs: 0, total_actions: 0 };
  return res.json();
}
