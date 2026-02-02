export type Hex = `0x${string}`;

export type Target = {
  label: string;
  address: Hex;
  source: 'seeded' | 'farcaster';
};

export type Receipt = {
  action: string;
  why: string;
  chain: string;
  txHash?: Hex;
  explorerUrl?: string;
  target: Target;
  amountWei: bigint;
  budgetSpentTodayWei: bigint;
  budgetCapWei: bigint;
  next: string;
  timestampIso: string;
};

export type TransactionIntent =
  | {
      kind: 'eth_tip';
      to: Hex;
      valueWei: bigint;
      reason: string;
      target: Target;
    }
  | {
      kind: 'erc20_tip';
      token: Hex;
      to: Hex;
      amount: bigint;
      reason: string;
      target: Target;
    };

export type PublishResult = { ok: boolean; id?: string; error?: string };
