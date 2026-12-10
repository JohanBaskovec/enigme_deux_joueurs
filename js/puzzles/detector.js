// The metal detector (real time): old coins are buried on the beach, among
// bottle caps and tin cans. The solver sweeps the detector over the sand and
// digs; the guide wears the headphones: a signal meter (and beeps) that gets
// stronger near metal, ringing high for a coin and buzzing low for junk.
import { h, s, shake } from '../ui.js';
import { note } from '../widgets.js';
import * as audio from '../audio.js';
import { tr } from '../i18n.js';
import { needsLink, sendTo, listen } from './live.js';

const W = 100;
const H = 130;
const RANGE = 22; // how far the detector picks things up
const DIG = 5; // how close a dig must be

const T = {
  en: {
    solver: (n) => `${n} old coins are buried on this beach, along with plenty of junk. Sweep the detector over the sand (drag it) and dig where your partner tells you: they have the headphones. Digging up junk costs a mistake.`,
    guide: (n) => `You wear the detector's headphones. Your partner sweeps the beach; the closer they are to metal, the stronger the signal. A coin rings high and clear, junk buzzes low. Guide them to the ${n} coins, and tell them when to dig.`,
    dig: 'Dig here ⛏️',
    sand: 'Just sand.',
    coin: 'A gold coin! 🪙',
    junk: 'A rusty bottle cap… That was junk.',
    found: (k, n) => `Coins found: ${k} / ${n}`,
    done: 'Every coin found!',
    signal: 'Signal',
    ring: 'Ting… ting… high and clear: a coin!',
    buzz: 'Bzzz… low and rough: junk.',
    quiet: 'Silence. Nothing near.',
    sound: (on) => `🔊 Beeps: ${on ? 'on' : 'off'}`,
    solverNote: 'Drag your finger on the beach to move the detector. The dotted line shows where you have already swept.',
    guideNote: 'The needle and the beeps get stronger as the detector gets closer. Say "warmer", "colder"… and "dig!"',
  },
  fr: {
    solver: (n) => `${n} vieilles pièces sont enterrées sur cette plage, avec plein de bric-à-brac. Promène le détecteur sur le sable (fais-le glisser) et creuse là où ton partenaire te le dit : c'est lui qui a le casque. Déterrer un déchet coûte une vie.`,
    guide: (n) => `Tu portes le casque du détecteur. Ton partenaire balaie la plage ; plus il s'approche d'un métal, plus le signal est fort. Une pièce sonne aigu et clair, un déchet grésille grave. Guide-le jusqu'aux ${n} pièces, et dis-lui quand creuser.`,
    dig: 'Creuser ici ⛏️',
    sand: 'Rien que du sable.',
    coin: 'Une pièce d\'or ! 🪙',
    junk: 'Une capsule rouillée… C\'était un déchet.',
    found: (k, n) => `Pièces trouvées : ${k} / ${n}`,
    done: 'Toutes les pièces sont trouvées !',
    signal: 'Signal',
    ring: 'Ting… ting… aigu et clair : une pièce !',
    buzz: 'Bzzz… grave et râpeux : un déchet.',
    quiet: 'Silence. Rien près d\'ici.',
    sound: (on) => `🔊 Bips : ${on ? 'oui' : 'non'}`,
    solverNote: 'Fais glisser ton doigt sur la plage pour déplacer le détecteur. Les pointillés montrent où tu es déjà passé.',
    guideNote: 'L\'aiguille et les bips se renforcent quand le détecteur s\'approche. Dis « chaud », « froid »… et « creuse ! »',
  },
};

const LEVELS = [{ coins: 2, junk: 3 }, { coins: 3, junk: 5 }, { coins: 4, junk: 7 }];
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;

function generate(rng, level) {
  const cfg = LEVELS[level];
  for (;;) {
    const items = [];
    let tries = 0;
    while (items.length < cfg.coins + cfg.junk && tries++ < 600) {
      const p = [rng.int(8, W - 8), rng.int(26, H - 8)];
      if (items.some((q) => d2(q, p) < 16 * 16)) continue;
      items.push(p);
    }
    if (items.length < cfg.coins + cfg.junk) continue;
    const order = rng.shuffle(items);
    const shells = [];
    for (let k = 0; k < 12; k++) shells.push([rng.int(4, W - 4), rng.int(24, H - 4), rng.int(0, 2)]);
    return { coins: order.slice(0, cfg.coins), junk: order.slice(cfg.coins), shells };
  }
}

const answer = (d) => d.coins.map((c) => [...c]);
const check = (d, v) => Array.isArray(v) && v.join() === answer(d).join();

/** What the headphones hear at p: the strongest nearby item that's still buried. */
export function signal(d, p, gone = []) {
  let best = { strength: 0, kind: null };
  const consider = (q, kind, key) => {
    if (gone.includes(key)) return;
    const strength = Math.max(0, 1 - Math.sqrt(d2(p, q)) / RANGE);
    if (strength > best.strength) best = { strength, kind };
  };
  d.coins.forEach((q, i) => consider(q, 'coin', `c${i}`));
  d.junk.forEach((q, i) => consider(q, 'junk', `j${i}`));
  return best;
}

let ac = null;
function beep(kind) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = ac || new AC();
  if (ac.state === 'suspended') ac.resume();
  const t = ac.currentTime;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = kind === 'coin' ? 'sine' : 'square';
  o.frequency.value = kind === 'coin' ? 1500 : 220;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(kind === 'coin' ? 0.18 : 0.06, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + 0.15);
}

export default {
  id: 'detector',
  name: 'The metal detector',
  realtime: true,
  flavor: [
    { en: ['The Beach Hut', 'Buckets, spades, a striped towel… and a metal detector with only one pair of headphones.'],
      fr: ['La Cabine de plage', 'Des seaux, des pelles, une serviette rayée… et un détecteur de métaux avec un seul casque.'] },
    { en: ['The Smugglers\' Cove', 'A sheltered little beach. Legend says the smugglers dropped their purse here, coin by coin.'],
      fr: ['La Crique des contrebandiers', 'Une petite plage abritée. La légende dit que les contrebandiers y ont perdu leur bourse, pièce par pièce.'] },
    { en: ['The Sandpit', 'A huge sandpit fills the conservatory. Someone has buried treasure in it, and plenty of rubbish too.'],
      fr: ['Le Bac à sable', 'Un immense bac à sable remplit la véranda. Quelqu\'un y a enterré un trésor, et beaucoup de déchets aussi.'] },
  ],
  generate,
  answer,
  answerText: (d) => `Coins at ${d.coins.map((c) => `(${c.join(', ')})`).join(' ')} on a ${W}×${H} beach (y from the sea)`,
  check,
  solverHint: (d) => tr(T).solver(d.coins.length),
  guideHint: (d) => tr(T).guide(d.coins.length),

  renderSolver(d, ctx) {
    const L = tr(T);
    let pos = [W / 2, H - 12];
    let gone = []; // dug up: 'c0', 'j3'…
    let busy = false;
    let done = false;
    const trail = [];
    const coinsFound = () => gone.filter((k) => k[0] === 'c').length;
    const count = h('p', { class: 'md-count' });
    const status = h('p', { class: 'md-status' });
    const trailEl = s('polyline', { class: 'md-trail' });
    const marks = s('g', {});
    const coil = s('g', { class: 'md-coil' }, s('circle', { r: 5.5 }), s('circle', { r: 1, class: 'md-dot' }));
    const map = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'md-beach' },
      s('rect', { x: 0, y: 0, width: W, height: H, class: 'md-sand' }),
      s('path', { d: `M0 0 H${W} V16 Q${W * 0.75} 22 ${W / 2} 17 T0 18 Z`, class: 'md-sea' }),
      s('path', { d: `M0 18 Q${W / 4} 24 ${W / 2} 19 T${W} 18`, class: 'md-foam' }),
      d.shells.map(([x, y, k]) => s('text', { x, y, class: 'md-shell', 'text-anchor': 'middle' }, ['🐚', '🪨', '⭐'][k])),
      trailEl, marks, coil);
    let lastSent = 0;
    const send = (extra = {}) => sendTo(ctx, { pos, gone, done, ...extra });
    const draw = () => {
      coil.setAttribute('transform', `translate(${pos[0].toFixed(1)} ${pos[1].toFixed(1)})`);
      trailEl.setAttribute('points', trail.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' '));
      count.textContent = L.found(coinsFound(), d.coins.length);
    };
    const moveTo = (e) => {
      const r = map.getBoundingClientRect();
      pos = [Math.max(0, Math.min(W, ((e.clientX - r.left) / r.width) * W)), Math.max(20, Math.min(H, ((e.clientY - r.top) / r.height) * H))];
      const last = trail[trail.length - 1];
      if (!last || d2(last, pos) > 4) { trail.push(pos); if (trail.length > 400) trail.shift(); }
      draw();
      const now = performance.now();
      if (now - lastSent > 60) { send(); lastSent = now; }
    };
    let dragging = false;
    map.addEventListener('pointerdown', (e) => { e.preventDefault(); dragging = true; try { map.setPointerCapture(e.pointerId); } catch { /* not a real pointer */ } moveTo(e); });
    map.addEventListener('pointermove', (e) => { if (dragging) moveTo(e); });
    map.addEventListener('pointerup', () => { dragging = false; send(); });
    map.addEventListener('pointercancel', () => { dragging = false; });

    const mark = (p, txt) => marks.append(s('text', { x: p[0], y: p[1] + 2.5, class: 'md-found', 'text-anchor': 'middle' }, txt));
    const dig = h('button', { class: 'btn primary', onclick: () => {
      audio.unlock();
      if (busy || done) return;
      busy = true;
      dig.disabled = true;
      setTimeout(() => {
        busy = false;
        dig.disabled = false;
        const ci = d.coins.findIndex((c, i) => !gone.includes(`c${i}`) && d2(c, pos) <= DIG * DIG);
        const ji = d.junk.findIndex((c, i) => !gone.includes(`j${i}`) && d2(c, pos) <= DIG * DIG);
        let ev = 'sand';
        if (ci >= 0) {
          gone = [...gone, `c${ci}`];
          mark(d.coins[ci], '🪙');
          audio.chime(990);
          status.textContent = L.coin;
          ev = 'coin';
          if (coinsFound() === d.coins.length) {
            done = true;
            ev = 'win';
            audio.success();
            status.textContent = L.done;
            setTimeout(() => ctx.solve(), 1200);
          }
        } else if (ji >= 0) {
          gone = [...gone, `j${ji}`];
          mark(d.junk[ji], '🥫');
          audio.fail();
          shake(map);
          ctx.mistake();
          status.textContent = L.junk;
          ev = 'junk';
        } else {
          audio.click();
          status.textContent = L.sand;
        }
        draw();
        send({ ev });
      }, 700);
    } }, L.dig);
    listen(ctx, (m) => { if (m.sync) send(); });
    const offline = needsLink(ctx, send);
    draw();
    return h('div', { class: 'puzzle detector' }, offline, count, map, status, dig, note(h('p', { class: 'small' }, L.solverNote)));
  },

  renderGuide(d, ctx) {
    const L = tr(T);
    let pos = null;
    let gone = [];
    let sound = true;
    let done = false;
    const count = h('p', { class: 'md-count' });
    const needle = s('line', { x1: 50, y1: 52, x2: 50, y2: 12, class: 'md-needle' });
    const meter = s('svg', { viewBox: '0 0 100 60', class: 'md-meter' },
      s('path', { d: 'M10 52 A40 40 0 0 1 90 52', class: 'md-arc' }),
      s('path', { d: 'M71.2 18.1 A40 40 0 0 1 90 52', class: 'md-arc hot' }),
      needle, s('circle', { cx: 50, cy: 52, r: 3, class: 'md-hub' }));
    const tone = h('p', { class: 'md-tone' });
    const toggle = h('button', { class: 'btn small-btn', onclick: () => { sound = !sound; paintToggle(); } });
    const paintToggle = () => { toggle.textContent = L.sound(sound); };
    let sig = { strength: 0, kind: null };
    const draw = () => {
      sig = pos && !done ? signal(d, pos, gone) : { strength: 0, kind: null };
      const a = -90 + sig.strength * 180;
      needle.setAttribute('transform', `rotate(${a.toFixed(1)} 50 52)`);
      tone.textContent = done ? L.done : sig.strength < 0.05 ? L.quiet : sig.kind === 'coin' ? L.ring : L.buzz;
      tone.className = `md-tone ${sig.strength < 0.05 ? '' : sig.kind}`;
      count.textContent = L.found(gone.filter((k) => k[0] === 'c').length, d.coins.length);
    };
    // Beep faster as the signal grows.
    let next = 0;
    const iv = setInterval(() => {
      const now = performance.now();
      if (!sound || sig.strength < 0.05 || now < next) return;
      beep(sig.kind);
      next = now + 900 - sig.strength * 800;
    }, 30);
    ctx.onCleanup(() => clearInterval(iv));
    listen(ctx, (m) => {
      if (!m.pos) return;
      pos = m.pos;
      gone = m.gone;
      done = m.done;
      if (m.ev === 'coin' || m.ev === 'win') audio.chime(990);
      if (m.ev === 'junk') audio.fail();
      draw();
    });
    setTimeout(() => sendTo(ctx, { sync: 1 }), 0);
    const offline = needsLink(ctx, () => sendTo(ctx, { sync: 1 }));
    paintToggle();
    draw();
    return h('div', { class: 'puzzle detector' }, offline, count,
      h('div', { class: 'md-phones' }, h('div', { class: 'small' }, `🎧 ${L.signal}`), meter, tone, toggle),
      note(h('p', { class: 'small' }, L.guideNote)));
  },
};
