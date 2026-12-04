'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useEvent } from '@/lib/use-events';

import type { PerPurposeRow, ActionEntry, ActionsResponse, Extension, AutomationRule, Props } from './types';

// Re-export for back-compat with co-located helpers test (kept until phase 6 updates the test path).
export type { PerPurposeRow } from './types';
export { formatCost, aggregateLegacySteps } from './formatters';

import { PURPOSE_ORDER, PURPOSE_COLOR, STATUS_CONFIG, getStatusConfig } from './constants';
import { parseLlmSteps } from './parsers';
import { appName, formatDuration, formatPrice, prettyModel, formatCost, aggregateLegacySteps } from './formatters';
import AutomationsTab from './AutomationsTab';
import ActionsTab from './ActionsTab';

export default function ActivityClient({ isAdmin = false }: Props) {
  const [tab, setTab] = useState<'actions' | 'automations'>('actions');

  return (
    <>
      {/* Tab switcher */}
      <div className="flex items-center gap-4 mb-4">
        <h1 className="text-lg font-semibold text-zinc-100">Activity</h1>
        <div className="flex items-center gap-1 bg-zinc-800/50 rounded-lg p-0.5 ml-2">
          <button
            onClick={() => setTab('actions')}
            className={`px-3 py-1 text-xs rounded-md transition-colors ${
              tab === 'actions' ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <svg className="w-3 h-3 mr-1 inline" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
            Actions
          </button>
          {isAdmin && (
            <button
              onClick={() => setTab('automations')}
              className={`px-3 py-1 text-xs rounded-md transition-colors ${
                tab === 'automations' ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <svg className="w-3 h-3 mr-1 inline" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5" /></svg>
              Agents
            </button>
          )}
        </div>
      </div>

      {tab === 'actions' && <ActionsTab isAdmin={isAdmin} />}
      {tab === 'automations' && isAdmin && <AutomationsTab />}
    </>
  );
}
