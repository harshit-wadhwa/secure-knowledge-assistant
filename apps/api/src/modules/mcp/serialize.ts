import type { SearchHit, SectionDetail, SourceSummary } from '../knowledge/types.js';

export function mapSearchHit(hit: SearchHit) {
  return {
    document_id: hit.documentId,
    document_title: hit.documentTitle,
    section_id: hit.sectionId,
    section_heading: hit.sectionHeading,
    section_path: hit.sectionPath,
    version: hit.version,
    effective_date: hit.effectiveDate,
    team: hit.teamSlug ?? 'company',
    page_start: hit.pageStart,
    page_end: hit.pageEnd,
    score: hit.score,
    text: hit.content,
  };
}

export function mapSectionDetail(section: SectionDetail) {
  return {
    document_id: section.documentId,
    document_title: section.documentTitle,
    section_id: section.sectionId,
    section_heading: section.sectionHeading,
    section_path: section.sectionPath,
    version: section.version,
    effective_date: section.effectiveDate,
    team: section.teamSlug ?? 'company',
    page_start: section.pageStart,
    page_end: section.pageEnd,
    text: section.text,
  };
}

export function mapSource(source: SourceSummary) {
  return {
    document_id: source.documentId,
    title: source.title,
    doc_type: source.docType,
    team: source.teamSlug ?? 'company',
    visibility: source.visibility,
    version: source.version,
    effective_date: source.effectiveDate,
    ...(source.sections
      ? {
          sections: source.sections.map((s) => ({
            section_id: s.sectionId,
            heading: s.heading,
            section_path: s.sectionPath,
          })),
        }
      : {}),
  };
}