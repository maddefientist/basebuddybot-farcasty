import type { AppConfig } from './config.js';
import type { Publisher } from './publisher/publisher.js';
import type { Target, Receipt, TransactionIntent, Hex } from './types.js';
import { logJson, logLine } from './utils/logger.js';
import { isoNow } from './utils/time.js';
import { loadBudget, saveBudget } from './policy/budgets.js';
import { checkIntentPolicy, type PolicyConfig } from './policy/policyEngine.js';
import { makeEthTipIntent } from './onchain/intents.js';
import { explorerTx } from './onchain/receipts.js';

export class Agent {
  private idx = 0;

  constructor(
    private cfg: AppConfig,
    private deps: {
      publisher: Publisher;
      policy: PolicyConfig;
      getTarget: () => Promise<Target | null>;
      onchain: {
        chainName: string;
        explorerBaseUrl?: string;
        getBalanceWei: () => Promise<bigint>;
        simulateEthTransfer: (to: Hex, valueWei: bigint) => Promise<void>;
        sendEthTransfer: (to: Hex, valueWei: bigint) => Promise<Hex>;
      };
    },
  ) {}

  async tick(): Promise<void> {
    this.idx++;
    const cycle = this.idx;

    logLine(`Cycle ${cycle}: start`);

    const budget = loadBudget();
    const spentTodayWei = BigInt(budget.spentWei);

    const target = await this.deps.getTarget();
    if (!target) {
      logLine(`Cycle ${cycle}: no target found; skipping`);
      return;
    }

    // Conservative: fixed tip size = min(MAX_TIP_WEI, remaining budget / 2), with a floor
    const remaining = this.cfg.DAILY_BUDGET_WEI - spentTodayWei;
    const suggested = remaining / 2n;
    const tipWei = clampBigint(100000000000000n, this.cfg.MAX_TIP_WEI, suggested); // floor: 0.0001 ETH

    const intent = makeEthTipIntent({
      to: target.address,
      valueWei: tipWei,
      reason: `Autonomous micro-tip for Builder Quest activity (source=${target.source})`,
      target,
    });

    const decision = checkIntentPolicy(intent, spentTodayWei, this.deps.policy);
    if (!decision.ok) {
      logLine(`Cycle ${cycle}: policy reject: ${decision.reason}`);
      logJson('policy_reject', { cycle, decision, intent });
      return;
    }

    // Balance check
    const bal = await this.deps.onchain.getBalanceWei();
    if (bal < tipWei) {
      logLine(`Cycle ${cycle}: insufficient balance; balance=${bal} tip=${tipWei}`);
      return;
    }

    // Simulate before sending
    try {
      await this.deps.onchain.simulateEthTransfer(intent.to, intent.valueWei);
    } catch (e: any) {
      logLine(`Cycle ${cycle}: simulation failed: ${String(e?.message ?? e)}`);
      logJson('simulation_failed', { cycle, intent, error: String(e) });
      return;
    }

    let txHash: Hex | undefined;
    if (this.cfg.DRY_RUN) {
      logLine(`Cycle ${cycle}: DRY_RUN=true; not broadcasting`);
    } else {
      try {
        txHash = await this.deps.onchain.sendEthTransfer(intent.to, intent.valueWei);
        logLine(`Cycle ${cycle}: broadcast tx ${txHash}`);
      } catch (e: any) {
        logLine(`Cycle ${cycle}: broadcast failed: ${String(e?.message ?? e)}`);
        logJson('broadcast_failed', { cycle, intent, error: String(e) });
        return;
      }
    }

    // Update budget only if we actually broadcast
    const newSpent = txHash ? spentTodayWei + tipWei : spentTodayWei;
    if (txHash) saveBudget(newSpent);

    const receipt: Receipt = {
      action: 'ETH tip (autonomous)',
      why: intent.reason,
      chain: this.deps.onchain.chainName,
      txHash,
      explorerUrl:
        txHash && this.deps.onchain.explorerBaseUrl
          ? explorerTx(this.deps.onchain.explorerBaseUrl, txHash)
          : undefined,
      target,
      amountWei: tipWei,
      budgetSpentTodayWei: newSpent,
      budgetCapWei: this.cfg.DAILY_BUDGET_WEI,
      next: 'Next cycle: select a new target and repeat within caps',
      timestampIso: isoNow(),
    };

    const pub = await this.deps.publisher.publish(receipt);
    logLine(`Cycle ${cycle}: published=${pub.ok} id=${pub.id ?? ''} err=${pub.error ?? ''}`);
    logJson('receipt', { cycle, receipt, pub });

    logLine(`Cycle ${cycle}: end`);
  }
}

function clampBigint(min: bigint, max: bigint, v: bigint): bigint {
  if (v < min) return min;
  if (v > max) return max;
  return v;
}
