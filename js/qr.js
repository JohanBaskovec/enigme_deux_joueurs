// QR codes: drawing them (vendored qrcode-generator) and reading them with the
// camera (the browser's BarcodeDetector when there is one, jsQR otherwise).
import { s, h } from './ui.js';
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
  const el = h('div', { class: 'scanner' }, h('div', { class: 'scan-view' }, video, h('div', { class: 'scan-frame' })),
    hint && h('p', { class: 'small center' }, hint));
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
      if (!done && onError) onError(err);
    }
  })();
  return { el, stop };
}
