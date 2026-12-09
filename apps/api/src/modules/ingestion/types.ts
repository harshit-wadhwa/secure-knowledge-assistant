export type BlockKind = 'heading' | 'paragraph' | 'table';

export type ContentBlock = {
  kind: BlockKind;
  text: string;
  level?: number;
  page?: number;
  bold?: boolean;
  fontSize?: number;
};

export type ParsedSection = {
  ordinal: number;
  level: number;
  heading: string;
  sectionPath: string;
  pageStart: number | null;
  pageEnd: number | null;
  content: string;
};

export type ChunkDraft = {
  sectionOrdinal: number;
  ordinal: number;
  content: string;
  embedText: string;
  tokenEstimate: number;
};