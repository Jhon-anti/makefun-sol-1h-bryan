// v2: switch to cross-market capitulation basket (mean 1h return <= -1.5%) with 8-bar hold.
import { runBars, type OrderInput } from './vendor/makefun-bars.ts';

const BASKET_SHOCK_THR = -0.015;
const MIN_OBSERVATION_BARS = 20;
const RECOVERY_HOLD_BARS = 8;

const lastClose = new Map<string, number>();
const priorClose = new Map<string, number>();
const entryBar = new Map<string, number>();

await runBars({
  onBatch(state, batch) {
    for (const b of batch.bars) {
      const prev = lastClose.get(b.symbol);
      if (prev !== undefined) priorClose.set(b.symbol, prev);
      lastClose.set(b.symbol, Number(b.c));
    }
    if (state.warmingUp) return [];
    const orders: OrderInput[] = [];
    let open = state.positions.size;
    for (const [sym, pos] of state.positions) {
      if (state.seq - (entryBar.get(sym) ?? state.seq) >= RECOVERY_HOLD_BARS) {
        orders.push({ side: 'sell', symbol: sym, qty: pos.qty, max_slippage_bps: 200 });
        entryBar.delete(sym);
        open -= 1;
      }
    }
    let sum = 0;
    let count = 0;
    const moves: Array<{ symbol: string; ret1: number }> = [];
    for (const sym of state.symbols.keys()) {
      const p0 = priorClose.get(sym);
      const p1 = lastClose.get(sym);
      if (!p0 || !p1) continue;
      const ret1 = p1 / p0 - 1;
      sum += ret1;
      count += 1;
      moves.push({ symbol: sym, ret1 });
    }
    const meanRet = count > 0 ? sum / count : 0;
    if (state.seq >= MIN_OBSERVATION_BARS && meanRet <= BASKET_SHOCK_THR && open < 4) {
      moves.sort((a, b) => a.ret1 - b.ret1 || (a.symbol < b.symbol ? -1 : 1));
      let cashLeft = Number(state.cash);
      for (const m of moves) {
        if (open >= 4 || state.positions.has(m.symbol)) continue;
        const size = Math.floor(Math.min(cashLeft * 0.96, Number(state.equity) * 0.24));
        if (size < 100_000_000) continue;
        orders.push({ side: 'buy', symbol: m.symbol, notional_quote_units: size, max_slippage_bps: 200 });
        entryBar.set(m.symbol, state.seq);
        cashLeft -= size;
        open += 1;
      }
    }
    return orders;
  },
});
