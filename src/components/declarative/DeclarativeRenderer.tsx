'use client';

import type { ComponentProps } from 'react';
import AppIcon from '@/components/AppIcon';
import {
  DeclarativeRenderer as CanonicalDeclarativeRenderer,
  configureAppIconRenderer,
  registerComponent,
  renderChildren,
} from '@imperal/ui-kit';
import DModal from './components/Modal';
import DToast from './components/Toast';
import DDataTable from './components/DataTable';
import DGhost from './components/Ghost';
import DAgentPresence from './components/AgentPresence';
import DCanvas from './components/Canvas';

configureAppIconRenderer(({ appId, displayName, className }) => (
  <AppIcon appId={appId} displayName={displayName} className={className} />
));

// Modals, DataTables, Toasts
registerComponent('Modal', DModal);
registerComponent('Dialog', DModal);
registerComponent('DataTable', DDataTable);
registerComponent('data_table', DDataTable);
registerComponent('datatable', DDataTable);
registerComponent('Toast', DToast);
registerComponent('toast', DToast);

// Future-proof 5.15 UI Kit Primitives
registerComponent('Ghost', DGhost);
registerComponent('ghost', DGhost);
registerComponent('AgentPresence', DAgentPresence);
registerComponent('agentpresence', DAgentPresence);
registerComponent('Canvas', DCanvas);
registerComponent('canvas', DCanvas);

type RendererProps = ComponentProps<typeof CanonicalDeclarativeRenderer>;

/** Panel host boundary for the canonical renderer. */
export function DeclarativeRenderer(props: RendererProps) {
  return (
    <div className="imperal-ui contents">
      <CanonicalDeclarativeRenderer {...props} />
    </div>
  );
}

export { renderChildren };
