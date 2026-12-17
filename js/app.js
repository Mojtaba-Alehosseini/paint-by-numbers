/* Paint by Numbers — UI */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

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
    source: null,      // ImageBitmap / HTMLImageElement of the original photo
    photo: null,       // canvas with the working-size photo
    res: null,         // worker result
    edge: null,
    sel: null,
    done: new Set(),
    zoom: 1, fitZoom: 1,
    worker: null,
  };
  if (!state.paints) state.paints = PAINT_SETS.amsterdam12.paints.map(([name, rgb]) => ({ name, rgb }));
  state.colours = QUALITY[state.quality].colours;

  const cv = $('#cv'), ctx = cv.getContext('2d');
  const scroll = $('#scroll');

  /* ---------- segmented controls ---------- */
  function syncSeg(name, value) {
    $$(`.seg[data-bind="${name}"] button`).forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === value)));
  }
  $$('.seg[data-bind]').forEach(seg => {
    seg.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const name = seg.dataset.bind, v = b.dataset.v;
      if (name === 'quality') { state.quality = v; state.colours = QUALITY[v].colours; store.set('quality', v); syncColours(); }
      if (name === 'paper') { state.paper = v; store.set('paper', v); }
      if (name === 'view') { state.view = v; $('#split').hidden = v !== 'compare'; render(); }
      syncSeg(name, v);
    });
  });
  syncSeg('quality', state.quality); syncSeg('paper', state.paper); syncSeg('view', state.view);
  function syncColours() { $('#colours').value = state.colours; $('#colOut').textContent = state.colours; }
  $('#colours').addEventListener('input', e => { state.colours = +e.target.value; $('#colOut').textContent = state.colours; });
  syncColours();

  /* ---------- tabs ---------- */
  $$('.tabs button').forEach(t => t.addEventListener('click', () => {
    $$('.tabs button').forEach(x => x.setAttribute('aria-selected', String(x === t)));
    $$('.tabpanel').forEach(p => p.hidden = p.dataset.panel !== t.dataset.tab);
  }));

  /* ---------- loading a photo ---------- */
  const drop = $('#drop'), file = $('#file');
  drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } });
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) openFile(f); });
  file.addEventListener('change', () => { if (file.files[0]) openFile(file.files[0]); file.value = ''; });
  $('#newPhoto').addEventListener('click', () => file.click());

  async function openFile(f) {
    let img;
    try {
      img = await createImageBitmap(f, { imageOrientation: 'from-image' });
    } catch (e) {
      try { img = await loadViaImg(f); } catch (e2) {
        alert('This browser could not open that file. If it is a HEIC photo from an iPhone, save it as JPG first.');
        return;
      }
    }
    state.source = img;
    $('#start').hidden = true; $('#work').hidden = false; $('#newPhoto').hidden = false;
    run();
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

    if (state.worker) state.worker.terminate();
    const wk = state.worker = new Worker('js/engine.worker.js');
    busy(true, 'Preparing…', 2);
    wk.onmessage = (ev) => {
      const m = ev.data;
      if (m.type === 'progress') busy(true, m.step + '…', m.pct);
      else if (m.type === 'error') { busy(false); setStatus('Something went wrong: ' + m.message); }
      else if (m.type === 'result') { busy(false); wk.terminate(); state.worker = null; onResult(m); }
    };
    wk.onerror = (e) => { busy(false); setStatus('Something went wrong while processing the photo.'); console.error(e); };
    wk.postMessage({ type: 'process', w, h, rgba, settings, paints }, [rgba.buffer]);
  }
  function busy(on, step, pct) {
    $('#busy').hidden = !on;
    if (on) { $('#busyStep').textContent = step; $('#busyBar').style.width = (pct || 0) + '%'; }
  }

  function onResult(r) {
    state.res = r; state.sel = null; state.done = new Set();
    const { w, h, labels } = r, edge = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = y * w + x, v = labels[k];
      if ((x + 1 < w && labels[k + 1] !== v) || (y + 1 < h && labels[k + w] !== v) || (x > 0 && labels[k - 1] !== v) || (y > 0 && labels[k - w] !== v)) edge[k] = 1;
    }
    state.edge = edge;
    cv.width = w; cv.height = h;
    buildColourList(); fit(); render(); setStatus('');
  }

  /* ---------- colour list ---------- */
  const recipeText = c => {
    if (!c.recipe) return 'Mix to match the swatch';
    if (c.recipe.length === 1) return `${c.recipe[0].name} — straight from the tube`;
    return c.recipe.slice().sort((a, b) => b.parts - a.parts).map(p => `${p.parts} ${p.name}`).join(' + ');
  };
  const hex = rgb => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');
  function buildColourList() {
    const r = state.res, list = $('#colourList');
    $('#summary').innerHTML = `<b>${r.colours.length}</b> colours · <b>${r.regions.length}</b> areas · ${state.quality[0].toUpperCase() + state.quality.slice(1)} detail` +
      (r.colours[0].recipe ? '' : ' · <span>no paints set — <a href="#" id="toPaints">add your paints</a> for recipes</span>');
    const tp = $('#toPaints'); if (tp) tp.onclick = e => { e.preventDefault(); $('.tabs button[data-tab="paints"]').click(); };
    list.innerHTML = '';
    r.colours.forEach(c => {
      const li = document.createElement('li');
      li.className = 'crow'; li.dataset.n = c.n; li.tabIndex = 0;
      li.innerHTML = `<span class="n">${c.n}</span><span class="sw" style="background:rgb(${c.rgb})"></span>
        <span class="rec">${recipeText(c)}<small>${c.area}% of picture · ${hex(c.rgb)}</small></span>
        <label class="done"><input type="checkbox" aria-label="Colour ${c.n} done"> done</label>`;
      const cb = $('input', li);
      cb.addEventListener('click', e => { e.stopPropagation(); cb.checked ? state.done.add(c.n) : state.done.delete(c.n); li.classList.toggle('isdone', cb.checked); render(); });
      $('.done', li).addEventListener('click', e => e.stopPropagation());
      li.addEventListener('click', () => select(state.sel === c.n ? null : c.n, true));
      li.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); li.click(); } });
      list.appendChild(li);
    });
  }
  function select(n, scrollTo) {
    state.sel = n;
    $$('.crow').forEach(li => li.classList.toggle('sel', +li.dataset.n === n));
    const r = state.res;
    if (n) {
      const c = r.colours.find(c => c.n === n), cnt = r.regions.filter(g => g[2] === n).length;
      setStatus(`Number ${n}: ${recipeText(c)} — ${cnt} area${cnt === 1 ? '' : 's'}`);
      if (state.view === 'photo' || state.view === 'colours') { state.view = 'numbers'; syncSeg('view', 'numbers'); $('#split').hidden = true; }
    } else setStatus('');
    render();
    if (n && scrollTo) {
      const g = r.regions.filter(g => g[2] === n).sort((a, b) => b[3] - a[3])[0];
      if (g) scroll.scrollTo({ left: g[0] * state.zoom - scroll.clientWidth / 2, top: g[1] * state.zoom - scroll.clientHeight / 2, behavior: 'smooth' });
    }
  }
  function setStatus(t) { $('#status').textContent = t || (state.res ? 'Tap a colour on the right, or tap an area of the picture.' : ''); }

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
  }
  $('#split').addEventListener('input', render);

  /* ---------- zoom ---------- */
  function applyZoom() { cv.style.width = (cv.width * state.zoom) + 'px'; cv.style.height = (cv.height * state.zoom) + 'px'; }
  function fit() {
    const z = Math.min((scroll.clientWidth - 16) / cv.width, (scroll.clientHeight - 16) / cv.height);
    state.fitZoom = state.zoom = z > 0 ? z : .3; applyZoom();
  }
  function zoomBy(f) {
    const cx = (scroll.scrollLeft + scroll.clientWidth / 2) / state.zoom, cy = (scroll.scrollTop + scroll.clientHeight / 2) / state.zoom;
    state.zoom = Math.max(state.fitZoom, Math.min(4, state.zoom * f)); applyZoom();
    scroll.scrollLeft = cx * state.zoom - scroll.clientWidth / 2; scroll.scrollTop = cy * state.zoom - scroll.clientHeight / 2;
  }
  $('#zin').addEventListener('click', () => zoomBy(1.5));
  $('#zout').addEventListener('click', () => zoomBy(1 / 1.5));
  $('#zfit').addEventListener('click', fit);
  window.addEventListener('resize', () => { if (state.res && Math.abs(state.zoom - state.fitZoom) < 1e-6) fit(); });
  cv.addEventListener('click', e => {
    const r = state.res; if (!r) return;
    const b = cv.getBoundingClientRect();
    const x = Math.floor((e.clientX - b.left) / b.width * r.w), y = Math.floor((e.clientY - b.top) / b.height * r.h);
    if (x < 0 || y < 0 || x >= r.w || y >= r.h) return;
    const n = r.labels[y * r.w + x];
    select(state.sel === n ? null : n, false);
    const li = $(`.crow[data-n="${n}"]`); if (li) li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });

  /* ---------- my paints ---------- */
  const presetSel = $('#presetSel');
  Object.entries(PAINT_SETS).forEach(([k, s]) => presetSel.add(new Option(s.label, k)));
  const showNote = () => { $('#presetNote').textContent = PAINT_SETS[presetSel.value].note; };
  presetSel.addEventListener('change', showNote); showNote();
  $('#loadPreset').addEventListener('click', () => {
    state.paints = PAINT_SETS[presetSel.value].paints.map(([name, rgb]) => ({ name, rgb: rgb.slice() }));
    savePaints(); buildPaintList();
  });
  $('#addPaint').addEventListener('click', () => { state.paints.push({ name: 'New paint', rgb: [128, 128, 128] }); savePaints(); buildPaintList(); const i = $$('.prow input[type=text]').pop(); if (i) { i.focus(); i.select(); } });
  const usePaints = $('#usePaints');
  usePaints.checked = state.usePaints;
  const syncUse = () => { $('#paintsBox').style.opacity = state.usePaints ? 1 : .45; };
  usePaints.addEventListener('change', () => { state.usePaints = usePaints.checked; store.set('usePaints', state.usePaints); syncUse(); });
  syncUse();
  $('#applyPaints').addEventListener('click', () => { if (state.source) { $('.tabs button[data-tab="colours"]').click(); run(); } });
  function savePaints() { store.set('paints', state.paints); }
  const fromHex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  function buildPaintList() {
    const ul = $('#paintList'); ul.innerHTML = '';
    state.paints.forEach((p, i) => {
      const li = document.createElement('li'); li.className = 'prow';
      li.innerHTML = `<input type="color" aria-label="Colour of ${p.name}" value="${hex(p.rgb)}"><input type="text" aria-label="Paint name" value=""><button class="rm" aria-label="Remove ${p.name}">×</button>`;
      const [ci, ti, rm] = li.children;
      ti.value = p.name;
      ci.addEventListener('input', () => { p.rgb = fromHex(ci.value); savePaints(); });
      ti.addEventListener('change', () => { p.name = ti.value; savePaints(); });
      rm.addEventListener('click', () => { state.paints.splice(i, 1); savePaints(); buildPaintList(); });
      ul.appendChild(li);
    });
  }
  buildPaintList();

  /* ---------- detail ---------- */
  $('#remake').addEventListener('click', () => { if (state.source) { $('.tabs button[data-tab="colours"]').click(); run(); } });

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
  $('#dlPng').addEventListener('click', () => {
    if (!state.res) return;
    outlineCanvas().toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'paint-by-numbers-outline.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
  });
  $('#print').addEventListener('click', () => {
    const r = state.res; if (!r) return;
    const win = window.open('', '_blank');
    if (!win) { alert('Please allow pop-ups for this page to print.'); return; }
    const land = r.w > r.h, size = `${state.paper} ${land ? 'landscape' : 'portrait'}`;
    const rows = r.colours.map(c => `<tr><td class="n">${c.n}</td><td><span class="sw" style="background:rgb(${c.rgb})"></span></td><td>${recipeText(c)}<br><small>${c.area}% of picture</small></td></tr>`).join('');
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Paint by numbers — print</title><style>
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
      td.n { font: 700 13px Georgia, serif; text-align: right; width: 8mm; }
      .sw { display: inline-block; width: 14mm; height: 6mm; border: 1px solid #999; border-radius: 1mm; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      small { color: #666; }
      .prev { width: 38%; } .prev img { width: 100%; border: 1px solid #ccc; }
    </style></head><body>
      <div class="page"><div class="img"><img src="${outlineCanvas().toDataURL('image/png')}"></div>
        <div class="cap">${r.colours.length} colours · ${r.regions.length} areas · print at 100% (actual size)</div></div>
      <div class="page"><h1>Colour key</h1><div class="key"><table>${rows}</table>
        <div class="prev"><img src="${finishedCanvas().toDataURL('image/jpeg', .9)}"><div class="cap">What it looks like when finished</div></div></div>
        <div class="cap">Mixing predicted with Mixbox (CC BY-NC 4.0). Recipes are a starting point — compare with the swatch and adjust.</div></div>
      <script>window.onload = () => setTimeout(() => window.print(), 300);<\/script>
    </body></html>`);
    win.document.close();
  });
})();
