# Echo House 🏮 · La Maison aux Échos

*Available in English and French · Disponible en anglais et en français.*

A cozy, cooperative puzzle / escape game for **two players, each on their own phone**.
You never look at each other's screen. Every room splits the information between you,
so you can only get out by talking.

- **No server, no account.** One player starts a game and reads out a short code
  (e.g. `FERN-527`); the other joins with it. The whole house is generated from that
  code, identically on both phones, and each phone only shows its own half.
- **Randomly generated, always solvable.** Every code builds a different house from
  29 kinds of puzzle (11 of them for connected phones), each with its own procedural generator and difficulty ramp.
- **Chill, or against the clock: your choice.** When creating a game, pick a time limit:
  *No limit*, *Relaxed* (6 min per room), *Standard* (4) or *Tight* (3), and how many
  mistakes are allowed for the whole house (unlimited, or 0 to 5). A mistake is a wrong
  answer, a hop onto an unsafe stone, a ghost catching the lantern, a wrong number on the
  safe, a wrong release of the twin pans, a wrong throw of the lever panels, the stylus
  slipping into a crack, a parcel down the wrong chute or a firefly of the wrong colour;
  bumping into walls, a stone sinking under you or a wrong chime in the duet are free. Connected phones share one pool; otherwise each phone counts its own.
  There's never a hard game over: if the clock or the lives run out you can keep playing
  without them. There's also a skip button if you're stuck.
- **English and French.** Each phone picks its own language (auto-detected, with an
  EN | FR switch on the title screen and in the menu). The two players can even use
  different languages in the same game.

## Connected play (same Wi-Fi or hotspot)

Choose **Create & connect the phones** on the first phone, then **Join a game → Scan the
other phone's code** on the second. Phone B scans A's QR code, A scans B's reply, and the
phones are linked: no internet, no server, no account. From then on:

- rooms follow each other on both phones (no door signs to match), and either phone can
  skip a room for both;
- the two timers stay in step;
- **real-time rooms** join the house: *The night watch*, where one player drives a lantern
  through a dark maze and the other watches it live, dodging patrolling ghosts; and *The old
  safe*, where one player turns the dial and the other watches the stethoscope for the click;
- four rooms are **rebuilt for two connected phones** and replace their offline versions:
  *Twin pans* (the balance: each phone holds half the figurines and half the ledger, and
  both release the scale together), *Chime duet* (the wind chimes: each player owns some
  notes of the tune and you play it together, in time), *Sinking stones* (the stepping
  stones: every stone sinks a few seconds after you land, and only the guide sees the
  countdown) and *Twin lever panels* (the levers: each phone has half the levers and both
  must hold their key to throw the switch);
- five more rooms only exist for connected phones: *The etching board* (one phone turns the
  left–right knob, the other the up–down knob of a drawing toy), *The sorting office*
  (parcels on a conveyor belt, sorting rules and the chute lever on the other phone),
  *The shadow theatre* (turn cut-out plates while your partner watches the shadow), *The twin
  keepers* (each phone moves its own keeper; doors only open while someone stands on a
  plate) and *Firefly night* (call out the squares where fireflies glow, before they fade);
- starting another game from a connected phone builds it on both at once.

How it works: the two QR codes carry a compact WebRTC offer and answer (about 150
characters each). The phones then talk directly over the local network through a WebRTC
data channel (no STUN/TURN servers configured, so nothing leaves the network). If the
connection drops (a reload, a locked phone), the game falls back to the door signs, and
**⋯ → Reconnect the phones** pairs them again without losing progress.

No camera? Every code can also travel as text: tap **Can't scan? Use text instead** under a
QR code to copy it (send it by message, for instance), and paste it on the other side under
**Paste the code as text instead**. Where there's no camera or it isn't allowed, the paste
box opens on its own.

Notes: the camera only works on an **HTTPS** page (GitHub Pages is fine; `localhost` too),
so a phone opening a laptop's `http://192.168…` address can't scan (text codes still
work). Some public or guest Wi-Fi networks block devices from talking to each other; a
phone's hotspot works.

### Testing on one computer

Open the game in two windows or tabs of the same browser (each tab keeps its own saved
game, so they don't overwrite each other) and pair them with the text codes: copy the first
code from one window and paste it in the other. Tabs of one browser find each other through
the browser itself (a `BroadcastChannel`), so they connect at once, without the reply code
and without depending on the browser's WebRTC or privacy settings. Two different browsers
(or two separate browser profiles) connect over WebRTC, like phones do.
For a local copy, `python3 -m http.server` in the repo and `http://localhost:8000` both work.

## How a game works

1. Phone A: **New game** → choose a length (5, 8 or 12 rooms), a time limit and the mistakes allowed →
   **Create the house** → read the code aloud
   (or send it as a link) → pick a lantern (🌙 Moon or ☀️ Sun).
2. Phone B: **Join a game** → type the code → pick the other lantern.
3. In the lobby, check that both phones show the same three signs (this catches typos
   and version mismatches).
4. In each room one player **works the mechanism** and the other **holds the notes**.
   Roles alternate every room.
5. When the mechanism opens, a sign glows on the door. The solver tells their partner,
   who taps the matching sign to follow. Both phones stay in step without any network.

Progress is saved on each phone, so reloading or locking the screen is fine.

The code also carries the settings: its number encodes the length, the time limit and the
mistakes allowed (number mod 84),
so the joining phone picks them up automatically. Each phone runs its own countdown
from the moment you enter the house; they stay within a few seconds of each other.

### Languages

The generated house is pure data; all text is written at display time, so the
interface language never changes the house. The one exception is the grid cipher's
secret word, which is a real word in the **house's** language. That language comes from
the code word: French games get French code words (`LUNE-527`), English games English
ones (`FERN-527`), so both phones always agree. A new game uses the creator's language.
Codes can be typed with or without accents. Add `?lang=fr` or `?lang=en` to the URL to
force a language.

## The puzzles

| Puzzle | Mechanism (solver) | Notes (guide) |
| --- | --- | --- |
| Glyph door | Procedurally drawn glyphs + keypad | Glyph → digit table |
| Dark maze | Moves through a grid, walls invisible | The wall map and the exit |
| Constellation | A sky full of stars to tap | The constellation's shape and position (turned on hard rooms) |
| Mechanism manual | A machine: casing color, lamps, knob, serial; dials | Rulebook: "if… otherwise…" for each dial |
| Lever wiring | Which lamps must glow; the levers | Which lamps each lever flips (unique XOR solution) |
| Grid cipher | Color × shape letter grid whose key is partly worn off (?); types the word | The word written as colored shapes. Work out which worn row/column is which: only one reading is a real word |
| Wind chimes | Five jumbled chimes, found by ear | The tune as dots on a staff |
| Treasure map | Map with landmarks and named edges (Sea, Mountains…) | Walking directions |
| Split clues | Half the clues to a safe code + keypad | The other half (only unique together) |
| Tea clocks | A wall of clocks + a clock to set | Which clock to start from and how much time to add/take away |
| The balance | A scale, a parcel of known weight, figurines to put on the pan | A ledger of weights, some only given relative to others |
| The bookshelf | Colored books with symbols on their spines, to swap into order | Logic clues ("the red book is somewhere left of the ★ book"…), one solution |
| Cardan grille | A grid of letters; types the hidden word | The holes of a stencil card (given turned on hard rooms) |
| Stepping stones | A pond of numbered, colored stones to hop across | The rule for safe stones ("even, but never blue; a frog makes any stone safe") |
| Folded paper | A folded paper with holes punched through it; a blank sheet to punch | How it was folded (1 to 3 folds) |
| The lighthouse | A lamp flashing a word in short and long flashes | The lighthouse's code book (different in every house) |
| The waterworks | Valves, and which outlets need water / must stay dry | The map of the pipes under the floor |
| The crystal beam | A beam of light and a few mirrors to place | Where the hidden crystals are |
| The night watch *(connected only, real time)* | A direction pad in total darkness | The maze, the lantern and the ghosts, live |
| The old safe *(connected only, real time)* | A combination dial, but no sound | The stethoscope: a live trace where the right number goes click-click, and which way each tumbler turns |
| Twin pans *(connected, replaces the balance)* | Half the figurines, half the ledger, the release lever | The other half of the figurines and of the ledger; both see the pans live |
| Chime duet *(connected, replaces the wind chimes)* | Some of the chimes, and the tune on a staff | The other chimes, and who plays each note; wait too long and the tune fades |
| Sinking stones *(connected, replaces the stepping stones)* | The pond of numbered, colored stones | The rule, and a live view where each stone counts down before it sinks |
| The etching board *(connected only)* | The left–right knob, and the dots to join in order | The up–down knob, and the cracks in the glass to avoid |
| The sorting office *(connected only)* | Parcels on a belt: colour, stamp, weight | The sorting rules and the chute lever |
| The shadow theatre *(connected only)* | Cut-out plates to turn a quarter turn at a time | The shadow they cast together, live, and the outline to fill |
| The twin keepers *(connected only)* | The fox, and a castle of coloured doors and plates | The owl, same castle: each player moves their own keeper |
| Firefly night *(connected only)* | A dark meadow to tap, and the colours the jar needs | The fireflies glowing, live, and their colours |
| Twin lever panels *(connected, replaces the levers)* | Half the levers, which lamps must glow, the wiring of the partner's levers, a key | The other half of the levers, the wiring of the solver's levers, the second key |

Difficulty rises through the house (bigger mazes, longer codes, more rules, turned charts…).

## Running it

It's a static site: plain HTML, CSS and JavaScript modules, no build step. Two small
libraries are vendored in `js/vendor/` (QR code drawing and reading, see its README).

```bash
npm start          # python3 -m http.server 8000, then open http://localhost:8000
```

To play on two phones, host it anywhere static. The included workflow deploys to
**GitHub Pages** on every push to `main`. Enable it once in the repo settings:
*Settings → Pages → Build and deployment → Source: GitHub Actions*.

### Developer gallery

Open `index.html?dev` to see both halves of any puzzle side by side, at any level and
seed, with the answer.

### Tests

```bash
npm test
```

Also checks the WebRTC offer/answer packing used by the QR codes. Generates hundreds of puzzles of every type and level and checks that each one is
solvable, that puzzles that must have a unique answer do (levers, split clues), that
glyphs are clearly distinct, that the same code always builds the same house (whatever
the interface language), and that every text exists in both languages.

## Adding a puzzle

Create `js/puzzles/<name>.js` exporting an object with:

- `id`, `name`, `flavor`: a list of `{ en: [roomName, text], fr: [roomName, text] }`
- `generate(rng, level, houseLang)` → plain JSON data, no sentences (`houseLang` is only
  needed if the puzzle uses real words). Use **only** the seeded `rng` (never
  `Math.random`), and avoid `Math.sin`/`cos`/… when making decisions, so both phones
  generate exactly the same thing.
- `answer(data)` and `check(data, answer)` (used by the tests)
- `solverHint(data)`, `guideHint(data)`
- all text in a `T = { en: {...}, fr: {...} }` table read with `tr(T)` from
  `js/i18n.js` (which also has shared helpers like `colorName`, `shapeName`, `signName`)
- `renderSolver(data, ctx)` and `renderGuide(data, ctx)` → DOM elements. Call
  `ctx.solve()` when the solver succeeds; `ctx.toast(msg)` for feedback.

Then add it to `js/puzzles/index.js`.

Real-time puzzles set `realtime: true`: they only appear in connected houses (add
`replaces: '<id>'` to take the place of an offline puzzle there) and receive
`ctx.link` (`send(data)`, `on(fn)`, `connected()`, `onStatus(fn)`) to stream state between
the phones (let one phone, usually the solver's, run the simulation). If your change alters generation, bump `VERSION`
in `js/game.js`.
