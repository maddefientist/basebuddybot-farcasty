import { createPublicClient, createWalletClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { base, baseSepolia } from 'viem/chains';
import type { Hex } from '../types.js';

export type ChainMode = 'base' | 'baseSepolia';

export function makeClients(rpcUrl: string, chainId: number, privateKey: Hex) {
  let chain: typeof base | typeof baseSepolia | null = null;
  if (chainId === base.id) chain = base;
  if (chainId === baseSepolia.id) chain = baseSepolia;
  if (!chain) {
    throw new Error(
      `Unsupported chainId ${chainId}. Use ${base.id} (Base) or ${baseSepolia.id} (Base Sepolia).`,
    );
  }

  const transport = http(rpcUrl);
  const publicClient = createPublicClient({ chain, transport });

  const account = privateKeyToAccount(privateKey);
  const walletClient = createWalletClient({ chain, transport, account });

  return { chain, publicClient, walletClient, account };
}
