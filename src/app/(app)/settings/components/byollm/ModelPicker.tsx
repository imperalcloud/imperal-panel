'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, RefreshCw, Search, Sparkles, X } from 'lucide-react';
import {
  ByollmCatalogModel,
  ByollmProviderId,
  PROVIDER_BY_ID,
  formatContextLength,
  formatPricePer1M,
} from './byollmMeta';

interface ModelPickerProps {
  id: string;
  label: string;
  provider: string;
  model: string;
  models: ByollmCatalogModel[];
  connectedProviders: string[];
  loading?: boolean;
  disabled?: boolean;
  requiresStructured?: boolean;
  onChange: (provider: string, model: string) => void;
  onRefresh?: () => void;
}

export function ModelPicker({
  id,
  label,
  provider,
  model,
  models,
  connectedProviders,
  loading = false,
  disabled = false,
  requiresStructured = false,
  onChange,
  onRefresh,
}: ModelPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [customMode, setCustomMode] = useState(false);
  const [customModelId, setCustomModelId] = useState(model);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setCustomModelId(model);
  }, [model]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKey);
    requestAnimationFrame(() => searchInputRef.current?.focus());
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const activeProvider = provider || connectedProviders[0] || '';
  const selectedItem = useMemo(
    () => models.find((m) => m.id === model && (!provider || m.provider === provider)),
    [models, model, provider],
  );

  const filteredModels = useMemo(() => {
    const q = query.trim().toLowerCase();
    return models
      .filter((m) => {
        if (connectedProviders.length > 0 && !connectedProviders.includes(m.provider)) {
          return false;
        }
        if (requiresStructured && m.supports_structured_output === false) {
          return false;
        }
        if (!q) return true;
        return (
          m.id.toLowerCase().includes(q) ||
          m.name.toLowerCase().includes(q) ||
          m.provider.toLowerCase().includes(q)
        );
      })
      .slice(0, 120);
  }, [models, connectedProviders, requiresStructured, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, ByollmCatalogModel[]>();
    for (const m of filteredModels) {
      const list = map.get(m.provider) ?? [];
      list.push(m);
      map.set(m.provider, list);
    }
    return Array.from(map.entries());
  }, [filteredModels]);

  const currentProviderMeta = activeProvider
    ? PROVIDER_BY_ID[activeProvider as ByollmProviderId]
    : undefined;

  const canUseCustomInput = activeProvider === 'openai_compatible' || customMode || models.length === 0;

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <label htmlFor={id} className="text-xs font-medium text-[var(--imp-color-text-muted)]">
          {label}
        </label>
        <div className="flex items-center gap-2">
          {models.length > 0 && activeProvider !== 'openai_compatible' && (
            <button
              type="button"
              onClick={() => setCustomMode((prev) => !prev)}
              disabled={disabled}
              className="text-[11px] text-[var(--imp-color-text-subtle)] hover:text-[var(--imp-color-text)] transition-colors"
            >
              {customMode ? 'Pick from catalog' : 'Enter model ID'}
            </button>
          )}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={disabled || loading}
              title="Refresh live model list"
              className="inline-flex items-center gap-1 text-[11px] text-[var(--imp-color-text-subtle)] hover:text-[var(--imp-color-text)] transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          )}
        </div>
      </div>

      {canUseCustomInput ? (
        <div className="flex flex-col sm:flex-row gap-2">
          {connectedProviders.length > 1 && (
            <select
              aria-label={`${label} provider`}
              value={activeProvider}
              disabled={disabled}
              onChange={(e) => onChange(e.target.value, customModelId)}
              className="sm:w-40 min-h-[42px] px-3 py-2 text-xs rounded-lg bg-[var(--imp-color-surface-0)] border border-[var(--imp-color-border)] text-[var(--imp-color-text)] focus:outline-none focus:border-[var(--imp-color-primary)]"
            >
              {connectedProviders.map((pid) => (
                <option key={pid} value={pid}>
                  {PROVIDER_BY_ID[pid as ByollmProviderId]?.shortLabel ?? pid}
                </option>
              ))}
            </select>
          )}
          <input
            id={id}
            type="text"
            value={customModelId}
            disabled={disabled}
            placeholder="e.g. anthropic/claude-sonnet-4 or gpt-4o"
            onChange={(e) => {
              setCustomModelId(e.target.value);
              onChange(activeProvider, e.target.value.trim());
            }}
            className="flex-1 min-h-[42px] px-3 py-2 text-xs rounded-lg bg-[var(--imp-color-surface-0)] border border-[var(--imp-color-border)] text-[var(--imp-color-text)] placeholder:text-[var(--imp-color-text-subtle)] focus:outline-none focus:border-[var(--imp-color-primary)] font-mono"
          />
        </div>
      ) : (
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => setOpen((prev) => !prev)}
          className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-[var(--imp-color-surface-0)] border border-[var(--imp-color-border)] hover:border-[var(--imp-color-border-strong,var(--imp-color-border))] text-left flex items-center justify-between gap-2 transition-colors disabled:opacity-50"
        >
          <div className="min-w-0 flex items-center gap-2.5">
            {currentProviderMeta && (
              <span
                className="w-6 h-6 rounded-full shrink-0 inline-flex items-center justify-center text-[10px] font-bold"
                style={{
                  backgroundColor: currentProviderMeta.bgTint,
                  color: currentProviderMeta.accent,
                }}
              >
                {currentProviderMeta.monogram}
              </span>
            )}
            <div className="min-w-0">
              <div className="text-xs font-medium text-[var(--imp-color-text)] truncate">
                {selectedItem?.name || model || 'Select a compatible model…'}
              </div>
              {(selectedItem || model) && (
                <div className="text-[11px] text-[var(--imp-color-text-subtle)] truncate flex items-center gap-1.5">
                  <span className="font-mono">{model}</span>
                  {selectedItem?.context_length ? (
                    <span>· {formatContextLength(selectedItem.context_length)}</span>
                  ) : null}
                  {selectedItem?.supports_reasoning ? <span>· Reasoning</span> : null}
                </div>
              )}
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 shrink-0 text-[var(--imp-color-text-subtle)] transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
      )}

      {open && !canUseCustomInput && (
        <div
          role="listbox"
          aria-label={label}
          className="absolute z-40 mt-1.5 w-full rounded-xl bg-[var(--imp-color-surface-1)] border border-[var(--imp-color-border)] shadow-xl overflow-hidden"
        >
          <div className="p-2 border-b border-[var(--imp-color-border-subtle,var(--imp-color-border))] flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-[var(--imp-color-text-subtle)] shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search compatible models by name or provider…"
              className="flex-1 bg-transparent text-xs text-[var(--imp-color-text)] placeholder:text-[var(--imp-color-text-subtle)] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="p-0.5 text-[var(--imp-color-text-subtle)] hover:text-[var(--imp-color-text)]"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-[var(--imp-color-border-subtle,var(--imp-color-border))]">
            {grouped.length === 0 ? (
              <div className="px-3 py-5 text-center text-xs text-[var(--imp-color-text-subtle)]">
                No matching compatible models found.
              </div>
            ) : (
              grouped.map(([pid, list]) => {
                const meta = PROVIDER_BY_ID[pid as ByollmProviderId];
                return (
                  <div key={pid} className="py-1">
                    <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--imp-color-text-subtle)] flex items-center justify-between">
                      <span>{meta?.name ?? pid}</span>
                      <span>{list.length}</span>
                    </div>
                    {list.map((item) => {
                      const isSelected = item.id === model && item.provider === activeProvider;
                      const price = formatPricePer1M(item.prompt_per_1m, item.completion_per_1m);
                      return (
                        <button
                          key={`${item.provider}:${item.id}`}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            onChange(item.provider, item.id);
                            setOpen(false);
                            setQuery('');
                          }}
                          className={`w-full px-3 py-2 text-left flex items-start justify-between gap-2 transition-colors ${
                            isSelected
                              ? 'bg-[var(--imp-color-primary-subtle,rgba(99,102,241,0.12))]'
                              : 'hover:bg-[var(--imp-color-surface-2,rgba(255,255,255,0.04))]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-medium text-[var(--imp-color-text)] truncate">
                                {item.name || item.id}
                              </span>
                              {item.supports_reasoning && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium bg-indigo-500/15 text-indigo-400">
                                  <Sparkles className="w-2.5 h-2.5" />
                                  Reasoning
                                </span>
                              )}
                              {item.supports_structured_output && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-500/15 text-emerald-400">
                                  JSON
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[var(--imp-color-text-subtle)] truncate mt-0.5 flex items-center gap-1.5">
                              <span className="font-mono">{item.id}</span>
                              {item.context_length ? (
                                <span>· {formatContextLength(item.context_length)}</span>
                              ) : null}
                              {price ? <span>· {price}</span> : null}
                            </div>
                          </div>
                          {isSelected && (
                            <Check className="w-4 h-4 shrink-0 text-[var(--imp-color-primary)] mt-0.5" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
