export type SearchHit = {
  chunkId: string;
  content: string;
  chunkOrdinal: number;
  sectionId: string;
  sectionHeading: string;
  sectionPath: string;
  pageStart: number | null;
  pageEnd: number | null;
  documentId: string;
  documentTitle: string;
  docType: string;
  version: string;
  effectiveDate: string;
  visibility: 'company' | 'team';
  ownerTeamId: string | null;
  teamSlug: string | null;
  vectorScore: number;
  rerankScore: number;
  score: number;
};

export type SourceSummary = {
  documentId: string;
  title: string;
  docType: string;
  visibility: 'company' | 'team';
  teamSlug: string | null;
  version: string;
  effectiveDate: string;
  sections?: Array<{ sectionId: string; heading: string; sectionPath: string }>;
};

export type SectionDetail = {
  documentId: string;
  documentTitle: string;
  sectionId: string;
  sectionHeading: string;
  sectionPath: string;
  version: string;
  effectiveDate: string;
  teamSlug: string | null;
  pageStart: number | null;
  pageEnd: number | null;
  text: string;
};