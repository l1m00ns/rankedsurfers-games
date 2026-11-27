// Small motion helpers shared by every screen. No libraries.
export const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Split text into masked words (or chars) that slide up into place.
export function split(el, by = 'word') {
  if (el.dataset.split) return el;
  const text = el.textContent; el.dataset.split = by; el.setAttribute('aria-label', text);
  const parts = by === 'char' ? [...text] : text.split(/(\s+)/);
  el.innerHTML = parts.map(p => /^\s+$/.test(p) ? p : `<span class="rv" aria-hidden="true"><span class="rv-i">${p === ' ' ? '&nbsp;' : p.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</span></span>`).join('');
  return el;
}
export function reveal(el, { delay = 0, stagger = 45, by } = {}) {
  if (!el) return;
  if (by) split(el, by);
  el.querySelectorAll('.rv-i').forEach((s, i) => { s.style.transitionDelay = (reduce ? 0 : delay + i * stagger) + 'ms'; });
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
}
// Reveal every [data-reveal] element when it scrolls into view.
export function autoReveal(root = document) {
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return; io.unobserve(e.target);
    const el = e.target, by = el.dataset.reveal || 'word';
    if (by === 'fade') { el.style.transitionDelay = (el.dataset.delay || 0) + 'ms'; el.classList.add('in'); }
    else reveal(el, { by, delay: Number(el.dataset.delay || 0), stagger: Number(el.dataset.stagger || (by === 'char' ? 22 : 45)) });
  }), { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });
  root.querySelectorAll('[data-reveal]').forEach(el => { if (el.dataset.reveal !== 'fade') split(el, el.dataset.reveal || 'word'); io.observe(el); });
  return io;
}

// Rolling-digit counter (odometer). Keeps commas and other characters static.
export function odometer(el, value, { duration = 1600, delay = 0, format = v => Math.round(v).toLocaleString('en-US') } = {}) {
  const str = format(value);
  el.classList.add('odo'); el.setAttribute('aria-label', str);
  const old = el._odo || '';
  el.innerHTML = [...str].map((ch, i) => /\d/.test(ch)
    ? `<span class="odo-d" aria-hidden="true"><span class="odo-s" style="--n:${ch};transition-duration:${reduce ? 0 : duration - i * 40}ms;transition-delay:${reduce ? 0 : delay + i * 55}ms">${'0123456789'.split('').map(d => `<span>${d}</span>`).join('')}</span></span>`
    : `<span class="odo-c" aria-hidden="true">${ch}</span>`).join('');
  el._odo = str;
  const strips = el.querySelectorAll('.odo-s');
  strips.forEach(s => { s.style.transform = 'translateY(0)'; });
  requestAnimationFrame(() => requestAnimationFrame(() => strips.forEach(s => { s.style.transform = `translateY(calc(var(--n) * -10%))`; })));
}

// Buttons lean toward the pointer a little.
export function magnetic(root = document) {
  if (reduce || matchMedia('(hover: none)').matches) return;
  root.querySelectorAll('[data-magnetic]').forEach(b => {
    b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); const x = (e.clientX - r.left - r.width / 2) / r.width, y = (e.clientY - r.top - r.height / 2) / r.height; b.style.transform = `translate(${x * 10}px,${y * 8}px)`; });
    b.addEventListener('pointerleave', () => { b.style.transform = ''; });
  });
}

// Cards tilt slightly under the pointer.
export function tilt(root = document) {
  if (reduce || matchMedia('(hover: none)').matches) return;
  root.querySelectorAll('[data-tilt]').forEach(c => {
    c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; c.style.transform = `perspective(900px) rotateY(${x * 6}deg) rotateX(${-y * 6}deg) translateZ(0)`; c.style.setProperty('--mx', (x + 0.5) * 100 + '%'); c.style.setProperty('--my', (y + 0.5) * 100 + '%'); });
    c.addEventListener('pointerleave', () => { c.style.transform = ''; });
  });
}

export const sleep = ms => new Promise(r => setTimeout(r, reduce ? 0 : ms));
