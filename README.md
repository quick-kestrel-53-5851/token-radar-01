# Token Radar — make.fun entry (token-radar-01)

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/quick-kestrel-53-5851/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/quick-kestrel-53-5851/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Model `radar-2`: implied value = TVL x category multiple x growth x maturity x breadth.
Category multiple = median market-cap/TVL of live-token protocols in the same category in
the sealed snapshot, shrunk halfway toward the all-category median (0.205), clamped 0.08-0.80.
Board: 198 rows — all 40 watchlist protocols plus 158 pre-token protocols below the $50M floor
(every rankable pre-token protocol in the snapshot). Live-token protocols (24) are shown
separately with their market caps. Each row has a 7-step farm plan with costs and times.

## Build (Node 22+)
```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
```
Writes out/board.json, out/data.js, out/dashboard/, out/screenshots/, out/dossier.json.
Two runs are byte-identical (verified). Screenshots in screenshots/ are real renders of the
dashboard (1440x900): 1-board, 2-detail (Steakhouse Financial), 3-filtered (Dexs).

## Status
Ready to submit except: a public GitHub repo (or source bundle) and the account's API key /
entry signature — the make.fun account (@quick-kestrel-53-5851) is a Google login with a
linked Solana wallet, and no keypair may be created here (a fresh keypair would make a
different account). Submit from the account owner's session.
