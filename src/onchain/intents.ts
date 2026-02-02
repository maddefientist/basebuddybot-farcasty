import type { TransactionIntent, Hex } from '../types.js';

export function makeEthTipIntent(params: {
  to: Hex;
  valueWei: bigint;
  reason: string;
  target: TransactionIntent['target'];
}): TransactionIntent {
  return {
    kind: 'eth_tip',
    to: params.to,
    valueWei: params.valueWei,
    reason: params.reason,
    target: params.target,
  };
}
