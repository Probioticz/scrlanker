export const CHEATSHEET = `FRACTCH essentials:
- Scripts: \`when flag { ... }\`, \`when clicked\`, \`when key space\`, \`when clone\`, \`when broadcast Name\`, \`def @Name(a, b) { ... }\`, \`script { ... }\`.
- Variables: \`var score = 0;\`, \`score = 0;\`, \`score += 1;\`, \`score -= 1;\`, \`local temp = 10;\`, \`vars["Fancy Name"] = 1;\`.
- Lists: \`var items = [];\`, \`append(items, v);\`, \`delete(items, i);\`, \`insert(items, i, v);\`, \`replace(items, i, v);\`, \`clear(items);\`, \`item(items, i)\`, \`items.length\`, \`hasItem(items, v)\`, \`for item in items { ... }\`.
- Control: \`if c { } else if c2 { } else { }\`, \`forever { }\`, \`repeat n { }\`, \`until c { }\`, \`while c { }\`, \`for i in n { }\`, \`wait 1;\`, \`waitUntil c;\`, \`stop all;\`, \`return;\`, \`broadcast Name;\`, \`broadcastWait Name;\`.
- Motion and looks: \`move 10;\`, \`turn 15;\`, \`gotoXY 0, 0;\`, \`glideXY 1, 100, 50;\`, \`point 90;\`, \`pointTowards "Sprite2";\`, \`say "hi";\`, \`say "hi" for 2;\`, \`think "hmm";\`, \`costume "walk";\`, \`nextCostume;\`, \`show;\`, \`hide;\`, \`setSize 150;\`, \`setEffect ghost to 50;\`, \`clone;\`, \`deleteClone;\`.
- Sensing and operators: \`xPosition()\`, \`yPosition()\`, \`direction()\`, \`timer()\`, \`answer()\`, \`mouseX()\`, \`mouseY()\`, \`mouseDown()\`, \`keyPressed("space")\`, \`touching("Sprite2")\`, \`touchingMouse()\`, \`touchingEdge()\`, \`distanceTo("Sprite2")\`, \`ask "question";\`, \`random(1, 10)\`, \`round(n)\`, \`length(s)\`, \`contains(a, b)\`, \`s.letter(i)\`.
- Operators: \`+ - * / %\`, \`++\` for string join, \`&& || !\`, \`== != < > <= >=\`. \`true\` and \`false\` are values.
- Custom blocks: \`def @Jump(power) warp { ... }\` then \`@Jump(10);\`. Add \`returns=2\` for a boolean reporter.
- Extension blocks: \`extensionId.blockOpcode(ARG: value)\`. Use \`get_block_reference\` for exact names and arguments.
- Comments: \`// line\` and \`/* block */\` become Scratch comments.
- Strings: \`"double quoted"\` with escapes, or \`"""raw triple quoted"""\`. Empty input slot: \`null\`.
- Semicolons are optional. Regions group scripts into files: \`region "Enemies" { ... }\`.
- Costumes, sounds, sprite properties and extension registration are NOT in FRACTCH text. Use the asset, sprite and extension tools.`;

export const GUIDE = {
    basics: `Scripts are hats or hatless stacks. Every target's text can hold several scripts.

when flag {
  say "Hello!";
}

when clicked {
  nextCostume;
}

when key space {
  jump();
}

when broadcast StartGame {
  gotoXY 0, -120;
}

when clone {
  repeat 10 { move 5; wait 0.1; }
  deleteClone;
}

def @jump() warp {
  repeat 10 { changeY 10; }
  repeat 10 { changeY -10; }
}

script {
  setSize 100;
}

Hats: when flag, when clicked, when key space, when clone, when broadcast Name, when backdrop "name".
A \`def\` is a custom block. \`warp\` means run without screen refresh. A hatless \`script\` runs only when called.
Regions group whole scripts into named files: region "Enemies" { ... }. Do not nest regions.
Comments use // or /* ... */. A comment directly above a script or block attaches to it.`,

    variables: `Declare a variable in the target's text. On the Stage it is global; in a sprite it is local to that sprite.

var score = 0;
var playerName = "Cat";
var "Fancy Name" = "";

when flag {
  score = 0;
  score += 1;
  score -= 1;
  say score;
  vars["Fancy Name"] = "hello";
}

\`local x = 1;\` makes a script-local variable that other scripts cannot see.
Assigning to an undeclared name creates a variable, but declaring it is clearer.
A \`var\` line's value is the initial value when the code is applied. Leave the line unedited to keep the live value.`,

    lists: `Lists are declared like variables, with an array value. The list operations use function forms.

var inventory = ["sword", "potion"];
var scores = [];

when flag {
  clear(inventory);
  append(inventory, "sword");
  insert(inventory, 1, "shield");
  replace(inventory, 2, "potion");
  delete(inventory, 3);
  say item(inventory, 1);
  say inventory.length;
  say hasItem(inventory, "sword");
  say indexOf(inventory, "potion");
  for thing in inventory using index {
    say \`\${index}: \${thing}\`;
  }
}

\`for item in list { ... }\` iterates items. Add \`using index\` for a 1-based index.
\`item(list, i)\` and \`get(list, i)\` are the same. \`list.length\` is the item count.
The whole-list reporter is \`lists["name"]\`; the bare name in a list operation means the list.
A variable and a list may share a name because the syntax distinguishes them.`,

    control: `if score >= 10 && !sensing.mousedown() {
  say "You win!";
} else if score > 5 {
  say "Almost!";
} else {
  say "Keep going";
}

forever { move 1; }
repeat 10 { turn 15; }
until touching("Wall") { move 1; }
while score < 10 { score += 1; }
for i in 5 { say i; }
every 0.1 seconds { changeX 1; }
wait 1;
waitUntil timer() > 5;
stop all;
return;

switch keyPressed("space") {
  case true { jump(); }
  default { }
}

broadcast StartGame;
broadcastWait StartGame;

\`switch\` compiles to nested if/else blocks. Use \`fallthrough\` on a case when needed.
\`stop otherScriptsInSprite;\` stops the other scripts of the same sprite.
\`return;\` stops this script. \`return value;\` is for reporter custom blocks.`,

    motion_looks: `move 10;  turn 15;  turnLeft 15;  point 90;  pointTowards "Sprite2";
gotoXY 0, 0;  goto "Sprite2";  gotoMouse;  gotoRandom;
glideXY 1, 100, 50;  glide 1 to "Sprite2";  glide 1 to 100, 50;
setX 0;  setY 0;  changeX 10;  changeY 10;  setSize 150;  changeSize 10;
ifOnEdgeBounce;  setRotationStyle "left-right";  setDragMode "draggable";

say "hello";  say "hello" for 2;  think "hmm";  think "hmm" for 2;
costume "walk";  nextCostume;  backdrop "night";  backdropAndWait "night";  nextBackdrop;
show;  hide;  goFront;  goBack;  goForward 1;  goBackward 1;
setEffect ghost to 50;  changeEffect brightness by 25;  clearEffects;
setVolume 100;  changeVolume -10;  playSound "pop";  playSoundUntilDone "pop";  stopAllSounds;
penUp;  penDown;  penClear;  stamp;  setPenColor 0;  setPenSize 2;  changePenSize 1;
showVariable score;  hideVariable score;
clone;  clone "Sprite2";  deleteClone;`,

    sensing_operators: `Reporters with no inputs are calls: xPosition() yPosition() direction() size() volume()
costumeNumber() costumeName() backdropNumber() backdropName() answer() timer() loudness()
mouseX() mouseY() mouseDown() username() daysSince2000()
currentYear() currentMonth() currentDate() currentDayOfWeek() currentHour() currentMinute() currentSecond()

Menus: touching("Sprite2") touchingMouse() touchingEdge() distanceTo("Sprite2") distanceToMouse()
keyPressed("space") touchingColor(0) colorTouchingColor(0, 255)

Other sprite state: sprites["Player"].x, sprites["Player"].y, sprites["Player"].direction,
sprites["Player"].size, sprites["Player"].costumeNumber, sprites["Player"].vars["hp"].
The Stage is sprites["_stage_"]; use sprites["_stage_"].backdropNumber.

Operators: + - * / %, ++ for join, == != < > <= >=, && || !.
Functions: length(s) contains(a, b) random(a, b) round(n) abs(n) floor(n) ceiling(n) sqrt(n)
sin(n) cos(n) tan(n) asin(n) acos(n) atan(n) ln(n) log(n) exp(n) exp10(n) min(a, b) max(a, b) clamp(n, lo, hi).
pi() and newline() are constant blocks.
\`s.letter(i)\` is the letter-of-string reporter (1-based). \`s.length\` is the list length; use length(s) for strings.
\`++\` is join, \`+\` is numeric addition. Do not mix them up.`,

    custom_blocks: `def @Jump(power) warp {
  repeat 10 { changeY power; }
  repeat 10 { changeY -power; }
}

def @Health() returns=2 {
  return lives > 0;
}

when flag {
  @Jump(10);
  if @Health() { say "alive"; }
}

A \`def\` declares a custom block. \`warp\` runs it without screen refresh.
\`returns=2\` makes a boolean reporter; a round reporter is inferred from being used in an expression.
Attributes after the parameter list: quoted proccode, warp, returns=2, color="#hex", at x,y.
A parameter whose display name is not a clean identifier is written ident("Display Name").`,

    extensions: `Add an extension with the add_extension tool. Then use its blocks in FRACTCH text.

pen.penDown();
pen.setPenSize(SIZE: 4);
music.playNoteForBeats(NOTE: 60, BEATS: 0.5);

Generic call rules:
- The call name is the extension id, a dot, and the opcode with the extension prefix removed.
- Positional arguments follow the block's argument order.
- Keyed arguments (\`NAME: value\`) match argument names exactly.
- C-shaped extension blocks take braces after the call: ext.loop(N: 3) { ... }.
- Menus are plain strings: field EFFECT: "COLOR". Use get_block_reference for exact names and menus.
- Do not add \`use\` lines. The extension tool registers extensions and the project saves them when their blocks are used.`,

    assets: `Costumes, sounds and sprite properties are not part of FRACTCH text.

- add_costume_svg(target, name, svg) adds a vector costume or backdrop.
- add_costume_from_url(target, name, url) downloads a PNG, JPEG or SVG.
- add_tone_sound(target, name, frequency, duration, waveform, volume) generates a WAV tone.
- set_sprite_properties(target, {...}) changes x, y, direction, size, visible, rotationStyle, draggable, volume.
- create_sprite, rename_sprite, duplicate_sprite, delete_sprite manage sprites.
- set_variable and set_list create or update live values; declaring them in FRACTCH text is usually better.
- add_extension and list_extensions manage MistWarp's built-in extensions.

Generate simple SVG costumes directly when you need shapes. Use a viewBox and plain shapes, and avoid scripts or external URLs.`,

    gotchas: `- Read a target before writing it. Write tools require a revision from read_target_scripts.
- If the project changed, the write is refused. Re-read and retry.
- If a target has \`locked script "id";\` lines, keep them. Those scripts cannot be represented as text.
- Do not invent block names. Use get_block_reference or get_fractch_guide when unsure.
- Do not put extension registration in the text; use add_extension.
- Do not put costumes, sounds or sprite properties in the text; use the asset and sprite tools.
- \`++\` joins strings; \`+\` adds numbers. \`==\` compares case-insensitively in Scratch.
- \`null\` is an empty input slot. Use \`""\` for empty text.
- A variable and a list may share a name. List operations use the function form.
- Do not write JavaScript. This agent edits the project through FRACTCH and MistWarp's VM only.
- Never put the NVIDIA API key in the project, a variable, a comment or a chat message.`
};

export const guideSection = section => {
    const key = String(section || '').trim().toLowerCase();
    if (!key || key === 'all') {
        return Object.entries(GUIDE).map(([name, text]) => `## ${name}\n\n${text}`).join('\n\n');
    }
    if (GUIDE[key]) return GUIDE[key];
    return {
        error: `Unknown section "${section}".`,
        sections: Object.keys(GUIDE)
    };
};
