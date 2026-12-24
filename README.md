# aman99dex.github.io

My portfolio: <https://aman99dex.github.io>. The page is a marble run in three.js. The marble is an
AI agent, and each stretch of track is one thing that goes wrong with agents.

- `src/world.js`: the 3D world. Every position is a function of scroll progress, so scrolling back rewinds it.
- `src/main.js`: turns scroll into progress and handles the buttons.
- `src/game.js`: rules of the game "Can you kill my agent?" ([play it](https://aman99dex.github.io/?play)). `node scripts/balance.js` lets bots play it to check the difficulty.
- `src/scenes.js`: the small working demos below the marble run, and the background that blends as you scroll.
- `src/play.js`: the game's buttons, keys, sound and score card.
- `index.html`, `src/style.css`: the text and the normal sections below the run.

```bash
npm install
npm run dev      # http://localhost:4173
```

GitHub Actions builds and publishes every push to `main`.
