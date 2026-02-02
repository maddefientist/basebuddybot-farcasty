import { getAddress, isAddress } from 'viem';
import type { Target, Hex } from '../types.js';

export function loadSeededTargets(labelsCsv: string, addrsCsv: string): Target[] {
  const labels = labelsCsv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const addrs = addrsCsv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((a) => isAddress(a)) as Hex[];

  const out: Target[] = [];
  for (let i = 0; i < Math.min(labels.length, addrs.length); i++) {
    out.push({ label: labels[i], address: getAddress(addrs[i]) as Hex, source: 'seeded' });
  }
  return out;
}
