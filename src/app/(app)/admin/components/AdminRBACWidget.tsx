'use client';

import { useState, useCallback, useRef } from 'react';
import { useEvent } from '@/lib/use-events';
import UsersTab from './tabs/UsersTab';
import RolesTab from './tabs/RolesTab';
import ScopesTab from './tabs/ScopesTab';
import ExtensionsTab from './tabs/ExtensionsTab';
import AuditTab from './tabs/AuditTab';

type TabId = 'users' | 'roles' | 'scopes' | 'extensions' | 'logs';

interface FocusEvent {
  tab: TabId;
  target: string;
}

interface Props {
  focusEvent?: FocusEvent | null;
}

const TABS: { id: TabId; label: string }[] = [
  { id: 'users', label: 'Users' },
  { id: 'roles', label: 'Roles' },
  { id: 'scopes', label: 'Scopes' },
  { id: 'extensions', label: 'Extensions' },
  { id: 'logs', label: 'Audit Log' },
];

export default function AdminRBACWidget({ focusEvent }: Props) {
  const [activeTab, setActiveTab] = useState<TabId>('users');
  const [refreshKeys, setRefreshKeys] = useState<Record<TabId, number>>({
    users: 0, roles: 0, scopes: 0, extensions: 0, logs: 0,
  });
  const [logsUnread, setLogsUnread] = useState(0);
  const [focusTarget, setFocusTarget] = useState<string | null>(null);

  // Only refresh the ACTIVE tab, don't blast all tabs at once
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  const refreshActive = useCallback(() => {
    const tab = activeTabRef.current;
    setRefreshKeys(prev => ({ ...prev, [tab]: prev[tab] + 1 }));
  }, []);

  useEvent('user', useCallback(() => {
    refreshActive();
    if (activeTabRef.current !== 'logs') setLogsUnread(n => n + 1);
  }, [refreshActive]));

  useEvent('role', useCallback(() => {
    refreshActive();
    if (activeTabRef.current !== 'logs') setLogsUnread(n => n + 1);
  }, [refreshActive]));

  useEvent('config', useCallback(() => { refreshActive(); }, [refreshActive]));
  useEvent('auth', useCallback(() => {
    refreshActive();
    if (activeTabRef.current !== 'logs') setLogsUnread(n => n + 1);
  }, [refreshActive]));
  useEvent('extension', useCallback(() => { refreshActive(); }, [refreshActive]));

  const handleFocus = useCallback((tab: TabId, target: string | null) => {
    setActiveTab(tab);
    setFocusTarget(target);
    if (tab === 'logs') setLogsUnread(0);
  }, []);

  if (focusEvent && focusEvent.tab !== activeTab) {
    handleFocus(focusEvent.tab, focusEvent.target);
  }

  const switchTab = (tab: TabId) => {
    setActiveTab(tab);
    setFocusTarget(null);
    if (tab === 'logs') setLogsUnread(0);
    // Refresh this tab when switching to it
    setRefreshKeys(prev => ({ ...prev, [tab]: prev[tab] + 1 }));
  };

  return (
    <div className="flex flex-col h-full min-w-0 overflow-hidden">
      <div className="flex border-b border-gray-800 flex-shrink-0">
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => switchTab(tab.id)}
            className={`flex-1 px-3 py-2.5 text-xs font-medium transition-colors relative ${
              activeTab === tab.id
                ? 'text-blue-400 border-b-2 border-blue-400'
                : 'text-gray-500 hover:text-gray-300'
            }`}
          >
            {tab.label}
            {tab.id === 'logs' && logsUnread > 0 && (
              <span className="absolute top-1.5 right-2 min-w-[16px] h-4 px-1 flex items-center justify-center bg-blue-600 text-white text-[10px] font-bold rounded-full">
                {logsUnread > 99 ? '99+' : logsUnread}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Only render active tab, others stay unmounted to avoid parallel fetch storms */}
      <div className="flex-1 overflow-y-auto min-w-0 p-4">
        {activeTab === 'users' && (
          <UsersTab refreshKey={refreshKeys.users} focusTarget={focusTarget} onRefresh={refreshActive} />
        )}
        {activeTab === 'roles' && (
          <RolesTab refreshKey={refreshKeys.roles} focusTarget={focusTarget} onRefresh={refreshActive} />
        )}
        {activeTab === 'scopes' && (
          <ScopesTab refreshKey={refreshKeys.scopes} focusTarget={focusTarget} onRefresh={refreshActive} />
        )}
        {activeTab === 'extensions' && (
          <ExtensionsTab refreshKey={refreshKeys.extensions} focusTarget={focusTarget} onRefresh={refreshActive} />
        )}
        {activeTab === 'logs' && (
          <AuditTab refreshKey={refreshKeys.logs} onRefresh={refreshActive} />
        )}
      </div>
    </div>
  );
}
