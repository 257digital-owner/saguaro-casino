class_name BensArcade
extends RefCounted
## Opens Ben's Arcade from any Godot 4 game. Call it from anywhere:
##     BensArcade.open(get_tree())
##
## Web export: the arcade opens on top of your game with a "Back to game"
## button, and your game is paused until the player comes back.
## Desktop and phone builds: the arcade opens in the player's browser.

const URL := "https://saguaro-casino.onrender.com/"

static var _closed_callback: JavaScriptObject
static var _tree: SceneTree
static var _was_paused := false
static var _is_open := false


static func open(tree: SceneTree = null) -> void:
	if not OS.has_feature("web"):
		OS.shell_open(URL)
		return
	if _is_open:
		return
	_is_open = true
	_tree = tree
	if _tree:
		_was_paused = _tree.paused
		_tree.paused = true
	_closed_callback = JavaScriptBridge.create_callback(_on_closed)
	JavaScriptBridge.get_interface("window").bensArcadeClosed = _closed_callback
	JavaScriptBridge.eval("""
	(() => {
		if (document.getElementById('bens-arcade')) return;
		const box = document.createElement('div');
		box.id = 'bens-arcade';
		box.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;background:#0d0a1f';
		const back = document.createElement('button');
		back.textContent = 'Back to game';
		back.style.cssText = 'flex:none;min-height:44px;margin:6px;border:0;border-radius:22px;background:#ffc94d;color:#241505;font:700 16px sans-serif;cursor:pointer';
		const frame = document.createElement('iframe');
		frame.src = '%s';
		frame.allow = 'gamepad; autoplay; fullscreen';
		frame.style.cssText = 'flex:1;width:100%%;border:0';
		back.onclick = () => {
			box.remove();
			const canvas = document.querySelector('canvas');
			if (canvas) canvas.focus();
			window.bensArcadeClosed();
		};
		box.append(back, frame);
		document.body.appendChild(box);
		if (document.exitPointerLock) document.exitPointerLock();
		frame.focus();
	})();
	""" % URL, true)


static func _on_closed(_args: Array) -> void:
	_is_open = false
	if _tree:
		_tree.paused = _was_paused
