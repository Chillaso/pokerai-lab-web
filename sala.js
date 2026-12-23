'use strict';
// La sala de juego. Es un cliente más de la API (docs/API.md): aquí no se decide nada, solo se pinta lo que cuenta el servidor.
// La página puede estar en otro sitio que el servidor. Su dirección está en servidor.json y se vuelve a leer cuando deja de contestar,
// porque un túnel sin dominio cambia de dirección cada vez que se abre.
let API = '', KEY = '';
let ME = null, LOBBY = null, S = null; // cuenta, vestíbulo y mesa a la vista
const OPT = { sound: true, four: false, felt: 'verde', bb: false, humans: 1, bots: 5, stake: '2NL', clock: 25, fast: false };
try { Object.assign(OPT, JSON.parse(localStorage.sala || '{}')); KEY = localStorage.sesion || ''; } catch { }
const keep = () => { try { localStorage.sala = JSON.stringify(OPT); } catch { } document.body.dataset.felt = OPT.felt; document.body.classList.toggle('four', OPT.four); };
class Bad extends Error { constructor(code, m) { super(m); this.code = code; } }
async function where() { try { const r = await fetch('servidor.json?' + Date.now(), { cache: 'no-store' }); if (r.ok) API = ((await r.json()).api || '').replace(/\/$/, ''); } catch { } }
function signed(j) { KEY = j?.token || ''; try { KEY ? localStorage.sesion = KEY : localStorage.removeItem('sesion'); } catch { } return j; }
const call = (path, at = {}) => fetch(`${API}/api/${path}`, { ...at, headers: KEY ? { authorization: 'Bearer ' + KEY } : {} }).catch(e => { throw e.name === 'AbortError' ? e : Error('no hay conexión con el servidor'); });
async function api(path, body, signal) {
  const r = await call(path, body === undefined ? { signal } : { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), signal });
  // si contesta el túnel y no el servidor, no es JSON
  const j = await r.json().catch(() => { throw Error('el servidor no contesta'); });
  if (r.status === 401 && path !== 'login') { ME = null; signed(); leave(); gate(); }
  if (!r.ok) throw new Bad(r.status, j.error || 'algo ha fallado');
  return j;
}
const app = () => $('app');
const eur = c => (c / 100).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace('-', '−') + ' €';
const cash = c => OPT.bb && S ? nf(c / S.bb, c % S.bb ? 1 : 0) + ' BB' : eur(c);
const plus = c => (c > 0 ? '+' : '') + eur(c);
const euros = t => { const x = Number(String(t).replace(/[^\d.,]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isFinite(x) ? Math.round(x * 100) : NaN; };
let hush;
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(hush); hush = setTimeout(() => e.classList.remove('on'), 3200); }
const tryIt = f => async (...a) => { try { return await f(...a); } catch (e) { if (e.code !== 401) toast(e.message[0].toUpperCase() + e.message.slice(1)); } };
const suit = u => { const e = document.createElementNS(NS, 'svg'), k = document.createElementNS(NS, 'use'); k.setAttribute('href', '#' + u); e.append(k); e.setAttribute('viewBox', '0 0 32 32'); return e; };
const RANK = { T: '10', J: 'J', Q: 'Q', K: 'K', A: 'A' }, SUIT = { s: 'picas', h: 'corazones', d: 'diamantes', c: 'tréboles' };
const card = (c, cls = '') => c === '?' ? h('span', { class: 'card back ' + cls }) : h('span', { class: `card ${c[1]} ${cls}`, role: 'img', 'aria-label': `${RANK[c[0]] || c[0]} de ${SUIT[c[1]]}` }, h('b', {}, RANK[c[0]] || c[0]), suit(c[1]));
const two = t => t.match(/../g) || [];
const mini = t => h('span', { class: 'mini' }, two(t).map(c => card(c)));
const logo = () => h('span', { class: 'logo' }, suit('s'), 'pokerai-lab');
function ask(title, make) {
  const d = h('dialog', {}, h('div', { class: 'in' }));
  const close = () => d.close();
  d.firstChild.append(title && h('h2', {}, title) || '', ...[make(close)].flat(9).filter(Boolean));
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', e => { if (e.target === d) close(); });
  document.body.append(d); d.showModal();
  return d;
}
const field = (l, at) => h('label', { class: 'f' }, l, h('input', at));
const stepper = (v, lo, hi, on) => {
  const o = h('output', {}, v), set = x => { v = x; o.textContent = v; a.disabled = v <= lo(); b.disabled = v >= hi(); };
  const a = h('button', { type: 'button', 'aria-label': 'Menos', onclick: () => { set(v - 1); on(v); } }, '−'), b = h('button', { type: 'button', 'aria-label': 'Más', onclick: () => { set(v + 1); on(v); } }, '+');
  const e = h('span', { class: 'step' }, a, o, b); e.again = () => set(v); set(v); return e;
};

// ---------- entrada ----------
function gate(msg) {
  document.title = 'pokerai-lab';
  const code = location.hash.startsWith('#alta=') && location.hash.slice(6), er = h('p', { class: 'err sm', role: 'alert' }, msg || '');
  const f = h('form', { onsubmit: async e => {
    e.preventDefault(); const b = f.querySelector('button'); b.disabled = true; er.textContent = '';
    try {
      const v = Object.fromEntries(new FormData(f));
      ME = signed(await api(code ? 'setup' : 'login', code ? { ...v, code } : v));
      if (code) history.replaceState(null, '', '#mesas');
      go();
    } catch (x) { er.textContent = x.message[0].toUpperCase() + x.message.slice(1) + '.'; }
    b.disabled = false;
  } }, logo(), code && h('p', { class: 'sm mut' }, 'Crea la cuenta del administrador. Las demás las creas tú después desde la sala.'),
    field('Nombre', { name: 'name', autocomplete: 'username', autocapitalize: 'none', required: true, maxLength: 16 }), field('Contraseña', { name: 'password', type: 'password', autocomplete: code ? 'new-password' : 'current-password', required: true, minLength: code ? 10 : 1 }), er,
    h('button', { class: 'go wide' }, code ? 'Crear cuenta' : 'Entrar'), !code && h('p', { class: 'sm mut' }, 'Las cuentas las crea el administrador de la sala.'));
  fill(app(), h('div', { class: 'gate' }, f));
}

function offline(m) {
  fill(app(), h('div', { class: 'gate' }, h('div', {}, logo(), h('p', {}, `${m[0].toUpperCase() + m.slice(1)}.`), h('p', { class: 'sm mut' }, 'Puede que esté apagado o arrancando. Se vuelve a intentar solo.'), h('button', { class: 'go wide', onclick: () => go() }, 'Reintentar'))));
  clearTimeout(offline.t); offline.t = setTimeout(() => { if (!ME) go(); }, 5000);
}
// la dirección de la página que se manda a los demás
const home = () => ME.web || location.origin + location.pathname.replace(/\/$/, '');

// ---------- vestíbulo ----------
const PAGES = { mesas: 'Mesas', manos: 'Mis manos', resultados: 'Resultados', cuentas: 'Cuentas' };
let page = 'mesas', beat;
async function hall() {
  leave();
  document.title = 'pokerai-lab';
  page = PAGES[location.hash.slice(1)] && (location.hash !== '#cuentas' || ME.admin) ? location.hash.slice(1) : 'mesas';
  LOBBY = await api('play/lobby');
  const y = LOBBY.you, body = h('div', {});
  fill(app(), h('div', { class: 'hall' }, h('div', { class: 'head' }, logo(), h('button', { class: 'plain push', onclick: account, 'aria-label': `Cuenta de ${ME.name}` }, ME.name), h('span', { class: 'cash' }, h('span', { class: 'bal num' }, eur(y.balance)), y.seated > 0 && h('span', { class: 'sm mut' }, `y ${eur(y.seated)} en mesas`)),
    h('button', { class: 'go', onclick: cashier }, 'Añadir dinero')),
    h('nav', { class: 'tabs', 'aria-label': 'Secciones' }, Object.entries(PAGES).filter(([k]) => k !== 'cuentas' || ME.admin).map(([k, v]) => h('a', { href: '#' + k, 'aria-current': k === page ? 'page' : null }, v)), ME.admin && h('a', { href: API + '/panel', target: API ? '_blank' : null }, 'Motor')), body));
  app().querySelector('.tabs [aria-current]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  clearInterval(beat);
  await { mesas: tables, manos: hands, resultados: results, cuentas: users }[page](body);
}
const cashier = () => ask('Añadir dinero', close => {
  const i = h('input', { inputMode: 'decimal', value: '20,00', 'aria-label': 'Cantidad en euros' });
  return [h('p', { class: 'sm mut' }, 'El dinero es ficticio: puedes añadir el que quieras.'), i, h('div', { class: 'row' }, [5, 10, 20, 50].map(x => h('button', { onclick: () => { i.value = x + ',00'; } }, x + ' €'))),
    h('button', { class: 'go wide', onclick: tryIt(async () => { const c = euros(i.value); if (!(c > 0)) return toast('Indica una cantidad'); await api('play/deposit', { cents: c }); close(); toast(`Has añadido ${eur(c)}`); S ? 0 : hall(); }) }, 'Añadir')];
});
const account = () => ask(ME.name, close => {
  const f = h('form', { onsubmit: tryIt(async e => { e.preventDefault(); signed(await api('password', Object.fromEntries(new FormData(f)))); close(); toast('Contraseña cambiada'); }) },
    field('Contraseña actual', { name: 'old', type: 'password', autocomplete: 'current-password', required: true }), field('Contraseña nueva (10 caracteres o más)', { name: 'new', type: 'password', autocomplete: 'new-password', required: true, minLength: 10 }), h('button', {}, 'Cambiar contraseña'));
  return [f, h('button', { onclick: tryIt(async () => { await api('logout', {}); close(); ME = null; signed(); gate(); }) }, 'Cerrar sesión')];
});
function tables(el) {
  const st = () => LOBBY.stakes.find(x => x.id === OPT.stake) || LOBBY.stakes[0], max = LOBBY.seats, sum = h('p', { class: 'sm mut' });
  const list = h('div', { class: 'list' });
  const stakes = LOBBY.stakes.map(x => h('button', { 'aria-pressed': String(x.id === st().id), onclick: e => { OPT.stake = x.id; keep(); stakes.forEach(b => b.setAttribute('aria-pressed', b === e.currentTarget)); say(); } }, h('b', {}, x.id), h('span', {}, `${nf(x.sb / 100, 2)}/${eur(x.bb)}`)));
  const H = stepper(OPT.humans, () => 1, () => max - OPT.bots, v => { OPT.humans = v; both(); }), B = stepper(OPT.bots, () => OPT.humans > 1 ? 0 : 1, () => max - OPT.humans, v => { OPT.bots = v; both(); });
  const both = () => { keep(); H.again(); B.again(); say(); };
  const go = h('button', { class: 'go wide', onclick: tryIt(async () => {
    const x = st();
    if (LOBBY.you.balance < x.min) return cashier();
    const r = await api('play/tables', { stake: x.id, humans: OPT.humans, bots: OPT.bots, clock: OPT.clock, fast: OPT.fast, buyin: Math.min(x.max, LOBBY.you.balance) });
    open('#mesa/' + r.id);
  }) });
  const say = () => {
    const x = st(), n = OPT.humans - 1;
    go.textContent = LOBBY.you.balance < x.min ? 'Añade dinero para jugar' : `Jugar ${x.id}`;
    sum.textContent = (n ? `La mesa empieza cuando ${n > 1 ? `lleguen las otras ${n} personas` : 'llegue la otra persona'}. Te daremos un enlace para invitar. ` : '') + (LOBBY.you.balance < x.min ? '' : `Te sientas con ${eur(Math.min(x.max, LOBBY.you.balance))}. `) + `Comisión: ${LOBBY.rake.pct} % de cada bote que ve el flop, ${eur(LOBBY.rake.cap)} como mucho.`;
  };
  const draw = () => fill(list, LOBBY.tables.length ? LOBBY.tables.map(t => h('div', { class: 'item' }, h('div', {}, h('b', {}, `${t.stake} · ${t.name}`), h('div', { class: 'sm mut' }, `${t.people.join(', ') || 'Nadie sentado'} · ${t.bots} ${t.bots === 1 ? 'bot' : 'bots'}${t.open ? ` · ${t.open === 1 ? 'falta 1 persona' : `faltan ${t.open} personas`}` : ''}`)),
    h('button', { class: 'push', onclick: () => open('#mesa/' + t.id) }, t.mine ? 'Volver' : 'Entrar'))) : h('p', { class: 'mut' }, 'No tienes ninguna mesa abierta. A la mesa de otra persona se entra con el enlace que te mande.'));
  fill(el, h('div', { class: 'two' }, h('section', { class: 'box' }, h('h2', {}, 'Abrir una mesa'), h('div', { class: 'stakes' }, stakes),
    h('div', { class: 'set' }, h('span', {}, 'Personas, contándote'), H, h('span', {}, 'Bots del motor'), B,
      h('span', {}, 'Tiempo para decidir'), h('select', { 'aria-label': 'Tiempo para decidir', onchange: e => { OPT.clock = +e.target.value; keep(); } }, [[15, '15 segundos'], [25, '25 segundos'], [60, '1 minuto'], [0, 'Sin límite']].map(([v, t]) => h('option', { value: v, selected: v === OPT.clock }, t))),
      h('label', { for: 'fast', htmlFor: 'fast' }, 'Bots rápidos'), h('input', { type: 'checkbox', id: 'fast', checked: OPT.fast, onchange: e => { OPT.fast = e.target.checked; keep(); } })),
    go, h('div', { style: 'height:10px' }), sum), h('section', {}, h('h2', {}, 'Mesas abiertas'), list)));
  say(); draw();
  beat = setInterval(async () => { if (document.hidden) return; try { const l = await api('play/lobby'); if (JSON.stringify(l.tables) !== JSON.stringify(LOBBY.tables)) { LOBBY = l; draw(); } } catch { } }, 4000);
}
const when = t => new Date(t * 1000).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
async function download(q) {
  const r = await call('play/export?' + q);
  if (!r.ok) throw Error((await r.json()).error);
  const u = URL.createObjectURL(await r.blob()), a = h('a', { href: u, download: (r.headers.get('content-disposition') || '').match(/filename="(.+?)"/)?.[1] || 'manos.jsonl' });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}
async function hands(el) {
  let all = 0, l = [], total = 0, sel;
  const body = h('tbody'), side = h('div', {}), more = h('button', { onclick: tryIt(() => load()) }, 'Ver más'), count = h('p', { class: 'mut sm' });
  const file = h('input', { type: 'file', accept: '.jsonl,.json,.txt', hidden: true, onchange: tryIt(async e => {
    const f = e.target.files[0]; if (!f) return;
    const r = await api('play/import', await f.text()); e.target.value = '';
    toast(`${r.new} manos nuevas, ${r.known} que ya estaban${r.bad ? ` y ${r.bad} que no valen` : ''}`); reset();
  }) });
  const load = async () => {
    const r = await api(`play/hands?limit=60&skip=${l.length}&all=${all}`); l.push(...r.hands); total = r.total;
    count.textContent = total ? `${big(total)} ${total === 1 ? 'mano' : 'manos'}` : 'Aún no hay manos guardadas. Cada mano que juegues aparecerá aquí al terminar.'; more.hidden = l.length >= total;
    fill(body, l.map(x => h('tr', { class: 'pick' + (x.id === sel ? ' cur' : ''), tabIndex: 0, onclick: e => show(x.id, e.currentTarget), onkeydown: e => e.key === 'Enter' && show(x.id, e.currentTarget) }, h('td', { class: 'sm' }, when(x.ts), h('div', { class: 'mut' }, all ? x.who.join(', ') : x.stake)), h('td', {}, x.hole && mini(x.hole)), h('td', {}, mini(x.board)), h('td', { class: 'num ' + (x.net > 0 ? 'up' : x.net < 0 ? 'down' : '') }, x.net == null ? '' : plus(x.net)))));
  };
  const reset = () => { l = []; return load(); };
  const show = tryIt(async (id, tr) => { sel = id; body.querySelectorAll('.cur').forEach(x => x.classList.remove('cur')); tr.classList.add('cur'); await handView(side, id); if (innerWidth < 860) side.scrollIntoView({ behavior: 'smooth' }); });
  fill(el, h('div', { class: 'row', style: 'margin-bottom:14px' }, h('button', { class: 'go', onclick: tryIt(() => download(`format=jsonl${all ? '&who=all' : ''}`)) }, ME.admin ? 'Exportar para el motor' : 'Exportar mis manos'), ME.admin && h('button', { onclick: tryIt(() => download(`format=phh${all ? '&who=all' : ''}`)) }, 'Exportar en PHH'),
    ME.admin && [h('button', { onclick: () => file.click() }, 'Importar'), file, h('label', { class: 'row sm' }, h('input', { type: 'checkbox', onchange: tryIt(e => { all = +e.target.checked; return reset(); }) }), 'De todos los jugadores')]),
    count, h('div', { class: 'two' }, h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Cuándo'), h('th', {}, 'Tus cartas'), h('th', {}, 'Mesa'), h('th', { class: 'num' }, 'Resultado'))), body), more), side));
  await load();
}
const DID = { fold: 'se retira', check: 'pasa', call: 'iguala', bet: 'apuesta', raise: 'sube a' };
const SRC = { gente: 'de memoria, contra gente', equilibrio: 'de memoria, equilibrada', solver: 'solución exacta calculada en el momento', 'búsqueda': 'búsqueda en vivo', parecida: 'la situación más parecida que practicó', regla: 'regla prudente' };
const OPTS = { fold: 'retirarse', call: 'pasar o igualar', raise_xs: 'apuesta mínima', raise_s: 'subida pequeña', raise_m: 'subida media', raise_l: 'subida grande', allin: 'all-in' };
async function handView(el, id, full) {
  const x = await api(`play/hands/${id}${full ? '?full=1' : ''}`), P = x.players, out = h('div', {}), note = h('p', { class: 'sm' });
  let st = -1;
  for (const a of x.acts) {
    while (st < a.st) { st++; out.append(h('div', { class: 'street' }, ['Preflop', 'Flop', 'Turn', 'River'][st], st > 0 && mini(x.board.slice(0, 4 + 2 * st)))); }
    out.append(h('div', { class: 'move' }, h('b', {}, P[a.p].name), ` ${DID[a.t]}${a.t === 'fold' || a.t === 'check' ? '' : ' ' + eur(a.to ?? a.put)}${a.how ? ` (${a.how})` : ''}`, h('span', { class: 'mut sm' }, ` · bote ${eur(a.pot)}`)));
    const w = a.why; if (w?.error) out.append(h('p', { class: 'think' }, `El motor falló: ${w.error}`)); else if (w) out.append(h('p', { class: 'think' }, w.options.filter(o => o.p > .005).sort((p, q) => q.p - p.p).map(o => `${OPTS[o.id]} ${nf(o.p * 100, 0)} %`).join(', ') + `. ${SRC[w.source] || w.source}${w.robots ? ', porque solo quedaban máquinas' : ''}.`));
  }
  if (x.board.length > (st > 0 ? 4 + 2 * st : 0)) out.append(h('div', { class: 'street' }, 'Cartas hasta el final', mini(x.board)));
  fill(el, h('h3', {}, `Mano ${x.id}`), h('p', { class: 'sm mut' }, `${x.stake} · ${when(x.ts)} · comisión ${eur(x.rake)}`),
    h('table', {}, P.map((p, i) => h('tr', {}, h('td', {}, p.name, i === x.button && h('span', { class: 'mut sm' }, ' · botón')), h('td', {}, p.hole ? mini(p.hole) : h('span', { class: 'mut sm' }, 'no enseñó')), h('td', { class: 'num ' + (p.net > 0 ? 'up' : p.net < 0 ? 'down' : '') }, plus(p.net))))), out,
    ME.admin && h('div', { class: 'row', style: 'margin-top:14px' }, !full && h('button', { onclick: tryIt(() => handView(el, id, 1)) }, 'Ver todas las cartas y qué pensó el motor'),
      h('button', { onclick: tryIt(async () => { note.textContent = 'Volviendo a jugarla…'; const v = await api(`play/hands/${id}/verify`, {}); note.textContent = `Baraja, reglas y dinero, correctos. ${v.decisions ? (v.different.length ? `${v.different.length} de ${v.decisions} decisiones del motor saldrían distintas${v.same_program ? ': es un fallo' : ', porque se jugó con otra versión'}.` : v.decisions === 1 ? 'La decisión del motor sale igual.' : `Las ${v.decisions} decisiones del motor salen iguales.`) : 'El motor no llegó a decidir nada.'}`; }) }, 'Comprobar')), note);
}
async function results(el) {
  const r = await api('play/results'), a = r.all, n = a.hands;
  if (!n) return fill(el, h('p', { class: 'mut' }, 'Todavía no has jugado ninguna mano.'));
  const m = a.margin, sure = m != null && Math.abs(a.bb100) > m, R = r.read;
  fill(el, h('p', { class: 'mut' }, sure ? (a.bb100 > 0 ? 'Vas ganando, y ya no es solo suerte' : 'Vas perdiendo, y ya no es solo mala suerte') : 'Todavía no se puede saber quién juega mejor'), h('div', { class: 'hero num ' + (r.cents > 0 ? 'up' : r.cents < 0 ? 'down' : '') }, plus(r.cents)),
    h('p', { class: 'mut', style: 'max-width:65ch;margin-top:8px' }, sure ? `Tu resultado se sale del margen de la suerte después de ${big(n)} manos.` : `Con ${big(n)} ${n === 1 ? 'mano' : 'manos'} pesa más la suerte que el juego. ${m == null ? 'El margen se calcula a partir de 30 manos.' : `El margen es de ${nf(m, 0)} ciegas cada 100 manos y se irá estrechando.`}`),
    h('div', { class: 'stats num' }, [[sg(a.bb100, 1), `ciegas grandes cada 100 manos${m == null ? '' : `, ± ${nf(m, 0)}`}`], [sg(a.fair100, 1), 'lo mismo, sin la suerte de los all-in'], [big(n), n === 1 ? 'mano jugada' : 'manos jugadas'], [plus(r.bots_cents), 'los bots en tus manos']].map(([v, t]) => h('div', {}, h('b', {}, v), t))),
    r.line.length > 2 && lines([{ name: 'Resultado', color: 'var(--s1)', pts: r.line.map(x => [x[0], x[1]]) }, { name: 'Sin la suerte de los all-in', color: 'var(--s2)', pts: r.line.map(x => [x[0], x[2]]) }], { xl: 'manos', yl: 'Ciegas grandes ganadas', dots: false }),
    r.stakes.length > 1 && h('table', { style: 'margin-top:18px' }, h('tr', {}, h('th', {}, 'Mesa'), ['Manos', 'Ciegas cada 100', 'Dinero'].map(x => h('th', { class: 'num' }, x))), r.stakes.map(x => h('tr', {}, h('td', {}, x.stake), h('td', { class: 'num' }, big(x.hands)), h('td', { class: 'num' }, sg(x.bb100, 1) + (x.margin == null ? '' : ` ± ${nf(x.margin, 0)}`)), h('td', { class: 'num' }, plus(x.cents))))),
    h('h3', { style: 'margin:30px 0 6px' }, 'Qué ha aprendido el motor de ti'), h('p', { class: 'mut sm', style: 'max-width:70ch' }, `Lo deduce de tus ${big(R.decisions)} decisiones, que son públicas en la mesa. Nunca usa las cartas que no has enseñado. Los bots lo tienen en cuenta para jugar contra ti.`),
    h('div', { class: 'stats num' }, [['juegas', 0], ['subes antes del flop', 1], ['resubes', 2], ['te retiras ante una apuesta', 3]].map(([t, i]) => h('div', {}, h('b', {}, nf(R.classic[i], 0) + ' %'), `${t} (lo habitual: ${nf(R.usual[i], 0)} %)`))),
    R.types.map(t => h('p', { class: 'sm', style: 'margin:6px 0;max-width:75ch' }, h('b', {}, `${t.name}, ${nf(t.p * 100, 0)} %. `), h('span', { class: 'mut' }, t.about))), R.robot > .5 && h('p', { class: 'sm' }, `Además, juegas como una máquina (${nf(R.robot * 100, 0)} %), así que usa contra ti su estrategia más sólida.`));
}
async function users(el) {
  const l = await api('users');
  const secret = (n, p) => ask(`Cuenta de ${n}`, close => [h('p', {}, 'Contraseña:'), h('code', { style: 'font-size:20px;user-select:all;-webkit-user-select:all' }, p), h('p', { class: 'sm mut' }, 'Solo se muestra esta vez. Pásasela junto con la dirección de la sala; podrá cambiarla tocando su nombre, arriba.'), h('button', { class: 'go', onclick: tryIt(async () => { await navigator.clipboard.writeText(`${home()}\nNombre: ${n}\nContraseña: ${p}`); toast('Copiado'); }) }, 'Copiar los datos de acceso'), h('button', { onclick: close }, 'Listo')]);
  const f = h('form', { class: 'row', onsubmit: tryIt(async e => { e.preventDefault(); const v = new FormData(f), r = await api('users', { name: v.get('name'), admin: v.has('admin') }); await users(el); secret(r.name, r.password); }) },
    h('input', { name: 'name', placeholder: 'Nombre', required: true, maxLength: 16, 'aria-label': 'Nombre de la cuenta', autocapitalize: 'none' }), h('label', { class: 'row sm' }, h('input', { type: 'checkbox', name: 'admin' }), 'Administrador'), h('button', { class: 'go' }, 'Crear cuenta'));
  fill(el, h('h2', {}, 'Cuentas'), h('p', { class: 'mut sm', style: 'margin:6px 0 14px;max-width:70ch' }, 'Nadie puede registrarse: solo entra quien tenga una cuenta creada aquí. Un administrador ve además el panel del motor y, cuando una mano termina, las cartas de todos.'), f,
    h('div', { class: 'list' }, l.map(u => h('div', { class: 'item' }, h('div', {}, h('b', {}, u.name), h('div', { class: 'sm mut' }, [u.admin && 'administrador', u.off ? 'cerrada' : u.used ? `última visita ${when(u.used)}` : 'aún no ha entrado'].filter(Boolean).join(' · '))),
      h('span', { class: 'push row' }, h('button', { onclick: tryIt(async () => { const r = await api('users/reset', { name: u.name }); secret(u.name, r.password); }) }, 'Nueva contraseña'), u.name !== ME.name && h('button', { onclick: tryIt(async () => { await api('users/close', { name: u.name, off: !u.off }); users(el); }) }, u.off ? 'Reabrir' : 'Cerrar'))))));
}

// ---------- sonidos, hechos aquí mismo ----------
let AC;
addEventListener('pointerdown', () => { try { AC ||= new (window.AudioContext || window.webkitAudioContext)(); if (AC.state !== 'running') AC.resume(); } catch { } });
function tone(f, t = 0, d = .12, v = .12, type = 'sine') { const o = AC.createOscillator(), g = AC.createGain(), a = AC.currentTime + t; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, a); g.gain.exponentialRampToValueAtTime(1e-4, a + d); o.connect(g).connect(AC.destination); o.start(a); o.stop(a + d); }
function noise(t, d, v, f) { const n = AC.sampleRate * d | 0, b = AC.createBuffer(1, n, AC.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2; const q = AC.createBufferSource(), k = AC.createBiquadFilter(), g = AC.createGain(); k.type = 'bandpass'; k.frequency.value = f; g.gain.value = v; q.buffer = b; q.connect(k).connect(g).connect(AC.destination); q.start(AC.currentTime + t); }
const SND = { deal: () => [0, .09, .18].forEach(t => noise(t, .07, .5, 2600)), street: () => noise(0, .09, .6, 2200), bet: () => [0, .04, .09].forEach((t, i) => tone(2300 + 400 * i, t, .05, .07, 'triangle')), check: () => [0, .11].forEach(t => noise(t, .05, 1.2, 260)), fold: () => noise(0, .14, .3, 1400), turn: () => { tone(660, 0, .16); tone(880, .13, .24); }, late: () => tone(980, 0, .1, .15, 'square'), win: () => [523, 659, 784].forEach((f, i) => tone(f, i * .09, .25, .1)) };
const play = k => { if (OPT.sound && AC?.state === 'running' && !document.hidden) try { SND[k](); } catch { } };

// ---------- mesa ----------
let T = null; // lo que solo sabe esta pantalla: elementos, jugada preparada, reloj
const leave = () => { if (!T) return; T.stop.abort(); T.ro?.disconnect(); clearInterval(T.tick); T.lock?.release?.().catch(() => { }); T = S = null; };
// Sitios vistos desde quien mira, que siempre queda abajo; los demás, en el sentido de las agujas del reloj. En % del espacio
const WIDE = [[50, 81], [13, 65], [18, 21], [50, 13], [82, 21], [87, 65]], TALL = [[50, 86], [15, 64], [15, 28], [50, 10], [85, 28], [85, 64]];
const BETW = [[50, 60.5], [27.5, 58], [30, 34], [50, 29.5], [70, 34], [72.5, 58]], BETT = [[50, 62.500], [33, 58.500], [31, 22.500], [50, 23.500], [69, 22.500], [67, 58.500]];
const BTNW = [[60, 71], [24, 70], [27, 28], [58, 24], [73, 28], [76, 70]], BTNT = [[69, 82], [31, 69], [31, 33.500], [66, 13], [69, 33.500], [69, 69]];
async function sit(id) {
  leave(); clearInterval(beat);
  T = { id, since: 0, stop: new AbortController(), pre: null, size: null, key: '', commit: {}, first: true, seats: [] };
  const say = h('input', { placeholder: 'Escribe a la mesa', maxLength: 200, enterKeyHint: 'send', 'aria-label': 'Mensaje' });
  T.name = h('b', {}); T.info = h('span', {}); T.lines = h('div', { class: 'lines', role: 'log' }); T.mine = h('div', { class: 'mine' }); T.net = h('div', { class: 'net', hidden: true }, 'Sin conexión. Reintentando…');
  T.stage = h('div', { class: 'stage' }); T.talk = h('div', { class: 'talk' }, h('div', { class: 'row tool', style: 'padding:6px 10px' }, h('b', {}, 'Lo que ha pasado'), h('button', { class: 'plain', style: 'float:right', onclick: () => T.talk.classList.remove('open') }, 'Cerrar')), T.lines, h('form', { onsubmit: tryIt(async e => { e.preventDefault(); if (!say.value.trim()) return; const t = say.value; say.value = ''; await api(`play/tables/${id}/say`, { text: t }); }) }, say, h('button', {}, 'Enviar')));
  fill(app(), h('div', { class: 'room' }, h('div', { class: 'bar' }, h('div', { class: 't' }, T.name, T.info), T.ask = h('button', { onclick: invite, class: 'plain', hidden: true }, 'Invitar'), h('button', { class: 'plain tool', onclick: () => { T.talk.classList.toggle('open'); T.lines.scrollTop = 1e9; } }, 'Historial'), h('button', { onclick: options, class: 'plain' }, 'Opciones'), h('button', { onclick: quit }, 'Salir')),
    T.stage, h('div', { class: 'deck' }, T.talk, T.mine)));
  T.stage.append(T.net);
  T.ro = new ResizeObserver(() => { if (S) { layout(); paint(); } }); T.ro.observe(T.stage);
  T.tick = setInterval(clock, 100);
  const awake = async () => { try { T.lock = await navigator.wakeLock?.request('screen'); } catch { } };
  awake(); T.awake = awake;
  follow(T);
}
// Pregunta sin parar: el servidor contesta en cuanto pasa algo, o a los 25 segundos si no pasa nada
async function follow(t) {
  while (T === t) {
    const ctl = new AbortController(), off = () => ctl.abort();
    t.poll = ctl; t.stop.signal.addEventListener('abort', off);
    const dead = setTimeout(off, 40000);
    try {
      const j = await api('play/tables/' + t.id, { since: t.since, wait: t.net.hidden ? 25 : 0 }, ctl.signal);
      if (T !== t) return;
      t.net.hidden = true; t.since = j.seq; apply(j);
      if (j.closed) return bye('La mesa se ha cerrado.');
    } catch (e) {
      if (T !== t || e.code === 401) return;
      if (e.code) return bye(e.message[0].toUpperCase() + e.message.slice(1) + '.');
      if (!t.again) { t.net.hidden = false; await new Promise(k => setTimeout(k, 1200)); await where(); }
      t.again = false;
    } finally { clearTimeout(dead); t.stop.signal.removeEventListener('abort', off); }
  }
}
// un móvil que vuelve de otra aplicación tiene la conexión muerta: se abre otra sin esperar
document.addEventListener('visibilitychange', () => { if (!document.hidden && T) { T.again = true; T.poll?.abort(); T.awake(); } });
function bye(t) { leave(); ask('', close => [h('p', {}, t), h('button', { class: 'go', onclick: () => { close(); } }, 'Volver a la sala')]).addEventListener('close', () => open('#mesas')); }
const invite = tryIt(async () => {
  const url = `${home()}/#mesa/${T.id}`;
  if (navigator.share && matchMedia('(pointer:coarse)').matches) return navigator.share({ title: `Mesa de ${S.stake}`, url }).catch(() => { });
  try { await navigator.clipboard.writeText(url); toast('Enlace copiado'); } catch { ask('Enlace de la mesa', () => h('input', { value: url, readOnly: true, onfocus: e => e.target.select() })); }
});
const quit = () => {
  if (!S?.you) return open('#mesas');
  const x = S.seats[S.you.seat], busy = x.in && !x.folded && !S.over;
  ask('¿Salir de la mesa?', close => [h('p', {}, `Vuelven a tu cuenta los ${eur(x.stack)} que tienes delante.${busy ? ' Te retiras de la mano en curso.' : ''}${S.seats.filter(s => s.state === 'taken' && !s.bot).length === 1 ? ' Como no queda nadie más, la mesa se cierra.' : ''}`),
    h('button', { class: 'go', onclick: tryIt(async () => { await api(`play/tables/${T.id}/leave`, {}); close(); open('#mesas'); }) }, 'Salir'), h('button', { onclick: close }, 'Seguir jugando')]);
};
const post = (w, b) => api(`play/tables/${T.id}/${w}`, b);
const options = () => ask('Opciones', close => {
  const tick = (t, k, on) => h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: OPT[k], onchange: e => { OPT[k] = e.target.checked; keep(); on?.(); paint(); } }), t), y = S.you, x = y && S.seats[y.seat];
  let hu = S.humans, bo = S.bots;
  const H = stepper(hu, () => 1, () => 6 - bo, v => { hu = v; B.again(); }), B = stepper(bo, () => hu > 1 ? 0 : 1, () => 6 - hu, v => { bo = v; H.again(); });
  return [tick('Sonido', 'sound'), tick('Baraja de cuatro colores', 'four'), tick('Cantidades en ciegas grandes', 'bb', () => { T.key = ''; }),
    h('label', { class: 'f' }, 'Tapete', h('select', { onchange: e => { OPT.felt = e.target.value; keep(); } }, ['verde', 'azul', 'rojo'].map(f => h('option', { selected: f === OPT.felt }, f)))),
    y && [h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: y.auto, onchange: tryIt(e => post('options', { auto: e.target.checked })) }), 'Recargar solo hasta 100 ciegas'),
      h('button', { onclick: tryIt(async () => { await post('options', { out: !x.out }); close(); }) }, x.out ? 'Volver a jugar' : 'No repartirme en la próxima mano'), y.room > 0 && h('button', { onclick: () => { close(); refill(); } }, 'Añadir fichas')],
    S.owner === ME.name && [h('h3', {}, 'Tu mesa'), h('div', { class: 'set', style: 'margin:0' }, h('span', {}, 'Personas'), H, h('span', {}, 'Bots'), B), h('button', { onclick: tryIt(async () => { await post('config', { humans: hu, bots: bo }); close(); toast('Se aplica en la próxima mano'); }) }, 'Cambiar jugadores')], h('button', { class: 'plain', onclick: close }, 'Cerrar')];
});
const chooser = (title, text, lo, hi, btn, go) => ask(title, close => {
  const v = h('b', { class: 'bal num' }), i = h('input', { type: 'range', min: lo, max: hi, value: hi, 'aria-label': title, oninput: () => { v.textContent = eur(+i.value); } }); v.textContent = eur(hi);
  return [h('p', { class: 'mut sm' }, text), v, i, h('button', { class: 'go wide', onclick: tryIt(async () => { await go(+i.value); close(); }) }, btn)];
});
const balance = async () => (await api('play/lobby')).you.balance;
const refill = tryIt(async () => { const b = await balance(), m = Math.min(S.you.room, b); if (m < 1) return cashier(); chooser('Añadir fichas', `Tienes ${eur(b)} en tu cuenta.`, Math.min(m, S.bb), m, 'Añadir', async c => { await post('add', { cents: c }); }); });
const take = seat => tryIt(async () => { const b = await balance(), lo = 40 * S.bb, hi = Math.min(100 * S.bb, b); if (hi < lo) return cashier(); chooser('Sentarse', `Tienes ${eur(b)} en tu cuenta. En esta mesa se entra con entre ${eur(lo)} y ${eur(100 * S.bb)}.`, lo, hi, 'Sentarme', async c => { await post('sit', { seat, buyin: c }); }); })();

const wait4 = () => S.seats.filter(x => x.state === 'open').length;
const nameOf = i => S.seats[i]?.name || '…';
function line(t, cls) { const L = T.lines, end = L.scrollHeight - L.scrollTop - L.clientHeight < 60; L.append(h('p', { class: cls || '' }, t)); while (L.childElementCount > 400) L.firstChild.remove(); if (end || T.first) L.scrollTop = 1e9; }
async function hash(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
/// La huella publicada antes de repartir se rehace aquí con lo que se ha visto de la baraja. Si el servidor hubiera cambiado una carta, no saldría.
async function checkDeck(t, e) {
  if (!crypto.subtle || !t.commit[e.id]) return;
  const seals = await Promise.all(e.proof.map((x, i) => x.length === 2 ? hash(`${i}:${x[0]}:${x[1]}`) : x[0])), ok = await hash(seals.join('')) === t.commit[e.id];
  if (T !== t) return;
  if (ok) line('Baraja comprobada: es la sellada antes de repartir.', 'hd'); else { line('AVISO: la baraja de esta mano no es la que se selló.', 'err'); toast('La baraja no es la que se selló'); }
}
function told(e, old) {
  const n = e.name || nameOf(e.seat), mine = S.you?.seat === e.seat ? 'me' : '';
  switch (e.k) {
    case 'hand': T.commit[e.id] = e.commit; T.names = Object.fromEntries(e.seats.map(x => [x.seat, x.name])); line(`Mano ${e.no}`, 'hd'); if (!old) { play('deal'); T.pre = null; T.size = null; } break;
    case 'post': line(`${n} pone ${cash(e.cents)} (ciega ${e.what === 'sb' ? 'pequeña' : 'grande'})`, mine); break;
    case 'hole': line(['Tus cartas: ', mini(e.cards)], 'me'); break;
    case 'act': line(`${n} ${DID[e.t]}${e.t === 'fold' || e.t === 'check' ? '' : ' ' + cash(e.t === 'raise' ? e.to : e.put)}${e.allin ? ' y va all-in' : ''}${e.how === 'tiempo' ? ' (se le acabó el tiempo)' : e.how ? ` (${e.how})` : ''}`, mine);
      if (!old) { play({ fold: 'fold', check: 'check' }[e.t] || 'bet'); T.seats[e.seat].flash = [e.allin ? 'allin' : e.t, e.allin ? 'All-in' : { fold: 'Se retira', check: 'Pasa', call: 'Iguala', bet: 'Apuesta', raise: 'Sube' }[e.t], Date.now() + 1400]; if (e.t === 'fold') muck(e.seat); } break;
    case 'street': line([['', 'Flop ', 'Turn ', 'River '][e.st], mini(e.board)], 'hd'); if (!old) { play('street'); sweep(); } break;
    case 'show': line([`${n} enseña `, mini(e.cards), ` ${e.made}`], mine); break;
    case 'muck': line(`${n} no enseña`, mine); break;
    case 'back': line(`Vuelven a ${n} ${cash(e.cents)} que nadie igualó`, mine); break;
    case 'win': line(`${n} gana ${cash(e.cents)}${e.made ? ' con ' + e.made : ''}`, mine); if (!old) { sweep(); payout(e.seat); if (mine) play('win'); } break;
    case 'end': if (e.rake) line(`Comisión: ${cash(e.rake)}`, 'hd'); if (!old) checkDeck(T, e); break;
    case 'sit': line(`${n} se sienta con ${cash(e.stack)}`, 'hd'); break;
    case 'leave': line(`${n} se va con ${cash(e.cents)}`, 'hd'); break;
    case 'add': line(`${n} añade ${cash(e.cents)}`, 'hd'); break;
    case 'out': line(`${n} se ausenta`, 'hd'); break;
    case 'in': line(`${n} vuelve`, 'hd'); break;
    case 'say': line(`${e.name}: ${e.text}`, 'ch'); if (!old && e.name !== ME.name && !T.talk.classList.contains('open') && innerWidth <= 860) toast(`${e.name}: ${e.text}`); break;
  }
}
function apply(j) {
  const was = S; S = j; S.at = Date.now();
  if (!was) build();
  if (!was || was.you?.seat !== j.you?.seat) layout(); // al sentarse, la mesa gira para dejarte abajo
  T.ask.hidden = !wait4();
  T.name.textContent = `${j.stake} · ${j.name}`;
  T.info.textContent = `${nf(j.sb / 100, 2)}/${eur(j.bb)} · ${j.bots} ${j.bots === 1 ? 'bot' : 'bots'} · ${j.dealt} ${j.dealt === 1 ? 'mano' : 'manos'}`;
  const old = T.first; for (const e of j.events) told(e, old); T.first = false; T.lines.scrollTop = old ? 1e9 : T.lines.scrollTop;
  paint(); mine();
}
const at = (i, L) => { const k = S.you ? (i - S.you.seat + 6) % 6 : i; return (T.tall ? L[1] : L[0])[k]; };
const place = (e, [x, y]) => { e.style.left = x + '%'; e.style.top = y + '%'; };
function build() {
  T.felt = h('div', { class: 'felt' }); T.mark = h('div', { class: 'mark' }); T.board = h('div', { class: 'board' }); T.pot = h('div', { class: 'pot' }); T.dealer = h('div', { class: 'dealer', hidden: true }, 'D'); T.wait = h('div', { class: 'wait', hidden: true });
  T.stage.append(T.felt, T.mark, T.pot, T.board, T.dealer, T.wait);
  T.seats = S.seats.map((_, i) => { const q = { root: h('div', { class: 'seat' }), bet: h('div', { class: 'seat' }) }; T.stage.append(q.bet, q.root); return q; });
}
function layout() {
  const W = T.stage.clientWidth, H = T.stage.clientHeight; if (!W) return;
  T.tall = W < H * 1.15; const st = T.stage.style;
  st.setProperty('--u', (T.tall ? Math.min(W / 395, H / 560, 1.5) : Math.min(W / 960, H / 545, 1.6)) + 'px');
  st.setProperty('--bw', T.tall ? 51 : 58); st.setProperty('--hw', T.tall ? 66 : 62); st.setProperty('--ht', T.tall ? -46 : -38);
  Object.assign(T.felt.style, T.tall ? { inset: '11% 11% 13%' } : { inset: '14% 12.500% 20%' });
  T.felt.style.borderRadius = '999px'; T.pot.style.top = T.tall ? '31.500%' : '34.500%'; T.board.style.top = T.tall ? '47%' : '46.500%'; T.mark.style.top = T.tall ? '57%' : '58%';
  T.seats.forEach((q, i) => { place(q.root, at(i, [WIDE, TALL])); place(q.bet, at(i, [BETW, BETT])); });
}
const COLORS = [[10000, '#1b1b1d'], [2500, '#5b2d91'], [500, '#b3272d'], [100, '#e9e6dc'], [25, '#1d7a45'], [5, '#c33a3a'], [1, '#3d73c2']];
function chips(c) { const o = []; for (const [v, k] of COLORS) while (c >= v && o.length < 5) { c -= v; o.push(k); } return h('span', { class: 'chips' }, o.map((k, i) => h('i', { style: `--c:${k};bottom:calc(var(--u)*${i * 4})` }))); }
const HUE = n => [...n].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const INIT = n => (n.match(/[A-ZÁÉÍÓÚÑ]/g) || [n[0].toUpperCase()]).slice(0, 2).join('');
function paint() {
  if (!S || !T.seats.length) return;
  const wait = wait4();
  T.mark.textContent = `Hold’em sin límite\n${nf(S.sb / 100, 2)}/${eur(S.bb)}`; T.mark.style.whiteSpace = 'pre'; T.mark.hidden = T.tall || !S.hand;
  S.seats.forEach((x, i) => {
    const q = T.seats[i], me = S.you?.seat === i, sig = JSON.stringify([x.state, x.name, S.you && 1]);
    if (q.sig !== sig) {
      q.sig = sig; q.cards = null; q.flash = null;
      if (x.state === 'taken') {
        q.name = h('b', {}); q.stack = h('span', {}); q.time = h('i', { hidden: true }); q.hole = h('div', { class: 'hole' }); q.made = h('div', { class: 'made' });
        fill(q.root, h('div', { class: 'face', style: `background:hsl(${HUE(x.name)} 42% 38%)` }, INIT(x.name)), q.hole, h('div', { class: 'plate', title: x.bot ? 'Bot del motor' : 'Persona' }, q.name, q.stack, q.time), q.made);
      } else fill(q.root, x.state === 'open' && h('button', { class: 'free', disabled: !!S.you, onclick: () => take(i) }, S.you ? 'Libre' : 'Sentarse'));
    }
    if (x.state === 'taken') {
      q.root.className = `seat ${me ? 'me' : ''} ${S.to_act === i && !S.over ? 'on' : ''} ${x.won > 0 && S.over ? 'won' : ''} ${x.folded || x.out || (S.hand && !x.in) ? 'off' : ''}`;
      const f = S.over && x.won > 0 ? ['win', '+' + cash(x.won)] : q.flash && q.flash[2] > Date.now() ? q.flash : null;
      q.name.className = f ? f[0] : ''; q.name.textContent = f ? f[1] : x.name + (x.bot ? '' : me ? '' : ' ●');
      q.stack.textContent = x.allin && !x.stack ? 'All-in' : cash(x.stack);
      const c = x.folded && !(me && x.cards) ? '' : x.cards === 'back' ? '??' : x.cards || '', key = c && (S.hand + c + (me && x.folded));
      if (q.cards !== key) {
        const fresh = c && (!q.cards || !q.cards.startsWith(S.hand)), k = S.you ? (i - (S.button ?? 0) + 5) % 6 : i, p = at(i, [WIDE, TALL]);
        fill(q.hole, (c === '??' ? ['?', '?'] : two(c)).map((y, n) => { const e = card(y, (fresh ? 'deal' : y !== '?' && !me ? 'flip' : '') + (me && x.folded ? ' dim' : '')); if (fresh) { e.style.animationDelay = (k * 55 + n * 330) + 'ms'; e.style.setProperty('--fx', `calc(var(--u)*${(50 - p[0]) * 4})`); e.style.setProperty('--fy', `calc(var(--u)*${(45 - p[1]) * 4})`); } return e; }));
        q.cards = key;
      }
      q.made.textContent = x.made ? x.made : me && S.you.made && !x.folded && !S.over ? S.you.made : x.out ? (x.away ? 'Sin conexión' : 'Ausente') : x.wait ? 'Espera la ciega grande' : '';
      if (!(x.time)) q.time.hidden = !(S.to_act === i && S.time);
    }
    const b = x.state === 'taken' && x.bet > 0 ? x.bet : 0;
    if (q.was !== b + '|' + OPT.bb) { q.was = b + '|' + OPT.bb; const p = at(i, [WIDE, TALL]), z = at(i, [BETW, BETT]); fill(q.bet, b > 0 && h('div', { class: 'bet put', style: `--fx:calc(var(--u)*${(p[0] - z[0]) * 4});--fy:calc(var(--u)*${(p[1] - z[1]) * 4})` }, chips(b), cash(b))); }
  });
  const B = two(S.board || '');
  if (T.drawn !== S.hand + B.join('')) { const n = T.drawn?.startsWith(S.hand) ? T.board.childElementCount : 0; for (let i = n ? n : (T.board.replaceChildren(), 0); i < B.length; i++) { const e = card(B[i], 'flip'); e.style.animationDelay = (i - n) * 110 + 'ms'; T.board.append(e); } T.drawn = S.hand + B.join(''); }
  T.pot.hidden = !S.hand; if (S.hand) fill(T.pot, S.pot > 0 && chips(S.pot), `Bote ${cash(S.over ? S.pot : S.total)}`);
  T.dealer.hidden = S.button == null; if (S.button != null) place(T.dealer, at(S.button, [BTNW, BTNT]));
  const y = S.you && S.seats[S.you.seat];
  T.wait.hidden = !!S.hand;
  if (!S.hand) fill(T.wait, !S.dealt && wait ? [h('span', {}, `Esperando a ${wait === 1 ? 'una persona' : wait + ' personas'}. La mesa empieza cuando estéis todos.`), h('button', { class: 'go', onclick: invite }, 'Invitar con un enlace')] : y?.out ? h('span', {}, y.stack ? 'La mesa te espera.' : 'Te has quedado sin fichas.') : h('span', {}, S.you ? 'Repartiendo…' : 'Elige un sitio libre para jugar.'));
}
const flyer = (el, from, to) => { el.classList.add('fly'); place(el, from); T.stage.append(el); requestAnimationFrame(() => requestAnimationFrame(() => { place(el, to); el.style.opacity = .3; })); setTimeout(() => el.remove(), 420); };
const potAt = () => [50, T.tall ? 31.5 : 34.5];
const sweep = () => T.seats.forEach((q, i) => { const c = q.bet.querySelector('.chips'); if (c) flyer(c.cloneNode(true), at(i, [BETW, BETT]), potAt()); });
const payout = i => setTimeout(() => { if (S) flyer(chips(500 + (S.pot || 0)), potAt(), at(i, [WIDE, TALL])); }, 350);
const muck = i => { const e = h('div', { class: 'hole' }, card('?'), card('?')); e.style.marginTop = 0; flyer(e, at(i, [WIDE, TALL]), [50, 46]); };
function clock() {
  if (!S || !T.seats.length) return;
  T.seats.forEach(q => { if (q.flash && q.flash[2] <= Date.now()) { q.flash = null; paint(); } });
  const t = S.time, q = T.seats[S.to_act]; if (!t || !q?.time) return;
  const past = Date.now() - S.at, left = t.left - past, bank = left < 0 ? Math.max(0, t.bank + left) : t.bank;
  q.time.hidden = false; q.time.className = left > 0 ? '' : 'late'; q.time.style.transform = `scaleX(${left > 0 ? left / t.of : bank / 60000})`;
  if (S.to_act === S.you?.seat) {
    const s = Math.ceil((left > 0 ? left : bank) / 1000);
    if (T.clockEl) T.clockEl.textContent = left > 0 ? `${s} s` : `Tiempo extra: ${s} s`;
    if ((left <= 5000 && left > 0 || left <= 0 && bank <= 10000) && T.beep !== s) { T.beep = s; play('late'); }
  }
}

// ---------- tus mandos ----------
const send = (action, to) => tryIt(async () => {
  T.mine.querySelectorAll('button').forEach(b => { b.disabled = true; });
  try { await post('act', { hand: S.hand, turn: S.turn, action, to }); } catch (e) { T.key = ''; mine(); throw e; }
})();
function mine() {
  const y = S.you, x = y && S.seats[y.seat], a = y?.act, el = T.mine;
  document.title = a ? '¡Te toca! · pokerai-lab' : `${S.stake} · pokerai-lab`;
  const need = x && S.hand && !S.over ? Math.max(0, ...S.seats.map(s => s.bet || 0)) - (x.bet || 0) : 0;
  const key = JSON.stringify([S.hand, S.turn, !!a, S.over, x?.out, x?.folded, x?.in, x?.wait, x?.stack, y?.add, OPT.bb, need]);
  if (key === T.key) return; T.key = key; T.clockEl = null;
  if (!y) return fill(el, h('p', { class: 'mut' }, wait4() ? 'Estás mirando la mesa. Elige un sitio libre para sentarte.' : 'Estás mirando la mesa. No quedan sitios libres.'));
  if (a) {
    // la jugada preparada solo vale si la situación sigue siendo la que se vio al prepararla
    const p = T.pre; T.pre = null;
    if (p) { const free = !a.to_call; if (p.k === 'any' || p.k === 'call' && a.to_call <= p.c) return void send(free ? 'check' : 'call'); if (p.k === 'fold') return void send(free ? 'check' : 'fold'); }
    play('turn');
    return actions(el, a);
  }
  if (x.out || x.stack <= 0 && !x.in) return fill(el, h('div', { class: 'acts' }, x.stack + y.add > 0 && h('button', { onclick: tryIt(() => post('options', { out: false })) }, 'Volver a jugar'), y.room > 0 && h('button', { onclick: refill }, x.stack ? 'Añadir fichas' : 'Recargar')));
  if (x.in && !x.folded && !S.over && !x.allin && S.to_act != null) {
    const mk = (k, t, c) => h('button', { 'aria-pressed': String(T.pre?.k === k), onclick: () => { T.pre = T.pre?.k === k ? null : { k, c }; T.key = ''; mine(); } }, t);
    if (T.pre?.k === 'call' && need > T.pre.c) T.pre = null;
    return fill(el, h('div', { class: 'early' }, mk('fold', need ? 'Retirarme' : 'Pasar o retirarme'), mk('call', need ? `Igualar ${cash(Math.min(need, x.stack))}` : 'Pasar', need), mk('any', 'Igualar lo que sea')));
  }
  fill(el, h('p', { class: 'mut', style: 'text-align:center;padding:10px' }, x.wait ? 'Entras cuando te llegue la ciega grande.' : x.folded && S.hand && !S.over ? 'Te has retirado de esta mano.' : ''));
}
function actions(el, a) {
  const can = a.can_raise, bb = S.bb, fit = v => Math.max(a.min_to, Math.min(a.max_to, Math.round(v)));
  const word = () => T.size >= a.max_to ? 'All-in' : a.cur ? 'Subir a' : 'Apostar';
  let v = h('small', {}), wd = h('span', {}), r, i;
  const set = (x, typing) => { T.size = fit(x || a.min_to); wd.textContent = word(); v.textContent = cash(T.size); if (r) r.value = T.size; if (i && !typing) i.value = nf(T.size / 100, 2); };
  // un bote: igualar y subir lo que haya en el centro después
  const part = f => a.cur + (a.pot) * f, open = S.street === 0;
  const pre = can && h('div', { class: 'pre' }, (open ? [['Mín', a.min_to], ['2,5 BB', 2.5 * bb], ['3 BB', 3 * bb], ['Bote', part(1)], ['All-in', a.max_to]].filter(([t, z]) => !t.endsWith('BB') || z >= a.min_to && a.cur <= bb).concat(a.cur > bb ? [['×3', 3 * a.cur]] : []).sort((p, q) => p[1] - q[1]) : [['⅓', part(1 / 3)], ['½', part(.5)], ['¾', part(.75)], ['Bote', part(1)], ['All-in', a.max_to]]).map(([t, z]) => h('button', { onclick: () => set(z) }, t)));
  if (can) {
    r = h('input', { type: 'range', min: a.min_to, max: a.max_to, 'aria-label': 'Tamaño de la apuesta', oninput: () => set(+r.value) }); i = h('input', { type: 'text', inputMode: 'decimal', 'aria-label': 'Cantidad en euros', oninput: () => { const c = euros(i.value); if (c > 0) set(c, true); }, onblur: () => set(T.size), onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); send('raise', T.size); } } });
    r.addEventListener('wheel', e => { e.preventDefault(); set(T.size - Math.sign(e.deltaY) * Math.max(1, bb / 2)); }, { passive: false });
  }
  T.clockEl = h('span', { class: 'mut sm num clk' });
  fill(el, T.clockEl, pre, can && h('div', { class: 'size' }, h('button', { 'aria-label': 'Menos', onclick: () => set(T.size - Math.max(1, bb / 2)) }, '−'), r, h('button', { 'aria-label': 'Más', onclick: () => set(T.size + Math.max(1, bb / 2)) }, '+'), i),
    h('div', { class: 'acts' + (can && a.to_call ? ' many' : '') }, a.to_call > 0 && h('button', { onclick: () => send('fold') }, 'Retirarse'), h('button', { onclick: () => send(a.to_call ? 'call' : 'check') }, a.to_call ? ['Igualar', h('small', {}, cash(a.to_call))] : 'Pasar'), can && h('button', { onclick: () => send(a.cur ? 'raise' : 'bet', T.size) }, wd, v)));
  if (can) set(open ? (a.cur <= bb ? Math.max(2.5 * bb + (a.pot - 2.5 * bb > 0 ? a.pot - 2.5 * bb : 0), a.min_to) : 3 * a.cur) : part(.5));
}
addEventListener('keydown', e => {
  if (!S?.you?.act || e.target.closest?.('input,select,textarea,dialog') || e.metaKey || e.ctrlKey || e.altKey) return;
  const a = S.you.act, k = e.key.toLowerCase();
  if (k === 'f' && a.to_call) send('fold'); else if (k === 'c' || k === ' ') { e.preventDefault(); send(a.to_call ? 'call' : 'check'); } else if (k === 'r' && a.can_raise) send(a.cur ? 'raise' : 'bet', T.size);
});

// ---------- por dónde se va ----------
// Todo va detrás de «#»: así un enlace a una mesa funciona en cualquier alojamiento de páginas estáticas
const open = p => { location.hash === p ? go() : location.hash = p; };
const go = tryIt(async () => {
  keep();
  if (!ME) {
    await where();
    try { ME = await api('me'); } catch (e) { return e.code !== 401 ? offline(e.message) : gate(location.hash.startsWith('#alta=') || e.message.startsWith('entra') ? '' : e.message[0].toUpperCase() + e.message.slice(1) + '.'); }
  }
  if (location.hash === '#panel' && !API && ME.admin) return location.replace('panel');
  const m = location.hash.match(/^#mesa\/(\w+)$/);
  await (m ? sit(m[1]) : hall());
});
addEventListener('hashchange', go);
if (top === self) go(); // metida dentro de otra página no se enseña: podría ser un engaño
