# Pentacle: a Splendor-style board game AI trained by PPO self-play

**Play it free in your browser: [playpentacle.com](https://playpentacle.com/?ref=github)**. No install, no sign-up, works on phones.

Pentacle is a two-player engine-building card game in the style of Splendor. You take
element tokens, buy cards that make later cards cheaper, attract sages, and race to 15
points. Your opponent is a neural network that learned the game by playing against
itself. Not affiliated with Splendor or its publisher.

![The game: the card table on the left, the AI's panel with its win chance on the right](images/game.png)

This repository is a write-up of how the AI was built and measured, and of how it plays.
It contains no training code and no model weights; the game and the AI run at
playpentacle.com.

## New: how the AI plays (strategy report)

**[Reserve, Concentrate, Skip the Nobles: How a Self-Play Agent Plays a Two-Player
Splendor-Style Game](strategy-report/report.pdf)** (Jinseok Park, PDF, 10 pages). Every move of 2,000
games of the strongest network against itself, compared with a rule-based bot and with
checkpoints from earlier in training. It opens with three different gems and almost never
takes two of a kind, reserves on a quarter of its moves to collect gold, builds on one or
two colours, buys about 10 cards a game, takes 0.03 nobles a game, and scores most of its
points late. It beats the rule-based bot in 94.8% of 1,000 games.

![How the strategy formed over training: fewer level 1 cards, fewer nobles, more reserves](strategy-report/figures/fig-evolution.svg)

The aggregated data behind every number is in [`strategy-report/data/`](strategy-report/data/).
A shorter version for players: [playpentacle.com/en/strategy/](https://playpentacle.com/en/strategy/).

## The AI

- **Training.** Proximal Policy Optimization (PPO), purely from self-play against a pool
  of the agent's own earlier versions. No human games, no hand-written strategy.
- **Network.** A small transformer-style encoder over the cards, tokens and players, with
  a policy head and a value head.
- **Levels.** Levels 4 to 8 are snapshots from different points in training, so each
  step up is the same kind of AI with more experience. Levels 1 to 3 are a hand-written
  greedy bot; at levels 1 and 2, 50% and 30% of its moves are random.
- **Search.** The top level adds a light Monte Carlo tree search (8 simulations per move)
  on top of the strongest network.
- **Hidden information.** The only hidden state is the order of the face-down decks. The
  search reshuffles them in every simulation, so the AI never uses the true order.
- **Win chance.** The percentage shown during a game comes from a separate value model
  trained on 100,000 self-play games of the strongest snapshot. Positions it rates at 70%
  were won about seven times in ten.
- **Where it runs.** On Cloudflare Workers, in a TypeScript port of the network. The
  weights never reach the browser.

![The 8 levels as a staircase of Elo, from Beginner at 839 to Legend at 1,893](images/levels.png)

| Level | Name | Opponent | Elo |
|---|---|---|---|
| 1 | Beginner | greedy bot, 50% random moves | 839 |
| 2 | Apprentice | greedy bot, 30% random moves | 1005 |
| 3 | Adept | greedy rule-based bot | 1113 |
| 4 | Expert | PPO snapshot | 1185 |
| 5 | Veteran | PPO snapshot | 1370 |
| 6 | Master | PPO snapshot | 1529 |
| 7 | Grandmaster | PPO snapshot | 1702 |
| 8 | Legend | strongest snapshot + MCTS, 8 simulations | ~1893 |
| 9 | God (not offered yet) | strongest snapshot + MCTS, 32 simulations | ~2040 |

Ratings are anchored at the greedy bot = 1113 and measured with every bot playing exactly
as it does in the game, sides alternating every game. Levels 1-7 come from 400 games per
pair; levels 8 and 9 from 40, so treat them as roughly ±100.

## What measuring the levels taught us

![Left: predicted vs measured gaps between adjacent levels. Right: Elo gained by adding search](images/ladder.png)

**Measure the bot the way you ship it.** The first ladder was rated from round robins in
which the bots sampled their moves from the policy. The game plays the most likely move
instead. Re-measured that way, the gaps came out quite different: some shrank, but the
step from level 4 to level 5 grew from a predicted +195 to a measured +357 Elo (level 5
won 88.6% of 400 games).

**Players found that cliff first.** Players won 69% of their games at level 4 and 15% at
level 5; one player lost 18 games in a row there before dropping back down. An earlier
snapshot that sits in the middle (+177 over level 4, 171 below level 5) became the new
level 5, and the next new player to reach it won their fourth finished game there.

**Search saturates quickly on top of a good policy.** Eight MCTS simulations per move were
worth about +190 Elo over the raw network for 0.13 s of thinking. Sixty-four simulations
beat thirty-two only 55% of the time, at twice the CPU.

## Links

- Play: [playpentacle.com](https://playpentacle.com/?ref=github)
- How the AI works, in more detail: [playpentacle.com/en/ai/](https://playpentacle.com/en/ai/)
- Rules with pictures: [playpentacle.com/en/rules/](https://playpentacle.com/en/rules/)

Feedback on the difficulty, or on training agents for games with hidden information, is
welcome in this repository's issues.
