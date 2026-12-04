'use client';
import AppIcon from '@/components/AppIcon';

import { useState, useCallback, useEffect, useRef } from 'react';
import Link from 'next/link';
import type { MarketplaceApp, ReviewsResponse, Review } from '@/lib/marketplace';

const STAR_PATH = 'M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z';

function Stars({ rating, size = 'sm' }: { rating: number; size?: 'sm' | 'md' | 'lg' }) {
  const sz = size === 'lg' ? 'w-5 h-5' : size === 'md' ? 'w-4 h-4' : 'w-3 h-3';
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((s) => (
        <svg key={s} className={`${sz} ${rating >= s ? 'text-yellow-400' : rating >= s - 0.5 ? 'text-yellow-400/50' : 'text-subtle'}`} fill="currentColor" viewBox="0 0 20 20"><path d={STAR_PATH} /></svg>
      ))}
    </span>
  );
}

function ClickableStars({ rating, onChange }: { rating: number; onChange: (n: number) => void }) {
  const [hover, setHover] = useState(0);
  return (
    <span className="inline-flex items-center gap-1" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((s) => (
        <button key={s} type="button" onClick={() => onChange(s)} onMouseEnter={() => setHover(s)} className="p-0.5 cursor-pointer">
          <svg className={`w-6 h-6 transition-colors ${s <= (hover || rating) ? 'text-yellow-400' : 'text-subtle hover:text-yellow-400/50'}`} fill="currentColor" viewBox="0 0 20 20"><path d={STAR_PATH} /></svg>
        </button>
      ))}
    </span>
  );
}

function fmt(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K';
  return n.toLocaleString();
}

function timeAgo(d: string): string {
  const sec = Math.floor((Date.now() - new Date(d).getTime()) / 1000);
  if (sec < 60) return 'just now';
  if (sec < 3600) return Math.floor(sec / 60) + 'm ago';
  if (sec < 86400) return Math.floor(sec / 3600) + 'h ago';
  if (sec < 2592000) return Math.floor(sec / 86400) + 'd ago';
  return new Date(d).toLocaleDateString();
}

// ------- check sub-components (logic preserved) -------

function ReviewCard({ review, userId, onVote, onEdit, onDelete }: {
  review: Review; userId?: string;
  onVote: (id: number, helpful: boolean) => void;
  onEdit: (id: number, data: { rating: number; title: string; body: string }) => void;
  onDelete: (id: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [editRating, setEditRating] = useState(review.rating);
  const [editTitle, setEditTitle] = useState(review.title);
  const [editBody, setEditBody] = useState(review.body);
  const [editError, setEditError] = useState('');

  if (editing) {
    return (
      <div className="bg-gray-900 border border-blue-500/50 rounded-[14px] p-[18px] mb-[14px]">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-medium text-gray-100">Edit your review</span>
          <button type="button" onClick={() => setEditing(false)} className="text-xs text-gray-400 hover:text-gray-100">Cancel</button>
        </div>
        {editError && <div className="mb-2 px-3 py-1.5 bg-red-900/30 border border-red-800/50 rounded text-xs text-red-300">{editError}</div>}
        <div className="flex items-center gap-2 mb-2">
          <ClickableStars rating={editRating} onChange={setEditRating} />
          <span className="text-xs text-gray-400">{editRating}/5</span>
        </div>
        <input type="text" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} placeholder="Title (optional)"
 className="field-chrome w-full px-3 py-1.5 rounded-lg border text-body text-sm mb-2 focus:border-blue-500 focus:outline-none" />
        <textarea value={editBody} onChange={(e) => setEditBody(e.target.value)} rows={3}
 className="field-chrome w-full px-3 py-1.5 rounded-lg border text-body text-sm mb-2 focus:border-blue-500 focus:outline-none resize-none" />
        <button type="button" disabled={editBody.length < 20} onClick={async () => {
          setEditError('');
          try { await onEdit(review.id, { rating: editRating, title: editTitle, body: editBody }); setEditing(false); }
          catch (e: any) { setEditError(e.message || 'Failed to update'); }
        }} className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 rounded-lg text-xs font-medium text-white">
          Save Changes
        </button>
      </div>
    );
  }

  const initial = (review.user_name || '?').trim().charAt(0).toUpperCase();
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-[14px] p-[18px] mb-[14px]">
      <div className="flex items-center gap-3">
        <div className="w-[38px] h-[38px] rounded-full grid place-items-center text-[14px] font-semibold text-white shrink-0 bg-blue-600">{initial}</div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[14.5px] font-semibold text-gray-100">{review.user_name}</span>
            {review.verified_usage && (
              <span className="px-1.5 py-0.5 rounded bg-green-900/30 text-green-400 text-[9px] font-medium border border-green-800/30">Verified ({review.usage_actions} actions)</span>
            )}
            {review.is_edited && <span className="text-[9px] text-gray-600">(edited)</span>}
          </div>
          <div className="text-yellow-400 text-[13px] tracking-[1px] mt-0.5"><Stars rating={review.rating} /></div>
        </div>
        <div className="ml-auto text-gray-600 text-[12.5px]">{timeAgo(review.created_at)}</div>
      </div>
      {review.title && <p className="text-sm font-medium text-gray-100 mt-3">{review.title}</p>}
      <p className="text-[13.5px] text-gray-400 mt-3 leading-relaxed">{review.body}</p>
      <div className="flex items-center gap-3 mt-3 pt-2 border-t border-gray-800">
        {userId && !review.is_own && (
          <button type="button" onClick={() => onVote(review.id, true)}
            className={`flex items-center gap-1 text-[10px] transition-colors ${review.user_voted === true ? 'text-blue-400' : 'text-gray-400 hover:text-gray-100'}`}>
            <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905a3.61 3.61 0 01-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5" /></svg>
            Helpful ({review.helpful_count})
          </button>
        )}
        {review.is_own && <span className="text-[10px] text-gray-600">Your review</span>}
        {review.is_own && review.editable && (
          <>
            <button type="button" onClick={() => setEditing(true)} className="text-[10px] text-blue-400 hover:brightness-125 transition">Edit</button>
            <button type="button" onClick={() => { if (confirm('Delete your review?')) onDelete(review.id); }} className="text-[10px] text-red-400 hover:brightness-125 transition">Delete</button>
          </>
        )}
        {review.is_own && !review.editable && <span className="text-[9px] text-gray-600">Edit window expired</span>}
        {!userId && review.helpful_count > 0 && <span className="text-[10px] text-gray-400">{review.helpful_count} found helpful</span>}
      </div>
    </div>
  );
}

function WriteReview({ appId, onSubmit }: { appId: string; onSubmit: () => void }) {
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (body.length < 20) { setError('Review must be at least 20 characters'); return; }
    setSubmitting(true); setError('');
    try {
      const res = await fetch(`/api/marketplace/apps/${appId}/reviews`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rating, title, body }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.detail || 'Failed to submit'); return; }
      setTitle(''); setBody(''); setRating(5); onSubmit();
    } finally { setSubmitting(false); }
  };

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-[16px] p-6">
      <h3 className="text-[16px] font-bold text-gray-100">Write a review</h3>
      <div className="text-gray-400 text-[13px] mt-[5px]">Share how this app works for you.</div>
      {error && <div className="mt-3 px-3 py-2 bg-red-900/30 border border-red-800/50 rounded text-xs text-red-300">{error}</div>}
      <div className="flex items-center gap-2 my-[18px]">
        <ClickableStars rating={rating} onChange={setRating} />
        <span className="text-xs text-gray-400">{rating} of 5 stars</span>
      </div>
      <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Review title (optional)"
 className="field-chrome w-full px-[15px] py-[11px] rounded-[12px] border text-body text-[13.5px] mb-2 focus:border-blue-500 focus:outline-none" />
      <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="What did you like? What could be better? (min 20 characters)" rows={4}
 className="field-chrome w-full px-[15px] py-[13px] rounded-[12px] border text-body text-[13.5px] min-h-[120px] focus:border-blue-500 focus:outline-none resize-y" />
      <div className="flex items-center justify-between mt-3">
        <span className="text-[10px] text-gray-600">{body.length}/5000</span>
        <button type="button" onClick={submit} disabled={submitting || body.length < 20}
          className="px-4 py-[11px] bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-[10px] text-sm font-semibold text-white transition">
          {submitting ? 'Submitting…' : 'Submit review'}
        </button>
      </div>
    </div>
  );
}

function RatingBar({ star, count, total }: { star: number; count: number; total: number }) {
  const pct = total > 0 ? (count / total) * 100 : 0;
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-3 text-gray-400">{star}</span>
      <svg className="w-3 h-3 text-yellow-400" fill="currentColor" viewBox="0 0 20 20"><path d={STAR_PATH} /></svg>
      <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
        <div className="h-full bg-yellow-400 rounded-full transition-all" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-6 text-right text-gray-600">{count}</span>
    </div>
  );
}

// ------- capability card (real tools[]) -------

type ToolLike = { name: string; description?: string; price?: number };

function prettyToolName(name: string): string {
  return name.replace(/^tool_/, '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

// Derive an action group from the leading verb of the tool name, used for the
// sub-category chips. Tools that don't match fall into "Other".
const VERB_GROUPS: Array<{ key: string; label: string; verbs: string[] }> = [
  { key: 'create', label: 'Create', verbs: ['create', 'add', 'new', 'make', 'save', 'connect'] },
  { key: 'read', label: 'View & Find', verbs: ['get', 'list', 'read', 'view', 'find', 'search', 'show', 'count', 'status'] },
  { key: 'update', label: 'Update', verbs: ['update', 'edit', 'set', 'rename', 'move', 'assign', 'mark', 'toggle', 'patch', 'modify', 'complete', 'uncomplete', 'reopen'] },
  { key: 'delete', label: 'Remove', verbs: ['delete', 'remove', 'unassign', 'disconnect', 'archive', 'clear'] },
  { key: 'send', label: 'Communicate', verbs: ['send', 'reply', 'forward', 'comment', 'mention', 'notify'] },
];

function groupForTool(name: string): { key: string; label: string } {
  const lead = name.replace(/^tool_/, '').split('_')[0].toLowerCase();
  for (const g of VERB_GROUPS) {
    if (g.verbs.includes(lead)) return { key: g.key, label: g.label };
  }
  return { key: 'other', label: 'Other' };
}

const GROUP_STYLE: Record<string, { bg: string; text: string; icon: string }> = {
  create: { bg: 'bg-green-500/15 border-green-500/40', text: 'text-green-400', icon: 'M12 5v14M5 12h14' },
  read: { bg: 'bg-blue-500/15 border-blue-500/40', text: 'text-blue-400', icon: 'M4 6h16M4 10h16M4 14h16M4 18h16' },
  update: { bg: 'bg-yellow-500/15 border-yellow-500/40', text: 'text-yellow-400', icon: 'M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z' },
  delete: { bg: 'bg-red-500/15 border-red-500/40', text: 'text-red-400', icon: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14' },
  send: { bg: 'bg-blue-500/15 border-blue-500/40', text: 'text-blue-400', icon: 'M5 12h14M13 6l6 6-6 6' },
  other: { bg: 'bg-gray-800 border-gray-800', text: 'text-gray-400', icon: 'M12 3a6 6 0 0 0-4 10.5c.6.6 1 1.5 1 2.5h6c0-1 .4-1.9 1-2.5A6 6 0 0 0 12 3z M9 18h6 M10 21h4' },
};

function CapCard({ tool }: { tool: ToolLike }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const grp = groupForTool(tool.name);
  const style = GROUP_STYLE[grp.key] || GROUP_STYLE.other;
  const free = !((tool.price ?? 0) > 0);
  const priceLabel = free ? 'Free' : `${tool.price} tok`;

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('click', onDoc);
    return () => document.removeEventListener('click', onDoc);
  }, [open]);

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-[14px] p-[18px] flex flex-col gap-[11px] hover:border-gray-700 transition-colors">
      <div className="flex items-start gap-3">
        <div className={`w-10 h-10 rounded-[10px] shrink-0 grid place-items-center border ${style.bg}`}>
          <svg className={`w-5 h-5 ${style.text}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
            {style.icon.split(' M').map((seg, i) => <path key={i} d={(i === 0 ? seg : 'M' + seg)} />)}
          </svg>
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[15px] font-[650] text-gray-100 flex items-center gap-2 flex-wrap">
            {prettyToolName(tool.name)}
            <span className={`text-[11px] font-semibold rounded-md px-2 py-0.5 ${free ? 'text-green-400 bg-green-500/10' : 'text-blue-400 bg-blue-500/10'}`} title={free ? 'Included with the app: this action costs 0 tokens.' : 'Premium action: uses tokens each time it runs.'}>{priceLabel}</span>
          </div>
        </div>
      </div>
      {tool.description && <div className="text-[13.5px] text-gray-400">{tool.description}</div>}
      <div className="flex items-center mt-auto pt-0.5 relative" ref={ref}>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}
          className="bg-gray-800 text-gray-100 border border-gray-800 text-[12px] font-semibold px-[13px] py-[7px] rounded-lg hover:bg-gray-700 cursor-pointer"
        >
          {open ? 'See less' : 'See more'}
        </button>
        {open && (
          <div className="absolute top-[calc(100%+8px)] left-0 w-[300px] max-w-[78vw] bg-gray-900 border border-gray-800 rounded-[12px] p-4 shadow-[0_18px_44px_-12px_rgba(0,0,0,0.85)] z-20">
            <div className="mb-[14px]">
              <h5 className="text-[11px] uppercase tracking-[0.7px] text-gray-600 mb-1.5">What it does</h5>
              <p className="text-[12.5px] text-gray-400 leading-relaxed">{tool.description || 'No extra configuration needed, call it directly.'}</p>
              <code className="inline-block mt-[9px] font-mono text-[11.5px] text-gray-400 bg-gray-800 border border-gray-800 rounded-md px-[9px] py-[3px]">{tool.name}</code>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ------- main -------

interface Props { app: MarketplaceApp; initialReviews: ReviewsResponse; userId?: string; userEmail?: string; }

export default function AppDetail({ app, initialReviews, userId }: Props) {
  const [installed, setInstalled] = useState(app.is_installed || false);
  const [installCount, setInstallCount] = useState(app.install_count);
  const [installing, setInstalling] = useState(false);
  const [reviews, setReviews] = useState(initialReviews);
  const [reviewSort, setReviewSort] = useState('helpful');
  const [copied, setCopied] = useState(false);
  const [installError, setInstallError] = useState('');
  const [tab, setTab] = useState<'cap' | 'about' | 'review'>('cap');
  const [menuOpen, setMenuOpen] = useState(false);
  const [capGroup, setCapGroup] = useState('all');
  const [capPrice, setCapPrice] = useState<'all' | 'free' | 'paid'>('all');

  const toggleInstall = useCallback(async () => {
    if (!userId) return;
    const willInstall = !installed;
    setInstalling(true);
    setInstallError('');
    setInstalled(willInstall); // optimistic
    try {
      const res = await fetch(`/api/marketplace/apps/${app.app_id}/install`, {
        method: willInstall ? 'POST' : 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const d = await res.json();
      if (res.ok) {
        setInstalled(d.installed ?? willInstall);
        if (d.install_count != null) setInstallCount(d.install_count);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('imperal:extensions-changed'));
        }
      } else {
        setInstalled(!willInstall);
        setInstallError(d.detail || d.error || 'Failed');
      }
    } catch (e: any) {
      setInstalled(!willInstall);
      setInstallError(e.message || 'Network error');
    } finally { setInstalling(false); }
  }, [userId, installed, app.app_id]);

  const loadReviews = useCallback(async (sort: string, page = 1) => {
    const res = await fetch(`/api/marketplace/apps/${app.app_id}/reviews?sort=${sort}&page=${page}`);
    if (res.ok) setReviews(await res.json());
  }, [app.app_id]);

  const voteReview = useCallback(async (reviewId: number, helpful: boolean) => {
    const res = await fetch(`/api/marketplace/reviews/${reviewId}/vote`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ helpful }),
    });
    if (res.ok) loadReviews(reviewSort);
  }, [loadReviews, reviewSort]);

  const editReview = useCallback(async (reviewId: number, data: { rating: number; title: string; body: string }) => {
    const res = await fetch(`/api/marketplace/reviews/${reviewId}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    });
    if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed'); }
    loadReviews(reviewSort);
  }, [loadReviews, reviewSort]);

  const deleteReview = useCallback(async (reviewId: number) => {
    const res = await fetch(`/api/marketplace/reviews/${reviewId}`, { method: 'DELETE' });
    if (res.ok) loadReviews(reviewSort);
  }, [loadReviews, reviewSort]);

  const shareUrl = `https://panel.imperal.io/marketplace/${app.app_id}`;
  const copyLink = () => { navigator.clipboard.writeText(shareUrl); setCopied(true); setMenuOpen(false); setTimeout(() => setCopied(false), 2000); };
  const hasUserReviewed = reviews.reviews.some((r) => r.is_own);

  // ── 2-axis pricing (mirror the listing), derived only from real data ──
  const isSubscription = app.pricing_model === 'subscription';
  const hasToolPrices = !!app.price_range && app.price_range[1] > 0;
  const payPerUse = app.pricing_model === 'per_action' || hasToolPrices;
  const priceBadgeLabel = isSubscription
    ? (hasToolPrices ? 'Paid Plugin + Pay Per Use' : 'Paid Plugin')
    : payPerUse ? 'Pay per use' : 'Free';
  // Per-action token sub-line (only meaningful for pricing_model==='per_action').
  let priceSubLine: string | null = null;
  if (app.pricing_model === 'per_action') {
    if (!app.price_range) priceSubLine = 'Free to install · billed per use';
    else {
      const [min, max] = app.price_range;
      priceSubLine = `Free to install · actions ${min === max ? `${min}` : `${min}-${max}`} tok`;
    }
  }
  // Monthly price source: gateway exposes only pricing_config.tool_prices today
  // (no subscription/monthly field), never fabricate a number.
  const monthly = (app.pricing_config?.subscription_price ?? app.pricing_config?.monthly_price) as number | undefined;
  const installLabel = installed
    ? '✓ Installed'
    : isSubscription
      ? (typeof monthly === 'number' && monthly > 0 ? `Get for $${monthly}/mo` : 'Get')
      : 'Install';
  // Badge accent: green only for fully-free; blue (brand accent) for any paid axis.
  const badgeClass = !isSubscription && !payPerUse
    ? 'text-green-400 bg-green-500/10 border-green-500/30'
    : 'text-blue-400 bg-blue-500/10 border-blue-500/30';

  const aboutText = app.long_description || app.description || app.short_description || 'No detailed description available.';

  // Capability filtering (derived from real tools[])
  const tools = app.tools || [];
  const groupsPresent = Array.from(new Set(tools.map((t) => groupForTool(t.name).key)));
  const capCats = [{ key: 'all', label: 'All' }, ...VERB_GROUPS.filter((g) => groupsPresent.includes(g.key)).map((g) => ({ key: g.key, label: g.label }))];
  if (groupsPresent.includes('other')) capCats.push({ key: 'other', label: 'Other' });
  const filteredTools = tools.filter((t) => {
    const okGroup = capGroup === 'all' || groupForTool(t.name).key === capGroup;
    const isFreeT = !((t.price ?? 0) > 0);
    const okPrice = capPrice === 'all' || (capPrice === 'free' ? isFreeT : !isFreeT);
    return okGroup && okPrice;
  });

  return (
    <div className="h-full overflow-y-auto bg-app">
      <div className="max-w-[1180px] mx-auto px-7">
        {/* back */}
        <Link href="/marketplace" className="inline-flex items-center gap-2 text-[14.5px] text-gray-400 hover:text-gray-100 mt-[26px] transition-colors">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6" /></svg>
          Back to Marketplace
        </Link>

        {/* ===== header ===== */}
        <header className="pt-[22px] pb-7 border-b border-gray-800">
          <div className="flex items-start gap-[22px]">
            <div className="w-[84px] h-[84px] rounded-[20px] shrink-0 grid place-items-center text-[44px] bg-blue-500/15 border border-blue-500/30">
              <AppIcon appId={app.app_id} displayName={app.display_name} className="w-12 h-12 rounded-2xl" />
            </div>
            <div className="flex-1 min-w-0 pt-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-[30px] font-bold tracking-[-0.5px] text-gray-100">{app.display_name}</h1>
                {app.featured && <span className="px-2 py-0.5 rounded bg-yellow-500/10 text-yellow-400 text-[10px] font-bold border border-yellow-500/40">FEATURED</span>}
              </div>
              <div className="flex items-center gap-3 mt-[10px] flex-wrap text-sm">
                <span className={`text-[12.5px] font-semibold px-[11px] py-1 rounded-[7px] border ${badgeClass}`}>{priceBadgeLabel}</span>
                {priceSubLine && <span className="text-gray-500 text-[12.5px]">{priceSubLine}</span>}
                {/* Display text comes from the API (resolved per category and
                    language). `capitalize` on the raw id used to render
                    `developer-tools` as "Developer-tools". */}
                <span className="text-gray-400">
                  {app.category_icon ? `${app.category_icon} ` : ''}
                  {app.category_name || app.category}
                </span>
                <span className="w-px h-4 bg-gray-800" />
                <Stars rating={app.avg_rating} size="md" />
                <span className="text-gray-400 text-[13.5px]">{app.avg_rating > 0 ? app.avg_rating.toFixed(1) : 'No ratings'} ({app.review_count})</span>
              </div>
            </div>
            <div className="flex items-center gap-[10px] shrink-0">
              {userId ? (
                <button type="button" onClick={toggleInstall} disabled={installing}
                  className={`cursor-pointer rounded-[10px] text-sm font-semibold px-5 py-3 inline-flex items-center gap-2 whitespace-nowrap transition-all disabled:opacity-60 ${installed ? 'bg-gray-800 text-gray-100 border border-gray-800 hover:bg-red-900/30 hover:text-red-400' : 'bg-blue-600 hover:bg-blue-500 text-white'}`}>
                  {installing ? '…' : installLabel}
                </button>
              ) : (
                <Link href="/login" className="cursor-pointer rounded-[10px] text-sm font-semibold px-5 py-3 bg-blue-600 hover:bg-blue-500 text-white transition text-center">Sign in to Install</Link>
              )}
              <div className="relative">
                <button type="button" onClick={(e) => { e.stopPropagation(); setMenuOpen((v) => !v); }} aria-label="More"
                  className="w-11 h-11 rounded-[10px] border border-gray-800 bg-gray-800 text-gray-400 cursor-pointer grid place-items-center hover:text-gray-100 hover:border-gray-700">
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>
                </button>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                    <div className="absolute top-[50px] right-0 w-[180px] bg-gray-900 border border-gray-800 rounded-[12px] p-1.5 shadow-[0_18px_44px_-12px_rgba(0,0,0,0.8)] z-20">
                      <button type="button" onClick={copyLink} className="w-full text-left bg-transparent border-none text-gray-100 text-[13.5px] px-3 py-2.5 rounded-lg cursor-pointer flex items-center gap-2.5 hover:bg-gray-800">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M4 12v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8" /><path d="M16 6l-4-4-4 4M12 2v13" /></svg>
                        {copied ? 'Copied!' : 'Share'}
                      </button>
                      {app.support_url && (
                        <a href={app.support_url} target="_blank" rel="noopener noreferrer" onClick={() => setMenuOpen(false)} className="w-full text-left bg-transparent border-none text-gray-100 text-[13.5px] px-3 py-2.5 rounded-lg cursor-pointer flex items-center gap-2.5 hover:bg-gray-800">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" /><path d="M4 22V3" /></svg>
                          Report a problem
                        </a>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="mt-[22px] max-w-[780px]">
            <h4 className="text-[13px] uppercase tracking-[1px] text-gray-600">About</h4>
            <p className="text-gray-400 text-[14.5px] mt-[9px] line-clamp-3">{app.short_description || aboutText}</p>
          </div>
        </header>

        {/* ===== tabs ===== */}
        <div className="flex gap-1 border-b border-gray-800 mt-7">
          {([['cap', 'Capabilities'], ['about', 'About'], ['review', 'Review']] as const).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setTab(k)}
              className={`px-5 py-[13px] bg-transparent border-none text-[14.5px] font-semibold cursor-pointer -mb-px border-b-2 ${tab === k ? 'text-gray-100 border-blue-500' : 'text-gray-400 border-transparent hover:text-gray-100'}`}>
              {label}
            </button>
          ))}
        </div>

        {/* ---- Capabilities ---- */}
        {tab === 'cap' && (
          <section className="pt-7 pb-[70px]">
            {tools.length === 0 ? (
              <div className="bg-gray-900 border border-dashed border-gray-800 rounded-[14px] p-[34px] text-center text-gray-400 text-[13.5px]">No capabilities registered for this app yet.</div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-4 mb-[18px] flex-wrap">
                  <div>
                    <h2 className="text-[20px] font-bold text-gray-100">What this app can do</h2>
                    <span className="text-gray-400 text-[13.5px]">{tools.length} tool{tools.length === 1 ? '' : 's'} registered</span>
                  </div>
                  <div className="inline-flex bg-gray-900 border border-gray-800 rounded-[10px] p-[3px] gap-0.5 shrink-0">
                    {(['all', 'free', 'paid'] as const).map((p) => (
                      <button key={p} type="button" onClick={() => setCapPrice(p)}
                        className={`bg-transparent border-none text-[13px] font-semibold px-[15px] py-[7px] rounded-lg cursor-pointer capitalize ${capPrice === p ? 'bg-gray-800 text-gray-100' : 'text-gray-400 hover:text-gray-100'}`}>
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
                {capCats.length > 2 && (
                  <div className="flex flex-wrap gap-[9px] mb-[22px]">
                    {capCats.map((c) => (
                      <button key={c.key} type="button" onClick={() => setCapGroup(c.key)}
                        className={`px-[15px] py-2 rounded-[10px] text-[13px] font-semibold cursor-pointer transition ${capGroup === c.key ? 'bg-blue-600 border border-transparent text-white' : 'bg-gray-900 border border-gray-800 text-gray-400 hover:text-gray-100 hover:border-gray-700'}`}>
                        {c.label}
                      </button>
                    ))}
                  </div>
                )}
                <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(300px,1fr))]">
                  {filteredTools.map((t) => <CapCard key={t.name} tool={t} />)}
                </div>
                {filteredTools.length === 0 && (
                  <div className="text-center py-10 text-gray-400 text-sm">No capabilities match this filter.</div>
                )}
              </>
            )}
          </section>
        )}

        {/* ---- About ---- */}
        {tab === 'about' && (
          <section className="pt-7 pb-[70px]">
            {/* full description */}
            <div className="bg-gray-900 border border-gray-800 rounded-[16px] p-6 mb-4">
              <h4 className="text-[12px] uppercase tracking-[1px] text-gray-600 mb-4">Overview</h4>
              <div className="text-[14.5px] text-gray-400 leading-relaxed whitespace-pre-wrap">{aboutText}</div>
            </div>

            {/* bento */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <div className="col-span-2 bg-gray-900 border border-blue-500/40 rounded-[16px] px-6 py-[22px] flex flex-col justify-center">
                <div className="text-[48px] font-bold tracking-[-0.5px] leading-none text-body">{fmt(app.total_actions)}</div>
                <div className="text-gray-600 text-[11.5px] tracking-[1px] uppercase mt-[9px]">Total Actions</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-[16px] px-6 py-[22px] flex flex-col justify-center">
                <div className="text-[36px] font-bold tracking-[-0.5px] leading-none text-gray-100">{fmt(installCount)}</div>
                <div className="text-gray-600 text-[11.5px] tracking-[1px] uppercase mt-[9px]">Installs</div>
              </div>
              <div className="bg-gray-900 border border-gray-800 rounded-[16px] px-6 py-[22px] flex flex-col justify-center">
                <div className="text-[36px] font-bold tracking-[-0.5px] leading-none text-gray-100">{tools.length}</div>
                <div className="text-gray-600 text-[11.5px] tracking-[1px] uppercase mt-[9px]">Tools</div>
              </div>
              {app.version && (
                <div className="bg-gray-900 border border-gray-800 rounded-[16px] px-6 py-[22px] flex flex-col justify-center">
                  <div className="text-[36px] font-bold tracking-[-0.5px] leading-none text-gray-100">v{app.version}</div>
                  <div className="text-gray-600 text-[11.5px] tracking-[1px] uppercase mt-[9px]">Version</div>
                </div>
              )}
              {app.updated_at && (
                <div className="bg-gray-900 border border-gray-800 rounded-[16px] px-6 py-[22px] flex flex-col justify-center">
                  <div className="text-[26px] font-bold tracking-[-0.5px] leading-none text-gray-100">{new Date(app.updated_at).toLocaleDateString()}</div>
                  <div className="text-gray-600 text-[11.5px] tracking-[1px] uppercase mt-[9px]">Last Updated</div>
                </div>
              )}
            </div>

            {/* developer + links */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
              <div className="bg-gray-900 border border-gray-800 rounded-[16px] p-[22px]">
                <h4 className="text-[12px] uppercase tracking-[1px] text-gray-600 mb-4">Developer</h4>
                <Link href={`/marketplace/developer/${app.developer_nickname || app.developer_id}`} className="flex items-center gap-[14px] group">
                  <div className="w-12 h-12 rounded-full bg-blue-600 grid place-items-center text-[18px] font-semibold text-white shrink-0">{app.developer_name?.charAt(0).toUpperCase()}</div>
                  <div>
                    <div className="text-[16px] font-[650] text-gray-100 group-hover:text-blue-400 transition-colors">{app.developer_name}</div>
                    <div className="text-gray-400 text-[13px] mt-0.5 capitalize">
                      {app.developer_tier ? `${app.developer_tier} developer` : 'Developer'}
                      {app.developer_apps_count ? ` · ${app.developer_apps_count} app${app.developer_apps_count !== 1 ? 's' : ''}` : ''}
                    </div>
                  </div>
                </Link>
                {app.developer_joined && <div className="text-gray-600 text-[12.5px] mt-4">Joined {new Date(app.developer_joined).toLocaleDateString()}</div>}
              </div>

              {(app.website_url || app.git_url || app.support_url) && (
                <div className="bg-gray-900 border border-gray-800 rounded-[16px] p-[22px]">
                  <h4 className="text-[12px] uppercase tracking-[1px] text-gray-600 mb-2">Links</h4>
                  {app.website_url && <a href={app.website_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-[11px] text-gray-100 text-sm py-[9px] hover:text-blue-400"><svg className="w-[18px] h-[18px] text-gray-400" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><path d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9" /></svg>Website</a>}
                  {app.git_url && <a href={app.git_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-[11px] text-gray-100 text-sm py-[9px] hover:text-blue-400"><svg className="w-[18px] h-[18px] text-gray-400" fill="currentColor" viewBox="0 0 24 24"><path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0112 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z" /></svg>Source Code</a>}
                  {app.support_url && <a href={app.support_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-[11px] text-gray-100 text-sm py-[9px] hover:text-blue-400"><svg className="w-[18px] h-[18px] text-gray-400" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3M12 17h.01" /></svg>Support</a>}
                </div>
              )}
            </div>

            {/* tags */}
            {app.tags && app.tags.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap mt-4">
                {app.tags.map((tag) => (
                  <Link key={tag} href={`/marketplace?search=${encodeURIComponent(tag)}`} className="px-2 py-1 rounded-md bg-gray-800 text-gray-400 text-[10px] hover:bg-gray-700 hover:text-gray-100 transition-colors">#{tag}</Link>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ---- Feedback ---- */}
        {tab === 'review' && (
          <section className="pt-7 pb-[70px]">
            <div className="grid grid-cols-1 lg:[grid-template-columns:1.45fr_1fr] gap-6 items-start">
              {/* column 1: checks */}
              <div>
                <div className="flex items-center justify-between mb-[18px]">
                  <h3 className="text-[17px] font-bold text-gray-100">{reviews.total} Review{reviews.total !== 1 ? 's' : ''}</h3>
                  {reviews.total > 0 && (
                    <select value={reviewSort} onChange={(e) => { setReviewSort(e.target.value); loadReviews(e.target.value); }}
                      className="bg-gray-900 border border-gray-800 rounded-[9px] px-3 py-2 text-[13px] text-gray-100 cursor-pointer focus:outline-none [&>option]:bg-gray-900">
                      <option value="helpful">Most Helpful</option>
                      <option value="newest">Most recent</option>
                      <option value="highest">Highest Rating</option>
                      <option value="lowest">Lowest Rating</option>
                    </select>
                  )}
                </div>

                {reviews.total > 0 && (
                  <div className="flex items-start gap-6 mb-6 p-4 rounded-[14px] bg-gray-900 border border-gray-800">
                    <div className="text-center shrink-0">
                      <div className="text-3xl font-bold text-gray-100">{app.avg_rating.toFixed(1)}</div>
                      <Stars rating={app.avg_rating} size="md" />
                      <div className="text-[10px] text-gray-600 mt-1">{reviews.total} review{reviews.total !== 1 ? 's' : ''}</div>
                    </div>
                    <div className="flex-1 space-y-1">
                      {[5, 4, 3, 2, 1].map((s) => <RatingBar key={s} star={s} count={reviews.distribution[s] || 0} total={reviews.total} />)}
                    </div>
                  </div>
                )}

                {reviews.reviews.length === 0 ? (
                  <div className="bg-gray-900 border border-dashed border-gray-800 rounded-[14px] p-[34px] text-center text-gray-400 text-[13.5px]">
                    No reviews yet, install {app.display_name} and use it to see and write reviews.
                  </div>
                ) : (
                  <div>
                    {reviews.reviews.map((r) => <ReviewCard key={r.id} review={r} userId={userId} onVote={voteReview} onEdit={editReview} onDelete={deleteReview} />)}
                  </div>
                )}
              </div>

              {/* column 2: write a check */}
              <div>
                <div className="mb-[18px]"><h3 className="text-[17px] font-bold text-gray-100">Write a review</h3></div>
                {!userId ? (
                  <div className="bg-gray-900 border border-gray-800 rounded-[16px] p-6 flex flex-col items-center text-center">
                    <div className="w-[54px] h-[54px] rounded-[14px] bg-gray-800 border border-gray-800 grid place-items-center text-gray-400 mb-4">
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
                    </div>
                    <p className="text-gray-400 text-[13.5px]">Sign in and install {app.display_name} to leave a review.</p>
                    <Link href="/login" className="mt-[18px] w-full justify-center cursor-pointer rounded-[10px] text-sm font-semibold px-5 py-3 bg-blue-600 hover:bg-blue-500 text-white transition inline-flex items-center">Sign in</Link>
                  </div>
                ) : hasUserReviewed ? (
                  <div className="bg-gray-900 border border-gray-800 rounded-[16px] p-6 text-center text-gray-400 text-[13.5px]">
                    You&apos;ve already reviewed {app.display_name}. Edit your review in the list.
                  </div>
                ) : !installed ? (
                  <div className="bg-gray-900 border border-gray-800 rounded-[16px] p-6 flex flex-col items-center text-center">
                    <div className="w-[54px] h-[54px] rounded-[14px] bg-gray-800 border border-gray-800 grid place-items-center text-gray-400 mb-4">
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
                    </div>
                    <p className="text-gray-400 text-[13.5px]">You can leave a review once you&apos;ve installed {app.display_name} and used it for a bit.</p>
                    <button type="button" onClick={toggleInstall} disabled={installing} className="mt-[18px] w-full justify-center cursor-pointer rounded-[10px] text-sm font-semibold px-5 py-3 bg-blue-600 hover:bg-blue-500 text-white transition inline-flex items-center disabled:opacity-60">{installing ? '…' : 'Install to review'}</button>
                  </div>
                ) : (
                  <WriteReview appId={app.app_id} onSubmit={() => loadReviews(reviewSort)} />
                )}
                {installError && <div className="mt-2 text-[11px] text-red-400">{installError}</div>}
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
