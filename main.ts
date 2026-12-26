// v1 baseline: buy assets falling > 1.5% in 1h, hold 6 bars.
import { runBars, type OrderInput } from './vendor/makefun-bars.ts';

const prevClose = new Map<string, number>();
const heldSince = new Map<string, number>();

await runBars({
  onBatch(state, batch) {
    if (state.warmingUp) {
      for (const b of batch.bars) prevClose.set(b.symbol, Number(b.c));
      return [];
    }
    const orders: OrderInput[] = [];
    for (const [sym, pos] of state.positions) {
      if (state.seq - (heldSince.get(sym) ?? state.seq) >= 6) {
        orders.push({ side: 'sell', symbol: sym, qty: pos.qty, max_slippage_bps: 200 });
        heldSince.delete(sym);
      }
    }
    let cashLeft = Number(state.cash);
    let open = state.positions.size;
    for (const b of batch.bars) {
      const prior = prevClose.get(b.symbol);
      const curr = Number(b.c);
      prevClose.set(b.symbol, curr);
      if (!prior || open >= 4 || state.positions.has(b.symbol)) continue;
      if (curr / prior - 1 <= -0.015) {
        const size = Math.floor(Math.min(cashLeft * 0.95, Number(state.equity) * 0.24));
        if (size < 100_000_000) continue;
        orders.push({ side: 'buy', symbol: b.symbol, notional_quote_units: size, max_slippage_bps: 200 });
        heldSince.set(b.symbol, state.seq);
        cashLeft -= size;
        open += 1;
      }
    }
    return orders;
  },
});
