'use client';

import React, { useEffect, useState } from 'react';
import PageChatMount from './PageChatMount';
import ChatClient from './ChatClient';
import AssistantAvatar from '@/components/AssistantAvatar';
import AppIcon from '@/components/AppIcon';

type ChatTab = 'assistant' | 'ext';

function TabButton({
  active, onClick, icon, label,
}: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={
        'flex items-center gap-1.5 rounded-t-md px-3 py-1.5 text-xs font-medium transition-colors min-w-0 ' +
        (active
          ? 'bg-app text-body border-b-2 border-blue-500'
          : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800/40 border-b-2 border-transparent')
      }
    >
      <span className="shrink-0 flex items-center">{icon}</span>
      <span className="truncate">{label}</span>
    </button>
  );
}

interface Props {
  extId: string;
  extName: string;
  userId: string;
  userEmail: string;
  userRole: string;
  assistantName?: string;
  timezone?: string;
  sendRef: React.MutableRefObject<((text: string) => void) | null>;
  /** Optional element rendered at the right end of the tab strip (e.g. the
   *  mobile "Panels" button). Desktop never passes it. */
  trailing?: React.ReactNode;
}

export default function ExtChatTabs({
  extId, extName, userId, userEmail, userRole, assistantName, timezone, sendRef, trailing,
}: Props) {
  const [tab, setTab] = useState<ChatTab>('ext');
  const [avatar, setAvatar] = useState('');

  useEffect(() => {
    try { setAvatar(localStorage.getItem('imperal:assistant:avatar') || ''); } catch {}
  }, []);

  // A panel/extension action that sends into the per-ext chat ('shell:send' from
  // ExtensionShell, or 'imperal:focus-ext-chat' from ExtensionPage's send path)
  // must surface the Ext tab so the reply is visible.
  useEffect(() => {
    const focusExt = () => setTab('ext');
    window.addEventListener('shell:send', focusExt);
    window.addEventListener('imperal:focus-ext-chat', focusExt);
    return () => {
      window.removeEventListener('shell:send', focusExt);
      window.removeEventListener('imperal:focus-ext-chat', focusExt);
    };
  }, []);

  // When a tab is revealed, ask the chat to re-pin to its latest message. The
  // global assistant ChatClient is portaled here while the Assistant tab starts
  // hidden (display:none), it can't pin on load, so re-pin once it's visible.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('imperal:chat-reveal'));
  }, [tab]);

  const asstName = assistantName || 'Webbee';

  return (
    <div className="flex flex-col h-full w-full bg-app">
      <div role="tablist" className="flex shrink-0 items-stretch gap-1 border-b border-border-subtle bg-gray-900/30 px-1.5 pt-1.5">
        <TabButton
          active={tab === 'assistant'}
          onClick={() => setTab('assistant')}
          icon={<AssistantAvatar src={avatar} name={asstName} size={18} />}
          label={asstName}
        />
        <TabButton
          active={tab === 'ext'}
          onClick={() => setTab('ext')}
          icon={<AppIcon appId={extId} displayName={extName} className="w-5 h-5" />}
          label={extName}
        />
        {trailing && (
          <>
            <div className="flex-1" />
            <div className="flex items-center pr-1">{trailing}</div>
          </>
        )}
      </div>

      {/* Both bodies always mounted; CSS toggle so neither remounts (state survives). */}
      <div className={tab === 'assistant' ? 'flex-1 min-h-0' : 'hidden'}>
        <PageChatMount className="h-full w-full" />
      </div>
      <div className={tab === 'ext' ? 'flex-1 min-h-0' : 'hidden'}>
        {/* key={extId}: remount the per-ext chat when navigating ext→ext so it
            loads the new extension's history instead of showing the previous one. */}
        <ChatClient
          key={extId}
          appId={extId}
          userId={userId}
          userEmail={userEmail}
          userRole={userRole}
          assistantName={assistantName}
          timezone={timezone}
          sendRef={sendRef}
        />
      </div>
    </div>
  );
}
