# Prompt: add Ben's Arcade (with Dr Ben pinball) to FTA: Failure To Appear

Paste everything below into Claude, with your FTA Godot project and the `addons/bens_arcade` folder attached.

---

You are working in our Godot 4 game **FTA: Failure To Appear** (Godz Gaming and The Innovator Project).
Add **Ben's Arcade** to it as a place the player can walk up to and play.

## What Ben's Arcade is
A live online 3D arcade at https://saguaro-casino.onrender.com/ . It has 21 machines, including
**Dr Ben**, a 3D pinball table with its own screen, shared high scores and Rift Keys that unlock Hellrift 3D.
All of that runs on the arcade's server. **Do not rebuild or copy any of it into FTA.**
FTA only needs the doorway in the supplied add-on, so new games and updates appear without an FTA update.

## Do this
1. Read the project first: Godot version (the add-on needs 4.2 or later), whether it is 2D or 3D,
   the player node, its groups, the input map and the export presets. Tell me what you found.
2. Copy `addons/bens_arcade` to `res://addons/bens_arcade/`. There is no plugin to enable.
3. Place one machine where it fits the level (ask me if no spot is obvious):
   - 3D: a `BensArcadeCabinet3D` node (about 2 m tall, faces +Z, player within about 1.8 m).
   - 2D: a `BensArcadeCabinet2D` node (player within 90 px).
   - Also offer a `BensArcadeButton` in the main menu.
4. Put the FTA player in a group (for example `player`) and type that name into the machine's
   `player_group`, so enemies and NPCs cannot trigger it.
5. The machine uses **E** on keyboard, **X** on a gamepad, or an on-screen button. Check that these
   do not clash with FTA's controls, and tell me if they do.
6. Do not edit the add-on files unless something is broken. If you must, explain why.

## How it behaves
- **Web export:** the arcade opens over FTA with a "Back to game" button, and FTA is paused until then.
  Leave **Thread Support off** in the web export settings, or the browser may block the arcade.
- **Windows, Mac, Linux, Android, iOS:** the arcade opens in the player's browser. FTA is not paused,
  so open it from a safe spot or a menu, or pause FTA yourself. Android needs the Internet permission.
- **Saving high scores:** on the Dr Ben table, when a game ends, the player types a name and taps
  **Save high score**. The top 10 is shared by everyone, whether they came from FTA or the website.
- **Rift Keys** are saved in the player's browser. A browser may keep them separately for the arcade
  inside FTA and the arcade opened on its own.

## Test before you say it works
- Walk up to the machine, open the arcade, walk to Dr Ben (the pinball table between Cryptbreakers and
  Hellrift), play a game, save a score, and get back to FTA.
- Check that FTA resumes with input and sound working.
- Test each export preset we ship. Tell me plainly which ones you could not test.
- The server sleeps when idle, so the first load can take up to a minute. That is not a bug.
