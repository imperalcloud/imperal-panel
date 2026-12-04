'use client';

import { useState, type Dispatch, type SetStateAction } from 'react';

interface UseShellStateReturn {
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  setLeftCollapsed: Dispatch<SetStateAction<boolean>>;
  setRightCollapsed: Dispatch<SetStateAction<boolean>>;
}

export function useShellState(): UseShellStateReturn {
  // Collapsed flags drive PanelHeader rendering. They are SYNCED from the
  // resize library (Panel.onResize -> isCollapsed()), not the authoritative source.
  // The actual collapse/expand is done via the Panel imperative API in
  // ExtensionShell so expand() restores the panel's pre-collapse size.
  // Panel sizes are saved by the library itself (useDefaultLayout in ExtensionShell).
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  return { leftCollapsed, rightCollapsed, setLeftCollapsed, setRightCollapsed };
}
