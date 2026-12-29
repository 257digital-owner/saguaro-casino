# Ben's Arcade & Godz Casino

A 3D hall you walk around in with other players online. Ben's Arcade is on the left: Neon Drift, Star Guard, Hoop Fever, Alley Roll, Bonk! and Lucky Claw, all free, paying tickets that buy things to wear. Godz Casino is on the right: blackjack, roulette, craps, slots and Texas hold'em with play chips. Tickets and chips never mix, and neither has any cash value.

One Node server runs the tables and the hall, serves the web page and hands out a Godot add-on with the casino tables. There are no npm packages and no 3D library.

## Put it live on Render

New > Blueprint > pick this repo > Apply. `render.yaml` sets the plan, start command and a secret for signing balances.
The page is then at your `onrender.com` link.

Keep it at one instance: tables live in that server's memory.

## Use it in Godot

For a project ready to open, download `https://your-link.onrender.com/godot-project.zip`, or import `godot/project.godot` from this repo.

To add the tables to your own game, open `https://your-link.onrender.com/godot.zip`. Both come with your link filled in.
Copy `addons` into the project (Godot 4.2 or later) and drag `addons/godz_casino/casino.tscn` into a scene.

## Run and test

    npm start        # http://localhost:10000
    npm test         # hand ranks, payouts, chip accounting, two live players, restart recovery

| File | What it holds |
| --- | --- |
| `public/engine.js` | Rules, shuffles, payouts, tables, house players |
| `server.js`, `ws.js` | Web server, WebSocket, signed balances, add-on download |
| `public/index.html` | Page, screens and controls |
| `public/gl.js` | 3D renderer: shadows, reflections, glow, automatic quality |
| `public/build.js` | Shapes, characters, cabinet artwork |
| `public/world.js` | The hall: layout, lighting, walking, other players |
| `public/fonts` | Sign and text fonts, with their licenses |
| `public/arcade.js` | The six arcade games |
| `public/scenes.js` | The casino tables in 3D |
| `godot/addons/godz_casino` | Godot client (`casino_client.gd`) and screens (`casino.gd`) |
| `build_godot_art.js` | Rerun after changing the symbols in `index.html` |

## Good to know

- Balances are signed and kept by each player's browser or game, so they survive restarts. Someone could restore an older balance after a restart. That is fine for play chips and not for anything with value.
- Arcade scores come from the player's browser. The server refuses ones that aren't possible in the time played, but it can't prove every score is honest.
- Arcade high scores reset when the server restarts. Tickets and hats are kept with the player's balance.
- The slots jackpot goes back to 50,000 when the server restarts.
- Render's free plan sleeps after about 15 minutes without traffic, and waking takes up to a minute.
