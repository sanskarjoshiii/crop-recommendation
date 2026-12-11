/**
 * Runs the monthly C3S forecast job (forecast/fetch_c3s.py) with the project's Python venv.
 *
 *   npm run forecast                         download the latest forecast
 *   npm run forecast -- --from-files a.nc    rebuild from downloaded files
 *
 * Setup and the CDS_API_KEY it needs are described at the top of forecast/fetch_c3s.py.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'forecast');
const venv = process.platform === 'win32'
  ? path.join(dir, '.venv', 'Scripts', 'python.exe')
  : path.join(dir, '.venv', 'bin', 'python');
if (!fs.existsSync(venv)) {
  console.error('Python environment missing. Set it up once (from the server folder):\n'
    + '  py -3 -m venv forecast/.venv            (Linux/macOS: python3 -m venv forecast/.venv)\n'
    + '  forecast/.venv/Scripts/pip install -r forecast/requirements.txt   (Linux/macOS: forecast/.venv/bin/pip ...)');
  process.exit(1);
}
const run = spawnSync(venv, [path.join(dir, 'fetch_c3s.py'), ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(run.status ?? 1);
