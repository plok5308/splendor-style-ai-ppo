# Strategy report

**[report.pdf](report.pdf)**: *Reserve, Concentrate, Skip the Nobles: How a Self-Play
Agent Plays a Two-Player Splendor-Style Game*, Jinseok Park, December 2026.

A behavioural analysis of the PPO agent behind [Pentacle](https://playpentacle.com/?ref=github_report): what
the strongest network does over 2,000 games against itself, compared with a rule-based bot
and with checkpoints from earlier in training. The training code and weights are not
released; you can play the agent at [playpentacle.com](https://playpentacle.com/?ref=github_report).

## Contents

| Path | What it is |
|---|---|
| `report.tex`, `report.pdf` | The report (pdflatex, standard packages only) |
| `figures/make-figures.mjs` | Draws the charts and the two method diagrams from `data/` as SVG and prints them to PDF |
| `figures/*.svg`, `figures/*.pdf` | The charts and diagrams (`fig-training`: PPO self-play; `fig-search`: one move chosen by MCTS) |
| `figures/png/*.jpg` | The same four figures as JPEG, for pages that cannot show SVG or PDF |
| `figures/*.jpg` | Screens from the game, from one recorded game of the final network |
| `data/agents.csv` | Per-agent averages per player per game, with 95% half-widths (`_ci`) |
| `data/head_to_head.csv` | Final network against the rule-based bot, 1,000 games, Wilson interval |
| `data/opening.csv` | Move types on turns 1-3, % of player-games |
| `data/points_by_round.csv` | Average points at the start of rounds 1-26 |
| `data/level3_price_shapes.csv` | Level 3 cards bought, by price shape |
| `data/measures.csv` | Every other number the report quotes |
| `data/elo.csv` | Elo of the game's levels (level 9 is not offered in the game) |
| `data/search_example.json` | The worked example in `fig-search`: policy, value and the 8-simulation search at one position |

Agents in `agents.csv`: `early` (an early checkpoint from an earlier training run), `L4`
to `L7` (the game's levels), `final` (the level 8 network without search),
`final+search` (level 8 as played, 8 MCTS simulations per move) and `bot` (the rule-based
bot at full strength, level 3). Each agent played itself with its most probable move each
turn, the first player alternating every game.

## Rebuilding

```sh
node figures/make-figures.mjs   # needs Node 22+; uses Google Chrome to print the PDFs
pdflatex report.tex && pdflatex report.tex
```

Set `CHROME` to the browser's path if it is not at the default macOS location.

## Note

Pentacle is not affiliated with Splendor or its publisher.
