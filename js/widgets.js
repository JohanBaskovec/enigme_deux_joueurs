// Reusable UI pieces for puzzles.
import { h, shake } from './ui.js';
import * as audio from './audio.js';
import { t } from './i18n.js';

/**
 * Temporarily disable a button (gentle anti-brute-force after a wrong try).
 */
export function cooldown(btn, seconds) {
  if (!btn || seconds <= 0) return;
  const label = btn.textContent;
  let left = seconds;
  btn.disabled = true;
  btn.textContent = `${label} (${left})`;
  const iv = setInterval(() => {
    left--;
    if (left <= 0 || !btn.isConnected) {
      clearInterval(iv);
      btn.disabled = false;
      btn.textContent = label;
    } else {
      btn.textContent = `${label} (${left})`;
    }
  }, 1000);
}

/**
 * Numeric keypad. onSubmit(value) returns true when correct.
 */
export function keypad({ length, onSubmit, penalty = 2, okLabel = t('open') }) {
  let value = '';
  let locked = false;
  const slots = h('div', { class: 'code-slots' });
  const okBtn = h('button', { class: 'key ok', onclick: () => press('ok') }, okLabel);

  function draw() {
    slots.replaceChildren(
      ...Array.from({ length }, (_, i) =>
        h('span', { class: `slot${value[i] ? ' filled' : ''}` }, value[i] || '')),
    );
  }

  function press(k) {
    if (locked) return;
    audio.unlock();
    if (k === 'del') value = value.slice(0, -1);
    else if (k === 'ok') {
      if (value.length < length) {
        shake(slots);
        return;
      }
      if (!onSubmit(value)) {
        audio.fail();
        shake(slots);
        value = '';
        if (penalty) {
          locked = true;
          cooldown(okBtn, penalty);
          setTimeout(() => { locked = false; }, penalty * 1000);
        }
      }
    } else if (value.length < length) {
      audio.click();
      value += k;
    }
    draw();
  }

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0'].map((k) =>
    h('button', { class: 'key', onclick: () => press(k) }, k === 'del' ? '⌫' : k));

  draw();
  return h('div', { class: 'keypad-wrap' }, slots, h('div', { class: 'keypad' }, keys, okBtn));
}

/** A paper-like note card. */
export function note(...children) {
  return h('div', { class: 'note' }, ...children);
}
