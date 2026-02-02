import fs from 'node:fs';
import path from 'node:path';
import { getAddress, isAddress } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import type { Hex } from './types.js';
import { loadConfig, parseAllowlist } from './config.js';
import { loadBudget } from './policy/budgets.js';
import { loadSeededTargets } from './observers/seededTargets.js';
import { fetchMentionTarget } from './observers/farcasterMentions.js';
import { makeClients } from './onchain/client.js';
import { Agent } from './agent.js';
import { ConsolePublisher } from './publisher/consolePublisher.js';
import { FarcasterNeynarPublisher } from './publisher/farcasterNeynar.js';
import { logLine } from './utils/logger.js';
import { getEnvValue, setEnvValue } from './utils/envFile.js';

const ENV_PATH = path.join(process.cwd(), '.env');

function usage() {
  console.log(`\nBuilder Quest Agent CLI\n\nCommands:\n  status\n  run-once\n  allowlist list|add <address>|remove <address>\n  seed list|add <label> <address>|remove <address>\n  publisher set <farcaster|console>\n  observer set <seeded|farcaster_mentions>\n`);
}

function requireEnvFile() {
  if (!fs.existsSync(ENV_PATH)) {
    console.error('Missing .env. Run: cp .env.example .env');
    process.exit(1);
  }
}

function splitCsv(csv: string): string[] {
  return csv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function joinCsv(items: string[]): string {
  return items.join(',');
}

async function cmdStatus() {
  const cfg = loadConfig();
  const allowlist = parseAllowlist(cfg.RECIPIENT_ALLOWLIST);
  const seeded = loadSeededTargets(cfg.SEED_TARGET_LABELS, cfg.SEED_TARGET_ADDRESSES);
  const budget = loadBudget();

  const account = privateKeyToAccount(cfg.WALLET_PRIVATE_KEY as Hex);
  const rpcHost = new URL(cfg.BASE_RPC_URL).host;

  console.log(`\nStatus`);
  console.log(`- chainId: ${cfg.BASE_CHAIN_ID}`);
  console.log(`- rpc: ${rpcHost}`);
  console.log(`- account: ${account.address}`);
  console.log(`- dryRun: ${cfg.DRY_RUN}`);
  console.log(`- loopIntervalSeconds: ${cfg.LOOP_INTERVAL_SECONDS}`);
  console.log(`- maxTipWei: ${cfg.MAX_TIP_WEI}`);
  console.log(`- dailyBudgetWei: ${cfg.DAILY_BUDGET_WEI}`);
  console.log(`- budgetSpentTodayWei: ${budget.spentWei}`);
  console.log(`- allowlistCount: ${allowlist.size}`);
  console.log(`- seededTargets: ${seeded.length}`);
  console.log(`- observer: ${cfg.OBSERVER}`);
  console.log(`- publisher: ${cfg.PUBLISHER}`);
}

async function cmdRunOnce() {
  const cfg = loadConfig();
  const allowlist = parseAllowlist(cfg.RECIPIENT_ALLOWLIST);

  const { chain, publicClient, walletClient, account } = makeClients(
    cfg.BASE_RPC_URL,
    cfg.BASE_CHAIN_ID,
    cfg.WALLET_PRIVATE_KEY as Hex,
  );

  logLine(`CLI run-once: chain=${chain.name} account=${account.address} dryRun=${cfg.DRY_RUN}`);

  const publisher =
    cfg.PUBLISHER === 'farcaster'
      ? new FarcasterNeynarPublisher(cfg.NEYNAR_API_KEY ?? '', cfg.FARCASTER_SIGNER_UUID ?? '')
      : new ConsolePublisher();

  const seeded = loadSeededTargets(cfg.SEED_TARGET_LABELS, cfg.SEED_TARGET_ADDRESSES);
  let seededIdx = 0;

  async function getTarget() {
    if (cfg.OBSERVER === 'farcaster_mentions') {
      return fetchMentionTarget({
        apiKey: cfg.NEYNAR_API_KEY ?? '',
        fidToWatch: cfg.FARCASTER_MENTIONS_FID_TO_WATCH ?? '',
      });
    }

    if (!seeded.length) return null;
    const t = seeded[seededIdx % seeded.length];
    seededIdx++;
    return t;
  }

  const onchain = {
    chainName: chain.name,
    explorerBaseUrl: chain.blockExplorers?.default.url,
    getBalanceWei: async () => publicClient.getBalance({ address: account.address }),
    simulateEthTransfer: async (to: Hex, valueWei: bigint) => {
      await publicClient.estimateGas({
        account: account.address,
        to,
        value: valueWei,
      });
    },
    sendEthTransfer: async (to: Hex, valueWei: bigint) => {
      const hash = await walletClient.sendTransaction({ account, to, value: valueWei });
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

  await agent.tick();
}

function cmdAllowlist(action: string | undefined, addr: string | undefined) {
  requireEnvFile();
  if (!action || action === 'list') {
    const raw = getEnvValue(ENV_PATH, 'RECIPIENT_ALLOWLIST');
    const items = Array.from(parseAllowlist(raw));
    console.log(items.length ? items.join('\n') : '(empty)');
    return;
  }

  if (!addr) {
    console.error('Missing address.');
    process.exit(1);
  }
  if (!isAddress(addr)) {
    console.error('Invalid address.');
    process.exit(1);
  }

  const normalized = getAddress(addr);
  const raw = getEnvValue(ENV_PATH, 'RECIPIENT_ALLOWLIST');
  const set = parseAllowlist(raw);

  if (action === 'add') set.add(normalized as `0x${string}`);
  if (action === 'remove') set.delete(normalized as `0x${string}`);

  setEnvValue(ENV_PATH, 'RECIPIENT_ALLOWLIST', joinCsv(Array.from(set)));
  console.log('Updated RECIPIENT_ALLOWLIST');
}

function cmdSeed(action: string | undefined, label: string | undefined, addr: string | undefined) {
  requireEnvFile();
  if (!action || action === 'list') {
    const labels = splitCsv(getEnvValue(ENV_PATH, 'SEED_TARGET_LABELS'));
    const addrs = splitCsv(getEnvValue(ENV_PATH, 'SEED_TARGET_ADDRESSES'));
    const out: string[] = [];
    for (let i = 0; i < Math.min(labels.length, addrs.length); i++) {
      out.push(`${labels[i]} ${addrs[i]}`);
    }
    console.log(out.length ? out.join('\n') : '(empty)');
    return;
  }

  if (action === 'add') {
    if (!label || !addr) {
      console.error('Usage: seed add <label> <address>');
      process.exit(1);
    }
    if (!isAddress(addr)) {
      console.error('Invalid address.');
      process.exit(1);
    }
    const labels = splitCsv(getEnvValue(ENV_PATH, 'SEED_TARGET_LABELS'));
    const addrs = splitCsv(getEnvValue(ENV_PATH, 'SEED_TARGET_ADDRESSES'));
    labels.push(label);
    addrs.push(getAddress(addr));
    setEnvValue(ENV_PATH, 'SEED_TARGET_LABELS', joinCsv(labels));
    setEnvValue(ENV_PATH, 'SEED_TARGET_ADDRESSES', joinCsv(addrs));
    console.log('Updated seed targets');
    return;
  }

  if (action === 'remove') {
    if (!label) {
      console.error('Usage: seed remove <address>');
      process.exit(1);
    }
    if (!isAddress(label)) {
      console.error('Invalid address.');
      process.exit(1);
    }
    const targetAddr = getAddress(label);
    const labels = splitCsv(getEnvValue(ENV_PATH, 'SEED_TARGET_LABELS'));
    const addrs = splitCsv(getEnvValue(ENV_PATH, 'SEED_TARGET_ADDRESSES'));
    const nextLabels: string[] = [];
    const nextAddrs: string[] = [];
    for (let i = 0; i < Math.min(labels.length, addrs.length); i++) {
      const addrItem = addrs[i];
      if (!isAddress(addrItem)) {
        nextLabels.push(labels[i]);
        nextAddrs.push(addrItem);
        continue;
      }
      if (getAddress(addrItem) === targetAddr) continue;
      nextLabels.push(labels[i]);
      nextAddrs.push(addrItem);
    }
    setEnvValue(ENV_PATH, 'SEED_TARGET_LABELS', joinCsv(nextLabels));
    setEnvValue(ENV_PATH, 'SEED_TARGET_ADDRESSES', joinCsv(nextAddrs));
    console.log('Updated seed targets');
    return;
  }

  console.error('Unknown seed action.');
  process.exit(1);
}

function cmdPublisher(action: string | undefined, value: string | undefined) {
  requireEnvFile();
  if (action !== 'set' || !value) {
    console.error('Usage: publisher set <farcaster|console>');
    process.exit(1);
  }
  if (value !== 'farcaster' && value !== 'console') {
    console.error('Invalid publisher.');
    process.exit(1);
  }
  setEnvValue(ENV_PATH, 'PUBLISHER', value);
  console.log('Updated PUBLISHER');
}

function cmdObserver(action: string | undefined, value: string | undefined) {
  requireEnvFile();
  if (action !== 'set' || !value) {
    console.error('Usage: observer set <seeded|farcaster_mentions>');
    process.exit(1);
  }
  if (value !== 'seeded' && value !== 'farcaster_mentions') {
    console.error('Invalid observer.');
    process.exit(1);
  }
  setEnvValue(ENV_PATH, 'OBSERVER', value);
  console.log('Updated OBSERVER');
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    usage();
    return;
  }

  switch (cmd) {
    case 'status':
      await cmdStatus();
      return;
    case 'run-once':
      await cmdRunOnce();
      return;
    case 'allowlist':
      cmdAllowlist(rest[0], rest[1]);
      return;
    case 'seed':
      cmdSeed(rest[0], rest[1], rest[2]);
      return;
    case 'publisher':
      cmdPublisher(rest[0], rest[1]);
      return;
    case 'observer':
      cmdObserver(rest[0], rest[1]);
      return;
    default:
      console.error('Unknown command.');
      usage();
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(String(err));
  process.exit(1);
});
