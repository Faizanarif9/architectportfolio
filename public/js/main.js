(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var G = window.gsap, ST = window.ScrollTrigger;
  var motion = root.classList.contains('motion') && !!G && !!ST && !!window.Lenis;
  if (!motion) root.classList.remove('motion', 'pre', 'tr-in', 'has-cursor');
  if (motion) G.registerPlugin(ST);

  var lenis = null;
  var $ = function (s, c) { return (c || doc).querySelector(s); };
  var $$ = function (s, c) { return [].slice.call((c || doc).querySelectorAll(s)); };
  var pad2 = function (n) { return ('0' + n).slice(-2); };

  /* ------------------------------------------------------------------ *
   *  Helpers
   * ------------------------------------------------------------------ */
  var isReady = !motion, queue = [];
  function whenReady(fn) { if (isReady) fn(); else queue.push(fn); }
  function setReady() { isReady = true; queue.forEach(function (f) { f(); }); queue = []; }

  function splitWords(el) {
    if (el.classList.contains('is-split')) return;
    function proc(node) {
      if (node.nodeType === 3) {
        var frag = doc.createDocumentFragment();
        node.textContent.split(/(\s+)/).forEach(function (p) {
          if (!p) return;
          if (/^\s+$/.test(p)) { frag.appendChild(doc.createTextNode(' ')); return; }
          var w = doc.createElement('span'); w.className = 'w';
          var i = doc.createElement('span'); i.className = 'wi'; i.textContent = p;
          w.appendChild(i); frag.appendChild(w);
        });
        return frag;
      }
      if (node.nodeType === 1) {
        var c = node.cloneNode(false);
        [].slice.call(node.childNodes).forEach(function (ch) { c.appendChild(proc(ch)); });
        return c;
      }
      return node.cloneNode(true);
    }
    var out = doc.createDocumentFragment();
    [].slice.call(el.childNodes).forEach(function (n) { out.appendChild(proc(n)); });
    el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
    el.textContent = ''; el.appendChild(out);
    $$('.w', el).forEach(function (w) { w.setAttribute('aria-hidden', 'true'); });
    el.classList.add('is-split');
  }

  /* ------------------------------------------------------------------ *
   *  Menu
   * ------------------------------------------------------------------ */
  var menuBtn = $('.menu-btn');
  function setMenu(open) {
    root.classList.toggle('menu-open', open);
    if (menuBtn) {
      menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      $('.menu-btn b', menuBtn).textContent = open ? 'Close' : 'Menu';
    }
    var rm = $('[data-rail-menu]');
    if (rm) { rm.setAttribute('aria-label', open ? 'Close menu' : 'Open menu'); rm.setAttribute('aria-expanded', open ? 'true' : 'false'); }
    if (lenis) { open ? lenis.stop() : lenis.start(); }
    else doc.body.style.overflow = open ? 'hidden' : '';
  }
  if (menuBtn) {
    menuBtn.addEventListener('click', function () { setMenu(!root.classList.contains('menu-open')); });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && root.classList.contains('menu-open')) { setMenu(false); menuBtn.focus(); }
    });
    window.matchMedia('(min-width: 901px)').addEventListener('change', function (m) { if (m.matches) setMenu(false); });
  }

  /* ------------------------------------------------------------------ *
   *  Header state + reading progress
   * ------------------------------------------------------------------ */
  var header = $('.site-header');
  var hero = $('[data-hero]');
  var bar = $('.scrollbar');
  var lastY = 0;
  function onScroll(y) {
    var dir = y > lastY ? 1 : -1;
    if (header) {
      var overHero = hero && y < hero.offsetHeight - 90;
      header.classList.toggle('has-bg', y > 40 && !overHero);
      header.classList.toggle('in-hero', !!overHero);
      header.classList.toggle('is-over', !!overHero && window.innerWidth <= 900);
      header.classList.toggle('is-hidden', dir > 0 && y > 500 && !root.classList.contains('menu-open'));
    }
    if (bar) {
      var max = doc.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = 'scaleX(' + (max > 0 ? Math.min(1, y / max) : 0) + ')';
    }
    lastY = y;
  }
  onScroll(window.scrollY || 0);
  if (header && hero) { header.classList.add('in-hero'); if (window.innerWidth <= 900) header.classList.add('is-over'); }

  /* ------------------------------------------------------------------ *
   *  Filters, view toggle (projects page)
   * ------------------------------------------------------------------ */
  var viewRoot = $('[data-viewroot]');
  if (viewRoot) {
    $$('[data-view-btn]').forEach(function (b) {
      b.addEventListener('click', function () {
        viewRoot.setAttribute('data-view', b.getAttribute('data-view-btn'));
        $$('[data-view-btn]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        if (motion) {
          var items = $$(viewRoot.getAttribute('data-view') === 'grid' ? '[data-card]' : '[data-row]', viewRoot).filter(function (e) { return !e.hidden; });
          G.fromTo(items, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: .9, stagger: .07, ease: 'expo.out', clearProps: 'all' });
          ST.refresh();
        }
      });
    });
  }
  var filterRoot = $('[data-filters]');
  if (filterRoot) {
    var cards = $$('[data-card]'), rows = $$('[data-row]');
    var catBtns = $$('[data-cat]', filterRoot);
    var yearSel = $('[data-year]', filterRoot);
    var empty = $('[data-empty]');
    var state = { cat: 'all', year: 'all' };
    var match = function (el) {
      var okCat = state.cat === 'all' || el.getAttribute('data-category') === state.cat;
      var okYear = state.year === 'all' || (el.getAttribute('data-years') || '').split(',').indexOf(state.year) !== -1;
      return okCat && okYear;
    };
    var gridEl = cards.length ? cards[0].parentNode : null, lockH = 0;
    var apply = function (first) {
      var n = 0, shown = [];
      var isAll = state.cat === 'all' && state.year === 'all';
      if (gridEl && isAll) gridEl.style.minHeight = '';
      cards.forEach(function (c) {
        var ok = match(c); c.hidden = !ok;
        if (ok) { c.setAttribute('data-slot', String(n % 3)); c.setAttribute('data-zig', String(n % 2)); n++; shown.push(c); }
      });
      rows.forEach(function (r) { r.hidden = !match(r); });
      if (empty) empty.hidden = n !== 0;
      if (motion && first !== true) {
        G.fromTo(shown.concat(rows.filter(function (r) { return !r.hidden; })), { opacity: 0, y: 0 }, { opacity: 1, y: 0, duration: .5, stagger: .05, ease: 'power2.out', overwrite: true });
      }
      if (motion) ST.refresh();
      if (gridEl) { if (isAll) lockH = gridEl.offsetHeight; else if (lockH) gridEl.style.minHeight = lockH + 'px'; }
    };
    apply(true);
    window.addEventListener('resize', function () { var s0 = { c: state.cat, y: state.year }; state.cat = 'all'; state.year = 'all'; if (gridEl) gridEl.style.minHeight = ''; lockH = gridEl ? gridEl.offsetHeight : 0; state.cat = s0.c; state.year = s0.y; if (gridEl && lockH && !(s0.c === 'all' && s0.y === 'all')) gridEl.style.minHeight = lockH + 'px'; });
    catBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        state.cat = b.getAttribute('data-cat');
        catBtns.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        apply();
      });
    });
    if (yearSel) yearSel.addEventListener('change', function () { state.year = yearSel.value; apply(); });
  }

  /* ------------------------------------------------------------------ *
   *  Lightbox
   * ------------------------------------------------------------------ */
  var triggers = $$('[data-lb]');
  if (triggers.length) {
    var lb = doc.createElement('div');
    lb.className = 'lb';
    lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', 'Image viewer');
    lb.innerHTML =
      '<div class="lb__top"><span class="lb__count" aria-live="polite"></span><button type="button" class="lb__close">Close</button></div>' +
      '<div class="lb__stage"><img alt=""></div>' +
      '<div class="lb__cap"><span class="lb__text"></span><div class="lb__nav">' +
      '<button type="button" class="lb__prev" aria-label="Previous image"><svg width="18" height="12" viewBox="0 0 18 12" fill="none" stroke="currentColor"><path d="M17 6H1M6 1L1 6l5 5"/></svg></button>' +
      '<button type="button" class="lb__next" aria-label="Next image"><svg width="18" height="12" viewBox="0 0 18 12" fill="none" stroke="currentColor"><path d="M1 6h16M12 1l5 5-5 5"/></svg></button></div></div>';
    doc.body.appendChild(lb);
    var lbImg = $('img', lb), lbCount = $('.lb__count', lb), lbText = $('.lb__text', lb);
    var idx = 0, opener = null;
    var load = function (i, animate) {
      idx = (i + triggers.length) % triggers.length;
      var t = triggers[idx];
      lbImg.src = t.getAttribute('data-lb');
      lbImg.alt = t.getAttribute('data-alt') || '';
      lbText.textContent = t.getAttribute('data-alt') || '';
      lbCount.textContent = 'Fig. ' + pad2(idx + 1) + ' / ' + pad2(triggers.length);
      if (motion && animate) G.fromTo(lbImg, { opacity: 0, scale: .97 }, { opacity: 1, scale: 1, duration: .7, ease: 'expo.out' });
    };
    var openLb = function (i) {
      opener = doc.activeElement; load(i, true);
      lb.classList.add('is-open');
      if (lenis) lenis.stop(); else root.style.overflow = 'hidden';
      if (motion) G.fromTo(lb, { opacity: 0 }, { opacity: 1, duration: .4 });
      $('.lb__close', lb).focus();
    };
    var closeLb = function () {
      lb.classList.remove('is-open'); lbImg.removeAttribute('src');
      if (lenis) lenis.start(); else root.style.overflow = '';
      if (opener && opener.focus) opener.focus();
    };
    triggers.forEach(function (t, i) {
      t.addEventListener('click', function () { openLb(i); });
      if (t.tagName !== 'BUTTON') t.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLb(i); } });
    });
    $('.lb__close', lb).addEventListener('click', closeLb);
    $('.lb__prev', lb).addEventListener('click', function () { load(idx - 1, true); });
    $('.lb__next', lb).addEventListener('click', function () { load(idx + 1, true); });
    lb.addEventListener('click', function (e) { if (e.target.classList.contains('lb__stage')) closeLb(); });
    doc.addEventListener('keydown', function (e) {
      if (!lb.classList.contains('is-open')) return;
      if (e.key === 'Escape') closeLb();
      else if (e.key === 'ArrowLeft') load(idx - 1, true);
      else if (e.key === 'ArrowRight') load(idx + 1, true);
      else if (e.key === 'Tab') {
        var f = $$('button', lb), first = f[0], last = f[f.length - 1];
        if (e.shiftKey && doc.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && doc.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
  }

  /* ------------------------------------------------------------------ *
   *  Share
   * ------------------------------------------------------------------ */
  var share = $('[data-share]');
  if (share) {
    var out = $('[data-share-out]');
    share.addEventListener('click', function () {
      if (navigator.share) navigator.share({ title: doc.title, url: location.href }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(function () {
        if (out) { out.textContent = 'Link copied'; setTimeout(function () { out.textContent = ''; }, 2400); }
      });
    });
  }

  /* ------------------------------------------------------------------ *
   *  Contact form
   * ------------------------------------------------------------------ */
  var form = doc.getElementById('contact-form');
  if (form) {
    var status = doc.getElementById('form-status'), formLoaded = Date.now();
    var submit = $('button[type="submit"]', form);
    var rules = {
      name: function (v) { v = v.trim(); if (v.length < 2) return 'Please enter your name.'; return /(https?:|www\.|@|[<>]|\.[a-z]{2,}\/)/i.test(v) ? 'Please enter your name only, without links or email addresses.' : ''; },
      email: function (v) {
        v = v.trim();
        return /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,}$/.test(v) && v.indexOf('..') < 0 && v.length <= 120 ? '' : 'Please enter a valid email address, like name@example.com.';
      },
      phone: function (v) {
        v = v.trim();
        if (!v) return '';
        return /^[0-9\s\-]+$/.test(v) && v.replace(/\D/g, '').length === 10 ? '' : 'Please enter a 10-digit mobile number, for example 98765 43210.';
      },
      message: function (v) { return v.trim().length >= 10 ? '' : 'Please tell us a little about your project (at least 10 characters).'; }
    };
    var check = function (name) {
      var field = form.elements[name], wrap = field.closest('.field');
      var msg = rules[name](field.value);
      wrap.classList.toggle('has-error', !!msg);
      $('.err', wrap).textContent = msg;
      field.setAttribute('aria-invalid', msg ? 'true' : 'false');
      return !msg;
    };
    Object.keys(rules).forEach(function (n) { form.elements[n].addEventListener('blur', function () { check(n); }); });
    form.elements.phone.addEventListener('input', function () {
      var c = this.value.replace(/[^0-9\s\-]/g, '');
      if (c !== this.value) this.value = c;
      if (this.closest('.field').classList.contains('has-error')) check('phone');
    });
    form.elements.email.addEventListener('input', function () { if (this.closest('.field').classList.contains('has-error')) check('email'); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      status.className = 'form-status'; status.textContent = '';
      var ok = true;
      Object.keys(rules).forEach(function (n) { if (!check(n)) ok = false; });
      if (!ok) { var bad = $('.has-error input, .has-error textarea', form); if (bad) bad.focus(); return; }
      var payload = {
        name: form.elements.name.value.trim(), email: form.elements.email.value.trim(),
        phone: form.elements.phone.value.trim(), projectType: form.elements.projectType.value,
        message: form.elements.message.value.trim(), website: form.elements.website.value,
        ms: Date.now() - formLoaded
      };
      var endpoint = (form.getAttribute('data-api') || '') + '/api/contact';
      var showMail = function (lead) {
        // No backend reachable (for example the static GitHub Pages copy): hand the message to the visitor's mail app.
        var to = form.getAttribute('data-mailto') || '';
        var href = 'mailto:' + to + '?subject=' + encodeURIComponent('Website enquiry: ' + (payload.projectType || 'General')) +
          '&body=' + encodeURIComponent(payload.message + '\n\n' + payload.name + (payload.phone ? '\n' + payload.phone : '') + '\n' + payload.email);
        status.className = 'form-status bad'; status.textContent = lead + ' ';
        var a = doc.createElement('a'); a.href = href; a.textContent = 'Send it from your email app instead';
        status.appendChild(a);
      };
      submit.disabled = true;
      var label = $('span', submit), original = label.textContent;
      label.textContent = 'Sending';
      var post = function (url) { return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); };
      var thanks = function (delivered) {
        status.className = 'form-status ok';
        status.textContent = delivered === false
          ? 'Thank you. Your message has been received and we will get back to you shortly.'
          : 'Thank you. Your message has been sent and we will get back to you shortly.';
        form.reset();
      };
      // Web3Forms (public access key): used when our own mail route is not configured or not reachable.
      var w3fKey = form.getAttribute('data-w3f') || '';
      var viaWeb3 = function () {
        if (!w3fKey || payload.website) return Promise.resolve(false);
        return fetch('https://api.web3forms.com/submit', {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({
            access_key: w3fKey, subject: 'Website enquiry: ' + (payload.projectType || 'General'), from_name: 'RKAAYStudio website',
            name: payload.name, email: payload.email, phone: payload.phone || '-', project_type: payload.projectType || '-', message: payload.message
          })
        }).then(function (r) { return r.json(); }).then(function (j) { return !!(j && j.success); }).catch(function () { return false; });
      };
      // 1) our own backend (Node, then the PHP endpoint); 2) Web3Forms; 3) the visitor's mail app.
      post(endpoint).then(function (r) { return (r.status === 404 || r.status === 405) ? post(endpoint + '.php') : r; })
        .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) { return { status: r.status, ok: r.ok, body: j }; }); })
        .catch(function () { return { status: 0, ok: false, body: null }; })
        .then(function (res) {
          if (res.ok && res.body && res.body.ok && res.body.delivered !== false) { thanks(true); return; }
          if (res.status === 422 || (res.body && res.body.error && res.status === 400)) {
            status.className = 'form-status bad'; status.textContent = res.body.error; return;
          }
          return viaWeb3().then(function (sent) {
            if (sent) { thanks(true); }
            else if (res.ok && res.body && res.body.ok) { thanks(false); }
            else if (res.body && res.body.error && res.status !== 404 && res.status !== 405) { status.className = 'form-status bad'; status.textContent = res.body.error; }
            else { showMail(res.status ? 'The contact service is not available on this site.' : 'We could not reach the server.'); }
          });
        })
        .then(function () { submit.disabled = false; label.textContent = original; });
    });
  }

  var yr = $('[data-year-now]'); if (yr) yr.textContent = new Date().getFullYear();

  /* ------------------------------------------------------------------ *
   *  Hero slider (works with or without GSAP)
   * ------------------------------------------------------------------ */
  var heroApi = null;
  if (hero) {
    var slides = $$('.hero__slide', hero), segs = $$('.hero__segs button', hero);
    var label = $('[data-hero-title]', hero), count = $('[data-hero-count]', hero);
    var cur = 0, busy = false, prog = null, glHero = null;
    var setLabel = function (i) {
      label.textContent = slides[i].getAttribute('data-title');
      label.setAttribute('href', slides[i].getAttribute('data-href'));
      if (count) count.textContent = pad2(i + 1) + ' / ' + pad2(slides.length);
      segs.forEach(function (s, k) { s.setAttribute('aria-current', k === i ? 'true' : 'false'); });
    };
    var startProgress = function () {
      if (!motion) return;
      if (prog) prog.kill();
      segs.forEach(function (s, k) { G.set($('i', s), { scaleX: k < cur ? 1 : 0 }); });
      var img = $('img', slides[cur]);
      G.to(img, { scale: 1.02, duration: 8, ease: 'none', overwrite: 'auto' });
      prog = G.to($('i', segs[cur]), { scaleX: 1, duration: 6.5, ease: 'none', onComplete: function () { go((cur + 1) % slides.length); } });
    };
    var go = function (n) {
      if (busy || n === cur) return;
      busy = true;
      var from = slides[cur], to = slides[n];
      if (!motion) {
        from.classList.remove('is-active'); to.classList.add('is-active'); cur = n; setLabel(n); busy = false; return;
      }
      if (prog) prog.kill();
      if (glHero) {
        G.timeline()
          .to(label, { yPercent: -120, duration: .45, ease: 'power2.in', onComplete: function () { setLabel(n); } }, 0)
          .fromTo(label, { yPercent: 120 }, { yPercent: 0, duration: .7, ease: 'expo.out' }, .55);
        glHero.go(n, 1.7).then(function () { cur = n; busy = false; startProgress(); });
        return;
      }
      G.set(to, { zIndex: 2, clipPath: 'inset(0 0 0 100%)' });
      var tl = G.timeline({
        onComplete: function () {
          from.classList.remove('is-active'); G.set(from, { clearProps: 'all' }); G.set($('img', from), { clearProps: 'all' });
          to.classList.add('is-active'); G.set(to, { zIndex: 1, clipPath: 'inset(0 0 0 0%)' });
          cur = n; busy = false; startProgress();
        }
      });
      tl.to(to, { clipPath: 'inset(0 0 0 0%)', duration: 1.4, ease: 'expo.inOut' }, 0)
        .fromTo($('img', to), { scale: 1.4 }, { scale: 1.12, duration: 1.8, ease: 'expo.out' }, 0)
        .to($('img', from), { xPercent: -10, duration: 1.4, ease: 'expo.inOut' }, 0)
        .to(label, { yPercent: -120, duration: .45, ease: 'power2.in', onComplete: function () { setLabel(n); } }, 0)
        .fromTo(label, { yPercent: 120 }, { yPercent: 0, duration: .7, ease: 'expo.out' }, .55);
    };
    var step = function (d) { go((cur + d + slides.length) % slides.length); };
    var pr = $('[data-hero-prev]', hero), nx = $('[data-hero-next]', hero);
    if (pr) pr.addEventListener('click', function () { step(-1); });
    if (nx) nx.addEventListener('click', function () { step(1); });
    segs.forEach(function (s, k) { s.addEventListener('click', function () { go(k); }); });
    doc.addEventListener('visibilitychange', function () { if (prog) doc.hidden ? prog.pause() : prog.resume(); });
    setLabel(0);
    heroApi = {
      start: startProgress,
      attachGL: function () {
        if (!motion || !window.RKGL) return;
        var box = $('.hero__slides', hero);
        window.RKGL.hero(box, slides.map(function (s) { return s.getAttribute('data-gl'); })).then(function (api) {
          if (!api) return;
          glHero = api; hero.classList.add('gl-on');
          if (cur) api.go(cur, .01);
        });
      }
    };
  }

  /* ------------------------------------------------------------------ *
   *  WebGL widgets: 3D model viewers and the 3D studio mark
   * ------------------------------------------------------------------ */
  function initWidgets() {
    var GL = window.RKGL;
    $$('[data-viewer], [data-viewer-single]').forEach(function (v) {
      var stage = $('.viewer__stage', v);
      if (!GL) { v.classList.add('no-gl'); return; }
      var model = v.getAttribute('data-viewer-single') || v.getAttribute('data-initial');
      var api = null, wire = false;
      var wireBtn = $('[data-wire]', v);
      var tabs = $$('[data-model]', v);
      var start = function () {
        if (api) return;
        try { api = GL.viewer(stage, { model: model }); if (wire) api.setWire(true); }
        catch (e) { v.classList.add('no-gl'); }
      };
      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { start(); io.disconnect(); } }, { rootMargin: '250px' });
        io.observe(stage);
      } else start();
      if (wireBtn) wireBtn.addEventListener('click', function () {
        wire = !wire; wireBtn.setAttribute('aria-pressed', wire ? 'true' : 'false');
        if (api) api.setWire(wire);
      });
      tabs.forEach(function (t) {
        t.addEventListener('click', function () {
          tabs.forEach(function (x) { x.setAttribute('aria-pressed', x === t ? 'true' : 'false'); });
          model = t.getAttribute('data-model');
          if (api) api.show(model); else start();
          var tt = $('[data-vtitle]', v), nn = $('[data-vnote]', v), ll = $('[data-vlink]', v);
          if (tt) tt.textContent = t.getAttribute('data-title');
          if (nn) nn.textContent = t.getAttribute('data-note');
          if (ll) ll.setAttribute('href', t.getAttribute('data-href'));
          if (motion) G.fromTo([tt, nn], { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: .7, stagger: .06, ease: 'expo.out' });
        });
      });
    });
    $$('[data-mark]').forEach(function (m) {
      if (!GL) return;
      try { GL.mark(m, m.getAttribute('data-mark').split('|')); } catch (e) {}
    });
  }
  initWidgets();

  /* left rail: shows while the slides are on screen; counter follows the active slide */
  var slidesEl = $('[data-slides]');
  if (slidesEl && 'IntersectionObserver' in window) {
    var railN = $('[data-rail-n]'), railMenu = $('[data-rail-menu]');
    var edge = { rootMargin: '-48% 0px -48% 0px' };
    new IntersectionObserver(function (es) { root.classList.toggle('rail-on', es[0].isIntersecting && window.innerWidth > 900); }, edge).observe(slidesEl);
    $$('[data-slide]', slidesEl).forEach(function (sl) {
      new IntersectionObserver(function (es) { if (es[0].isIntersecting && railN) railN.textContent = sl.getAttribute('data-slide'); }, edge).observe(sl);
    });
    if (hero && railN && 'IntersectionObserver' in window) new IntersectionObserver(function (es) { if (es[0].isIntersecting) railN.textContent = '00'; }, edge).observe(hero);
    if (railMenu && menuBtn) railMenu.addEventListener('click', function () { menuBtn.click(); });
  }

  /* selected projects: list and images highlight each other */
  $$('[data-stack]').forEach(function (root) {
    var figs = $$('.stack__fig', root), items = $$('[data-plist] li', root);
    var set = function (i) {
      root.classList.toggle('has-active', i !== null);
      figs.forEach(function (f) { f.classList.toggle('is-on', f.getAttribute('data-fig') === i); });
      items.forEach(function (l) { l.classList.toggle('is-on', l.getAttribute('data-fig') === i); });
    };
    items.forEach(function (l) {
      var i = l.getAttribute('data-fig');
      l.addEventListener('mouseenter', function () { set(i); });
      l.addEventListener('focusin', function () { set(i); });
    });
    figs.forEach(function (f) { var i = f.getAttribute('data-fig'); f.addEventListener('mouseenter', function () { set(i); }); });
    root.addEventListener('mouseleave', function () { set(null); });
    root.addEventListener('focusout', function () { set(null); });
  });

  if (!motion) {
    // static fallback: stop here, everything is already visible
    return;
  }

  /* ------------------------------------------------------------------ *
   *  Smooth scroll
   * ------------------------------------------------------------------ */
  lenis = new window.Lenis({ duration: 1.15, easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); } });
  var velocity = 0;
  lenis.on('scroll', function (e) { ST.update(); velocity = e.velocity; onScroll(e.scroll); });
  G.ticker.add(function (t) { lenis.raf(t * 1000); });
  G.ticker.lagSmoothing(0);

  /* ------------------------------------------------------------------ *
   *  Cursor
   * ------------------------------------------------------------------ */
  if (root.classList.contains('has-cursor') && $('.cursor') && $('.cursor-label') && $('.cursor-trail') && $('.cursor-halo')) {
    var cursor = $('.cursor'), dot = $('.cursor-dot'), halo = $('.cursor-halo'), lens = $('.cursor-label'), viewEl = $('span', lens), trail = $('.cursor-trail'), tctx = trail && trail.getContext('2d'), pts = [];
    var sizeTrail = function () { trail.width = window.innerWidth; trail.height = window.innerHeight; }; sizeTrail(); window.addEventListener('resize', sizeTrail);
    var cx = 0, cy = 0, dx = 0, dy = 0, hx = 0, hy = 0, lx = 0, ly = 0, tx = 0, ty = 0, seen = false, ang = 0, stretch = 0;
    var all = [cursor, dot, halo, lens];
    var both = function (fn) { all.forEach(fn); };
    window.addEventListener('mousemove', function (e) {
      tx = e.clientX; ty = e.clientY;
      if (!seen) { cx = dx = hx = lx = tx; cy = dy = hy = ly = ty; seen = true; both(function (n) { n.classList.remove('is-hide'); }); }
    });
    doc.addEventListener('mouseleave', function () { both(function (n) { n.classList.add('is-hide'); }); });
    doc.addEventListener('mouseenter', function () { if (seen) both(function (n) { n.classList.remove('is-hide'); }); });
    window.addEventListener('mousedown', function (e) {
      both(function (n) { n.classList.add('is-down'); });
      var pl = doc.createElement('span'); pl.className = 'cursor-pulse'; pl.style.left = e.clientX + 'px'; pl.style.top = e.clientY + 'px'; doc.body.appendChild(pl);
      setTimeout(function () { pl.remove(); }, 950);
    });
    window.addEventListener('mouseup', function () { both(function (n) { n.classList.remove('is-down'); }); });
    var put = function (n, x, y) { n.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)'; };
    G.ticker.add(function () {
      var px = cx, py = cy;
      dx += (tx - dx) * .75; dy += (ty - dy) * .75;
      cx += (tx - cx) * .16; cy += (ty - cy) * .16;
      hx += (tx - hx) * .075; hy += (ty - hy) * .075;
      lx = cx; ly = cy;
      var vx = cx - px, vy = cy - py, sp = Math.sqrt(vx * vx + vy * vy);
      if (sp > .4) ang = Math.atan2(vy, vx);
      stretch += (Math.min(.42, sp * .028) - stretch) * .25;
      cursor.style.setProperty('--a', ang.toFixed(3) + 'rad');
      cursor.style.setProperty('--sx', (1 + stretch).toFixed(3));
      cursor.style.setProperty('--sy', (1 - stretch * .55).toFixed(3));
      put(dot, dx, dy); put(cursor, cx, cy); put(halo, hx, hy); put(lens, lx, ly);
      /* ink trail: a fine tapered line that fades behind the pointer */
      if (sp > .3) pts.push({ x: cx, y: cy }); else if (pts.length) pts.shift();
      if (pts.length > 26) pts.shift();
      tctx.clearRect(0, 0, trail.width, trail.height);
      if (pts.length > 2 && !cursor.classList.contains('is-hide')) {
        tctx.lineCap = 'round';
        for (var k = 1; k < pts.length; k++) {
          var f = k / pts.length;
          tctx.beginPath(); tctx.moveTo(pts[k - 1].x, pts[k - 1].y); tctx.lineTo(pts[k].x, pts[k].y);
          tctx.strokeStyle = 'rgba(255,255,255,' + (f * .55).toFixed(2) + ')'; tctx.lineWidth = f * 5 + 1.5; tctx.stroke();
          tctx.strokeStyle = 'rgba(10,10,10,' + (f * .8).toFixed(2) + ')'; tctx.lineWidth = f * 2.6; tctx.stroke();
        }
      }
    });
    doc.addEventListener('mouseover', function (e) {
      var v = e.target.closest('[data-cursor]');
      var link = !v && !!e.target.closest('a, button, input, select, textarea, label');
      if (v) viewEl.textContent = v.getAttribute('data-cursor');
      both(function (n) { n.classList.toggle('is-view', !!v); n.classList.toggle('is-link', link); });
    });
  }

  /* image columns drift at different speeds */
  if (window.innerWidth > 900) $$('[data-col]').forEach(function (col, i) {
    var amt = [-5, 6, -3][i % 3];
    G.fromTo(col, { yPercent: -amt }, { yPercent: amt, ease: 'none', scrollTrigger: { trigger: col.closest('.slide'), start: 'top bottom', end: 'bottom top', scrub: .8 } });
  });

  /* big headline drifts sideways as the section scrolls */
  $$('[data-marq]').forEach(function (m) {
    var tr = $('.marq__track', m);
    G.fromTo(tr, { x: 0 }, { x: function () { return -(tr.scrollWidth - m.clientWidth) * .72; }, ease: 'none', scrollTrigger: { trigger: m, start: 'top bottom', end: 'bottom top', scrub: .6, invalidateOnRefresh: true } });
  });

  /* the featured building: a real 3D model that turns on its own; the client render is the poster */
  $$('[data-clay]').forEach(function (el) {
    if (!window.RKGL || !window.RKGL.clay) return;
    var started = false;
    var go = function () { if (started) return; started = true; try { window.RKGL.clay(el); } catch (e) { el.classList.remove('is-live'); } };
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { go(); io.disconnect(); } }, { rootMargin: '200px' });
      io.observe(el);
    } else go();
  });

  /* image stage: the page's images are drawn in WebGL (bend on scroll, ripple on hover, preview on list rows) */
  if (motion && window.RKGL && window.RKGL.stage && root.classList.contains('has-cursor') !== undefined) {
    try {
      var stg = window.RKGL.stage({ images: $$('.pj-thumb__img img, .pj-item__img img'), previews: $$('[data-gl-preview]') });
      if (stg) { root.classList.add('gl-stage-on'); $$('[data-gl-preview]').forEach(function (r) { r.removeAttribute('data-preview'); }); }
    } catch (e) {}
  }

  /* magnetic buttons */
  $$('[data-magnetic]').forEach(function (el) {
    el.addEventListener('mousemove', function (e) {
      var r = el.getBoundingClientRect();
      G.to(el, { x: (e.clientX - r.left - r.width / 2) * .32, y: (e.clientY - r.top - r.height / 2) * .32, duration: .5, ease: 'power3.out' });
    });
    el.addEventListener('mouseleave', function () { G.to(el, { x: 0, y: 0, duration: 1, ease: 'elastic.out(1,.4)' }); });
  });

  /* ------------------------------------------------------------------ *
   *  Hover preview (index rows, services)
   * ------------------------------------------------------------------ */
  var prevRows = $$('[data-preview]');
  if (prevRows.length && root.classList.contains('has-cursor')) {
    var pv = doc.createElement('div'); pv.className = 'preview'; pv.setAttribute('aria-hidden', 'true');
    doc.body.appendChild(pv);
    var cache = {};
    var qx = G.quickTo(pv, 'x', { duration: .7, ease: 'power3' }), qy = G.quickTo(pv, 'y', { duration: .7, ease: 'power3' });
    prevRows.forEach(function (r) {
      var src = r.getAttribute('data-preview');
      r.addEventListener('mouseenter', function (e) {
        if (!cache[src]) { var im = new Image(); im.src = src; im.alt = ''; pv.appendChild(im); cache[src] = im; }
        $$('img', pv).forEach(function (i) { i.classList.toggle('is-on', i === cache[src]); });
        G.set(pv, { x: e.clientX + 40, y: e.clientY - pv.offsetHeight / 2 });
        pv.classList.add('is-on');
      });
      r.addEventListener('mousemove', function (e) {
        qx(Math.min(e.clientX + 40, window.innerWidth - pv.offsetWidth - 20));
        qy(Math.max(90, Math.min(e.clientY - pv.offsetHeight / 2, window.innerHeight - pv.offsetHeight - 20)));
      });
      r.addEventListener('mouseleave', function () { pv.classList.remove('is-on'); });
    });
  }

  /* ------------------------------------------------------------------ *
   *  Page transitions
   * ------------------------------------------------------------------ */
  var curtain = $('.curtain');
  var curtainT = $('.curtain__t', curtain), curtainS = $('.cu-mark', curtain);
  var cuCols = $$('.cu-cols i', curtain), cuMeta = $$('.cu-meta', curtain), cuLine = $('.cu-line i', curtain), cuCount = $('.cu-count b', curtain);
  function cuTitle(txt) {
    curtainT.textContent = '';
    String(txt).split(' ').forEach(function (word, wi, all) {
      var w = doc.createElement('span'); w.className = 'cw';
      word.split('').forEach(function (ch) { var s = doc.createElement('span'); s.className = 'ch'; s.textContent = ch; w.appendChild(s); });
      curtainT.appendChild(w);
      if (wi < all.length - 1) curtainT.appendChild(doc.createTextNode(' '));
    });
    return $$('.ch', curtainT);
  }
  var cuSt = $('.cu-status > span', curtain);
  function cuStatusRun(v, st) {
    var words = ['Site', 'Plan', 'Section', 'Elevation', 'Welcome'];
    var i = Math.min(words.length - 1, Math.floor(v / 21));
    if (i === st.i) return;
    st.i = i;
    G.timeline().to(cuSt, { yPercent: -110, opacity: 0, duration: .22, ease: 'power2.in', onComplete: function () { cuSt.textContent = words[i]; } })
      .fromTo(cuSt, { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: .45, ease: 'expo.out' });
  }
  var cuPath = $('.cu-curve path', curtain), cuRing = $('.cu-ring circle', curtain), cuRingS = $('.cu-ring', curtain), cuEye = $('.cu-eye', curtain), cuEyeL = $('.cu-eye i', curtain), cuEyeT = $('.cu-eye em', curtain);
  /* curved sheet: 'up' = black rises from the bottom with a bowed top edge; 'away' = black lifts off the top, its lower edge lagging in the middle */
  function cuCurve(mode, p) {
    var bow = 24 * Math.sin(Math.PI * p), y, d;
    if (mode === 'up') { y = 100 - 100 * p; d = 'M0 100V' + y.toFixed(2) + 'Q50 ' + (y - bow).toFixed(2) + ' 100 ' + y.toFixed(2) + 'V100Z'; }
    else { y = 100 - 100 * p; d = 'M0 0H100V' + y.toFixed(2) + 'Q50 ' + (y + bow).toFixed(2) + ' 0 ' + y.toFixed(2) + 'Z'; }
    if (cuPath) cuPath.setAttribute('d', d);
  }
  function cuReset() { G.set([curtain, cuCols, cuMeta, curtainT, curtainS, cuLine, cuCount.parentNode, $('.cu-line', curtain), cuRingS, cuEye, cuEyeL, cuEyeT], { clearProps: 'all' }); if (cuRing) G.set(cuRing, { clearProps: 'all' }); if (cuPath) cuPath.setAttribute('d', 'M0 0H100V100H0Z'); }
  doc.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    if (a.origin !== location.origin) return;
    if (a.pathname === location.pathname) { if (a.hash) return; e.preventDefault(); return; }
    e.preventDefault();
    var title = a.getAttribute('data-tr') || (a.textContent || '').replace(/\s+/g, ' ').trim().replace(/[\u2190\u2192]/g, '').trim() || 'RKAAYStudio';
    try { sessionStorage.setItem('rk-tr', title); } catch (er) {}
    setMenu(false);
    cuReset();
    var tch = cuTitle(title);
    var o = { v: 0 }, cp = { p: 0 };
    cuCurve('up', 0);
    cuEyeT.textContent = a.pathname.indexOf('/projects/') > -1 ? 'Project' : 'Entering';
    G.set(curtain, { visibility: 'visible' });
    G.set(tch, { yPercent: 118 });
    G.set([cuMeta, '.cu-count', '.cu-line'], { opacity: 0, y: 10 });
    G.set(curtainS, { opacity: 0, scale: .7 });
    G.set(cuRingS, { opacity: 1 });
    G.set(cuEye, { opacity: 1 }); G.set(cuEyeL, { scaleX: 0 }); G.set(cuEyeT, { opacity: 0, y: 8 });
    G.timeline({ onComplete: function () { location.href = a.href; } })
      .to(cp, { p: 1, duration: .95, ease: 'power3.inOut', onUpdate: function () { cuCurve('up', cp.p); } }, 0)
      .to([cuMeta, '.cu-count', '.cu-line'], { opacity: 1, y: 0, duration: .5, stagger: .05, ease: 'power2.out' }, .55)
      .to(curtainS, { opacity: 1, scale: 1, duration: .8, ease: 'expo.out' }, .6)
      .fromTo(cuRing, { strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 1.0, ease: 'power2.inOut' }, .6)
      .to(cuEyeL, { scaleX: 1, duration: .8, ease: 'expo.out' }, .7)
      .to(cuEyeT, { opacity: 1, y: 0, duration: .6, ease: 'power2.out' }, .8)
      .to(tch, { yPercent: 0, duration: 1.0, stagger: .04, ease: 'expo.out' }, .7)
      .fromTo(cuLine, { scaleX: 0 }, { scaleX: 1, duration: 1.0, ease: 'power2.inOut' }, .6)
      .to(o, { v: 100, duration: 1.0, ease: 'power2.inOut', onUpdate: function () { cuCount.textContent = String(Math.round(o.v)).padStart(3, '0'); } }, .6)
      .to({}, { duration: .15 });
  });
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) {
      cuReset(); root.classList.remove('tr-in');
      if (lenis) lenis.start();
    }
  });

  /* ------------------------------------------------------------------ *
   *  Scroll-driven animation
   * ------------------------------------------------------------------ */
  function initScroll() {
    // headline word reveals
    $$('[data-split]').forEach(function (el) {
      splitWords(el);
      var words = $$('.wi', el);
      G.set(words, { yPercent: 115 });
      var isHero = el.getAttribute('data-split') === 'hero';
      if (isHero) return;
      ST.create({ trigger: el, start: 'top 90%', once: true, onEnter: function () {
        whenReady(function () { G.to(words, { yPercent: 0, duration: 1.2, stagger: .055, ease: 'expo.out' }); });
      } });
    });

    // scrubbed paragraph
    $$('[data-scrub]').forEach(function (el) {
      splitWords(el);
      var words = $$('.wi', el);
      G.fromTo(words, { opacity: .14 }, { opacity: 1, stagger: .12, ease: 'none',
        scrollTrigger: { trigger: el, start: 'top 82%', end: 'bottom 52%', scrub: true } });
    });

    // fade-up blocks
    var batchDelay = 0;
    $$('.reveal').forEach(function (el) {
      ST.create({ trigger: el, start: 'top 92%', once: true, onEnter: function () {
        var d = parseFloat(el.getAttribute('data-delay') || 0);
        whenReady(function () { G.to(el, { opacity: 1, y: 0, duration: 1.2, delay: d, ease: 'expo.out' }); });
      } });
    });

    // image wipe reveals
    $$('.clip').forEach(function (el) {
      ST.create({ trigger: el, start: 'top 90%', once: true, onEnter: function () {
        whenReady(function () { G.to(el, { clipPath: 'inset(0% 0 0 0)', duration: 1.5, ease: 'expo.inOut' }); });
      } });
    });

    // parallax images
    $$('.px').forEach(function (box) {
      var im = $('img', box); if (!im) return;
      G.fromTo(im, { yPercent: -7, scale: 1.16 }, { yPercent: 7, scale: 1.16, ease: 'none',
        scrollTrigger: { trigger: box, start: 'top bottom', end: 'bottom top', scrub: true } });
    });

    // counters
    $$('[data-count]').forEach(function (el) {
      var end = parseFloat(el.getAttribute('data-count')), o = { v: 0 };
      ST.create({ trigger: el, start: 'top 90%', once: true, onEnter: function () {
        G.to(o, { v: end, duration: 1.8, ease: 'power3.out', onUpdate: function () { el.textContent = Math.round(o.v); } });
      } });
    });

    // footer wordmark
    var big = $('.footer-big');
    if (big) {
      G.set(big, { yPercent: 40, opacity: 0 });
      ST.create({ trigger: big, start: 'top 98%', once: true, onEnter: function () { G.to(big, { yPercent: 0, opacity: 1, duration: 1.6, ease: 'expo.out' }); } });
    }

    // marquee
    $$('.marquee').forEach(function (m) {
      var track = $('.marquee__track', m);
      var tw = G.to(track, { xPercent: -50, repeat: -1, duration: 36, ease: 'none' });
      G.ticker.add(function () {
        var target = 1 + Math.min(Math.abs(velocity), 30) * .45;
        tw.timeScale(tw.timeScale() + (target - tw.timeScale()) * .08);
      });
    });

    // home hero scroll-out
    if (hero) {
      G.to('.hero__media', { scale: 1.06, ease: 'none', transformOrigin: '50% 50%', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
      G.to('.hero__panel', { yPercent: -6, opacity: .2, ease: 'none', scrollTrigger: { trigger: hero, start: '30% top', end: 'bottom top', scrub: true } });
    }

    // project hero: opens from an inset frame to full bleed
    var ph = $('.p-hero');
    if (ph) {
      G.fromTo(ph, { clipPath: 'inset(0 8% 0 8%)' }, { clipPath: 'inset(0 0% 0 0%)', ease: 'none',
        scrollTrigger: { trigger: ph, start: 'top 92%', end: 'top 12%', scrub: true } });
      G.fromTo($('img', ph), { yPercent: -6, scale: 1.12 }, { yPercent: 6, scale: 1.12, ease: 'none',
        scrollTrigger: { trigger: ph, start: 'top bottom', end: 'bottom top', scrub: true } });
    }

    // next-project panel
    var nxt = $('.nextp img');
    if (nxt) G.fromTo(nxt, { yPercent: -8 }, { yPercent: 8, ease: 'none', scrollTrigger: { trigger: '.nextp', start: 'top bottom', end: 'bottom bottom', scrub: true } });

    // horizontal rail
    var mm = G.matchMedia();
    mm.add('(min-width: 900px)', function () {
      var rail = $('[data-rail]'); if (!rail) return;
      var track = $('.rail__track', rail), vp = $('.rail__viewport', rail), fill = $('.rail__progress i', rail);
      var dist = function () { return Math.max(0, track.scrollWidth - vp.clientWidth); };
      var tween = G.to(track, { x: function () { return -dist(); }, ease: 'none',
        scrollTrigger: { trigger: rail, start: 'top top', end: function () { return '+=' + dist(); }, pin: true, scrub: .7, invalidateOnRefresh: true, anticipatePin: 1,
          onUpdate: function (self) { fill.style.transform = 'scaleX(' + self.progress + ')'; } } });
      $$('.rail__media img', rail).forEach(function (im) {
        G.fromTo(im, { xPercent: -5 }, { xPercent: 5, ease: 'none',
          scrollTrigger: { trigger: im.closest('.rail__panel'), containerAnimation: tween, start: 'left right', end: 'right left', scrub: true } });
      });
    });
  }
  initScroll();

  /* ------------------------------------------------------------------ *
   *  Entrance: preloader (home, once per session) or page curtain
   * ------------------------------------------------------------------ */
  function playIntro() {
    setReady();
    if (header) G.fromTo(header, { yPercent: -100 }, { yPercent: 0, duration: 1.1, ease: 'expo.out', clearProps: 'transform' });
    if (hero) {
      var words = $$('.hero__title .wi', hero);
      G.to(words, { yPercent: 0, duration: 1.4, stagger: .06, ease: 'expo.out', delay: .1 });
      G.fromTo('.hero__kicker', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 1, delay: .3, ease: 'expo.out' });
      G.fromTo('.hero__menu .hm-in', { yPercent: 112 }, { yPercent: 0, duration: 1.3, stagger: .09, ease: 'expo.out', delay: .35, onComplete: function () { hero.classList.add('hero-in'); G.set('.hero__menu .hm-in', { clearProps: 'transform' }); } });
      G.fromTo('.hero__foot', { opacity: 0 }, { opacity: 1, duration: 1.2, delay: 1, ease: 'power2.out' });
      G.fromTo('.hero__slides', { clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0 0 0 0%)', duration: 1.6, ease: 'expo.inOut', delay: .15, onComplete: function () { hero.classList.add('hero-in'); G.set('.hero__slides', { clearProps: 'clipPath' }); } });
      G.fromTo($('img', $('.hero__slide.is-active', hero)), { scale: 1.34 }, { scale: 1.12, duration: 2.4, ease: 'expo.out', delay: .15 });
      G.fromTo('.hero__bar, .hero__marks span, .hero__scroll', { opacity: 0 }, { opacity: 1, duration: 1.2, delay: 1, ease: 'power2.out', clearProps: 'opacity' });
      if (heroApi) { heroApi.start(); heroApi.attachGL(); }
    }
  }

  var pre = $('.preloader');
  if (root.classList.contains('pre') && pre) {
    var cnt = $('.preloader__count', pre), mk = $$('.preloader__mark path', pre), o = { v: 0 };
    var cols = $$('.pl-cols i', pre), ringA = $('.pl-ring__a', pre), ringB = $('.pl-ring__b', pre);
    var wordIn = $$('.pl-mask > *', pre), tks = $$('.pl-tick', pre), metas = $$('.pl-meta', pre);
    mk.forEach(function (p) { var l = p.getTotalLength(); G.set(p, { strokeDasharray: l, strokeDashoffset: l }); });
    var lA = ringA.getTotalLength(), lB = ringB.getTotalLength();
    G.set(ringA, { strokeDasharray: lA, strokeDashoffset: lA });
    G.set(ringB, { strokeDasharray: '2 7' });
    G.set(wordIn, { yPercent: 115 });
    G.set('.pl-desc span', { opacity: 0, y: 12, letterSpacing: '.6em' });
    G.set(tks, { scale: 0, opacity: 0 }); G.set(metas, { opacity: 0, y: 8 });
    G.set('.pl-grid', { clipPath: 'circle(0% at 50% 50%)' });
    G.set('.pl-bar i', { scaleX: 0 }); G.set('.pl-count', { opacity: 0, y: 24 });
    G.set('.pl-emblem', { scale: .86, opacity: 0 });
    try { sessionStorage.setItem('rk-pre', '1'); } catch (er) {}
    lenis.stop();
    var tl = G.timeline({ onComplete: function () { root.classList.remove('pre'); G.set(pre, { clearProps: 'all' }); G.set(cols, { clearProps: 'all' }); lenis.start(); } });
    G.to('.pl-ring', { rotation: 360, duration: 14, ease: 'none', repeat: -1, transformOrigin: '50% 50%' });
    tl.to('.pl-grid', { clipPath: 'circle(80% at 50% 50%)', duration: 2.4, ease: 'expo.out' }, 0)
      .to('.pl-emblem', { scale: 1, opacity: 1, duration: 1.4, ease: 'expo.out' }, .1)
      .to(ringA, { strokeDashoffset: 0, duration: 2.1, ease: 'power2.inOut' }, .2)
      .to(mk, { strokeDashoffset: 0, duration: 1.7, stagger: .12, ease: 'power2.inOut' }, .35)
      .to(tks, { scale: 1, opacity: 1, duration: .8, stagger: .08, ease: 'back.out(2)' }, .3)
      .to(metas, { opacity: 1, y: 0, duration: .9, stagger: .1, ease: 'expo.out' }, .6)
      .to(wordIn, { yPercent: 0, duration: 1.3, stagger: .14, ease: 'expo.out' }, .75)
      .to('.pl-desc span', { opacity: 1, y: 0, letterSpacing: '.28em', duration: 1.6, ease: 'expo.out' }, 1.0)
      .to('.pl-count', { opacity: 1, y: 0, duration: .9, ease: 'expo.out' }, .5)
      .to(o, { v: 100, duration: 2.4, ease: 'power2.inOut', onUpdate: function () { cnt.textContent = Math.round(o.v) >= 100 ? '100' : pad2(Math.round(o.v)); } }, .3)
      .to('.pl-bar i', { scaleX: 1, duration: 2.4, ease: 'power2.inOut' }, .3)
      .to(mk, { fill: '#0a0a0a', stroke: '#0a0a0a', duration: .6, ease: 'power2.out' }, 2.0)
      .to('.pl-emblem', { scale: 1.08, duration: .9, ease: 'power2.inOut' }, 2.2)
      .to('.pl-center, .pl-tick, .pl-meta, .pl-count, .pl-bar, .pl-grid', { opacity: 0, y: -26, duration: .7, ease: 'power3.in', stagger: .03 }, 2.85)
      .to(cols, { yPercent: -101, duration: 1.15, stagger: { each: .09, from: 'start' }, ease: 'expo.inOut' }, 3.3)
      .add(playIntro, 3.75);
  } else if (root.classList.contains('arrive') && root.classList.contains('ld-draft') && $('.dl')) {
    /* Loader v4: drafting sheet. A pavilion elevation draws itself on the horizon, the horizon opens, the sheet parts. */
    try { sessionStorage.setItem('rk-pre', '1'); } catch (er) {}
    var dl = $('.dl'), dlT = $('.dl__bg--t', dl), dlB = $('.dl__bg--b', dl), dlHz = $('.dl__hz', dl);
    var dlArt = $$('.dl-d path, .dl-d circle', dl), dlDim = $$('.dl-m path', dl), dlTxt = $$('.dl-m text', dl);
    var dlMeta = $$('.dl__meta', dl), dlCnt = $('.dl__count b', dl), dlCntW = $('.dl__count', dl), dlSt = $('.dl__status', dl), dlStS = $('.dl__status > span', dl), dlName = $('.dl__name', dl);
    dlName.textContent = '';
    'RKAAYStudio'.split('').forEach(function (c) { var q = doc.createElement('span'); q.className = 'ch'; q.textContent = c; dlName.appendChild(q); });
    var dlCh = $$('.ch', dlName), od = { v: 0 }, dst = { i: -1 };
    var dlWords = ['Site', 'Plan', 'Section', 'Elevation', 'Welcome'];
    function dlWord(v) {
      var i = Math.min(dlWords.length - 1, Math.floor(v / 21));
      if (i === dst.i) return; dst.i = i;
      G.timeline().to(dlStS, { yPercent: -110, opacity: 0, duration: .2, ease: 'power2.in', onComplete: function () { dlStS.textContent = dlWords[i]; } })
        .fromTo(dlStS, { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, duration: .4, ease: 'expo.out' });
    }
    G.set(dlHz, { scaleX: 0 });
    G.set(dlCh, { yPercent: 120 });
    G.set([dlMeta, dlCntW, dlSt], { opacity: 0, y: 12 });
    lenis.stop();
    G.timeline({ onComplete: function () { root.classList.remove('tr-in', 'arrive', 'ld-draft'); G.set(dl, { display: 'none' }); lenis.start(); } })
      .to(dlHz, { scaleX: 1, duration: 1.1, ease: 'expo.inOut' }, 0)
      .to(dlMeta, { opacity: 1, y: 0, duration: .6, stagger: .08, ease: 'power2.out' }, .35)
      .to([dlCntW, dlSt], { opacity: 1, y: 0, duration: .6, stagger: .08, ease: 'power2.out' }, .4)
      .to(dlArt, { strokeDashoffset: 0, duration: 1.3, stagger: { each: .07, from: 'start' }, ease: 'power2.inOut' }, .55)
      .to(dlDim, { strokeDashoffset: 0, duration: .9, stagger: .12, ease: 'power2.inOut' }, 2.0)
      .to(dlTxt, { opacity: 1, duration: .6, stagger: .08, ease: 'power2.out' }, 2.35)
      .to(dlCh, { yPercent: 0, duration: .95, stagger: .045, ease: 'expo.out' }, 1.6)
      .to(od, { v: 100, duration: 3.0, ease: 'power2.inOut', onUpdate: function () { dlCnt.textContent = String(Math.round(od.v)).padStart(3, '0'); dlWord(od.v); } }, .4)
      .to([dlMeta, dlCntW, dlSt, dlName], { opacity: 0, y: -16, duration: .5, ease: 'power2.in', stagger: .03 }, 3.55)
      .to('.dl__art', { opacity: 0, duration: .5, ease: 'power2.in' }, 3.6)
      .to(dlHz, { scaleX: 0, duration: .55, ease: 'expo.in' }, 3.95)
      .to(dlT, { yPercent: -101, duration: 1.1, ease: 'expo.inOut' }, 4.1)
      .to(dlB, { yPercent: 101, duration: 1.1, ease: 'expo.inOut' }, 4.1)
      .add(playIntro, 4.5);
  } else if (root.classList.contains('arrive') && curtain) {
    try { sessionStorage.setItem('rk-pre', '1'); } catch (er) {}
    var oa = { v: 0 }, ast = { i: -1 };
    var ach = cuTitle('RKAAYStudio');
    cuCount.textContent = '000';
    cuSt.textContent = '';
    G.set(cuLine, { scaleX: 0 }); G.set(ach, { yPercent: 115 });
    G.set(curtainS, { opacity: 0, scale: .7, clipPath: 'inset(100% 0 0 0)' });
    G.set([cuMeta, '.cu-count', '.cu-line'], { opacity: 0, y: 10 });
    lenis.stop();
    G.timeline({ onComplete: function () { root.classList.remove('tr-in', 'arrive'); cuReset(); lenis.start(); } })
      .to(curtainS, { opacity: 1, scale: 1, clipPath: 'inset(0% 0 0 0)', duration: 1.3, ease: 'expo.out' }, .15)
      .to([cuMeta, '.cu-count', '.cu-line'], { opacity: 1, y: 0, duration: .6, stagger: .06, ease: 'power2.out' }, .3)
      .to(ach, { yPercent: 0, duration: 1.15, stagger: .05, ease: 'expo.out' }, .35)
      .to(cuLine, { scaleX: 1, duration: 2.4, ease: 'power2.inOut' }, .4)
      .to(oa, { v: 100, duration: 2.4, ease: 'power2.inOut', onUpdate: function () { cuCount.textContent = String(Math.round(oa.v)).padStart(3, '0'); cuStatusRun(oa.v, ast); } }, .4)
      .to(curtainS, { scale: 1.12, duration: 1.4, ease: 'sine.inOut', yoyo: true, repeat: 1 }, .9)
      .to(ach, { yPercent: -115, duration: .6, stagger: { each: .03, from: 'center' }, ease: 'power3.in' }, 2.95)
      .to([curtainS, cuMeta, '.cu-count', '.cu-line', '.cu-status'], { opacity: 0, y: -18, duration: .45, ease: 'power2.in', stagger: .03 }, 2.9)
      .to(cuCols, { yPercent: -101, duration: 1.05, stagger: { each: .08, from: 'center' }, ease: 'expo.inOut' }, 3.25)
      .add(playIntro, 3.8);
  } else if (root.classList.contains('tr-in') && curtain) {
    var t = ''; try { t = sessionStorage.getItem('rk-tr') || ''; sessionStorage.removeItem('rk-tr'); } catch (er) {}
    var ich = cuTitle(t), ci = { p: 0 };
    cuCount.textContent = '100';
    cuCurve('away', 0);
    G.set(cuLine, { scaleX: 1 });
    G.set(cuRing, { strokeDashoffset: 0 });
    cuEyeT.textContent = 'Entering';
    G.timeline({ onComplete: function () { root.classList.remove('tr-in'); cuReset(); } })
      .to(ich, { yPercent: -118, duration: .55, stagger: .025, ease: 'power3.in' }, .1)
      .to([curtainS, cuRingS, cuEye, cuMeta, '.cu-count', '.cu-line'], { opacity: 0, y: -18, duration: .45, ease: 'power2.in', stagger: .03 }, .08)
      .to(ci, { p: 1, duration: 1.05, ease: 'power3.inOut', onUpdate: function () { cuCurve('away', ci.p); } }, .45)
      .add(playIntro, .95);
  } else {
    playIntro();
  }

  window.addEventListener('load', function () { ST.refresh(); });
})();


/* contact: load the live map only on request */
(function () {
  var box = document.querySelector('.map[data-map]');
  var btn = box && box.querySelector('.map__load');
  if (!btn) return;
  btn.addEventListener('click', function () {
    var f = document.createElement('iframe');
    f.title = 'Map showing the studio location in Guwahati';
    f.src = box.getAttribute('data-map');
    f.referrerPolicy = 'no-referrer-when-downgrade';
    box.classList.add('is-live');
    box.appendChild(f);
  });
})();

/* home services: live counter follows the row in view */
(function () {
  var box = document.querySelector('.mn-count[data-live]');
  var rows = document.querySelectorAll('.mn-list .mn-row');
  if (!box || !rows.length) return;
  var cols = box.querySelectorAll('.mn-count__d');
  var cur = -1, fired = false;
  function show(n, instant) {
    if (n === cur) return;
    cur = n;
    var t = String(n).padStart(2, '0');
    [0, 1].forEach(function (c) {
      var d = +t.charAt(c), col = cols[c].firstElementChild, h = col.firstElementChild.offsetHeight;
      var y = -d * h;
      if (window.gsap && !instant) gsap.to(col, { y: y, duration: .9, ease: 'expo.out', overwrite: true });
      else col.style.transform = 'translateY(' + y + 'px)';
    });
    rows.forEach(function (r, i) { r.classList.toggle('is-on', i + 1 === n); });
  }
  show(0, true);
  var total = rows.length;
  function pick() {
    var mid = window.innerHeight * .5, best = 0, bd = 1e9, r0 = rows[0].getBoundingClientRect(), rl = rows[total - 1].getBoundingClientRect();
    if (r0.top > window.innerHeight * .85 || rl.bottom < window.innerHeight * .15) return;
    rows.forEach(function (r, i) { var b = r.getBoundingClientRect(), d = Math.abs(b.top + b.height / 2 - mid); if (d < bd) { bd = d; best = i; } });
    show(best + 1);
  }
  window.addEventListener('scroll', pick, { passive: true });
  window.addEventListener('resize', function () { var c = cur; cur = -1; show(c, true); });
  rows.forEach(function (r, i) { r.addEventListener('mouseenter', function () { show(i + 1); }); });
  var io = new IntersectionObserver(function (e) { if (e[0].isIntersecting && !fired) { fired = true; show(1); } }, { threshold: .3 });
  io.observe(box);
})();

/* home: Selected projects, layout 1 (columns) / layout 2 (index) */
(function () {
  var root = document.querySelector('[data-sp]');
  if (!root) return;
  var tabs = [].slice.call(root.querySelectorAll('[data-sp-tab]'));
  var views = [].slice.call(root.querySelectorAll('[data-sp-view]'));
  var imgs = [].slice.call(root.querySelectorAll('.sp-ix__img'));
  var rows = [].slice.call(root.querySelectorAll('.sp-ix__row'));
  var stage = root.querySelector('[data-sp-stage]');
  var nEl = root.querySelector('[data-sp-n]'), cEl = root.querySelector('[data-sp-c]');
  var frame = root.querySelector('.sp-ix__frame');
  var hdr = document.querySelector('.site-header');
  var small = window.matchMedia('(max-width: 900px)'), tick = false;
  var cur = 0, shown = '1';

  function activate(i) {
    if (i === cur || !rows[i]) return;
    cur = i;
    imgs.forEach(function (im, k) { im.classList.toggle('is-on', k === i); });
    rows.forEach(function (r, k) { r.classList.toggle('is-on', k === i); });
    if (frame) frame.style.setProperty('--p', ((i + 1) / rows.length).toFixed(4));
    if (nEl) nEl.textContent = String(i + 1).padStart(2, '0');
    if (cEl) cEl.textContent = rows[i].getAttribute('data-c') || '';
    if (stage) { stage.setAttribute('href', rows[i].getAttribute('href')); stage.setAttribute('data-tr', rows[i].getAttribute('data-tr')); }
  }
  rows.forEach(function (r, i) {
    r.addEventListener('mouseenter', function () { activate(i); });
    r.addEventListener('focus', function () { activate(i); });
  });

  /* phones: the row crossing a band under the sticky picture becomes the active one */
  function spy() {
    tick = false;
    if (!small.matches || shown !== '2' || !stage) return;
    var top = Math.round(Math.max(0, hdr ? hdr.getBoundingClientRect().bottom : 0)) + 8;
    stage.parentNode.style.setProperty('--sp-top', top + 'px');
    var st = stage.getBoundingClientRect();
    if (st.top > top + 2) { activate(0); return; }
    var vh = window.innerHeight, target = st.bottom + (vh - st.bottom) * .28, best = 0, bd = 1e9;
    rows.forEach(function (r, k) {
      var b = r.getBoundingClientRect(), d = Math.abs(b.top + b.height / 2 - target);
      if (d < bd) { bd = d; best = k; }
    });
    activate(best);
  }
  function req() { if (!tick) { tick = true; requestAnimationFrame(spy); } clearTimeout(req.t); req.t = setTimeout(function () { tick = true; requestAnimationFrame(spy); }, 800); }
  window.addEventListener('scroll', req, { passive: true });
  window.addEventListener('resize', req);

  function show(which, instant) {
    if (which === shown) return;
    shown = which;
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-sp-tab') === which;
      t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1;
    });
    views.forEach(function (v) { v.hidden = v.getAttribute('data-sp-view') !== which; });
    try { sessionStorage.setItem('rk-sp', which); } catch (e) {}
    var v = root.querySelector('[data-sp-view="' + which + '"]');
    var g = window.gsap;
    if (g && !instant && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      var items = which === '2' ? v.querySelectorAll('.sp-ix__row, .sp-ix__stage') : v.querySelectorAll('.mn-filter, .mn-card');
      g.fromTo(items, { opacity: 0, y: 28 }, { opacity: 1, y: 0, duration: .9, stagger: .06, ease: 'expo.out', clearProps: 'opacity,transform' });
    }
    if (window.ScrollTrigger) window.ScrollTrigger.refresh();
    req();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { show(t.getAttribute('data-sp-tab')); });
    t.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      var n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; n.focus(); show(n.getAttribute('data-sp-tab'));
    });
  });
  try { if (sessionStorage.getItem('rk-sp') === '2') show('2', true); } catch (e) {}
})();
