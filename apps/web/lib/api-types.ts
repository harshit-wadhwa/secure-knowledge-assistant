export type SourceRow = {
  documentId: string;
  title: string;
  docType: string;
  visibility: 'company' | 'team';
  teamSlug: string | null;
  version: string;
  effectiveDate: string;
};

export type SectionDetail = {
  request_id: string;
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