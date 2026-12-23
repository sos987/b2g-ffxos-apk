/* Pretend phone hardware, so the UI of apps that need it can be browsed. Nothing here touches the real SIM, contacts or messages. */
(function (w) {
'use strict';
const G = w.__gaia, N = w.GaiaNative || null, request = G.request, store = G.store;
if (!G || G.device || ['homescreen', 'clock', 'calendar'].includes(G.app)) return; G.device = true;
const def = (o, k, v) => Object.defineProperty(o, k, { value: v, writable: true, configurable: true });
const demo = m => { if (N) N.toast(m); else console.log('[toast] ' + m); };

/* object with the given members; unknown methods answer like a DOMRequest that succeeds with nothing */
function dev(props) {
  const t = new EventTarget(); for (const k of Object.keys(props || {})) Object.defineProperty(t, k, Object.getOwnPropertyDescriptor(props, k));
  const cache = {};
  return new Proxy(t, {
    get(o, k) {
      if (k in o) { const v = o[k]; return typeof v === 'function' && k in EventTarget.prototype ? v.bind(o) : v; }
      if (typeof k !== 'string' || k === 'then' || k === 'toJSON' || k === 'nodeType' || k === 'length') return undefined;
      if (/^on[a-z]/.test(k)) return null;
      return cache[k] = cache[k] || (() => request(() => undefined));
    },
    set(o, k, v) { o[k] = v; return true; }
  });
}
function cursor(getItems) {
  const c = new EventTarget(); c.result = undefined; c.done = false; let items = null, i = 0;
  const fire = t => { const e = new Event(t); c.dispatchEvent(e); if (c['on' + t]) c['on' + t](e); };
  const step = () => Promise.resolve(items || getItems()).then(v => { items = v; c.done = i >= items.length; c.result = items[i++]; fire('success'); }, e => { c.error = e; fire('error'); });
  c.continue = step; c.next = step; step(); return c;
}
const list = a => { const l = a.slice(); l.item = i => l[i]; return l; };

/* ---------- SIM & telephony ---------- */
const net = { shortName: 'Demo', longName: 'Demo Network', mcc: '001', mnc: '01', state: 'current' };
const link = () => ({ connected: true, emergencyCallsOnly: false, roaming: false, state: 'registered', type: 'lte', network: net, signalStrength: -80, relSignalStrength: 80, cell: { gsmLocationAreaCode: 1, gsmCellId: 1 } });
const conn = dev({ iccId: '8900100000000000001', voice: link(), data: link(), radioState: 'enabled', networkSelectionMode: 'automatic', supportedNetworkTypes: ['gsm', 'wcdma', 'lte'],
  lastKnownNetwork: '001-01', lastKnownHomeNetwork: '001-01', getPreferredNetworkType: () => request(() => 'wcdma/gsm/lte'), getNetworks: () => request(() => [Object.assign({}, net)]),
  getCallForwardingOption: () => request(() => []), getCallWaitingOption: () => request(() => true), getCallBarringOption: () => request(() => ({ enabled: false })),
  getCallingLineIdRestriction: () => request(() => ({ n: 0, m: 4 })), getRoamingPreference: () => request(() => 'any'), getVoicePrivacyMode: () => request(() => false), getDeviceIdentities: () => Promise.resolve({ imei: '000000000000000' }) });
def(navigator, 'mozMobileConnections', list([conn]));
const icc = dev({ cardState: 'ready', iccInfo: { iccType: 'usim', iccid: '8900100000000000001', mcc: '001', mnc: '01', spn: 'Demo', isDisplayNetworkNameRequired: false, isDisplaySpnRequired: true, msisdn: '+381600000000' },
  getCardLock: t => request(() => ({ lockType: t, enabled: false })), readContacts: () => request(() => []), getServiceState: () => Promise.resolve(false), matchMvno: () => request(() => false), getCardLockRetryCount: () => request(() => ({ retryCount: 3 })) });
def(navigator, 'mozIccManager', dev({ iccIds: ['8900100000000000001'], getIccById: () => icc }));
def(navigator, 'mozTelephony', dev({ calls: list([]), active: null, muted: false, speakerEnabled: false, conferenceGroup: dev({ calls: list([]), state: '' }), ready: Promise.resolve(),
  dial: n => { if (N) N.dial(String(n)); else demo('dial ' + n); return new Promise(() => {}); },
  dialEmergency: n => { if (N) N.dial(String(n)); return new Promise(() => {}); }, startTone() {}, stopTone() {}, sendTones: () => Promise.resolve() }));
def(navigator, 'mozVoicemail', dev({ getNumber: () => '', getDisplayName: () => '', getStatus: () => ({ hasMessages: false, messageCount: 0 }) }));
const norm = s => String(s || '').replace(/[^\d+*#]/g, '');
def(navigator, 'mozPhoneNumberService', { normalize: norm, fuzzyMatch: (a, b) => request(() => norm(a).slice(-7) === norm(b).slice(-7)) });

/* ---------- contacts ---------- */
const F = ['name', 'givenName', 'familyName', 'nickname', 'org', 'jobTitle', 'category', 'note', 'tel', 'email', 'adr', 'url', 'photo', 'additionalName', 'honorificPrefix', 'honorificSuffix', 'phoneticGivenName', 'phoneticFamilyName', 'impp', 'key'];
class Contact { constructor(o) { this.init(o); }
  init(o) { for (const f of F) this[f] = o && o[f] !== undefined ? o[f] : null; for (const f of ['bday', 'anniversary', 'sex', 'genderIdentity']) this[f] = (o && o[f]) || null; this.id = (o && o.id) || ''; this.published = new Date((o && o.published) || Date.now()); this.updated = new Date((o && o.updated) || Date.now()); } }
w.mozContact = Contact;
const C0 = [['Ana', 'Demo', '+381 60 000 0001'], ['Boris', 'Sample', '+381 60 000 0002'], ['Clara', 'Example', '+381 60 000 0003'], ['Milan', 'Test', '+381 60 000 0004'], ['Vera', 'Placeholder', '+381 60 000 0005']]
  .map(([g, f, t], i) => ({ id: 'demo' + i, givenName: [g], familyName: [f], name: [g + ' ' + f], tel: [{ type: ['mobile'], value: t, carrier: '' }], email: [{ type: ['personal'], value: g.toLowerCase() + '@example.com' }], category: i === 0 ? ['favorite'] : [], published: 1.45e12, updated: 1.45e12 }));
const cAll = () => store.get('contacts', C0).map(o => new Contact(o));
const cSave = a => store.set('contacts', a.map(c => Object.assign({}, c, { photo: null })));
const contacts = dev({
  find(o) { return request(() => { let r = cAll(); if (o && o.filterValue) { const v = String(o.filterValue).toLowerCase(), by = o.filterBy || [];
      r = r.filter(c => by.some(f => f === 'id' ? c.id === o.filterValue : f === 'tel' ? (c.tel || []).some(t => { const a = norm(t.value), b = norm(v); return o.filterOp === 'match' || o.filterOp === 'equals' ? a.slice(-7) === b.slice(-7) : a.includes(b); })
        : f === 'email' ? (c.email || []).some(t => t.value.toLowerCase().includes(v)) : [].concat(c[f] || []).some(x => String(x).toLowerCase()[o.filterOp === 'startsWith' ? 'startsWith' : 'includes'](v)))); }
    return o && o.filterLimit ? r.slice(0, o.filterLimit) : r; }); },
  getAll(o) { return cursor(() => { const k = (o && o.sortBy) || 'givenName'; return cAll().sort((a, b) => String(a[k]).localeCompare(String(b[k]))); }); },
  getCount: () => request(() => cAll().length), getRevision: () => request(() => 1),
  save(c) { return request(() => { const a = cAll(), i = a.findIndex(x => x.id === c.id), isNew = i < 0; if (!c.id) c.id = 'c' + Date.now(); c.updated = new Date(); if (isNew) a.push(c); else a[i] = c; cSave(a); change(c.id, isNew ? 'create' : 'update'); }); },
  remove(c) { return request(() => { const id = c.id || c; cSave(cAll().filter(x => x.id !== id)); change(id, 'remove'); }); }, clear: () => request(() => { cSave([]); })
});
function change(contactID, reason) { setTimeout(() => { const e = new Event('contactchange'); e.contactID = contactID; e.reason = reason; contacts.dispatchEvent(e); if (contacts.oncontactchange) contacts.oncontactchange(e); }); }
def(navigator, 'mozContacts', contacts);

/* ---------- messages ---------- */
const H = 36e5, M0 = [[1, 1, '+381600000001', 'Hi! This is a demo conversation.', 30, 1], [2, 1, '+381600000001', 'Nice, Firefox OS on a modern phone.', 29.5, 0], [3, 1, '+381600000001', 'None of these messages are real.', 29, 1], [4, 2, '+381600000003', 'See you at 6?', 5, 1], [5, 2, '+381600000003', 'Sure!', 4.8, 0], [6, 3, '+381600000004', 'Demo message with a link: https://example.com', 1, 1]];
const first = store.get('t0', Date.now()); store.set('t0', first);
const msgs = store.get('msgs', M0.map(([id, threadId, n, body, h, inn]) => mk(id, threadId, n, body, first - h * H, inn)));
function mk(id, threadId, n, body, t, inn) { return { type: 'sms', id, threadId, iccId: '8900100000000000001', body, delivery: inn ? 'received' : 'sent', deliveryStatus: inn ? 'success' : 'not-applicable', sender: inn ? n : '+381600000000', receiver: inn ? '+381600000000' : n, peer: n, messageClass: 'normal', timestamp: t, sentTimestamp: t, deliveryTimestamp: t, read: true }; }
const mSave = () => store.set('msgs', msgs);
const mobileMessage = dev({
  getThreads: () => cursor(() => { const t = {}; msgs.forEach(m => { const o = t[m.threadId]; if (!o || o.timestamp < m.timestamp) t[m.threadId] = { id: m.threadId, body: m.body, timestamp: m.timestamp, participants: [m.peer], unreadCount: 0, lastMessageType: 'sms', lastMessageSubject: '' }; }); return Object.values(t).sort((a, b) => b.timestamp - a.timestamp); }),
  getMessages: (f, rev) => cursor(() => { f = f || {}; const r = msgs.filter(m => (!f.threadId || m.threadId === f.threadId) && (!f.delivery || m.delivery === f.delivery)).sort((a, b) => a.timestamp - b.timestamp); return rev ? r.reverse() : r; }),
  getMessage: id => request(() => msgs.find(m => m.id === id)), markMessageRead: () => request(() => true),
  delete: ids => request(() => { [].concat(ids).forEach(x => { const i = msgs.findIndex(m => m.id === (x.id || x)); if (i >= 0) msgs.splice(i, 1); }); mSave(); return true; }),
  getSegmentInfoForText: t => request(() => ({ segments: Math.max(1, Math.ceil(t.length / 160)), charsPerSegment: 160, charsAvailableInLastSegment: 160 - t.length % 160 })),
  getSmscAddress: () => request(() => ''),
  send(n, body) {                                  // kept as "not sent", because it isn't
    const one = num => { const p = norm(num), th = msgs.find(m => norm(m.peer) === p), m = mk(Math.max(0, ...msgs.map(m => m.id)) + 1, th ? th.threadId : Math.max(0, ...msgs.map(m => m.threadId)) + 1, p, body, Date.now(), 0);
      m.delivery = 'sending'; const fire = t => { const e = new Event(t); e.message = m; mobileMessage.dispatchEvent(e); if (mobileMessage['on' + t]) mobileMessage['on' + t](e); };
      return request(() => { msgs.push(m); setTimeout(() => { fire('sending'); setTimeout(() => { m.delivery = 'error'; mSave(); fire('failed'); demo('UI preview only: the message was not sent.'); }, 600); }); return m; }); };
    return Array.isArray(n) ? n.map(one) : one(n);
  }
});
def(navigator, 'mozMobileMessage', mobileMessage);

/* ---------- storage: a few files that ship with Gaia ---------- */
const files = () => (files.p = files.p || fetch('/gaia-shim/files.json').then(r => r.json()).catch(() => []));
const load = f => fetch(f.url).then(r => r.blob()).then(b => { const x = new File([b], f.name, { type: f.type, lastModified: 1.45e12 }); def(x, 'name', f.name); def(x, 'lastModifiedDate', new Date(1.45e12)); return x; });
const DIR = { pictures: 'image/', music: 'audio/', videos: 'video/', sdcard: '' };
function storage(type) {
  const own = async p => (await files()).filter(f => f.type.startsWith(DIR[type] === undefined ? 'none' : DIR[type]) && (!p || f.name.startsWith(p)));
  return dev({ storageName: 'sdcard', default: true, isRemovable: false, canBeMounted: false, canBeFormatted: false, canBeShared: false, storageStatus: () => request(() => 'Mounted'), available: () => request(() => 'available'),
    freeSpace: () => request(() => 64 * 2 ** 30), usedSpace: () => request(async () => (await own()).reduce((a, f) => a + f.size, 0)),
    enumerate: p => cursor(async () => Promise.all((await own(typeof p === 'string' ? p : '')).map(load))), enumerateEditable: () => cursor(() => []),
    get: n => request(async () => { const f = (await files()).find(f => f.name === n.replace(/^\/sdcard\//, '')); if (!f) throw new DOMException('NotFoundError', 'NotFoundError'); return load(f); }),
    getEditable: n => request(() => { throw new DOMException('NotFoundError', 'NotFoundError'); }),
    addNamed: (b, n) => request(() => { throw new DOMException('read only', 'SecurityError'); }), delete: () => request(() => { demo('UI preview: sample files are read-only.'); throw new DOMException('read only', 'SecurityError'); }) });
}
const st = {}; def(navigator, 'getDeviceStorage', t => st[t] = st[t] || storage(t)); def(navigator, 'getDeviceStorages', t => [navigator.getDeviceStorage(t)]);

/* ---------- the rest ---------- */
const wn = [['Demo Wi-Fi', 90, ['WPA-PSK']], ['Coffee shop', 60, []], ['Neighbour', 35, ['WPA-PSK']]].map(([ssid, s, security], i) => ({ ssid, bssid: '00:00:00:00:00:0' + i, relSignalStrength: s, signalStrength: -50, security, capabilities: [], known: i === 0, connected: false, hidden: false }));
def(navigator, 'mozWifiManager', dev({ enabled: true, macAddress: '02:00:00:00:00:00', connection: { status: 'connected', network: wn[0] }, connectionInformation: { ipAddress: '192.168.0.2', relSignalStrength: 90, signalStrength: -50, linkSpeed: 300 },
  getNetworks: () => request(() => wn), getKnownNetworks: () => request(() => [wn[0]]), getImportedCerts: () => request(() => ({ ServerCert: [] })) }));
def(navigator, 'mozBluetooth', dev({ defaultAdapter: null, enabled: false, getAdapters: () => [], getDefaultAdapter: () => request(() => null) }));
def(navigator, 'mozPower', dev({ screenBrightness: 0.7, screenEnabled: true, reboot() { demo('UI preview only.'); }, powerOff() { demo('UI preview only.'); }, factoryReset() { demo('UI preview only: nothing was reset.'); }, addWakeLockListener() {}, removeWakeLockListener() {} }));
def(navigator, 'mozPermissionSettings', { get: () => 'allow', set() {}, isExplicit: () => false });
def(navigator, 'mozTime', { set() {} });
def(navigator, 'mozId', { watch(o) { setTimeout(() => o.onready && o.onready()); }, request() { demo('UI preview: accounts are not available.'); }, logout() {}, getAssertion() {} });
def(navigator, 'mozDownloadManager', dev({ getDownloads: () => Promise.resolve([]), clearAllDone: () => Promise.resolve([]) }));
def(navigator, 'mozAudioChannelManager', dev({ headphones: false, volumeControlChannel: 'content', telephonySpeaker: false }));
def(navigator, 'mozNetworkStats', dev({ sampleRate: 6e4, maxStorageAge: 3e9, addAlarm: () => request(() => 1), getAllAlarms: () => request(() => []), getAvailableNetworks: () => request(() => [{ type: 0, id: '0' }, { type: 1, id: '8900100000000000001' }]), getAvailableServiceTypes: () => request(() => []),
  getSamples: (n, a, b) => request(() => { const data = []; for (let t = +a, i = 0; t <= +b; t += 864e5, i++) data.push({ date: new Date(t), rxBytes: t > Date.now() ? undefined : 2e7 + 1.5e7 * Math.abs(Math.sin(i * 1.7 + n.type)), txBytes: t > Date.now() ? undefined : 4e6 }); return { network: n, start: a, end: b, data }; }) }));
def(navigator, 'mozFMRadio', dev({ enabled: false, antennaAvailable: false }));
def(navigator, 'battery', Object.assign(new EventTarget(), { level: 0.8, charging: false, chargingTime: Infinity, dischargingTime: 36000 }));
if (navigator.getBattery) navigator.getBattery().then(b => def(navigator, 'battery', b), () => {});
def(navigator, 'getFeature', k => Promise.resolve(k === 'hardware.memory' ? 2048 : undefined)); def(navigator, 'hasFeature', () => Promise.resolve(false));
def(navigator, 'mozTCPSocket', { open() { const s = new EventTarget(); s.close = () => {}; s.send = () => {}; setTimeout(() => s.onerror && s.onerror({ type: 'error', data: { name: 'NetworkError' } }), 300); return s; } });
})(window);
