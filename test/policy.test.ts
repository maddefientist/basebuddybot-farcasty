import { describe, it, expect } from 'vitest';
import { checkIntentPolicy } from '../src/policy/policyEngine.js';
import { makeEthTipIntent } from '../src/onchain/intents.js';
import type { Target } from '../src/types.js';

const addr1 = '0x0000000000000000000000000000000000000001' as const;
const addr2 = '0x0000000000000000000000000000000000000002' as const;

const target1: Target = { label: 't1', address: addr1, source: 'seeded' };

function makeIntent(valueWei: bigint) {
  return makeEthTipIntent({
    to: addr1,
    valueWei,
    reason: 'test',
    target: target1,
  });
}

describe('checkIntentPolicy', () => {
  it('allows when under caps and allowlist empty', () => {
    const intent = makeIntent(100n);
    const decision = checkIntentPolicy(intent, 0n, {
      maxTipWei: 1000n,
      dailyBudgetWei: 5000n,
      allowlist: new Set(),
    });
    expect(decision.ok).toBe(true);
  });

  it('rejects if recipient not in allowlist', () => {
    const intent = makeIntent(100n);
    const decision = checkIntentPolicy(intent, 0n, {
      maxTipWei: 1000n,
      dailyBudgetWei: 5000n,
      allowlist: new Set([addr2]),
    });
    expect(decision.ok).toBe(false);
    if (!decision.ok) expect(decision.reason).toMatch('allowlist');
  });

  it('rejects if tip exceeds per-tx cap', () => {
    const intent = makeIntent(2000n);
    const decision = checkIntentPolicy(intent, 0n, {
      maxTipWei: 1000n,
      dailyBudgetWei: 5000n,
      allowlist: new Set([addr1]),
    });
    expect(decision.ok).toBe(false);
    if (!decision.ok) expect(decision.reason).toMatch('MAX_TIP_WEI');
  });

  it('rejects if daily budget exceeded', () => {
    const intent = makeIntent(600n);
    const decision = checkIntentPolicy(intent, 4500n, {
      maxTipWei: 1000n,
      dailyBudgetWei: 5000n,
      allowlist: new Set([addr1]),
    });
    expect(decision.ok).toBe(false);
    if (!decision.ok) expect(decision.reason).toMatch('Daily budget exceeded');
  });
});
