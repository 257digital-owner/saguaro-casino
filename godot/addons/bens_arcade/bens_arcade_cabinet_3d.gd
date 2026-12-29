@tool
class_name BensArcadeCabinet3D
extends Node3D
## A 3D arcade machine about 2 m tall, facing +Z. When the player is close, press E (or X on a gamepad), or tap the
## button on screen, to open Ben's Arcade.

## Only this group can use the machine. Leave empty to allow any CharacterBody3D.
@export var player_group := ""

var _near: Array[Node] = []
var _prompt: CanvasLayer


func _ready() -> void:
	_build()
	if Engine.is_editor_hint():
		return
	var zone := Area3D.new()
	zone.collision_mask = 0xFFFFFFFF
	var shape := CollisionShape3D.new()
	var sphere := SphereShape3D.new()
	sphere.radius = 1.8
	shape.shape = sphere
	shape.position.y = 1.0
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
	if not body is CharacterBody3D or (player_group != "" and not body.is_in_group(player_group)):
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
	_box(Vector3(0.9, 1.9, 0.7), Vector3(0, 0.95, 0), Color("1c1344"))
	_box(Vector3(0.72, 0.5, 0.04), Vector3(0, 1.35, 0.36), Color("3ee6ff"), 1.6)
	_box(Vector3(0.9, 0.1, 0.35), Vector3(0, 0.92, 0.45), Color("ff3ea5"), 0.6)
	_box(Vector3(0.94, 0.06, 0.74), Vector3(0, 1.93, 0), Color("ffc94d"), 1.2)
	var title := Label3D.new()
	title.text = "BEN'S ARCADE"
	title.font_size = 56
	title.pixel_size = 0.0018
	title.modulate = Color("ff8fcb")
	title.position = Vector3(0, 1.76, 0.36)
	add_child(title)


func _box(size: Vector3, at: Vector3, color: Color, glow := 0.0) -> void:
	var mesh := BoxMesh.new()
	mesh.size = size
	var paint := StandardMaterial3D.new()
	paint.albedo_color = color
	if glow > 0.0:
		paint.emission_enabled = true
		paint.emission = color
		paint.emission_energy_multiplier = glow
	var part := MeshInstance3D.new()
	part.mesh = mesh
	part.material_override = paint
	part.position = at
	add_child(part)
