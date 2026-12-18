/* Shared UI: liquid segmented controls with a sliding thumb.
   © 2026 Mojtaba Alehosseini · CC BY-NC 4.0 */
(() => {
  'use strict';
  function place(seg, animate) {
    const th = seg.querySelector('.lthumb'), b = seg.querySelector('button[aria-checked="true"]');
    if (!th || !b || !b.offsetWidth) return;
    if (!animate) th.style.transition = 'none';
    th.style.width = b.offsetWidth + 'px';
    th.style.transform = `translateX(${b.offsetLeft}px)`;
    th.style.opacity = 1;
    if (!animate) { void th.offsetWidth; th.style.transition = ''; }
  }
  const segs = [...document.querySelectorAll('.lseg')];
  segs.forEach(seg => {
    let first = true;
    new MutationObserver(() => { place(seg, !first); first = false; })
      .observe(seg, { subtree: true, attributes: true, attributeFilter: ['aria-checked'] });
    new ResizeObserver(() => place(seg, false)).observe(seg);
  });
  window.addEventListener('resize', () => segs.forEach(s => place(s, false)));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => segs.forEach(s => place(s, false)));
})();
