// v3: cross-market capitulation rebound basket with risk bounds and cap compliance.
// Zero dependencies; runs directly on Node 22 under agent-fun/bars-replay/v1.
import { runBars, type OrderInput } from './vendor/makefun-bars.ts';

const BASKET_SHOCK_RET = -0.015;
const MIN_OBSERVED_BARS = 20;
const RECOVERY_HOLD_BARS = 8;
const CATASTROPHE_STOP_RET = -0.08;
const RECOVERY_TARGET_RET = 0.08;
const MAX_BASKET_SLOTS = 4;
const ALLOC_WEIGHT_FRAC = 0.24;
const MIN_ORDER_QUOTE = 100_000_000;
const SLIPPAGE_LIMIT_BPS = 200;

interface BasketPos {
  entryPrice: number;
  openedBar: number;
}

const lastClose = new Map<string, number>();
const priorClose = new Map<string, number>();
const positionsMeta = new Map<string, BasketPos>();

await runBars({
  onHello() {
    lastClose.clear();
    priorClose.clear();
    positionsMeta.clear();
  },
  onBatch(state, batch) {
    // Update strictly causal 1-bar close snapshots per symbol.
    for (const bar of batch.bars) {
      const prev = lastClose.get(bar.symbol);
      if (prev !== undefined) priorClose.set(bar.symbol, prev);
      lastClose.set(bar.symbol, Number(bar.c));
    }
    if (state.warmingUp) return [];

    const orders: OrderInput[] = [];
    const maxOrders = state.hello.caps.max_orders_per_bar;
    const maxSlots = Math.min(MAX_BASKET_SLOTS, state.hello.caps.max_open_positions);
    const maxWeight = Math.min(ALLOC_WEIGHT_FRAC, state.hello.caps.max_weight_bps / 10_000 - 0.01);
    const minNotional = Math.max(MIN_ORDER_QUOTE, Number(state.hello.fees.min_notional_quote_units));
    let openSlots = state.positions.size;

    // 1. Exit positions at recovery horizon or +/-8% catastrophe/target bounds.
    for (const [symbol, pos] of state.positions) {
      if (orders.length >= maxOrders) break;
      const px = lastClose.get(symbol);
      if (px === undefined || px <= 0) continue;
      const meta = positionsMeta.get(symbol) ?? { entryPrice: px, openedBar: state.seq };
      const ret = meta.entryPrice > 0 ? px / meta.entryPrice - 1 : 0;
      const age = state.seq - meta.openedBar;
      if (age >= RECOVERY_HOLD_BARS || ret <= CATASTROPHE_STOP_RET || ret >= RECOVERY_TARGET_RET) {
        orders.push({ side: 'sell', symbol, qty: pos.qty, max_slippage_bps: SLIPPAGE_LIMIT_BPS });
        positionsMeta.delete(symbol);
        openSlots -= 1;
      }
    }
    for (const sym of [...positionsMeta.keys()]) {
      if (!state.positions.has(sym)) positionsMeta.delete(sym);
    }

    // 2. Measure equal-weighted cross-asset hourly shock.
    let sumRet = 0;
    let count = 0;
    const ranked: Array<{ symbol: string; ret1: number; px: number }> = [];
    for (const symbol of state.symbols.keys()) {
      const p0 = priorClose.get(symbol);
      const p1 = lastClose.get(symbol);
      if (p0 === undefined || p1 === undefined || p0 <= 0) continue;
      const ret1 = p1 / p0 - 1;
      sumRet += ret1;
      count += 1;
      ranked.push({ symbol, ret1, px: p1 });
    }
    const basketRet = count > 0 ? sumRet / count : 0;

    // 3. Allocate into sharpest-dislocated assets on synchronized sell-offs.
    if (state.seq >= MIN_OBSERVED_BARS && basketRet <= BASKET_SHOCK_RET && openSlots < maxSlots) {
      ranked.sort((a, b) => a.ret1 - b.ret1 || (a.symbol < b.symbol ? -1 : 1));
      let cashLeft = Number(state.cash);
      const equity = Number(state.equity);
      for (const item of ranked) {
        if (orders.length >= maxOrders || openSlots >= maxSlots) break;
        if (state.positions.has(item.symbol)) continue;
        const notional = Math.floor(Math.min(cashLeft * 0.96, equity * maxWeight));
        if (notional < minNotional) continue;
        orders.push({
          side: 'buy',
          symbol: item.symbol,
          notional_quote_units: notional,
          max_slippage_bps: SLIPPAGE_LIMIT_BPS,
        });
        positionsMeta.set(item.symbol, { entryPrice: item.px, openedBar: state.seq });
        cashLeft -= notional;
        openSlots += 1;
      }
    }

    return orders;
  },
});
