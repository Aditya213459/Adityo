# GLITCH

A multiplayer psychological survival prototype where a shared puzzle, an unreliable interface, and hidden traitor behavior overlap.

## Stack
- Node.js
- Express
- Socket.io
- Vanilla HTML/CSS/JS frontend

## Features in this prototype
- Room codes and no-account multiplayer sessions
- 3 round phases:
  - **Memory (3s):** 5×5 pattern flash
  - **Reconstruct:** shared real-time grid editing
  - **The Hold:** early confirm penalties with delayed unlock
- Hidden **Glitch** role each round
- One sabotage action per round by the Glitch
- Post-round vote to expose the Glitch
- Intentionally untrustworthy scoreboard entry each round
- CRT/glitch visual style baseline

## Run locally
```bash
npm install
npm start
```

Then open `http://localhost:3000` in multiple tabs/devices.

## Notes
This is an MVP scaffold focused on the game loop and deception layer. It is intentionally rough and keeps game state in memory.
