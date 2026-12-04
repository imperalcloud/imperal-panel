import type { UINode, UIAction } from '@/components/declarative/types';
import { TrayItem } from './TrayItem';

export interface TrayExtension {
  appId: string;
  /** Item id within the app; distinguishes two items published by one app. */
  trayId: string;
  icon: string;
  badge?: UINode | null;
  panel?: UINode | null;
}

interface Props {
  extensions: TrayExtension[];
  onAction?: (action: UIAction) => void;
}

export function SystemTray({ extensions, onAction }: Props) {
  if (extensions.length === 0) return null;

  return (
    <div className="flex items-center gap-1">
      {extensions.map((ext) => (
        <TrayItem
          key={`${ext.appId}:${ext.trayId}`}
          appId={ext.appId}
          trayId={ext.trayId}
          icon={ext.icon}
          badge={ext.badge}
          panel={ext.panel}
          onAction={onAction}
        />
      ))}
    </div>
  );
}
