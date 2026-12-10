// Chime duet (real time, connected phones only; takes the wind chimes' place):
// each player has five jumbled chimes. The solver's sheet shows the tune's
// notes, high and low; the guide's sheet shows who plays each note. They play
// the tune together, each on their own chimes, without letting it fade
// between notes. Every note rings on both phones. The solver's phone keeps
// the score.
import { h, s } from '../ui.js';
import { note } from '../widgets.js';
import * as audio from '../audio.js';
import { range } from '../rng.js';
import { tr } from '../i18n.js';
import { needsLink, sendTo, listen } from './live.js';

const T = {
  en: {
    solver: (n, cue) => `🔊 Sound on! You play a tune together, each on your own chimes (both sets are jumbled). You have the notes; your partner knows who plays each one. ${n} notes, without letting the tune fade between them.${cue ? ' Longer chimes sound lower.' : ''}`,
    guide: (n, cue) => `🔊 Sound on! You play a tune together, each on your own chimes (both sets are jumbled). You know who plays each note; your partner has the notes. ${n} notes, without letting the tune fade between them.${cue ? ' Longer chimes sound lower.' : ''}`,
    sheet: 'The notes',
    who: 'Who plays each note',
    you: 'You',
    partner: 'Partner',
    high: 'high',
    low: 'low',
    sheetNote: 'Higher dots are higher notes. Your partner knows who plays each one.',
    whoNote: 'Your partner knows how high or low each note is.',
    tap: 'Tap a chime to ring it (it rings on both phones).',
    fade: (s) => `Keep it going: the tune fades if the next note takes more than ${s} seconds.`,
    faded: 'The tune faded away… start again from the first note.',
    wrong: 'Off key… start again from the first note.',
    done: 'The last note hangs in the air… the door swings open!',
  },
  fr: {
    solver: (n, cue) => `🔊 Monte le son ! Vous jouez une mélodie ensemble, chacun sur ses carillons (les deux jeux sont mélangés). Tu as les notes ; ton partenaire sait qui joue chacune. ${n} notes, sans laisser la mélodie s'éteindre entre deux.${cue ? ' Les tubes les plus longs sont les plus graves.' : ''}`,
    guide: (n, cue) => `🔊 Monte le son ! Vous jouez une mélodie ensemble, chacun sur ses carillons (les deux jeux sont mélangés). Tu sais qui joue chaque note ; ton partenaire a les notes. ${n} notes, sans laisser la mélodie s'éteindre entre deux.${cue ? ' Les tubes les plus longs sont les plus graves.' : ''}`,
    sheet: 'Les notes',
    who: 'Qui joue chaque note',
    you: 'Toi',
    partner: 'Partenaire',
    high: 'aigu',
    low: 'grave',
    sheetNote: 'Plus le point est haut, plus la note est aiguë. Ton partenaire sait qui joue chacune.',
    whoNote: 'Ton partenaire sait si chaque note est aiguë ou grave.',
    tap: 'Touche un carillon pour le faire sonner (il sonne sur les deux téléphones).',
    fade: (s) => `Enchaînez : la mélodie s'éteint si la note suivante tarde plus de ${s} secondes.`,
    faded: 'La mélodie s\'est éteinte… on recommence à la première note.',
    wrong: 'Fausse note… on recommence à la première note.',
    done: 'La dernière note flotte dans l\'air… la porte s\'ouvre !',
  },
};

const FREQS = [392.0, 440.0, 523.25, 587.33, 659.25]; // pentatonic: always pleasant
const BAR_COLORS = ['#ef6b5f', '#f59a4a', '#f5cd4b', '#55c27f', '#5e93f0'];

function generate(rng, level) {
  const len = [5, 6, 8][level];
  const melody = [];
  while (melody.length < len) {
    const p = rng.int(0, 4);
    if (p !== melody[melody.length - 1]) melody.push(p);
  }
  let owners;
  do owners = range(len).map(() => (rng.chance(0.5) ? 's' : 'g'));
  while (owners.filter((o) => o === 's').length < 2 || owners.filter((o) => o === 'g').length < 2
    || /sss|ggg/.test(owners.join('')));
  return {
    melody,
    owners,
    perms: { s: rng.shuffle(range(5)), g: rng.shuffle(range(5)) }, // perms[who][position] = pitch
    gap: [5000, 4000, 3500][level],
    lengthCue: level === 0,
  };
}

/** One step of the score: `prog` notes played so far, then `who` plays `pitch`. */
export function step(d, prog, who, pitch) {
  const fits = (i) => d.owners[i] === who && d.melody[i] === pitch;
  if (fits(prog)) return prog + 1;
  return fits(0) ? 1 : 0;
}

/** taps: [{ who, pitch }], all in time. */
function check(d, taps) {
  let prog = 0;
  for (const t of taps) {
    prog = step(d, prog, t.who, t.pitch);
    if (prog === d.melody.length) return true;
  }
  return false;
}

const answer = (d) => d.melody.map((pitch, i) => ({ who: d.owners[i], pitch }));

function render(d, ctx, me) {
  const L = tr(T);
  const owner = me === 's';
  let prog = 0;
  let last = 0;
  let done = false;
  const perm = d.perms[me];
  const bars = {};
  const ring = (pitch) => {
    audio.chime(FREQS[pitch]);
    const bar = bars[pitch];
    if (bar) {
      bar.classList.remove('ring');
      void bar.offsetWidth;
      bar.classList.add('ring');
    }
  };
  const status = h('p', { class: 'duet-status' }, '');
  const dots = h('div', { class: 'duet-dots' });
  const fuse = h('div', { class: 'duet-fuse' }, h('span'));
  const paint = () => {
    dots.replaceChildren(...d.melody.map((_, i) => h('span', { class: `duet-dot${i < prog ? ' on' : ''}${i === prog && !done ? ' cur' : ''}` })));
    const bar = fuse.firstChild;
    bar.style.transition = 'none';
    bar.style.width = prog > 0 && !done ? '100%' : '0%';
    if (prog > 0 && !done) {
      void bar.offsetWidth;
      bar.style.transition = `width ${d.gap}ms linear`;
      bar.style.width = '0%';
    }
  };
  paint();

  // ---- the score, kept by the solver's phone ----
  const broadcast = (ev = null) => owner && sendTo(ctx, { prog, ev });
  const show = (ev) => {
    if (ev === 'faded') status.textContent = L.faded;
    else if (ev === 'wrong') status.textContent = L.wrong;
    else if (ev === 'win') status.textContent = L.done;
    else if (prog > 0) status.textContent = '';
  };
  function judge(who, pitch) {
    if (done) return;
    const now = Date.now();
    let ev = null;
    if (prog > 0 && now - last > d.gap) prog = 0;
    const before = prog;
    prog = step(d, prog, who, pitch);
    if (before > 0 && prog <= before && prog !== before + 1) ev = 'wrong';
    last = now;
    if (prog === d.melody.length) {
      done = true;
      ev = 'win';
      setTimeout(() => ctx.solve(), 1200);
    }
    show(ev);
    paint();
    broadcast(ev);
  }
  if (owner) {
    const iv = setInterval(() => {
      if (!done && prog > 0 && Date.now() - last > d.gap) {
        prog = 0;
        show('faded');
        paint();
        broadcast('faded');
      }
    }, 200);
    ctx.onCleanup(() => clearInterval(iv));
  }

  range(5).forEach((pos) => {
    const pitch = perm[pos];
    const len = d.lengthCue ? 92 - pitch * 12 : 70;
    const bar = h('button', { class: 'chime', style: { '--len': `${len}%`, '--col': BAR_COLORS[pos] } },
      h('span', { class: 'chime-string' }), h('span', { class: 'chime-bar' }));
    bar.addEventListener('click', () => {
      if (done) return;
      audio.unlock();
      ring(pitch);
      sendTo(ctx, { tap: pitch });
      if (owner) judge('s', pitch);
    });
    bars[pitch] = bar;
  });

  listen(ctx, (m) => {
    if (m.tap != null) {
      // The partner's chime: hear it here too. (Our own bar for that pitch
      // stays still: it isn't the one that rang.)
      audio.chime(FREQS[m.tap]);
      if (owner) judge('g', m.tap);
    }
    if (!owner && m.prog != null) {
      prog = m.prog;
      if (m.ev === 'win') done = true;
      show(m.ev);
      paint();
    }
    if (owner && m.sync) broadcast();
  });
  const offline = needsLink(ctx, () => (owner ? broadcast() : sendTo(ctx, { sync: 1 })));

  const sheet = owner
    ? note(h('h3', {}, L.sheet), staff(d, L), h('p', { class: 'small' }, L.sheetNote))
    : note(h('h3', {}, L.who), h('div', { class: 'duet-who' }, d.owners.map((o, i) => h('span', { class: `duet-chip ${o === 'g' ? 'me' : ''}` },
      h('b', {}, String(i + 1)), o === 'g' ? L.you : L.partner))), h('p', { class: 'small' }, L.whoNote));
  return h('div', { class: 'puzzle chimes duet' }, offline,
    h('div', { class: 'chime-rack' }, h('div', { class: 'chime-beam' }), h('div', { class: 'chime-row' }, range(5).map((pos) => bars[perm[pos]]))),
    h('p', { class: 'small center' }, L.tap), dots, fuse, status,
    h('p', { class: 'small center' }, L.fade(Math.round(d.gap / 1000))), sheet);
}

function staff(d, L) {
  const W = 20 + d.melody.length * 22;
  return s('svg', { viewBox: `0 0 ${W} 70`, class: 'staff' },
    range(5).map((i) => s('line', { x1: 4, x2: W - 4, y1: 10 + i * 12, y2: 10 + i * 12, class: 'staff-line' })),
    s('text', { x: 6, y: 8, class: 'staff-label' }, L.high),
    s('text', { x: 6, y: 68, class: 'staff-label' }, L.low),
    d.melody.map((p, i) => s('g', {},
      s('circle', { cx: 24 + i * 22, cy: 58 - p * 12, r: 5.2, class: 'staff-note' }),
      s('text', { x: 24 + i * 22, y: 58 - p * 12 + 2.2, class: 'staff-num', 'text-anchor': 'middle' }, String(i + 1)))));
}

export default {
  id: 'duet',
  name: 'Chime duet',
  realtime: true,
  replaces: 'chimes',
  flavor: [
    { en: ['The Bell Tower', 'Two sets of chimes hang on either side of the tower. The music box wants a duet.'],
      fr: ['Le Clocher', 'Deux jeux de carillons pendent de chaque côté de la tour. La boîte à musique veut un duo.'] },
    { en: ['The Conservatory', 'Glass chimes hang among the ferns, two racks facing each other. The door hums along.'],
      fr: ['Le Jardin d\'hiver', 'Des carillons de verre pendent parmi les fougères, deux portants face à face. La porte fredonne avec eux.'] },
    { en: ['The Porch', 'Wind chimes at both ends of the porch. The gate opens for a tune played together.'],
      fr: ['Le Porche', 'Des carillons aux deux bouts du porche. Le portail s\'ouvre pour une mélodie jouée à deux.'] },
  ],
  generate,
  answer,
  answerText: (d) => d.melody.map((p, i) => `${d.owners[i] === 's' ? 'S' : 'G'}:${d.perms[d.owners[i]].indexOf(p) + 1}`).join(' '),
  check,
  solverHint: (d) => tr(T).solver(d.melody.length, d.lengthCue),
  guideHint: (d) => tr(T).guide(d.melody.length, d.lengthCue),
  renderSolver: (d, ctx) => render(d, ctx, 's'),
  renderGuide: (d, ctx) => render(d, ctx, 'g'),
};
