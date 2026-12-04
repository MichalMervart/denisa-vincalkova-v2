/* Režim připomínek k náhledu webu - jen pro náhled na GitHub Pages, do ostré verze nepatří.
   - kliknutí na prvek (nebo označení části textu myší) otevře okénko: nové znění + poznámka
   - připomínky se ukládají jen v prohlížeči (localStorage), čísla na stránce ukazují, kde jsou
   - „Zkopírovat k odeslání“ vytvoří přehled a odkaz, který připomínky ukáže přímo na webu;
     data jsou v odkazu za znakem #, takže se nikam neodesílají
   Vkládá ho stavba.py s PRIPOMINKY=1 (viz nahled.sh). Bez knihoven, rozhraní je ve stínovém DOM,
   aby se nepletlo se styly webu. */
(() => {
  'use strict';
  if (window.__pripominky) return;
  window.__pripominky = true;

  const d = document, html = d.documentElement, W = window;
  const skript = d.currentScript;
  const ZAKLAD = ((skript && skript.dataset.zaklad) || '').replace(/\/+$/, '');
  const KLIC = { data: 'dv2-pripominky', autor: 'dv2-pripominky-autor', navod: 'dv2-pripominky-navod', rezim: 'dv2-pripominky-rezim' };
  const STRANKY = {
    '/cz/': 'Úvod', '/cz/fotografie/': 'Fotografie', '/cz/sauna/': 'Sauna', '/cz/denysverse/': 'DenysVerse',
    '/en/': 'Úvod EN', '/en/photography/': 'Fotografie EN', '/en/sauna/': 'Sauna EN', '/en/denysverse/': 'DenysVerse EN',
  };
  const PORADI = Object.keys(STRANKY);
  const STRANKA = (() => {
    let p = location.pathname;
    if (ZAKLAD && p.indexOf(ZAKLAD + '/') === 0) p = p.slice(ZAKLAD.length);
    return p.replace(/index\.html$/, '') || '/';
  })();
  const nazevStranky = p => STRANKY[p] || p;
  const mobil = () => innerWidth < 640;

  /* ---------- úložiště ---------- */
  const ls = {
    get(k, v = '') { try { const x = localStorage.getItem(k); return x === null ? v : x; } catch (_) { return v; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (_) { return false; } },
  };
  const ss = {
    get(k) { try { return sessionStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (_) { /* soukromý režim */ } },
  };
  const platna = it => !!it && typeof it === 'object' && typeof it.id === 'string' && typeof it.p === 'string';
  /* jen známá pole a jen texty / čísla - data můžou přijít i z odkazu od někoho jiného */
  const ocisti = it => {
    const o = {};
    for (const k of ['id', 'p', 'ty', 'sk', 's', 't', 'x', 'q', 'n', 'o', 'a']) {
      if (it[k] !== undefined && it[k] !== null) o[k] = String(it[k]).slice(0, 6000);
    }
    o.k = ['el', 'sel', 'str'].includes(it.k) ? it.k : 'el';
    for (const k of ['y', 'c', 'u']) o[k] = +it[k] || 0;
    return o;
  };
  let items = [];
  const nacti = () => {
    try {
      const o = JSON.parse(ls.get(KLIC.data, '{}'));
      items = Array.isArray(o.items) ? o.items.filter(platna).map(ocisti) : [];
    } catch (_) { items = []; }
  };
  const uloz = () => {
    if (!ls.set(KLIC.data, JSON.stringify({ v: 1, items }))) {
      toast('Prohlížeč nedovolil připomínky uložit. Než stránku zavřete, zkopírujte je v Seznamu.', 8000);
    }
  };
  const autor = () => ls.get(KLIC.autor).trim();
  const poradiStranky = p => { const i = PORADI.indexOf(p); return i < 0 ? 99 : i; };
  const serazene = () => items.slice().sort((a, b) =>
    poradiStranky(a.p) - poradiStranky(b.p) || (+a.y || 0) - (+b.y || 0) || (+a.c || 0) - (+b.c || 0));

  /* ---------- text ---------- */
  const norm = s => String(s == null ? '' : s).replace(/[\s ​]+/g, ' ').trim();
  const normNovy = s => String(s).replace(/[ \t ]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const zkrat = (s, n) => { s = norm(s); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pl = (n, a, b, c) => (n === 1 ? a : n >= 2 && n <= 4 ? b : c);
  const pocet = n => n + ' ' + pl(n, 'připomínka', 'připomínky', 'připomínek');

  /* rozdíl dvou textů: společný začátek a konec se zkrátí na kontext, změněná část zůstane celá */
  const rozdil = (a, b) => {
    a = String(a || ''); b = String(b || '');
    const m = Math.min(a.length, b.length);
    let s = 0, e = 0;
    while (s < m && a[s] === b[s]) s++;
    while (e < m - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
    while (s > 0 && !/\s/.test(a[s - 1])) s--;
    while (e > 0 && !/\s/.test(a[a.length - e])) e--;
    const pred = a.slice(0, s), po = a.slice(a.length - e);
    return {
      kp: pred.length > 50 ? '…' + pred.slice(-50).replace(/^\S*\s/, '') : pred,
      ko: po.length > 50 ? po.slice(0, 50).replace(/\s\S*$/, '') + '…' : po,
      a: a.slice(s, a.length - e), b: b.slice(s, b.length - e),
    };
  };

  /* ---------- prvky stránky ---------- */
  const INLINE = /^(B|STRONG|I|EM|SPAN|SMALL|SUP|SUB|MARK|ABBR|U|S|Q|CITE|TIME|BR|WBR)$/;
  const MEDIA = /^(IMG|VIDEO|PICTURE|IFRAME)$/;
  const UVNITR_BLOKY = 'p,div,li,h1,h2,h3,h4,h5,h6,section,article,ul,ol,dl,figure,blockquote,table,img,video,picture,iframe,form,fieldset,details,input,select,textarea';
  const jeSvg = el => typeof SVGElement !== 'undefined' && el instanceof SVGElement;
  const skryty = el => el.hidden || el.getAttribute('aria-hidden') === 'true' || jeSvg(el) || (el.classList && el.classList.contains('vh'))
    || /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(el.tagName);
  /* viditelný text prvku (bez dekorací s aria-hidden a skrytých částí); bloky a absolutně umístěné
     popisky oddělí mezerou, aby z „Sauna“ + „Oheň“ nevzniklo „SaunaOheň“ */
  const textOf = el => {
    let out = '';
    const walk = n => {
      for (const c of n.childNodes) {
        if (c.nodeType === 3) { out += c.nodeValue; continue; }
        if (c.nodeType !== 1 || skryty(c)) continue;
        if (c.tagName === 'BR') { out += ' '; continue; }
        const cs = getComputedStyle(c);
        if (cs.display === 'none') continue;
        const oddel = !cs.display.startsWith('inline') || cs.position === 'absolute' || cs.position === 'fixed';
        if (oddel) out += ' ';
        walk(c);
        if (oddel) out += ' ';
      }
    };
    if (el && el.nodeType === 1) walk(el);
    return norm(out);
  };
  const maText = el => /\S/.test(el.textContent || '');
  const jeMedia = el => MEDIA.test(el.tagName) || (jeSvg(el) && el.getAttribute('aria-hidden') !== 'true');
  const jeTextovy = el => {   // dá se rovnou přepsat: má text a uvnitř nejsou další bloky ani média
    if (!el || jeMedia(el) || /^(SECTION|ARTICLE|HEADER|FOOTER|NAV|MAIN|FORM|FIELDSET|UL|OL|DL|DETAILS|FIGURE|TABLE|BODY|HTML)$/.test(el.tagName)) return false;
    if (el.querySelector(UVNITR_BLOKY) || (el.textContent || '').length > 3000) return false;
    const t = textOf(el);
    return t.length > 0 && t.length <= 1500;
  };
  const soubor = u => String(u || '').split('/').pop().split('?')[0].replace(/-(1080|640)\.webp$/, '').replace(/(-poster)?\.(mp4|webp|jpe?g|png)$/, '');
  const popis = el => {
    if (!el) return '';
    if (el.tagName === 'IMG') return el.alt || soubor(el.getAttribute('src'));
    if (el.tagName === 'VIDEO') return 'video ' + soubor(el.dataset.src || el.getAttribute('src') || el.getAttribute('poster'));
    if (el.tagName === 'PICTURE') { const i = el.querySelector('img'); return i ? popis(i) : ''; }
    const t = textOf(el);
    if (t) return t;
    const m = el.querySelector('img, video');
    return m ? popis(m) : '';
  };
  const typCache = new WeakMap();
  const typ = el => {
    if (typCache.has(el)) return typCache.get(el);
    const t = el.tagName;
    let v;
    if (/^H[1-6]$/.test(t)) v = 'Nadpis';
    else if (t === 'IMG' || t === 'PICTURE') v = 'Fotka';
    else if (t === 'VIDEO') v = 'Video';
    else if (t === 'A') v = !jeTextovy(el) ? 'Karta s odkazem' : el.classList.contains('btn') ? 'Tlačítko' : 'Odkaz';
    else if (t === 'BUTTON') v = 'Tlačítko';
    else if (t === 'SUMMARY') v = 'Otázka';
    else if (t === 'DETAILS') v = 'Otázka a odpověď';
    else if (t === 'LI') v = 'Položka';
    else if (t === 'UL' || t === 'OL') v = 'Seznam';
    else if (t === 'SECTION') v = 'Sekce';
    else if (t === 'HEADER') v = 'Hlavička';
    else if (t === 'FOOTER') v = 'Patička';
    else if (t === 'NAV') v = 'Menu';
    else if (t === 'FORM') v = 'Formulář';
    else if (/^(LABEL|FIELDSET|LEGEND|INPUT|SELECT|TEXTAREA)$/.test(t) || el.classList.contains('field')) v = 'Pole formuláře';
    else if (t === 'ARTICLE') v = 'Karta';
    else if (t === 'BLOCKQUOTE') v = 'Citát';
    else if (jeSvg(el)) v = 'Grafika';
    else if (jeTextovy(el)) v = 'Text';
    else v = 'Blok';
    typCache.set(el, v);
    return v;
  };
  const sekce = el => {
    const s = el && el.closest('section, header, footer, dialog');
    if (!s) return '';
    if (s.tagName === 'HEADER') return 'Hlavička';
    if (s.tagName === 'FOOTER') return 'Patička';
    const h = s.querySelector('h1, h2');
    return zkrat(h ? textOf(h) : s.getAttribute('aria-label') || '', 48);
  };
  /* stabilní cesta k prvku (stránky jsou generované, mezi nasazeními se struktura mění jen málo) */
  const cesta = el => {
    const casti = [];
    for (let e = el; e && e.nodeType === 1 && e !== d.body && e !== html; e = e.parentElement) {
      if (e.id && d.querySelectorAll('#' + CSS.escape(e.id)).length === 1) {
        casti.unshift('#' + CSS.escape(e.id));
        return casti.join(' > ');
      }
      let i = 1;
      for (let s = e.previousElementSibling; s; s = s.previousElementSibling) if (s.tagName === e.tagName) i++;
      casti.unshift(e.tagName.toLowerCase() + ':nth-of-type(' + i + ')');
    }
    casti.unshift('body');
    return casti.join(' > ');
  };
  /* najde v prvku zadaný text (mezery se porovnávají volně) a vrátí ho jako Range */
  const najdiText = (rootEl, hledany) => {
    const q = norm(hledany);
    if (!q) return null;
    let s = '', mezera = true;
    const mapa = [];
    const tw = d.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      const v = n.nodeValue;
      for (let i = 0; i < v.length; i++) {
        if (/[\s ​]/.test(v[i])) { if (!mezera) { s += ' '; mapa.push([n, i]); mezera = true; } }
        else { s += v[i]; mapa.push([n, i]); mezera = false; }
      }
    }
    const i = s.indexOf(q);
    if (i < 0) return null;
    const r = d.createRange();
    r.setStart(mapa[i][0], mapa[i][1]);
    r.setEnd(mapa[i + q.length - 1][0], mapa[i + q.length - 1][1] + 1);
    return r;
  };
  const PISMENO = /[\p{L}\p{N}]/u;
  const naSlova = r => {
    const sc = r.startContainer, ec = r.endContainer;
    if (sc.nodeType === 3 && PISMENO.test(sc.nodeValue[r.startOffset] || '')) {
      let o = r.startOffset;
      while (o > 0 && PISMENO.test(sc.nodeValue[o - 1])) o--;
      r.setStart(sc, o);
    }
    if (ec.nodeType === 3 && PISMENO.test(ec.nodeValue[r.endOffset - 1] || '')) {
      let o = r.endOffset;
      while (o < ec.nodeValue.length && PISMENO.test(ec.nodeValue[o])) o++;
      r.setEnd(ec, o);
    }
    return r;
  };
  const najdi = it => {
    if (it.k === 'str') return { el: null, range: null };
    const vzor = norm(it.x).replace(/…$/, '').slice(0, 40);
    const sedi = e => !vzor || norm(MEDIA.test(e.tagName) ? popis(e) : textOf(e)).slice(0, vzor.length) === vzor
      || norm(popis(e)).slice(0, vzor.length) === vzor;
    let el = null;
    try { el = it.s ? d.querySelector(it.s) : null; } catch (_) { el = null; }
    if (el && (host.contains(el) || !sedi(el))) el = null;
    if (!el && vzor && it.t) {
      for (const e of d.getElementsByTagName(String(it.t))) if (!host.contains(e) && sedi(e)) { el = e; break; }
    }
    if (!el) return null;
    return { el, range: it.k === 'sel' && it.q ? najdiText(el, it.q) : null };
  };

  /* ---------- co je pod kurzorem ---------- */
  const uvnitr = (r, x, y) => r.width > 0 && r.height > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  const viditelny = el => !el.checkVisibility
    || el.checkVisibility({ opacityProperty: true, visibilityProperty: true, checkOpacity: true, checkVisibilityCSS: true });
  let pruchozi = null;   // texty s pointer-events: none (např. velký nadpis přes triptych) - kliknutí jimi propadne
  const najdiPruchozi = () => {
    pruchozi = [];
    for (const el of d.body.querySelectorAll('*')) {
      if (el === host || el.closest('.pbar') || jeSvg(el) || el.tagName === 'CANVAS') continue;
      if (getComputedStyle(el).pointerEvents !== 'none') continue;
      const p = el.parentElement;
      if (p && p !== d.body && getComputedStyle(p).pointerEvents === 'none') continue;
      if (maText(el)) pruchozi.push(el);
    }
  };
  const nejhlubsi = (el, x, y) => {
    for (let dal = true; dal;) {
      dal = false;
      for (const c of el.children) {
        if (!jeSvg(c) && uvnitr(c.getBoundingClientRect(), x, y) && viditelny(c)) { el = c; dal = true; break; }
      }
    }
    return el;
  };
  const cil = (x, y) => {
    if (pruchozi === null) najdiPruchozi();
    for (const el of pruchozi) if (uvnitr(el.getBoundingClientRect(), x, y) && viditelny(el)) return nejhlubsi(el, x, y);
    for (const el of d.elementsFromPoint(x, y)) {
      if (el === host || el === d.body || el === html || el.closest('.pbar')) return null;
      if (!uvnitr(el.getBoundingClientRect(), x, y)) continue;   // překryv z ::before / ::after
      if (jeMedia(el) || maText(el)) return el;                   // prázdné dekorace přeskočit
    }
    return null;
  };
  /* z místa kliknutí udělá smysluplný prvek: slovo v <em> → celý nadpis, ikonka → její text */
  const vyber = el => {
    if (!el || el.nodeType !== 1) return null;
    if (jeSvg(el)) {
      while (el.parentElement && jeSvg(el.parentElement)) el = el.parentElement;
      if (el.getAttribute('aria-hidden') === 'true' && el.parentElement) el = el.parentElement;
    }
    for (let p = el.parentElement; p && p !== d.body && p !== html; p = el.parentElement) {
      if (INLINE.test(el.tagName)) { el = p; continue; }
      if (!jeMedia(el) && !maText(el)) {
        const m = el.querySelectorAll('img, video');
        if (m.length === 1) { el = m[0]; break; }
        el = p; continue;
      }
      break;
    }
    return el === d.body || el === html || el.tagName === 'MAIN' || host.contains(el) ? null : el;
  };
  const nadrazeny = el => {
    if (!el) return null;
    const r0 = el.getBoundingClientRect();
    for (let p = el.parentElement; p && p !== d.body && p !== html && p.tagName !== 'MAIN'; p = p.parentElement) {
      const r = p.getBoundingClientRect();
      if (Math.abs(r.width - r0.width) > 2 || Math.abs(r.height - r0.height) > 2) return p;
    }
    return null;
  };

  /* ---------- vzhled rozhraní ---------- */
  const STYL = `
:host{all:initial}
.ui{font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#1d1a17;-webkit-font-smoothing:antialiased}
.ui *{box-sizing:border-box}
[hidden]{display:none!important}
button{font:inherit;color:inherit;background:none;border:0;margin:0;padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
button:focus-visible,textarea:focus-visible,input:focus-visible,.it:focus-visible{outline:2px solid #e0115f;outline-offset:2px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:36px;padding:0 14px;border-radius:999px;font-size:13px;font-weight:600;white-space:nowrap}
.btn--p{background:#e0115f;color:#fff}
.btn--p:hover{background:#c20c51}
.btn--p:disabled{background:#d8d1ca;cursor:default}
.btn--g{background:#f0ebe5}
.btn--g:hover{background:#e5ddd4}
.btn--t{height:auto;padding:4px 2px;border-radius:4px;font-weight:500;color:#6b625a;text-decoration:underline;text-underline-offset:3px}
.btn--t:hover{color:#1d1a17}
.btn--del{color:#b3123f}
.badge{display:inline-block;min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:#e0115f;color:#fff;font-size:11.5px;font-weight:700;line-height:20px;text-align:center}
.sp{flex:1}
.x{flex:none;width:30px;height:30px;border-radius:50%;font-size:21px;line-height:30px;color:#6b625a;text-align:center}
.x:hover{background:#f0ebe5;color:#1d1a17}
.lab{display:block;margin:10px 0 4px;font-size:12px;font-weight:600;color:#4a433d}
.lab small{font-weight:400;color:#8a8178}
textarea,input{display:block;width:100%;margin:0;padding:8px 10px;border:1px solid #d6cfc7;border-radius:8px;background:#fff;color:#1d1a17;font:inherit;font-size:14px;line-height:1.45}
textarea{min-height:42px;max-height:260px;resize:vertical}
textarea:focus,input:focus{outline:none;border-color:#e0115f;box-shadow:0 0 0 3px rgba(224,17,95,.15)}

.dock{position:fixed;right:16px;bottom:16px;z-index:2147483600;display:flex;align-items:center;gap:4px;padding:5px;border-radius:999px;background:#1d1a17;color:#fff;box-shadow:0 10px 32px rgba(0,0,0,.3)}
.dock .btn:not(.btn--p):hover{background:rgba(255,255,255,.13)}
.dock__info{display:flex;align-items:center;gap:10px;max-width:440px;padding:0 10px 0 12px;font-size:13px;line-height:1.3;color:rgba(255,255,255,.86)}
.dot{flex:none;width:8px;height:8px;border-radius:50%;background:#ff4d8d;animation:dot 1.8s infinite}
@keyframes dot{0%{box-shadow:0 0 0 0 rgba(255,77,141,.6)}70%,100%{box-shadow:0 0 0 8px rgba(255,77,141,0)}}
.dock:not(.on) .dock__info,.dock:not(.on) .dock__list,.dock:not(.on) .dock__end,.dock.on .dock__start{display:none}
.panel-on .dock,.panel-on .navod{right:436px}

.box{position:fixed;left:0;top:0;z-index:2147483500;pointer-events:none;border:2px solid #e0115f;border-radius:5px;background:rgba(224,17,95,.05)}
.box--a{background:rgba(224,17,95,.09);box-shadow:0 0 0 4px rgba(224,17,95,.16)}
.box__l{position:absolute;left:-2px;bottom:100%;margin-bottom:3px;padding:2px 7px;border-radius:4px;background:#e0115f;color:#fff;font-size:11px;font-weight:700;line-height:16px;white-space:nowrap}
.box--in .box__l{bottom:auto;top:3px;left:3px}
.box--a .box__l{display:none}

.pin{position:fixed;left:0;top:0;z-index:2147483550;width:26px;height:26px;border-radius:13px 13px 13px 3px;background:#e0115f;color:#fff;font-size:12px;font-weight:700;line-height:26px;text-align:center;box-shadow:0 0 0 2px #fff,0 3px 10px rgba(0,0,0,.35)}
.pin:hover,.pin.is-a{background:#1d1a17}

.pop{position:fixed;left:0;top:0;z-index:2147483640;width:min(390px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;padding:12px 14px 12px;border-radius:14px;background:#fff;box-shadow:0 20px 60px rgba(0,0,0,.32),0 0 0 1px rgba(0,0,0,.06)}
.pop__h{display:flex;align-items:center;gap:8px}
.pop__typ{flex:none;padding:2px 8px;border-radius:4px;background:#e0115f;color:#fff;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
.pop__kde{flex:1;min-width:0;overflow:hidden;color:#6b625a;font-size:12.5px;white-space:nowrap;text-overflow:ellipsis}
.pop__popis{margin:10px 0 0;padding:6px 10px;border-left:3px solid #e6dfd7;color:#4a433d;font-size:13px;font-style:italic;overflow-wrap:anywhere}
.pop__f{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;margin-top:12px}
.pop__tip{margin:8px 0 0;color:#8a8178;font-size:11.5px}
.shake{animation:shake .4s}
@keyframes shake{20%{translate:-7px 0}40%{translate:7px 0}60%{translate:-4px 0}80%{translate:3px 0}}

.panel{position:fixed;top:0;right:0;bottom:0;z-index:2147483620;display:flex;flex-direction:column;width:min(420px,100vw);background:#fbf9f6;box-shadow:-12px 0 40px rgba(0,0,0,.18)}
.panel__h{display:flex;align-items:center;gap:10px;padding:12px 12px 12px 18px;border-bottom:1px solid #ebe5de}
.panel__h b{font-size:16px}
.panel__top{padding:4px 18px 12px;border-bottom:1px solid #ebe5de}
.panel__top .btn--g{margin-top:12px;width:100%}
.panel__list{flex:1;overflow:auto;padding:4px 0 14px;overscroll-behavior:contain}
.grp{margin:16px 18px 6px;color:#8a8178;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
.grp span{font-weight:500;letter-spacing:0;text-transform:none}
.it{display:flex;gap:10px;margin:0 8px;padding:9px 8px 9px 10px;border-radius:10px;cursor:pointer}
.it:hover{background:#f1ece6}
.it__n{flex:none;width:24px;height:24px;border-radius:12px 12px 12px 3px;background:#e0115f;color:#fff;font-size:11.5px;font-weight:700;line-height:24px;text-align:center}
.it__b{flex:1;min-width:0}
.it__m{color:#8a8178;font-size:12px}
.it p{margin:3px 0 0;font-size:13.5px;overflow-wrap:anywhere}
.it del{background:#fde1e9;color:#9b1239}
.it ins{background:#dcf2e3;color:#14532d;text-decoration:none;white-space:pre-wrap}
.it__pozn{white-space:pre-wrap}
.it__pozn::before{content:"Poznámka: ";color:#8a8178}
.it__warn{color:#b3123f;font-size:12px!important}
.it .x{width:26px;height:26px;font-size:18px;line-height:26px;opacity:.55}
.it:hover .x{opacity:1}
.panel__empty{margin:26px 18px;color:#6b625a}
.panel__f{padding:14px 18px calc(12px + env(safe-area-inset-bottom));border-top:1px solid #ebe5de}
.panel__f .btn--p{width:100%;height:44px;font-size:14px}
.panel__tip{margin:8px 0 0;color:#6b625a;font-size:12px}
.panel__out{height:120px;margin-top:10px;font-size:12px}
.panel__f .btn--t{margin-top:8px;font-size:12px}

.navod{position:fixed;right:16px;bottom:74px;z-index:2147483630;width:min(390px,calc(100vw - 24px));padding:16px 18px;border-radius:14px;background:#fff;box-shadow:0 20px 60px rgba(0,0,0,.3)}
.navod__h{margin:0 0 6px;font-size:15px;font-weight:700}
.navod ol{margin:0 0 10px;padding-left:20px}
.navod li{margin:5px 0}
.navod p{margin:0 0 12px;color:#6b625a;font-size:12.5px}

.toast{position:fixed;left:50%;top:16px;z-index:2147483646;display:flex;align-items:center;gap:12px;max-width:calc(100vw - 24px);padding:10px 16px;border-radius:999px;background:#1d1a17;color:#fff;font-size:13px;font-weight:500;translate:-50% 0;box-shadow:0 10px 30px rgba(0,0,0,.3)}
.toast .btn--t{color:#ffb3cf}

@media (max-width:639px){
  .dock{right:8px;bottom:8px}
  .dock.on{left:8px}
  .dock__info{flex:1;min-width:0;padding:0 4px 0 10px;font-size:12px}
  .panel-on .dock,.panel-on .navod{right:8px}
  .pop__tip{display:none}
  .pop{left:8px;right:8px;width:auto}
  .panel{width:100vw;box-shadow:none}
  .navod{left:8px;right:8px;bottom:64px;width:auto}
  .toast{border-radius:14px}
}
@media (prefers-reduced-motion:reduce){.dot,.shake{animation:none}}`;

  const SABLONA = `<div class="ui">
<div class="box" hidden><span class="box__l"></span></div>
<div class="box box--a" hidden><span class="box__l"></span></div>
<div class="pins"></div>
<div class="dock" role="region" aria-label="Připomínky k webu">
  <button class="btn dock__start" type="button" title="Zapne režim připomínek: klikněte na cokoli na stránce a napište, co změnit">✎ Připomínky <span class="badge" hidden></span></button>
  <span class="dock__info"><i class="dot" aria-hidden="true"></i><span class="dock__t"></span></span>
  <button class="btn dock__list" type="button">Seznam <span class="badge" hidden></span></button>
  <button class="btn btn--p dock__end" type="button">Hotovo</button>
</div>
<div class="navod" role="dialog" aria-label="Jak dávat připomínky" hidden>
  <p class="navod__h">Jak dávat připomínky</p>
  <ol>
    <li>Klikněte na cokoli na stránce - nadpis, větu, fotku, tlačítko nebo celou sekci.</li>
    <li>V okénku rovnou přepište text, nebo napište poznámku. Jen část textu označíte tažením myší.</li>
    <li>Až budete mít hotovo, otevřete <b>Seznam</b> a dejte <b>Zkopírovat k odeslání</b>. Pak to vložte do e-mailu nebo zprávy.</li>
  </ol>
  <p>Připomínky zůstávají jen v tomto prohlížeči, dokud je neodešlete. Odkazy a tlačítka v tomhle režimu nereagují - otevřete je přes okénko připomínky, nebo režim ukončete tlačítkem Hotovo.</p>
  <button class="btn btn--p navod__ok" type="button">Rozumím</button>
</div>
<div class="pop" role="dialog" aria-label="Připomínka" hidden>
  <div class="pop__h"><span class="pop__typ"></span><span class="pop__kde"></span><button class="x pop__x" type="button" aria-label="Zavřít bez uložení">×</button></div>
  <p class="pop__popis"></p>
  <label class="lab pop__lt" for="pk-t"></label>
  <textarea id="pk-t" class="pop__t" rows="2"></textarea>
  <label class="lab pop__lp" for="pk-p"></label>
  <textarea id="pk-p" class="pop__p" rows="2"></textarea>
  <div class="pop__f">
    <button class="btn btn--t pop__up" type="button" title="Vybrat nadřazený prvek, třeba celou kartu nebo sekci">↑ Větší celek</button>
    <button class="btn btn--t pop__akce" type="button"></button>
    <span class="sp"></span>
    <button class="btn btn--g btn--del pop__del" type="button">Smazat</button>
    <button class="btn btn--p pop__ok" type="button">Uložit</button>
  </div>
  <p class="pop__tip">Uložit můžete i zkratkou Cmd+Enter (Ctrl+Enter).</p>
</div>
<aside class="panel" aria-label="Seznam připomínek" hidden>
  <div class="panel__h"><b>Připomínky <span class="panel__n"></span></b><span class="sp"></span><button class="btn btn--t panel__jak" type="button">Jak na to</button><button class="x panel__x" type="button" aria-label="Zavřít seznam">×</button></div>
  <div class="panel__top">
    <label class="lab" for="pk-a">Vaše jméno <small>(aby bylo jasné, od koho připomínky jsou)</small></label>
    <input id="pk-a" class="panel__autor" type="text" maxlength="60" autocomplete="off">
    <button class="btn btn--g panel__str" type="button">+ Obecná připomínka k této stránce</button>
  </div>
  <div class="panel__list"></div>
  <div class="panel__f">
    <button class="btn btn--p panel__copy" type="button">Zkopírovat k odeslání</button>
    <p class="panel__tip"></p>
    <textarea class="panel__out" readonly hidden aria-label="Text k odeslání"></textarea>
    <button class="btn btn--t btn--del panel__clear" type="button">Smazat všechny připomínky</button>
  </div>
</aside>
<div class="toast" role="status" aria-live="polite" hidden><span class="toast__t"></span><button class="btn btn--t toast__a" type="button" hidden></button></div>
</div>`;

  /* styly, které musí platit pro samotnou stránku */
  const STYL_STRANKY = `
html.pk-on .pbar{display:none!important}
html.pk-on input,html.pk-on select,html.pk-on textarea{pointer-events:none}
@media (hover:none){html.pk-on body *{cursor:pointer}}
::highlight(pk-citace){background-color:rgba(224,17,95,.2)}
::highlight(pk-aktivni){background-color:rgba(224,17,95,.42)}
@media print{pk-root{display:none!important}}`;

  /* ---------- sestavení rozhraní ---------- */
  const host = d.createElement('pk-root');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<style>' + STYL + '</style>' + SABLONA;
  const $ = s => root.querySelector(s);
  const ui = $('.ui'), dock = $('.dock'), pinsEl = $('.pins'), toastEl = $('.toast');
  const [hoverBox, aktBox] = root.querySelectorAll('.box');
  const pop = $('.pop'), taT = $('.pop__t'), taP = $('.pop__p'), okBtn = $('.pop__ok'), delBtn = $('.pop__del'),
    upBtn = $('.pop__up'), akceBtn = $('.pop__akce');
  const panelEl = $('.panel'), listEl = $('.panel__list'), copyBtn = $('.panel__copy'), tipEl = $('.panel__tip'),
    outEl = $('.panel__out'), clearBtn = $('.panel__clear'), autorIn = $('.panel__autor');
  const navodEl = $('.navod');
  const styl = d.createElement('style');
  styl.id = 'pk-styl';
  styl.textContent = STYL_STRANKY;
  d.head.appendChild(styl);
  d.body.appendChild(host);

  const HL = !!(W.CSS && CSS.highlights && typeof W.Highlight === 'function');
  const TIP = 'Zkopíruje přehled všech připomínek a odkaz, který je ukáže přímo na webu. Pak to vložte do e-mailu nebo zprávy.';

  /* ---------- hláška ---------- */
  let toastCas = 0, toastAkce = null;
  const toast = (msg, ms = 2600, akce = null) => {
    $('.toast__t').textContent = msg;
    const a = $('.toast__a');
    toastAkce = akce;
    a.hidden = !akce;
    if (akce) a.textContent = akce.label;
    toastEl.hidden = false;
    clearTimeout(toastCas);
    toastCas = setTimeout(() => { toastEl.hidden = true; toastAkce = null; }, ms);
  };
  $('.toast__a').addEventListener('click', () => {
    const a = toastAkce;
    toastEl.hidden = true; toastAkce = null;
    if (a) a.fn();
  });

  /* ---------- stav ---------- */
  let on = false, obchazim = false, ignorujKlikDo = 0, hoverXY = null, hoverNasem = false, hoverEl = null, pinEl = null;
  const cache = new Map();   // id → { el, range } pro připomínky této stránky
  const P = { open: false, el: null, range: null, item: null, kind: 'el', quote: '', puvodni: '', textovy: false, ovl: null, start: null };
  const dirty = () => P.open && !!P.start && (taT.value !== P.start.t || taP.value !== P.start.p);
  const zatres = () => { pop.classList.remove('shake'); void pop.offsetWidth; pop.classList.add('shake'); };

  /* ---------- špendlíky, rámečky, zvýraznění ---------- */
  const znacky = () => {
    const n = items.length;
    for (const b of root.querySelectorAll('.dock .badge')) { b.hidden = !n; b.textContent = n; }
  };
  const zvyrazni = () => {
    if (!HL) return;
    const rs = [];
    if (on) for (const c of cache.values()) if (c.range) rs.push(c.range);
    if (rs.length) CSS.highlights.set('pk-citace', new Highlight(...rs)); else CSS.highlights.delete('pk-citace');
    if (on && P.open && P.range) CSS.highlights.set('pk-aktivni', new Highlight(P.range)); else CSS.highlights.delete('pk-aktivni');
  };
  const piny = () => {
    cache.clear();
    pinsEl.textContent = '';
    serazene().forEach((it, i) => {
      if (it.p !== STRANKA) return;
      const c = najdi(it);
      if (!c) return;
      cache.set(it.id, c);
      if (!c.el) return;
      const b = d.createElement('button');
      b.type = 'button';
      b.className = 'pin';
      b.textContent = String(i + 1);
      b.dataset.id = it.id;
      b.title = 'Připomínka ' + (i + 1) + (it.o ? ': ' + zkrat(it.o, 90) : '') + ' (klikněte pro úpravu)';
      b.hidden = true;
      pinsEl.appendChild(b);
    });
    zvyrazni();
    pozice();
  };
  const prekresli = () => { piny(); znacky(); seznam(); naplanuj(); };
  const obdelnik = c => {
    if (!c) return null;
    if (c.range) { const rs = c.range.getClientRects(); return rs.length ? rs[0] : c.range.getBoundingClientRect(); }
    return c.el ? c.el.getBoundingClientRect() : null;
  };
  const umistiBox = (box, r, label) => {
    if (!r || (!r.width && !r.height)) { box.hidden = true; return; }
    box.hidden = false;
    box.style.left = Math.round(r.left - 3) + 'px';
    box.style.top = Math.round(r.top - 3) + 'px';
    box.style.width = Math.round(r.width + 6) + 'px';
    box.style.height = Math.round(r.height + 6) + 'px';
    box.classList.toggle('box--in', r.top < 26);
    if (label !== undefined) box.firstChild.textContent = label;
  };
  const pozice = () => {
    if (!on) {
      hoverBox.hidden = aktBox.hidden = true;
      for (const b of pinsEl.children) b.hidden = true;
      return;
    }
    const obsazeno = [];
    for (const b of pinsEl.children) {
      const r = obdelnik(cache.get(b.dataset.id));
      if (!r || (!r.width && !r.height) || r.bottom < -40 || r.top > innerHeight + 40) { b.hidden = true; continue; }
      let x = r.left - 6, y = r.top - 22;
      if (r.top < 34 && r.bottom > 60) y = 8;   // dlouhý prvek: číslo drží nahoře, dokud je prvek vidět
      x = Math.max(4, Math.min(x, innerWidth - 30));
      while (obsazeno.some(([ox, oy]) => Math.abs(ox - x) < 24 && Math.abs(oy - y) < 24)) x += 28;
      obsazeno.push([x, y]);
      b.hidden = false;
      b.style.left = Math.round(x) + 'px';
      b.style.top = Math.round(y) + 'px';
      b.classList.toggle('is-a', !!(P.open && P.item && P.item.id === b.dataset.id));
    }
    umistiBox(hoverBox, hoverEl && !P.open ? hoverEl.getBoundingClientRect() : null, hoverEl ? typ(hoverEl) : '');
    const akt = P.open ? (P.range || P.el) : pinEl;
    umistiBox(aktBox, akt ? (akt.getBoundingClientRect ? akt.getBoundingClientRect() : null) : null);
  };
  const hoverAktualizuj = () => {
    hoverEl = on && !P.open && hoverXY && !hoverNasem ? vyber(cil(hoverXY[0], hoverXY[1])) : null;
  };
  let raf = 0;
  const snimek = () => { raf = 0; hoverAktualizuj(); pozice(); umisti(); };
  const naplanuj = () => { if (!raf && on) raf = requestAnimationFrame(snimek); };

  /* ---------- okénko připomínky ---------- */
  const autosize = ta => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight + 2, 260) + 'px'; };
  const stavOk = () => {
    const zmena = P.textovy && normNovy(taT.value) !== P.puvodni;
    okBtn.disabled = !(zmena || taP.value.trim());
  };
  const naplnPop = () => {
    const el = P.el, it = P.item;
    $('.pop__typ').textContent = P.kind === 'sel' ? 'Označený text' : P.kind === 'str' ? 'Celá stránka' : it ? it.ty : typ(el);
    $('.pop__kde').textContent = [nazevStranky(STRANKA), P.kind === 'str' ? '' : it ? it.sk : sekce(el)].filter(Boolean).join(' › ');
    if (P.kind === 'str') { P.textovy = false; P.puvodni = ''; }
    else if (P.kind === 'sel') { P.textovy = true; P.puvodni = norm(it ? it.q : P.quote); }
    else if (it) { P.textovy = it.n !== undefined || (!!el && jeTextovy(el)); P.puvodni = norm(it.x); }
    else { P.textovy = jeTextovy(el); P.puvodni = P.textovy ? textOf(el) : zkrat(popis(el), 300); }
    const popisEl = $('.pop__popis');
    popisEl.hidden = P.textovy || P.kind === 'str' || !P.puvodni;
    popisEl.textContent = '„' + zkrat(P.puvodni, 170) + '“';
    $('.pop__lt').hidden = taT.hidden = !P.textovy;
    $('.pop__lt').textContent = P.kind === 'sel' ? 'Upravte označený text' : 'Upravte text přímo tady';
    taT.value = P.textovy ? (it && it.n !== undefined ? it.n : P.puvodni) : '';
    taP.value = it ? it.o || '' : '';
    $('.pop__lp').innerHTML = P.textovy ? 'Poznámka <small>(nepovinné)</small>'
      : P.kind === 'str' ? 'Co by se na téhle stránce mělo změnit?' : 'Co tu chcete změnit?';
    taP.placeholder = P.textovy ? 'Např. zkrátit, jinak formulovat, přesunout…'
      : P.kind === 'str' ? 'Celkový dojem, pořadí sekcí, co chybí…' : 'Např. jiná fotka, menší, přesunout výš, vynechat…';
    upBtn.hidden = !!it || P.kind !== 'el' || !nadrazeny(el);
    const ovl = P.kind === 'el' && el ? el.closest('a[href], button, summary, label') : null;
    P.ovl = ovl && !host.contains(ovl) ? ovl : null;
    akceBtn.hidden = !P.ovl;
    akceBtn.textContent = P.ovl && P.ovl.tagName === 'A' ? 'Otevřít odkaz →' : 'Kliknout normálně →';
    delBtn.hidden = !it;
    okBtn.textContent = it ? 'Uložit změny' : 'Uložit';
    P.start = { t: taT.value, p: taP.value };
    stavOk();
    requestAnimationFrame(() => { if (!taT.hidden) autosize(taT); autosize(taP); umisti(); });
  };
  const umisti = () => {
    if (!P.open) return;
    const vv = W.visualViewport;
    if (mobil()) {
      pop.style.left = '';
      pop.style.top = Math.round((vv ? vv.offsetTop : 0) + 8) + 'px';
      pop.style.maxHeight = Math.round((vv ? vv.height : innerHeight) - 16) + 'px';
      return;
    }
    pop.style.maxHeight = '';
    const w = pop.offsetWidth, h = pop.offsetHeight, vh = innerHeight;
    const prava = innerWidth - 12 - (panelEl.hidden ? 0 : panelEl.offsetWidth + 4);
    const t = P.range || P.el;
    const r = t ? t.getBoundingClientRect() : null;
    let x, y;
    if (!r) { x = (prava - w) / 2; y = (vh - h) / 2; }
    else {
      x = r.left; y = r.bottom + 10;
      if (y + h > vh - 12) y = r.top - h - 10;
      if (y < 12) y = Math.min(Math.max(12, r.top + 12), vh - h - 12);
    }
    pop.style.left = Math.round(Math.max(12, Math.min(x, prava - w))) + 'px';
    pop.style.top = Math.round(Math.max(12, y)) + 'px';
  };
  const otevri = o => {
    P.open = true;
    P.el = o.el || null; P.range = o.range || null; P.item = o.item || null; P.quote = o.quote || '';
    P.kind = P.item ? P.item.k || 'el' : o.kind || (P.quote ? 'sel' : 'el');
    hoverEl = null;
    navod(false);
    if (mobil()) panel(false);
    pop.hidden = false;
    naplnPop();
    umisti();
    if (mobil()) {
      const t = P.range || P.el;
      const r = t && t.getBoundingClientRect();
      const nad = pop.offsetHeight + 24;
      if (r && (r.top < nad || r.top > innerHeight - 80)) W.scrollBy(0, r.top - nad);
    } else {
      const ta = P.textovy && !(P.item && P.item.o) ? taT : taP;
      ta.focus({ preventScroll: true });
      ta.setSelectionRange(ta.value.length, ta.value.length);
    }
    zvyrazni();
    naplanuj();
  };
  const zavri = () => {
    if (!P.open) return;
    P.open = false; P.el = P.range = P.item = P.ovl = P.start = null;
    pop.hidden = true;
    pop.classList.remove('shake');
    zvyrazni();
    naplanuj();
  };
  const ulozPop = () => {
    const zmena = P.textovy && normNovy(taT.value) !== P.puvodni;
    const pozn = taP.value.trim();
    if (!zmena && !pozn) { zatres(); return; }
    const cas = Date.now();
    if (P.item) {
      const it = P.item;
      if (zmena) it.n = normNovy(taT.value); else delete it.n;
      if (pozn) it.o = pozn; else delete it.o;
      it.u = cas;
    } else {
      const el = P.el, t = P.range || el;
      const r = t ? t.getBoundingClientRect() : { top: -scrollY };
      const it = {
        id: cas.toString(36) + Math.random().toString(36).slice(2, 7), p: STRANKA, k: P.kind,
        ty: P.kind === 'sel' ? 'Označený text' : P.kind === 'str' ? 'Celá stránka' : typ(el),
        sk: P.kind === 'str' ? '' : sekce(el), y: Math.round(r.top + scrollY), c: cas, u: cas,
      };
      if (el) { it.s = cesta(el); it.t = el.tagName; }
      if (P.kind === 'sel') { it.q = P.puvodni; it.x = zkrat(textOf(el), 200); }
      else if (P.kind === 'el') it.x = P.puvodni;
      if (zmena) it.n = normNovy(taT.value);
      if (pozn) it.o = pozn;
      const a = autor();
      if (a) it.a = a;
      items.push(it);
    }
    uloz();
    zavri();
    prekresli();
    toast('Uloženo. Celkem ' + pocet(items.length) + '.');
  };
  const smaz = id => {
    const i = items.findIndex(x => x.id === id);
    if (i < 0) return;
    const [it] = items.splice(i, 1);
    uloz();
    if (P.open && P.item && P.item.id === id) zavri();
    prekresli();
    toast('Připomínka smazána.', 6000, { label: 'Vrátit', fn: () => { items.push(it); uloz(); prekresli(); } });
  };
  const upravit = it => {
    if (it.p !== STRANKA) { location.href = ZAKLAD + it.p + '#pk=' + encodeURIComponent(it.id); return; }
    if (P.open && dirty()) { zatres(); return; }
    zavri();
    if (it.k === 'str') { otevri({ item: it, kind: 'str' }); return; }
    const c = cache.get(it.id) || najdi(it);
    if (!c || !c.el) { toast('Tenhle prvek se na stránce nenašel, stránka se asi mezitím změnila.', 5000); return; }
    const det = c.el.closest('details');
    if (det && !det.open) det.open = true;
    if (innerWidth < 1000) panel(false);
    (c.range && c.range.startContainer.parentElement || c.el).scrollIntoView({ block: 'center', behavior: 'smooth' });
    otevri({ el: c.el, range: c.range, item: it });
  };

  pop.addEventListener('input', e => { if (e.target.tagName === 'TEXTAREA') { autosize(e.target); stavOk(); } });
  pop.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (!okBtn.disabled) ulozPop(); else zatres(); }
  });
  okBtn.addEventListener('click', ulozPop);
  $('.pop__x').addEventListener('click', zavri);
  delBtn.addEventListener('click', () => { if (P.item) smaz(P.item.id); });
  upBtn.addEventListener('click', () => {
    const p = nadrazeny(P.el);
    if (!p) return;
    const pozn = taP.value;
    P.el = p;
    naplnPop();
    taP.value = pozn;
    P.start.p = '';
    stavOk();
    naplanuj();
  });
  akceBtn.addEventListener('click', () => {
    const t = P.ovl;
    if (!t) return;
    if (dirty() && !okBtn.disabled) ulozPop(); else zavri();
    obchazim = true;
    try { t.click(); } finally { obchazim = false; }
  });

  /* ---------- seznam a odeslání ---------- */
  const b64 = bytes => {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const unb64 = s => {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const b = atob(s), u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u;
  };
  const zabalSync = obj => 'j' + b64(new TextEncoder().encode(JSON.stringify(obj)));
  const zabal = async obj => {
    if (typeof CompressionStream === 'function') {
      try {
        const st = new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream('deflate-raw'));
        return 'z' + b64(new Uint8Array(await new Response(st).arrayBuffer()));
      } catch (_) { /* starší prohlížeč: bez komprese */ }
    }
    return zabalSync(obj);
  };
  const rozbal = async s => {
    const bytes = unb64(s.slice(1));
    let out = bytes;
    if (s[0] === 'z') {
      const st = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      out = new Uint8Array(await new Response(st).arrayBuffer());
    } else if (s[0] !== 'j') throw new Error('neznámý formát');
    return JSON.parse(new TextDecoder().decode(out));
  };
  const odkaz = (s, data) => location.origin + ZAKLAD + s[0].p + '#pripominky=' + data;
  const textExportu = url => {
    const s = serazene(), a = autor();
    const L = ['Připomínky k náhledu webu Denisy Vinčálkové: ' + pocet(s.length) + (a ? ' (' + a + ')' : '') + ', ' + new Date().toLocaleDateString('cs-CZ')];
    let posledni = null;
    s.forEach((it, i) => {
      if (it.p !== posledni) { posledni = it.p; L.push('', '== ' + nazevStranky(it.p) + ' (' + it.p + ') =='); }
      L.push((i + 1) + '. ' + [it.ty, it.sk].filter(Boolean).join(' · ') + (it.a && it.a !== a ? ' (' + it.a + ')' : ''));
      const orig = it.k === 'sel' ? it.q : it.x;
      if (it.n !== undefined) {
        if (it.n === '') L.push('   Smazat: „' + zkrat(orig, 200) + '“');
        else {
          const r = rozdil(norm(orig), it.n);
          L.push('   Původně: „' + r.kp + r.a + r.ko + '“', '   Nově:    „' + (r.kp + r.b + r.ko).replace(/\n/g, '\n            ') + '“');
        }
      } else if (it.k !== 'str' && orig) L.push('   ' + (it.k === 'sel' ? 'Označený text' : 'U prvku') + ': „' + zkrat(orig, 160) + '“');
      if (it.o) L.push('   Poznámka: ' + it.o.replace(/\n/g, '\n   '));
    });
    L.push('', 'Zobrazit připomínky přímo na webu:', url);
    return L.join('\n');
  };
  let exportText = null, exportVerze = 0;
  const pripravExport = async () => {
    const v = ++exportVerze;
    exportText = null;
    const s = serazene();
    if (!s.length) return;
    const data = await zabal({ v: 1, a: autor(), i: s });
    if (v === exportVerze) exportText = textExportu(odkaz(s, data));
  };
  const seznam = () => {
    if (panelEl.hidden) return;
    const s = serazene(), a = autor();
    $('.panel__n').textContent = s.length ? '(' + s.length + ')' : '';
    copyBtn.disabled = clearBtn.hidden = !s.length;
    if (!s.length) {
      listEl.innerHTML = '<p class="panel__empty">Zatím tu nic není. Klikněte na cokoli na stránce, ke které máte připomínku.</p>';
      exportText = null;
      return;
    }
    let h = '', posledni = null;
    s.forEach((it, i) => {
      if (it.p !== posledni) {
        posledni = it.p;
        h += '<div class="grp">' + esc(nazevStranky(it.p)) + (it.p === STRANKA ? ' <span>· tato stránka</span>' : '') + '</div>';
      }
      const orig = it.k === 'sel' ? it.q : it.x;
      let telo = '';
      if (it.n !== undefined) {
        if (it.n === '') telo = '<p><del>' + esc(zkrat(orig, 160)) + '</del> (smazat)</p>';
        else {
          const r = rozdil(norm(orig), it.n);
          telo = '<p>' + esc(r.kp) + (r.a ? '<del>' + esc(r.a) + '</del>' : '') + (r.a && r.b ? ' ' : '')
            + (r.b ? '<ins>' + esc(r.b) + '</ins>' : '') + esc(r.ko) + '</p>';
        }
      } else if (it.k !== 'str' && orig) telo = '<p>„' + esc(zkrat(orig, 140)) + '“</p>';
      if (it.o) telo += '<p class="it__pozn">' + esc(it.o) + '</p>';
      if (it.p === STRANKA && !cache.has(it.id)) telo += '<p class="it__warn">Na stránce se nenašlo, asi se mezitím změnila.</p>';
      const meta = [it.ty, it.sk, it.a && it.a !== a ? 'od: ' + it.a : ''].filter(Boolean).join(' · ');
      h += '<div class="it" role="button" tabindex="0" data-id="' + esc(it.id) + '" title="Ukázat na stránce a upravit">'
        + '<span class="it__n">' + (i + 1) + '</span><div class="it__b"><div class="it__m">' + esc(meta) + '</div>' + telo + '</div>'
        + '<button class="x" type="button" data-del="' + esc(it.id) + '" aria-label="Smazat připomínku ' + (i + 1) + '">×</button></div>';
    });
    listEl.innerHTML = h;
    pripravExport();
  };
  const panel = zap => {
    if (zap === !panelEl.hidden) return;
    panelEl.hidden = !zap;
    ui.classList.toggle('panel-on', zap);
    dock.hidden = zap && mobil();
    if (zap) {
      autorIn.value = autor();
      outEl.hidden = true;
      tipEl.textContent = TIP;
      copyBtn.textContent = 'Zkopírovat k odeslání';
      seznam();
    }
    naplanuj();
  };
  const navod = zap => {
    navodEl.hidden = !zap;
    if (!zap && !ls.get(KLIC.navod)) ls.set(KLIC.navod, '1');
  };
  const kopirujStaro = text => {
    const t = d.createElement('textarea');
    t.value = text;
    t.setAttribute('readonly', '');
    t.style.cssText = 'position:fixed;left:0;top:0;opacity:0';
    d.body.appendChild(t);
    t.select();
    let ok = false;
    try { ok = d.execCommand('copy'); } catch (_) { ok = false; }
    t.remove();
    return ok;
  };
  copyBtn.addEventListener('click', async () => {
    const s = serazene();
    if (!s.length) return;
    const text = exportText || textExportu(odkaz(s, zabalSync({ v: 1, a: autor(), i: s })));
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (_) { ok = kopirujStaro(text); }
    outEl.value = text;
    if (ok) {
      copyBtn.textContent = 'Zkopírováno ✓';
      tipEl.textContent = 'Teď to vložte do e-mailu nebo zprávy (Cmd+V / Ctrl+V) a odešlete.';
      setTimeout(() => { copyBtn.textContent = 'Zkopírovat k odeslání'; }, 4000);
    } else {
      outEl.hidden = false;
      outEl.focus();
      outEl.select();
      tipEl.textContent = 'Kopírování se nepovedlo. Označený text níže zkopírujte ručně (Cmd+C / Ctrl+C).';
    }
  });
  let clearCas = 0;
  clearBtn.addEventListener('click', () => {
    if (!clearBtn.dataset.potvrdit) {
      clearBtn.dataset.potvrdit = '1';
      clearBtn.textContent = 'Opravdu smazat ' + pocet(items.length) + '? Klikněte znovu.';
      clearCas = setTimeout(() => { delete clearBtn.dataset.potvrdit; clearBtn.textContent = 'Smazat všechny připomínky'; }, 5000);
      return;
    }
    clearTimeout(clearCas);
    delete clearBtn.dataset.potvrdit;
    clearBtn.textContent = 'Smazat všechny připomínky';
    const zaloha = items;
    items = [];
    uloz();
    zavri();
    prekresli();
    toast('Všechny připomínky jsou smazané.', 7000, { label: 'Vrátit', fn: () => { items = zaloha.concat(items); uloz(); prekresli(); } });
  });
  let autorCas = 0;
  autorIn.addEventListener('input', () => {
    ls.set(KLIC.autor, autorIn.value.trim());
    clearTimeout(autorCas);
    autorCas = setTimeout(pripravExport, 300);
  });
  $('.panel__x').addEventListener('click', () => panel(false));
  $('.panel__jak').addEventListener('click', () => navod(true));
  $('.panel__str').addEventListener('click', () => {
    if (P.open && dirty()) { zatres(); return; }
    zavri();
    otevri({ kind: 'str' });
  });
  listEl.addEventListener('click', e => {
    const del = e.target.closest('[data-del]');
    if (del) { smaz(del.dataset.del); return; }
    const row = e.target.closest('.it');
    const it = row && items.find(x => x.id === row.dataset.id);
    if (it) upravit(it);
  });
  listEl.addEventListener('keydown', e => {
    const row = e.target.closest('.it');
    if (row && (e.key === 'Enter' || e.key === ' ') && e.target === row) { e.preventDefault(); row.click(); }
  });

  /* ---------- dok, návod, čísla ---------- */
  const textDoku = () => {
    $('.dock__t').textContent = mobil() ? 'Ťukněte na prvek, ke kterému máte připomínku'
      : 'Klikněte na text, fotku nebo sekci. Část textu označte myší.';
  };
  const rezim = zap => {
    if (zap === on) return;
    if (!zap && P.open && dirty()) { zatres(); toast('Připomínku nejdřív uložte, nebo ji zavřete křížkem.', 4000); return; }
    on = zap;
    ss.set(KLIC.rezim, on ? '1' : '0');
    html.classList.toggle('pk-on', on);
    dock.classList.toggle('on', on);
    textDoku();
    if (on) { if (!ls.get(KLIC.navod)) navod(true); }
    else { zavri(); panel(false); navod(false); hoverEl = pinEl = null; }
    prekresli();
  };
  $('.dock__start').addEventListener('click', () => rezim(true));
  $('.dock__end').addEventListener('click', () => rezim(false));
  $('.dock__list').addEventListener('click', () => panel(panelEl.hidden));
  $('.navod__ok').addEventListener('click', () => navod(false));
  pinsEl.addEventListener('click', e => {
    const b = e.target.closest('.pin');
    const it = b && items.find(x => x.id === b.dataset.id);
    if (it) upravit(it);
  });
  pinsEl.addEventListener('mouseover', e => {
    const b = e.target.closest('.pin');
    const c = b && cache.get(b.dataset.id);
    pinEl = c ? c.range || c.el : null;
    naplanuj();
  });
  pinsEl.addEventListener('mouseout', () => { pinEl = null; naplanuj(); });

  /* ---------- zachytávání kliknutí na stránce ---------- */
  const vNasem = e => e.composedPath().includes(host);
  const vPbar = e => !!(e.target && e.target.closest && e.target.closest('.pbar'));
  let dolu = null;
  W.addEventListener('mousedown', e => { dolu = on && !vNasem(e) ? { x: e.clientX, y: e.clientY } : null; }, true);
  W.addEventListener('mouseup', e => {
    if (!on || e.button !== 0 || vNasem(e) || vPbar(e) || !dolu) return;
    const posun = Math.abs(e.clientX - dolu.x) + Math.abs(e.clientY - dolu.y);
    dolu = null;
    if (posun < 5 && e.detail < 2) return;   // obyčejné kliknutí řeší „click“
    const s = W.getSelection();
    if (!s || s.isCollapsed || !s.rangeCount) return;
    const r = naSlova(s.getRangeAt(0).cloneRange());
    const q = norm(r.toString());
    if (q.length < 2) return;
    ignorujKlikDo = Date.now() + 500;
    if (P.open && dirty()) { zatres(); return; }
    let el = r.commonAncestorContainer;
    if (el.nodeType !== 1) el = el.parentElement;
    el = vyber(el);
    if (!el) return;
    s.removeAllRanges();
    zavri();
    otevri({ el, range: r, quote: q.slice(0, 2000) });
  }, true);
  W.addEventListener('click', e => {
    if (!on || obchazim || vNasem(e) || vPbar(e)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (Date.now() < ignorujKlikDo) return;
    if (P.open) {
      if (dirty()) { zatres(); return; }
      zavri();
    }
    const el = vyber(e.detail === 0 ? e.target : cil(e.clientX, e.clientY) || e.target);
    if (el) otevri({ el });
  }, true);
  W.addEventListener('submit', e => { if (on && !obchazim) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  W.addEventListener('pointermove', e => {
    if (!on || e.pointerType === 'touch') return;
    hoverXY = [e.clientX, e.clientY];
    hoverNasem = vNasem(e);
    naplanuj();
  }, { passive: true });
  d.addEventListener('mouseout', e => { if (!e.relatedTarget) { hoverXY = null; naplanuj(); } });
  W.addEventListener('scroll', naplanuj, { passive: true, capture: true });
  W.addEventListener('resize', () => { textDoku(); naplanuj(); });
  if (W.visualViewport) {
    W.visualViewport.addEventListener('resize', naplanuj);
    W.visualViewport.addEventListener('scroll', naplanuj);
  }
  W.addEventListener('keydown', e => {
    if (!on || e.key !== 'Escape') return;
    if (P.open) zavri();
    else if (!navodEl.hidden) navod(false);
    else if (!panelEl.hidden) panel(false);
  }, true);
  W.addEventListener('storage', e => { if (e.key === KLIC.data) { nacti(); prekresli(); } });
  /* stránka se dál načítá (fotky, písma, odhalování) - čísla průběžně dorovnat */
  setInterval(() => {
    if (!on) return;
    if (items.some(it => it.p === STRANKA && !cache.has(it.id) && najdi(it))) { piny(); seznam(); }
    naplanuj();
  }, 800);

  /* ---------- odkaz s připomínkami (#pripominky=…) a skok na připomínku (#pk=…) ---------- */
  const importuj = async () => {
    const m = /^#pripominky=([jz][A-Za-z0-9_-]+)$/.exec(location.hash);
    if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    try {
      const o = await rozbal(m[1]);
      let nove = 0, upr = 0;
      for (const it of o && Array.isArray(o.i) ? o.i : []) {
        if (!platna(it)) continue;
        const c = ocisti(it), i = items.findIndex(x => x.id === c.id);
        if (i < 0) { items.push(c); nove++; }
        else if (c.u > (+items[i].u || 0)) { items[i] = c; upr++; }
      }
      uloz();
      const kdo = o && o.a ? ' od: ' + String(o.a).slice(0, 60) : '';
      rezim(true);
      navod(false);
      panel(true);
      prekresli();
      toast(nove || upr ? 'Načteno ' + pocet(nove + upr) + kdo + '.' : 'Tyhle připomínky už tu máte.', 6000);
    } catch (_) {
      toast('Odkaz s připomínkami se nepodařilo načíst. Je zkopírovaný celý?', 8000);
    }
  };
  const skok = () => {
    const m = /^#pk=([a-z0-9]+)$/.exec(location.hash);
    if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    const it = items.find(x => x.id === m[1]);
    if (!it) return;
    rezim(true);
    setTimeout(() => upravit(it), 250);
  };

  /* ---------- start ---------- */
  nacti();
  textDoku();
  if (ss.get(KLIC.rezim) === '1') rezim(true); else prekresli();
  importuj();
  skok();
  W.addEventListener('hashchange', () => { importuj(); skok(); });
})();
