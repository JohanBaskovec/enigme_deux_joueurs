// The old safe (real time, connected phones only): the solver turns a
// combination dial without hearing a thing; the guide has the stethoscope and
// watches the sound of the tumblers live. A right number goes click-click, the
// false ones only thud, and each tumbler only speaks while the dial turns its
// way (which only the guide knows). The solver's phone owns the dial and
// streams every step to the guide.
import { h, s, shake, pulse } from '../ui.js';
import { note } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { range } from '../rng.js';

const SIZE = 40; // numbers on the dial
const STEP = 360 / SIZE;

const T = {
  en: {
    solver: (n) => `Turn the dial and set ${n} numbers. You can't hear the tumblers: your partner has the stethoscope and tells you which way to turn and when to stop. The last turn before setting a number must be the right way. A wrong number makes every tumbler fall back.`,
    guide: (n) => `You have the stethoscope. As your partner turns the dial, watch the sound: a right number goes click-click, the false ones only thud. Each tumbler only speaks while the dial turns its way. ${n} numbers to find.`,
    needsLink: 'This room happens in real time: it needs the two phones connected.',
    reconnect: 'Reconnect the phones',
    cw: 'clockwise', ccw: 'anticlockwise',
    set: '✓ Set this number',
    setOk: (k, n) => `Clack! Number ${k} of ${n} is set.`,
    reset: 'Clunk… every tumbler falls back. Start again from the first number.',
    turnHint: 'Drag the dial, or hold the arrows.',
    tumblers: 'Tumblers',
    steth: 'The stethoscope',
    now: (k, n, way) => `Tumbler ${k} of ${n}: it only speaks while the dial turns ${way}.`,
    order: 'Which way each tumbler listens:',
    legend: 'The strip is the dial around the notch it\'s on now (▼): on the left, the notches it has just passed, on the right, the ones coming up. Each notch keeps what you heard there: two spikes = the right number, one tall spike = a false one, a dot = not heard yet (the dial has to turn the tumbler\'s way).',
    overshoot: 'Went past it? Count the notches from ▼ back to the two spikes: your partner turns back a little further than that, then forward onto it. The last turn before setting a number must be the tumbler\'s way.',
    passed: 'already passed', ahead: 'coming up',
    cwShort: 'clockwise', ccwShort: 'anticlockwise',
    waiting: 'Waiting for your partner to touch the dial…',
    opened: 'The door swings open!',
  },
  fr: {
    solver: (n) => `Tourne le cadran et fixe ${n} chiffres. Tu n'entends pas les gorges : ton partenaire a le stéthoscope, il te dit dans quel sens tourner et quand t'arrêter. Le dernier mouvement avant de fixer un chiffre doit être dans le bon sens. Un mauvais chiffre fait retomber toutes les gorges.`,
    guide: (n) => `Tu as le stéthoscope. Pendant que ton partenaire tourne le cadran, regarde le son : un bon chiffre fait clic-clic, les faux ne font qu'un bruit sourd. Chaque gorge ne parle que si le cadran tourne dans son sens. ${n} chiffres à trouver.`,
    needsLink: 'Cette salle se joue en temps réel : il faut que les deux téléphones soient connectés.',
    reconnect: 'Reconnecter les téléphones',
    cw: 'dans le sens horaire', ccw: 'dans le sens antihoraire',
    set: '✓ Fixer ce chiffre',
    setOk: (k, n) => `Clac ! Le chiffre ${k} sur ${n} est fixé.`,
    reset: 'Clonk… toutes les gorges retombent. On recommence au premier chiffre.',
    turnHint: 'Fais glisser le cadran, ou reste appuyé sur les flèches.',
    tumblers: 'Gorges',
    steth: 'Le stéthoscope',
    now: (k, n, way) => `Gorge ${k} sur ${n} : elle ne parle que si le cadran tourne ${way}.`,
    order: 'Le sens de chaque gorge :',
    legend: 'La bande, c\'est le cadran autour du cran où il est (▼) : à gauche, les crans qu\'il vient de passer, à droite, ceux qui arrivent. Chaque cran garde ce que tu y as entendu : deux pics = le bon chiffre, un seul grand pic = un faux, un point = pas encore entendu (le cadran doit tourner dans le sens de la gorge).',
    overshoot: 'Dépassé ? Compte les crans entre ▼ et les deux pics : ton partenaire revient un peu plus loin en arrière, puis avance jusqu\'au bon cran. Le dernier mouvement avant de fixer un chiffre doit être dans le sens de la gorge.',
    passed: 'déjà passés', ahead: 'à venir',
    cwShort: 'horaire', ccwShort: 'antihoraire',
    waiting: 'En attente : ton partenaire n\'a pas encore touché le cadran…',
    opened: 'La porte s\'ouvre !',
  },
};

const dist = (a, b) => {
  const x = Math.abs(a - b) % SIZE;
  return Math.min(x, SIZE - x);
};

function generate(rng, level) {
  const count = [3, 3, 4][level];
  const nDecoys = [2, 2, 3][level];
  for (;;) {
    const gates = range(count).map(() => rng.int(0, SIZE - 1));
    if (gates.some((g, i) => i && dist(g, gates[i - 1]) < 5)) continue;
    const dirs = range(count).map(() => (rng.chance(0.5) ? 1 : -1));
    if (dirs.every((x) => x === dirs[0])) dirs[rng.int(0, count - 1)] *= -1;
    const decoys = gates.map((g) => {
      const out = [];
      for (let tries = 0; tries < 200 && out.length < nDecoys; tries++) {
        const c = rng.int(0, SIZE - 1);
        if (dist(c, g) >= 4 && out.every((o) => dist(o, c) >= 3)) out.push(c);
      }
      return out;
    });
    if (decoys.some((x) => x.length < nDecoys)) continue;
    const start = rng.int(0, SIZE - 1);
    if (dist(start, gates[0]) < 6) continue;
    return { gates, dirs, decoys, start };
  }
}

/** What the stethoscope hears when tumbler t is under number v, turning dir (+1 ↻, -1 ↺). */
export function hear(d, t, v, dir) {
  if (t >= d.gates.length || dir !== d.dirs[t]) return 'quiet';
  const g = dist(v, d.gates[t]);
  if (g === 0) return 'gate';
  if (g === 1) return 'near';
  const k = Math.min(...d.decoys[t].map((c) => dist(c, v)));
  if (k === 0) return 'thud';
  if (g === 2 || k === 1) return 'faint';
  return 'turn';
}

const way = (L, dir) => (dir > 0 ? `↻ ${L.cw}` : `↺ ${L.ccw}`);

function answer(d) {
  return d.gates.map((n, i) => ({ n, dir: d.dirs[i] }));
}

function check(d, list) {
  return Array.isArray(list) && list.length === d.gates.length
    && list.every((x, i) => x && x.n === d.gates[i] && x.dir === d.dirs[i]);
}

/** The dial face: numbers clockwise, the one under the top marker is the current one. */
function dialFace() {
  const face = s('g', { class: 'safe-face' },
    s('circle', { r: 52, class: 'safe-rim' }),
    s('circle', { r: 46, class: 'safe-plate' }));
  range(SIZE).forEach((k) => {
    const a = (k * STEP * Math.PI) / 180;
    const long = k % 5 === 0;
    const r1 = long ? 38.5 : 41;
    face.append(s('line', { x1: Math.sin(a) * r1, y1: -Math.cos(a) * r1, x2: Math.sin(a) * 45, y2: -Math.cos(a) * 45, class: long ? 'safe-tick long' : 'safe-tick' }));
    if (long) {
      face.append(s('text', { x: Math.sin(a) * 31, y: -Math.cos(a) * 31 + 2.6, class: 'safe-num', 'text-anchor': 'middle',
        transform: `rotate(${k * STEP} ${Math.sin(a) * 31} ${-Math.cos(a) * 31})` }, String(k)));
    }
  });
  face.append(s('circle', { r: 14, class: 'safe-knob' }), s('circle', { r: 9, class: 'safe-knob-in' }));
  return face;
}

export default {
  id: 'safe',
  name: 'The old safe',
  realtime: true,
  flavor: [
    { en: ['The Study', 'Behind the portrait, an old safe with a brass dial. The house key must be inside.'],
      fr: ['Le Bureau', 'Derrière le portrait, un vieux coffre-fort au cadran de laiton. La clé de la maison doit être dedans.'] },
    { en: ['The Vault', 'A heavy round door, a dial worn smooth by years of fingers, and a stethoscope hanging on a nail.'],
      fr: ['La Chambre forte', 'Une lourde porte ronde, un cadran poli par des années de doigts, et un stéthoscope pendu à un clou.'] },
    { en: ['The Captain\'s Cabin', 'The captain\'s strongbox is bolted to the floor. Its dial creaks when you turn it.'],
      fr: ['La Cabine du capitaine', 'Le coffre du capitaine est vissé au plancher. Son cadran grince quand on le tourne.'] },
  ],
  generate,
  answer,
  answerText: (d) => d.gates.map((n, i) => `${d.dirs[i] > 0 ? '↻' : '↺'} ${n}`).join(' · '),
  check,
  solverHint: (d) => tr(T).solver(d.gates.length),
  guideHint: (d) => tr(T).guide(d.gates.length),

  renderSolver(d, ctx) {
    const L = tr(T);
    const link = ctx.link;
    let turn = 0; // whole steps turned, clockwise positive (the dial never jumps back round)
    let t = 0; // tumbler being worked on
    let lastDir = 0;
    let done = false;
    const value = () => (((d.start - turn) % SIZE) + SIZE) % SIZE;
    const face = dialFace();
    const svg = s('svg', { viewBox: '-60 -64 120 124', class: 'safe-dial', role: 'img' },
      face, s('path', { d: 'M -4 -62 L 4 -62 L 0 -54 Z', class: 'safe-marker' }));
    const num = h('div', { class: 'safe-value' });
    const dots = h('div', { class: 'safe-dots', 'aria-label': L.tumblers });
    const status = h('p', { class: 'safe-status' }, '');
    const send = (ev = null, step = false) => link && link.send({ v: value(), dir: lastDir, t, ev, step });
    const paint = () => {
      face.style.transform = `rotate(${(turn - d.start) * STEP}deg)`;
      num.textContent = String(value()).padStart(2, '0');
      dots.replaceChildren(...d.gates.map((_, i) => h('span', { class: `safe-dot${i < t ? ' on' : ''}${i === t ? ' cur' : ''}` })));
    };
    const step = (dir) => {
      if (done) return;
      turn += dir;
      lastDir = dir;
      paint();
      send(null, true);
    };
    const setNumber = () => {
      if (done) return;
      audio.unlock();
      if (lastDir === d.dirs[t] && value() === d.gates[t]) {
        t++;
        audio.chime(520 + t * 90);
        status.textContent = L.setOk(t, d.gates.length);
        pulse(dots);
        if (t === d.gates.length) {
          done = true;
          paint();
          status.textContent = L.opened;
          send('win');
          setTimeout(() => ctx.solve(), 500);
          return;
        }
        lastDir = 0; // the next tumbler only listens once the dial moves again
        paint();
        send('set');
      } else {
        t = 0;
        lastDir = 0;
        audio.fail();
        ctx.mistake();
        shake(svg);
        status.textContent = L.reset;
        paint();
        send('reset');
      }
    };

    // Dragging the dial round.
    let grab = null;
    const angleOf = (e) => {
      const r = svg.getBoundingClientRect();
      return (Math.atan2(e.clientY - (r.top + r.height * 0.516), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI;
    };
    svg.addEventListener('pointerdown', (e) => {
      audio.unlock();
      grab = { a: angleOf(e), acc: 0 };
      svg.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    svg.addEventListener('pointermove', (e) => {
      if (!grab) return;
      const a = angleOf(e);
      let delta = a - grab.a;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      grab.a = a;
      grab.acc += delta;
      while (grab.acc >= STEP) {
        grab.acc -= STEP;
        step(1);
      }
      while (grab.acc <= -STEP) {
        grab.acc += STEP;
        step(-1);
      }
    });
    const release = () => { grab = null; };
    svg.addEventListener('pointerup', release);
    svg.addEventListener('pointercancel', release);

    // Arrow buttons: tap for one notch, hold to keep turning.
    let hold = null;
    const stopHold = () => {
      clearTimeout(hold);
      clearInterval(hold);
      hold = null;
    };
    const arrow = (dir, label) => {
      const b = h('button', { class: 'btn safe-turn', 'aria-label': way(L, dir) }, h('span', {}, label), h('small', {}, dir > 0 ? L.cwShort : L.ccwShort));
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        audio.unlock();
        stopHold();
        step(dir);
        hold = setTimeout(() => { hold = setInterval(() => step(dir), 110); }, 380);
      });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, stopHold);
      b.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          step(dir);
        }
      });
      return b;
    };
    ctx.onCleanup(stopHold);
    const onKey = (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') step(1);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') step(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    ctx.onCleanup(() => window.removeEventListener('keydown', onKey));

    const offline = h('div', { class: 'note needs-link' }, h('p', {}, L.needsLink),
      ctx.reconnect && h('button', { class: 'btn primary', onclick: ctx.reconnect }, L.reconnect));
    const refresh = () => {
      offline.hidden = !!(link && link.connected());
      if (link && link.connected()) send();
    };
    refresh();
    if (link) ctx.onCleanup(link.onStatus(refresh));
    paint();
    setTimeout(() => send(), 0);
    return h('div', { class: 'puzzle safe' }, offline, dots, svg, num,
      h('div', { class: 'safe-controls' }, arrow(-1, '↺'), h('button', { class: 'btn primary', onclick: setNumber }, L.set), arrow(1, '↻')),
      h('p', { class: 'small center' }, L.turnHint), status);
  },

  renderGuide(d, ctx) {
    const L = tr(T);
    const link = ctx.link;
    // The strip: the notches around the dial's current one, oriented so the
    // current tumbler's way runs left to right, each with what was heard there.
    const W = 15;
    const C = 12;
    const MID = (W - 1) / 2;
    let heard = {}; // notch → sound, for the current tumbler
    let v = d.start;
    let fresh = false;
    const tape = s('svg', { viewBox: `0 0 ${W * C} 74`, class: 'safe-scope' });
    const draw = () => {
      const dirT = d.dirs[Math.min(t, d.dirs.length - 1)];
      const kids = [
        s('rect', { x: MID * C, y: 0, width: C, height: 74, class: 'safe-now-col' }),
        s('line', { x1: 0, y1: 40, x2: W * C, y2: 40, class: 'safe-axis' }),
        s('path', { d: `M${MID * C + 2} 3 L${MID * C + C - 2} 3 L${MID * C + C / 2} 10 Z`, class: 'safe-pointer' }),
      ];
      for (let i = 0; i < W; i++) {
        const o = i - MID;
        const notch = ((v - o * dirT) % SIZE + SIZE) % SIZE;
        const x = i * C + C / 2;
        const snd = heard[notch];
        const bar = (bx, hgt) => kids.push(s('rect', { x: bx - 1.3, y: 40 - hgt, width: 2.6, height: hgt * 2, rx: 1.2, class: `safe-bar ${snd}` }));
        if (!snd) kids.push(s('circle', { cx: x, cy: 40, r: 0.9, class: 'safe-unheard' }));
        else if (snd === 'gate') { bar(x - 2.3, 24); bar(x + 2.3, 24); }
        else if (snd === 'thud') bar(x, 22);
        else if (snd === 'near') bar(x, 10);
        else if (snd === 'faint') bar(x, 5);
        else bar(x, 1.6);
      }
      tape.replaceChildren(...kids);
      tape.classList.toggle('fresh', fresh);
      fresh = false;
    };
    let started = false;
    const strip = h('div', { class: 'safe-strip' }, tape,
      h('div', { class: 'safe-strip-legend' }, h('span', {}, `← ${L.passed}`), h('span', {}, `${L.ahead} →`)));

    let t = 0;
    const now = h('p', { class: 'safe-now' });
    const order = h('p', { class: 'safe-order' });
    const paint = () => {
      if (t >= d.gates.length) {
        now.textContent = L.opened;
      } else now.textContent = L.now(t + 1, d.gates.length, way(L, d.dirs[t]));
      order.replaceChildren(L.order, ' ', ...d.dirs.flatMap((dir, i) => [
        h('span', { class: `safe-way${i === t ? ' cur' : ''}${i < t ? ' done' : ''}` }, `${i + 1} ${dir > 0 ? `↻ ${L.cwShort}` : `↺ ${L.ccwShort}`}`), ' ']));
    };
    paint();
    draw();
    const status = h('p', { class: 'small safe-status' }, link && link.connected() ? L.waiting : L.needsLink);
    if (link) {
      ctx.onCleanup(link.on((m) => {
        if (typeof m.t === 'number' && m.t !== t) {
          t = m.t;
          heard = {}; // a new tumbler: nothing heard yet
          paint();
        }
        if (m.ev === 'reset') heard = {};
        if (typeof m.v === 'number') v = m.v;
        if (m.step) {
          if (!started) status.textContent = '';
          started = true;
          const snd = hear(d, m.t, m.v, m.dir);
          if (snd !== 'quiet') {
            heard[m.v] = snd;
            fresh = snd === 'gate' || snd === 'thud';
          }
        }
        draw();
        if (m.ev === 'set') status.textContent = L.setOk(m.t, d.gates.length);
        else if (m.ev === 'reset') {
          status.textContent = L.reset;
          audio.fail();
        } else if (m.ev === 'win') status.textContent = L.opened;
      }));
      ctx.onCleanup(link.onStatus(() => { status.textContent = link.connected() ? '' : L.needsLink; }));
    }
    return note(h('h3', {}, L.steth), now, strip, status, order, h('p', { class: 'small' }, L.legend), h('p', { class: 'small' }, L.overshoot));
  },
};
