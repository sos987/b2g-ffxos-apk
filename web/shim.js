/* Firefox OS API stand-ins for running Gaia 2.5 in a modern Chromium WebView. */
(function (w) {
'use strict';
if (w.__gaia) return;
const N = w.GaiaNative || null;               // Android bridge (absent when testing in a browser)
const APP = location.hostname.split('.')[0];
const G = w.__gaia = { app: APP };
const def = (o, k, v) => Object.defineProperty(o, k, { value: v, writable: true, configurable: true });

/* ---------- old Gecko JS ---------- */
//@statics-begin
for (const C of [Array, String]) for (const k of Object.getOwnPropertyNames(C.prototype)) {
  const f = C.prototype[k];
  if (k !== 'constructor' && typeof f === 'function' && !(k in C))
    Object.defineProperty(C, k, { value: (o, ...a) => f.apply(o, a), writable: true, configurable: true });
}
for (const C of [self.IDBObjectStore, self.IDBIndex]) if (C && !C.prototype.mozGetAll) {
  C.prototype.mozGetAll = C.prototype.getAll; C.prototype.mozGetAllKeys = C.prototype.getAllKeys;
}
if (!String.prototype.contains) Object.defineProperty(String.prototype, 'contains', { value: String.prototype.includes, writable: true, configurable: true });
if (!self.dump) self.dump = () => {};
//@statics-end
if (!Date.prototype.toLocaleFormat) def(Date.prototype, 'toLocaleFormat', function (f) {
  const p = n => String(n).padStart(2, '0');
  return f.replace(/%([HMSpdmYyIl])/g, (_, c) => ({ H: p(this.getHours()), M: p(this.getMinutes()),
    S: p(this.getSeconds()), p: this.getHours() < 12 ? 'AM' : 'PM', d: p(this.getDate()), m: p(this.getMonth() + 1),
    Y: this.getFullYear(), y: p(this.getFullYear() % 100), I: p(this.getHours() % 12 || 12), l: this.getHours() % 12 || 12 })[c]);
});
for (const [k, a, b] of [['scrollTopMax', 'scrollHeight', 'clientHeight'], ['scrollLeftMax', 'scrollWidth', 'clientWidth']])
  if (!(k in Element.prototype)) Object.defineProperty(Element.prototype, k, { get() { return this[a] - this[b]; } });

// Chrome's own window.scheduler is a different API from the Gaia "dom-scheduler" the dialogs look for
try { Object.defineProperty(w, 'scheduler', { value: undefined, writable: true, configurable: true }); } catch (e) {}
Element.prototype.mozMatchesSelector = Element.prototype.matches;

if (w.TouchList && !TouchList.prototype.identifiedTouch) TouchList.prototype.identifiedTouch = function (id) { return Array.from(this).find(t => t.identifier === id) || null; };

if (w.AudioContext) { const AC = w.AudioContext; w.AudioContext = function (o) { return new AC(typeof o === 'object' ? o : undefined); }; w.AudioContext.prototype = AC.prototype; }

if (!w.SharedWorker) {
  let host = w; try { while (host.parent !== host && host.parent.__gaia) host = host.parent; } catch (e) {}
  const pool = host.__sharedWorkers = host.__sharedWorkers || {};
  w.SharedWorker = class extends EventTarget {
    constructor(url) { super();
      const u = new URL(url, document.baseURI).href, k = pool[u] = pool[u] || new host.Worker('/gaia-shim/sharedworker.js?u=' + encodeURIComponent(u));
      const c = new MessageChannel(); this.port = c.port1; k.addEventListener('error', e => { if (this.onerror) this.onerror(e); }); k.postMessage('__connect', [c.port2]); }
  };
}

/* ---------- Web Components v0 on top of v1 ---------- */
const defs = new Set();
let creating = 0;
const nativeCreate = Document.prototype.createElement;
function created(el) {
  if (el.__created) return; def(el, '__created', true);
  if (el.attributeChangedCallback)
    new MutationObserver(ms => ms.forEach(m => {
      const v = el.getAttribute(m.attributeName);
      if (v !== m.oldValue) el.attributeChangedCallback(m.attributeName, m.oldValue, v);
    })).observe(el, { attributes: true, attributeOldValue: true });
  if (el.createdCallback) el.createdCallback();
}
Document.prototype.createElement = function (name, o) {
  if (!defs.has(String(name).toLowerCase())) return nativeCreate.call(this, name, o);
  creating++; let el;
  try { el = nativeCreate.call(this, name); } finally { creating--; }
  created(el); return el;
};
Document.prototype.registerElement = function (name, opts) {
  name = name.toLowerCase();
  if (customElements.get(name)) throw new DOMException(name + ' already registered', 'NotSupportedError');
  const proto = (opts && opts.prototype) || Object.create(HTMLElement.prototype);
  class E extends HTMLElement {
    constructor() { super(); Object.setPrototypeOf(this, proto);
      if (creating) return;
      // upgraded element: ready now. Fresh from the parser: attributes come later, so wait
      if (this.parentNode || this.attributes.length || this.firstChild) created(this); else queueMicrotask(() => created(this)); }
    connectedCallback() { created(this); if (this.attachedCallback) this.attachedCallback(); }
    disconnectedCallback() { if (this.detachedCallback) this.detachedCallback(); }
  }
  // the reactions must stay reachable whatever prototype chain the element ends up with
  const Ctor = function () { return document.createElement(name); };
  Ctor.prototype = proto;
  def(proto, 'constructor', Ctor);
  defs.add(name);
  customElements.define(name, E);
  return Ctor;
};
const inner = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
Object.defineProperty(Element.prototype, 'innerHTML', { configurable: true, enumerable: true, get: inner.get,
  set(v) { inner.set.call(this, v); if (defs.size && !(this instanceof HTMLTemplateElement)) customElements.upgrade(this); } });
const iah = Element.prototype.insertAdjacentHTML;
Element.prototype.insertAdjacentHTML = function (p, h) { iah.call(this, p, h); if (defs.size) customElements.upgrade(this.parentNode || this); };

/* <content select> -> <slot>: matching light children get a slot name */
let slotId = 0;
Element.prototype.createShadowRoot = function () {
  if (this.shadowRoot) { this.shadowRoot.replaceChildren(); return this.shadowRoot; }
  const host = this, root = this.attachShadow({ mode: 'open' }), sel = [];
  const distribute = () => {
    if (!sel.length) return;
    for (const c of Array.from(host.childNodes)) {
      if (c.nodeType !== 1) continue;
      const s = sel.find(s => c.matches(s.q));
      if (s) { if (c.slot !== s.n) c.slot = s.n; } else if (c.slot) c.removeAttribute('slot');
    }
  };
  const convert = () => {
    const list = root.querySelectorAll('content'); if (!list.length) return;
    for (const c of list) {
      const s = nativeCreate.call(document, 'slot'), q = c.getAttribute('select');
      for (const a of Array.from(c.attributes)) if (a.name !== 'select') s.setAttribute(a.name, a.value);
      if (q && q !== '*') { const n = 'g' + (++slotId); s.name = n; sel.push({ q, n }); }
      s.append(...c.childNodes); c.replaceWith(s);
    }
    distribute();
    if (sel.length) new MutationObserver(distribute).observe(host, { childList: true });
  };
  def(root, 'appendChild', function (n) { const r = Node.prototype.appendChild.call(root, n); convert(); return r; });
  const rd = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, 'innerHTML');
  Object.defineProperty(root, 'innerHTML', { get() { return rd.get.call(root); }, set(v) { rd.set.call(root, v); convert(); customElements.upgrade(root); } });
  return root;
};
// Gaia components keep a Gecko code path for engines without :host; that is the one we want.
const qs = Element.prototype.querySelector;
Element.prototype.querySelector = function (s) {
  if (s === ':host') throw new DOMException('no shadow css', 'SyntaxError');
  return qs.call(this, s);
};

/* ---------- DOMRequest ---------- */
function request(fn) {
  const r = new EventTarget(); r.readyState = 'pending'; r.result = undefined; r.error = null;
  const fire = t => { r.readyState = 'done'; const e = new Event(t); r.dispatchEvent(e); if (r['on' + t]) r['on' + t](e); };
  const p = Promise.resolve().then(fn).then(v => { r.result = v; fire('success'); return v; },
    e => { r.error = e; fire('error'); throw e; });
  p.catch(() => {}); r.then = (a, b) => p.then(a, b);
  return r;
}
const store = {
  get(k, d) { try { const v = localStorage.getItem('fxos.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('fxos.' + k, JSON.stringify(v)); } catch (e) {} }
};

G.request = request; G.store = store;

/* ---------- mozSettings ---------- */
const observers = {}, defaults = Object.assign({}, w.__gaiaSettings, { 'locale.hour12': N ? !N.is24h() : false, 'audio.volume.alarm': 15, 'audio.volume.notification': 15, 'language.current': 'en-US', 'time.timezone': Intl.DateTimeFormat().resolvedOptions().timeZone, 'time.timezone.user-selected': Intl.DateTimeFormat().resolvedOptions().timeZone });
const settings = Object.assign(new EventTarget(), {
  createLock: () => ({
    get: k => request(() => k === '*' ? Object.assign({}, defaults, ...Object.keys(localStorage).filter(x => x.startsWith('fxos.s.')).map(x => ({ [x.slice(7)]: JSON.parse(localStorage[x]) }))) : ({ [k]: k === 'locale.hour12' ? defaults[k] : store.get('s.' + k, k in defaults ? defaults[k] : undefined) })),
    set: o => request(() => { for (const k in o) { store.set('s.' + k, o[k]); (observers[k] || []).slice().forEach(f => f({ settingName: k, settingValue: o[k] })); const e = new Event('settingchange'); e.settingName = k; e.settingValue = o[k]; settings.dispatchEvent(e); if (settings.onsettingchange) settings.onsettingchange(e); } })
  }),
  addObserver(k, f) { (observers[k] = observers[k] || []).push(f); },
  removeObserver(k, f) { observers[k] = (observers[k] || []).filter(x => x !== f); }
});
def(navigator, 'mozSettings', settings);

/* ---------- DataStore (single app, local) ---------- */
const stores = {};
class DataStore extends EventTarget {
  constructor(n) { super(); this.name = n; this.revisionId = 'r0'; }
  _d() { return store.get('ds.' + this.name, {}); }
  _w(d, operation, id) { store.set('ds.' + this.name, d); const e = new Event('change'); e.id = id; e.operation = operation; this.dispatchEvent(e); }
  get(id) { return Promise.resolve(this._d()[id]); }
  put(o, id) { const d = this._d(); d[id] = o; this._w(d, 'updated', id); return Promise.resolve(); }
  add(o, id) { const d = this._d(); if (id === undefined) id = Object.keys(d).length + 1; d[id] = o; this._w(d, 'added', id); return Promise.resolve(id); }
  remove(id) { const d = this._d(), had = id in d; delete d[id]; this._w(d, 'removed', id); return Promise.resolve(had); }
  clear() { this._w({}, 'cleared', null); return Promise.resolve(); }
  getLength() { return Promise.resolve(Object.keys(this._d()).length); }
  sync() {
    const d = this._d(), q = [{ operation: 'clear' }, ...Object.keys(d).map(id => ({ operation: 'add', id, data: d[id] })), { operation: 'done' }];
    return { next: () => Promise.resolve(q.length > 1 ? q.shift() : q[0]), close() {} };
  }
}
def(navigator, 'getDataStores', n => Promise.resolve([stores[n] = stores[n] || new DataStore(n)]));

/* ---------- system messages & alarms ---------- */
const handlers = {}, queue = {};
G.message = (type, msg) => { if (handlers[type]) handlers[type](msg); else (queue[type] = queue[type] || []).push(msg); };
// "stale" alarms were already silenced from the notification: let the app update its records without ringing again
G.pump = () => { if (N && handlers.alarm) JSON.parse(N.takeMessages()).forEach(m => {
  if (m.message.date) m.message.date = new Date(m.message.date);
  if (m.stale) { G.silent = true; setTimeout(() => { G.silent = false; }, 8000); }
  G.message(m.type, m.message);
}); };
const silent = () => G.silent || (w !== w.top && w.parent.__gaia && w.parent.__gaia.silent);
def(navigator, 'mozSetMessageHandler', (type, fn) => {
  handlers[type] = fn; if (!fn) return;
  (queue[type] || []).splice(0).forEach(m => setTimeout(() => fn(m)));
  if (type === 'alarm' && w === w.top) setTimeout(G.pump);
});
def(navigator, 'addIdleObserver', o => { o.__t = setTimeout(() => o.onidle && o.onidle(), (o.time || 1) * 1000); });
def(navigator, 'removeIdleObserver', o => clearTimeout(o.__t));
def(navigator, 'mozHasPendingMessage', t => !!(queue[t] && queue[t].length));

const timers = {};
const fakeAlarms = {
  add(at, d) { const id = store.get('alarmId', 0) + 1; store.set('alarmId', id);
    timers[id] = { id, at, data: d, t: setTimeout(() => { delete timers[id]; G.message('alarm', { id, date: new Date(at), data: d }); }, Math.min(at - Date.now(), 2 ** 31 - 1)) }; return id; },
  remove(id) { if (timers[id]) clearTimeout(timers[id].t); delete timers[id]; }
};
/* Calendar reminders only carry ids; look the title up now so Android can show it later */
function describe(d) {
  if (APP === 'clock' && d && d.type === 'timer') return Promise.resolve({ title: 'Timer' });
  if (APP === 'clock' && d && d.id) return new Promise(res => {
    const o = indexedDB.open('alarms'); o.onerror = () => res(null);
    o.onsuccess = () => { const db = o.result; try {
      const g = db.transaction('alarms').objectStore('alarms').get(d.id);
      g.onerror = () => { db.close(); res(null); };
      g.onsuccess = () => { db.close(); const a = g.result || {}, r = a.repeat || {};
        res({ title: a.label || '', hour: a.hour, minute: a.minute, days: d.type === 'normal' ? Object.keys(r).filter(k => r[k]).map(Number) : [] }); };
    } catch (e) { db.close(); res(null); } };
  });
  if (APP !== 'calendar' || !d || !d.eventId) return Promise.resolve(null);
  return new Promise(res => {
    const done = v => res(v || null), o = indexedDB.open('b2g-calendar');
    o.onerror = () => done();
    o.onsuccess = () => {
      const db = o.result;
      try {
        const g = db.transaction('events').objectStore('events').get(d.eventId);
        g.onerror = () => { db.close(); done(); };
        g.onsuccess = () => { db.close(); const r = g.result && g.result.remote;
          done(r && { title: r.title || '', location: r.location || '', start: r.start && r.start.utc ? r.start.utc - (r.start.offset || 0) : 0 }); };
      } catch (e) { db.close(); done(); }
    };
  });
}
def(navigator, 'mozAlarms', {
  add: (date, tz, data) => request(() => {
    data = JSON.parse(JSON.stringify(data === undefined ? null : data));
    const at = +new Date(date);
    if (!N) return fakeAlarms.add(at, data);
    return describe(data).then(info => N.alarmAdd(at, JSON.stringify(data), info ? JSON.stringify(info) : '', tz === 'ignoreTimezone' && (data || {}).type !== 'timer'));
  }),
  remove: id => { if (typeof id !== 'number') return; N ? N.alarmRemove(id) : fakeAlarms.remove(id); },
  getAll: () => request(() => N ? JSON.parse(N.alarmAll()) : Object.values(timers).map(a => ({ id: a.id, date: new Date(a.at), data: a.data })))
});

/* Calendar never cancels alarms of deleted or moved events (it re-checked on firing); do that check here */
G.reconcile = () => {
  if (APP !== 'calendar' || !N) return;
  const list = JSON.parse(N.alarmAll()).filter(a => a.data && a.data.eventId); if (!list.length) return;
  const o = indexedDB.open('b2g-calendar');
  o.onsuccess = () => { const db = o.result; try {
    const t = db.transaction(['alarms', 'events']);
    list.forEach(a => {
      const x = t.objectStore('alarms').get(a.data._id), y = t.objectStore('events').get(a.data.eventId);
      y.onsuccess = () => { const r = x.result, trig = r && (r.triggered || r.trigger);
        if (!y.result || !r || r.eventId !== a.data.eventId || !trig || trig.utc !== a.data.triggered.utc) N.alarmRemove(a.id); };
    });
    t.oncomplete = t.onabort = () => db.close();
  } catch (e) { db.close(); } };
};
if (APP === 'calendar' && w === w.top) setInterval(() => { if (!document.hidden) G.reconcile(); }, 4000);

/* ---------- mozApps ---------- */
const mgmt = new EventTarget();
class App extends EventTarget {
  constructor(o) { super(); Object.assign(this, { installState: 'installed', downloading: false, downloadAvailable: false, removable: false }, o); }
  getLocalizedValue(k, l, ep) {
    let m = this.manifest || {}; if (ep && m.entry_points) m = m.entry_points[ep] || m;
    const v = (m.locales && (m.locales[l] || m.locales['en-US'] || {})[k]) || m[k];
    return v ? Promise.resolve(v) : Promise.reject(new Error('NO_VALUE ' + k));
  }
  launch(ep) { if (N) N.launch(this.id_ + (ep ? '/' + ep : '')); else if (this.gaia) location.href = 'https://' + this.gaia + '.gaia.localhost' + (ep ? this.manifest.entry_points[ep].launch_path : this.manifest.launch_path); }
  clearBrowserData() { return request(() => true); }
}
const GAIA = w.__gaiaApps || ['clock', 'calendar'];
let known = null;
function androidApps() {
  return (N ? JSON.parse(N.listApps()) : (w.__testApps || [])).map(a => new App({ id_: a.id, removable: a.removable, manifestURL: 'android://' + a.id,
    origin: 'android://' + a.id, manifest: { name: a.name }, iconURL: '/android-icon/' + encodeURIComponent(a.id) + '.png?v=' + a.version }));
}
async function gaiaApps() {
  return Promise.all(GAIA.filter(g => APP === 'homescreen' || g !== 'calculator').map(async g => {
    const manifest = await (await fetch('https://homescreen.gaia.localhost/gaia-manifest/' + g + '.json')).json();
    const icons = manifest.icons || {}, big = Object.keys(icons).map(Number).sort((a, b) => b - a)[0];
    return new App({ id_: 'gaia:' + g, gaia: g, manifest, origin: 'app://' + g + '.gaiamobile.org',
      manifestURL: 'app://' + g + '.gaiamobile.org/manifest.webapp', iconURL: 'https://' + g + '.gaia.localhost' + icons[big] });
  }));
}
mgmt.getAll = () => request(async () => (known = [...await gaiaApps(), ...androidApps()]));
mgmt.getIcon = (a, size, ep) => fetch(ep && a.gaia ? 'https://' + a.gaia + '.gaia.localhost' + (i => i[Object.keys(i).map(Number).sort((x, y) => y - x)[0]])(a.manifest.entry_points[ep].icons) : a.iconURL).then(r => { if (!r.ok) throw new Error('icon ' + r.status); return r.blob(); });
mgmt.uninstall = a => request(() => { if (N && !a.gaia) N.uninstall(a.id_); });
G.refreshApps = () => {
  if (!known) return;
  const now = androidApps(), ids = new Set(now.map(a => a.id_)), old = new Set(known.map(a => a.id_));
  const fire = (t, a) => { const e = new Event(t); e.application = a; mgmt.dispatchEvent(e); if (mgmt['on' + t]) mgmt['on' + t](e); };
  const gone = known.filter(a => !a.gaia && !ids.has(a.id_)), added = now.filter(a => !old.has(a.id_));
  known = known.filter(a => !gone.includes(a)).concat(added);
  gone.forEach(a => fire('uninstall', a)); added.forEach(a => fire('install', a));
};
def(navigator, 'mozApps', {
  mgmt, getAdditionalLanguages: () => Promise.resolve({}), getLocalizationResource: () => Promise.reject(new Error('none')),
  getSelf: () => request(() => new App({ id_: 'gaia:' + APP, gaia: APP, manifest: { name: APP }, origin: location.origin, manifestURL: 'app://' + APP + '.gaiamobile.org/manifest.webapp' }))
});
w.MozActivity = function () { return request(() => { throw new Error('ActivityCanceled'); }); };

/* ---------- device ---------- */
def(navigator, 'requestWakeLock', t => { if (N && t === 'screen') N.keepScreen(true); return { topic: t, unlock() { if (N && t === 'screen') N.keepScreen(false); } }; });
if (N) def(navigator, 'vibrate', p => { if (!silent()) N.vibrate(JSON.stringify([].concat(p))); return true; });
Object.defineProperty(HTMLMediaElement.prototype, 'mozAudioChannelType', { configurable: true,
  get() { return this.__ch || 'normal'; }, set(v) { def(this, '__ch', v); } });
if (N) {                                       // alarm sounds go through Android's alarm volume
  const { play, pause } = HTMLMediaElement.prototype;
  HTMLMediaElement.prototype.play = function () {
    if (this.__ch !== 'alarm') return play.call(this);
    if (silent()) return Promise.resolve();
    N.playAlarm(this.src, !!this.loop, this.volume); def(this, '__on', true); return Promise.resolve();
  };
  HTMLMediaElement.prototype.pause = function () {
    if (this.__ch !== 'alarm') return pause.call(this);
    if (this.__on) { N.stopAlarm(); def(this, '__on', false); }
  };
}
w.Notification = class extends EventTarget {
  constructor(title, o) { super(); Object.assign(this, { title }, o); if (N) N.postNotification(title, (o && o.body) || '', (o && o.tag) || ''); G.lastNotification = this; setTimeout(() => this.onshow && this.onshow()); }
  close() {}
  static get() { return Promise.resolve([]); }
  static requestPermission(cb) { cb && cb('granted'); return Promise.resolve('granted'); }
};
w.Notification.permission = 'granted';

/* Gecko opened the picker when a <select>/time/date input was focused by script */
for (const C of [HTMLSelectElement, HTMLInputElement]) {
  const f = HTMLElement.prototype.focus;
  C.prototype.focus = function (o) { f.call(this, o);
    if ((C === HTMLSelectElement || /^(time|date)$/.test(this.type)) && navigator.userActivation && navigator.userActivation.isActive) try { this.showPicker(); } catch (e) {} };
}

/* ---------- "attention" windows (alarm ringing screen) ---------- */
if (w !== w.top && w.parent.__gaia) {
  Object.defineProperty(w, 'opener', { value: w.parent, configurable: true });
  w.close = () => w.parent.__gaia.closeChild();
} else {
  const open = w.open; let child = null;
  G.closeChild = () => { if (child) { const f = child; child = null; f.remove(); if (N) { N.stopAlarm(); N.vibrate('[0]'); N.keepScreen(false); N.ringing(false); } } };
  w.open = function (url, name, feat) {
    if (!/attention/.test(feat || '')) { if (N) { N.openUrl(new URL(url, location.href).href); return null; } return open.apply(w, arguments); }
    G.closeChild();
    const f = child = nativeCreate.call(document, 'iframe');
    f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483647;background:#000';
    f.allow = 'autoplay'; f.src = url;
    if (G.silent) {
      f.style.visibility = 'hidden';
      const t = setInterval(() => { if (child !== f) return clearInterval(t);
        const b = f.contentDocument && f.contentDocument.getElementById('ring-button-stop'); if (f.__ready && b) b.click(); }, 300);
      setTimeout(() => { f.__ready = true; }, 2000);
    }
    document.body.appendChild(f); if (N && !G.silent) N.ringing(true);
    const cw = f.contentWindow;
    return { postMessage: (m, o) => cw.postMessage(m, o), close: () => { if (child === f) G.closeChild(); }, get closed() { return child !== f; } };
  };
}

/* ---------- Android back key ---------- */
G.home = () => { location.hash = '#home' + Date.now(); };
G.back = () => {
  if (document.querySelector('iframe[src$="onring.html"]')) return true;
  if (APP === 'homescreen') {
    const a = w.appWindow; if (!a) return true;
    for (const d of a.apps.dialogs.concat(a.pages.dialogs || [])) if (d.opened) { d.close(); return true; }
    if (a.apps.editMode) a.apps.exitEditMode(); else if (a.pages.editMode) a.pages.exitEditMode();
    else if (a.panels.scrollLeft > 5) a.panels.scrollTo({ left: 0, behavior: 'smooth' });
    else return false;
    return true;
  }
  const seen = e => { const r = e.getBoundingClientRect(); return r.width && r.height && r.left < innerWidth && r.right > 0 && r.top < innerHeight && r.bottom > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const hs = Array.from(document.querySelectorAll('gaia-header[action]')).filter(h => /back|close|cancel/.test(h.getAttribute('action')) && seen(h)
    && (h.contains(document.elementFromPoint(innerWidth / 2, Math.max(1, h.getBoundingClientRect().top + 20)))));
  if (!hs.length) {
    const b = Array.from(document.querySelectorAll('[id*="back-button"], #player-back, #close')).filter(seen).pop();
    if (b) { b.click(); return true; }
    return false;
  }
  hs.pop().dispatchEvent(new CustomEvent('action', { detail: { type: 'back' }, bubbles: true }));
  return true;
};
})(window);
