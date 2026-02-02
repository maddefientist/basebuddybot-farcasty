import fs from 'node:fs';
import path from 'node:path';

function ensureDir(p: string) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

const LOG_DIR = path.join(process.cwd(), 'logs');
ensureDir(LOG_DIR);

export function logLine(line: string) {
  const stamp = new Date().toISOString();
  const out = `[${stamp}] ${line}`;
  console.log(out);
  fs.appendFileSync(path.join(LOG_DIR, 'agent.log'), out + '\n', 'utf8');
}

export function logJson(label: string, obj: unknown) {
  const stamp = new Date().toISOString();
  const out = { stamp, label, obj };
  fs.appendFileSync(path.join(LOG_DIR, 'agent.jsonl'), JSON.stringify(out) + '\n', 'utf8');
}
