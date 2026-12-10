// QR codes: drawing them (vendored qrcode-generator) and reading them with the
// camera (the browser's BarcodeDetector when there is one, jsQR otherwise).
import { s, h } from './ui.js';
import { t } from './i18n.js';
import qrcode from './vendor/qrcode.mjs';

/** An SVG QR code for an ASCII string. */
export function qrSvg(text) {
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  const q = 4; // quiet zone
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + q} ${r + q}h1v1h-1z`;
  }
  return s('svg', { viewBox: `0 0 ${n + 2 * q} ${n + 2 * q}`, class: 'qr', 'shape-rendering': 'crispEdges', 'data-payload': text },
    s('rect', { width: n + 2 * q, height: n + 2 * q, fill: '#fff' }),
    s('path', { d, fill: '#000' }));
}

/** "Can't scan? Use text instead": the same code as text, with a Copy button. */
export function codeText(text) {
  const area = h('textarea', { class: 'code-text', readonly: true, rows: 3, spellcheck: 'false' });
  area.value = text;
  area.addEventListener('focus', () => area.select());
  const copy = h('button', { class: 'btn' }, t('copy'));
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      area.focus();
      area.select();
      try { document.execCommand('copy'); } catch { /* the text is selected: copy it by hand */ }
    }
    copy.textContent = t('copied');
    setTimeout(() => { copy.textContent = t('copy'); }, 1600);
  });
  return h('details', { class: 'text-alt' }, h('summary', {}, t('useText')), h('p', { class: 'small' }, t('useTextHow')), area, copy);
}

let jsQRPromise = null;
function loadJsQR() {
  if (window.jsQR) return Promise.resolve(window.jsQR);
  if (!jsQRPromise) {
    jsQRPromise = new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = new URL('./vendor/jsQR.js', import.meta.url).href;
      el.onload = () => resolve(window.jsQR);
      el.onerror = reject;
      document.head.append(el);
    });
  }
  return jsQRPromise;
}

async function makeDetector() {
  if ('BarcodeDetector' in window) {
    try {
      const formats = await window.BarcodeDetector.getSupportedFormats();
      if (formats.includes('qr_code')) {
        const det = new window.BarcodeDetector({ formats: ['qr_code'] });
        return async (video) => {
          const found = await det.detect(video);
          return found.length ? found[0].rawValue : null;
        };
      }
    } catch { /* fall back to jsQR */ }
  }
  const jsQR = await loadJsQR();
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d', { willReadFrequently: true });
  return async (video) => {
    const k = Math.min(1, 640 / (video.videoWidth || 640));
    canvas.width = Math.round(video.videoWidth * k);
    canvas.height = Math.round(video.videoHeight * k);
    if (!canvas.width || !canvas.height) return null;
    g.drawImage(video, 0, 0, canvas.width, canvas.height);
    const img = g.getImageData(0, 0, canvas.width, canvas.height);
    const res = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
    return res ? res.data : null;
  };
}

/**
 * A live camera view that reads QR codes. `onResult(text)` returns true once
 * it accepts a code (scanning then stops). Returns { el, stop }.
 * Tests (and debugging) can also feed a code with:
 *   window.dispatchEvent(new CustomEvent('echo-scan', { detail: text }))
 */
export function scanner({ onResult, onError, hint }) {
  const video = h('video', { playsinline: true, muted: true, autoplay: true });
  video.muted = true;
  const view = h('div', { class: 'scan-view' }, video, h('div', { class: 'scan-frame' }));
  const hintEl = hint && h('p', { class: 'small center' }, hint);
  // The text way in: paste the code the other screen shows under "Can't scan?".
  const area = h('textarea', { class: 'code-text', rows: 3, spellcheck: 'false', placeholder: t('pastePlaceholder') });
  const use = h('button', { class: 'btn primary', onclick: () => deliver(area.value.trim()) }, t('useCode'));
  const paste = h('details', { class: 'text-alt' }, h('summary', {}, t('pasteInstead')), area, use);
  const el = h('div', { class: 'scanner' }, view, hintEl, paste);
  let stream = null;
  let timer = null;
  let done = false;
  const deliver = (text) => {
    if (done || !text) return;
    if (onResult(text)) stop();
  };
  const hook = (e) => deliver(e.detail);
  window.addEventListener('echo-scan', hook);

  function stop() {
    done = true;
    clearTimeout(timer);
    window.removeEventListener('echo-scan', hook);
    if (stream) stream.getTracks().forEach((tr) => tr.stop());
    stream = null;
  }

  (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      if (done) {
        stop();
        return;
      }
      video.srcObject = stream;
      await video.play().catch(() => {});
      const detect = await makeDetector();
      const loop = async () => {
        if (done) return;
        try {
          if (video.readyState >= 2) deliver(await detect(video));
        } catch { /* a bad frame: keep going */ }
        if (!done) timer = setTimeout(loop, 150);
      };
      loop();
    } catch (err) {
      if (done) return;
      // No camera (most computers) or no permission: the paste box takes over.
      view.replaceWith(h('p', { class: 'small center no-camera' }, t('noCamera')));
      if (hintEl) hintEl.remove();
      paste.open = true;
      if (onError) onError(err);
    }
  })();
  return { el, stop };
}
