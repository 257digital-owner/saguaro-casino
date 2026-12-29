@tool
class_name BensArcadeCabinet2D
extends Node2D
## A 2D arcade machine about 140 px tall, standing on its origin. When the player is close, press E (or X on a gamepad), or tap the
## button on screen, to open Ben's Arcade.

## Only this group can use the machine. Leave empty to allow any CharacterBody2D.
@export var player_group := ""

var _near: Array[Node] = []
var _prompt: CanvasLayer


func _ready() -> void:
	_build()
	if Engine.is_editor_hint():
		return
	var zone := Area2D.new()
	zone.collision_mask = 0xFFFFFFFF
	var shape := CollisionShape2D.new()
	var circle := CircleShape2D.new()
	circle.radius = 90.0
	shape.shape = circle
	zone.add_child(shape)
	add_child(zone)
	zone.body_entered.connect(_entered)
	zone.body_exited.connect(_exited)
	_prompt = CanvasLayer.new()
	_prompt.visible = false
	var button := Button.new()
	button.text = "Play Ben's Arcade (E)"
	button.custom_minimum_size = Vector2(260, 56)
	button.focus_mode = Control.FOCUS_NONE
	_prompt.add_child(button)
	button.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM, Control.PRESET_MODE_MINSIZE, 40)
	button.pressed.connect(_play)
	add_child(_prompt)


func _entered(body: Node) -> void:
	if not body is CharacterBody2D or (player_group != "" and not body.is_in_group(player_group)):
		return
	_near.append(body)
	_prompt.visible = true


func _exited(body: Node) -> void:
	_near.erase(body)
	_prompt.visible = not _near.is_empty()


func _unhandled_input(event: InputEvent) -> void:
	if Engine.is_editor_hint() or _near.is_empty():
		return
	var key := event is InputEventKey and event.pressed and not event.echo and event.physical_keycode == KEY_E
	var pad := event is InputEventJoypadButton and event.pressed and event.button_index == JOY_BUTTON_X
	if key or pad:
		get_viewport().set_input_as_handled()
		_play()


func _play() -> void:
	BensArcade.open(get_tree())

func _build() -> void:
	_rect(Rect2(-40, -140, 80, 140), Color("1c1344"))
	_rect(Rect2(-32, -110, 64, 46), Color("3ee6ff"))
	_rect(Rect2(-44, -56, 88, 10), Color("ff3ea5"))
	_rect(Rect2(-40, -140, 80, 22), Color("ffc94d"))
	var title := Label.new()
	title.text = "ARCADE"
	title.position = Vector2(-40, -141)
	title.size = Vector2(80, 22)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.add_theme_color_override("font_color", Color("241505"))
	add_child(title)


func _rect(area: Rect2, color: Color) -> void:
	var part := ColorRect.new()
	part.position = area.position
	part.size = area.size
	part.color = color
	part.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(part)
