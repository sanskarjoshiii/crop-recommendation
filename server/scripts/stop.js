/**
 * Frees the API port by stopping whatever is listening on it.
 *
 * A leftover server from an earlier run is the usual cause of EADDRINUSE, and hunting the
 * process down by hand mid-demo is the last thing anyone needs.
 *
 * Run: npm run stop        (or: npm run stop -- 5173  to free the frontend port)
 */
import { execSync } from 'node:child_process';
import '../src/env.js';

const port = Number(process.argv[2]) || Number(process.env.PORT) || 5000;

function pidsOnPort(p) {
  try {
    // netstat is available on every Windows install; -ano gives the owning PID.
    const out = execSync(`netstat -ano -p tcp`, { encoding: 'utf8' });
    const pids = new Set();
    for (const line of out.split(/\r?\n/)) {
      // e.g.  TCP    0.0.0.0:5000    0.0.0.0:0    LISTENING    20740
      const m = line.match(/^\s*TCP\s+\S+:(\d+)\s+\S+\s+LISTENING\s+(\d+)\s*$/i);
      if (m && Number(m[1]) === p) pids.add(m[2]);
    }
    return [...pids];
  } catch {
    return [];
  }
}

const pids = pidsOnPort(port);

if (!pids.length) {
  console.log(`\n  Port ${port} is already free.\n`);
  process.exit(0);
}

for (const pid of pids) {
  try {
    execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' });
    console.log(`  Stopped process ${pid} on port ${port}`);
  } catch {
    console.log(`  Could not stop process ${pid} — you may need an elevated terminal`);
  }
}

const remaining = pidsOnPort(port);
console.log(
  remaining.length
    ? `\n  Port ${port} is still in use by ${remaining.join(', ')}.\n`
    : `\n  Port ${port} is now free — run "npm run dev".\n`
);
