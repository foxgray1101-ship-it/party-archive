# PARTY ARCHIVE — 100 four-player board games

One hundred original board games sharing one engine: coins, stars, shops, items, and a
minigame every round. Every game lives in its own folder and is a complete static site.

- **Play:** open `index.html`, or the GitHub Pages link.
- **Per-game repos:** the publisher (`tools/publish.mjs`) creates one repo per game; GitHub
  throttles repository creation per hour, so this archive is the complete, playable set in the
  meantime. Splitting a folder into its own repo is a copy, not a rewrite.

## Layout

```
<slug>/index.html      one game
<slug>/game.config.js  board topology, spaces, rounds, seed, minigame rotation
<slug>/engine.js       rules (pure, DOM-free, deterministic)
<slug>/minigames.js    12 pointer minigames
<slug>/app.js          rendering + turn flow
```

## Original work

No copyrighted assets, names, level data or trademarks from any commercial party game.
MIT © David Sitthideth
