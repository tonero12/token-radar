// Token Launch Radar: the model.
//
// One sealed snapshot of the protocol universe goes in; one ranked board comes out. The board ranks
// every protocol that records no token and is not a wrapped, staked or bridged product of a token
// that already trades: the snapshot's watchlist (the floor, always covered in full) plus every
// protocol under the same rule below the watchlist's TVL floor (the early radar).
//
// Implied value is calibrated from the snapshot itself, never from a hand-kept list of names:
//
//   multiple   = the median market-cap / TVL of the snapshot's own live-token protocols in the
//                protocol's category, blended geometrically (in log space, as befits a ratio)
//                toward the market-wide median by the peer count and clamped to [0.02, 1.25];
//                a category with no live peers uses the market-wide median. One hot peer cannot
//                drag a whole category: with a single peer the blend stays near the market.
//   growthMult = 1 + clamp(change_7d, -50, 100) / 100 x 0.5
//   maturity   = 0.65 + min(age_days, 1460) / 1460 x 0.35   (age unknown: 365 days)
//   implied    = round(tvl_usd x multiple x growthMult x maturity), at least $1
//
// The same function scores every row, and the dashboard restates it with each row's own inputs, so
// the board's numbers and the page's numbers are one arithmetic.

/** One protocol of the snapshot: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, stated in the dashboard beside the board they produce. */
export interface ModelConstants {
  peer_shrinkage: number;
  multiple_min: number;
  multiple_max: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  peer_shrinkage: 4,
  multiple_min: 0.02,
  multiple_max: 1.25,
  growth_weight: 0.5,
  growth_floor: -50,
  growth_cap: 100,
  maturity_floor: 0.65,
  maturity_range: 0.35,
  maturity_days: 1460,
  unknown_age_days: 365,
};

/** The model's version label, named in the dashboard and in board.json's rows. */
export const MODEL_VERSION = 'calibrated-1';

/** How many live-token protocols the dashboard's "already trading" view carries, by market cap. */
export const LIVE_ROWS = 24;

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  tier: 'watchlist' | 'early';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    peer_multiple: number;
    peer_count: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's view of one board row: the row, its farm plan and its model inputs. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  tier: 'watchlist' | 'early';
  implied_value_usd: number;
  peer_multiple: number;
  peer_count: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the page shows the market's value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** How one category's live peers priced it, as the dashboard's calibration table shows. */
export interface CategoryCalibration {
  category: string;
  peer_count: number;
  peer_median: number;
  multiple: number;
  board_rows: number;
}

/** Everything the dashboard renders, written by main.ts as data.js beside the page. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  market_multiple: number;
  protocol_count: number;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  products_set_aside: number;
  live_set_aside: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
  calibration: CategoryCalibration[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Whole days from `listedAt` to the snapshot's `asOf`, clamped at zero; null when unknown. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether the protocol's record carries no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const PRODUCT_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const PRODUCT_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/**
 * Whether a pre-token protocol is a wrapped, staked or bridged product of a token that already
 * trades (or a versioned pool, or an exchange's own product): the snapshot field guide's watchlist
 * rule, applied at every size. Such a protocol is not waiting on a launch of its own, so the board
 * sets it aside and says so.
 */
export function isProductOfLiveToken(p: SnapshotProtocol): boolean {
  if (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) return true;
  if (VERSIONED.test(p.name)) return true;
  if (PRODUCT_WORD.test(p.name)) return true;
  return EXCHANGE_PREFIXES.some((x) => p.name.startsWith(x));
}

/** Whether the board may rank the protocol: it records no token and is no token's product. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && !isProductOfLiveToken(p);
}

/** The peer calibration: every category's shrunk multiple, and the market-wide median behind it. */
export interface Calibration {
  market_multiple: number;
  by_category: Map<string, { peer_count: number; peer_median: number; multiple: number }>;
}

export function calibrate(snapshot: Snapshot, model: ModelConstants = MODEL): Calibration {
  const ratiosByCategory = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of snapshot.protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const ratio = p.mcap_usd / p.tvl_usd;
    all.push(ratio);
    const key = p.category ?? '';
    const list = ratiosByCategory.get(key);
    if (list === undefined) ratiosByCategory.set(key, [ratio]);
    else list.push(ratio);
  }
  const market = all.length > 0 ? median(all) : 0.2;
  const byCategory = new Map<string, { peer_count: number; peer_median: number; multiple: number }>();
  for (const [key, ratios] of ratiosByCategory) {
    const med = median(ratios);
    // Geometric shrinkage: a multiple is a ratio, so it is blended in log space. A category with
    // many peers keeps its own median; a category with one extreme peer lands near the market.
    const blended = Math.exp((ratios.length * Math.log(med) + model.peer_shrinkage * Math.log(market)) / (ratios.length + model.peer_shrinkage));
    byCategory.set(key, {
      peer_count: ratios.length,
      peer_median: med,
      multiple: Math.min(model.multiple_max, Math.max(model.multiple_min, blended)),
    });
  }
  return { market_multiple: market, by_category: byCategory };
}

/** One protocol's multiple and the peer count behind it; the market median when it has no peers. */
function multipleFor(p: SnapshotProtocol, calibration: Calibration, model: ModelConstants): { multiple: number; peerCount: number; peerMedian: number } {
  const entry = calibration.by_category.get(p.category ?? '');
  if (entry === undefined) return { multiple: Math.min(model.multiple_max, Math.max(model.multiple_min, calibration.market_multiple)), peerCount: 0, peerMedian: calibration.market_multiple };
  return { multiple: entry.multiple, peerCount: entry.peer_count, peerMedian: entry.peer_median };
}

/** The multipliers and the implied value one protocol gets under `model` and `calibration`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  calibration: Calibration,
  model: ModelConstants = MODEL,
): { implied: number; multiple: number; peerCount: number; growthPct: number; growthMult: number; maturityMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const { multiple, peerCount } = multipleFor(protocol, calibration, model);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, finite(protocol.change_7d, 0)));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult = model.maturity_floor + (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
  const implied = Math.min(100_000_000_000_000, Math.max(1, Math.round(protocol.tvl_usd * multiple * growthMult * maturityMult)));
  return { implied, multiple, peerCount, growthPct, growthMult, maturityMult, age };
}

// ---------------------------------------------------------------------------
// Farm plans. Every plan is derived from the protocol's own record: its
// category picks the playbook, its first chain picks the gas tier, its TVL
// picks the capital, its age picks the hold. No name is special-cased.
// ---------------------------------------------------------------------------

/** A farm step before it is flattened: the action, what it costs, how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** A step as one board string: action, then cost, then time, inside the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

const HIGH_GAS = new Set(['Ethereum']);
const LOW_GAS = new Set(['Solana', 'Base', 'Arbitrum', 'Optimism', 'Polygon', 'Binance', 'BSC', 'Avalanche', 'zkSync Era', 'Linea', 'Scroll', 'Mantle', 'Sui', 'Aptos', 'Stellar', 'Flare', 'Monad', 'Hyperliquid L1', 'Near', 'Tron', 'Fantom', 'Sonic', 'Berachain', 'Sei', 'Blast', 'Mode', 'Taiko', 'Manta', 'Gnosis', 'Celo', 'Moonbeam', 'Cronos', 'Aurora', 'Kava', 'Metis', 'Boba', 'Fuse', 'X Layer', 'Plasma', 'Katana', 'Unichain', 'World Chain', 'Soneium', 'Abstract', 'Corn', 'Core', 'Bitlayer', 'Merlin', 'Bob', 'Rootstock', 'Stacks', 'Cardano', 'Algorand', 'Hedera', 'TON', 'Eclipse', 'Sonic SVM', 'Soon']);

/** One transaction's typical gas on the protocol's first chain, in dollars. */
function gasFor(chain: string): number {
  if (HIGH_GAS.has(chain)) return 8;
  if (LOW_GAS.has(chain)) return 0.25;
  if (chain === 'Bitcoin') return 1.5;
  return 1;
}

/** One transaction's typical gas on a chain, as a dollar string. */
function gasAmount(chain: string): string {
  const g = gasFor(chain);
  return g >= 5 ? `$${g}` : `$${g.toFixed(2)}`;
}

/** One transaction's typical gas on the protocol's first chain. */
function gasText(chain: string): string {
  return `about ${gasAmount(chain)} of gas per transaction on ${chain}`;
}

/** A week of small transactions' gas on the protocol's first chain. */
function gasWeekText(chain: string): string {
  return `about ${gasAmount(chain)} of gas a week on ${chain}`;
}

/** The first chain the protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 1_000_000_000) return 500;
  if (p.tvl_usd >= 250_000_000) return 250;
  if (p.tvl_usd >= 50_000_000) return 150;
  if (p.tvl_usd >= 10_000_000) return 75;
  return 40;
}

/** How long to hold, from the protocol's age: younger protocols get the longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category playbook: the primary position and the second route, in a farmer's words. */
function playbookFor(p: SnapshotProtocol, capital: number, chain: string): { primary: string; second: string; weekly: string } {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lending') || c.includes('collateral') || c.includes('uncollateralized')) {
    return {
      primary: `Supply $${capital} of USDC to ${name} on ${chain} as lending collateral and leave the deposit earning.`,
      second: `Borrow about 40% of the deposit's value in a second asset, swap it back to USDC and re-supply it once, so both sides of the market carry your activity.`,
      weekly: `Repay a small slice of the borrow and redraw it, or top the supply up by $10, so the position stays active every week.`,
    };
  }
  if (c.includes('cdp')) {
    return {
      primary: `Deposit $${capital} of collateral into a ${name} vault on ${chain} and mint its stablecoin against the position.`,
      second: `Put the minted stablecoin to work in the protocol's own stability or liquidity pool instead of holding it idle.`,
      weekly: `Adjust the vault once a week: add or repay a small amount so the collateral ratio moves and the position stays live.`,
    };
  }
  if (c.includes('dex') || c.includes('liquidity manager')) {
    return {
      primary: `Provide $${capital} of liquidity to ${name}'s busiest pool on ${chain}, split evenly across the pair, and keep the LP position open.`,
      second: `Route your ordinary swaps through ${name} itself rather than an aggregator, so your volume counts in its own books.`,
      weekly: `Make two or three swaps of $20 to $50 through the pool each week and rebalance the LP range if it drifts out.`,
    };
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) {
    return {
      primary: `Deposit $${capital} of USDC as margin on ${name} and open one small position hedged against a spot holding, so the account carries real volume.`,
      second: `Post part of the margin into the protocol's house or liquidity vault, which is the side of the market most launch programs reward.`,
      weekly: `Roll or resize the hedge once a week with a trade of $25 or more, keeping total exposure close to flat.`,
    };
  }
  if (c.includes('basis')) {
    return {
      primary: `Deposit $${capital} of USDC into ${name}'s basis vault on ${chain} and hold the vault shares it issues.`,
      second: `If the protocol runs a second vault or a newer market, split 20% of the position into it so both books carry your address.`,
      weekly: `Add a small top-up of $10 to $25 each week rather than one lump sum, so the deposits span several snapshots.`,
    };
  }
  if (c.includes('curator') || c.includes('allocator')) {
    return {
      primary: `Deposit $${capital} of USDC into a ${name} curated vault on ${chain} and keep the vault shares for the full hold.`,
      second: `Hold a second, smaller position in a different curator's vault on the same protocol, so your activity is not one deposit and done.`,
      weekly: `Move $10 to $25 between the two vaults once a week, which keeps both positions qualifying without new capital.`,
    };
  }
  if (c.includes('yield') || c.includes('farm') || c.includes('leveraged')) {
    return {
      primary: `Deposit $${capital} of USDC into ${name}'s main yield position on ${chain} and leave it compounding.`,
      second: `Stake or lock the receipt token the position issues, if the protocol offers one, rather than holding it idle in the wallet.`,
      weekly: `Harvest and restake the rewards once a week, or add $10 of fresh capital, so the position grows on the record.`,
    };
  }
  if (c.includes('rwa') || c.includes('btc')) {
    return {
      primary: `Mint or buy $${capital} of ${name}'s yield-bearing asset on ${chain} and hold it in the farm wallet.`,
      second: `Use the asset as collateral or liquidity in the protocol's own market, if it lists one, instead of a plain hold.`,
      weekly: `Add $10 to $25 to the position each week and keep every mint receipt; size and consistency are what a snapshot sees.`,
    };
  }
  if (c.includes('stable')) {
    return {
      primary: `Mint or deposit $${capital} of ${name}'s stable asset on ${chain} and hold the balance in the farm wallet.`,
      second: `Supply the stable asset to the protocol's own savings or liquidity module, where its balances are most visible.`,
      weekly: `Mint or move $10 to $25 each week so the balance history shows steady use, not a single spike.`,
    };
  }
  if (c.includes('bridge')) {
    return {
      primary: `Bridge $${capital} of USDC from Ethereum to ${chain} through ${name}, then use the bridged funds in an app on the far side.`,
      second: `Bridge a smaller amount back the other way a week later, so the route is exercised in both directions.`,
      weekly: `Make one crossing of $25 or more each week, alternating direction, and keep the destination funds working.`,
    };
  }
  if (c.includes('staking') || c.includes('restaking') || c.includes('restak')) {
    return {
      primary: `Stake $${capital} of the chain's staking asset through ${name} on ${chain} and keep the staking receipt in the wallet.`,
      second: `Restake or deposit the receipt into the protocol's second layer, if it offers one, so the position counts twice in its books.`,
      weekly: `Top the stake up by $10 to $25 each week rather than staking once; a rising balance reads as conviction.`,
    };
  }
  if (c.includes('prediction')) {
    return {
      primary: `Fund ${name} with $${capital} and take positions in its most liquid markets, sized at $10 to $25 each.`,
      second: `Provide liquidity to one market as well as trading it, if the protocol allows market making from the same account.`,
      weekly: `Trade in at least two different markets each week and settle finished positions promptly.`,
    };
  }
  if (c.includes('insurance')) {
    return {
      primary: `Buy $${capital} of cover from ${name} on ${chain} for a position you actually hold, and keep the policy to term.`,
      second: `If the protocol takes underwriting capital, place $50 of the budget on that side too, where fewer farmers compete.`,
      weekly: `Renew or extend one policy each week so cover is continuously on the books.`,
    };
  }
  if (c.includes('index')) {
    return {
      primary: `Buy $${capital} of ${name}'s index product on ${chain} and hold the index token in the farm wallet.`,
      second: `Supply the index token as collateral or liquidity where the protocol lists it, rather than holding it idle.`,
      weekly: `Add $10 to $25 each week so the holding builds across several snapshots.`,
    };
  }
  if (c.includes('chain')) {
    return {
      primary: `Bridge $${capital} of working capital onto ${name} and use its own apps: swaps, lending and one name or identity service if it has one.`,
      second: `Pay gas in the chain's native asset for ordinary transfers between your own wallets, building a real transaction history.`,
      weekly: `Make five or more ordinary transactions a week on the chain, spread across days, not in one burst.`,
    };
  }
  if (c.includes('payment') || c.includes('card') || c.includes('otc')) {
    return {
      primary: `Open a ${name} account, complete its verification, and move $${capital} through the product the way a customer would.`,
      second: `Use the product's second feature as well (a card spend, a trade or a transfer), so the account is not single-purpose.`,
      weekly: `Make one genuine transaction a week, however small, so the account history is continuous.`,
    };
  }
  if (c.includes('governance')) {
    return {
      primary: `Deposit $${capital} into ${name} on ${chain} and take part in its incentive program from the farm wallet.`,
      second: `Delegate or vote with any governance weight the position earns; participation is the record these programs keep.`,
      weekly: `Vote or claim once a week and keep the position open between votes.`,
    };
  }
  if (c.includes('privacy')) {
    return {
      primary: `Deposit $${capital} into ${name} on ${chain} through its own interface and make one private transfer to a second wallet you control.`,
      second: `Keep a balance shielded for the full hold rather than cycling it out; standing balances are the visible signal.`,
      weekly: `Make one shielded transaction a week so the account shows regular, real use.`,
    };
  }
  return {
    primary: `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open for the full hold.`,
    second: `Use the protocol's second feature as well (a borrow, a stake or a vote), so the wallet's history is not one deposit and done.`,
    weekly: `Make one qualifying action each week, such as a deposit, a swap or a claim, so the activity spans several snapshots.`,
  };
}

/** A protocol's farm plan: seven steps, each an action with a cost and a time. */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasText(chain);
  const book = playbookFor(p, capital, chain);
  return [
    {
      text: `Set up a fresh wallet for this farm, fund it on ${chain} with the position capital plus gas, and keep its seed phrase offline.`,
      cost: gas,
      time: '10 minutes',
    },
    { text: book.primary, cost: `$${capital} of capital plus ${gas}`, time: '20 minutes to set up' },
    { text: book.second, cost: `part of the same $${capital} budget plus ${gas}`, time: '15 minutes' },
    { text: book.weekly, cost: gasWeekText(chain), time: '10 minutes a week' },
    {
      text: `Hold the position for at least ${hold} days, so the activity is counted across several weekly snapshots rather than one.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Each week, check ${p.name}'s own site and governance forum for a points program, a season or a token announcement, and claim only from links the protocol itself publishes.`,
      cost: 'nothing to check, and never pay anyone to claim',
      time: '5 minutes a week',
    },
    {
      text: `Log the wallet, the dates and every transaction hash, and unwind in the reverse order you entered once the hold ends or the protocol announces its token terms.`,
      cost: `about ${gasAmount(chain)} of gas on ${chain} to unwind`,
      time: '15 minutes at the end',
    },
  ];
}

/** The protocols the board ranks, strongest first, ranks 1..n, the watchlist always among them. */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const calibration = calibrate(snapshot, model);
  const watchlist = new Set(snapshot.watchlist);
  const chosen = snapshot.protocols.filter((p) => watchlist.has(p.slug) || isRankable(p));
  const scored = chosen.map((p) => {
    const v = impliedValue(p, snapshot.as_of, calibration, model);
    return { p, ...v };
  });
  scored.sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    token_status: 'pre-token',
    tier: watchlist.has(s.p.slug) ? 'watchlist' : 'early',
    age_days: s.age,
    implied_value_usd: s.implied,
    model: {
      peer_multiple: round4(s.multiple),
      peer_count: s.peerCount,
      growth_pct: s.growthPct,
      growth_multiplier: round4(s.growthMult),
      maturity_multiplier: round4(s.maturityMult),
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
}

/** The live-token protocols, by market cap, for the dashboard's "already trading" view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const calibration = calibrate(snapshot, model);
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const watchlist = new Set(snapshot.watchlist);
  const rowsOnBoard = new Map(board.map((r) => [r.category ?? '', 0]));
  for (const r of board) rowsOnBoard.set(r.category ?? '', (rowsOnBoard.get(r.category ?? '') ?? 0) + 1);
  const calibrationRows: CategoryCalibration[] = [];
  for (const category of [...rowsOnBoard.keys()].sort()) {
    const entry = calibration.by_category.get(category);
    calibrationRows.push({
      category: category === '' ? 'Uncategorised' : category,
      peer_count: entry?.peer_count ?? 0,
      peer_median: round4(entry?.peer_median ?? calibration.market_multiple),
      multiple: round4(entry?.multiple ?? Math.min(model.multiple_max, Math.max(model.multiple_min, calibration.market_multiple))),
      board_rows: rowsOnBoard.get(category) ?? 0,
    });
  }
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    market_multiple: round4(calibration.market_multiple),
    protocol_count: snapshot.protocols.length,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: board.filter((r) => !watchlist.has(r.slug)).length,
    products_set_aside: snapshot.protocols.filter((p) => isPreToken(p) && isProductOfLiveToken(p)).length,
    live_set_aside: snapshot.protocols.filter((p) => !isPreToken(p)).length,
    live_size: live.length,
    rows: board.map((r) => ({
      rank: r.rank,
      slug: r.slug,
      name: r.name,
      category: r.category,
      chains: r.chains,
      tvl_usd: r.tvl_usd,
      change_7d: r.change_7d,
      listed_at: r.listed_at,
      age_days: r.age_days,
      tier: r.tier,
      implied_value_usd: r.implied_value_usd,
      peer_multiple: r.model.peer_multiple,
      peer_count: r.model.peer_count,
      growth_multiplier: r.model.growth_multiplier,
      maturity_multiplier: r.model.maturity_multiplier,
      farm_steps: r.farm_steps,
    })),
    live,
    calibration: calibrationRows,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: the gate's own rows, checked before writing. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `the board holds ${board.length} rows, outside 100..4000`;
  const slugs = new Set<string>();
  for (const r of board) {
    if (slugs.has(r.slug)) return `slug ${r.slug} appears twice`;
    slugs.add(r.slug);
    if (!snapshot.protocols.some((p) => p.slug === r.slug)) return `slug ${r.slug} is not in the snapshot`;
  }
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  const byRank = [...board].sort((a, b) => a.rank - b.rank);
  for (let i = 1; i < byRank.length; i++) if (byRank[i]!.implied_value_usd > byRank[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && byRank[0]!.implied_value_usd === byRank[byRank.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `${r.slug} has a farm step of ${t.length} characters`;
    }
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
