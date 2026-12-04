// Ambient type declarations for react-cytoscapejs + cytoscape-cose-bilkent.
// The upstream packages do not publish @types. We keep the typings minimal
// and permissive, the DGraph renderer owns stronger internal types.

declare module 'react-cytoscapejs' {
  import { ComponentType } from 'react';

  interface CytoscapeComponentProps {
    elements: Array<{ data: Record<string, unknown> }>;
    style?: React.CSSProperties;
    stylesheet?: Array<{ selector: string; style: Record<string, unknown> }>;
    layout?: Record<string, unknown>;
    cy?: (cy: unknown) => void;
    minZoom?: number;
    maxZoom?: number;
    wheelSensitivity?: number;
    pan?: { x: number; y: number };
    zoom?: number;
    autoungrabify?: boolean;
    autolock?: boolean;
  }

  const CytoscapeComponent: ComponentType<CytoscapeComponentProps>;
  export default CytoscapeComponent;
}

declare module 'cytoscape-cose-bilkent' {
  const ext: (cytoscape: unknown) => void;
  export default ext;
}
