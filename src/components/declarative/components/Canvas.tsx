'use client';

import React from 'react';
import type { UIComponent, UIAction } from '../types';

export interface CanvasNodeData {
  id: string;
  title: string;
  x?: number;
  y?: number;
  type?: 'service' | 'database' | 'worker' | 'gateway' | 'custom' | string;
  status?: 'healthy' | 'warning' | 'error' | 'idle' | string;
  metrics?: Record<string, unknown>;
  icon?: string;
  on_click?: UIAction;
}

export interface CanvasEdgeData {
  from: string;
  to: string;
  protocol?: string;
  status?: 'active' | 'congested' | 'failed' | string;
  latency_ms?: number | null;
  animated?: boolean;
}

export const DCanvas: UIComponent = ({ node, onAction }) => {
  const {
    nodes = [],
    edges = [],
    height = 500,
    show_minimap = true,
    className = '',
  } = (node.props || {}) as {
    nodes?: CanvasNodeData[];
    edges?: CanvasEdgeData[];
    height?: number;
    show_minimap?: boolean;
    className?: string;
  };

  const getNodeColor = (status?: string) => {
    switch (status) {
      case 'warning':
        return 'border-amber-500/50 bg-amber-500/10 text-amber-400';
      case 'error':
        return 'border-rose-500/50 bg-rose-500/10 text-rose-400';
      case 'idle':
        return 'border-zinc-500/40 bg-zinc-800/40 text-zinc-400';
      case 'healthy':
      default:
        return 'border-emerald-500/50 bg-emerald-500/10 text-emerald-400';
    }
  };

  const nodeMap = new Map<string, CanvasNodeData>();
  nodes.forEach((n) => nodeMap.set(n.id, n));

  return (
    <div
      className={`relative w-full rounded-xl border border-zinc-800 bg-zinc-950/80 backdrop-blur-md overflow-hidden select-none ${className}`}
      style={{ height: `${height}px` }}
      data-testid="spatial-canvas"
    >
      {/* Background Grid Pattern */}
      <div
        className="absolute inset-0 opacity-[0.06] pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(circle, currentColor 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* SVG Canvas for Edges */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none">
        {edges.map((edge, idx) => {
          const source = nodeMap.get(edge.from);
          const target = nodeMap.get(edge.to);
          if (!source || !target) return null;

          const x1 = (source.x ?? 100) + 90;
          const y1 = (source.y ?? 100) + 35;
          const x2 = (target.x ?? 300) + 90;
          const y2 = (target.y ?? 100) + 35;

          const midX = (x1 + x2) / 2;
          const midY = (y1 + y2) / 2;

          return (
            <g key={`edge-${idx}`}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="currentColor"
                className={`text-zinc-600 transition-colors ${edge.animated ? 'stroke-dasharray-4 animate-pulse' : ''}`}
                strokeWidth="2"
                strokeDasharray={edge.animated ? '4,4' : undefined}
              />
              {edge.protocol || edge.latency_ms ? (
                <text
                  x={midX}
                  y={midY - 6}
                  fill="currentColor"
                  className="text-[10px] font-mono fill-zinc-500 text-anchor-middle select-none"
                  textAnchor="middle"
                >
                  {edge.protocol ? edge.protocol.toUpperCase() : ''}
                  {edge.latency_ms ? ` ${edge.latency_ms}ms` : ''}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>

      {/* Nodes Layer */}
      <div className="absolute inset-0 p-4">
        {nodes.map((n) => (
          <div
            key={n.id}
            onClick={() => n.on_click && onAction && onAction(n.on_click)}
            style={{
              position: 'absolute',
              left: `${n.x ?? 50}px`,
              top: `${n.y ?? 50}px`,
              width: '180px',
            }}
            className={`p-3 rounded-lg border backdrop-blur-md cursor-pointer transition-all duration-200 hover:scale-[1.02] shadow-lg ${getNodeColor(
              n.status
            )}`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-semibold truncate text-zinc-100">{n.title}</span>
              <span className="w-2 h-2 rounded-full bg-current shadow-[0_0_8px_currentColor]" />
            </div>
            {n.type ? (
              <span className="text-[10px] font-mono uppercase tracking-wider opacity-70 block mb-1">
                {n.type}
              </span>
            ) : null}
            {n.metrics && Object.keys(n.metrics).length > 0 ? (
              <div className="mt-2 pt-1.5 border-t border-white/10 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] font-mono opacity-80">
                {Object.entries(n.metrics).slice(0, 3).map(([k, v]) => (
                  <span key={k}>
                    {k}: {String(v)}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>

      {/* Mini-map indicator */}
      {show_minimap ? (
        <div className="absolute bottom-3 right-3 px-2 py-1 rounded bg-zinc-900/90 border border-zinc-800 text-[10px] font-mono text-zinc-400 select-none">
          Spatial Canvas · {nodes.length} nodes · {edges.length} edges
        </div>
      ) : null}
    </div>
  );
};
export default DCanvas;
