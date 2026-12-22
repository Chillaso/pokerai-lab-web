// Gráficos SVG sin dependencias. Todo texto entra por textContent.
const NS = 'http://www.w3.org/2000/svg';
const $ = id => document.getElementById(id);
function h(tag, at, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(at || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.flat(9).filter(x => x != null && x !== false).map(x => x instanceof Node ? x : String(x)));
  return e;
}
const fill = (e, ...kids) => e.replaceChildren(...h('div', {}, ...kids).childNodes);
function s(tag, at, txt) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(at)) e.setAttribute(k, v);
  if (txt != null) e.textContent = txt;
  return e;
}
const nf = (x, d = 1) => x == null || !isFinite(x) ? '–' : x.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
const sg = (x, d = 1) => x == null || !isFinite(x) ? '–' : (x > 0 ? '+' : '') + nf(x, d);
const big = x => x == null ? '–' : x >= 1e6 ? nf(x / 1e6, 1) + ' M' : x >= 1e4 ? nf(x / 1e3, 0) + ' mil' : nf(x, 0);
function tip(ev, txt) {
  const t = $('tip');
  if (!txt) return void (t.style.opacity = 0);
  t.textContent = txt; t.style.opacity = 1;
  t.style.left = Math.max(4, Math.min(innerWidth - t.offsetWidth - 8, ev.clientX + 14)) + 'px';
  t.style.top = Math.max(4, ev.clientY - t.offsetHeight - 12) + 'px';
}
function ticks(a, b, n = 5) {
  const r = (b - a) / n || 1, p = 10 ** Math.floor(Math.log10(r)), st = [1, 2, 5, 10].map(x => x * p).find(x => x >= r), o = [];
  for (let x = Math.ceil(a / st) * st; x <= b + 1e-9; x += st) o.push(Math.abs(x) < 1e-9 ? 0 : x);
  return o;
}
function sized(draw) {
  const box = h('div');
  let w0 = 0;
  const ro = new ResizeObserver(() => { const w = box.clientWidth; if (w && w !== w0) { w0 = w; box.replaceChildren(draw(w)); } });
  ro.observe(box);
  return box;
}
// Estimación con intervalo: punto = media, línea = intervalo. Una fila por elemento.
function forest(rows, unit = 'bb/100', dg = 1) {
  return sized(w => {
    // si los nombres no caben a la izquierda, cada uno va encima de su línea
    const need = Math.max(...rows.map(r => r.label.length)) * 7.4 + 12, over = need > w * .48, lw = over ? 6 : Math.max(110, need), rw = over ? 6 : 74, rh = over ? 46 : 30, H = rows.length * rh + 30;
    const val = rows.some(r => r.v < 0) || unit.startsWith('bb/100') ? sg : nf;
    let lo = Math.min(0, ...rows.map(r => Math.max(r.v - r.r, r.v * 3 - 60))), hi = Math.max(0, ...rows.map(r => Math.min(r.v + r.r, r.v * 3 + 60)));
    const pad = (hi - lo) * .05 || 1; lo -= pad; hi += pad;
    const x = v => lw + (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * (w - lw - rw), g = s('svg', { width: w, height: H, role: 'img', 'aria-label': 'Resultados con intervalo en ' + unit });
    for (const t of ticks(lo, hi, w < 500 ? 3 : 6)) {
      g.append(s('line', { x1: x(t), x2: x(t), y1: 0, y2: H - 24, stroke: t ? 'var(--line)' : 'var(--ink)', 'stroke-width': t ? 1 : 1.5 }), s('text', { x: x(t), y: H - 6, 'text-anchor': 'middle' }, nf(t, hi - lo < 1 ? 2 : hi - lo < 6 ? 1 : 0)));
    }
    rows.forEach((r, i) => {
      const y = i * rh + (over ? 33 : rh / 2), ty = over ? i * rh + 18 : y + 4, c = r.color || 'var(--s1)';
      const max = Math.floor((w - 74) / 7.4), lab = over && r.label.length > max ? r.label.slice(0, max - 1) + '…' : r.label;
      g.append(s('text', { x: 0, y: ty, class: 'lab' }, lab), s('line', { x1: x(r.v - r.r), x2: x(r.v + r.r), y1: y, y2: y, stroke: c, 'stroke-width': 2, 'stroke-linecap': 'round' }),
        s('circle', { cx: x(r.v), cy: y, r: 5, fill: r.hollow ? 'var(--bg)' : c, stroke: c, 'stroke-width': 2 }), s('text', { x: w, y: ty, 'text-anchor': 'end', class: 'lab' }, val(r.v, dg)));
      const hit = s('rect', { x: 0, y: i * rh, width: w, height: rh, fill: 'transparent' });
      const show = e => tip(e, `${r.label}\n${val(r.v, dg)}${r.r ? ' ± ' + nf(r.r, dg) : ''} ${unit}${r.note ? '\n' + r.note : ''}`);
      hit.addEventListener('pointermove', show); hit.addEventListener('pointerleave', () => tip());
      if (r.click) { hit.style.cursor = 'pointer'; hit.addEventListener('click', r.click); }
      g.append(hit);
    });
    return g;
  });
}
// Líneas con cursor. series: [{name,color,pts:[[x,y,r?]]}]
function lines(series, { H = 260, xl = '', yl = '', fx = big, dots } = {}) {
  const box = sized(w => {
    const all = series.flatMap(q => q.pts), L = 52, B = 40, xs = all.map(p => p[0]);
    let x0 = Math.min(...xs), x1 = Math.max(...xs), ys = all.flatMap(p => [p[1]]).sort((a, b) => a - b);
    const q = f => ys[Math.floor(f * (ys.length - 1))];
    let y0 = Math.min(0, dots ? ys[0] : q(.01)), y1 = Math.max(0, dots ? ys.at(-1) : q(.99)); const pd = (y1 - y0) * .1 || 1; y0 -= y0 < 0 ? pd : 0; y1 += pd;
    if (x1 === x0) { x0 -= 1; x1 += 1; }
    const x = v => L + (v - x0) / (x1 - x0) * (w - L - 12), y = v => 8 + (y1 - Math.max(y0, Math.min(y1, v))) / (y1 - y0) * (H - B - 8), g = s('svg', { width: w, height: H, role: 'img', 'aria-label': yl });
    for (const t of ticks(y0, y1)) g.append(s('line', { x1: L, x2: w - 12, y1: y(t), y2: y(t), stroke: t ? 'var(--line)' : 'var(--ink)' }), s('text', { x: L - 6, y: y(t) + 4, 'text-anchor': 'end' }, nf(t, Math.abs(y1 - y0) < 5 ? 1 : 0)));
    for (const t of ticks(x0, x1, w < 500 ? 3 : 6)) { const last = x(t) > w - 30; g.append(s('text', { x: last ? w : x(t), y: H - B + 18, 'text-anchor': last ? 'end' : 'middle' }, fx(t))); }
    g.append(s('text', { x: w - 12, y: H - 4, 'text-anchor': 'end' }, xl));
    for (const q of series) {
      if (q.pts[0]?.[2] != null && dots) for (const p of q.pts) g.append(s('line', { x1: x(p[0]), x2: x(p[0]), y1: y(p[1] - p[2]), y2: y(p[1] + p[2]), stroke: q.color, 'stroke-width': 2, opacity: .45 }));
      g.append(s('polyline', { points: q.pts.map(p => x(p[0]) + ',' + y(p[1])).join(' '), fill: 'none', stroke: q.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
      if (dots) for (const p of q.pts) g.append(s('circle', { cx: x(p[0]), cy: y(p[1]), r: 4.5, fill: q.color, stroke: 'var(--bg)', 'stroke-width': 2 }));
    }
    const cur = s('line', { y1: 8, y2: H - B, stroke: 'var(--mut)', opacity: 0 }); g.append(cur);
    g.addEventListener('pointermove', e => {
      const mx = e.clientX - g.getBoundingClientRect().left, v = x0 + (mx - L) / (w - L - 12) * (x1 - x0);
      const near = q => q.pts.reduce((a, b) => Math.abs(b[0] - v) < Math.abs(a[0] - v) ? b : a);
      const n = near(series[0]); cur.setAttribute('x1', x(n[0])); cur.setAttribute('x2', x(n[0])); cur.setAttribute('opacity', 1);
      tip(e, `${fx(n[0])} ${xl}\n` + series.map(q => { const p = near(q); return `${q.name}: ${sg(p[1])}${p[2] != null ? ' ± ' + nf(p[2]) : ''}`; }).join('\n'));
    });
    g.addEventListener('pointerleave', () => { tip(); cur.setAttribute('opacity', 0); });
    return g;
  });
  return h('div', {}, yl && h('div', { class: 'mut sm' }, yl), series.length > 1 && h('div', { class: 'legend' }, series.map(q => h('span', {}, h('i', { style: 'background:' + q.color }), q.name))), box);
}
const RK = '23456789TJQKA';
function rangeGrid(g) {
  const o = h('div', { class: 'grid13' });
  for (let r = 12; r >= 0; r--) for (let c = 12; c >= 0; c--) {
    const a = Math.max(r, c), b = Math.min(r, c), su = c < r, i = r === c ? r * 13 + r : su ? a * 13 + b : b * 13 + a, v = Math.min(1, g[i]);
    const n = RK[a] + RK[b] + (r === c ? '' : su ? 's' : 'o');
    o.append(h('span', { style: `background:color-mix(in srgb,var(--s1) ${Math.round(v * 100)}%,var(--soft));color:${v > .55 ? '#fff' : 'var(--ink)'}`, onpointermove: e => tip(e, `${n}: ${nf(v * 100, 0)} %`), onpointerleave: () => tip() }, n));
  }
  return o;
}
