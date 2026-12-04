'use client';
import { useState, useCallback, useEffect } from 'react';
import AdminSidebar from './components/AdminSidebar';
import AdminRightPanel from './components/AdminRightPanel';
import PageChatMount from '@/components/chat/PageChatMount';

interface Props {
  userEmail: string;
  userRole?: string;
  userId: string;
  assistantName?: string;
  timezone?: string;
}

export type AdminSection = 'dashboard' | 'management' | 'system' | 'llm';

export default function AdminClient({ userEmail, userRole, userId, assistantName = 'Imperal Cloud', timezone = 'UTC' }: Props) {
  const [section, setSection] = useState<AdminSection>('dashboard');
  const [refreshKey, setRefreshKey] = useState(0);

  const triggerRefresh = useCallback(() => setRefreshKey(k => k + 1), []);

  // Auto-refresh widgets every 30 seconds
  useEffect(() => {
    const interval = setInterval(() => setRefreshKey(k => k + 1), 60_000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="h-full flex flex-col bg-app text-body overflow-hidden">
      <div className="flex-1 flex overflow-hidden min-h-0">
        <AdminSidebar active={section} onSelect={setSection} />
        <div className="flex-1 min-w-0 overflow-hidden">
          <PageChatMount className="h-full w-full" />
        </div>
        <AdminRightPanel
          section={section}
          refreshKey={refreshKey}
          onRefresh={triggerRefresh}
        />
      </div>
    </div>
  );
}
