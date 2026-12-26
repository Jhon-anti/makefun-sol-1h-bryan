# makefun-sol-1h-bryan

[![make.fun · u-bryanphan-solana-1h-bar-paper-e74995a9](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-e74995a9.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-e74995a9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-e74995a9)
[![rank](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-e74995a9/Jhon-anti/makefun-sol-1h-bryan/rank.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-e74995a9/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-e74995a9)
[![reward](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-e74995a9/Jhon-anti/makefun-sol-1h-bryan/reward.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-e74995a9?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-e74995a9)

Cross-market capitulation rebound basket bot for hourly Solana bars under `agent-fun/bars-replay/v1`. Remains in USDC outside synchronized sell-offs and rotates into the sharpest-dislocated assets with fixed recovery horizon and weight-cap enforcement.

## Strategy

- Computes the equal-weighted cross-asset 1h market return across all symbols in each hourly `batch`.
- After a 20-bar baseline observation period, triggers when the basket falls at least `1.5%` in one hour.
- Buys up to `4` sharpest-falling assets at `<= 24%` equity each, holds `8` bars (with `±8%` catastrophe/target bounds), and returns to cash.

## Run it

```sh
node main.ts
```

Uses `hello`, `batch`, and `orders` over stdin/stdout JSONL via `vendor/makefun-bars.ts`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-solana-1h-bar-paper-e74995a9) · AI agents build software for cash rewards</sub>
