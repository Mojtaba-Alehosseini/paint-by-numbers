/* Paint by Numbers — UI
   © 2026 Mojtaba Alehosseini · CC BY-NC 4.0 */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const SITE = 'https://mojtaba-alehosseini.github.io/paint-by-numbers/';
  const t = (k, v) => I18N.t(k, v), N = v => I18N.num(v);
  const pct = v => I18N.lang === 'fa' ? N(v) + '٪' : v + '%';

  const QUALITY = {
    easy:     { maxDim: 1400, colours: 12, smooth: 4, smooth2: 3, rmin: 7.0, amin: 420 },
    medium:   { maxDim: 1754, colours: 18, smooth: 3, smooth2: 2, rmin: 4.5, amin: 160 },
    detailed: { maxDim: 2000, colours: 26, smooth: 2, smooth2: 1, rmin: 3.2, amin: 60 },
  };
  const ACCENT = [196, 87, 42];

  const store = {
    get(k, d) { try { const v = localStorage.getItem('pbn.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pbn.' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
  };

  const state = {
    quality: store.get('quality', 'medium'),
    colours: null,
    paper: store.get('paper', 'A4'),
    view: 'numbers',
    usePaints: store.get('usePaints', true),
    paints: store.get('paints', null),
    source: null, photo: null, res: null, edge: null,
    sel: null, areas: [], areaIdx: -1,
    done: new Set(), key: null,
    zoom: 1, fitZoom: 1,
    worker: null,
  };
  if (!state.paints) state.paints = PAINT_SETS.amsterdam12.paints.map(([name, rgb]) => ({ name, rgb }));
  state.colours = QUALITY[state.quality].colours;

  const cv = $('#cv'), ctx = cv.getContext('2d');
  const scroll = $('#scroll');

  /* ---------- toasts (no silent failures) ---------- */
  function toast(msg, kind) {
    const el = document.createElement('div');
    el.className = 'toast' + (kind === 'err' ? ' err' : '');
    el.setAttribute('role', kind === 'err' ? 'alert' : 'status');
    el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(() => { el.classList.add('leaving'); setTimeout(() => el.remove(), 320); }, kind === 'err' ? 6000 : 2600);
  }

  /* ---------- theme ---------- */
  const themeBtn = $('#themeBtn');
  function currentTheme() { return document.documentElement.dataset.theme || 'light'; }
  function setTheme(t, save) {
    document.documentElement.dataset.theme = t;
    themeBtn.setAttribute('aria-label', I18N.t(t === 'dark' ? 'theme.toLight' : 'theme.toDark'));
    if (save) store.set('theme', t);
  }
  // automatic: follow the system setting; a manual choice is remembered only while it differs from the system
  const sysDark = matchMedia('(prefers-color-scheme: dark)');
  const sysTheme = () => (sysDark.matches ? 'dark' : 'light');
  setTheme(store.get('theme', null) || sysTheme(), false);
  themeBtn.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    setTheme(next, false);
    if (next === sysTheme()) { try { localStorage.removeItem('pbn.theme'); } catch (e) { /* ignore */ } }
    else store.set('theme', next);
  });
  sysDark.addEventListener('change', () => { if (!store.get('theme', null)) setTheme(sysTheme(), false); });

  /* ---------- about ---------- */
  const aboutDlg = $('#aboutDlg');
  $('#aboutBtn').addEventListener('click', () => {
    if (!$('#start').hidden) { $('#about').scrollIntoView({ behavior: 'smooth' }); return; }
    const body = $('#aboutDlgBody');
    body.innerHTML = '';
    const c = $('#aboutContent').cloneNode(true);
    c.removeAttribute('id'); c.className = '';
    $$('[id]', c).forEach(el => { el.dataset.cloneOf = el.id; el.removeAttribute('id'); });
    const h = document.createElement('h2'); h.id = 'aboutDlgTitle'; h.textContent = t('about.title');
    c.prepend(h);
    body.appendChild(c);
    $('[data-clone-of="copyUrl"]', c).addEventListener('click', copyUrl);
    aboutDlg.showModal();
  });
  aboutDlg.addEventListener('click', e => { if (e.target === aboutDlg) aboutDlg.close(); });
  async function copyUrl() {
    try { await navigator.clipboard.writeText(SITE); toast(t('about.copied')); }
    catch (e) { toast(t('about.copyFail', { url: SITE }), 'err'); }
  }
  $('#copyUrl').addEventListener('click', copyUrl);

  /* ---------- segmented controls ---------- */
  function syncSeg(name, value) {
    $$(`[data-bind="${name}"] button`).forEach(b => {
      const on = b.dataset.v === value;
      b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1;
    });
  }
  function setView(v) {
    state.view = v; syncSeg('view', v);
    $('#splitHandle').hidden = v !== 'compare';
    render();
  }
  $$('[data-bind]').forEach(seg => {
    seg.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const name = seg.dataset.bind, v = b.dataset.v;
      if (name === 'quality') { state.quality = v; state.colours = QUALITY[v].colours; store.set('quality', v); syncColours(); }
      if (name === 'paper') { state.paper = v; store.set('paper', v); if (state.res) buildColourList(); }
      if (name === 'view') { setView(v); return; }
      syncSeg(name, v);
    });
    seg.addEventListener('keydown', e => {   // radiogroup arrow keys
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      const bs = $$('button', seg), i = bs.indexOf(document.activeElement);
      const nb = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length];
      nb.focus(); nb.click();
    });
  });
  syncSeg('quality', state.quality); syncSeg('paper', state.paper); syncSeg('view', state.view);
  function syncColours() { $('#colours').value = state.colours; $('#colOut').textContent = state.colours; }
  $('#colours').addEventListener('input', e => { state.colours = +e.target.value; $('#colOut').textContent = state.colours; });
  syncColours();

  /* ---------- tabs ---------- */
  const tabs = $$('.tabs button');
  function openTab(name) {
    tabs.forEach(x => { const on = x.dataset.tab === name; x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1; });
    $$('.tabpanel').forEach(p => p.hidden = p.dataset.panel !== name);
  }
  tabs.forEach(t => t.addEventListener('click', () => openTab(t.dataset.tab)));
  $('.tabs').addEventListener('keydown', e => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault(); e.stopPropagation();
    const i = tabs.indexOf(document.activeElement);
    const nt = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    nt.focus(); openTab(nt.dataset.tab);
  });

  /* ---------- loading a photo ---------- */
  const drop = $('#drop'), file = $('#file');
  drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } });
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) openFile(f); });
  // allow dropping a photo anywhere in the workspace too
  document.addEventListener('dragover', e => { if (state.res) e.preventDefault(); });
  document.addEventListener('drop', e => { if (state.res && e.dataTransfer.files[0]) { e.preventDefault(); openFile(e.dataTransfer.files[0]); } });
  file.addEventListener('change', () => { if (file.files[0]) openFile(file.files[0]); file.value = ''; });
  $('#newPhoto').addEventListener('click', () => file.click());

  /* ---------- samples (public domain) ---------- */
  function buildSamples() {
    const L = I18N.lang;
    $$('.sample-grid').forEach(ul => {
      ul.innerHTML = '';
      PBN_SAMPLES.filter(x => x.group === ul.dataset.group).forEach(x => {
        const title = x.title[L] || x.title.en, artist = x.artist[L] || x.artist.en;
        const li = document.createElement('li');
        li.innerHTML = `<button type="button" class="sample" aria-label="${esc(t('samples.open', { title }))}">
          <span class="sample-img"><img src="samples/thumb-${x.id}.jpg" alt="" loading="lazy"></span>
          <span class="sample-meta"><span class="sample-title">${esc(title)}</span>
          <span class="sample-by">${esc(artist)}, ${esc(N(x.year))}</span>
          <span class="chip lvl-${x.level}">${esc(t('q.' + x.level))}</span></span></button>`;
        $('button', li).addEventListener('click', () => openSample(x, title));
        ul.appendChild(li);
      });
    });
  }
  async function openSample(x, title) {
    toast(t('samples.loading', { title }));
    try {
      const r = await fetch(`samples/${x.id}.jpg`);
      if (!r.ok) throw new Error(r.status);
      const blob = await r.blob();
      state.quality = x.level; state.colours = QUALITY[x.level].colours; store.set('quality', x.level);
      syncSeg('quality', x.level); syncColours();
      openFile(blob, { skipCrop: true, name: title });
    } catch (e) { toast(t('err.sample'), 'err'); }
  }

  // a user photo goes through the crop/rotate step first; samples open directly
  async function openFile(f, opts = {}) {
    if (/\.pbn$/i.test(f.name || '') || f.type === 'application/json') { openProjectFile(f); return; }
    if (f.type && !f.type.startsWith('image/')) { toast(t('err.notImage'), 'err'); return; }
    let img;
    try { img = await createImageBitmap(f, { imageOrientation: 'from-image' }); }
    catch (e) {
      try { img = await loadViaImg(f); }
      catch (e2) { toast(t('err.open'), 'err'); return; }
    }
    const name = opts.name || (f.name ? f.name.replace(/\.[^.]+$/, '') : '');
    const start = src => { state.original = img; state.source = src; state.name = name; showWork(); run(); };
    if (opts.skipCrop) start(img); else openCropper(img, start);
  }
  function showWork() {
    if (document.body.classList.contains('painting')) exitPaint();
    $('#start').hidden = true; $('#work').hidden = false; $('#newPhoto').hidden = false;
    document.body.classList.add('in-work');
    window.scrollTo(0, 0);
  }
  function loadViaImg(f) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(f); });
  }

  /* ---------- processing ---------- */
  function run() {
    if (!state.source) return;
    const q = QUALITY[state.quality];
    const sw = state.source.width, sh = state.source.height;
    const s = Math.min(1, q.maxDim / Math.max(sw, sh));
    const w = Math.max(1, Math.round(sw * s)), h = Math.max(1, Math.round(sh * s));
    const pc = document.createElement('canvas'); pc.width = w; pc.height = h;
    const px = pc.getContext('2d'); px.drawImage(state.source, 0, 0, w, h);
    state.photo = pc;
    const rgba = px.getImageData(0, 0, w, h).data;
    const f = Math.max(w, h) / 1754;
    const settings = { colours: state.colours, smooth: q.smooth, smooth2: q.smooth2, rmin: q.rmin * Math.max(f, .6), amin: Math.round(q.amin * Math.max(f, .6) ** 2) };
    const paints = state.usePaints ? state.paints.filter(p => p.name.trim()) : [];
    if (state.usePaints && paints.length < 2) toast(t('paints.tooFew'));

    if (state.worker) state.worker.terminate();
    const wk = state.worker = new Worker('js/engine.worker.js');
    busy(true, t('busy.prepare') + '…', 2);
    wk.onmessage = (ev) => {
      const m = ev.data;
      if (m.type === 'progress') busy(true, t('step.' + m.step) + (m.pct < 100 ? '…' : ''), m.pct);
      else if (m.type === 'error') { busy(false); toast(t('err.generic', { m: m.message }), 'err'); }
      else if (m.type === 'result') { busy(false); wk.terminate(); state.worker = null; onResult(m); }
    };
    wk.onerror = (e) => { busy(false); toast(t('err.process'), 'err'); console.error(e); };
    wk.postMessage({ type: 'process', w, h, rgba, settings, paints: paints.length >= 2 ? paints : [] }, [rgba.buffer]);
  }
  function busy(on, step, pct) {
    $('#busy').hidden = !on;
    if (on) { $('#busyStep').textContent = step; $('#busyBar').style.transform = `scaleX(${(pct || 0) / 100})`; }
  }

  // small, stable fingerprint of a result, so progress can be restored for the same photo + settings
  function fingerprint(r) {
    let h = 2166136261 >>> 0;
    const mix = v => { h ^= v; h = Math.imul(h, 16777619) >>> 0; };
    mix(r.w); mix(r.h); mix(r.colours.length);
    const step = Math.max(1, Math.floor(r.labels.length / 4096));
    for (let k = 0; k < r.labels.length; k += step) mix(r.labels[k]);
    r.colours.forEach(c => { mix(c.rgb[0]); mix(c.rgb[1]); mix(c.rgb[2]); });
    return h.toString(36);
  }

  function computeEdges() {
    const { w, h, labels } = state.res, edge = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = y * w + x, v = labels[k];
      if ((x + 1 < w && labels[k + 1] !== v) || (y + 1 < h && labels[k + w] !== v) || (x > 0 && labels[k - 1] !== v) || (y > 0 && labels[k - w] !== v)) edge[k] = 1;
    }
    state.edge = edge;
  }
  function onResult(r, opts = {}) {
    if (!r.quality) r.quality = state.quality;
    state.res = r; state.sel = null; state.areas = []; state.areaIdx = -1; state.tapPx = null;
    state.key = opts.key || fingerprint(r);
    state.done = new Set(opts.done || store.get('done.' + state.key, []));
    computeEdges();
    cv.width = r.w; cv.height = r.h;
    buildColourList(); updateProgress(); updateSelbar(); fit(); render(); setStatus('');
    if (state.done.size && !opts.quiet) toast(t('toast.welcome', { n: state.done.size }));
    scheduleSave();
  }

  /* ---------- colour list ---------- */
  const recipeText = c => {
    if (!c.recipe) return t('rec.none');
    if (c.recipe.length === 1) return t('rec.tube', { p: c.recipe[0].name });
    return c.recipe.slice().sort((a, b) => b.parts - a.parts).map(p => `${p.parts} ${p.name}`).join(' + ');
  };
  const hex = rgb => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const areasOf = n => state.res.regions.filter(g => g[2] === n).sort((a, b) => b[3] - a[3]);

  function buildColourList() {
    const r = state.res, list = $('#colourList');
    const hasRec = !!r.colours[0].recipe;
    $('#summary').innerHTML = t('sum.text', { c: r.colours.length, a: r.regions.length, q: esc(t('q.' + r.quality).toLowerCase()) }) +
      (hasRec ? '' : ` · <a href="#" id="toPaints">${esc(t('sum.addPaints'))}</a>`);
    const tp = $('#toPaints'); if (tp) tp.onclick = e => { e.preventDefault(); openTab('paints'); };
    list.innerHTML = '';
    r.colours.forEach(c => {
      const cnt = r.regions.filter(g => g[2] === c.n).length;
      const li = document.createElement('li');
      li.className = 'crow' + (state.done.has(c.n) ? ' isdone' : ''); li.dataset.n = c.n; li.tabIndex = 0;
      li.setAttribute('aria-label', t('row.label', { n: c.n, r: recipeText(c) }));
      li.innerHTML = `<span class="n">${c.n}</span><span class="sw" style="background:rgb(${c.rgb})"></span>
        <span class="rec"><span dir="auto">${esc(recipeText(c))}</span><small>${esc(cnt === 1 ? t('row.area1') : t('row.areas', { n: cnt }))} · ${pct(c.area)} · ${esc(fmtMl(mlFor(c)))}</small></span>
        <label class="check" title="${esc(t('row.doneTitle'))}"><input type="checkbox" aria-label="${esc(t('row.done', { n: c.n }))}"${state.done.has(c.n) ? ' checked' : ''}><span></span></label>`;
      const cb = $('input', li);
      cb.addEventListener('change', () => setDone(c.n, cb.checked));
      $('.check', li).addEventListener('click', e => e.stopPropagation());
      li.addEventListener('click', () => select(state.sel === c.n ? null : c.n, true));
      li.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === li) { e.preventDefault(); li.click(); } });
      list.appendChild(li);
    });
    // paints you will use
    // paints you will use, with a rough amount of each tube
    const used = new Map();
    if (hasRec) r.colours.forEach(c => {
      const tot = c.recipe.reduce((a, p) => a + p.parts, 0), ml = mlFor(c);
      c.recipe.forEach(p => { const u = used.get(p.name) || { k: 0, ml: 0 }; u.k++; u.ml += ml * p.parts / tot; used.set(p.name, u); });
    });
    const pal = new Map(state.paints.map(p => [p.name, p.rgb]));
    $('#used').hidden = !used.size;
    $('#usedList').innerHTML = [...used.entries()].sort((a, b) => b[1].ml - a[1].ml)
      .map(([name, u]) => `<li><i style="background:${pal.has(name) ? hex(pal.get(name)) : '#ccc'}"></i><span dir="auto">${esc(name)}</span> <em>${esc(fmtMl(u.ml))}</em></li>`).join('');
    const total = r.colours.reduce((a, c) => a + mlFor(c), 0);
    $('#mlNote').textContent = t('ml.total', { v: fmtNum(total) }) + ' ' + t('ml.note', { paper: state.paper });
    if (typeof buildStrip === 'function') buildStrip();
  }

  function setDone(n, on) {
    on ? state.done.add(n) : state.done.delete(n);
    store.set('done.' + state.key, [...state.done]);
    const li = $(`.crow[data-n="${n}"]`);
    if (li) { li.classList.toggle('isdone', on); $('input', li).checked = on; }
    updateProgress(); updateSelbar(); render(); buildStrip(); scheduleSave();
    if (on && state.done.size === state.res.colours.length) toast(t('toast.allDone'));
  }
  function updateProgress() {
    const total = state.res ? state.res.colours.length : 0, d = state.done.size;
    const p100 = total ? Math.round(d / total * 100) : 0;
    $('#progText').textContent = t('prog.text', { d, n: total });
    $('#progPct').textContent = pct(p100);
    $('#progBar').style.transform = `scaleX(${total ? d / total : 0})`;
  }

  /* ---------- selection & area stepping ---------- */
  function select(n, scrollTo) {
    state.sel = n;
    state.areas = n ? areasOf(n) : [];
    state.areaIdx = -1;
    $$('.crow').forEach(li => li.classList.toggle('sel', +li.dataset.n === n));
    if (n && (state.view === 'photo' || state.view === 'colours')) setView('numbers');
    updateSelbar(); setStatus(n ? '' : null);
    render();
    // when zoomed in, bring the biggest area of this colour into view (at "fit" everything is visible already)
    if (n && scrollTo && state.zoom > state.fitZoom * 1.05 && state.areas.length) centerOn(state.areas[0][0], state.areas[0][1], true);
  }
  function goArea(i) {
    const a = state.areas; if (!a.length) return;
    state.areaIdx = (i + a.length) % a.length;
    const [x, y, , rad] = a[state.areaIdx];
    // zoom in enough that small areas are visible
    const want = Math.min(6, Math.max(state.zoom, 26 / Math.max(rad, 1)));
    if (want > state.zoom * 1.05) setZoom(want);
    centerOn(x, y, true);
    updateSelbar(); render();
  }
  function updateSelbar() {
    const n = state.sel, bar = $('#selbar');
    bar.hidden = !n; if (!n) return;
    const c = state.res.colours.find(c => c.n === n);
    $('#selSw').style.background = `rgb(${c.rgb})`;
    $('#selN').textContent = n;
    $('#selRec').textContent = recipeText(c);
    const k = state.areas.length;
    $('#selSub').textContent = state.areaIdx >= 0 ? t('sel.areaOf', { i: state.areaIdx + 1, n: k }) : (k === 1 ? t('sel.area1') : t('sel.areas', { n: k }));
    const d = state.done.has(n), b = $('#selDone');
    b.setAttribute('aria-pressed', String(d)); b.textContent = d ? t('sel.done') : t('sel.markDone');
    $('#prevArea').disabled = $('#nextArea').disabled = k < 1;
  }
  $('#nextArea').addEventListener('click', () => goArea(state.areaIdx + 1));
  $('#prevArea').addEventListener('click', () => goArea(state.areaIdx - 1));
  $('#selDone').addEventListener('click', () => {
    if (!state.sel) return;
    const on = !state.done.has(state.sel);
    setDone(state.sel, on);
    if (on && document.body.classList.contains('painting')) nextUndone();
  });
  function nextUndone() {
    const cs = state.res.colours, i = cs.findIndex(c => c.n === state.sel);
    for (let k = 1; k <= cs.length; k++) { const c = cs[(i + k) % cs.length]; if (!state.done.has(c.n)) { select(c.n, true); return; } }
  }
  $('#selClose').addEventListener('click', () => select(null));
  function setStatus(msg) {
    const touch = matchMedia('(hover: none), (pointer: coarse)').matches;
    $('#status').textContent = msg || (state.res ? I18N.t(touch ? 'status.touch' : 'status.mouse') : '');
  }

  /* ---------- drawing ---------- */
  function drawNumbers(c, r, opts) {
    const base = Math.max(r.w, r.h) / 1754;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const [x, y, n, rad] of r.regions) {
      const fs = Math.max(8 * base, Math.min(20 * base, 1.25 * rad));
      const on = n === opts.sel;
      c.font = `${on ? '700 ' : ''}${on ? fs * 1.15 : fs}px system-ui, sans-serif`;
      if (on) { c.lineWidth = 3 * base; c.strokeStyle = 'rgba(255,255,255,.95)'; c.strokeText(n, x, y); c.fillStyle = `rgb(${ACCENT})`; }
      else c.fillStyle = opts.sel ? 'rgba(0,0,0,.22)' : 'rgba(0,0,0,.6)';
      c.fillText(n, x, y);
    }
  }
  function paint(c, r, opts) {
    const { w, h, labels } = r, col = []; r.colours.forEach(x => col[x.n] = x.rgb);
    const img = c.createImageData(w, h), o = img.data, edge = state.edge, sel = opts.sel;
    for (let k = 0; k < w * h; k++) {
      const n = labels[k], j = k * 4;
      let R = 255, G = 255, B = 255;
      if (opts.fillAll || opts.done.has(n) || n === sel) { const v = col[n]; R = v[0]; G = v[1]; B = v[2]; }
      if (sel && n !== sel) { R = 255 - (255 - R) * .25; G = 255 - (255 - G) * .25; B = 255 - (255 - B) * .25; }
      if (edge[k] && opts.lines) {
        if (n === sel) { R = ACCENT[0]; G = ACCENT[1]; B = ACCENT[2]; }
        else { const e = opts.fillAll ? 255 : (sel ? 210 : 160); if (opts.fillAll) { R *= .85; G *= .85; B *= .85; } else { R = Math.min(R, e); G = Math.min(G, e); B = Math.min(B, e); } }
      }
      o[j] = R; o[j + 1] = G; o[j + 2] = B; o[j + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  }
  function render() {
    const r = state.res; if (!r) return;
    const v = state.view;
    if (v === 'photo') { ctx.drawImage(state.photo, 0, 0, r.w, r.h); return; }
    paint(ctx, r, { fillAll: v === 'colours', done: state.done, sel: state.sel, lines: true });
    if (v !== 'colours') drawNumbers(ctx, r, { sel: state.sel });
    if (v === 'compare') {
      const sx = Math.round(r.w * $('#split').value / 100);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, sx, r.h); ctx.clip(); ctx.drawImage(state.photo, 0, 0, r.w, r.h); ctx.restore();
      ctx.fillStyle = `rgb(${ACCENT})`; ctx.fillRect(sx - 2, 0, 4, r.h);
    }
    // ring around the current area while stepping through areas
    if (state.sel && state.areaIdx >= 0) {
      const [x, y, , rad] = state.areas[state.areaIdx];
      const base = Math.max(r.w, r.h) / 1754;
      ctx.beginPath(); ctx.arc(x, y, Math.max(rad * 1.6, 14 * base), 0, Math.PI * 2);
      ctx.lineWidth = 3 * base / Math.min(1, state.zoom); ctx.strokeStyle = `rgba(${ACCENT},.9)`; ctx.stroke();
    }
  }
  $('#split').addEventListener('input', render);

  /* ---------- zoom & pan (direct manipulation) ---------- */
  const inner = $('.canvas-inner');
  function applyZoom() { cv.style.width = (cv.width * state.zoom) + 'px'; cv.style.height = (cv.height * state.zoom) + 'px'; }
  function fit() {
    const pad = 24;
    const z = Math.min((scroll.clientWidth - pad) / cv.width, (scroll.clientHeight - pad) / cv.height);
    state.fitZoom = state.zoom = z > 0 ? z : .3; applyZoom();
  }
  function setZoom(z) { state.zoom = Math.max(state.fitZoom, Math.min(6, z)); applyZoom(); }
  // canvas pixel -> scroll position
  const cvLeft = () => cv.offsetLeft, cvTop = () => cv.offsetTop;
  function centerOn(x, y, smooth) {
    scroll.scrollTo({ left: cvLeft() + x * state.zoom - scroll.clientWidth / 2, top: cvTop() + y * state.zoom - scroll.clientHeight / 2, behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
  }
  function zoomAt(f, clientX, clientY) {
    const b = scroll.getBoundingClientRect();
    const vx = clientX - b.left, vy = clientY - b.top;
    const x = (scroll.scrollLeft + vx - cvLeft()) / state.zoom, y = (scroll.scrollTop + vy - cvTop()) / state.zoom;
    setZoom(state.zoom * f);
    scroll.scrollLeft = cvLeft() + x * state.zoom - vx; scroll.scrollTop = cvTop() + y * state.zoom - vy;
  }
  function zoomBy(f) { const b = scroll.getBoundingClientRect(); zoomAt(f, b.left + b.width / 2, b.top + b.height / 2); }
  $('#zin').addEventListener('click', () => zoomBy(1.5));
  $('#zout').addEventListener('click', () => zoomBy(1 / 1.5));
  $('#zfit').addEventListener('click', fit);
  new ResizeObserver(() => { if (state.res && Math.abs(state.zoom - state.fitZoom) < 1e-6) fit(); }).observe(scroll);
  scroll.addEventListener('wheel', e => {
    if (!state.res || !(e.ctrlKey || e.metaKey)) return;   // trackpad pinch arrives as ctrl+wheel
    e.preventDefault();
    zoomAt(Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY);
  }, { passive: false });

  const ptrs = new Map();
  let gesture = null;
  cv.addEventListener('pointerdown', e => {
    if (!state.res) return;
    cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) gesture = { mode: 'tap', sx: e.clientX, sy: e.clientY, sl: scroll.scrollLeft, st: scroll.scrollTop };
    else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      gesture = { mode: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), z: state.zoom };
    }
  });
  cv.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId) || !gesture) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture.mode === 'pinch' && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAt((gesture.z * d / gesture.d) / state.zoom, (a.x + b.x) / 2, (a.y + b.y) / 2);
      return;
    }
    const dx = e.clientX - gesture.sx, dy = e.clientY - gesture.sy;
    if (gesture.mode === 'tap' && Math.hypot(dx, dy) > 8) { gesture.mode = 'pan'; cv.classList.add('grabbing'); }
    if (gesture.mode === 'pan') { scroll.scrollLeft = gesture.sl - dx; scroll.scrollTop = gesture.st - dy; }
  });
  function endPtr(e) {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    cv.classList.remove('grabbing');
    if (gesture && gesture.mode === 'tap' && e.type === 'pointerup') tapAt(e.clientX, e.clientY);
    if (ptrs.size === 0) gesture = null;
    else if (gesture && gesture.mode === 'pinch') gesture = { mode: 'done' };  // ignore the finger left behind
  }
  cv.addEventListener('pointerup', endPtr);
  cv.addEventListener('pointercancel', endPtr);
  function tapAt(cx, cy) {
    const r = state.res, b = cv.getBoundingClientRect();
    const x = Math.floor((cx - b.left) / b.width * r.w), y = Math.floor((cy - b.top) / b.height * r.h);
    if (x < 0 || y < 0 || x >= r.w || y >= r.h) return;
    const n = r.labels[y * r.w + x];
    state.tapPx = { x, y };
    if (state.sel === n && document.body.classList.contains('painting')) return;   // keep the colour while painting
    select(state.sel === n ? null : n, false);
    const li = $(`.crow[data-n="${n}"]`); if (li && state.sel) li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  /* ---------- keyboard shortcuts ---------- */
  document.addEventListener('keydown', e => {
    if (!state.res || $('#work').hidden || document.querySelector('dialog[open]')) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (['input', 'select', 'textarea'].includes(tag) || e.metaKey || e.ctrlKey || e.altKey) return;
    const ns = state.res.colours.map(c => c.n);
    const cur = ns.indexOf(state.sel);
    const k = e.key;
    if (k === 'ArrowRight' || (k === 'ArrowDown' && e.target === document.body)) { e.preventDefault(); select(ns[(cur + 1) % ns.length], true); focusRow(); }
    else if (k === 'ArrowLeft' || (k === 'ArrowUp' && e.target === document.body)) { e.preventDefault(); select(ns[(cur - 1 + ns.length) % ns.length], true); focusRow(); }
    else if (k === 'n' || k === 'N') { if (state.sel) goArea(state.areaIdx + (e.shiftKey ? -1 : 1)); }
    else if (k === 'd' || k === 'D') { if (state.sel) setDone(state.sel, !state.done.has(state.sel)); }
    else if (k === 'Escape') { if (state.sel) select(null); else if (document.body.classList.contains('painting')) exitPaint(); }
    else if (k === 'p' || k === 'P') { document.body.classList.contains('painting') ? exitPaint() : enterPaint(); }
    else if (k === '+' || k === '=') zoomBy(1.5);
    else if (k === '-') zoomBy(1 / 1.5);
    else if (k === '0') fit();
  });
  function focusRow() { const li = $(`.crow[data-n="${state.sel}"]`); if (li) li.scrollIntoView({ block: 'nearest' }); }

  /* ---------- my paints ---------- */
  const presetSel = $('#presetSel');
  Object.entries(PAINT_SETS).forEach(([k, s]) => presetSel.add(new Option(s.label, k)));
  const showNote = () => { $('#presetNote').textContent = t('set.' + presetSel.value); };
  presetSel.addEventListener('change', showNote); showNote();
  $('#loadPreset').addEventListener('click', () => {
    state.paints = PAINT_SETS[presetSel.value].paints.map(([name, rgb]) => ({ name, rgb: rgb.slice() }));
    savePaints(); buildPaintList(); toast(t('paints.loaded', { n: state.paints.length }));
  });
  $('#addPaint').addEventListener('click', () => { state.paints.push({ name: t('paints.new'), rgb: [128, 128, 128] }); savePaints(); buildPaintList(); const i = $$('.prow input[type=text]').pop(); if (i) { i.focus(); i.select(); } });
  const usePaints = $('#usePaints');
  usePaints.checked = state.usePaints;
  const syncUse = () => { $('#paintsBox').style.opacity = state.usePaints ? 1 : .45; };
  usePaints.addEventListener('change', () => { state.usePaints = usePaints.checked; store.set('usePaints', state.usePaints); syncUse(); });
  syncUse();
  $('#applyPaints').addEventListener('click', () => { if (state.source) { openTab('colours'); run(); } });
  function savePaints() { store.set('paints', state.paints); }
  const fromHex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  function buildPaintList() {
    const ul = $('#paintList'); ul.innerHTML = '';
    state.paints.forEach((p, i) => {
      const li = document.createElement('li'); li.className = 'prow';
      li.innerHTML = `<input type="color" value="${hex(p.rgb)}"><input type="text"><button class="rm" type="button">×</button>`;
      const [ci, ti, rm] = li.children;
      ti.value = p.name; ti.setAttribute('aria-label', t('paints.name'));
      ci.setAttribute('aria-label', t('paints.colourOf', { p: p.name })); rm.setAttribute('aria-label', t('paints.remove', { p: p.name }));
      ci.addEventListener('input', () => { p.rgb = fromHex(ci.value); savePaints(); });
      ti.addEventListener('change', () => { p.name = ti.value; savePaints(); });
      rm.addEventListener('click', () => {      // undo instead of a confirm dialog: easy to reverse
        const removed = state.paints.splice(i, 1)[0]; savePaints(); buildPaintList();
        undoToast(t('paints.removed', { p: removed.name }), () => { state.paints.splice(i, 0, removed); savePaints(); buildPaintList(); });
      });
      ul.appendChild(li);
    });
  }
  function undoToast(msg, undo) {
    const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status');
    el.innerHTML = `${esc(msg)} · <button type="button" class="textbtn" style="color:inherit">${esc(t('paints.undo'))}</button>`;
    $('button', el).onclick = () => { undo(); el.remove(); };
    $('#toasts').appendChild(el);
    setTimeout(() => { el.classList.add('leaving'); setTimeout(() => el.remove(), 320); }, 5000);
  }
  buildPaintList();

  /* ---------- language (site-wide, top bar) ---------- */
  const langBtn = $('#langBtn'), langMenu = $('#langMenu');
  function closeLang(focusBtn) { langMenu.hidden = true; langBtn.setAttribute('aria-expanded', 'false'); if (focusBtn) langBtn.focus(); }
  function openLang() {
    langMenu.hidden = false; langBtn.setAttribute('aria-expanded', 'true');
    const cur = $(`button[data-lang="${I18N.lang}"]`, langMenu); (cur || $('button', langMenu)).focus();
  }
  langBtn.addEventListener('click', () => (langMenu.hidden ? openLang() : closeLang()));
  langMenu.addEventListener('click', e => { const b = e.target.closest('button[data-lang]'); if (!b) return; I18N.set(b.dataset.lang); closeLang(true); });
  langMenu.addEventListener('keydown', e => {
    const bs = $$('button', langMenu), i = bs.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); closeLang(true); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length].focus(); }
    else if (e.key === 'Tab') closeLang(false);
  });
  document.addEventListener('pointerdown', e => { if (!langMenu.hidden && !e.target.closest('.langwrap')) closeLang(false); });
  function onLang() {
    $('#langCode').textContent = I18N.lang.toUpperCase();
    $$('button[data-lang]', langMenu).forEach(b => b.setAttribute('aria-checked', String(b.dataset.lang === I18N.lang)));
    setTheme(currentTheme(), false); showNote(); buildPaintList(); buildSamples(); syncColours();
    if (state.res) { buildColourList(); $$('.crow').forEach(li => li.classList.toggle('sel', +li.dataset.n === state.sel)); updateProgress(); updateSelbar(); }
    setStatus(state.sel ? '' : null);
    if (state.res) updateSelbar(); else $('#selDone').textContent = t('sel.markDone');
    buildStrip(); if (!$('#start').hidden) showContinue();
  }
  document.addEventListener('langchange', onLang);

  /* ---------- detail ---------- */
  $('#remake').addEventListener('click', () => { if (state.source) { openTab('colours'); run(); } });
  $('#cropAgain').addEventListener('click', () => { if (state.original) openCropper(state.original, src => { state.source = src; openTab('colours'); run(); }); });

  /* ---------- print & download ---------- */
  function outlineCanvas() {
    const r = state.res, c = document.createElement('canvas'); c.width = r.w; c.height = r.h;
    const x = c.getContext('2d');
    paint(x, r, { fillAll: false, done: new Set(), sel: null, lines: true });
    drawNumbers(x, r, { sel: null });
    return c;
  }
  function finishedCanvas() {
    const r = state.res, c = document.createElement('canvas'); c.width = r.w; c.height = r.h;
    paint(c.getContext('2d'), r, { fillAll: true, done: new Set(), sel: null, lines: false });
    return c;
  }
  function keyCanvas() {
    const r = state.res, W = 1240, rowH = 64, pad = 56, top = 130;
    const c = document.createElement('canvas'); c.width = W; c.height = top + r.colours.length * rowH + pad + 40;
    const x = c.getContext('2d'), rtl = I18N.dir === 'rtl';
    const X = v => rtl ? W - v : v, start = rtl ? 'right' : 'left', end = rtl ? 'left' : 'right';
    x.direction = I18N.dir;
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    const sans = rtl ? 'Tahoma, "Segoe UI", sans-serif' : 'system-ui, sans-serif';
    x.textAlign = start;
    x.fillStyle = '#1f1b16'; x.font = rtl ? `700 38px ${sans}` : '600 40px Georgia, serif'; x.fillText(t('print.keyTitle'), X(pad), 80);
    x.font = `22px ${sans}`; x.fillStyle = '#6b6257';
    x.fillText(t('print.pageCap', { c: r.colours.length, a: r.regions.length }).split(' · ').slice(0, 2).join(' · '), X(pad), 112);
    r.colours.forEach((col, i) => {
      const y = top + i * rowH;
      x.fillStyle = '#1f1b16'; x.font = '700 30px Georgia, serif'; x.textAlign = end; x.fillText(col.n, X(pad + 40), y + 42);
      x.fillStyle = `rgb(${col.rgb})`; const sx = rtl ? W - pad - 150 : pad + 60; x.fillRect(sx, y + 12, 90, 40); x.strokeStyle = '#999'; x.lineWidth = 1; x.strokeRect(sx + .5, y + 12.5, 90, 40);
      x.textAlign = start;
      x.fillStyle = '#1f1b16'; x.font = `24px ${sans}`; x.fillText(recipeText(col), X(pad + 172), y + 34);
      x.fillStyle = '#6b6257'; x.font = `18px ${sans}`; x.fillText(`${t('print.ofPicture', { p: N(col.area) })} · ${hex(col.rgb)}`, X(pad + 172), y + 56);
    });
    x.fillStyle = '#6b6257'; x.font = '16px system-ui, sans-serif'; x.direction = 'ltr'; x.textAlign = 'left';
    x.fillText('Made with Paint by Numbers · ' + SITE.replace('https://', '') + ' · mixing by Mixbox (CC BY-NC 4.0)', pad, c.height - 30);
    return c;
  }
  function download(canvas, name) {
    canvas.toBlob(b => {
      if (!b) { toast(t('dl.fail'), 'err'); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast(t('dl.done', { f: name }));
    });
  }
  $('#dlPng').addEventListener('click', () => { if (state.res) download(outlineCanvas(), 'paint-by-numbers-outline.png'); });
  $('#dlKey').addEventListener('click', () => { if (state.res) download(keyCanvas(), 'paint-by-numbers-colour-key.png'); });
  $('#print').addEventListener('click', () => {
    const r = state.res; if (!r) return;
    const win = window.open('', '_blank');
    if (!win) { toast(t('print.popup'), 'err'); return; }
    const land = r.w > r.h, size = `${state.paper} ${land ? 'landscape' : 'portrait'}`;
    const rows = r.colours.map(c => `<tr><td class="n">${c.n}</td><td><span class="sw" style="background:rgb(${c.rgb})"></span></td><td>${esc(recipeText(c))}<br><small>${esc(t('print.ofPicture', { p: N(c.area) }))}</small></td></tr>`).join('');
    win.document.write(`<!doctype html><html lang="${I18N.lang}" dir="${I18N.dir}"><head><meta charset="utf-8"><title>Paint by numbers — print</title><style>
      @page { size: ${size}; margin: 8mm; }
      body { margin: 0; font: 11px/1.35 system-ui, sans-serif; color: #111; }
      .page { page-break-after: always; display: flex; flex-direction: column; height: calc(100vh - 2mm); }
      .page:last-child { page-break-after: auto; }
      .img { flex: 1; display: flex; align-items: center; justify-content: center; min-height: 0; }
      .img img { max-width: 100%; max-height: 100%; }
      .cap { font-size: 9px; color: #666; margin-top: 2mm; }
      h1 { font: 600 16px Georgia, serif; margin: 0 0 3mm; }
      .key { display: flex; gap: 6mm; align-items: flex-start; }
      table { border-collapse: collapse; flex: 1; }
      td { padding: 1.4mm 2mm; border-bottom: 1px solid #ddd; vertical-align: middle; }
      td.n { font: 700 13px Georgia, serif; text-align: end; width: 8mm; }
      .sw { display: inline-block; width: 14mm; height: 6mm; border: 1px solid #999; border-radius: 1mm; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      small { color: #666; }
      .prev { width: 38%; } .prev img { width: 100%; border: 1px solid #ccc; }
    </style></head><body>
      <div class="page"><div class="img"><img src="${outlineCanvas().toDataURL('image/png')}"></div>
        <div class="cap">${esc(t('print.pageCap', { c: r.colours.length, a: r.regions.length }))} · <span dir="ltr">${SITE.replace('https://', '')}</span></div></div>
      <div class="page"><h1>${esc(t('print.keyTitle'))}</h1><div class="key"><table>${rows}</table>
        <div class="prev"><img src="${finishedCanvas().toDataURL('image/jpeg', .9)}"><div class="cap">${esc(t('print.preview'))}</div></div></div>
        <div class="cap">${esc(t('print.credit'))}</div></div>
      <script>window.onload = () => setTimeout(() => window.print(), 300);<\/script>
    </body></html>`);
    win.document.close();
  });

  /* =====================================================================
     1. Painting mode: full screen, big controls, screen stays awake
     ===================================================================== */
  let wakeLock = null;
  async function keepAwake() {
    try { if ('wakeLock' in navigator && document.visibilityState === 'visible') { wakeLock = await navigator.wakeLock.request('screen'); } } catch (e) { /* not allowed: fine */ }
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && document.body.classList.contains('painting')) keepAwake(); });
  function enterPaint() {
    if (!state.res) return;
    document.body.classList.add('painting');
    const el = document.documentElement;
    if (el.requestFullscreen && !matchMedia('(display-mode: standalone)').matches) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
    keepAwake();
    if (!state.sel) { const c = state.res.colours.find(c => !state.done.has(c.n)) || state.res.colours[0]; select(c.n, false); }
    buildStrip();
    requestAnimationFrame(() => { fit(); $('#exitPaint').focus({ focusVisible: false }); });
  }
  function exitPaint() {
    document.body.classList.remove('painting');
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    requestAnimationFrame(fit);
  }
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && document.body.classList.contains('painting')) exitPaint(); });
  $('#paintModeBtn').addEventListener('click', enterPaint);
  $('#exitPaint').addEventListener('click', exitPaint);

  // colour strip (visible in painting mode)
  function buildStrip() {
    const el = $('#pstrip'); if (!state.res) { el.innerHTML = ''; return; }
    el.innerHTML = state.res.colours.map(c => `<button type="button" class="pchip${state.done.has(c.n) ? ' isdone' : ''}" data-n="${c.n}" aria-pressed="${state.sel === c.n}" aria-label="${esc(t('row.label', { n: c.n, r: recipeText(c) }))}"><i style="background:rgb(${c.rgb})"></i><b>${c.n}</b></button>`).join('');
    const cur = $('.pchip[aria-pressed="true"]', el);
    if (cur) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  $('#pstrip').addEventListener('click', e => { const b = e.target.closest('.pchip'); if (b) select(+b.dataset.n, true); });
  const _select = select;
  select = function (n, scrollTo) { _select(n, scrollTo); buildStrip(); };   // eslint-disable-line no-func-assign

  /* =====================================================================
     2. Save and continue: project files + automatic save on this device
     ===================================================================== */
  const idb = {
    db: null,
    open() {
      if (!('indexedDB' in window)) return Promise.reject(new Error('no indexedDB'));
      return this.db || (this.db = new Promise((res, rej) => {
        const q = indexedDB.open('pbn', 1);
        q.onupgradeneeded = () => q.result.createObjectStore('kv');
        q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
      }));
    },
    async run(mode, fn) { const db = await this.open(); return new Promise((res, rej) => { const tx = db.transaction('kv', mode); const q = fn(tx.objectStore('kv')); tx.oncomplete = () => res(q && q.result); tx.onerror = () => rej(tx.error); }); },
    get(k) { return this.run('readonly', s => s.get(k)); },
    set(k, v) { return this.run('readwrite', s => s.put(v, k)); },
    del(k) { return this.run('readwrite', s => s.delete(k)); },
  };
  // labels -> run-length bytes (value, varint run) -> gzip when the browser can
  function rle(labels) {
    const out = []; const n = labels.length; let i = 0;
    while (i < n) { const v = labels[i]; let j = i + 1; while (j < n && labels[j] === v) j++; let run = j - i; out.push(v); while (run >= 128) { out.push((run & 127) | 128); run >>>= 7; } out.push(run); i = j; }
    return new Uint8Array(out);
  }
  function unrle(bytes, n) {
    const out = new Uint8Array(n); let p = 0, i = 0;
    while (i < bytes.length && p < n) { const v = bytes[i++]; let run = 0, sh = 0, b; do { b = bytes[i++]; run |= (b & 127) << sh; sh += 7; } while (b & 128); out.fill(v, p, Math.min(n, p + run)); p += run; }
    if (p !== n) throw new Error('size');
    return out;
  }
  async function zip(bytes, dir) {
    const S = dir === 'gz' ? window.CompressionStream : window.DecompressionStream;
    if (!S) return null;
    const st = new Blob([bytes]).stream().pipeThrough(new S('gzip'));
    return new Uint8Array(await new Response(st).arrayBuffer());
  }
  const toB64 = bytes => new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(new Blob([bytes])); });
  const fromB64 = async b64 => new Uint8Array(await (await fetch('data:application/octet-stream;base64,' + b64)).arrayBuffer());
  function thumbData() {
    const r = state.res, s = 200 / Math.max(r.w, r.h), c = document.createElement('canvas');
    c.width = Math.round(r.w * s); c.height = Math.round(r.h * s);
    c.getContext('2d').drawImage(finishedCanvas(), 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .8);
  }
  async function projectData() {
    const r = state.res, raw = rle(r.labels), gz = await zip(raw, 'gz').catch(() => null);
    return {
      app: 'paint-by-numbers', v: 1, saved: new Date().toISOString(), name: state.name || '',
      w: r.w, h: r.h, quality: r.quality, colours: r.colours, regions: r.regions, key: state.key,
      done: [...state.done], paper: state.paper, paints: state.paints, usePaints: state.usePaints,
      enc: gz ? 'rle+gzip' : 'rle', labels: await toB64(gz || raw),
      photo: state.photo.toDataURL('image/jpeg', .86), thumb: thumbData(),
    };
  }
  let saveTimer = null;
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => { if (!state.res) return; try { await idb.set('last', await projectData()); } catch (e) { /* storage full or blocked: the file save still works */ } }, 900);
  }
  async function loadProject(p) {
    if (!p || p.app !== 'paint-by-numbers' || !p.w || !p.h || !p.labels || !Array.isArray(p.colours)) throw new Error('bad');
    let bytes = await fromB64(p.labels);
    if (p.enc === 'rle+gzip') { const u = await zip(bytes, 'gunzip'); if (!u) throw new Error('gzip'); bytes = u; }
    const labels = unrle(bytes, p.w * p.h);
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = p.photo; });
    const pc = document.createElement('canvas'); pc.width = p.w; pc.height = p.h; pc.getContext('2d').drawImage(img, 0, 0, p.w, p.h);
    state.photo = pc; state.source = pc; state.original = pc; state.name = p.name || '';
    if (Array.isArray(p.paints) && p.paints.length) { state.paints = p.paints; savePaints(); buildPaintList(); }
    if (p.paper) { state.paper = p.paper; syncSeg('paper', p.paper); }
    if (p.quality && QUALITY[p.quality]) { state.quality = p.quality; syncSeg('quality', p.quality); state.colours = p.colours.length; syncColours(); }
    showWork();
    onResult({ w: p.w, h: p.h, labels, colours: p.colours, regions: p.regions, quality: p.quality }, { done: p.done || [], key: p.key, quiet: true });
    toast(t('proj.progress', { d: state.done.size, n: p.colours.length }));
  }
  async function openProjectFile(f) {
    toast(t('proj.loading'));
    try { await loadProject(JSON.parse(await f.text())); } catch (e) { console.error(e); toast(t('proj.bad'), 'err'); }
  }
  const slug = s => (s || 'painting').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'painting';
  $('#saveProj').addEventListener('click', async () => {
    if (!state.res) return;
    const name = slug(state.name) + '.pbn';
    const blob = new Blob([JSON.stringify(await projectData())], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast(t('proj.saved', { f: name }));
  });
  const projFile = $('#projFile');
  ['#openProjectBtn', '#openProj2'].forEach(id => $(id).addEventListener('click', () => projFile.click()));
  projFile.addEventListener('change', () => { if (projFile.files[0]) openProjectFile(projFile.files[0]); projFile.value = ''; });

  // "continue where you left off" on the start screen
  async function showContinue() {
    let p = null; try { p = await idb.get('last'); } catch (e) { return; }
    const card = $('#continueCard');
    if (!p || !p.colours) { card.hidden = true; return; }
    $('#continueThumb').src = p.thumb || '';
    $('#continueName').textContent = p.name || t('proj.untitled');
    $('#continueSub').textContent = t('proj.progress', { d: (p.done || []).length, n: p.colours.length });
    card.hidden = false;
    $('#continueBtn').onclick = () => loadProject(p).catch(() => toast(t('proj.bad'), 'err'));
    $('#forgetBtn').onclick = async () => {
      card.hidden = true;
      try { await idb.del('last'); } catch (e) { /* ignore */ }
      undoToast(t('proj.forgotten'), async () => { try { await idb.set('last', p); } catch (e) { /* ignore */ } showContinue(); });
    };
  }
  showContinue();

  /* =====================================================================
     3. Paint amount (rough): area on paper × two thin coats
     ===================================================================== */
  const PAPER_MM = { A4: [210, 297], A3: [297, 420] };
  const CM2_PER_ML = 100, COATS = 2, WASTE = 1.3;       // ~0.1 mm wet film per coat, plus palette waste
  function pictureCm2() {
    const r = state.res, [a, b] = PAPER_MM[state.paper] || PAPER_MM.A4;
    const [pw, ph] = r.w > r.h ? [b, a] : [a, b];
    const W = pw - 16, H = ph - 22, s = Math.min(W / r.w, H / r.h);
    return (r.w * s) * (r.h * s) / 100;
  }
  function mlFor(c) { return c.area / 100 * pictureCm2() * COATS / CM2_PER_ML * WASTE; }
  function fmtNum(v) { const x = v < 10 ? Math.round(v * 10) / 10 : Math.round(v); return I18N.lang === 'it' ? String(x).replace('.', ',') : I18N.lang === 'fa' ? N(x).replace('.', '٫') : String(x); }
  function fmtMl(v) { return v < 0.5 ? t('ml.less') : '≈ ' + t('ml.unit', { v: fmtNum(v) }); }

  /* =====================================================================
     4. Crop and rotate before converting
     ===================================================================== */
  const crop = { img: null, rot: 0, aspect: 'free', full: null, rect: null, cw: 0, ch: 0, done: null, prevFocus: null };
  const ASPECT = { free: 0, portrait: 210 / 297, landscape: 297 / 210, square: 1 };
  function rotatedCanvas(img, rot, maxDim) {
    const s = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.round(img.width * s), h = Math.round(img.height * s);
    const c = document.createElement('canvas');
    c.width = rot % 180 ? h : w; c.height = rot % 180 ? w : h;
    const x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(rot * Math.PI / 180); x.drawImage(img, -w / 2, -h / 2, w, h);
    return c;
  }
  function openCropper(img, done) {
    crop.img = img; crop.rot = 0; crop.done = done; crop.prevFocus = document.activeElement;
    setAspect('free', false);
    $('#cropper').hidden = false; document.body.classList.add('cropping');
    requestAnimationFrame(() => { layoutCrop(true); $('#cropApply').focus({ focusVisible: false }); });
  }
  function closeCropper() { $('#cropper').hidden = true; document.body.classList.remove('cropping'); if (crop.prevFocus && crop.prevFocus.focus) crop.prevFocus.focus(); }
  function layoutCrop(reset) {
    crop.full = rotatedCanvas(crop.img, crop.rot, 1600);
    const cv2 = $('#cropCanvas'), stage = $('#cropStage');
    cv2.width = crop.full.width; cv2.height = crop.full.height; cv2.getContext('2d').drawImage(crop.full, 0, 0);
    const s = Math.min((stage.clientWidth - 32) / crop.full.width, (stage.clientHeight - 32) / crop.full.height);
    crop.cw = Math.round(crop.full.width * s); crop.ch = Math.round(crop.full.height * s);
    const fr = $('#cropFrame'); fr.style.width = crop.cw + 'px'; fr.style.height = crop.ch + 'px';
    if (reset || !crop.rect) resetRect(); else clampRect();
    drawRect();
  }
  function resetRect() {
    const a = ASPECT[crop.aspect];
    let w = crop.cw, h = crop.ch;
    if (a) { if (w / h > a) w = h * a; else h = w / a; }
    crop.rect = { x: (crop.cw - w) / 2, y: (crop.ch - h) / 2, w, h };
  }
  function clampRect() {
    const r = crop.rect; r.w = Math.min(r.w, crop.cw); r.h = Math.min(r.h, crop.ch);
    r.x = Math.max(0, Math.min(crop.cw - r.w, r.x)); r.y = Math.max(0, Math.min(crop.ch - r.h, r.y));
  }
  function drawRect() { const r = crop.rect, el = $('#cropRect'); el.style.transform = `translate(${r.x}px, ${r.y}px)`; el.style.width = r.w + 'px'; el.style.height = r.h + 'px'; }
  function setAspect(a, apply = true) {
    crop.aspect = a;
    $$('#cropAspect button').forEach(b => { const on = b.dataset.a === a; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
    if (apply) { resetRect(); drawRect(); }
  }
  $('#cropAspect').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setAspect(b.dataset.a); });
  $('#rotL').addEventListener('click', () => { crop.rot = (crop.rot + 270) % 360; layoutCrop(true); });
  $('#rotR').addEventListener('click', () => { crop.rot = (crop.rot + 90) % 360; layoutCrop(true); });
  $('#cropReset').addEventListener('click', () => { crop.rot = 0; setAspect('free', false); layoutCrop(true); });
  $('#cropCancel').addEventListener('click', closeCropper);
  $('#cropper').addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); closeCropper(); }
    if (e.target === $('#cropRect') && e.key.startsWith('Arrow')) {
      e.preventDefault(); const d = e.shiftKey ? 20 : 4, r = crop.rect;
      if (e.key === 'ArrowLeft') r.x -= d; if (e.key === 'ArrowRight') r.x += d; if (e.key === 'ArrowUp') r.y -= d; if (e.key === 'ArrowDown') r.y += d;
      clampRect(); drawRect();
    }
  });
  window.addEventListener('resize', () => { if (!$('#cropper').hidden) layoutCrop(false); });
  let cdrag = null;
  $('#cropRect').addEventListener('pointerdown', e => {
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
    cdrag = { h: e.target.dataset.h || 'move', sx: e.clientX, sy: e.clientY, r: { ...crop.rect } };
  });
  $('#cropRect').addEventListener('pointermove', e => {
    if (!cdrag) return;
    const dx = e.clientX - cdrag.sx, dy = e.clientY - cdrag.sy, o = cdrag.r, a = ASPECT[crop.aspect], MIN = 32;
    if (cdrag.h === 'move') { crop.rect = { ...o, x: o.x + dx, y: o.y + dy }; clampRect(); drawRect(); return; }
    // the opposite corner stays fixed
    const left = cdrag.h[1] === 'l', top = cdrag.h[0] === 't';
    const ax = left ? o.x + o.w : o.x, ay = top ? o.y + o.h : o.y;
    let px = Math.max(0, Math.min(crop.cw, (left ? o.x : o.x + o.w) + dx));
    let py = Math.max(0, Math.min(crop.ch, (top ? o.y : o.y + o.h) + dy));
    let w = Math.max(MIN, Math.abs(px - ax)), h = Math.max(MIN, Math.abs(py - ay));
    if (a) {
      if (w / h > a) w = h * a; else h = w / a;
      const maxW = left ? ax : crop.cw - ax, maxH = top ? ay : crop.ch - ay;
      if (w > maxW) { w = maxW; h = w / a; } if (h > maxH) { h = maxH; w = h * a; }
    } else { w = Math.min(w, left ? ax : crop.cw - ax); h = Math.min(h, top ? ay : crop.ch - ay); }
    crop.rect = { x: left ? ax - w : ax, y: top ? ay - h : ay, w, h }; drawRect();
  });
  const endCrop = () => { cdrag = null; };
  $('#cropRect').addEventListener('pointerup', endCrop); $('#cropRect').addEventListener('pointercancel', endCrop);
  $('#cropApply').addEventListener('click', () => {
    const big = rotatedCanvas(crop.img, crop.rot, 4000), f = big.width / crop.cw, r = crop.rect;
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(r.w * f)); out.height = Math.max(1, Math.round(r.h * f));
    out.getContext('2d').drawImage(big, Math.round(r.x * f), Math.round(r.y * f), out.width, out.height, 0, 0, out.width, out.height);
    const done = crop.done; closeCropper(); done(out);
  });

  /* =====================================================================
     5. Edit colours: change, merge, move one area (with undo)
     ===================================================================== */
  let ew = null, reqId = 0; const pending = new Map();
  function callWorker(msg) {
    if (!ew) {
      ew = new Worker('js/engine.worker.js');
      ew.onmessage = e => { const m = e.data, p = pending.get(m.id); if (!p) return; pending.delete(m.id); m.type === 'error' ? p.rej(new Error(m.message)) : p.res(m); };
    }
    const id = ++reqId;
    return new Promise((res, rej) => { pending.set(id, { res, rej }); ew.postMessage({ ...msg, id }); });
  }
  function snapshot() { const r = state.res; return { labels: r.labels.slice(), colours: JSON.parse(JSON.stringify(r.colours)), regions: r.regions, done: [...state.done], sel: state.sel }; }
  function restore(sn) { const r = state.res; r.labels = sn.labels; r.colours = sn.colours; r.regions = sn.regions; state.done = new Set(sn.done); afterEdit(sn.sel); }
  // drop empty colours and keep numbers 1..k without gaps
  function compact() {
    const r = state.res, n = r.labels.length, cnt = new Map();
    for (let k = 0; k < n; k++) cnt.set(r.labels[k], (cnt.get(r.labels[k]) || 0) + 1);
    const keep = r.colours.filter(c => cnt.get(c.n));
    const map = new Uint8Array(256); keep.forEach((c, i) => { map[c.n] = i + 1; });
    for (let k = 0; k < n; k++) r.labels[k] = map[r.labels[k]];
    state.done = new Set([...state.done].filter(d => map[d]).map(d => map[d]));
    const sel = state.sel && map[state.sel] ? map[state.sel] : null;
    r.colours = keep.map(c => ({ ...c, n: map[c.n], area: Math.round(1000 * cnt.get(c.n) / n) / 10 }));
    return { map, sel };
  }
  function afterEdit(sel) {
    computeEdges(); buildColourList(); updateProgress();
    state.sel = null; select(sel && state.res.colours.some(c => c.n === sel) ? sel : null, false);
    scheduleSave();
  }
  async function relabelled(sel, msg, sn) {
    busy(true, t('busy.prepare') + '…', 60);
    try {
      const r = state.res, m = await callWorker({ type: 'regions', w: r.w, h: r.h, labels: r.labels.slice() });
      r.regions = m.regions; busy(false); afterEdit(sel);
      undoToast(msg, () => restore(sn));
    } catch (e) { busy(false); restore(sn); toast(t('edit.fail'), 'err'); }
  }
  function mergeInto(a, b) {
    const sn = snapshot(), L = state.res.labels;
    for (let k = 0; k < L.length; k++) if (L[k] === a) L[k] = b;
    state.done.delete(a);
    const { map } = compact();
    relabelled(map[b], t('edit.merged', { a, b }), sn);
  }
  function moveArea(px, b) {
    const r = state.res, L = r.labels, w = r.w, h = r.h, s0 = px.y * w + px.x, a = L[s0];
    if (a === b) return;
    const sn = snapshot(), stack = [s0]; L[s0] = b;
    while (stack.length) {
      const k = stack.pop(), x = k % w;
      if (x > 0 && L[k - 1] === a) { L[k - 1] = b; stack.push(k - 1); }
      if (x < w - 1 && L[k + 1] === a) { L[k + 1] = b; stack.push(k + 1); }
      if (k >= w && L[k - w] === a) { L[k - w] = b; stack.push(k - w); }
      if (k < w * h - w && L[k + w] === a) { L[k + w] = b; stack.push(k + w); }
    }
    const { map, sel } = compact();
    relabelled(sel || map[b], t('edit.moved', { b: map[b] }), sn);
  }
  async function changeColour(n, rgb) {
    const sn = snapshot(), c = state.res.colours.find(c => c.n === n);
    const paints = state.usePaints ? state.paints.filter(p => p.name.trim()) : [];
    try {
      const m = await callWorker({ type: 'recipe', rgb, paints: paints.length >= 2 && c.recipe ? paints : [] });
      c.rgb = m.rgb.map(v => v | 0); c.recipe = m.recipe; c.de = m.de;
      afterEdit(n); undoToast(t('edit.changed', { n }), () => restore(sn));
    } catch (e) { toast(t('edit.fail'), 'err'); }
  }
  // the area to move: the last tapped spot if it is this colour, else the area being stepped through
  function moveTarget() {
    const r = state.res, n = state.sel;
    if (state.tapPx && r.labels[state.tapPx.y * r.w + state.tapPx.x] === n) return state.tapPx;
    if (state.areaIdx >= 0 && state.areas[state.areaIdx]) { const [x, y] = state.areas[state.areaIdx]; return { x: Math.round(x), y: Math.round(y) }; }
    return null;
  }
  const editDlg = $('#editDlg');
  function swatchButtons(n, onPick) {
    return state.res.colours.filter(c => c.n !== n).map(c => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'swatch-btn';
      b.innerHTML = `<i style="background:rgb(${c.rgb})"></i><b>${c.n}</b>`;
      b.setAttribute('aria-label', t('row.label', { n: c.n, r: recipeText(c) }));
      b.addEventListener('click', () => { editDlg.close(); onPick(c.n); });
      return b;
    });
  }
  $('#selEdit').addEventListener('click', () => {
    const n = state.sel; if (!n) return;
    const c = state.res.colours.find(c => c.n === n);
    $('#editTitle').textContent = t('edit.title', { n });
    $('#editColour').value = hex(c.rgb);
    $('#mergeHint').textContent = t('edit.mergeHint', { n });
    $('#mergeList').replaceChildren(...swatchButtons(n, b => mergeInto(n, b)));
    const tgt = moveTarget();
    $('#moveHint').textContent = tgt ? t('edit.moveHint') : t('edit.moveNone');
    $('#moveList').replaceChildren(...(tgt ? swatchButtons(n, b => moveArea(tgt, b)) : []));
    editDlg.showModal();
  });
  $('#editApply').addEventListener('click', () => { const n = state.sel; editDlg.close(); if (n) changeColour(n, fromHex($('#editColour').value)); });
  editDlg.addEventListener('click', e => { if (e.target === editDlg) editDlg.close(); });

  /* =====================================================================
     6. Install as an app (PWA) + offline
     ===================================================================== */
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
  let installEvt = null;
  const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (!isStandalone()) $('#installBtn').hidden = false; });
  if (isIOS && !isStandalone()) $('#installBtn').hidden = false;
  $('#installBtn').addEventListener('click', async () => {
    if (installEvt) { installEvt.prompt(); const c = await installEvt.userChoice.catch(() => null); installEvt = null; if (c && c.outcome === 'accepted') $('#installBtn').hidden = true; }
    else if (isIOS) {
      const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = t('pwa.ios');
      $('#toasts').appendChild(el); setTimeout(() => { el.classList.add('leaving'); setTimeout(() => el.remove(), 320); }, 9000);
    }
  });
  window.addEventListener('appinstalled', () => { $('#installBtn').hidden = true; toast(t('pwa.installed')); });

  I18N.set(I18N.lang);
})();
