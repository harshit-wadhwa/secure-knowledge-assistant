'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { SourceRow } from '../lib/api-types';

export function SourcesTable() {
  const router = useRouter();
  const [sources, setSources] = useState<SourceRow[]>([]);
  const [query, setQuery] = useState('');
  const [docType, setDocType] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (query.trim()) params.set('query', query.trim());
    if (docType.trim()) params.set('doc_type', docType.trim());
    const res = await fetch(`/api/sources?${params.toString()}`);
    if (res.status === 401) {
      router.replace('/login');
      return;
    }
    if (!res.ok) {
      setError('Could not load sources.');
      setLoading(false);
      return;
    }
    const data = (await res.json()) as { sources: SourceRow[] };
    setSources(data.sources);
    setLoading(false);
  }, [query, docType, router]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 200);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <div className="sources">
      <div className="sources__filters">
        <label>
          Filter
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title…"
            aria-label="Filter sources by title"
          />
        </label>
        <label>
          Type
          <input
            type="text"
            value={docType}
            onChange={(e) => setDocType(e.target.value)}
            placeholder="e.g. policy"
            aria-label="Filter by document type"
          />
        </label>
      </div>
      {loading && <p className="muted">Loading sources…</p>}
      {error && <p className="error-text">{error}</p>}
      {!loading && !error && (
        <div className="sources__table-wrap">
          <table className="sources__table">
            <thead>
              <tr>
                <th scope="col">Title</th>
                <th scope="col">Type</th>
                <th scope="col">Scope</th>
                <th scope="col">Version</th>
                <th scope="col">Effective</th>
              </tr>
            </thead>
            <tbody>
              {sources.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">
                    No sources match your filters.
                  </td>
                </tr>
              )}
              {sources.map((s) => (
                <tr key={s.documentId}>
                  <td>{s.title}</td>
                  <td>{s.docType}</td>
                  <td>{s.visibility === 'company' ? 'Company' : s.teamSlug ?? 'Team'}</td>
                  <td>{s.version}</td>
                  <td>{s.effectiveDate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}