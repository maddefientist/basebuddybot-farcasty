import type { Receipt, Hex } from '../types.js';

export function explorerTx(explorerBaseUrl: string, txHash: Hex) {
  const base = explorerBaseUrl.replace(/\/+$/, '');
  return `${base}/tx/${txHash}`;
}

export function formatReceiptText(r: Receipt): string {
  const txLine = r.txHash ? `Tx: ${r.txHash}\n${r.explorerUrl ?? ''}` : `Tx: (dry-run)`;
  return [
    `🦞 Builder Quest Agent Receipt`,
    `Action: ${r.action}`,
    `Target: ${r.target.label} (${r.target.address})`,
    `Why: ${r.why}`,
    txLine,
    `Amount (wei): ${r.amountWei.toString()}`,
    `Budget: ${r.budgetSpentTodayWei.toString()} / ${r.budgetCapWei.toString()} (wei today)`,
    `Next: ${r.next}`,
    `Time: ${r.timestampIso}`,
  ].join('\n');
}
