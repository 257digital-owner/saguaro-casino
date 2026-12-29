class_name BensArcadeButton
extends Button
## A menu button that opens Ben's Arcade. Add it to any menu.


func _ready() -> void:
	if text.is_empty():
		text = "Ben's Arcade"
	pressed.connect(func() -> void: BensArcade.open(get_tree()))
