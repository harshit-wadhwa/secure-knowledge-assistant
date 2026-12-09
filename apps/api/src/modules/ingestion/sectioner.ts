import type { ContentBlock, ParsedSection } from './types.js';

type SectionNode = {
  level: number;
  heading: string;
  pageStart: number | null;
  pageEnd: number | null;
  body: string[];
  children: SectionNode[];
};

export type SectionerResult = {
  sections: ParsedSection[];
  warnings: string[];
};

function buildTree(blocks: ContentBlock[]): { roots: SectionNode[]; warnings: string[] } {
  const warnings: string[] = [];
  const roots: SectionNode[] = [];
  const stack: SectionNode[] = [];

  const newNode = (level: number, heading: string, page?: number): SectionNode => ({
    level,
    heading,
    pageStart: page ?? null,
    pageEnd: page ?? null,
    body: [],
    children: [],
  });

  const hasHeadings = blocks.some((b) => b.kind === 'heading');
  if (!hasHeadings) {
    warnings.push('No headings detected; using page-based fallback sections');
    const byPage = new Map<number, string[]>();
    for (const block of blocks) {
      if (block.kind === 'heading') continue;
      const page = block.page ?? 1;
      const arr = byPage.get(page) ?? [];
      arr.push(block.text);
      byPage.set(page, arr);
    }
    for (const [page, texts] of [...byPage.entries()].sort((a, b) => a[0] - b[0])) {
      const content = texts.join('\n\n').trim();
      if (!content) continue;
      roots.push({
        level: 1,
        heading: `Page ${page}`,
        pageStart: page,
        pageEnd: page,
        body: [content],
        children: [],
      });
    }
    if (roots.length === 0) {
      const all = blocks
        .filter((b) => b.kind !== 'heading')
        .map((b) => b.text)
        .join('\n\n');
      roots.push({
        level: 1,
        heading: 'Document',
        pageStart: 1,
        pageEnd: 1,
        body: [all],
        children: [],
      });
    }
    return { roots, warnings };
  }

  for (const block of blocks) {
    if (block.kind === 'heading') {
      const level = block.level ?? 1;
      const node = newNode(level, block.text, block.page);
      while (stack.length > 0 && stack[stack.length - 1]!.level >= level) {
        stack.pop();
      }
      if (stack.length === 0) {
        roots.push(node);
      } else {
        stack[stack.length - 1]!.children.push(node);
      }
      stack.push(node);
      continue;
    }

    const target = stack.length > 0 ? stack[stack.length - 1]! : null;
    if (!target) {
      const doc = newNode(1, 'Introduction', block.page);
      doc.body.push(block.text);
      roots.push(doc);
      stack.push(doc);
      continue;
    }
    target.body.push(block.text);
    if (block.page !== undefined) {
      target.pageStart = target.pageStart ?? block.page;
      target.pageEnd = block.page;
    }
  }

  return { roots, warnings };
}

function flattenSections(nodes: SectionNode[]): ParsedSection[] {
  const out: ParsedSection[] = [];
  let ordinal = 0;

  const walk = (node: SectionNode, path: string[]) => {
    const sectionPath = [...path, node.heading].join(' > ');
    const content = node.body.join('\n\n').trim();
    if (content || node.children.length === 0) {
      out.push({
        ordinal: ordinal++,
        level: node.level,
        heading: node.heading,
        sectionPath,
        pageStart: node.pageStart,
        pageEnd: node.pageEnd,
        content: content || node.heading,
      });
    }
    for (const child of node.children) {
      walk(child, [...path, node.heading]);
    }
  };

  for (const root of nodes) {
    walk(root, []);
  }

  return out;
}

export function sectionize(blocks: ContentBlock[]): SectionerResult {
  const { roots, warnings } = buildTree(blocks);
  const sections = flattenSections(roots);
  if (sections.length === 0) {
    throw new Error('Sectioning produced no sections');
  }
  return { sections, warnings };
}