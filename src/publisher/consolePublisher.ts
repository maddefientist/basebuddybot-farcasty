import type { Publisher } from './publisher.js';
import type { Receipt, PublishResult } from '../types.js';
import { formatReceiptText } from '../onchain/receipts.js';

export class ConsolePublisher implements Publisher {
  async publish(receipt: Receipt): Promise<PublishResult> {
    console.log('\n' + formatReceiptText(receipt) + '\n');
    return { ok: true, id: 'console' };
  }
}
