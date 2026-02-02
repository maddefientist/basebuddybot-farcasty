import 'dotenv/config';
import { z } from 'zod';
import { getAddress, isAddress } from 'viem';

const hexKey = z
  .string()
  .startsWith('0x')
  .refine((s) => s.length >= 66, 'Private key must be 32 bytes hex with 0x prefix');

const schema = z.object({
  BASE_RPC_URL: z.string().url(),
  BASE_CHAIN_ID: z.coerce.number().default(8453),
  WALLET_PRIVATE_KEY: hexKey,

  DRY_RUN: z.coerce.boolean().default(false),
  LOOP_INTERVAL_SECONDS: z.coerce.number().int().min(30).default(600),

  MAX_TIP_WEI: z.coerce.bigint().default(2000000000000000n),
  DAILY_BUDGET_WEI: z.coerce.bigint().default(10000000000000000n),

  RECIPIENT_ALLOWLIST: z.string().default(''),
  SEED_TARGET_LABELS: z.string().default(''),
  SEED_TARGET_ADDRESSES: z.string().default(''),

  PUBLISHER: z.enum(['farcaster', 'console']).default('console'),
  NEYNAR_API_KEY: z.string().optional().default(''),
  FARCASTER_SIGNER_UUID: z.string().optional().default(''),
  FARCASTER_BOT_FID: z.string().optional().default(''),

  OBSERVER: z.enum(['seeded', 'farcaster_mentions']).default('seeded'),
  FARCASTER_MENTIONS_FID_TO_WATCH: z.string().optional().default(''),
});

export type AppConfig = z.infer<typeof schema>;

export function loadConfig(): AppConfig {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    console.error(parsed.error.flatten());
    process.exit(1);
  }
  return parsed.data;
}

export function parseAllowlist(csv: string): Set<`0x${string}`> {
  const items = csv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const out = new Set<`0x${string}`>();
  for (const item of items) {
    if (!isAddress(item)) continue;
    out.add(getAddress(item) as `0x${string}`);
  }
  return out;
}
