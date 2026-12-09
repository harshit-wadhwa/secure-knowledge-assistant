import '../config/loadDotenv.js';
import { writeFileSync } from 'node:fs';
import { resolveFromRepo } from '../config/paths.js';
import { exportAgentGraphMermaid } from '../modules/agent/graph.js';

const outPath = resolveFromRepo('docs/langgraph.md');
const mermaid = exportAgentGraphMermaid();
const doc = `# LangGraph agent (generated)

\`\`\`mermaid
${mermaid}
\`\`\`
`;
writeFileSync(outPath, doc, 'utf8');
console.log(`Wrote ${outPath}`);