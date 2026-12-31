/* Shared by editor.html and index.html: reads raw menu text, draws the print and online versions. */
(function () {
  'use strict';
  const SECTIONS = { suppe: 'Suppe', haupt: 'Hauptgerichte', dessert: 'Desserts', extra: 'Extra', angebot: 'Tagesangebot' };
  const ALLERGENS = { A: 'Gluten', B: 'Krebstiere', C: 'Ei', D: 'Fisch', E: 'Erdnuss', F: 'Soja', G: 'Milch', H: 'Schalenfrüchte', L: 'Sellerie', M: 'Senf', N: 'Sesam', O: 'Sulfite', P: 'Lupinen', R: 'Weichtiere' };


  /* Ingredients that normally bring an allergen. Only used for a reminder, never filled in automatically. */
  const HINTS = [
    [/faschiert|laibchen|paniert|panko|schnitzel.*gebacken/i, 'AC'], [/nudel|pasta|pasticcio|lasagne|spaghetti|teig|knödel|pita|palatschinken|frittaten/i, 'A'],
    [/tzatziki|rahm|obers|käse|grana|parmesan|bechamel|béchamel|schlag|mousse|butter|feta|mozzarella/i, 'G'], [/mousse|galaktoboureko|palatschinken|mayonnaise|frittaten/i, 'C'],
    [/lachs|fisch|forelle|zander|dorade|sardelle/i, 'D'], [/garnele|shrimp|scampi/i, 'B'], [/erdn[uü]ss/i, 'E'], [/soja|tofu/i, 'F'],
    [/waln[uü]ss|haseln[uü]ss|mandel|pistazie/i, 'H'], [/sellerie/i, 'L'], [/senf/i, 'M'], [/sesam/i, 'N'], [/muschel|calamari|kalamari|tintenfisch/i, 'R']
  ];
  const HEADINGS = [[/^(tages)?suppen?$/i, 'suppe'], [/^(hauptgerichte?|hauptspeisen?|mittagsmen[uü])$/i, 'haupt'], [/^(desserts?|nachspeisen?|nachtisch|süßes)$/i, 'dessert'], [/^extras?$/i, 'extra'], [/^tagesangebot(\s+inkl.*)?$/i, 'angebot']];
  const DESSERT = /mousse|palatschinken|tiramis|kuchen|torte|kaiserschmarrn|galakt|galata|baklava|panna ?cotta|(apfel|topfen|marillen|kirsch)-?strudel|pudding|creme br[uû]l|crème br|\beis(becher)?\b|vanille/i;
  const SPLIT = /\s(?=(?:mit|dazu|im|in|an|auf|gefüllt|gefüllte|knusprig|gebacken|gratiniert|serviert)(?:\s|$))/i;

  const clean = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  /* Like clean, but keeps line breaks set by the user. */
  const lines = s => String(s == null ? '' : s).split(/\r?\n/).map(clean).filter(Boolean).join('\n');
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const key = s => clean(s).toLowerCase();
  function price(s) {
    const m = clean(s).replace(/€/g, '').trim().match(/^(\d{1,3})(?:[.,](\d{1,2}|-+))?$/);
    if (!m) return clean(s).replace(/€/g, '').trim();
    return m[1] + ',' + (/^\d+$/.test(m[2] || '') ? m[2].padEnd(2, '0') : '00');
  }
  function allergens(s) { return [...new Set((String(s || '').toUpperCase().match(/[A-Z]/g) || []).filter(c => ALLERGENS[c]))].sort(); }
  function wordPairs(text) {
    return text.split('\n').filter(l => !/^\s*#/.test(l)).map(l => { const i = l.indexOf('='); return i < 1 ? null : [clean(l.slice(0, i)), clean(l.slice(i + 1))]; })
      .filter(p => p && p[0] && p[1]).sort((a, b) => b[0].length - a[0].length);
  }
  /* One pass over the text, longest entry first, so a correction is never corrected again. */
  function correct(s, pairs, used) {
    if (!pairs.length) return s;
    const map = new Map(pairs.slice().reverse().map(p => [key(p[0]), p[1]]));
    const esc = pairs.map(p => p[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'));
    return s.replace(new RegExp('(?<!\\p{L})(?:' + esc.join('|') + ')(?!\\p{L})', 'giu'), m => { const r = map.get(key(m)) || m; if (r !== m && used) used.push([clean(m), r]); return r; });
  }
  function tidy(s) {
    return clean(s.replace(/\s*,\s*/g, ', ').replace(/([^,\s])\s+dazu\s/gi, '$1, dazu ').replace(/,\s*,/g, ',')).replace(/^[,;\s]+|[,;\s]+$/g, '');
  }

  function parse(raw, opt) {
    const o = Object.assign({ words: '', memory: {}, soupPrice: '', dessertPrice: '' }, opt);
    const pairs = wordPairs(o.words), items = [], prices = [], notes = [], fixes = [];
    let section = null, open = null;
    const PRICE = '(€\\s*\\d{1,3}(?:[.,]\\d{1,2})?|\\d{1,3}(?:[.,]\\d{1,2})?\\s*€|\\d{1,3}[.,]\\d{2})';
    const lines = [];
    String(raw).normalize('NFC').split(/\r?\n/).forEach(l => {
      l = clean(l);
      if (!l) { open = null; return; }
      const only = l.match(new RegExp('^' + PRICE + '$'));
      if (only) { prices.push(price(only[1])); open = null; return; }
      const head = HEADINGS.find(h => h[0].test(l.replace(/:$/, '')));
      if (head) { section = head[1]; open = null; return; }
      // a line starting in lower case continues the dish above it
      if (open && /^[a-zäöü(]/.test(l) && !/\([A-R][A-R,\s]*\)|\d[.,]\d{2}\s*€?$/.test(open.text)) { open.text += ' ' + l; return; }
      open = { text: l, section }; lines.push(open);
    });
    lines.forEach(({ text, section }) => {
      let t = text.replace(/^\d{1,2}[.)]\s+/, ''), p = '', al = [];
      const end = t.match(new RegExp('\\s' + PRICE + '$'));
      if (end) { p = price(end[1]); t = t.slice(0, end.index); }
      const rawKey = key(t);
      t = t.replace(/\(\s*([A-R](?:[\s,]*[A-R])*)[\s,]*\)/g, (m, g) => { al = al.concat(allergens(g)); return ' '; });
      const known = Object.prototype.hasOwnProperty.call(o.memory, rawKey) ? o.memory[rawKey] : null;
      if (known) { fixes.push({ dish: known.name, remembered: true, used: [] }); items.push({ section: section || known.section, name: known.name, desc: known.desc, allergens: known.allergens.slice(), price: p, raw: rawKey }); return; }
      const used = [];
      t = clean(correct(clean(t), pairs, used));
      let name = t, desc = '', i;
      if ((i = t.indexOf('|')) > 0) { name = t.slice(0, i); desc = t.slice(i + 1); }
      else if ((i = t.indexOf('(')) > 0) { name = t.slice(0, i); desc = t.slice(i).replace(/[()]/g, ' '); }
      else { const m = t.match(SPLIT); if (m && m.index > 0) { name = t.slice(0, m.index); desc = t.slice(m.index); } }
      name = cap(tidy(name)); desc = tidy(desc);
      const main = t.split(/\sdazu\s/i)[0];
      const sec = section || (/inkl\.?\s+(tages)?suppe/i.test(t) ? 'angebot' : /suppe|bouillon|consomm/i.test(name) ? 'suppe' : DESSERT.test(main) ? 'dessert' : 'haupt');
      if (used.length) fixes.push({ dish: name, used });
      items.push({ section: sec, name, desc, allergens: allergens(al.join('')), price: p, raw: rawKey });
    });
    if (prices.length) {
      const free = items.filter(i => !i.price);
      const target = [free.filter(i => i.section === 'haupt'), free.filter(i => i.section === 'haupt' || i.section === 'angebot'), free].find(g => g.length === prices.length);
      if (target) target.forEach((it, n) => { it.price = prices[n]; });
      else notes.push(`The text lists ${prices.length} prices (${prices.join(' / ')}) but ${free.filter(i => i.section === 'haupt').length} main courses without a price. No prices were filled in, so please enter them.`);
    }
    let std = 0;
    items.forEach(i => {
      const d = i.section === 'suppe' ? o.soupPrice : i.section === 'dessert' ? o.dessertPrice : '';
      if (!i.price && d) { i.price = price(d); std++; }
    });
    if (std) notes.push(`${std} soup/dessert price${std > 1 ? 's were' : ' was'} not in the text. Your standard price was used.`);
    return { items, notes, fixes };
  }

  function check(items) {
    const out = [];
    items.forEach(i => {
      const n = clean(i.name) || '(no name)';
      if (!i.name) out.push({ level: 'error', text: 'A dish has no name.' });
      if (!/^\d{1,3},\d{2}$/.test(i.price)) out.push({ level: 'error', text: `${n}: price is missing or unclear.` });
      if (!i.allergens.length) out.push({ level: 'warn', text: `${n}: no allergens entered.` });
      const want = new Set(); HINTS.forEach(h => { if (h[0].test(clean(i.name + ' ' + i.desc))) [...h[1]].forEach(c => want.add(c)); });
      const miss = [...want].filter(c => !i.allergens.includes(c));
      if (i.allergens.length && miss.length) out.push({ level: 'warn', text: `${n}: usually also contains ${miss.map(c => `${c} (${ALLERGENS[c]})`).join(', ')}. Please check with the kitchen.` });
    });
    return out;
  }

  /* ---------- menu.yaml ---------- */
  const FIELDS = ['name', 'desc', 'allergens', 'price'], TOP = ['date', 'showDate', 'info', 'published'];
  function toYaml(m) {
    const o = { date: m.date, showDate: !!m.showDate };
    if (m.info) o.info = m.info;
    Object.keys(SECTIONS).forEach(s => {
      const l = (m.items || []).filter(i => i.section === s && i.name);
      if (l.length) o[s] = l.map(i => { const d = { name: i.name }; if (i.desc) d.desc = i.desc; d.allergens = i.allergens.join(', '); d.price = i.price; return d; });
    });
    if (m.published) o.published = m.published;
    return jsyaml.dump(o, { schema: jsyaml.CORE_SCHEMA, lineWidth: -1 }).replace(/^(suppe|haupt|dessert|extra|angebot|published):/gm, '\n$&');
  }
  /* Reads menu.yaml. Throws an Error with a readable message if something is wrong. */
  function fromYaml(text) {
    let o;
    try { o = jsyaml.load(text, { schema: jsyaml.CORE_SCHEMA }); }
    catch (e) { throw Error((e.mark ? `Line ${e.mark.line + 1}: ` : '') + (e.reason || e.message)); }
    if (!o || typeof o !== 'object' || Array.isArray(o)) throw Error('The menu is empty or not in the expected form.');
    const str = (v, where) => { if (v !== null && typeof v === 'object') throw Error(`${where}: expected simple text. Put text containing ":" in quotes.`); return v == null ? '' : String(v); };
    const names = Object.keys(SECTIONS), items = [];
    Object.keys(o).forEach(k => { if (!TOP.includes(k) && !names.includes(k)) throw Error(`"${k}" is not known. Allowed sections: ${names.join(', ')}.`); });
    const date = str(o.date, 'date');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(date + 'T12:00:00'))) throw Error('date: please write it as year-month-day, e.g. 2026-12-30.');
    if (o.showDate != null && typeof o.showDate !== 'boolean') throw Error('showDate: please write true or false.');
    names.forEach(s => {
      if (o[s] == null) return;
      if (!Array.isArray(o[s])) throw Error(`${s}: every dish must start with "- name:".`);
      o[s].forEach((d, n) => {
        const at = `${s}, dish ${n + 1}`;
        if (!d || typeof d !== 'object' || Array.isArray(d)) throw Error(`${at}: must start with "- name:".`);
        Object.keys(d).forEach(k => { if (!FIELDS.includes(k)) throw Error(`${at}: "${k}" is not known. Allowed: ${FIELDS.join(', ')}.`); });
        const name = lines(str(d.name, at)); if (!name) throw Error(`${at}: name is missing.`);
        const al = Array.isArray(d.allergens) ? d.allergens.join(',') : str(d.allergens, at);
        const bad = al.toUpperCase().split(/[\s,]+/).filter(c => c && !ALLERGENS[c]);
        if (bad.length) throw Error(`${at}: unknown allergen "${bad[0]}". Write codes like A, C, G.`);
        items.push({ section: s, name, desc: lines(str(d.desc, at)), allergens: allergens(al), price: price(str(d.price, at)) });
      });
    });
    return { date, showDate: !!o.showDate, info: str(o.info, 'info').trim(), published: str(o.published, 'published'), items };
  }

  /* ---------- drawing ---------- */
  const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const br = s => h(s).replace(/\n/g, '<br>');
  const by = (m, s) => (m.items || []).filter(i => i.section === s && i.name);
  const codes = i => (i.allergens && i.allergens.length ? ` <span class="al">(${h(i.allergens.join(', '))})</span>` : '');
  const euro = i => (i.price ? '€ ' + h(i.price) : '');
  const dish = i => `<div class="dish"><div class="txt"><div class="name">${br(i.name)}${i.desc ? '' : codes(i)}</div>${i.desc ? `<div class="desc">${br(i.desc)}${codes(i)}</div>` : ''}</div><div class="price">${euro(i)}</div></div>`;
  const legend = () => Object.entries(ALLERGENS).map(([k, v]) => `<span><b>${k}</b> ${v}</span>`).join(' ');
  function dateText(d, long) {
    const x = new Date(d + 'T12:00:00'); if (!d || isNaN(x)) return '';
    return x.toLocaleDateString('de-AT', long ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } : { weekday: 'long', day: 'numeric', month: 'long' });
  }
  function today() { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); }

  function printHTML(m) {
    const s = by(m, 'suppe'), hg = by(m, 'haupt'), d = by(m, 'dessert'), x = by(m, 'extra'), a = by(m, 'angebot');
    return `<div class="orn"></div><div class="side"><img src="assets/wordmark.svg" alt="La Sienta"></div>
<img class="title" src="assets/title.svg" alt="Tageskarte">${m.showDate ? `<div class="pdate">${h(dateText(m.date))}</div>` : ''}
<div class="body">
${s.length ? `<div class="pill navy">Suppe</div><div class="list soup">${s.map(dish).join('')}</div>` : ''}
${hg.length ? `<div class="pill blue">Hauptgerichte</div><ol class="list mains">${hg.map(i => `<li>${dish(i)}</li>`).join('')}</ol>` : ''}
${d.length || x.length ? `<div class="pill gold">Desserts</div><div class="sweet"><div class="list">${d.map(dish).join('')}</div>${x.length ? `<div class="extra">${x.map(i => `<div class="name">${br(i.name)}</div><div class="desc">${br(i.desc)}${codes(i)}</div><div class="price">${euro(i)}</div>`).join('')}</div>` : ''}</div>` : ''}
${a.length ? `<div class="offer"><div class="oh"><b>Tagesangebot</b> <i>inkl. Tagessuppe</i></div>${a.map(dish).join('')}</div>` : ''}
</div><div class="foot">${legend()}</div>`;
  }
  /* Shrinks text step by step until everything fits on one A4 page. */
  function drawPrint(el, m) { el.className = 'sheet'; el.innerHTML = printHTML(m); return shrink(el, '.body'); }
  function shrink(el, boxes) {
    let k = 1; const all = [...el.querySelectorAll(boxes)], over = () => all.some(b => b.scrollHeight > b.clientHeight + 1);
    el.style.setProperty('--k', k);
    while (over() && k > 0.6) { k = Math.round((k - 0.02) * 100) / 100; el.style.setProperty('--k', k); }
    return { scale: k, fits: !over() };
  }
  const old = m => (m.date && m.date < today() ? `<p class="old">Die heutige Karte ist noch nicht online. Das ist die Karte vom ${h(dateText(m.date))}.</p>` : '');
  /* Horizontal version for wide screens, drawn at 1366 x 759 and scaled by the page. */
  function wideHTML(m) {
    const s = by(m, 'suppe'), hg = by(m, 'haupt'), d = by(m, 'dessert').concat(by(m, 'extra')), a = by(m, 'angebot');
    const sweet = d.length ? `<h2 class="bar gold">Dessert</h2><div class="rl">${d.map(dish).join('')}</div>` : '';
    return `<div class="o1"></div><div class="o2"></div>
<div class="head"><h1><img src="assets/title.svg" alt="Tageskarte La Sienta"></h1>${old(m)}<div class="wdate">${h((m.date || '').split('-').reverse().join('.'))}</div></div>
<div class="wtop"><div class="mcol">${hg.length ? `<h2>Hauptgerichte</h2><div class="mwrap"><div class="mlist">${hg.map(dish).join('')}</div></div>` : ''}</div>
<div class="scol">${s.length ? `<h2 class="bar navy">Suppe</h2><div class="rl">${s.map(dish).join('')}</div>` : ''}${!a.length && sweet ? `<div class="sbox">${sweet}</div>` : ''}</div></div>
${a.length ? `<div class="low${sweet ? '' : ' solo'}"><div class="ocol"><h2 class="oh">Tagesangebot <i>Inkl. Tagessuppe</i></h2>${a.map(dish).join('')}</div>${sweet ? `<div class="dcol">${sweet}</div>` : ''}</div>` : ''}
<div class="wleg">${legend()}</div>`;
  }
  function drawWide(el, m) {
    el.className = 'wide' + (by(m, 'angebot').length ? '' : ' noffer'); el.innerHTML = wideHTML(m);
    return shrink(el, '.mwrap,.scol');
  }
  function webHTML(m) {
    const block = (t, c, list, num) => list.length ? `<section><h2 class="pill ${c}">${t}</h2>${list.map((i, n) => num ? `<div class="num"><span class="n">${n + 1}.</span>${dish(i)}</div>` : dish(i)).join('')}</section>` : '';
    const a = by(m, 'angebot');
    return `<header><div class="orn"></div><img class="wm" src="assets/wordmark.svg" alt="La Sienta"><h1><img src="assets/title.svg" alt="Tageskarte"></h1><p class="date">${h(dateText(m.date, true))}</p></header>
${old(m)}
<main>${a.length ? `<section class="offer"><div class="oh"><b>Tagesangebot</b> <i>inkl. Tagessuppe</i></div>${a.map(dish).join('')}</section>` : ''}
${block('Suppe', 'navy', by(m, 'suppe'))}${block('Hauptgerichte', 'blue', by(m, 'haupt'), true)}${block('Desserts', 'gold', by(m, 'dessert').concat(by(m, 'extra')))}</main>
<footer><h3>Allergene</h3><p class="leg">${legend()}</p>${m.info ? `<p class="info">${h(m.info)}</p>` : ''}</footer>`;
  }
  window.Menu = { SECTIONS, ALLERGENS, wordPairs, parse, check, toYaml, fromYaml, price, allergens, key, clean, lines, today, dateText, drawPrint, drawWide, webHTML, h };
})();
