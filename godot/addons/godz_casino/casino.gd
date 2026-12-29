extends Control
## Drop-in multiplayer casino for Godot 4. Put casino.tscn in any scene and press Play.
## It draws every table itself and talks to the live server at `server_url`.

signal closed
signal chips_changed(chips: int)
signal round_finished(game: String, net: int)

@export var server_url: String = "https://saguaro-casino.onrender.com"
@export var player_name: String = ""
@export_enum("lobby", "blackjack", "roulette", "craps", "slots", "holdem") var start_game: String = "lobby"
@export var show_close: bool = false
## Adds a lobby button that opens the walk-around 3D arcade in the web browser
@export var show_world: bool = false
@export var font_size: int = 18

const Art := preload("res://addons/godz_casino/art.gd")
const DEEP := Color("150e33")
const FELT := Color("2a1766")
const RAIL := Color("0d0a1f")
const TEAL := Color("4636a8")
const CORAL := Color("ff4f7b")
const SUN := Color("ffc94d")
const CREAM := Color("fffaf0")
const INK := Color("1a1430")
const SOFT := Color("cdc4f0")
const RED := Color("d8283c")
const NIGHT := Color("17141f")
const GREEN := Color("23804f")
const TITLES := {"blackjack": "Blackjack", "roulette": "Roulette", "craps": "Craps", "slots": "Slots", "holdem": "Hold'em"}
const REDS: Array[int] = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]
const CHIP_VALUES: Array[int] = [10, 50, 100, 500]
const LINE_BETS: Array[int] = [1, 2, 5, 10, 25, 50, 100]

var client: GodzClient
var state: Dictionary = {}

var _tex: Dictionary = {}
var _game := ""
var _title: Label
var _code: Label
var _chips: Button
var _leave: Button
var _bar: ProgressBar
var _body: VBoxContainer
var _controls: VBoxContainer
var _toast: Label
var _deadline := 0
var _toast_until := 0
var _painted := ""
var _began := false
var _stack_start := -1

var _chip := 50
var _bets: Dictionary = {}
var _last_bets: Dictionary = {}
var _spots: Dictionary = {}
var _wheel: WheelView
var _call: Label
var _past: Label

var _reels: Array = []
var _pot: Label
var _result: Label
var _feed: Label
var _line_bet := 5
var _free := 0
var _dice: DiceView
var _taking := false
var _spinning := false
var _spin_token := 0

var _raise_open := false
var _raise_to := 0


func _ready() -> void:
	for id: String in Art.SVG:
		var img := Image.new()
		var zoom := 4.0 if id.length() == 1 else 1.6
		if img.load_svg_from_string(Art.SVG[id], zoom) == OK:
			_tex[id] = ImageTexture.create_from_image(img)
	_build_frame()
	client = GodzClient.new()
	add_child(client)
	client.welcomed.connect(_on_welcomed)
	client.lobby_changed.connect(_on_lobby)
	client.state_changed.connect(_on_state)
	client.slots_spun.connect(_on_slots_spun)
	client.problem.connect(_on_problem)
	client.said.connect(func(who: String, text: String) -> void: _say(who + ": " + text))
	client.chips_changed.connect(_on_chips)
	client.connection_changed.connect(_on_connection)
	_wait_message("Connecting. A sleeping server can take about a minute to wake.")
	client.open(server_url, player_name)


func _process(_delta: float) -> void:
	var now := Time.get_ticks_msec()
	_bar.value = maxi(0, _deadline - now)
	if _toast.visible and now > _toast_until:
		_toast.visible = false


# ---------- frame ----------

func _build_frame() -> void:
	var look := Theme.new()
	look.default_font_size = font_size
	theme = look
	var back := ColorRect.new()
	back.color = DEEP
	back.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(back)
	var root := VBoxContainer.new()
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.add_theme_constant_override("separation", 0)
	add_child(root)

	var head := _panel(RAIL, 8)
	root.add_child(head)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	head.add_child(row)
	_leave = _button("Leave", TEAL, Color.WHITE, func() -> void: client.leave())
	_leave.size_flags_horizontal = Control.SIZE_FILL
	row.add_child(_leave)
	_title = _label("Godz Casino", 1.35)
	_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT
	_title.clip_text = true
	row.add_child(_title)
	_code = _label("", 1.0, SOFT)
	row.add_child(_code)
	_chips = _button("0", SUN, INK, func() -> void: client.refill())
	_chips.tooltip_text = "Tap for free chips when you are under 100"
	_chips.size_flags_horizontal = Control.SIZE_FILL
	row.add_child(_chips)
	if show_close:
		var shut := _button("Close", TEAL, Color.WHITE, func() -> void: closed.emit())
		shut.size_flags_horizontal = Control.SIZE_FILL
		row.add_child(shut)

	_bar = ProgressBar.new()
	_bar.show_percentage = false
	_bar.custom_minimum_size = Vector2(0, 5)
	_bar.add_theme_stylebox_override("background", _box(RAIL, 0, 0))
	_bar.add_theme_stylebox_override("fill", _box(SUN, 0, 0))
	root.add_child(_bar)

	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.add_theme_stylebox_override("panel", _box(FELT, 0, 10))
	root.add_child(scroll)
	_body = VBoxContainer.new()
	_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_body.alignment = BoxContainer.ALIGNMENT_CENTER
	_body.add_theme_constant_override("separation", 12)
	scroll.add_child(_body)

	var foot := _panel(RAIL, 10)
	root.add_child(foot)
	_controls = VBoxContainer.new()
	_controls.custom_minimum_size = Vector2(0, 116)
	_controls.alignment = BoxContainer.ALIGNMENT_CENTER
	_controls.add_theme_constant_override("separation", 8)
	foot.add_child(_controls)

	_toast = _label("", 1.0, INK)
	_toast.add_theme_stylebox_override("normal", _box(Color.WHITE, 18, 12))
	_toast.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_toast.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	_toast.offset_left = -170
	_toast.offset_right = 170
	_toast.offset_top = 74
	_toast.visible = false
	add_child(_toast)


func _box(color: Color, radius: int, pad: int) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = color
	s.set_corner_radius_all(radius)
	s.set_content_margin_all(pad)
	return s


func _panel(color: Color, pad: int, radius := 0) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", _box(color, radius, pad))
	return p


func _label(text: String, scale_by := 1.0, color := Color.WHITE) -> Label:
	var l := Label.new()
	l.text = text
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	l.add_theme_color_override("font_color", color)
	l.add_theme_font_size_override("font_size", roundi(font_size * scale_by))
	return l


func _button(text: String, color: Color, ink: Color, on_press: Callable, enabled := true) -> Button:
	var b := Button.new()
	b.text = text
	b.disabled = not enabled
	b.custom_minimum_size = Vector2(44, 48)
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.add_theme_stylebox_override("normal", _box(color, 12, 8))
	b.add_theme_stylebox_override("hover", _box(color.lightened(0.1), 12, 8))
	b.add_theme_stylebox_override("pressed", _box(color.darkened(0.15), 12, 8))
	b.add_theme_stylebox_override("disabled", _box(color.darkened(0.55), 12, 8))
	for part: String in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color"]:
		b.add_theme_color_override(part, ink)
	b.pressed.connect(on_press)
	return b


func _row(parent: Container, gap := 8) -> HBoxContainer:
	var r := HBoxContainer.new()
	r.alignment = BoxContainer.ALIGNMENT_CENTER
	r.add_theme_constant_override("separation", gap)
	parent.add_child(r)
	return r


func _clear(node: Node) -> void:
	for child in node.get_children():
		node.remove_child(child)
		child.queue_free()


func _say(text: String) -> void:
	_toast.text = text
	_toast.visible = true
	_toast_until = Time.get_ticks_msec() + 3000


func _wait_message(text: String) -> void:
	_clear(_body)
	_clear(_controls)
	var l := _label(text, 1.1, SOFT)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_body.add_child(l)


func _num(value: Variant) -> int:
	return 0 if value == null else int(value)


func _money(value: int) -> String:
	var digits := str(absi(value))
	var out := ""
	while digits.length() > 3:
		out = "," + digits.right(3) + out
		digits = digits.left(digits.length() - 3)
	return ("-" if value < 0 else "") + digits + out


# ---------- server messages ----------

func _on_welcomed(_id: String, _name: String, _count: int) -> void:
	_game = ""
	_painted = ""
	if not _began and start_game != "lobby":
		client.join(start_game)
	_began = true


func _on_connection(up: bool) -> void:
	if not up:
		_say("Connection lost. Reconnecting.")


func _on_chips(value: int) -> void:
	if not _spinning:
		_chips.text = _money(value) + " chips"
	chips_changed.emit(value)


func _on_problem(message: String) -> void:
	_say(message)
	if _game == "roulette" and state.has("bets"):
		_bets = (state["bets"] as Dictionary).duplicate()
		_paint_roulette_bets()
		_roulette_controls.call_deferred()


func _on_lobby(m: Dictionary) -> void:
	_spinning = false
	_spin_token += 1
	_game = ""
	state = {}
	_painted = ""
	_deadline = 0
	_leave.visible = false
	_title.text = "Godz Casino"
	_code.text = "%d online" % _num(m.get("online"))
	_chips.text = _money(client.chips) + " chips"
	_clear(_body)
	_clear(_controls)
	var count: Dictionary = m["count"]
	var grid := GridContainer.new()
	grid.columns = 2
	grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	grid.add_theme_constant_override("h_separation", 10)
	grid.add_theme_constant_override("v_separation", 10)
	_body.add_child(_label("Jackpot " + _money(_num(m.get("jackpot"))), 1.6, SUN))
	_body.add_child(grid)
	var colors := {"blackjack": CORAL, "roulette": SUN, "craps": GREEN, "slots": Color("f7dcc0"), "holdem": TEAL}
	for game: String in TITLES:
		var here := _num(count.get(game))
		var text: String = TITLES[game] + "\n" + ("%d playing" % here if here > 0 else "Be the first in")
		var ink := Color.WHITE if game == "holdem" or game == "craps" else INK
		var tile := _button(text, colors[game], ink, func() -> void: client.join(game))
		tile.custom_minimum_size = Vector2(0, 110)
		grid.add_child(tile)
	if show_world:
		_body.add_child(_button("Open the 3D arcade in your browser", CORAL, INK, func() -> void: OS.shell_open(server_url)))
	var row := _row(_controls)
	var entry := LineEdit.new()
	entry.placeholder_text = "Friend's table code"
	entry.max_length = 4
	entry.custom_minimum_size = Vector2(0, 48)
	entry.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(entry)
	entry.text_submitted.connect(func(code: String) -> void: client.join_code(code))
	row.add_child(_button("Join", TEAL, Color.WHITE, func() -> void: client.join_code(entry.text)))
	var private_row := _row(_controls)
	private_row.add_child(_button("Private blackjack", TEAL, Color.WHITE, func() -> void: client.join("blackjack", true)))
	private_row.add_child(_button("Private hold'em", TEAL, Color.WHITE, func() -> void: client.join("holdem", true)))


func _on_state(m: Dictionary) -> void:
	var old := state
	state = m
	var game := str(m["game"])
	var entering: bool = game != _game or str(old.get("code", "")) != str(m["code"])
	if entering:
		_game = game
		_painted = ""
		_raise_open = false
		_stack_start = -1
		_spinning = false
		_spin_token += 1
		_leave.visible = true
		_title.text = TITLES[game]
		_code.text = "Code " + str(m["code"])
		_clear(_body)
		_clear(_controls)
		if game == "roulette":
			_build_roulette()
		elif game == "slots":
			_build_slots()
		elif game == "craps":
			_build_craps()
	var left := _num(m.get("left"))
	if left > 0 and (entering or str(old.get("phase")) != str(m.get("phase")) or str(old.get("turn")) != str(m.get("turn")) or _deadline < Time.get_ticks_msec()):
		_bar.max_value = left
	_deadline = Time.get_ticks_msec() + left
	# Redraw only when something visible changed, so buttons are not replaced under a finger
	var look := m.duplicate()
	for part: String in ["left", "pass"]:
		look.erase(part)
	var now := str(look)
	if now == _painted:
		return
	_painted = now
	if game == "blackjack":
		_paint_blackjack(old)
	elif game == "roulette":
		_paint_roulette(old)
	elif game == "slots":
		_paint_slots()
	elif game == "craps":
		_paint_craps(old)
	elif game == "holdem":
		_paint_holdem(old)


func _finish_round(game: String, net: int) -> void:
	round_finished.emit(game, net)


# ---------- cards ----------

func _card(code: String, width: float) -> CardView:
	return CardView.new(code, width, _tex.get(code.right(1)))


func _hand(parent: Container, cards: Array, width: float) -> void:
	var row := _row(parent, -roundi(width * 0.35))
	for code: Variant in cards:
		row.add_child(_card(str(code), width))


class CardView extends Control:
	var code: String
	var suit: Texture2D

	func _init(card_code: String, width: float, suit_texture: Texture2D) -> void:
		code = card_code
		suit = suit_texture
		custom_minimum_size = Vector2(width, width * 1.42)
		size_flags_vertical = Control.SIZE_SHRINK_CENTER
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		var w := custom_minimum_size.x
		var h := custom_minimum_size.y
		var face := StyleBoxFlat.new()
		face.bg_color = CREAM
		face.set_corner_radius_all(roundi(w * 0.12))
		face.border_color = Color(0, 0, 0, 0.25)
		face.set_border_width_all(1)
		draw_style_box(face, Rect2(0, 0, w, h))
		if code == "??":
			var back := StyleBoxFlat.new()
			back.bg_color = CORAL
			back.set_corner_radius_all(roundi(w * 0.08))
			draw_style_box(back, Rect2(w * 0.08, w * 0.08, w * 0.84, h - w * 0.16))
			for i in range(1, 6):
				var y := w * 0.08 + (h - w * 0.16) * i / 6.0
				draw_line(Vector2(w * 0.16, y), Vector2(w * 0.84, y), Color(1, 1, 1, 0.45), 2.0)
			return
		var ink := RED if code.right(1) == "H" or code.right(1) == "D" else INK
		var rank := "10" if code.left(1) == "T" else code.left(1)
		var size_px := roundi(w * 0.46)
		draw_string(ThemeDB.fallback_font, Vector2(w * 0.09, w * 0.46), rank, HORIZONTAL_ALIGNMENT_LEFT, -1, size_px, ink)
		if suit != null:
			draw_texture_rect(suit, Rect2(w * 0.1, w * 0.54, w * 0.26, w * 0.26), false, ink)
			draw_texture_rect(suit, Rect2(w * 0.36, h - w * 0.64, w * 0.57, w * 0.57), false, ink)


# ---------- blackjack ----------

func _paint_blackjack(old: Dictionary) -> void:
	var m := state
	_clear(_body)
	_clear(_controls)
	var me := _num(m["me"])
	if me < 0 or m["seats"][me] == null:
		return
	var mine: Dictionary = m["seats"][me]
	var phase := str(m["phase"])
	var turn_seat := -1
	var turn_hand := -1
	if m["turn"] != null:
		turn_seat = _num(m["turn"]["seat"])
		turn_hand = _num(m["turn"]["hand"])
	if (m["dealer"] as Array).is_empty():
		_body.add_child(_label("Blackjack pays 3 to 2\nDealer stands on 17", 1.1, SOFT))
	else:
		_hand(_body, m["dealer"], 66)
		_body.add_child(_label("Dealer %d" % _num(m["dealerTotal"])))
	if phase == "pay" and mine["net"] != null:
		var net := _num(mine["net"])
		var text := "Push. Bet returned"
		if net > 0:
			text = "You win " + _money(net)
		elif net < 0:
			text = "Dealer takes " + _money(-net)
		_body.add_child(_label(text, 1.7, SUN))
		if str(old.get("phase")) != "pay":
			_finish_round("blackjack", net)
	var bet := _num(mine["bet"])
	if (mine["hands"] as Array).is_empty():
		_body.add_child(_label("Your bet: " + _money(bet) if phase == "bet" else "You're in the next hand", 1.3))
	else:
		var hands := _row(_body, 14)
		var index := 0
		for h: Dictionary in mine["hands"]:
			var active := turn_seat == me and turn_hand == index
			var p := _panel(Color(1, 1, 1, 0.12) if active else Color(1, 1, 1, 0), 8, 12)
			var col := VBoxContainer.new()
			p.add_child(col)
			hands.add_child(p)
			_hand(col, h["cards"], 66 if (mine["hands"] as Array).size() < 3 else 46)
			var said := str(h["result"])
			if said == "":
				said = ("Soft " if h["soft"] and not h["done"] else "") + str(_num(h["total"]))
			col.add_child(_label(said + ", bet " + _money(_num(h["bet"])), 0.95))
			index += 1
	var mates := _row(_body, 14)
	for i in range((m["seats"] as Array).size()):
		var s: Variant = m["seats"][i]
		if i == me or s == null:
			continue
		var col := VBoxContainer.new()
		mates.add_child(col)
		col.add_child(_label(str(s["name"]), 0.85, SUN if turn_seat == i else Color.WHITE))
		if (s["hands"] as Array).is_empty():
			col.add_child(_label("Bet " + _money(_num(s["bet"])) if _num(s["bet"]) > 0 else "Waiting", 0.85, SOFT))
		for h: Dictionary in s["hands"]:
			_hand(col, h["cards"], 32)
			col.add_child(_label(str(h["result"]) if str(h["result"]) != "" else str(_num(h["total"])), 0.85))

	if phase == "bet":
		var chips_row := _row(_controls)
		var room := mini(1000 - bet, client.chips)
		for v: int in CHIP_VALUES:
			chips_row.add_child(_button("+%d" % v, TEAL, Color.WHITE, func() -> void: client.act("bet", {"amount": bet + v}), v <= room))
		var row := _row(_controls)
		row.add_child(_button("Clear", TEAL, Color.WHITE, func() -> void: client.act("bet", {"amount": 0}), bet > 0))
		var last := _num(mine["last"])
		if last > 0 and bet == 0:
			row.add_child(_button("Same bet, " + _money(last), SUN, INK, func() -> void: client.act("bet", {"amount": last}), last <= client.chips))
		var ready_now: bool = mine["ready"]
		row.add_child(_button("Waiting" if ready_now else "Deal", CORAL, INK, func() -> void: client.act("deal"), bet > 0 and not ready_now))
	elif not (m["options"] as Array).is_empty():
		var options: Array = m["options"]
		var top := _row(_controls)
		top.add_child(_button("Hit", SUN, INK, func() -> void: client.act("hit")))
		top.add_child(_button("Stand", CORAL, INK, func() -> void: client.act("stand")))
		var low := _row(_controls)
		low.add_child(_button("Double", TEAL, Color.WHITE, func() -> void: client.act("double"), options.has("double")))
		low.add_child(_button("Split", TEAL, Color.WHITE, func() -> void: client.act("split"), options.has("split")))
	elif phase == "pay":
		_row(_controls).add_child(_button("Next hand", CORAL, INK, func() -> void: client.act("next")))
	else:
		var who := "Dealing"
		if turn_seat >= 0:
			who = str(m["seats"][turn_seat]["name"]) + " is playing"
		_controls.add_child(_label(who, 1.0, SOFT))


# ---------- roulette ----------

class WheelView extends Control:
	const ORDER: Array[int] = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26]
	var wheel_turn := 0.0:
		set(v):
			wheel_turn = v
			queue_redraw()
	var ball_turn := 0.0
	var ball_out := 0.0

	func roll(number: int, seconds: float) -> void:
		wheel_turn = fposmod(wheel_turn, TAU)
		ball_turn = fposmod(ball_turn, TAU)
		var wheel_end := wheel_turn + TAU * 2.0 + randf() * TAU
		var target := wheel_end + ORDER.find(number) * TAU / 37.0
		while target > ball_turn - TAU * 5.0:
			target -= TAU
		ball_out = 1.0
		var t := create_tween().set_parallel(true)
		t.tween_property(self, "ball_turn", target, seconds).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
		t.tween_property(self, "wheel_turn", wheel_end, seconds).set_trans(Tween.TRANS_CUBIC).set_ease(Tween.EASE_OUT)
		t.tween_property(self, "ball_out", 0.0, seconds * 0.3).set_delay(seconds * 0.5).set_trans(Tween.TRANS_BOUNCE).set_ease(Tween.EASE_OUT)

	func _draw() -> void:
		var c := size / 2.0
		var r := minf(size.x, size.y) / 2.0 - 2.0
		if r < 20.0:
			return
		draw_circle(c, r, Color("5d2734"))
		draw_circle(c, r * 0.95, Color("8a4038"))
		draw_circle(c, r * 0.87, Color("3a1a22"))
		var step := TAU / 37.0
		var font := ThemeDB.fallback_font
		var fs := maxi(8, roundi(r * 0.085))
		for i in range(37):
			var mid := wheel_turn + i * step - PI / 2.0
			var a := mid - step / 2.0
			var b := mid + step / 2.0
			var n := ORDER[i]
			var col := GREEN if n == 0 else (RED if REDS.has(n) else NIGHT)
			var pts := PackedVector2Array([
				c + Vector2.from_angle(a) * r * 0.81, c + Vector2.from_angle(mid) * r * 0.815, c + Vector2.from_angle(b) * r * 0.81,
				c + Vector2.from_angle(b) * r * 0.46, c + Vector2.from_angle(a) * r * 0.46])
			draw_colored_polygon(pts, col)
			draw_line(c + Vector2.from_angle(a) * r * 0.46, c + Vector2.from_angle(a) * r * 0.81, SUN, 1.0)
			var text := str(n)
			var width := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
			draw_set_transform(c + Vector2.from_angle(mid) * r * 0.7, mid + PI / 2.0, Vector2.ONE)
			draw_string(font, Vector2(-width / 2.0, 0), text, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, Color.WHITE)
			draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
		draw_circle(c, r * 0.46, CORAL)
		draw_circle(c, r * 0.41, Color("c94835"))
		for k in range(4):
			draw_line(c, c + Vector2.from_angle(wheel_turn + k * PI / 2.0) * r * 0.28, SUN, r * 0.06)
		draw_circle(c, r * 0.1, Color("ffd97a"))
		draw_circle(c + Vector2.from_angle(ball_turn - PI / 2.0) * r * lerpf(0.54, 0.91, ball_out), r * 0.042, Color.WHITE)


func _build_roulette() -> void:
	_bets = (state["bets"] as Dictionary).duplicate()
	_spots = {}
	_wheel = WheelView.new()
	_wheel.custom_minimum_size = Vector2(220, 220)
	_wheel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_body.add_child(_wheel)
	_call = _label("Place your bets", 1.3, SUN)
	_body.add_child(_call)
	_past = _label("", 0.9, SOFT)
	_past.clip_text = true
	_body.add_child(_past)
	var board := VBoxContainer.new()
	board.add_theme_constant_override("separation", 3)
	_body.add_child(board)
	_spot(_row(board, 3), "n0", "0", GREEN)
	for line in range(6):
		var row := _row(board, 3)
		for k in range(6):
			var n := line * 6 + k + 1
			_spot(row, "n%d" % n, str(n), RED if REDS.has(n) else NIGHT)
	var outside := [
		[["d1", "1st 12"], ["d2", "2nd 12"], ["d3", "3rd 12"]],
		[["low", "1-18"], ["even", "Even"], ["red", "Red"], ["black", "Black"], ["odd", "Odd"], ["high", "19-36"]],
		[["c1", "1, 4, 7..."], ["c2", "2, 5, 8..."], ["c3", "3, 6, 9..."]]]
	for line: Array in outside:
		var row := _row(board, 3)
		for item: Array in line:
			var color := RED if item[0] == "red" else (NIGHT if item[0] == "black" else Color("241654"))
			_spot(row, item[0], item[1], color)


func _spot(row: Container, key: String, text: String, color: Color) -> void:
	var b := _button(text, color, Color.WHITE, func() -> void: _bet_on(key))
	b.custom_minimum_size = Vector2(0, 44)
	b.clip_text = true
	b.size_flags_stretch_ratio = 1.0
	b.set_meta("text", text)
	row.add_child(b)
	_spots[key] = b


func _bet_total() -> int:
	var sum := 0
	for key: String in _bets:
		sum += _num(_bets[key])
	return sum


func _bet_on(key: String) -> void:
	if str(state.get("phase")) != "bet":
		return
	if _chip > client.chips:
		_say("You don't have enough chips for that bet.")
		return
	_bets[key] = _num(_bets.get(key)) + _chip
	_send_bets()


func _send_bets() -> void:
	client.act("bets", {"bets": _bets.duplicate()})
	_paint_roulette_bets()


func _paint_roulette_bets() -> void:
	for key: String in _spots:
		var b: Button = _spots[key]
		var amount := _num(_bets.get(key))
		b.text = str(b.get_meta("text")) + ("  (%d)" % amount if amount > 0 else "")
		b.modulate = Color(1.25, 1.2, 0.8) if amount > 0 else Color.WHITE


func _paint_roulette(old: Dictionary) -> void:
	var m := state
	var phase := str(m["phase"])
	var was := str(old.get("phase", "")) if str(old.get("game", "")) == "roulette" else ""
	_bets = (m["bets"] as Dictionary).duplicate()
	if phase == "spin" and was != "spin":
		if not _bets.is_empty():
			_last_bets = _bets.duplicate()
		_wheel.roll(_num(m["number"]), maxf(0.6, _num(m["left"]) / 1000.0 - 0.5))
		_call.text = "No more bets"
	elif phase == "bet":
		_call.text = "Place your bets"
	elif phase == "result":
		var n := _num(m["number"])
		var text := "%d %s" % [n, "green" if n == 0 else ("red" if REDS.has(n) else "black")]
		if m["net"] != null:
			var net := _num(m["net"])
			text += ". You win " + _money(net) if net > 0 else (". You lose " + _money(-net) if net < 0 else ". You break even")
			if was == "spin":
				_finish_round("roulette", net)
		_call.text = text
	var recent := PackedStringArray()
	for n: Variant in m["past"]:
		recent.append(str(_num(n)))
	_past.text = ("Last: " + "  ".join(recent)) if recent.size() > 0 else "%d others at this table" % (m["others"] as Array).size()
	_paint_roulette_bets()
	_roulette_controls()


func _roulette_controls() -> void:
	if _game != "roulette":
		return
	_clear(_controls)
	var phase := str(state["phase"])
	if phase == "result":
		_row(_controls).add_child(_button("Next spin", CORAL, INK, func() -> void: client.act("next")))
		return
	if phase == "spin":
		_controls.add_child(_label("%s chips riding" % _money(_bet_total()), 1.0, SOFT))
		return
	var row := _row(_controls)
	for v: int in CHIP_VALUES:
		var on := v == _chip
		row.add_child(_button(str(v), SUN if on else TEAL, INK if on else Color.WHITE, _pick_chip.bind(v)))
	var low := _row(_controls)
	var total := _bet_total()
	if total > 0:
		low.add_child(_button("Clear", TEAL, Color.WHITE, _clear_bets))
	else:
		low.add_child(_button("Same bets", TEAL, Color.WHITE, _repeat_bets, not _last_bets.is_empty()))
	var ready_now: bool = state["ready"]
	low.add_child(_button("Waiting" if ready_now else "Spin", CORAL, INK, func() -> void: client.act("spin"), total > 0 and not ready_now))


func _pick_chip(value: int) -> void:
	_chip = value
	_roulette_controls.call_deferred()


func _clear_bets() -> void:
	_bets = {}
	_send_bets()


func _repeat_bets() -> void:
	_bets = _last_bets.duplicate()
	_send_bets()


# ---------- craps ----------

class DiceView extends Control:
	const PIPS := [[[2, 2]], [[1, 1], [3, 3]], [[1, 1], [2, 2], [3, 3]], [[1, 1], [3, 1], [1, 3], [3, 3]], [[1, 1], [3, 1], [2, 2], [1, 3], [3, 3]], [[1, 1], [3, 1], [1, 2], [3, 2], [1, 3], [3, 3]]]
	var values: Array = [3, 4]
	var _time_left := 0.0
	var _length := 1.0
	var _final: Array = [3, 4]
	var _next_face := 0.0

	func rest(dice: Array) -> void:
		_time_left = 0.0
		values = [int(dice[0]), int(dice[1])]
		queue_redraw()

	func throw_dice(dice: Array, seconds: float) -> void:
		_final = [int(dice[0]), int(dice[1])]
		_length = seconds
		_time_left = seconds

	func _process(delta: float) -> void:
		if _time_left <= 0.0:
			return
		_time_left -= delta
		_next_face -= delta
		if _time_left <= 0.0:
			values = _final.duplicate()
		elif _next_face <= 0.0:
			_next_face = 0.06 + 0.25 * (1.0 - _time_left / _length)
			values = [randi_range(1, 6), randi_range(1, 6)]
		queue_redraw()

	func _draw() -> void:
		var side := minf(size.y * 0.66, size.x * 0.28)
		var left := clampf(_time_left / _length, 0.0, 1.0)
		for i in range(2):
			var centre := Vector2(size.x * (0.34 + 0.32 * i), size.y * 0.55)
			centre += Vector2(left * left * size.x * 0.3, -absf(sin(left * 14.0 + i)) * left * side * 0.6)
			draw_set_transform(centre, (0.18 if i == 0 else -0.22) + left * left * (12.0 if i == 0 else -15.0), Vector2.ONE)
			var box := StyleBoxFlat.new()
			box.bg_color = Color("d23a2e")
			box.set_corner_radius_all(roundi(side * 0.18))
			box.shadow_color = Color(0, 0, 0, 0.35)
			box.shadow_size = roundi(side * 0.08)
			box.shadow_offset = Vector2(side * 0.06, side * 0.1)
			draw_style_box(box, Rect2(Vector2(-side, -side) / 2.0, Vector2(side, side)))
			for pip: Array in PIPS[int(values[i]) - 1]:
				draw_circle(Vector2(pip[0] - 2, pip[1] - 2) * side * 0.27, side * 0.09, Color("fffaf0"))
		draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)


func _build_craps() -> void:
	_spots = {}
	_taking = false
	_dice = DiceView.new()
	_dice.custom_minimum_size = Vector2(220, 130)
	_dice.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_body.add_child(_dice)
	_call = _label("", 1.2, SUN)
	_call.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_body.add_child(_call)
	_past = _label("", 0.9, SOFT)
	_past.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_body.add_child(_past)
	var board := VBoxContainer.new()
	board.add_theme_constant_override("separation", 3)
	_body.add_child(board)
	var felt := Color("241654")
	var numbers := _row(board, 3)
	for n: int in [4, 5, 6, 8, 9, 10]:
		_craps_spot(numbers, "p%d" % n, str(n), felt)
	var lines := [
		[["come", "Come"], ["dc", "Don't come"]],
		[["field", "Field 2 3 4 9 10 11 12"]],
		[["dp", "Don't pass"], ["dpo", "Lay odds"]],
		[["pass", "Pass line"], ["po", "Odds"]],
		[["h4", "Hard 4"], ["h6", "Hard 6"], ["h8", "Hard 8"], ["h10", "Hard 10"]],
		[["any7", "Any 7"], ["craps", "Any craps"], ["yo", "Eleven"]]]
	for line: Array in lines:
		var row := _row(board, 3)
		for item: Array in line:
			_craps_spot(row, item[0], item[1], Color("a63b3a") if item[0] == "pass" else felt)
	# Rows for odds behind come bets; each one shows only while its bet is on the table
	for kind: String in ["c", "d"]:
		for n: int in [4, 5, 6, 8, 9, 10]:
			var key := kind + "o%d" % n
			_craps_spot(_row(board, 3), key, ("Come %d odds" if kind == "c" else "Don't come %d odds") % n, felt)


func _craps_spot(row: Container, key: String, text: String, color: Color) -> void:
	var b := _button(text, color, Color.WHITE, func() -> void: _craps_tap(key))
	b.custom_minimum_size = Vector2(0, 46)
	b.clip_text = true
	b.set_meta("text", text)
	row.add_child(b)
	_spots[key] = b


func _craps_tap(key: String) -> void:
	if str(state.get("phase")) != "bet":
		return
	if _taking:
		_taking = false
		client.act("down", {"spot": key})
		_craps_controls.call_deferred()
	else:
		client.act("bet", {"spot": key, "amount": _chip})


func _craps_chip(value: int) -> void:
	_chip = value
	_craps_controls.call_deferred()


func _toggle_take_down() -> void:
	_taking = not _taking
	_craps_controls.call_deferred()


func _paint_craps(old: Dictionary) -> void:
	var m := state
	var phase := str(m["phase"])
	var was := str(old.get("phase", "")) if str(old.get("game", "")) == "craps" else ""
	var bets: Dictionary = m["bets"]
	var rolling := phase == "roll"
	if rolling and was == "bet":
		_dice.throw_dice(m["dice"], maxf(0.6, _num(m["left"]) / 1000.0 - 0.7))
	elif not rolling or was == "":
		_dice.rest(m["dice"])
	var point := _num(m.get("point"))
	var head := "Point is %d" % point if point > 0 else "Come-out roll"
	head += ". " + ("You're the shooter" if m["shooter"] else str(m["shooterName"]) + " is shooting")
	_past.text = head
	var text := "" if rolling else str(m["call"])
	if m["net"] != null and _num(m["net"]) != 0:
		var net := _num(m["net"])
		text += ". You win " + _money(net) if net > 0 else ". You lose " + _money(-net)
		if was == "roll":
			_finish_round("craps", net)
	_call.text = "Dice are out" if rolling else text
	for key: String in _spots:
		var b: Button = _spots[key]
		var amount := _num(bets.get(key))
		var label := str(b.get_meta("text"))
		if key.begins_with("p") and key.substr(1).is_valid_int():
			var n := key.substr(1).to_int()
			if bets.has("c%d" % n):
				label += "\nCome %d" % _num(bets["c%d" % n])
			if bets.has("d%d" % n):
				label += "\nDon't %d" % _num(bets["d%d" % n])
			b.modulate = Color(1.3, 1.15, 0.6) if point == n else Color.WHITE
		else:
			b.modulate = Color(1.25, 1.2, 0.8) if amount > 0 else Color.WHITE
		if (key.begins_with("co") or key.begins_with("do")) and key.substr(2).is_valid_int():
			(b.get_parent() as Control).visible = bets.has(("d" if key.begins_with("do") else "c") + key.substr(2))
		b.text = label + ("  (%d)" % amount if amount > 0 else "")
		b.disabled = rolling
	_craps_controls()


func _craps_controls() -> void:
	if _game != "craps":
		return
	_clear(_controls)
	if str(state["phase"]) == "roll":
		_controls.add_child(_label("Dice are out", 1.0, SOFT))
		return
	var bets: Dictionary = state["bets"]
	var row := _row(_controls)
	for v: int in CHIP_VALUES:
		var on := v == _chip
		row.add_child(_button(str(v), SUN if on else TEAL, INK if on else Color.WHITE, _craps_chip.bind(v)))
	var low := _row(_controls)
	low.add_child(_button("Undo", TEAL, Color.WHITE, func() -> void: client.act("undo"), state["canUndo"]))
	low.add_child(_button("Tap a bet" if _taking else "Take down", SUN if _taking else TEAL, INK if _taking else Color.WHITE, _toggle_take_down, not bets.is_empty()))
	var table_has_bets := not bets.is_empty()
	for other: Dictionary in state["others"]:
		if not (other["bets"] as Dictionary).is_empty():
			table_has_bets = true
	var ready_now: bool = state["ready"]
	var text := ("Rolling soon" if ready_now else "Roll") if state["shooter"] else ("Waiting" if ready_now else "Ready")
	low.add_child(_button(text, CORAL, INK, func() -> void: client.act("roll"), table_has_bets and not ready_now))


# ---------- slots ----------

class ReelView extends Control:
	const ORDER := "CTDHCSTDC7JWCTDH"
	var textures: Dictionary
	var final: Array = ["C", "7", "J"]
	var lit: Array = [true, true, true]
	var stop_at := 0
	var offset := 0.0
	var moving := false

	func _init(symbol_textures: Dictionary) -> void:
		textures = symbol_textures
		size_flags_horizontal = Control.SIZE_EXPAND_FILL
		custom_minimum_size = Vector2(48, 190)
		clip_contents = true

	func start() -> void:
		moving = true
		stop_at = 0
		lit = [true, true, true]

	func land(symbols: Array, after_ms: int) -> void:
		final = symbols
		stop_at = Time.get_ticks_msec() + after_ms

	func _process(delta: float) -> void:
		if not moving:
			return
		offset += delta * 22.0
		if stop_at > 0 and Time.get_ticks_msec() >= stop_at:
			moving = false
		queue_redraw()

	func _draw() -> void:
		draw_rect(Rect2(Vector2.ZERO, size), CREAM)
		var cell := size.y / 3.0
		var side := minf(size.x * 0.92, cell * 0.92)
		for i in range(-1, 4):
			var id := ""
			var y := cell * i
			var alpha := 1.0
			if moving:
				id = ORDER[posmod(i - floori(offset), ORDER.length())]
				y += fposmod(offset, 1.0) * cell
			elif i >= 0 and i < 3:
				id = str(final[i])
				alpha = 1.0 if lit[i] else 0.28
			else:
				continue
			var tex: Texture2D = textures.get("s" + id)
			if tex != null:
				draw_texture_rect(tex, Rect2((size.x - side) / 2.0, y + (cell - side) / 2.0, side, side), false, Color(1, 1, 1, alpha))


func _build_slots() -> void:
	_reels = []
	_pot = _label("", 1.9, SUN)
	_body.add_child(_label("Jackpot for five bolts", 1.0, SOFT))
	_body.add_child(_pot)
	var cabinet := _panel(CORAL, 14, 20)
	cabinet.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_body.add_child(cabinet)
	var row := _row(cabinet, 4)
	for i in range(5):
		var reel := ReelView.new(_tex)
		_reels.append(reel)
		row.add_child(reel)
	_result = _label("Three alike from the left pays", 1.4)
	_body.add_child(_result)
	_feed = _label("", 0.9, SOFT)
	_body.add_child(_feed)


func _paint_slots() -> void:
	_pot.text = _money(_num(state["pot"]))
	if not _spinning:
		_free = _num(state["free"])
		if _free > 0:
			_line_bet = _num(state["line"])
	var feed: Array = state["feed"]
	if feed.size() > 0:
		var f: Dictionary = feed[0]
		_feed.text = str(f["name"]) + (" won free spins" if _num(f["award"]) > 0 else " just won " + _money(_num(f["win"])))
	_slots_controls()


func _slots_controls() -> void:
	if _game != "slots":
		return
	_clear(_controls)
	var at := LINE_BETS.find(_line_bet)
	var cost := _line_bet * 10
	var can_change := not _spinning and _free == 0
	var row := _row(_controls)
	row.add_child(_button("Less", TEAL, Color.WHITE, _change_line.bind(-1), can_change and at > 0))
	var price := _label("%d free spins" % _free if _free > 0 else _money(cost) + " per spin", 1.1)
	price.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(price)
	row.add_child(_button("More", TEAL, Color.WHITE, _change_line.bind(1), can_change and at < LINE_BETS.size() - 1))
	var ok := _free > 0 or cost <= client.chips
	_row(_controls).add_child(_button("Spinning" if _spinning else ("Spin" if ok else "Not enough chips"), CORAL, INK, _spin, ok and not _spinning))


func _change_line(by: int) -> void:
	_line_bet = LINE_BETS[clampi(LINE_BETS.find(_line_bet) + by, 0, LINE_BETS.size() - 1)]
	_slots_controls.call_deferred()


func _spin() -> void:
	if _spinning or _game != "slots":
		return
	_spinning = true
	_spin_token += 1
	var token := _spin_token
	_result.text = "Free spin" if _free > 0 else ""
	if _free == 0:
		_chips.text = _money(client.chips - _line_bet * 10) + " chips"
	for reel: ReelView in _reels:
		reel.start()
	client.act("spin", {"line": _line_bet})
	_slots_controls.call_deferred()
	await get_tree().create_timer(8.0).timeout
	if token == _spin_token and _spinning: # no answer from the server
		_spinning = false
		for reel: ReelView in _reels:
			reel.moving = false
			reel.queue_redraw()
		_slots_controls()


func _on_slots_spun(m: Dictionary) -> void:
	if _game != "slots":
		return
	_spin_token += 1
	var token := _spin_token
	for i in range(5):
		(_reels[i] as ReelView).land(m["grid"][i], 600 + i * 260)
	await get_tree().create_timer(1.8).timeout
	if token != _spin_token or _game != "slots":
		return
	_spinning = false
	_free = _num(m["free"])
	_chips.text = _money(client.chips) + " chips"
	_pot.text = _money(_num(m["pot"]))
	var wins: Array = m["wins"]
	if wins.size() > 0:
		for i in range(5):
			var hit := [false, false, false]
			for w: Dictionary in wins:
				if i < _num(w["n"]):
					hit[LINES[_num(w["line"])][i]] = true
			(_reels[i] as ReelView).lit = hit
			(_reels[i] as ReelView).queue_redraw()
	var win := _num(m["win"])
	if _num(m["jackpot"]) > 0:
		_result.text = "Jackpot! " + _money(_num(m["jackpot"]))
	elif _num(m["award"]) > 0:
		_result.text = "%d free spins" % _num(m["award"])
	elif win > 0:
		_result.text = "You win " + _money(win)
	else:
		_result.text = "No win"
	_finish_round("slots", win - (0 if m["wasFree"] else _num(m["line"]) * 10))
	_slots_controls()
	if _free > 0:
		await get_tree().create_timer(1.4).timeout
		if token == _spin_token and _game == "slots" and not _spinning:
			_spin()


const LINES := [[1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2], [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [1, 0, 1, 2, 1]]


# ---------- hold'em ----------

func _paint_holdem(old: Dictionary) -> void:
	var m := state
	_clear(_body)
	var me := _num(m["me"])
	var phase := str(m["phase"])
	var turn := _num(m["turn"])
	var won := {}
	for w: Dictionary in m["wins"]:
		won[_num(w["seat"])] = _num(w["amount"])
	var others := HFlowContainer.new()
	others.alignment = FlowContainer.ALIGNMENT_CENTER
	others.add_theme_constant_override("h_separation", 8)
	others.add_theme_constant_override("v_separation", 8)
	_body.add_child(others)
	var seats: Array = m["seats"]
	for k in range(1, 7):
		var i := (maxi(me, 0) + k) % 6
		if i == me or seats[i] == null:
			continue
		others.add_child(_seat_view(i, seats[i], turn, won, 38.0))
	var blinds: Array = m["blinds"]
	_body.add_child(_label("Pot " + _money(_num(m["pot"])) if _num(m["pot"]) > 0 else "Blinds %d and %d" % [_num(blinds[0]), _num(blinds[1])], 1.2, SUN))
	var board := _row(_body, 5)
	for code: Variant in m["board"]:
		board.add_child(_card(str(code), 56))
	if (m["board"] as Array).is_empty():
		board.custom_minimum_size = Vector2(0, 80)
	var line := str(m["hand"])
	var wins: Array = m["wins"]
	if phase == "show" and wins.size() > 0:
		var seat := _num(wins[0]["seat"])
		line = "You win" if seat == me else (str(seats[seat]["name"]) if seats[seat] != null else "Winner") + " wins"
		if str(wins[0]["hand"]) != "":
			line += " with " + str(wins[0]["hand"]).to_lower()
	_body.add_child(_label(line, 1.15))
	if me >= 0 and seats[me] != null:
		_body.add_child(_seat_view(me, seats[me], turn, won, 66.0))
	if m["legal"] != null and old.get("legal") == null:
		_raise_open = false
		_raise_to = _num(m["legal"]["min"])
	if me >= 0 and seats[me] != null:
		var stack := _num(seats[me]["stack"])
		if phase == "preflop" and str(old.get("phase")) != "preflop":
			_stack_start = stack + _num(seats[me]["bet"])
		elif phase == "show" and str(old.get("phase")) != "show" and _stack_start >= 0:
			_finish_round("holdem", stack - _stack_start)
			_stack_start = -1
	_holdem_controls()


func _seat_view(i: int, s: Dictionary, turn: int, won: Dictionary, card_width: float) -> Control:
	var folded: bool = s["folded"]
	var color := RAIL
	if won.has(i):
		color = Color("a86a00")
	elif turn == i:
		color = TEAL
	var p := _panel(color, 8, 12)
	p.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	p.custom_minimum_size = Vector2(108, 0)
	if folded and str(state["phase"]) != "wait":
		p.modulate = Color(1, 1, 1, 0.5)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 2)
	p.add_child(col)
	if not (s["cards"] as Array).is_empty() and (not folded or card_width > 40.0):
		_hand(col, s["cards"], card_width)
	var dealer := " (D)" if _num(state["button"]) == i else ""
	col.add_child(_label(str(s["name"]) + dealer, 0.9))
	col.add_child(_label(_money(_num(s["stack"])) + (" house" if s["bot"] else ""), 0.9, SUN))
	var said := str(s["said"])
	if won.has(i):
		said = "+" + _money(won[i])
	elif _num(s["bet"]) > 0:
		said = (said if said != "" else "In") + " (%s)" % _money(_num(s["bet"]))
	if said != "":
		col.add_child(_label(said, 0.8, SOFT))
	return p


func _holdem_controls() -> void:
	if _game != "holdem":
		return
	_clear(_controls)
	var m := state
	var me := _num(m["me"])
	var phase := str(m["phase"])
	if me < 0 or m["seats"][me] == null:
		_controls.add_child(_label("You'll be dealt in on the next hand.", 1.0, SOFT))
		return
	var my: Dictionary = m["seats"][me]
	var stack := _num(my["stack"])
	if m["legal"] != null:
		var legal: Dictionary = m["legal"]
		var to_call := _num(legal["call"])
		if _raise_open:
			_raise_controls(legal)
			return
		var row := _row(_controls)
		row.add_child(_button("Fold", TEAL, Color.WHITE, func() -> void: client.act("fold")))
		if to_call > 0:
			row.add_child(_button("Call " + _money(to_call), SUN, INK, func() -> void: client.act("call")))
		else:
			row.add_child(_button("Check", SUN, INK, func() -> void: client.act("check")))
		row.add_child(_button("Raise", CORAL, INK, _show_raise.bind(true), legal["raise"]))
	elif stack == 0 and (my["folded"] or phase == "show"):
		_row(_controls).add_child(_button("Buy in for " + _money(mini(1000, client.chips)) if client.chips > 0 else "Out of chips. Tap your balance for more", CORAL, INK, func() -> void: client.act("buy"), client.chips > 0))
	elif phase == "show":
		var row := _row(_controls)
		var people := 0
		for s: Variant in m["seats"]:
			if s != null and not s["bot"]:
				people += 1
		if stack < 1000 and client.chips > 0:
			row.add_child(_button("Top up", TEAL, Color.WHITE, func() -> void: client.act("buy")))
		if people == 1:
			row.add_child(_button("Next hand", CORAL, INK, func() -> void: client.act("next")))
	else:
		var turn := _num(m["turn"])
		var text := "Dealing"
		if phase == "wait":
			text = "Next hand is coming up"
		elif my["folded"]:
			text = "You're out of this hand"
		elif turn >= 0 and m["seats"][turn] != null:
			text = str(m["seats"][turn]["name"]) + " to act"
		_controls.add_child(_label(text, 1.0, SOFT))


func _show_raise(on: bool) -> void:
	_raise_open = on
	_holdem_controls.call_deferred()


func _raise_controls(legal: Dictionary) -> void:
	var low := _num(legal["min"])
	var high := _num(legal["max"])
	_raise_to = clampi(_raise_to, low, high)
	var row := _row(_controls)
	var slider := HSlider.new()
	slider.min_value = low
	slider.max_value = high
	slider.step = 1
	slider.value = _raise_to
	slider.custom_minimum_size = Vector2(0, 40)
	slider.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(slider)
	var actions := _row(_controls)
	actions.add_child(_button("Back", TEAL, Color.WHITE, _show_raise.bind(false)))
	actions.add_child(_button("All in", TEAL, Color.WHITE, func() -> void: slider.value = high))
	var go := _button("Raise to " + _money(_raise_to), CORAL, INK, func() -> void: client.act("raise", {"to": _raise_to}))
	actions.add_child(go)
	slider.value_changed.connect(func(v: float) -> void:
		_raise_to = roundi(v)
		go.text = "Raise to " + _money(_raise_to))
