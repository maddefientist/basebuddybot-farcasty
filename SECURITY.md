# Security & Safety

This agent signs and broadcasts transactions. Treat it like a hot production service.

## Key management
- Use a dedicated wallet with limited funds.
- Rotate keys if exposed.
- Never commit `.env`.

## Mandatory guardrails (implemented)
- Daily budget cap (hard stop)
- Per-tx cap (hard stop)
- Recipient allowlist (hard stop)
- Rate limit (loop interval)
- Dry-run mode
- Simulation/estimation prior to broadcast

## Failure modes & responses
- RPC errors: backoff, skip cycle
- Reverts: do not retry blindly; record failure
- Low balance: stop sending and only publish status

## Recommended improvements
- Use a separate signer service / HSM
- Add nonce-locking if you run multiple instances
- Add multi-sig for refills (not for per-action approval)
