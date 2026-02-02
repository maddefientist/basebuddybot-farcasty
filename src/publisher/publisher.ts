import type { Receipt, PublishResult } from '../types.js';

export interface Publisher {
  publish(receipt: Receipt): Promise<PublishResult>;
}
