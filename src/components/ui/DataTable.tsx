'use client';
import { useState, useMemo } from 'react';

interface Column<T> {
  key: string;
  label: string;
  render?: (item: T) => React.ReactNode;
  sortable?: boolean;
}

interface Props<T> {
  data: T[];
  columns: Column<T>[];
  searchKeys?: string[];
  pageSize?: number;
  onRowClick?: (item: T) => void;
  emptyMessage?: string;
}

export default function DataTable<T extends Record<string, any>>({
  data, columns, searchKeys = [], pageSize = 20, onRowClick, emptyMessage = 'No data found.',
}: Props<T>) {
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    let items = [...data];
    if (search && searchKeys.length) {
      const q = search.toLowerCase();
      items = items.filter(item => searchKeys.some(k => String(item[k] ?? '').toLowerCase().includes(q)));
    }
    if (sortKey) {
      items.sort((a, b) => {
        const av = String(a[sortKey] ?? '');
        const bv = String(b[sortKey] ?? '');
        return sortDir === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      });
    }
    return items;
  }, [data, search, searchKeys, sortKey, sortDir]);

  const paged = filtered.slice(page * pageSize, (page + 1) * pageSize);
  const totalPages = Math.ceil(filtered.length / pageSize);

  function toggleSort(key: string) {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('asc'); }
  }

  return (
    <div>
      {searchKeys.length > 0 && (
        <div className="mb-3">
          <input
 placeholder="Search..."
 value={search}
 onChange={e => { setSearch(e.target.value); setPage(0); }}
 className="field-chrome w-full max-w-xs px-3 py-2 border rounded-lg text-sm text-body focus:border-blue-500 focus:outline-none"
 />
        </div>
      )}

      {paged.length === 0 ? (
        <div className="bg-gray-900 rounded-xl border border-gray-800 p-8 text-center">
          <p className="text-gray-500 text-sm">{emptyMessage}</p>
        </div>
      ) : (
        <div className="bg-gray-900 rounded-xl border border-gray-800 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800">
                {columns.map(col => (
                  <th key={col.key}
                    onClick={() => col.sortable !== false && toggleSort(col.key)}
                    className={`px-4 py-3 text-left text-xs uppercase tracking-wide text-gray-400 ${col.sortable !== false ? 'cursor-pointer hover:text-body' : ''}`}>
                    {col.label} {sortKey === col.key && (sortDir === 'asc' ? '\u2191' : '\u2193')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {paged.map((item, i) => (
                <tr key={i}
                  onClick={() => onRowClick?.(item)}
                  className={`border-b border-gray-800/50 transition-colors ${onRowClick ? 'cursor-pointer hover:bg-gray-800/70' : 'hover:bg-gray-800/30'}`}>
                  {columns.map(col => (
                    <td key={col.key} className="px-4 py-3">
                      {col.render ? col.render(item) : String(item[col.key] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-3 text-xs text-gray-500">
          <span>{filtered.length} results</span>
          <div className="flex gap-1">
            <button onClick={() => setPage(p => Math.max(0, p - 1))} disabled={page === 0}
              className="px-2 py-1 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-30">Prev</button>
            <span className="px-2 py-1">{page + 1} / {totalPages}</span>
            <button onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))} disabled={page >= totalPages - 1}
              className="px-2 py-1 rounded bg-gray-800 hover:bg-gray-700 disabled:opacity-30">Next</button>
          </div>
        </div>
      )}
    </div>
  );
}
