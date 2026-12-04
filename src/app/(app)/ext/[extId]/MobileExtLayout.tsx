'use client';
import { useCallback, useState } from 'react';
import { PanelRight } from 'lucide-react';
import ExtChatTabs from '@/components/chat/ExtChatTabs';
import MobilePanelSheet from './MobilePanelSheet';
import type { UINode, UIAction } from '@/components/declarative/types';

interface PanelEntry { title?: string; icon?: string; node: UINode | null; }

interface Props {
  extId: string;
  extName: string;
  userId: string;
  userEmail: string;
  userRole: string;
  assistantName?: string;
  timezone?: string;
  sendRef: React.MutableRefObject<((text: string) => void) | null>;
  hasPanels: boolean;
  panels: PanelEntry[];
  onAction: (a: UIAction) => void;
  loading?: boolean;
  discovering?: boolean;
}

export default function MobileExtLayout({
  extId, extName, userId, userEmail, userRole, assistantName, timezone, sendRef,
  hasPanels, panels, onAction, loading, discovering,
}: Props) {
  const [sheetOpen, setSheetOpen] = useState(false);

  // A 'send' (message → chat) or 'navigate' from inside the sheet must reveal the
  // chat, which the full-screen sheet otherwise covers, close it first, then
  // forward. 'call' (panel update) and 'open' (external url) keep the sheet open.
  const handleSheetAction = useCallback((a: UIAction) => {
    if (a.action === 'send' || a.action === 'navigate') setSheetOpen(false);
    onAction(a);
  }, [onAction]);

  return (
    <div className="flex flex-col h-full w-full">
      <ExtChatTabs
        extId={extId}
        extName={extName}
        userId={userId}
        userEmail={userEmail}
        userRole={userRole}
        assistantName={assistantName}
        timezone={timezone}
        sendRef={sendRef}
        trailing={hasPanels ? (
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-gray-300 hover:text-body hover:bg-gray-800/50 transition-colors"
            aria-label="Open panels"
          >
            <PanelRight size={15} />
            <span className="hidden sm:inline">Panels</span>
          </button>
        ) : null}
      />
      <MobilePanelSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        extName={extName}
        panels={panels}
        onAction={handleSheetAction}
        loading={loading}
        discovering={discovering}
      />
    </div>
  );
}
