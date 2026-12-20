// Keep tracking tags out of the visible address bar.
(() => {
  const url = new URL(window.location.href);
  const keys = [...url.searchParams.keys()].filter(k => k.toLowerCase().startsWith('utm_'));
  if (!keys.length) return;
  keys.forEach(k => url.searchParams.delete(k));
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
})();

// Mobile menu
(() => {
  const btn = document.querySelector('.menu-toggle');
  const nav = document.querySelector('.site-nav');
  if (!btn || !nav) return;
  const set = open => { nav.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); btn.textContent = open ? 'Close' : 'Menu'; };
  btn.addEventListener('click', () => set(!nav.classList.contains('open')));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { set(false); btn.focus(); } });
})();

// Resume printing
document.querySelector('#print-resume')?.addEventListener('click', () => window.print());

// Project filters
(() => {
  const buttons = document.querySelectorAll('.filters [data-filter]');
  if (!buttons.length) return;
  const rows = document.querySelectorAll('.work-row');
  buttons.forEach(b => b.addEventListener('click', () => {
    const f = b.dataset.filter;
    buttons.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    rows.forEach(r => { r.hidden = !(f === 'all' || r.dataset.cat === f); });
  }));
})();

// Open a project when its link is followed, e.g. projects.html#ai-daily
(() => {
  const open = () => { const el = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1))); if (el && el.matches('details.work-row')) el.open = true; };
  open(); window.addEventListener('hashchange', open);
})();

// Screenshot viewer on case-study pages
(() => {
  const viewer = document.querySelector('#image-viewer');
  if (!viewer) return;
  const image = document.querySelector('#expanded-image'), caption = document.querySelector('#image-caption');
  document.querySelectorAll('.screenshot-button').forEach(b => b.addEventListener('click', () => {
    image.src = b.dataset.image; image.alt = b.dataset.caption; caption.textContent = b.dataset.caption; viewer.showModal();
  }));
  document.querySelector('#close-image')?.addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', e => {
    if (e.target !== viewer) return;
    const r = viewer.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) viewer.close();
  });
})();
