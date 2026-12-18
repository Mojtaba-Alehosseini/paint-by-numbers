/* "Start painting" guide in English, Italian and Persian.
   © 2026 Mojtaba Alehosseini · CC BY-NC 4.0 */
(() => {
  'use strict';
  const ICONS = {
    paper: '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 12h7M9 16h5"/></svg>',
    paint: '<svg viewBox="0 0 24 24"><path d="M9 3h6v4l2 2v10a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9l2-2z"/><path d="M7 13h10"/></svg>',
    brush: '<svg viewBox="0 0 24 24"><path d="M14.5 4.5l5 5-7.5 7.5-5-5z"/><path d="M7 12l-2.5 2.5c-1.5 1.5-1 4-1.5 5.5 1.5-.5 4 0 5.5-1.5L11 16"/></svg>',
    tools: '<svg viewBox="0 0 24 24"><path d="M7 8h10l-1 12H8z"/><path d="M6 8h12"/><path d="M10 4h4"/><path d="M12 4v4"/></svg>',
  };

  const T = {
    en: {
      dir: 'ltr', title: 'Start painting',
      sub: 'Everything you need for your first painting. Nothing more.',
      items: [
        ['paper', 'Paper', 'Heavy card or acrylic paper, 250–300 g/m². A4 is a good size for a first painting. Print the outline on it, or trace it.', 'Normal printer paper curls when the paint is wet.'],
        ['paint', 'Paint', 'A student set of acrylic paints with 10–12 tubes, plus one extra large tube of white.', 'Acrylics dry fast, wash off with water and cover the outline well.'],
        ['brush', 'Brushes', 'A set of synthetic brushes: a small round one (size 0–2) for details, a medium round one, and a flat one for big areas.', 'Wash them with water and soap right after painting, before the paint dries.'],
        ['tools', 'Other things', 'A palette or an old plate, two jars of water, paper towels, and masking tape to fix the paper to a board.', 'One jar for rinsing brushes, one with clean water.'],
      ],
      tipsTitle: 'A few tips',
      tips: [
        'Paint one colour at a time: fill all its areas, then tick it done in the app.',
        'Big areas first, small details last.',
        'Mix a little more paint than you need. Mixing the same colour again is hard.',
        'Two thin coats look better than one thick coat.',
      ],
      kit: 'Our own starter kit: Amsterdam Standard acrylics (12 × 20 ml), a Nicpro set of 12 brushes and Tesa masking tape. About €37 in total on Amazon Italy (2026).',
      langLabel: 'Language',
    },
    it: {
      dir: 'ltr', title: 'Per iniziare a dipingere',
      sub: 'Tutto quello che serve per il primo quadro. Niente di più.',
      items: [
        ['paper', 'Carta', 'Cartoncino pesante o carta per acrilici, 250–300 g/m². Il formato A4 va bene per il primo quadro. Stampa il disegno sopra, oppure ricalcalo.', 'La normale carta da stampante si ondula quando il colore è bagnato.'],
        ['paint', 'Colori', 'Una confezione di colori acrilici per studenti con 10–12 tubetti, più un tubetto grande di bianco.', 'Gli acrilici asciugano in fretta, si lavano con l’acqua e coprono bene il disegno.'],
        ['brush', 'Pennelli', 'Un set di pennelli sintetici: uno tondo piccolo (n. 0–2) per i dettagli, uno tondo medio e uno piatto per le zone grandi.', 'Lavali con acqua e sapone subito dopo, prima che il colore si asciughi.'],
        ['tools', 'Altro', 'Una tavolozza o un vecchio piatto, due barattoli d’acqua, carta da cucina e nastro di carta per fissare il foglio su una tavoletta.', 'Un barattolo per sciacquare i pennelli, uno con acqua pulita.'],
      ],
      tipsTitle: 'Qualche consiglio',
      tips: [
        'Dipingi un colore alla volta: riempi tutte le sue zone, poi segnalo come fatto nell’app.',
        'Prima le zone grandi, i piccoli dettagli alla fine.',
        'Prepara un po’ più colore del necessario. Rifare la stessa tinta è difficile.',
        'Due mani sottili sono meglio di una mano spessa.',
      ],
      kit: 'Il nostro kit: acrilici Amsterdam Standard (12 × 20 ml), un set di 12 pennelli Nicpro e nastro di carta Tesa. Circa 37 € in tutto su Amazon Italia (2026).',
      langLabel: 'Lingua',
    },
    fa: {
      dir: 'rtl', title: 'شروع نقاشی',
      sub: 'هر چیزی که برای اولین نقاشی لازم دارید. نه بیشتر.',
      items: [
        ['paper', 'کاغذ', 'مقوای ضخیم یا کاغذ مخصوص اکریلیک، ۲۵۰ تا ۳۰۰ گرم. اندازهٔ A4 برای اولین نقاشی مناسب است. طرح را روی آن چاپ کنید یا از رویش بکشید.', 'کاغذ معمولی پرینتر با رنگ خیس موج برمی‌دارد.'],
        ['paint', 'رنگ', 'یک ست رنگ اکریلیک دانشجویی با ۱۰ تا ۱۲ تیوب، به‌اضافهٔ یک تیوب بزرگ رنگ سفید.', 'اکریلیک زود خشک می‌شود، با آب پاک می‌شود و خطوط طرح را خوب می‌پوشاند.'],
        ['brush', 'قلم‌مو', 'یک ست قلم‌موی مصنوعی: یک قلم‌موی گرد ریز (شمارهٔ ۰ تا ۲) برای جزئیات، یک گرد متوسط و یک تخت برای سطح‌های بزرگ.', 'بلافاصله بعد از کار، قلم‌موها را با آب و صابون بشویید تا رنگ رویشان خشک نشود.'],
        ['tools', 'وسایل دیگر', 'یک پالت یا بشقاب کهنه، دو لیوان آب، دستمال کاغذی و نوارچسب کاغذی برای ثابت کردن کاغذ روی یک تخته.', 'یک لیوان برای شستن قلم‌مو و یکی با آب تمیز.'],
      ],
      tipsTitle: 'چند نکته',
      tips: [
        'هر بار فقط یک رنگ: همهٔ بخش‌های آن را پر کنید، بعد در برنامه تیک «انجام شد» بزنید.',
        'اول سطح‌های بزرگ، در آخر جزئیات کوچک.',
        'کمی بیشتر از نیاز رنگ بسازید. ساختن دوبارهٔ همان رنگ سخت است.',
        'دو لایهٔ نازک بهتر از یک لایهٔ ضخیم است.',
      ],
      kit: 'ست شروع خود ما: ۱۲ تیوب ۲۰ میلی‌لیتری رنگ اکریلیک Amsterdam Standard، ست ۱۲تایی قلم‌موی Nicpro و نوارچسب کاغذی Tesa. در کل حدود ۳۷ یورو در آمازون ایتالیا (۲۰۲۶).',
      langLabel: 'زبان',
    },
  };

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem('pbn.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pbn.' + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } },
  };
  const nav = (navigator.language || 'en').slice(0, 2);
  let lang = store.get('guideLang', T[nav] ? nav : 'en');

  function bodyHTML(t) {
    return `<ul class="kit">${t.items.map(([ic, h, p, note]) =>
      `<li><span class="kit-ic" aria-hidden="true">${ICONS[ic]}</span><div><h3>${esc(h)}</h3><p>${esc(p)}</p><p class="kit-note">${esc(note)}</p></div></li>`).join('')}</ul>
      <div class="tips"><h3>${esc(t.tipsTitle)}</h3><ul>${t.tips.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>
      <p class="kit-buy">${esc(t.kit)}</p>`;
  }

  function apply(l, animate) {
    lang = l; const t = T[l];
    document.querySelectorAll('.guide-body').forEach(b => { b.lang = l; b.dir = t.dir; b.innerHTML = bodyHTML(t); });
    document.querySelectorAll('[data-g="title"]').forEach(e => { e.textContent = t.title; e.lang = l; e.dir = t.dir; });
    const hi = document.getElementById('guideHeroInner'); if (hi) { hi.lang = l; hi.dir = t.dir; }
    document.querySelectorAll('[data-g="sub"]').forEach(e => { e.textContent = t.sub; e.lang = l; e.dir = t.dir; });
    document.querySelectorAll('.lang-pill, .lang-seg').forEach(g => {
      g.setAttribute('aria-label', t.langLabel);
      g.querySelectorAll('button').forEach(b => { const on = b.dataset.lang === l; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
    });
    moveThumb(animate);
  }

  // the light "thumb" slides under the chosen language (a fill on glass, not a second glass layer)
  function moveThumb(animate) {
    const pill = document.querySelector('.lang-pill'); if (!pill) return;
    const btn = pill.querySelector(`button[data-lang="${lang}"]`), th = pill.querySelector('.lg-thumb');
    if (!btn || !btn.offsetWidth) return;
    th.style.transition = animate ? '' : 'none';
    th.style.width = btn.offsetWidth + 'px';
    th.style.transform = `translateX(${btn.offsetLeft}px)`;
    if (!animate) { th.offsetWidth; th.style.transition = ''; }
  }

  function wire(group) {
    group.addEventListener('click', e => { const b = e.target.closest('button[data-lang]'); if (b) { store.set('guideLang', b.dataset.lang); apply(b.dataset.lang, true); } });
    group.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      const bs = [...group.querySelectorAll('button')], i = bs.indexOf(document.activeElement);
      const nb = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length];
      nb.focus(); nb.click();
    });
  }
  document.querySelectorAll('.lang-pill, .lang-seg').forEach(wire);

  const dlg = document.getElementById('guideDlg');
  document.getElementById('guideBtn').addEventListener('click', () => {
    const start = document.getElementById('start');
    if (!start.hidden) { document.getElementById('start-painting').scrollIntoView({ behavior: 'smooth' }); return; }
    dlg.showModal();
  });
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

  apply(lang, false);
  window.addEventListener('resize', () => moveThumb(false));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => moveThumb(false));
  // the section may be laid out later (lazy image / hidden start screen)
  new ResizeObserver(() => moveThumb(false)).observe(document.querySelector('.lang-pill'));
})();
