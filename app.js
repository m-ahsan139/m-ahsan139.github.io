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

  /* doors: hover shows what is inside, click walks through */
  const at = [28, 42.3, 57.2, 42.3], D = $('#doors');
  D.innerHTML = ROOMS.map((o, k) => `<a class="d" data-k="${k}" href="#${o.id}" aria-label="${o.name}, ${o.list.length} projects"><span class="hole"><span class="lf"><img src="img/door${k}.webp" alt=""><span class="plate" style="top:${at[k]}%">${['AI tools', 'Games', 'Web apps', 'Business'][k]}</span><img class="lv" src="img/lever.webp" alt=""></span></span><img class="fm" src="img/frame.webp" alt=""></a>`).join('')
    + ROOMS.map((o, k) => `<div class="info" aria-hidden="true" style="${k < 2 ? 'left:' + (k + 1) * 26 + '%' : 'right:' + (4 - k) * 26 + '%'}"><h3>${o.name}</h3><ul>${o.can.map((c) => `<li>${c}</li>`).join('')}</ul></div>`).join('');
  $('#capt').innerHTML = ROOMS.map((o) => `<p class="dim"><b style="color:var(--ink)">${o.name}, ${o.list.length}</b>${o.intro}</p>`).join('');
  $('#total').textContent = ROOMS.reduce((n, o) => n + o.list.length, 0) + ' projects';
  const infos = [...document.querySelectorAll('.info')], tip = $('#tip'), veil = $('#veil'), hall = $('.hall');
  let going = false;
  document.querySelectorAll('.d').forEach((d) => {
    const k = +d.dataset.k;
    d.onpointerenter = (e) => { if (e.pointerType !== 'mouse' || going) return; D.classList.add('hov'); d.classList.add('hot'); infos[k].classList.add('on'); tip.style.opacity = 1; };
    d.onpointermove = (e) => { tip.style.transform = `translate(${e.clientX + 14}px,${e.clientY + 14}px)`; };
    d.onpointerleave = () => { D.classList.remove('hov'); d.classList.remove('hot'); infos[k].classList.remove('on'); tip.style.opacity = 0; };
    d.onclick = async (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || calm.matches) return;
      e.preventDefault(); if (going) return; going = true; d.onpointerleave(); d.classList.add('open'); root.classList.add('going');
      const b = d.querySelector('.hole').getBoundingClientRect(), h = hall.getBoundingClientRect(), x = b.left + b.width * .56, y = b.top + b.height * .55;
      hall.style.transformOrigin = `${x - h.left}px ${y - h.top}px`; hall.style.zIndex = 25;
      const s = Math.max(innerWidth / b.width, innerHeight / b.height) * 3;
      hall.animate([{ transform: 'none' }, { transform: `translate(${innerWidth / 2 - x}px,${innerHeight / 2 - y}px) scale(${s})` }], { duration: 1250, delay: 480, easing: 'cubic-bezier(.6,0,.75,.35)', fill: 'forwards' });
      await veil.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: 1280, fill: 'forwards' }).finished;
      history.pushState(null, '', d.hash); show();
      hall.getAnimations().forEach((n) => n.cancel()); hall.style.zIndex = hall.style.transformOrigin = ''; root.classList.remove('going');
      $('#in').animate([{ transform: 'scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 750, easing: 'cubic-bezier(.2,.7,.2,1)' });
      await veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, fill: 'forwards' }).finished; veil.getAnimations().forEach((n) => n.cancel()); going = false;
    };
  });

  /* rooms */
  const link = (p, c) => p.u ? `<a ${c ? 'class="btn" ' : ''}href="${p.u}" target="_blank" rel="noopener">${esc(p.t)}</a>` : '';
  let back = 0;
  function show() {
    const id = location.hash.slice(1), k = ROOMS.findIndex((o) => o.id === id), room = $('#room'), home = $('#home'), was = !room.hidden;
    document.querySelectorAll('#menu a').forEach((a) => a.hash === '#' + id && k >= 0 ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    if (k >= 0) {
      const o = ROOMS[k], next = ROOMS[(k + 1) % ROOMS.length], big = o.list.filter((p) => p.i), small = o.list.filter((p) => !p.i);
      if (!was) back = scrollY;
      $('#in').innerHTML = `<a class="btn b" href="#work">Back to the doors</a><h1 tabindex="-1">${o.name}</h1><p class="dim">${o.intro}</p>`
        + big.map((p) => `<article class="p"><div><span class="dim">${esc(p.k)}</span><h2>${esc(p.n)}</h2><p>${esc(p.d)}</p><ul>${p.s.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>${p.u ? `<div class="row">${link(p, 1)}</div>` : ''}</div><picture><img src="img/${p.i}.webp" width="1000" height="625" alt="Screenshot of ${esc(p.n)}"></picture></article>`).join('')
        + (small.length ? `<section class="more"><h2>Also in this room</h2>${small.map((p) => `<article><h3>${esc(p.n)}</h3><p class="dim">${esc(p.d)} ${esc(p.s.join(', '))}.</p>${link(p)}</article>`).join('')}</section>` : '')
        + `<div class="nx"><a class="btn" href="#${next.id}">Next door: ${next.name}</a><a class="btn b" href="#work">Back to the doors</a></div>`;
      home.hidden = true; room.hidden = false; 
      scrollTo({ top: 0, behavior: 'instant' }); $('#in h1').focus({ preventScroll: true });
    } else {
      home.hidden = false; room.hidden = true; document.querySelectorAll('.d.open').forEach((d) => d.classList.remove('open'));
      if (was) { const t = id && document.getElementById(id); if (t) t.scrollIntoView({ behavior: 'instant' }); else scrollTo({ top: back, behavior: 'instant' }); }
    }
  }
  addEventListener('hashchange', show); addEventListener('popstate', show);

  /* menu */
  const menu = (o) => { root.classList.toggle('menu', o); $('#mb').setAttribute('aria-expanded', o); };
  $('#mb').onclick = () => menu(!root.classList.contains('menu')); $('#menu').onclick = (e) => { if (e.target.closest('a')) menu(false); };
  addEventListener('keydown', (e) => { if (e.key === 'Escape') menu(false); });

  /* hire me: two quick questions, then WhatsApp or email */
  const hire = $('#hire'); let need = '';
  const step = (n, h) => { hire.innerHTML = `<div class="h"><span>${n} of 2</span><button data-x>Close</button></div><div class="bar"><i style="width:${n * 50}%"></i></div>` + h; };
  const ask = () => step(1, '<h2>What do you need?</h2>' + ['An engineering role', 'A website or web app', 'An AI or automation project', 'An MS or research opportunity', 'Something else'].map((x) => `<button class="op" data-n="${x}">${x}<span aria-hidden="true">\u2192</span></button>`).join(''));
  document.querySelectorAll('[data-hire]').forEach((b) => { b.onclick = () => { ask(); hire.showModal(); }; });
  hire.onclick = (e) => {
    const b = e.target.closest('button'); if (e.target === hire || (b && 'x' in b.dataset)) return hire.close(); if (!b) return;
    if (b.dataset.n) { need = b.dataset.n; step(2, '<h2>Tell me a little more</h2><label for="hn">Your name</label><input id="hn" autocomplete="name"><label for="hm">Details</label><textarea id="hm" rows="4"></textarea><div class="row"><button class="btn" data-go="w">Send on WhatsApp</button><button class="btn b" data-go="m">Send by email</button></div>'); $('#hn').focus(); }
    if (b.dataset.go) { const m = `Hi Ahsan, ${$('#hn').value.trim() ? 'I am ' + $('#hn').value.trim() + '. ' : ''}I am contacting you about: ${need}.\n\n${$('#hm').value.trim()}`, l = document.createElement('a'); l.href = b.dataset.go === 'w' ? 'https://wa.me/923423720832?text=' + encodeURIComponent(m) : 'mailto:muhammadahsan7609@gmail.com?subject=' + encodeURIComponent(need) + '&body=' + encodeURIComponent(m); if (b.dataset.go === 'w') { l.target = '_blank'; l.rel = 'noopener'; } l.click(); }
  };

  /* story */
  $('#line').innerHTML = STORY.map((s) => `<li data-y="${s.y}"><span>${esc(s.w)}</span><h3>${esc(s.h)}</h3><p>${esc(s.d)}</p></li>`).join('');
  const li = [...document.querySelectorAll('#line li')];
  const tick = () => { if ($('#home').hidden) return; let c = li[0]; for (const l of li) if (l.getBoundingClientRect().top < innerHeight * .55) c = l; li.forEach((l) => l.classList.toggle('on', l === c)); $('#year').textContent = c.dataset.y; };
  addEventListener('scroll', tick, { passive: true });

  $('#copy').onclick = async (e) => { const b = e.currentTarget; try { await navigator.clipboard.writeText('muhammadahsan7609@gmail.com'); b.textContent = 'Copied'; } catch { b.textContent = 'Select the address above'; } setTimeout(() => { b.textContent = 'Copy email'; }, 1800); };
  const time = () => { const d = new Date(), z = { timeZone: 'Asia/Karachi' }; document.querySelectorAll('.tm').forEach((x) => { x.textContent = d.toLocaleTimeString('en-US', { ...z, hour: 'numeric', minute: '2-digit' }); }); document.querySelectorAll('.dt').forEach((x) => { x.textContent = d.toLocaleDateString('en-GB', { ...z, day: 'numeric', month: 'long', year: 'numeric' }); }); }; time(); setInterval(time, 15000);
  show(); tick();
}
