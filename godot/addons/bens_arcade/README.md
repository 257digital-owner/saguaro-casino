# Ben's Arcade for Godot 4

Put Ben's Arcade inside any Godot 4.2+ game, 2D or 3D.

## Add it

1. Unzip `bens-arcade-godot.zip` into your project folder, so you have
   `res://addons/bens_arcade/`. There is no plugin to switch on.
2. Pick one:
   - **A machine in a 3D level:** Add Node, search `BensArcadeCabinet3D`.
   - **A machine in a 2D level:** Add Node, search `BensArcadeCabinet2D`.
   - **A menu button:** Add Node, search `BensArcadeButton`.
   - **Your own trigger:** call `BensArcade.open(get_tree())`.

The machines work when a `CharacterBody2D` or `CharacterBody3D` walks up to
them. If your enemies or NPCs are also character bodies, put your player in a
group and type that group name into the machine's `Player Group` box.

## What players see

- **Web export:** the arcade opens over your game with a "Back to game"
  button. Your game is paused meanwhile. In the export settings, leave
  Thread Support off, or the browser may block the arcade frame.
- **Windows, Mac, Linux, Android, iOS:** the arcade opens in their browser.
  Android exports need the Internet permission.

The arcade itself is live, so new games on its machines show up in your game
without updating anything.
