'use client';

import { useEffect, useState } from 'react';
import type { SectionDetail } from '../lib/api-types';

type Props = {
  open: boolean;
  sectionId: string | null;
  documentId: string | null;
  label: string | null;
  onClose: () => void;
};

export function SectionDrawer({ open, sectionId, documentId, label, onClose }: Props) {
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<SectionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !sectionId || !documentId) return;
    setLoading(true);
    setError(null);
    setDetail(null);
    void (async () => {
      const res = await fetch(
        `/api/sections/${encodeURIComponent(sectionId)}?document_id=${encodeURIComponent(documentId)}`,
      );
      if (res.status === 404) {
        setError('Section not found.');
        setLoading(false);
        return;
      }
      if (!res.ok) {
        setError('Could not load section.');
        setLoading(false);
        return;
      }
      setDetail((await res.json()) as SectionDetail);
      setLoading(false);
    })();
  }, [open, sectionId, documentId]);

  if (!open) return null;

  return (
    <div className="drawer-backdrop" role="presentation" onClick={onClose}>
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Citation section"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="drawer__header">
          <h2>{label ?? 'Section'}</h2>
          <button type="button" className="btn btn--ghost" onClick={onClose} aria-label="Close">
            Close
          </button>
        </header>
        <div className="drawer__body">
          {loading && <p className="muted">Loading section…</p>}
          {error && <p className="error-text">{error}</p>}
          {detail && (
            <>
              <p className="drawer__meta">
                {detail.documentTitle} · v{detail.version} · {detail.effectiveDate}
              </p>
              <pre className="drawer__text">{detail.text}</pre>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}