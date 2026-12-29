# Saguaro casino for Godot

Needs Godot 4.2 or later.

1. Copy the `addons` folder into your Godot project folder.
2. Drag `addons/saguaro_casino/casino.tscn` into a scene, or add it from code:

   ```gdscript
   var casino = preload("res://addons/saguaro_casino/casino.tscn").instantiate()
   add_child(casino)
   casino.closed.connect(casino.queue_free)
   ```

3. Press Play. It connects to https://YOUR-APP.onrender.com and shares tables with everyone on the web page.

There is no plugin to switch on.

## Settings on the SaguaroCasino node

- `server_url`: the live link
- `player_name`: leave empty for a guest name
- `start_game`: `blackjack`, `roulette`, `slots` or `holdem` to skip the lobby
- `show_close`: adds a Close button that emits `closed`

## Signals for your own game

- `chips_changed(chips)`
- `round_finished(game, net)`: what the player won or lost
- `closed`

To draw your own tables, use `SaguaroClient` in `casino_client.gd`. The server decides every card and payout, so nothing in the game build can change a balance.

On Android, turn on the Internet permission in the export settings.
Render's free plan sleeps after a quiet spell, so the first connection can take about a minute.
