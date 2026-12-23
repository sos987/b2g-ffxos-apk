/* Runs a SharedWorker script inside a dedicated worker (Android WebView has no SharedWorker). */
'use strict';
{
  if (!self.SharedWorkerGlobalScope) self.SharedWorkerGlobalScope = self.DedicatedWorkerGlobalScope;
  const early = []; let ready = false;
  const connect = port => { const e = new MessageEvent('connect', { ports: [port] }); if (typeof self.onconnect === 'function') self.onconnect(e); self.dispatchEvent(e); };
  self.addEventListener('message', e => { if (e.data !== '__connect') return; e.stopImmediatePropagation(); ready ? connect(e.ports[0]) : early.push(e.ports[0]); });
  importScripts(new URL(location.href).searchParams.get('u'));
  ready = true; early.forEach(connect);
}
