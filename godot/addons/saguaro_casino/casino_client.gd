class_name SaguaroClient
extends Node
## Connection to a Saguaro casino server. Use it alone to build your own casino screens,
## or use casino.tscn, which already has them.
##
##     var casino := SaguaroClient.new()
##     add_child(casino)
##     casino.state_changed.connect(func(s): print(s.game, " ", s.phase))
##     casino.welcomed.connect(func(_id, _name, _chips): casino.join("blackjack"))
##     casino.open("https://YOUR-APP.onrender.com")

signal welcomed(id: String, player_name: String, chips: int)
signal chips_changed(chips: int)
signal lobby_changed(lobby: Dictionary)
signal state_changed(state: Dictionary)
signal slots_spun(result: Dictionary)
signal said(player_name: String, text: String)
signal problem(message: String)
signal connection_changed(online: bool)

var chips := 0
var player_name := ""
var phrases: Array = []
var online := false

var _url := ""
var _save := "user://saguaro_casino.cfg"
var _pass := ""
var _ws: WebSocketPeer = null
var _greeted := false
var _retry_at := 0
var _tries := 0
var _stay := false


## Connect. Give the Render link exactly as the browser shows it.
func open(server_url: String, wanted_name := "") -> void:
	_url = server_url.strip_edges().trim_suffix("/")
	_url = _url.replace("https://", "wss://").replace("http://", "ws://") + "/ws"
	var cfg := ConfigFile.new()
	if cfg.load(_save) == OK:
		_pass = str(cfg.get_value("player", _url.md5_text(), ""))
	if wanted_name != "":
		player_name = wanted_name
	_stay = true
	_dial()


func close() -> void:
	_stay = false
	if _ws != null:
		_ws.close()


## game is "blackjack", "roulette", "slots" or "holdem"
func join(game: String, private_table := false) -> void:
	send({"t": "join", "game": game, "private": private_table})


func join_code(code: String) -> void:
	send({"t": "join", "code": code})


func leave() -> void:
	send({"t": "leave"})


## Table action, such as act("hit"), act("bet", {"amount": 50}) or act("bets", {"bets": {"red": 100}})
func act(action: String, extra := {}) -> void:
	var msg := {"t": "act", "a": action}
	msg.merge(extra)
	send(msg)


func say(index: int) -> void:
	send({"t": "say", "k": index})


func rename(new_name: String) -> void:
	send({"t": "name", "name": new_name})


## Free chips, given when the player is under 100 in total
func refill() -> void:
	send({"t": "refill"})


func send(msg: Dictionary) -> void:
	if _ws != null and _ws.get_ready_state() == WebSocketPeer.STATE_OPEN:
		_ws.send_text(JSON.stringify(msg))


func _dial() -> void:
	_greeted = false
	_ws = WebSocketPeer.new()
	_ws.inbound_buffer_size = 262144
	if _ws.connect_to_url(_url) != OK:
		_ws = null
		_lost()


func _lost() -> void:
	if online:
		online = false
		connection_changed.emit(false)
	_tries += 1
	_retry_at = Time.get_ticks_msec() + mini(8000, 700 * _tries)


func _process(_delta: float) -> void:
	if _ws == null:
		if _stay and Time.get_ticks_msec() >= _retry_at:
			_dial()
		return
	_ws.poll()
	var ready_state := _ws.get_ready_state()
	if ready_state == WebSocketPeer.STATE_OPEN and not _greeted:
		_greeted = true
		_tries = 0
		send({"t": "hello", "name": player_name, "pass": _pass})
	while _ws != null and _ws.get_available_packet_count() > 0:
		var data: Variant = JSON.parse_string(_ws.get_packet().get_string_from_utf8())
		if data is Dictionary:
			_hear(data)
	if ready_state == WebSocketPeer.STATE_CLOSED:
		_ws = null
		_lost()


func _hear(m: Dictionary) -> void:
	if m.has("pass"):
		_keep(str(m["pass"]))
	var kind := str(m.get("t", ""))
	if kind == "welcome" or kind == "me":
		player_name = str(m["name"])
	if m.has("chips") and kind != "spin":
		_set_chips(int(m["chips"]))
	match kind:
		"welcome":
			phrases = m.get("phrases", [])
			online = true
			connection_changed.emit(true)
			welcomed.emit(str(m["id"]), player_name, chips)
		"lobby":
			lobby_changed.emit(m)
		"state":
			state_changed.emit(m)
		"spin":
			slots_spun.emit(m)
			_set_chips(int(m["chips"]))
		"say":
			said.emit(str(m["name"]), str(m["text"]))
		"error", "left":
			problem.emit(str(m["msg"]))
		"bye":
			_stay = false
			problem.emit(str(m["msg"]))


func _set_chips(value: int) -> void:
	if value != chips:
		chips = value
		chips_changed.emit(chips)


func _keep(new_pass: String) -> void:
	if new_pass == _pass:
		return
	_pass = new_pass
	var cfg := ConfigFile.new()
	cfg.load(_save)
	cfg.set_value("player", _url.md5_text(), _pass)
	cfg.save(_save)
