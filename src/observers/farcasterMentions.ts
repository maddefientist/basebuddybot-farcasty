import fs from 'node:fs';
import path from 'node:path';
import { getAddress, isAddress } from 'viem';
import type { Target, Hex } from '../types.js';

type MentionsState = {
  seen: string[];
};

const STATE_DIR = path.join(process.cwd(), 'state');
const MENTIONS_FILE = path.join(STATE_DIR, 'mentions.json');

function ensureDir() {
  if (!fs.existsSync(STATE_DIR)) fs.mkdirSync(STATE_DIR, { recursive: true });
}

function loadSeen(): Set<string> {
  ensureDir();
  if (!fs.existsSync(MENTIONS_FILE)) return new Set();
  try {
    const raw = JSON.parse(fs.readFileSync(MENTIONS_FILE, 'utf8')) as MentionsState;
    return new Set(raw.seen ?? []);
  } catch {
    return new Set();
  }
}

function saveSeen(seen: Set<string>) {
  ensureDir();
  const items = Array.from(seen).slice(-100);
  const next: MentionsState = { seen: items };
  fs.writeFileSync(MENTIONS_FILE, JSON.stringify(next, null, 2));
}

/**
 * Minimal mentions observer using Neynar.
 * Watches mentions for a given FID and attempts to extract an Ethereum address from the cast text.
 *
 * This is intentionally conservative:
 * - Only uses the first 0x...40hex pattern found.
 * - Only returns one target per cycle.
 */
export async function fetchMentionTarget(params: {
  apiKey: string;
  fidToWatch: string;
}): Promise<Target | null> {
  const { apiKey, fidToWatch } = params;
  if (!apiKey || !fidToWatch) return null;

  const url = new URL('https://api.neynar.com/v2/farcaster/notifications');
  url.searchParams.set('fid', fidToWatch);
  url.searchParams.set('type', 'mentions');
  url.searchParams.set('limit', '5');

  const res = await fetch(url.toString(), {
    headers: { 'x-api-key': apiKey },
  });

  if (!res.ok) return null;
  const json = (await res.json()) as any;

  const notifications = json?.notifications ?? [];
  const seen = loadSeen();
  for (const n of notifications) {
    const text: string | undefined = n?.cast?.text;
    const author: string | undefined = n?.cast?.author?.username;
    const castHash: string | undefined = n?.cast?.hash;
    if (!text) continue;
    if (castHash && seen.has(castHash)) continue;

    const m = text.match(/0x[a-fA-F0-9]{40}/);
    if (!m) continue;
    if (!isAddress(m[0])) continue;

    if (castHash) {
      seen.add(castHash);
      saveSeen(seen);
    }

    return {
      label: author ? `@${author}` : 'farcaster_user',
      address: getAddress(m[0]) as Hex,
      source: 'farcaster',
    };
  }

  return null;
}
