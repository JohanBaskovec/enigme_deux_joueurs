// Local link between the two phones: WebRTC data channel, set up without any
// server. The connection offer and answer are squeezed into short strings
// that travel as QR codes; after that the phones talk directly over the
// Wi-Fi or hotspot they share (no internet needed).

const RTC_CONFIG = { iceServers: [] }; // local network only

// ---------- compact SDP (pure functions, tested in Node) ----------

const b64 = {
  enc: (bytes) => {
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  dec: (str) => {
    const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
    return Array.from(bin, (c) => c.charCodeAt(0));
  },
};

/** The parts of an SDP needed to connect: "ufrag,pwd,fingerprint,setup,cand;cand". */
export function packSdp(sdp) {
  const line = (key) => {
    const m = sdp.match(new RegExp(`^a=${key}:(.*)$`, 'm'));
    return m ? m[1].trim() : '';
  };
  const ufrag = line('ice-ufrag');
  const pwd = line('ice-pwd');
  const [alg, hex] = line('fingerprint').split(' ');
  const fp = alg.toLowerCase() === 'sha-256'
    ? b64.enc(hex.split(':').map((x) => parseInt(x, 16)))
    : `${alg}~${hex}`;
  const setup = { actpass: 'a', active: 'c', passive: 'p' }[line('setup')] || 'a';
  // Host UDP candidates: IPv4 first, then mDNS names, then IPv6; three at most.
  const cands = [];
  for (const m of sdp.matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ host/gim)) {
    const [, addr, port] = m;
    const rank = /^\d+\.\d+\.\d+\.\d+$/.test(addr) ? 0 : addr.endsWith('.local') ? 1 : 2;
    if (!cands.some((c) => c.addr === addr)) cands.push({ addr, port, rank });
  }
  cands.sort((a, b) => a.rank - b.rank);
  const candStr = cands.slice(0, 3)
    .map(({ addr, port }) => `${addr.endsWith('.local') ? `m${addr.slice(0, -6)}` : addr}_${port}`)
    .join(';');
  return [ufrag, pwd, fp, setup, candStr].join(',');
}

/** Rebuilds a minimal data-channel SDP from packSdp's output. */
export function unpackSdp(packed) {
  const [ufrag, pwd, fp, setup, candStr] = packed.split(',');
  const fingerprint = fp.includes('~')
    ? fp.replace('~', ' ')
    : `sha-256 ${b64.dec(fp).map((b) => b.toString(16).toUpperCase().padStart(2, '0')).join(':')}`;
  const cands = (candStr || '').split(';').filter(Boolean).map((c, i) => {
    const cut = c.lastIndexOf('_');
    let addr = c.slice(0, cut);
    if (addr.startsWith('m')) addr = `${addr.slice(1)}.local`;
    return `a=candidate:${i + 1} 1 udp ${2122260223 - i} ${addr} ${c.slice(cut + 1)} typ host generation 0`;
  });
  return [
    'v=0',
    'o=- 1 2 IN IP4 127.0.0.1',
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    ...cands,
    'a=end-of-candidates',
    `a=ice-ufrag:${ufrag}`,
    `a=ice-pwd:${pwd}`,
    'a=ice-options:trickle',
    `a=fingerprint:${fingerprint}`,
    `a=setup:${{ a: 'actpass', c: 'active', p: 'passive' }[setup]}`,
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
    '',
  ].join('\r\n');
}

// ---------- QR payloads ----------
// Offer: EH1~O~<code>~<room>~<offerer role>~<seconds played or ->~<timer off 0/1>~<packed sdp>
// Answer: EH1~A~<code>~<packed sdp>

export function offerPayload(info, packed) {
  return ['EH1', 'O', info.code, info.room, info.role, info.elapsed == null ? '-' : Math.round(info.elapsed / 1000), info.timerOff ? 1 : 0, packed].join('~');
}

export function answerPayload(code, packed) {
  return ['EH1', 'A', code, packed].join('~');
}

/** { kind: 'offer'|'answer', ... } or null if it isn't one of our codes. */
export function parsePayload(text) {
  const p = String(text || '').split('~');
  if (p[0] !== 'EH1') return null;
  if (p[1] === 'O' && p.length >= 8) {
    return {
      kind: 'offer',
      code: p[2],
      room: Number(p[3]) || 0,
      role: p[4] === 'sun' ? 'sun' : 'moon',
      elapsed: p[5] === '-' ? null : Number(p[5]) * 1000,
      timerOff: p[6] === '1',
      sdp: p.slice(7).join('~'),
    };
  }
  if (p[1] === 'A' && p.length >= 4) return { kind: 'answer', code: p[2], sdp: p.slice(3).join('~') };
  return null;
}

// ---------- the link ----------

function gathered(pc, ms = 2500) {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') resolve();
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') resolve();
    });
    setTimeout(resolve, ms);
  });
}

/**
 * A link between the two phones. Listen with link.on('message' | 'open' |
 * 'close', fn); send JSON with link.send(obj).
 */
// Same-browser shortcut: two tabs of one browser (testing on one computer)
// find each other through a BroadcastChannel, keyed by the offer's ICE
// credentials, and skip the network altogether. Phones never take this path.
const LOCAL_BUS = 'echo-house-link';
const TAB = Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36)).join('');
const linkKey = (packed) => packed.split(',').slice(0, 2).join(':');

class Link {
  constructor() {
    this.pc = new RTCPeerConnection(RTC_CONFIG);
    this.channel = null;
    this.handlers = { message: [], open: [], close: [] };
    this.open = false;
    this.bus = null;
    this.local = null; // { key, peer } once linked through the browser
    this.pc.addEventListener('connectionstatechange', () => {
      if (this.local) return;
      if (['failed', 'closed', 'disconnected'].includes(this.pc.connectionState)) this.closed();
    });
  }

  /** Listen for the other tab (asker: the tab that read the offer). */
  listenLocal(key, asker) {
    if (typeof BroadcastChannel === 'undefined') return;
    const bus = new BroadcastChannel(LOCAL_BUS);
    this.bus = bus;
    bus.onmessage = ({ data: m }) => {
      if (!m || m.key !== key || m.from === TAB) return;
      if (m.t === 'join' && !asker && !this.open && !this.local) {
        bus.postMessage({ t: 'ok', key, from: TAB, to: m.from });
        this.goLocal(key, m.from);
      } else if (m.t === 'ok' && asker && m.to === TAB && !this.open) {
        this.goLocal(key, m.from);
      } else if (this.local && m.from === this.local.peer && m.to === TAB) {
        if (m.t === 'm') this.emit('message', m.d);
        else if (m.t === 'bye') this.closed();
      }
    };
    if (asker) bus.postMessage({ t: 'join', key, from: TAB });
  }

  goLocal(key, peer) {
    this.local = { key, peer };
    if (this.channel) this.channel.onopen = this.channel.onclose = this.channel.onmessage = null;
    try { this.pc.close(); } catch { /* fine */ }
    this.bye = () => this.post('bye');
    window.addEventListener('pagehide', this.bye);
    this.open = true;
    this.emit('open');
  }

  post(t, d) {
    if (!this.local || !this.bus) return;
    this.bus.postMessage({ t, d, key: this.local.key, from: TAB, to: this.local.peer });
  }

  attach(ch) {
    this.channel = ch;
    ch.onopen = () => {
      this.open = true;
      if (this.bus) { // the network works: no need for the shortcut
        this.bus.close();
        this.bus = null;
      }
      this.emit('open');
    };
    ch.onclose = () => this.closed();
    ch.onmessage = (e) => {
      try {
        this.emit('message', JSON.parse(e.data));
      } catch { /* ignore garbage */ }
    };
  }

  closed() {
    if (!this.open) return;
    this.open = false;
    this.emit('close');
  }

  on(type, fn) {
    this.handlers[type].push(fn);
    return () => { this.handlers[type] = this.handlers[type].filter((f) => f !== fn); };
  }

  emit(type, arg) {
    this.handlers[type].slice().forEach((fn) => fn(arg));
  }

  send(obj) {
    if (!this.open) return false;
    if (this.local) {
      this.post('m', obj);
      return true;
    }
    try {
      this.channel.send(JSON.stringify(obj));
      return true;
    } catch {
      return false;
    }
  }

  close() {
    this.open = false;
    try { this.pc.close(); } catch { /* already closed */ }
    if (this.local) {
      this.post('bye');
      window.removeEventListener('pagehide', this.bye);
      this.local = null;
    }
    if (this.bus) this.bus.close();
    this.bus = null;
  }
}

/** First phone: makes the offer. Returns { link, payload, accept(answerPayload) }. */
export async function startOffer(info) {
  const link = new Link();
  link.attach(link.pc.createDataChannel('echo', { ordered: true }));
  await link.pc.setLocalDescription(await link.pc.createOffer());
  await gathered(link.pc);
  const packed = packSdp(link.pc.localDescription.sdp);
  const payload = offerPayload(info, packed);
  link.listenLocal(linkKey(packed), false);
  const accept = (answer) => link.pc.setRemoteDescription({ type: 'answer', sdp: unpackSdp(answer.sdp) });
  return { link, payload, accept };
}

/** Second phone: answers a scanned offer. Returns { link, payload }. */
export async function answerOffer(offer) {
  const link = new Link();
  link.pc.addEventListener('datachannel', (e) => link.attach(e.channel));
  await link.pc.setRemoteDescription({ type: 'offer', sdp: unpackSdp(offer.sdp) });
  await link.pc.setLocalDescription(await link.pc.createAnswer());
  await gathered(link.pc);
  link.listenLocal(linkKey(offer.sdp), true);
  return { link, payload: answerPayload(offer.code, packSdp(link.pc.localDescription.sdp)) };
}
