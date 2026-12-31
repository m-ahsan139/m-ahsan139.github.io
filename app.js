{
  const $ = (q) => document.querySelector(q), root = document.documentElement;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const calm = matchMedia('(prefers-reduced-motion:reduce)');

  /* lamp cord: day and night */
  try { const t = localStorage.getItem('ahsan-theme'); if (t) root.dataset.theme = t; } catch {}
  $('#cord').onclick = () => {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme:dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('ahsan-theme', root.dataset.theme); } catch {}
    $('#cord').classList.add('pull'); setTimeout(() => $('#cord').classList.remove('pull'), 460);
  };

  /* calendar page that flips through roles */
  const roles = ['Software engineer', 'AI developer', 'Game builder', 'Web developer', 'Video editor']; let r = 0;
  if (!calm.matches) setInterval(() => {
    const f = $('#flip'); f.classList.add('go');
    setTimeout(() => { f.firstElementChild.textContent = roles[r = (r + 1) % roles.length]; }, 275);
    setTimeout(() => f.classList.remove('go'), 570);
  }, 2800);

  /* carved doors */
  const star = (x, y, s) => `<path d="M${x} ${y - s}l${s * .3} ${s * .7} ${s * .7} ${s * .3}-${s * .7} ${s * .3}-${s * .3} ${s * .7}-${s * .3}-${s * .7}-${s * .7}-${s * .3} ${s * .7}-${s * .3}z"/>`;
  const grid = (f) => [0, 1, 2, 3].flatMap((j) => [0, 1, 2].map((i) => f(28 + i * 22, 124 + j * 16))).join('');
  const art = [
    star(50, 42, 24) + '<circle cx="50" cy="42" r="30"/>' + grid((x, y) => star(x, y, 8)),
    '<path d="M50 14l28 28-28 28-28-28z"/><path d="M50 26l16 16-16 16-16-16z"/>' + grid((x, y) => `<path d="M${x} ${y - 8}l9 8-9 8-9-8z"/>`),
    '<circle cx="50" cy="42" r="28"/><path d="M50 14v56M22 42h56M30 22l40 40M70 22L30 62"/>' + grid((x, y) => `<circle cx="${x}" cy="${y}" r="7.5"/>`),
    '<path d="M50 68C24 54 26 28 50 14c24 14 26 40 0 54zM50 66V26M50 50l-13-11M50 50l13-11"/>' + grid((x, y) => `<path d="M${x} ${y + 8}c-10-5-9-12 0-16 9 4 10 11 0 16z"/>`),
  ];
  $('#doors').innerHTML = ROOMS.map((o) => `<a class="d" href="#${o.id}" aria-label="${o.name}, ${o.list.length} projects"><span class="fr"><span class="lf"><svg viewBox="0 0 100 190" preserveAspectRatio="none" fill="none" stroke="#7fc4bf" stroke-width="1.3" aria-hidden="true"><path d="M12 108V50a38 38 0 0176 0v24H12M12 100h76v82H12z" stroke="#08393c" stroke-width="2.4"/>${art[o.art]}</svg><span class="pl">${o.name}</span></span></span></a>`).join('');
  $('#capt').innerHTML = ROOMS.map((o) => `<p class="dim"><b style="color:var(--ink)">${o.name}, ${o.list.length}</b>${o.intro}</p>`).join('');
  $('#total').textContent = ROOMS.reduce((n, o) => n + o.list.length, 0) + ' projects';
  document.querySelectorAll('.d').forEach((a) => a.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || calm.matches) return;
    e.preventDefault(); a.classList.add('open'); setTimeout(() => { location.hash = a.hash; }, 620);
  }));

  /* rooms */
  const link = (p, c) => p.u ? `<a ${c ? 'class="btn" ' : ''}href="${p.u}" target="_blank" rel="noopener">${esc(p.t)}</a>` : '';
  let back = 0;
  function show() {
    const id = location.hash.slice(1), k = ROOMS.findIndex((o) => o.id === id), room = $('#room'), home = $('#home'), was = !room.hidden;
    document.querySelectorAll('nav a').forEach((a) => a.hash === '#' + id && k >= 0 ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    if (k >= 0) {
      const o = ROOMS[k], next = ROOMS[(k + 1) % ROOMS.length], big = o.list.filter((p) => p.i), small = o.list.filter((p) => !p.i);
      if (!was) back = scrollY;
      $('#in').innerHTML = `<a class="btn b" href="#work">Back to the doors</a><h1 tabindex="-1">${o.name}</h1><p class="dim">${o.intro}</p>`
        + big.map((p) => `<article class="p"><div><span class="dim">${esc(p.k)}</span><h2>${esc(p.n)}</h2><p>${esc(p.d)}</p><ul>${p.s.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>${p.u ? `<div class="row">${link(p, 1)}</div>` : ''}</div><picture><img src="img/${p.i}.webp" width="1000" height="625" alt="Screenshot of ${esc(p.n)}"></picture></article>`).join('')
        + (small.length ? `<section class="more"><h2>Also in this room</h2>${small.map((p) => `<article><h3>${esc(p.n)}</h3><p class="dim">${esc(p.d)} ${esc(p.s.join(', '))}.</p>${link(p)}</article>`).join('')}</section>` : '')
        + `<div class="nx"><a class="btn" href="#${next.id}">Next door: ${next.name}</a><a class="btn b" href="#work">Back to the doors</a></div>`;
      home.hidden = true; room.hidden = false; room.classList.remove('in'); void room.offsetWidth; room.classList.add('in');
      scrollTo({ top: 0, behavior: 'instant' }); $('#in h1').focus({ preventScroll: true });
    } else {
      home.hidden = false; room.hidden = true; document.querySelectorAll('.d.open').forEach((d) => d.classList.remove('open'));
      if (was) { const t = id && document.getElementById(id); if (t) t.scrollIntoView({ behavior: 'instant' }); else scrollTo({ top: back, behavior: 'instant' }); }
    }
  }
  addEventListener('hashchange', show);

  /* story */
  $('#line').innerHTML = STORY.map((s) => `<li data-y="${s.y}"><span>${esc(s.w)}</span><h3>${esc(s.h)}</h3><p>${esc(s.d)}</p></li>`).join('');
  const li = [...document.querySelectorAll('#line li')];
  const tick = () => { if ($('#home').hidden) return; let c = li[0]; for (const l of li) if (l.getBoundingClientRect().top < innerHeight * .55) c = l; li.forEach((l) => l.classList.toggle('on', l === c)); $('#year').textContent = c.dataset.y; };
  addEventListener('scroll', tick, { passive: true });

  $('#copy').onclick = async (e) => { const b = e.currentTarget; try { await navigator.clipboard.writeText('muhammadahsan7609@gmail.com'); b.textContent = 'Copied'; } catch { b.textContent = 'Select the address above'; } setTimeout(() => { b.textContent = 'Copy email'; }, 1800); };
  const time = () => { $('#clock').textContent = 'It is ' + new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Karachi', hour: '2-digit', minute: '2-digit' }) + ' here now.'; }; time(); setInterval(time, 20000);
  show(); tick();
}
