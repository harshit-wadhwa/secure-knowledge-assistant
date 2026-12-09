export type RetrievalGoldenItem = {
  id: string;
  question: string;
  caller_team: string;
  gold_doc_key: string;
  gold_section_path_contains?: string;
  expect_miss?: boolean;
  expect_acl_miss?: boolean;
};

export type RetrievalGoldenFile = {
  version: number;
  items: RetrievalGoldenItem[];
};

export type AnswerGoldenItem = {
  id: string;
  question: string;
  caller_team: string;
  answerable: boolean;
  expected_refusal?: boolean;
  expected_non_kb?: boolean;
  key_facts?: string[];
  forbidden_terms?: string[];
  gold_doc_key?: string;
};

export type AnswerGoldenFile = {
  version: number;
  items: AnswerGoldenItem[];
};

export type RetrievalMetrics = {
  mode: string;
  count: number;
  hit_at_1: number;
  hit_at_3: number;
  hit_at_5: number;
  recall_at_5: number;
  mrr: number;
  latency_ms_p50: number;
  latency_ms_p95: number;
  acl_leakage_count: number;
};

export type AnswerMetrics = {
  mode: string;
  count: number;
  citation_validity_rate: number;
  refusal_precision: number;
  refusal_recall: number;
  key_fact_match_rate: number;
  leakage_count: number;
  non_kb_correct: number;
};