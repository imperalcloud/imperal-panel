'use client';

import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { ChevronUp, ChevronDown, ChevronsUpDown, Check, icons } from 'lucide-react';
import type { UIComponent, UIAction, Column } from '@imperal/ui-kit';
import { useOnConfirm } from '@imperal/ui-kit';

type SortDir = 'asc' | 'desc' | null;

interface SortState {
  key: string;
  dir: SortDir;
}

interface EditState {
  rowIdx: number;
  colKey: string;
}

interface BulkActionDef {
  label: string;
  icon?: string;
  action: UIAction;
  variant?: 'primary' | 'danger' | 'default' | string;
  confirm?: string;
}

function SelectCheckbox({ checked, onChange, ariaLabel = 'Select item' }: { checked: boolean; onChange: () => void; ariaLabel?: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={e => { e.stopPropagation(); onChange(); }}
      className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-colors cursor-pointer flex-shrink-0 focus-visible:ring-2 focus-visible:ring-focus/70 ${
        checked ? 'bg-primary border-primary' : 'border-stroke hover:border-body bg-transparent'
      }`}
    >
      {checked && <Check className="w-3 h-3 text-primary-fg stroke-[3]" />}
    </button>
  );
}

export const DDataTable: UIComponent = ({ node, onAction }) => {
  const {
    columns = [],
    rows = [],
    on_row_click,
    on_cell_edit,
    empty_text = 'No data',
    sticky_header = false,
    max_height,
    selectable = false,
    selection_key = 'id',
    bulk_actions: rawBulkActions = [],
  } = node.props as {
    columns?: Column[];
    rows?: Record<string, unknown>[];
    on_row_click?: UIAction;
    on_cell_edit?: UIAction;
    empty_text?: string;
    sticky_header?: boolean;
    max_height?: string;
    selectable?: boolean;
    selection_key?: string;
    bulk_actions?: BulkActionDef[];
  };

  const onConfirm = useOnConfirm();
  const [sort, setSort] = useState<SortState>({ key: '', dir: null });
  const [editing, setEditing] = useState<EditState | null>(null);
  const [editValue, setEditValue] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);

  // Clear selections when rows change
  useEffect(() => {
    setSelectedIds(new Set());
  }, [rows]);

  // Focus input when entering edit mode
  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const getRowId = useCallback((row: Record<string, unknown>, index: number): string => {
    if (selection_key && row[selection_key] !== undefined && row[selection_key] !== null) {
      return String(row[selection_key]);
    }
    if (row.id !== undefined && row.id !== null) return String(row.id);
    if (row.app_id !== undefined && row.app_id !== null) return String(row.app_id);
    if (row.user_id !== undefined && row.user_id !== null) return String(row.user_id);
    return `row-${index}`;
  }, [selection_key]);

  const sorted = useMemo(() => {
    const indexed = rows.map((row, sourceIndex) => ({ row, sourceIndex }));
    if (!sort.key || !sort.dir) return indexed;
    return indexed.sort((aEntry, bEntry) => {
      const a = aEntry.row;
      const b = bEntry.row;
      const av = a[sort.key];
      const bv = b[sort.key];
      const aStr = String(av ?? '');
      const bStr = String(bv ?? '');
      const cmp = isNaN(Number(aStr)) || isNaN(Number(bStr))
        ? aStr.localeCompare(bStr)
        : Number(aStr) - Number(bStr);
      return sort.dir === 'asc' ? cmp : -cmp;
    });
  }, [rows, sort]);

  const allRowIds = useMemo(() => {
    return sorted.map(({ row, sourceIndex }) => getRowId(row, sourceIndex));
  }, [sorted, getRowId]);

  const allSelected = allRowIds.length > 0 && selectedIds.size === allRowIds.length;

  const handleToggleSelectAll = useCallback(() => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(allRowIds));
    }
  }, [allSelected, allRowIds]);

  const handleToggleRow = useCallback((id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleBulkAction = useCallback(async (ba: BulkActionDef) => {
    if (!onAction) return;
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;

    if (ba.confirm) {
      const confirmed = await onConfirm(ba.confirm);
      if (!confirmed) return;
    }

    const enriched: UIAction = {
      ...ba.action,
      params: {
        ...(ba.action.params || {}),
        selected_ids: ids,
        ids: ids,
        app_ids: ids,
        user_ids: ids,
        message_ids: ids,
      },
    };
    onAction(enriched);
    setSelectedIds(new Set());
  }, [selectedIds, onAction, onConfirm]);

  const handleSort = (col: Column) => {
    if (!col.sortable) return;
    setSort((prev) => {
      if (prev.key !== col.key) return { key: col.key, dir: 'asc' };
      if (prev.dir === 'asc') return { key: col.key, dir: 'desc' };
      return { key: '', dir: null };
    });
  };

  const startEdit = (sourceIndex: number, colKey: string, currentVal: unknown) => {
    setEditing({ rowIdx: sourceIndex, colKey });
    setEditValue(String(currentVal ?? ''));
  };

  const commitEdit = (sourceIndex: number, colKey: string) => {
    if (!editing) return;
    setEditing(null);
    const row = rows[sourceIndex];
    if (on_cell_edit && onAction) {
      onAction({
        ...on_cell_edit,
        params: {
          ...on_cell_edit.params,
          row_index: sourceIndex,
          column_key: colKey,
          value: editValue,
          row,
        },
      });
    }
  };

  const cancelEdit = () => {
    setEditing(null);
  };

  const bulkActions = rawBulkActions || [];
  const hasSelection = selectedIds.size > 0;

  return (
    <div className="flex flex-col w-full">
      {/* Bulk action toolbar */}
      {selectable && hasSelection && (
        <div className="sticky top-0 z-20 px-3 py-2 border-b border-primary/30 bg-card rounded-t-md flex items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleToggleSelectAll}
              className="flex items-center gap-1.5 text-xs text-primary hover:text-primary font-medium transition-colors"
            >
              <SelectCheckbox checked={allSelected} onChange={handleToggleSelectAll} ariaLabel="Select all rows" />
              <span>{allSelected ? 'All selected' : `${selectedIds.size} selected`}</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-xs text-muted hover:text-body ml-2 underline transition-colors"
            >
              Clear
            </button>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {bulkActions.map((ba, idx) => {
              const Icon = ba.icon ? (icons[ba.icon as keyof typeof icons] ?? null) : null;
              const isDanger = ba.variant === 'danger';
              const isPrimary = ba.variant === 'primary';
              const btnClasses = isDanger
                ? 'bg-danger text-danger-fg hover:bg-danger/90'
                : isPrimary
                ? 'bg-primary text-primary-fg hover:bg-primary/90'
                : 'bg-raised text-body hover:bg-stroke';

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleBulkAction(ba)}
                  className={`text-xs px-2.5 py-1 rounded-md font-medium transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm ${btnClasses}`}
                >
                  {Icon && <Icon className="w-3.5 h-3.5" />}
                  <span>{ba.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div
        className="surface overflow-auto rounded-md border divide-hairline"
        style={max_height ? { maxHeight: max_height } : undefined}
      >
        <table className="w-full text-sm border-collapse">
          <thead className={sticky_header ? 'sticky top-0 z-10' : ''}>
            <tr className="bg-card/60 border-b divide-hairline">
              {selectable && (
                <th className="w-10 px-3 py-2.5 text-center">
                  <SelectCheckbox
                    checked={allSelected}
                    onChange={handleToggleSelectAll}
                    ariaLabel="Select all rows"
                  />
                </th>
              )}
              {columns.map((col) => (
                <th
                  key={col.key}
                  aria-sort={sort.key === col.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
                  style={col.width ? { width: col.width } : undefined}
                  className={[
                    'px-3 py-2.5 text-left text-xs font-medium text-muted uppercase tracking-wide',
                    'whitespace-nowrap select-none',
                    col.sortable ? 'cursor-pointer hover:text-body transition-colors' : '',
                  ].join(' ')}
                >
                  <button type="button" disabled={!col.sortable} onClick={() => handleSort(col)} className="flex items-center gap-1 disabled:cursor-default">
                    {col.label}
                    {col.sortable && (
                      <span className="flex flex-col">
                        {sort.key === col.key && sort.dir === 'asc' ? (
                          <ChevronUp className="w-3 h-3 text-primary" />
                        ) : sort.key === col.key && sort.dir === 'desc' ? (
                          <ChevronDown className="w-3 h-3 text-primary" />
                        ) : (
                          <ChevronsUpDown className="w-3 h-3 text-subtle" />
                        )}
                      </span>
                    )}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + (selectable ? 1 : 0)}
                  className="px-4 py-8 text-center text-muted text-sm"
                >
                  {empty_text}
                </td>
              </tr>
            ) : (
              sorted.map(({ row, sourceIndex }) => {
                const rowId = getRowId(row, sourceIndex);
                const isSelected = selectedIds.has(rowId);

                return (
                  <tr
                    key={sourceIndex}
                    onClick={() => {
                      if (on_row_click && onAction) {
                        onAction({
                          ...on_row_click,
                          params: { ...on_row_click.params, row, row_index: sourceIndex },
                        });
                      }
                    }}
                    className={[
                      'border-b divide-hairline transition-colors',
                      isSelected ? 'bg-primary/10 hover:bg-primary/15' : 'hover:bg-card/40',
                      on_row_click ? 'cursor-pointer' : '',
                    ].join(' ')}
                  >
                    {selectable && (
                      <td className="w-10 px-3 py-2 text-center" onClick={e => e.stopPropagation()}>
                        <SelectCheckbox
                          checked={isSelected}
                          onChange={() => handleToggleRow(rowId)}
                          ariaLabel={`Select row ${rowId}`}
                        />
                      </td>
                    )}
                    {columns.map((col) => {
                      const val = row[col.key];
                      const isEditing =
                        editing?.rowIdx === sourceIndex && editing?.colKey === col.key;
                      return (
                        <td
                          key={col.key}
                          className="px-3 py-2 text-body"
                          onDoubleClick={() => {
                            if (col.editable) {
                              startEdit(sourceIndex, col.key, val);
                            }
                          }}
                        >
                          {isEditing ? (
                            <input
                              ref={inputRef}
                              value={editValue}
                              onChange={(e) => setEditValue(e.target.value)}
                              onBlur={() => commitEdit(sourceIndex, col.key)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitEdit(sourceIndex, col.key);
                                if (e.key === 'Escape') cancelEdit();
                              }}
                              className="w-full px-1.5 py-0.5 text-xs bg-panel border border-primary rounded text-body focus:outline-none"
                            />
                          ) : (
                            String(val ?? '')
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default DDataTable;
