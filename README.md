# token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/tonero12/token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/tonero12/token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar. It reads the sealed DefiLlama snapshot of the protocol universe and ranks
every protocol that records no token — and is not a wrapped, staked or bridged product of a token
that already trades — by what its launch would be worth, each with the concrete steps to farm it.

The implied value is calibrated from the snapshot itself, never from a hand-kept list of names:
each protocol is priced at the median market cap per dollar of TVL of the snapshot's own
live-token protocols in its category, blended geometrically toward the market-wide median by the
peer count, then adjusted for its seven-day TVL growth and for how long it has run with no token.
The board covers the whole 40-protocol watchlist (the floor) and adds every protocol under the
same rule below the floor (the early radar): 198 rows on this snapshot. The dashboard shows the
board with search, category, chain and tier filters, a detail view per protocol with the model's
arithmetic and its farm plan, the category-by-category calibration table, and the live-token
protocols set aside. Wrapped, staked and versioned products of trading tokens (144 records) are
set aside and counted, not silently dropped.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

`main.ts` (Node 22, standard library only, no network) writes `board.json` and `data.js` to the
output directory, copies `dashboard/` and `screenshots/` beside them, and writes `dossier.json`
with `buildDossier` from `vendor/makefun-board.ts`. Open `dashboard/index.html` from the output
directory in a browser to read the board. The run is deterministic: the same snapshot in, the
same bytes out.
