/* A small calculator in the Firefox OS style. New code: B2GDroid didn't include a calculator. */
'use strict';
(() => {
const P = { '+': 1, '−': 1, '×': 2, '÷': 2 }, MAX = 15;
let t = ['0'], done = false;                       // tokens: numbers (as typed) and operators
const isOp = x => x in P, last = () => t[t.length - 1];
const val = n => n.endsWith('%') ? parseFloat(n) / 100 : parseFloat(n);
function evaluate(tokens) {
  const nums = [], ops = [];
  const run = () => { const o = ops.pop(), b = nums.pop(), a = nums.pop(); nums.push(o === '+' ? a + b : o === '−' ? a - b : o === '×' ? a * b : b === 0 ? NaN : a / b); };
  tokens.forEach((x, i) => {
    if (isOp(x)) { while (ops.length && P[ops[ops.length - 1]] >= P[x]) run(); ops.push(x); return; }
    let v = val(x); const o = tokens[i - 1];
    if (x.endsWith('%') && (o === '+' || o === '−')) v *= evaluate(tokens.slice(0, i - 1));   // 200 + 10% = 220
    nums.push(v);
  });
  while (ops.length) run();
  return nums[0];
}
function show(v) {
  if (!isFinite(v)) return 'Error';
  v = parseFloat(v.toPrecision(12));
  const s = String(v);
  return !s.includes('e') && Math.abs(v) < 1e15 && s.length <= 16 ? s : v.toExponential(9).replace(/\.?0+e/, 'e');
}
const pretty = s => s.replace(/^(-?)(\d+)/, (_, m, d) => (m ? '−' : '') + d.replace(/\B(?=(\d{3})+$)/g, '\u2009'));
const $ = id => document.getElementById(id);
function render() {
  const e = isOp(last()) ? t.slice(0, -1) : t;
  $('expr').textContent = done ? $('expr').textContent : t.length > 1 || last().endsWith('%') ? t.map(x => isOp(x) ? ' ' + x + ' ' : pretty(x)).join('') : '';
  const s = done || t.length === 1 && !last().endsWith('%') ? (last() === 'Error' ? 'Error' : pretty(last())) : pretty(show(evaluate(e)));
  const o = $('out'); o.textContent = s; o.style.fontSize = '';
  const w = o.clientWidth, sw = o.scrollWidth; if (sw > w) o.style.fontSize = Math.floor(64 * w / sw) + 'px';
}
function press(k) {
  if (last() === 'Error') { t = ['0']; if (!/\d/.test(k)) k = 'C'; }
  if (k === 'C') { t = ['0']; done = false; }
  else if (k === 'back') { if (done) { t = ['0']; done = false; } else if (isOp(last())) t.pop(); else { const n = last().slice(0, -1); if (n && n !== '-') t[t.length - 1] = n; else if (t.length > 1) t.pop(); else t = ['0']; } }
  else if (isOp(k)) { done = false; if (isOp(last())) t[t.length - 1] = k; else { t[t.length - 1] = last().replace(/\.$/, ''); t.push(k); } }
  else if (k === '%') { done = false; if (!isOp(last()) && !last().endsWith('%')) t[t.length - 1] = last().replace(/\.$/, '') + '%'; }
  else if (k === '=') { if (done) return; if (isOp(last())) t.pop(); const text = t.map(x => isOp(x) ? ' ' + x + ' ' : pretty(x)).join('') + ' ='; t = [show(evaluate(t))]; done = true; $('expr').textContent = text; }
  else {                                            // digit or point
    if (done) { t = ['0']; done = false; }
    if (isOp(last())) t.push('0');
    let n = last(); if (n.endsWith('%')) return render();
    if (k === '.') { if (!n.includes('.')) n += '.'; } else if (n.replace(/\D/g, '').length < MAX) n = n === '0' ? k : n + k;
    t[t.length - 1] = n;
  }
  render();
}
$('keys').addEventListener('click', e => { const b = e.target.closest('button'); if (b) press(b.dataset.k); });
addEventListener('keydown', e => { const k = { '*': '×', '/': '÷', '-': '−', Enter: '=', Backspace: 'back', Escape: 'C' }[e.key] || e.key; if (/^[\d.+%=×÷−]$/.test(k) || k === 'back' || k === 'C') { e.preventDefault(); press(k); } });
render();
})();
