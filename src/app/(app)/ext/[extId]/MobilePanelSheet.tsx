'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { X, Loader2 } from 'lucide-react';
import { DeclarativeRenderer } from '@/components/declarative/DeclarativeRenderer';
import { PanelHeader } from '@/components/shell/PanelHeader';
import type { UINode, UIAction } from '@/components/declarative/types';

interface PanelEntry { title?: string; icon?: string; node: UINode | null; }

interface Props {
  open: boolean;
  onClose: () => void;
  extName: string;
  panels: PanelEntry[];
  onAction: (a: UIAction) => void;
  loading?: boolean;
  discovering?: boolean;
}

export default function MobilePanelSheet({ open, onClose, extName, panels, onAction, loading, discovering }: Props) {
  const pathname = usePathname();
  const [closing, setClosing] = useState(false);

  // Close on navigation
  useEffect(() => { onClose(); }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClose = () => {
    setClosing(true);
    setTimeout(() => { setClosing(false); onClose(); }, 150);
  };

  if (!open && !closing) return null;

  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      {/* Overlay */}
      <div
        className="absolute inset-0 bg-black/50"
        style={{ animation: closing ? 'none' : 'overlay-fade-in 200ms ease-out' }}
        onClick={handleClose}
      />

      {/* Right-side sheet */}
      <div
        className="absolute top-0 right-0 bottom-0 w-[88vw] sm:w-96 bg-app border-l border-gray-800 flex flex-col"
        style={{ animation: closing ? 'panel-sheet-slide-out 150ms ease-in forwards' : 'panel-sheet-slide-in 200ms ease-out' }}
      >
        <div className="h-10 flex items-center justify-between px-3 border-b border-gray-800/30 bg-gray-900/30 shrink-0">
          <span className="text-xs uppercase tracking-wide text-gray-400 truncate">{extName}</span>
          <button
            onClick={handleClose}
            className="p-1 rounded text-gray-500 hover:text-gray-300 hover:bg-gray-800/50 transition-colors"
            aria-label="Close panels"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto">
          {panels.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-gray-600">
              {discovering ? (
                <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
              ) : (
                <p className="text-xs">No panels to show</p>
              )}
            </div>
          ) : (
            panels.map((p, i) => (
              <div key={i} className="border-b border-gray-800/30 last:border-b-0">
                {p.title && (
                  <PanelHeader
                    title={p.title}
                    iconName={p.icon || 'LayoutGrid'}
                    side="left"
                    collapsed={false}
                    onToggle={() => {}}
                    collapsible={false}
                  />
                )}
                <div className="ext-pane relative">
                  {loading && (
                    <div className="absolute inset-0 bg-app/40 z-10 flex items-center justify-center pointer-events-none">
                      <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
                    </div>
                  )}
                  {p.node ? (
                    <DeclarativeRenderer node={p.node} onAction={onAction} />
                  ) : (
                    <div className="py-8 flex items-center justify-center"><Loader2 className="w-4 h-4 text-blue-500 animate-spin" /></div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
