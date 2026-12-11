import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

/**
 * Settings come from server/.env, then from the project root .env for anything not set
 * there. Variables already in the environment always win.
 */
const server = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(server, '.env') });
dotenv.config({ path: path.join(server, '..', '.env') });
