import { TransactionIntent } from '../types.js';

export type PolicyConfig = {
  maxTipWei: bigint;
  dailyBudgetWei: bigint;
  allowlist: Set<`0x${string}`>;
};

export type PolicyDecision =
  | { ok: true }
  | { ok: false; reason: string };

export function checkIntentPolicy(
  intent: TransactionIntent,
  spentTodayWei: bigint,
  cfg: PolicyConfig,
): PolicyDecision {
  const to = intent.kind === 'eth_tip' ? intent.to : intent.to;

  if (cfg.allowlist.size > 0 && !cfg.allowlist.has(to)) {
    return { ok: false, reason: `Recipient not in allowlist: ${to}` };
  }

  if (intent.kind === 'eth_tip') {
    if (intent.valueWei <= 0n) return { ok: false, reason: 'Tip amount must be > 0' };
    if (intent.valueWei > cfg.maxTipWei) {
      return { ok: false, reason: `Tip exceeds MAX_TIP_WEI (${cfg.maxTipWei})` };
    }
    if (spentTodayWei + intent.valueWei > cfg.dailyBudgetWei) {
      return { ok: false, reason: `Daily budget exceeded (${cfg.dailyBudgetWei})` };
    }
  }

  // For ERC20 tips, you’ll likely cap by token amount or estimated ETH cost.
  // Keep as "allowed" for now (extend later).
  return { ok: true };
}
