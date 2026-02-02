import fs from 'node:fs';
import path from 'node:path';
import { yyyyMmDdUtc } from '../utils/time.js';

type BudgetState = {
  dateUtc: string;
  spentWei: string; // bigint as string
};

const STATE_DIR = path.join(process.cwd(), 'state');
const BUDGET_FILE = path.join(STATE_DIR, 'budget.json');

function ensureDir() {
  if (!fs.existsSync(STATE_DIR)) fs.mkdirSync(STATE_DIR, { recursive: true });
}

export function loadBudget(): BudgetState {
  ensureDir();
  const today = yyyyMmDdUtc();
  if (!fs.existsSync(BUDGET_FILE)) {
    const init: BudgetState = { dateUtc: today, spentWei: '0' };
    fs.writeFileSync(BUDGET_FILE, JSON.stringify(init, null, 2));
    return init;
  }
  const raw = JSON.parse(fs.readFileSync(BUDGET_FILE, 'utf8')) as BudgetState;

  // Reset daily
  if (raw.dateUtc !== today) {
    const reset: BudgetState = { dateUtc: today, spentWei: '0' };
    fs.writeFileSync(BUDGET_FILE, JSON.stringify(reset, null, 2));
    return reset;
  }
  return raw;
}

export function saveBudget(spentWei: bigint) {
  ensureDir();
  const today = yyyyMmDdUtc();
  const next: BudgetState = { dateUtc: today, spentWei: spentWei.toString() };
  fs.writeFileSync(BUDGET_FILE, JSON.stringify(next, null, 2));
}
