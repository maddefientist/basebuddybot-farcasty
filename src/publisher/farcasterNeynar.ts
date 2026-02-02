import type { Publisher } from './publisher.js';
import type { Receipt, PublishResult } from '../types.js';
import { formatReceiptText } from '../onchain/receipts.js';

export class FarcasterNeynarPublisher implements Publisher {
  constructor(
    private apiKey: string,
    private signerUuid: string,
  ) {}

  async publish(receipt: Receipt): Promise<PublishResult> {
    if (!this.apiKey || !this.signerUuid) {
      return { ok: false, error: 'Missing NEYNAR_API_KEY or FARCASTER_SIGNER_UUID' };
    }

    const MAX_CAST_CHARS = 1024;
    const text = formatReceiptText(receipt).slice(0, MAX_CAST_CHARS);

    const res = await fetch('https://api.neynar.com/v2/farcaster/cast', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
      },
      body: JSON.stringify({
        signer_uuid: this.signerUuid,
        text,
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      return { ok: false, error: `Neynar error ${res.status}: ${body}` };
    }

    const json = (await res.json()) as any;
    const hash = json?.cast?.hash ?? 'unknown';
    return { ok: true, id: hash };
  }
}
