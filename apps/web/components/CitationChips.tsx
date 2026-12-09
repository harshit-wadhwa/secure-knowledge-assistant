'use client';

import type { AskCitation } from '@ska/contracts';

type Props = {
  citations: AskCitation[];
  onSelect: (citation: AskCitation) => void;
};

export function CitationChips({ citations, onSelect }: Props) {
  if (citations.length === 0) return null;
  return (
    <ul className="citation-list" aria-label="Sources">
      {citations.map((c) => (
        <li key={`${c.document_id}-${c.section_id}-${c.ref}`}>
          <button type="button" className="citation-chip" onClick={() => onSelect(c)}>
            <span className="citation-chip__ref">[{c.ref}]</span>
            <span className="citation-chip__title">{c.document_title}</span>
            <span className="citation-chip__section">{c.section_heading}</span>
            <span className="citation-chip__meta">
              v{c.version} · {c.effective_date}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}