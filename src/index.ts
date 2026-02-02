import { loadConfig, parseAllowlist } from './config.js';
import { logLine } from './utils/logger.js';
import { makeClients } from './onchain/client.js';
import { ConsolePublisher } from './publisher/consolePublisher.js';
import { FarcasterNeynarPublisher } from './publisher/farcasterNeynar.js';
import { Agent } from './agent.js';
import { loadSeededTargets } from './observers/seededTargets.js';
import { fetchMentionTarget } from './observers/farcasterMentions.js';
import type { Target, Hex } from './types.js';

const cfg = loadConfig();

const allowlist = parseAllowlist(cfg.RECIPIENT_ALLOWLIST);

const { chain, publicClient, walletClient, account } = makeClients(
  cfg.BASE_RPC_URL,
  cfg.BASE_CHAIN_ID,
  cfg.WALLET_PRIVATE_KEY as Hex,
);

logLine(`Boot: chain=${chain.name} account=${account.address} dryRun=${cfg.DRY_RUN}`);

const publisher =
  cfg.PUBLISHER === 'farcaster'
    ? new FarcasterNeynarPublisher(cfg.NEYNAR_API_KEY ?? '', cfg.FARCASTER_SIGNER_UUID ?? '')
    : new ConsolePublisher();

const seeded = loadSeededTargets(cfg.SEED_TARGET_LABELS, cfg.SEED_TARGET_ADDRESSES);
let seededIdx = 0;

async function getTarget(): Promise<Target | null> {
  if (cfg.OBSERVER === 'farcaster_mentions') {
    const t = await fetchMentionTarget({
      apiKey: cfg.NEYNAR_API_KEY ?? '',
      fidToWatch: cfg.FARCASTER_MENTIONS_FID_TO_WATCH ?? '',
    });
    return t;
  }

  if (!seeded.length) return null;
  const t = seeded[seededIdx % seeded.length];
  seededIdx++;
  return t;
}

const onchain = {
  chainName: chain.name,
  explorerBaseUrl: chain.blockExplorers?.default.url,
  getBalanceWei: async () => {
    return publicClient.getBalance({ address: account.address });
  },
  simulateEthTransfer: async (to: Hex, valueWei: bigint) => {
    // estimateGas is a practical simulation for plain ETH transfer
    await publicClient.estimateGas({
      account: account.address,
      to,
      value: valueWei,
    });
  },
  sendEthTransfer: async (to: Hex, valueWei: bigint) => {
    const hash = await walletClient.sendTransaction({
      account,
      to,
      value: valueWei,
    });
    return hash as Hex;
  },
};

const agent = new Agent(cfg, {
  publisher,
  policy: {
    maxTipWei: cfg.MAX_TIP_WEI,
    dailyBudgetWei: cfg.DAILY_BUDGET_WEI,
    allowlist,
  },
  getTarget,
  onchain,
});

process.on('unhandledRejection', (err) => {
  logLine(`UnhandledRejection: ${String(err)}`);
});

process.on('uncaughtException', (err) => {
  logLine(`UncaughtException: ${String(err)}`);
  process.exit(1);
});

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runLoop() {
  while (true) {
    try {
      await agent.tick();
    } catch (e: any) {
      logLine(`Cycle error: ${String(e?.message ?? e)}`);
    }
    await sleep(cfg.LOOP_INTERVAL_SECONDS * 1000);
  }
}

runLoop();
