import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import { getRepoRoot } from './paths.js';

const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const repoRoot = getRepoRoot();

config({ path: path.join(repoRoot, '.env') });
config({ path: path.join(apiRoot, '.env') });