# Ben's Arcade

A 3D arcade you walk around in with other players online. It has 21 machines: **Cryptbreakers**, **Hellrift** and the **Dr Ben** pinball table, plus 18 open ones for games people make with Claude and Godot. Play is free.

## Approve someone's game

People send a name and link with the [Put your game in Ben's Arcade](../../issues/new?template=game.yml) form (they need a free GitHub account).

1. Open the issue and try the link.
2. Add the label **approved**. The game is on a machine within a few minutes, with no redeploy.
3. To take it down, add the label **removed**.

The link must be `https://`, open the game itself, and allow being shown in a frame.

## Put Ben's Arcade in a Godot game

Download `bens-arcade-godot.zip` from your live site, or copy `godot/addons/bens_arcade` into the project.
Unzip into the project folder and add a `BensArcadeCabinet3D`, `BensArcadeCabinet2D` or `BensArcadeButton` node. Details: `godot/addons/bens_arcade/README.md`.

## Run and test

    npm start        # http://localhost:10000
    npm test

| File | What it holds |
| --- | --- |
| `public/engine.js` | The 21 machines, players and the hall |
| `server.js`, `ws.js` | Web server and WebSocket |
| `public/index.html` | Page, screens and controls |
| `public/drben/` | Dr Ben pinball. Put the Hellrift 3D link in `rewards.json` to switch on the reward |
| `public/gl.js`, `public/build.js`, `public/world.js` | 3D renderer, shapes and the room |
| `games.json`, `scripts/approve.js`, `.github/` | Submitted games and the approval steps |
| `godot/addons/bens_arcade` | The Godot add-on. After editing it, rebuild `public/bens-arcade-godot.zip` |

## Good to know

- Dr Ben high scores are held by the server with no database. After a restart, a player's best returns the next time they open the table. Scores are reported by the browser, so a determined person could fake one.
- Names and looks are signed and kept in each player's browser, so they survive restarts.
- Games on the machines are hosted by their makers. Check a link before approving it, and remember the maker can change the game later.
- Render's free plan sleeps after about 15 minutes without traffic, and waking takes up to a minute.
