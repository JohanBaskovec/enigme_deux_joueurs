// Helpers for real-time rooms (connected phones only).
import { h } from '../ui.js';
import { tr } from '../i18n.js';

const T = {
  en: {
    needsLink: 'This room happens in real time: it needs the two phones connected.',
    reconnect: 'Reconnect the phones',
    up: 'Up', down: 'Down', left: 'Left', right: 'Right',
  },
  fr: {
    needsLink: 'Cette salle se joue en temps réel : il faut que les deux téléphones soient connectés.',
    reconnect: 'Reconnecter les téléphones',
    up: 'Haut', down: 'Bas', left: 'Gauche', right: 'Droite',
  },
};

export const liveText = () => tr(T);

/**
 * The "needs connection" notice, shown while the phones aren't linked.
 * `onConnect` runs whenever the link comes (back) up, e.g. to resend state.
 */
export function needsLink(ctx, onConnect) {
  const L = tr(T);
  const link = ctx.link;
  const el = h('div', { class: 'note needs-link' }, h('p', {}, L.needsLink),
    ctx.reconnect && h('button', { class: 'btn primary', onclick: ctx.reconnect }, L.reconnect));
  const up = () => !!(link && link.connected());
  const refresh = () => {
    el.hidden = up();
    if (up() && onConnect) onConnect();
  };
  el.hidden = up();
  if (link) ctx.onCleanup(link.onStatus(refresh));
  return el;
}

/** Send to the partner's phone (no-op without a link). */
export const sendTo = (ctx, data) => ctx.link && ctx.link.send(data);

/** Listen to the partner's phone; cleaned up with the room. */
export function listen(ctx, fn) {
  if (ctx.link) ctx.onCleanup(ctx.link.on(fn));
}

const ARROWS = { U: ['↑', 'up'], D: ['↓', 'down'], L: ['←', 'left'], R: ['→', 'right'] };

/**
 * A direction pad with the given directions ('U', 'D', 'L', 'R'), laid out
 * like arrow keys. `onMove(dir)` runs on every press.
 */
export function dpad(dirs, onMove) {
  const L = tr(T);
  return h('div', { class: `dpad dpad-${dirs.join('')}` }, dirs.map((d) => {
    const [arrow, key] = ARROWS[d];
    return h('button', { class: `btn dpad-${d}`, onclick: () => onMove(d) },
      d === 'R' ? `${L[key]} ${arrow}` : `${arrow} ${L[key]}`);
  }));
}

export const STEP = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };
