import fs from 'node:fs';

const LINE_RE = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/;

export type EnvFile = {
  lines: string[];
  index: Map<string, number>;
  values: Map<string, string>;
};

function parseValue(raw: string): string {
  const v = raw.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1);
  }
  return v;
}

export function loadEnvFile(envPath: string): EnvFile {
  const text = fs.readFileSync(envPath, 'utf8');
  const lines = text.split(/\r?\n/);
  const index = new Map<string, number>();
  const values = new Map<string, string>();

  lines.forEach((line, i) => {
    const m = line.match(LINE_RE);
    if (!m) return;
    const key = m[1];
    const value = parseValue(m[2] ?? '');
    index.set(key, i);
    values.set(key, value);
  });

  return { lines, index, values };
}

export function setEnvValue(envPath: string, key: string, value: string): void {
  const env = loadEnvFile(envPath);
  const line = `${key}=${value}`;

  if (env.index.has(key)) {
    const i = env.index.get(key) as number;
    env.lines[i] = line;
  } else {
    if (env.lines.length && env.lines[env.lines.length - 1] !== '') {
      env.lines.push('');
    }
    env.lines.push(line);
  }

  fs.writeFileSync(envPath, env.lines.join('\n'), 'utf8');
}

export function getEnvValue(envPath: string, key: string): string {
  const env = loadEnvFile(envPath);
  return env.values.get(key) ?? '';
}
