// Helpers for real-time rooms (connected phones only).
import { h } from '../ui.js';
import { tr } from '../i18n.js';

const T = {
  en: {
    needsLink: 'This room happens in real time: it needs the two phones connected.',
    reconnect: 'Reconnect the phones',
  },
  fr: {
    needsLink: 'Cette salle se joue en temps réel : il faut que les deux téléphones soient connectés.',
    reconnect: 'Reconnecter les téléphones',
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
