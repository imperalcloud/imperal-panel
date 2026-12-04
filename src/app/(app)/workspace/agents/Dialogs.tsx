'use client';

import { useState } from 'react';
import { BOARD_COLORS, COLOR_HEX, GOAL_MAX, NAME_MAX, type Board, type BoardColor, type Pair } from './boards';
import { glyph, where, type AgentNode } from './types';

// The three small forms of the room: a board, a pair, a name.
// One modal shell, so they look and close the same way.

function Shell({ title, hint, onClose, children }: { title: string; hint?: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="w-full max-w-md rounded-t-2xl border border-hair bg-card p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-base font-semibold text-body">{title}</h2>
        {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
        {children}
      </div>
    </div>
  );
}

const FIELD = 'mt-1 w-full rounded border border-hair bg-raised px-2.5 py-2 text-sm text-body placeholder:text-muted focus:border-primary focus:outline-none';
const LABEL = 'mt-3 block text-[11px] font-medium uppercase tracking-wide text-muted';
const BTN = 'rounded-lg border border-hair px-3 py-2 text-xs text-body hover:bg-raised';
const BTN_PRI = 'rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:bg-primary-hover disabled:opacity-50';

export function BoardDialog({ board, onSave, onDelete, onClose }: {
  board: Board | null;
  onSave: (v: { name: string; goal: string; color: BoardColor }) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(board?.name || '');
  const [goal, setGoal] = useState(board?.goal || '');
  const [color, setColor] = useState<BoardColor>(board?.color || 'blue');
  const [sure, setSure] = useState(false);
  return (
    <Shell title={board ? 'Board settings' : 'New board'} hint="A board is a team under one goal." onClose={onClose}>
      <label className={LABEL}>Name
        <input autoFocus value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder="Marketing" className={FIELD} />
      </label>
      <label className={LABEL}>Goal
        <input value={goal} maxLength={GOAL_MAX} onChange={(e) => setGoal(e.target.value)} placeholder="One line: what should come out of it" className={FIELD} />
      </label>
      <span className={LABEL}>Colour</span>
      <div className="mt-1 flex gap-2">
        {BOARD_COLORS.map((c) => (
          <button key={c} type="button" aria-label={c} aria-pressed={c === color} onClick={() => setColor(c)}
            className={`h-7 w-7 rounded-full border-2 ${c === color ? 'border-body' : 'border-transparent'}`} style={{ background: COLOR_HEX[c] }} />
        ))}
      </div>
      <div className="mt-5 flex items-center gap-2">
        {board && onDelete ? (
          sure ? (
            <button type="button" onClick={onDelete} className="rounded-lg border border-danger px-3 py-2 text-xs text-danger">Yes, delete this board</button>
          ) : (
            <button type="button" onClick={() => setSure(true)} className="text-xs text-danger hover:underline">Delete board</button>
          )
        ) : null}
        <span className="ml-auto" />
        <button type="button" onClick={onClose} className={BTN}>Cancel</button>
        <button type="button" disabled={!name.trim()} onClick={() => onSave({ name: name.trim(), goal: goal.trim(), color })} className={BTN_PRI}>
          {board ? 'Save' : 'Create'}
        </button>
      </div>
      {board && sure ? <p className="mt-2 text-[11px] text-muted">The agents keep working; only this arrangement is removed.</p> : null}
    </Shell>
  );
}

export function PairDialog({ pair, agents, nameOf, onSave, onDisband, onClose }: {
  pair: Pair | null;
  agents: AgentNode[];
  nameOf: (id: string) => string;
  onSave: (v: { a: string; b: string; name: string; goal: string }) => void;
  onDisband?: () => void;
  onClose: () => void;
}) {
  const [a, setA] = useState(pair?.a || agents[0]?.id || '');
  const [b, setB] = useState(pair?.b || agents[1]?.id || '');
  const [name, setName] = useState(pair?.name || '');
  const [goal, setGoal] = useState(pair?.goal || '');
  const same = a === b;
  const opts = agents.map((n) => (
    <option key={n.id} value={n.id}>{glyph(n)} {nameOf(n.id)} · {where(n)}</option>
  ));
  return (
    <Shell title={pair ? 'Pair' : 'New pair'} hint="Two agents under one task: one leads, the other checks." onClose={onClose}>
      {agents.length < 2 ? (
        <p className="mt-3 text-xs text-muted">Put at least two agents on this board first - add them from the list on the left.</p>
      ) : (
        <>
          <label className={LABEL}>Leads
            <select value={a} disabled={!!pair} onChange={(e) => setA(e.target.value)} className={FIELD}>{opts}</select>
          </label>
          <label className={LABEL}>Checks
            <select value={b} disabled={!!pair} onChange={(e) => setB(e.target.value)} className={FIELD}>{opts}</select>
          </label>
          {same ? <p className="mt-1 text-[11px] text-danger">A pair is two different agents.</p> : null}
          <label className={LABEL}>Pair name
            <input value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder="Landing page" className={FIELD} />
          </label>
          <label className={LABEL}>Task of the pair
            <input value={goal} maxLength={GOAL_MAX} onChange={(e) => setGoal(e.target.value)} placeholder="What they should get done together" className={FIELD} />
          </label>
        </>
      )}
      <div className="mt-5 flex items-center gap-2">
        {pair && onDisband ? <button type="button" onClick={onDisband} className="text-xs text-danger hover:underline">Disband pair</button> : null}
        <span className="ml-auto" />
        <button type="button" onClick={onClose} className={BTN}>Cancel</button>
        {agents.length >= 2 ? (
          <button type="button" disabled={same} onClick={() => onSave({ a, b, name: name.trim() || 'Pair', goal: goal.trim() })} className={BTN_PRI}>
            {pair ? 'Save' : 'Make pair'}
          </button>
        ) : null}
      </div>
    </Shell>
  );
}

export function RenameDialog({ current, fallback, onSave, onClose }: { current: string; fallback: string; onSave: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState(current);
  return (
    <Shell title="Name this agent" hint="Your own name for it, shown on every board. Leave empty to go back to the default." onClose={onClose}>
      <label className={LABEL}>Name
        <input autoFocus value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder={fallback} className={FIELD}
          onKeyDown={(e) => e.key === 'Enter' && onSave(name.trim())} />
      </label>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" onClick={onClose} className={BTN}>Cancel</button>
        <button type="button" onClick={() => onSave(name.trim())} className={BTN_PRI}>Save</button>
      </div>
    </Shell>
  );
}
