/* Denisa Vinčálková - web v2. Bez závislostí.
   Hlavička, menu, odhalování při scrollu, videa jen ve výřezu, uhlíky (canvas),
   filtry, posuvné pásy, lightbox portfolia, formulář se živly (náhled - nic neodesílá),
   náhledový panel (písmo / pohyb). */
(() => {
  'use strict';
  const d = document, html = d.documentElement;
  const $ = (s, c = d) => c.querySelector(s);
  const $$ = (s, c = d) => Array.from(c.querySelectorAll(s));
  const still = () => html.classList.contains('no-motion');
  const cz = html.lang === 'cs';
  const store = (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* soukromý režim */ } };

  /* ---------- hlavička: pevná, po scrollu podbarvená, při scrollu dolů se schová ---------- */
  const hdr = $('[data-hdr]');
  const burger = $('.burger');
  let lastY = scrollY, ticking = false;
  const onScroll = () => {
    const y = scrollY;
    hdr.classList.toggle('is-solid', y > 30);
    if (!html.classList.contains('nav-open')) hdr.classList.toggle('is-hidden', y > lastY && y > 480);
    lastY = y; ticking = false;
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();
  hdr.addEventListener('focusin', () => hdr.classList.remove('is-hidden'));

  const setNav = open => {
    html.classList.toggle('nav-open', open);
    burger.setAttribute('aria-expanded', String(open));
    $('.vh', burger).textContent = open ? burger.dataset.lClose : burger.dataset.lOpen;
    if (open) setTimeout(() => { const a = $('#nav a'); if (a) a.focus({ preventScroll: true }); }, 60);
  };
  burger.addEventListener('click', () => setNav(!html.classList.contains('nav-open')));
  $$('#nav a').forEach(a => a.addEventListener('click', () => setNav(false)));
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && html.classList.contains('nav-open')) { setNav(false); burger.focus(); }
  });
  matchMedia('(min-width: 1100px)').addEventListener('change', e => { if (e.matches) setNav(false); });

  /* ---------- odhalování a „vyvolávání“ fotek ---------- */
  const io = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.06 });
  $$('.rv, .dev').forEach(el => {
    if (el.dataset.d) el.style.setProperty('--d', el.dataset.d + 'ms');
    io.observe(el);
  });

  /* ---------- videa: načíst a přehrát, jen když jsou vidět ---------- */
  const vids = $$('video[data-src]');
  const play = v => {
    if (!v.getAttribute('src')) v.src = v.dataset.src;
    const p = v.play(); if (p) p.catch(() => {});
  };
  const vio = new IntersectionObserver(entries => {
    for (const e of entries) {
      const v = e.target; v._vis = e.isIntersecting;
      if (e.isIntersecting && !still()) play(v); else if (!v.paused) v.pause();
    }
  }, { rootMargin: '150px 0px' });
  vids.forEach(v => vio.observe(v));

  /* ---------- uhlíky (oheň) ---------- */
  const embers = $$('canvas.embers').map(cv => {
    const ctx = cv.getContext('2d');
    const N = +cv.dataset.n || 60;
    const spr = d.createElement('canvas'); spr.width = spr.height = 32;
    const sx = spr.getContext('2d');
    const gr = sx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,238,205,1)');
    gr.addColorStop(.22, 'rgba(255,194,122,.95)');
    gr.addColorStop(.55, 'rgba(240,138,75,.28)');
    gr.addColorStop(1, 'rgba(240,138,75,0)');
    sx.fillStyle = gr; sx.fillRect(0, 0, 32, 32);
    let w = 0, h = 0, raf = 0, vis = false;
    const ps = [];
    const spawn = (p, init) => {
      p.x = Math.random() * w;
      p.y = init ? h * (.3 + Math.random() * .7) : h + 8;
      p.r = 2 + Math.random() * 4.5;
      p.vy = .25 + Math.random() * .8;
      p.ph = Math.random() * 6.28; p.f = .008 + Math.random() * .02;
      p.max = 220 + Math.random() * 420;
      p.life = init ? Math.random() * p.max * .7 : 0;
      return p;
    };
    const size = () => {
      const r = cv.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2);
      w = r.width; h = r.height;
      cv.width = Math.round(w * k); cv.height = Math.round(h * k);
      ctx.setTransform(k, 0, 0, k, 0, 0);
    };
    const frame = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      for (const p of ps) {
        p.life++; p.y -= p.vy; p.ph += p.f; p.x += Math.sin(p.ph) * .35;
        if (p.life > p.max || p.y < -10) spawn(p, false);
        const t = p.life / p.max;
        const a = t < .12 ? t / .12 : 1 - (t - .12) / .88;
        ctx.globalAlpha = Math.max(0, a) * .85;
        ctx.drawImage(spr, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
      }
      raf = requestAnimationFrame(frame);
    };
    const start = () => {
      if (raf || still() || !vis) return;
      if (!ps.length) { size(); for (let i = 0; i < N; i++) ps.push(spawn({}, true)); }
      raf = requestAnimationFrame(frame);
    };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    new ResizeObserver(() => { if (ps.length) size(); }).observe(cv);
    new IntersectionObserver(([e]) => { vis = e.isIntersecting; if (vis) start(); else stop(); }).observe(cv);
    return { start, stop };
  });

  /* ---------- filtry (deník, portfolio, čepice podle živlu) ---------- */
  $$('[data-filter-group]').forEach(group => {
    const target = $(group.dataset.filterGroup);
    const section = group.closest('section');
    const btns = $$('button[data-filter]', group);
    btns.forEach(b => b.addEventListener('click', () => {
      const f = b.dataset.filter;
      btns.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      $$('[data-cat]', target).forEach(it => { it.hidden = !(f === 'all' || it.dataset.cat === f); });
      $$('[data-eldesc]', section).forEach(p => { p.hidden = p.dataset.eldesc !== f; });
    }));
  });

  /* ---------- posuvné pásy ---------- */
  $$('[data-rail]').forEach(box => {
    const rail = $('.rail', box), prev = $('[data-rail-prev]', box), next = $('[data-rail-next]', box);
    if (!rail || !prev || !next) return;
    const go = dir => rail.scrollBy({ left: dir * Math.max(240, rail.clientWidth * .8), behavior: still() ? 'auto' : 'smooth' });
    prev.addEventListener('click', () => go(-1));
    next.addEventListener('click', () => go(1));
    const upd = () => {
      const max = rail.scrollWidth - rail.clientWidth - 4;
      prev.disabled = rail.scrollLeft <= 4;
      next.disabled = rail.scrollLeft >= max;
    };
    rail.addEventListener('scroll', upd, { passive: true });
    new ResizeObserver(upd).observe(rail);
    upd();
  });

  /* ---------- lightbox portfolia ---------- */
  const lb = $('dialog.lb');
  if (lb) {
    const im = $('.lb__img', lb), title = $('.lb__title', lb), meta = $('.lb__meta', lb),
      count = $('.lb__count', lb), book = $('[data-book]', lb);
    let list = [], cur = 0;
    const pad = n => String(n).padStart(2, '0');
    const show = i => {
      cur = (i + list.length) % list.length;
      const b = list[cur];
      im.classList.remove('is-in');
      im.src = b.dataset.full;
      im.alt = $('img', b).alt;
      title.textContent = b.dataset.title;
      meta.textContent = b.dataset.meta;
      count.textContent = pad(cur + 1) + ' / ' + pad(list.length);
      book.dataset.prefillMsg = (cz ? 'Inspirace: snímek „' : 'Inspiration: photo “') + b.dataset.title + (cz ? '“' : '”');
      const done = () => im.classList.add('is-in');
      if (im.decode) im.decode().then(done, done); else done();
    };
    $$('#pgrid .pitem').forEach(b => b.addEventListener('click', () => {
      list = $$('#pgrid .pitem').filter(x => !x.hidden);
      show(list.indexOf(b));
      lb.showModal();
    }));
    $('[data-prev]', lb).addEventListener('click', () => show(cur - 1));
    $('[data-next]', lb).addEventListener('click', () => show(cur + 1));
    $('[data-close]', lb).addEventListener('click', () => lb.close());
    lb.addEventListener('click', e => { if (e.target === lb) lb.close(); });
    lb.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') show(cur - 1);
      if (e.key === 'ArrowRight') show(cur + 1);
    });
  }

  /* ---------- formulář: volba světa mění pole, kontrola, poděkování (náhled) ---------- */
  const form = $('[data-form]');
  let setWorld = () => {};
  if (form) {
    const done = $('.form-done', form.parentElement), err = $('.form__err', form), msg = $('textarea', form);
    setWorld = w => {
      form.dataset.world = w;
      $$('[data-only]', form).forEach(el => {
        const on = el.dataset.only.split(' ').includes(w);
        el.hidden = !on;
        $$('input, select, textarea', el).forEach(i => { i.disabled = !on; });
      });
      const ph = msg.getAttribute('data-ph-' + w);
      if (ph) msg.placeholder = ph;
    };
    $$('input[name=svet]', form).forEach(r => r.addEventListener('change', () => { if (r.checked) setWorld(r.value); }));
    const checked = $('input[name=svet]:checked', form);
    setWorld(checked ? checked.value : 'voda');

    form.addEventListener('submit', e => {
      e.preventDefault();
      const bad = [];
      $$('[required]', form).forEach(i => {
        if (i.disabled) return;
        const ok = i.type === 'checkbox' ? i.checked : i.value.trim() !== '' && i.checkValidity();
        const box = i.closest('.field, .consent');
        if (box) box.classList.toggle('is-err', !ok);
        if (ok) i.removeAttribute('aria-invalid'); else i.setAttribute('aria-invalid', 'true');
        if (!ok) bad.push(i);
      });
      err.hidden = !bad.length;
      if (bad.length) { bad[0].focus(); return; }
      form.hidden = true;
      done.hidden = false;
      done.focus();
    });
    form.addEventListener('input', e => {
      const i = e.target, box = i.closest('.is-err');
      if (box && (i.type === 'checkbox' ? i.checked : i.value.trim())) { box.classList.remove('is-err'); i.removeAttribute('aria-invalid'); }
    });
  }

  /* odkazy „Poptat“, „Chci podobnou“… předvyplní formulář */
  d.addEventListener('click', e => {
    const a = e.target.closest('[data-prefill-world]');
    if (!a || !form) return;
    const w = a.dataset.prefillWorld;
    const r = $('input[name=svet][value="' + w + '"]', form);
    if (r) { r.checked = true; setWorld(w); }
    const s = $('#f-type-' + w, form), t = a.dataset.prefillType;
    if (s && t && Array.from(s.options).some(o => o.value === t)) s.value = t;
    if (a.dataset.prefillEl) {
      const c = $('input[name=zivel][value="' + a.dataset.prefillEl + '"]', form);
      if (c) c.checked = true;
    }
    const msg = $('textarea', form);
    if (a.dataset.prefillMsg && !msg.value.trim()) msg.value = a.dataset.prefillMsg + '. ';
    if (lb && lb.open) lb.close();
  });

  /* ---------- pohyb: vypnout / zapnout ---------- */
  const sprite = $('svg.sprite');
  const applyMotion = () => {
    if (still()) {
      vids.forEach(v => v.pause());
      embers.forEach(x => x.stop());
      if (sprite && sprite.pauseAnimations) sprite.pauseAnimations();
      $$('.rv, .dev').forEach(el => el.classList.add('in'));
    } else {
      vids.forEach(v => { if (v._vis) play(v); });
      embers.forEach(x => x.start());
      if (sprite && sprite.unpauseAnimations) sprite.unpauseAnimations();
    }
  };
  if (still()) applyMotion();

  /* ---------- náhledový panel (jen pro výběr variant, před spuštěním odstranit) ---------- */
  const pbar = $('.pbar');
  if (pbar) {
    const fontBtns = $$('button[data-font]', pbar);
    const syncFont = () => {
      const sans = html.getAttribute('data-font') === 'sans';
      fontBtns.forEach(b => b.setAttribute('aria-pressed', String((b.dataset.font === 'sans') === sans)));
    };
    fontBtns.forEach(b => b.addEventListener('click', () => {
      if (b.dataset.font === 'sans') html.setAttribute('data-font', 'sans'); else html.removeAttribute('data-font');
      store('dv-font', b.dataset.font);
      syncFont();
    }));
    syncFont();
    const mb = $('[data-motion]', pbar);
    const syncMotion = () => mb.setAttribute('aria-pressed', String(!still()));
    mb.addEventListener('click', () => {
      html.classList.toggle('no-motion');
      store('dv-motion', still() ? 'off' : 'on');
      applyMotion();
      syncMotion();
    });
    syncMotion();
  }
})();
