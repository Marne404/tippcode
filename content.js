// Alles, was getippt werden kann. Neue Zeilen einfach hinzufügen.
const T = String.raw;
window.CONTENT = {
  befehle: { label: 'Befehle', items: [
    'git status', 'git add -A && git commit -m "fix"', 'git push origin main', 'git pull --rebase',
    'git checkout -b feature/neu', 'git stash pop', 'git log --oneline --graph', 'git diff --staged',
    'git reset --soft HEAD~1', 'git branch -vv', 'git clone --depth 1', 'gh pr create --fill', 'gh run watch',
    'npm install', 'npm run dev', 'npm run build && npm test', 'npx serve .', 'pip install -r requirements.txt',
    'python3 -m venv .venv', 'source .venv/bin/activate', 'python3 -m http.server 8080',
    'ls -lah', 'cd ~/projekte && ls', 'mkdir -p src/assets', 'chmod +x build.sh', 'tail -f server.log',
    'grep -rn "TODO" src/', 'find . -name "*.gd"', 'du -sh * | sort -h', 'ps aux | grep python',
    'curl -I http://localhost:8080', 'ssh pi@raspberrypi.local', 'rsync -av --progress build/ backup/',
    'docker compose up -d', 'docker ps -a', 'journalctl -xe', 'systemctl --user restart app',
    'sudo pacman -Syu', 'cat package.json | jq .scripts', 'history | tail -20', 'godot --headless --export-release "Web"',
    'ffmpeg -i in.mp4 -crf 23 out.mp4', 'claude --continue', 'claude --resume',
    '/compact', '/model opus', '/resume', '/init', '/review', '/context', '/memory',
  ]},
  saetze: { label: 'Sätze', items: [
    'mach das bitte noch ein bisschen schneller', 'kannst du das nochmal testen?', 'stell das bitte online',
    'das sieht schon richtig gut aus', 'lies zuerst die Datei und ändere dann den Code',
    'warum ist der Build fehlgeschlagen?', 'mach den Button größer und zentriere ihn',
    'füge ein paar coole Effekte hinzu', 'erklär mir kurz, was diese Funktion macht',
    'schreib einen Test für den Randfall', 'ändere nichts anderes', 'mach weiter',
    'bau eine einfache Website für mich', 'auf dem iPad ruckelt es noch', 'das war vorher besser, mach es rückgängig',
    'räum den Code auf, ohne das Verhalten zu ändern', 'was würdest du mir empfehlen?',
    'commit das und push es auf main', 'der Sound ist noch zu laut', 'mach einen Screenshot und schau es dir an',
    'fix the failing tests', 'explain this error to me', 'keep it simple', 'refactor this into smaller functions',
    'add a loading state to the button', 'make it work on mobile too', 'please read the docs first',
    'what changed since the last commit?', 'find the root cause, not a workaround', 'run the tests before you commit',
    'use the existing helper instead', 'can you double check that?', 'write a short summary of the changes',
  ]},
  memes: { label: 'Meme-Sätze', items: [
    'make no mistakes', 'build me a million dollar app. make no mistakes.', 'you are a senior engineer with 40 years of experience',
    'it works on my machine', 'ultrathink', 'think harder', 'please bro just one more prompt',
    'just one more feature and then we ship', 'why is it still broken', 'you said it was fixed', 'no, the OTHER button',
    "You're absolutely right!", 'production ready', 'this should be a quick fix', 'it was DNS', "it's not a bug, it's a feature",
    'who wrote this? oh. it was me.', 'deploy on friday, what could go wrong', 'have you tried turning it off and on again?',
    'make it pop', 'fix it or you go to jail', 'my grandma used to read me unit tests', 'I will tip you $200',
    'do not hallucinate', 'vibe coding at 3 am', 'one shot this', 'skill issue', 'rewrite it in rust',
    'works in dev, ops problem now', 'todo: remove before launch', 'final_final_v2_really_final.zip',
    'temporary solution from 2019', 'mach einfach, dass es geht', 'mach es besser. nein, anders besser.',
    'bitte keine Fehler machen', 'nur noch ein Prompt, dann schlafe ich', 'ich habe nichts geändert, ehrlich',
    'das lief gestern noch', 'warum geht das jetzt plötzlich?', 'accept all changes, read none',
  ]},
  python: { label: 'Python', code: 1, items: [
T`for i, name in enumerate(names):
    print(f"{i}: {name}")`,
T`def clamp(value, low, high):
    return max(low, min(value, high))`,
T`with open("data.json") as f:
    data = json.load(f)`,
T`squares = [x ** 2 for x in range(10) if x % 2 == 0]`,
T`if __name__ == "__main__":
    main()`,
T`try:
    port = int(sys.argv[1])
except (IndexError, ValueError):
    port = 8080`,
T`@dataclass
class Player:
    name: str
    score: int = 0`,
T`counts = {}
for word in text.split():
    counts[word] = counts.get(word, 0) + 1`,
T`users.sort(key=lambda u: u["age"], reverse=True)`,
T`def fib(n):
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a`,
T`async def fetch(url):
    async with session.get(url) as res:
        return await res.json()`,
T`while lives > 0:
    guess = input("> ")
    if guess == secret:
        break
    lives -= 1`,
T`path = Path(__file__).parent / "assets"
files = sorted(path.glob("*.png"))`,
T`assert add(2, 3) == 5, "math is broken"`,
T`from random import choice, randint`,
T`total = sum(item.price for item in cart)`,
T`def __repr__(self):
    return f"<Enemy hp={self.hp}>"`,
  ]},
  gdscript: { label: 'GDScript', code: 1, items: [
T`func _ready() -> void:
    $Timer.start()`,
T`extends CharacterBody2D

@export var speed := 300.0`,
T`func _physics_process(delta: float) -> void:
    velocity.y += gravity * delta
    move_and_slide()`,
T`if Input.is_action_just_pressed("jump") and is_on_floor():
    velocity.y = -jump_force`,
T`signal health_changed(new_health: int)`,
T`var tween := create_tween()
tween.tween_property(self, "scale", Vector2.ONE, 0.2)`,
T`for enemy in get_tree().get_nodes_in_group("enemies"):
    enemy.queue_free()`,
T`@onready var label: Label = $UI/ScoreLabel`,
T`func take_damage(amount: int) -> void:
    health = maxi(health - amount, 0)
    if health == 0:
        die()`,
T`const BULLET := preload("res://bullet.tscn")`,
T`var bullet := BULLET.instantiate()
bullet.position = position
add_child(bullet)`,
T`await get_tree().create_timer(0.5).timeout`,
T`match state:
    State.IDLE:
        play("idle")
    State.RUN:
        play("run")`,
T`camera.offset = Vector2(randf_range(-4, 4), 0)`,
T`enum State { IDLE, RUN, JUMP }`,
T`button.pressed.connect(_on_button_pressed)`,
T`position = position.lerp(target, 10.0 * delta)`,
T`if not is_instance_valid(target):
    return`,
  ]},
};
