# Builder Quest Agent (Base BBQ)

Autonomous agent that transacts on Base (no-human-in-the-loop) and publishes public receipts.

## What it does (MVP)
- Every loop:
  1) Selects a target (seed list or Farcaster mentions)
  2) Constructs a TransactionIntent (ETH tip)
  3) Simulates & checks policy (caps, allowlists, cooldowns)
  4) Broadcasts to Base
  5) Publishes a receipt (Farcaster via Neynar, or console)

## Quickstart
1) Install
```bash
npm i
cp .env.example .env
```

2. Configure `.env`

* Set `BASE_RPC_URL`, `WALLET_PRIVATE_KEY`
* Set allowlist + budgets
* Optional: Neynar keys for Farcaster posting

3. Run

```bash
npm run dev
```

## CLI (interaction)

Basic CLI for status, one-off runs, and editing targets/allowlist:

```bash
npm run cli -- status
npm run cli -- run-once
npm run cli -- allowlist list
npm run cli -- allowlist add 0xabc...
npm run cli -- seed add builder1 0xabc...
npm run cli -- observer set farcaster_mentions
npm run cli -- publisher set farcaster
```

## Operational notes

* State is stored in `state/` (daily budget ledger, last targets).
* Logs are stored in `logs/`.
* Set `DRY_RUN=true` to test without broadcasting.

## Public receipt format

Action + Why + Tx hash + Budget used today + Next plan.

## Extending primitives (recommended)

* ERC20 tips (USDC), token deploy, NFT mint, swaps, liquidity.
* Add more observers (onchain events, Farcaster feed, X mentions).
* Add richer scoring (anti-sybil, engagement, novelty heuristics).
