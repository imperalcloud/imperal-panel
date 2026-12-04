import type { UINode } from '../declarative/types';

export interface PanelConfig {
  title: string;
  icon: string;
  default_width: number;
  min_width: number;
  max_width: number;
  /** Maps to __panel__{panel_id} tool. Set by config.ui from Auth GW. */
  panel_id?: string;
  /** Federal v4.1.8: when true, this panel renders as the center overlay
   *  (chat shifts to 380px right rail). Set by @ext.panel(center_overlay=True);
   *  emitted into unified_config by the Dev Portal panel-config sync. */
  center_overlay?: boolean;
}

export interface ShellConfig {
  chat_position: 'center' | 'left' | 'right';
  panels?: {
    left?: PanelConfig;
    right?: PanelConfig;
    /** Federal v4.1.8: declarative center-overlay slot. Backend sets this
     *  when an extension declares @ext.panel(slot="center", center_overlay=True). */
    center?: PanelConfig;
  };
  /**
   * Panel data refresh strategy:
   *   'manual', no automatic refresh (default)
   *   'interval:30s', poll every N seconds
   *   'on_event:foo,bar', re-fetch when SSE event_type matches any listed event
   */
  refresh?: string;
}

export interface ShellUIData {
  left?: UINode;
  right?: UINode;
  tray?: UINode;
  tray_panel?: UINode;
}
