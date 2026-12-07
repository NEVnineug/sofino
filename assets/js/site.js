/* Sofino — site interactions (vanilla JS, no dependencies) */
(() => {
  'use strict';

  /* ------------------------------------------------------------------
     Config: where leads are sent.
     Set LEAD_ENDPOINT to your CRM / form-handler URL (accepts JSON POST).
     While empty, leads are kept in localStorage and pushed to dataLayer
     (GTM event "generate_lead"), so the UI flow can be tested end-to-end.
  ------------------------------------------------------------------ */
  const CONFIG = {
    LEAD_ENDPOINT: window.SOFINO_LEAD_ENDPOINT || '',
  };

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const ROOT = document.documentElement.dataset.root || '';
  const fmt = n => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  window.dataLayer = window.dataLayer || [];

  /* ---------------- Header ---------------- */
  const hdr = $('#hdr');
  const onScroll = () => hdr && hdr.classList.toggle('is-scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  // mega menu
  const megaBtn = $('[data-mega]');
  const scrim = $('[data-mega-scrim]');
  const setMega = open => {
    if (!hdr || !megaBtn) return;
    hdr.classList.toggle('mega-open', open);
    megaBtn.setAttribute('aria-expanded', open);
    scrim && scrim.classList.toggle('on', open);
  };
  megaBtn && megaBtn.addEventListener('click', () => setMega(!hdr.classList.contains('mega-open')));
  scrim && scrim.addEventListener('click', () => setMega(false));

  // popovers (phones)
  $$('[data-pop]').forEach(p => {
    const b = $('button', p);
    b.addEventListener('click', e => {
      e.stopPropagation();
      const o = !p.classList.contains('is-open');
      $$('[data-pop].is-open').forEach(x => x.classList.remove('is-open'));
      p.classList.toggle('is-open', o); b.setAttribute('aria-expanded', o);
    });
  });
  document.addEventListener('click', e => {
    $$('[data-pop].is-open').forEach(p => { if (!p.contains(e.target)) { p.classList.remove('is-open'); $('button', p).setAttribute('aria-expanded', false); } });
    if (hdr && hdr.classList.contains('search-open') && !hdr.contains(e.target)) hdr.classList.remove('search-open');
  });

  // mobile search
  $$('[data-msearch]').forEach(b => b.addEventListener('click', () => {
    hdr.classList.toggle('search-open');
    if (hdr.classList.contains('search-open')) setTimeout(() => $('#q-top').focus(), 30);
  }));

  /* ---------------- Overlays: drawers & modals ---------------- */
  let lastFocus = null;
  const openLayers = [];
  const lock = () => { document.body.style.overflow = openLayers.length ? 'hidden' : ''; };
  function openLayer(el) {
    if (!el) return;
    lastFocus = document.activeElement;
    el.classList.add('on'); el.setAttribute('aria-hidden', 'false');
    openLayers.push(el); lock();
    el.dispatchEvent(new CustomEvent('layer:open'));
    const f = $('input:not([type=hidden]):not([type=radio]):not([type=checkbox]), button:not([data-close]), a[href]', $('.drawer__panel, .modal__box', el) || el);
    setTimeout(() => (f || el).focus && (f || el).focus({ preventScroll: true }), 60);
  }
  function closeLayer(el) {
    if (!el) return;
    el.classList.remove('on'); el.setAttribute('aria-hidden', 'true');
    const i = openLayers.indexOf(el); if (i > -1) openLayers.splice(i, 1);
    lock();
    el.dispatchEvent(new CustomEvent('layer:close'));
    lastFocus && lastFocus.focus && lastFocus.focus({ preventScroll: true });
  }
  document.addEventListener('click', e => {
    const o = e.target.closest('[data-open]');
    if (o) { e.preventDefault(); openLayer(document.getElementById(o.dataset.open)); return; }
    const m = e.target.closest('[data-modal]');
    if (m) { e.preventDefault(); setMega(false); $$('[data-pop].is-open').forEach(p => p.classList.remove('is-open')); openModal(m.dataset.modal); return; }
    const c = e.target.closest('[data-close]');
    if (c) { const l = c.closest('.drawer, .modal'); if (l) closeLayer(l); }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if ($('.lb.on')) return;
      if (openLayers.length) closeLayer(openLayers[openLayers.length - 1]);
      else setMega(false);
    }
    // focus trap
    if (e.key === 'Tab' && openLayers.length) {
      const box = $('.drawer__panel, .modal__box', openLayers[openLayers.length - 1]);
      const f = $$('a[href], button:not([disabled]), input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"])', box).filter(x => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  function openModal(id, prod) {
    const m = document.getElementById(id); if (!m) return;
    // reset form state
    $$('form', m).forEach(f => { f.hidden = false; });
    $$('[data-done]', m).forEach(d => d.hidden = true);
    $$('[data-quick-prod]', m).forEach(box => {
      if (prod) {
        box.hidden = false;
        box.innerHTML = `<img src="${ROOT}${esc(prod.img)}" alt="" width="64" height="64"><div><b>${esc(prod.name)}</b><span class="price" style="font-size:1.125rem">${fmt(prod.price)}<small>₴</small></span></div>`;
      } else box.hidden = true;
    });
    $$('input[name=product]', m).forEach(i => i.value = prod ? `${prod.name} (код ${prod.id}, ${fmt(prod.price)} ₴)${prod.opt ? ', ' + prod.opt : ''}` : '');
    if (prod) $$('[data-plan-pay]', m).forEach(x => x.textContent = `3 × ${fmt(Math.ceil(prod.price / 3))} ₴`);
    else $$('[data-plan-pay]', m).forEach(x => x.textContent = '');
    const q = $('[data-quiz]', m); if (q) quizGo(q, 1);
    openLayer(m);
  }

  /* ---------------- Toast ---------------- */
  const toast = $('#toast'); let tT;
  function showToast(t) {
    if (!toast) return;
    $('[data-toast-t]', toast).textContent = t;
    toast.classList.add('on'); clearTimeout(tT); tT = setTimeout(() => toast.classList.remove('on'), 3600);
  }

  /* ---------------- Cart ---------------- */
  const CART_KEY = 'sofino_cart_v1';
  const cart = {
    items: store.get(CART_KEY, []),
    save() { store.set(CART_KEY, this.items); renderCart(); },
    add(p) {
      const key = p.id + '|' + (p.opt || '');
      const ex = this.items.find(x => x.key === key);
      if (ex) ex.qty += 1; else this.items.push({ key, id: p.id, name: p.name, price: +p.price, url: p.url, img: p.img, opt: p.opt || '', qty: 1 });
      this.save();
      window.dataLayer.push({ event: 'add_to_cart', ecommerce: { currency: 'UAH', value: +p.price, items: [{ item_id: p.id, item_name: p.name, price: +p.price, quantity: 1 }] } });
    },
    qty(key, d) { const it = this.items.find(x => x.key === key); if (!it) return; it.qty = Math.max(1, it.qty + d); this.save(); },
    remove(key) { this.items = this.items.filter(x => x.key !== key); this.save(); },
    clear() { this.items = []; this.save(); },
    get count() { return this.items.reduce((s, x) => s + x.qty, 0); },
    get total() { return this.items.reduce((s, x) => s + x.qty * x.price, 0); }
  };
  addEventListener('storage', e => { if (e.key === CART_KEY) { cart.items = store.get(CART_KEY, []); renderCart(); } });

  function itemHTML(it, big) {
    return `<div class="mc-item" data-key="${esc(it.key)}">
      <a href="${ROOT}${esc(it.url)}"><img src="${ROOT}${esc(it.img)}" alt="" width="76" height="76" loading="lazy"></a>
      <div>
        <div class="mc-item__n"><a href="${ROOT}${esc(it.url)}">${esc(it.name)}</a></div>
        ${it.opt ? `<div class="mc-item__opt">${esc(it.opt)}</div>` : ''}
        <div class="mc-item__row">
          <div class="qty"><button type="button" data-q="-1" aria-label="Зменшити кількість">−</button><span aria-live="polite">${it.qty}</span><button type="button" data-q="1" aria-label="Збільшити кількість">+</button></div>
          <span class="price" style="font-size:${big ? '1.25rem' : '1.0625rem'}">${fmt(it.price * it.qty)}<small>₴</small></span>
        </div>
        <button type="button" class="mc-rm" data-rm style="margin-top:6px">Видалити</button>
      </div></div>`;
  }
  function renderCart() {
    $$('[data-cart-count]').forEach(b => { b.textContent = cart.count; b.classList.toggle('has', cart.count > 0); });
    const box = $('[data-mini-cart]'), ft = $('[data-mini-cart-ft]');
    if (box) {
      if (!cart.items.length) {
        box.innerHTML = `<div class="mc-empty"><svg aria-hidden="true"><use href="#i-cart"/></svg><b style="color:var(--ink)">У кошику поки порожньо</b><p>Додайте товари з каталогу або замовте в 1 клік.</p><a class="btn" href="${ROOT}katalog/">Перейти до каталогу</a></div>`;
        ft.hidden = true;
      } else {
        box.innerHTML = cart.items.map(it => itemHTML(it)).join('');
        ft.hidden = false; $('[data-cart-total]').innerHTML = `${fmt(cart.total)}<small>₴</small>`;
      }
    }
    // checkout page
    const co = $('[data-checkout]');
    if (co) {
      const empty = !cart.items.length && !co.dataset.sent;
      co.hidden = empty; $('[data-co-empty]').hidden = !empty;
      $('[data-co-items]').innerHTML = cart.items.map(it => itemHTML(it, true)).join('');
      $('[data-co-qty]').textContent = cart.count;
      $('[data-co-sub]').textContent = fmt(cart.total) + ' ₴';
      $('[data-co-total]').innerHTML = `${fmt(cart.total)}<small>₴</small>`;
    }
  }
  document.addEventListener('click', e => {
    const it = e.target.closest('.mc-item'); if (!it) return;
    const q = e.target.closest('[data-q]'); if (q) cart.qty(it.dataset.key, +q.dataset.q);
    if (e.target.closest('[data-rm]')) cart.remove(it.dataset.key);
  });
  renderCart();

  const fromCard = c => ({ id: c.dataset.id, name: c.dataset.name, price: +c.dataset.price, url: c.dataset.url, img: c.dataset.img });
  const pdp = $('[data-product]');
  const pdpData = () => {
    const p = fromCard(pdp);
    const s = $('input[name=size]:checked', pdp);
    if (s) p.opt = 'Розмір: ' + s.value;
    return p;
  };
  document.addEventListener('click', e => {
    const add = e.target.closest('[data-add]');
    if (add) {
      const c = add.closest('.card'); cart.add(fromCard(c));
      add.classList.add('is-added'); setTimeout(() => add.classList.remove('is-added'), 1200);
      $$('[data-cart-count]').forEach(b => { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); });
      showToast('Товар додано в кошик'); return;
    }
    const quick = e.target.closest('[data-quick]');
    if (quick) { openModal('m-quick', fromCard(quick.closest('.card'))); return; }
    if (e.target.closest('[data-add-pdp]') && pdp) {
      cart.add(pdpData());
      $$('[data-cart-count]').forEach(b => { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); });
      openLayer($('#cart')); return;
    }
    if (e.target.closest('[data-quick-pdp]') && pdp) { openModal('m-quick', pdpData()); return; }
    if (e.target.closest('[data-credit]')) { openModal('m-credit', pdp ? pdpData() : null); return; }
  });

  /* ---------------- Forms: phone mask, validation, submit ---------------- */
  function maskPhone(v) {
    let d = v.replace(/\D/g, '');
    if (d.startsWith('380')) d = d.slice(2); else if (d.startsWith('38')) d = d.slice(2); else if (d.startsWith('80')) d = d.slice(1);
    if (d && d[0] !== '0') d = '0' + d;
    d = d.slice(0, 10);
    let out = '+38';
    if (d.length) out += ' (' + d.slice(0, 3);
    if (d.length >= 3) out += ')';
    if (d.length > 3) out += ' ' + d.slice(3, 6);
    if (d.length > 6) out += '-' + d.slice(6, 8);
    if (d.length > 8) out += '-' + d.slice(8, 10);
    return out;
  }
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.matches('[data-phone]')) {
      let v = t.value;
      const prev = t.dataset.prev || '';
      if (e.inputType === 'deleteContentBackward' && v.replace(/\D/g, '') === prev.replace(/\D/g, '')) {
        const d = v.replace(/\D/g, ''); v = d.slice(0, -1);
      }
      t.value = v.replace(/\D/g, '').length > 2 ? maskPhone(v) : (v ? '+38 (0' : '');
      t.dataset.prev = t.value;
      t.closest('.field').classList.remove('is-err');
    } else if (t.closest('.field.is-err')) t.closest('.field').classList.remove('is-err');
  });
  document.addEventListener('focusin', e => { if (e.target.matches('[data-phone]') && !e.target.value) e.target.value = '+38 (0'; });
  document.addEventListener('focusout', e => { if (e.target.matches('[data-phone]') && e.target.value.replace(/\D/g, '').length <= 3) e.target.value = ''; });

  const phoneOk = v => v.replace(/\D/g, '').length === 12;
  function validate(form, scope) {
    let ok = true, first = null;
    $$('input, select, textarea', scope || form).forEach(i => {
      const f = i.closest('.field'); if (!f) return;
      let bad = false;
      if (i.matches('[data-phone]')) bad = !phoneOk(i.value);
      else if (i.required) bad = !i.value.trim();
      f.classList.toggle('is-err', bad);
      if (bad) { ok = false; first = first || i; i.setAttribute('aria-invalid', 'true'); } else i.removeAttribute('aria-invalid');
    });
    if (first) first.focus();
    return ok;
  }
  function formData(form) {
    const d = {};
    new FormData(form).forEach((v, k) => { if (!v) return; d[k] = d[k] ? [].concat(d[k], v) : v; });
    return d;
  }
  async function sendLead(type, data) {
    const payload = { type, ...data, page: location.href, title: document.title, ts: new Date().toISOString() };
    const log = store.get('sofino_leads', []); log.push(payload); store.set('sofino_leads', log.slice(-50));
    window.dataLayer.push({ event: 'generate_lead', lead_type: type });
    if (!CONFIG.LEAD_ENDPOINT) { console.info('[Sofino] lead (endpoint not configured):', payload); await new Promise(r => setTimeout(r, 500)); return true; }
    const r = await fetch(CONFIG.LEAD_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return true;
  }
  document.addEventListener('submit', async e => {
    const form = e.target;
    if (!form.matches('[data-lead]')) return;
    e.preventDefault();
    if (form.matches('[data-quiz]') && !validate(form, $('.quiz__step.on', form))) return;
    if (!validate(form)) return;
    const type = form.dataset.lead;
    const data = formData(form);
    if (type === 'order') {
      if (!cart.items.length) return;
      data.items = cart.items.map(x => `${x.name}${x.opt ? ' [' + x.opt + ']' : ''} × ${x.qty} = ${x.price * x.qty} грн`);
      data.total = cart.total;
    }
    const btn = $('[type=submit]', form) || $(`[form="${form.id}"]`);
    btn && btn.classList.add('is-loading');
    try {
      await sendLead(type, data);
      if (type === 'order') {
        const co = $('[data-checkout]'); co.dataset.sent = '1';
        store.set('sofino_last_order', { total: cart.total, count: cart.count });
        window.dataLayer.push({ event: 'purchase', ecommerce: { currency: 'UAH', value: cart.total } });
        cart.clear();
        location.href = ROOT + 'dyakuyemo/';
        return;
      }
      form.hidden = true;
      const done = form.parentElement.querySelector('[data-done]'); if (done) { done.hidden = false; done.setAttribute('tabindex', '-1'); done.focus(); }
      form.reset();
    } catch (err) {
      alert('Не вдалося надіслати заявку. Будь ласка, зателефонуйте нам: 0800 33 04 19');
    } finally { btn && btn.classList.remove('is-loading'); }
  });

  /* ---------------- Quiz ---------------- */
  function quizGo(q, n) {
    $$('.quiz__step', q).forEach(s => s.classList.toggle('on', +s.dataset.step === n));
    $$('.quiz__progress i', q).forEach((p, i) => p.classList.toggle('on', i < n));
    q.dataset.step = n;
  }
  document.addEventListener('click', e => {
    const nx = e.target.closest('[data-next]'), pv = e.target.closest('[data-prev]');
    if (!nx && !pv) return;
    const q = e.target.closest('[data-quiz]'); const n = +(q.dataset.step || 1);
    if (nx && n === 1 && !$$('input[name=want]:checked', q).length) {
      const o = $('.opts', q); o.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 300 });
      let h = $('.quiz__hint', q); if (!h) { h = document.createElement('p'); h.className = 'quiz__hint form__note'; h.style.color = 'var(--err)'; o.after(h); }
      h.textContent = 'Оберіть хоча б один варіант'; return;
    }
    const h = $('.quiz__hint', q); if (h) h.remove();
    quizGo(q, n + (nx ? 1 : -1));
    const f = $('.quiz__step.on input:not([type=hidden])', q); if (f && n + 1 === 3) setTimeout(() => f.focus({ preventScroll: true }), 50);
  });

  /* ---------------- Tabs ---------------- */
  $$('[role=tablist]').forEach(tl => {
    const tabs = $$('[role=tab]', tl);
    const sel = t => {
      tabs.forEach(x => { const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; document.getElementById(x.getAttribute('aria-controls')).hidden = !on; });
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => sel(t));
      t.addEventListener('keydown', e => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; n.focus(); sel(n); }
      });
    });
  });

  /* ---------------- Rails ---------------- */
  $$('[data-rail]').forEach(r => {
    const track = $('.rail__track', r);
    const nav = $(`[data-rail-nav="${r.dataset.rail}"]`);
    if (!nav) return;
    const [prev, next] = $$('button', nav);
    const upd = () => { prev.disabled = track.scrollLeft < 4; next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4; };
    $$('button', nav).forEach(b => b.addEventListener('click', () => track.scrollBy({ left: +b.dataset.dir * track.clientWidth * 0.9, behavior: reduce ? 'auto' : 'smooth' })));
    track.addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd); upd();
  });

  /* ---------------- Reveal on scroll ---------------- */
  if ('IntersectionObserver' in window && !reduce) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    $$('.rv').forEach((el, i) => { el.style.transitionDelay = (i % 4) * 60 + 'ms'; io.observe(el); });
  } else $$('.rv').forEach(el => el.classList.add('in'));

  /* ---------------- Clamp (read more) ---------------- */
  $$('[data-clamp-btn]').forEach(b => {
    const c = b.previousElementSibling;
    if (c && c.scrollHeight <= c.clientHeight + 10) { c.classList.add('is-open'); b.hidden = true; return; }
    b.addEventListener('click', () => { const o = c.classList.toggle('is-open'); b.textContent = o ? 'Згорнути' : 'Читати повністю'; });
  });

  /* ---------------- Catalog: filters & sort ---------------- */
  const catalog = $('[data-catalog]');
  if (catalog) {
    const grid = $('[data-grid]'), cards = $$('.card', grid), lead = $('[data-keep]', grid), empty = $('[data-empty]', grid);
    const filters = $('#filters'), fd = $('#fdrawer'), fdBody = $('[data-fdrawer-body]');
    const home = filters.parentNode, homeNext = filters.nextSibling;
    fd.addEventListener('layer:open', () => fdBody.appendChild(filters));
    fd.addEventListener('layer:close', () => home.insertBefore(filters, homeNext));
    cards.forEach((c, i) => c.dataset.pop = i);
    const minI = $('[data-f-min]'), maxI = $('[data-f-max]'), sortS = $('[data-sort]'), countEl = $('[data-count]'), act = $('[data-active-f]');
    const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? b : c; };
    const params = new URLSearchParams(location.search);
    // restore state from URL
    ['brand', 'size', 'hard'].forEach(k => params.getAll(k).forEach(v => { const cb = $(`input[data-f="${k}"][value="${CSS.escape(v)}"]`, filters); if (cb) cb.checked = true; }));
    ['sale', 'avail'].forEach(k => { if (params.get(k)) $(`[data-f-flag="${k}"]`).checked = true; });
    if (params.get('min')) minI.value = params.get('min');
    if (params.get('max')) maxI.value = params.get('max');
    if (params.get('sort')) sortS.value = params.get('sort');

    function apply(push = true) {
      const sel = {};
      $$('input[data-f]:checked', filters).forEach(i => (sel[i.dataset.f] = sel[i.dataset.f] || []).push(i.value));
      const sale = $('[data-f-flag=sale]').checked, avail = $('[data-f-flag=avail]').checked;
      const mn = +minI.value || 0, mx = +maxI.value || Infinity;
      let n = 0;
      cards.forEach(c => {
        const p = +c.dataset.price;
        let ok = p >= mn && p <= mx;
        if (ok && sale) ok = c.dataset.sale === '1';
        if (ok && avail) ok = c.dataset.avail === '1';
        for (const k in sel) if (ok) ok = sel[k].includes(c.dataset[k]);
        c.hidden = !ok; if (ok) n++;
      });
      const s = sortS.value;
      const sorted = cards.slice().sort((a, b) => {
        if (s === 'asc') return a.dataset.price - b.dataset.price;
        if (s === 'desc') return b.dataset.price - a.dataset.price;
        if (s === 'disc') { const d = x => +x.dataset.old ? 1 - x.dataset.price / x.dataset.old : 0; return d(b) - d(a); }
        return a.dataset.pop - b.dataset.pop;
      });
      sorted.forEach(c => grid.insertBefore(c, empty));
      if (lead) { const vis = sorted.filter(c => !c.hidden); if (vis.length > 8) grid.insertBefore(lead, vis[8]); else grid.insertBefore(lead, empty); lead.hidden = vis.length < 4; }
      empty.hidden = n > 0;
      countEl.textContent = `${n} ${plural(n, 'товар', 'товари', 'товарів')}`;
      const fsb = $('[data-f-show]'); if (fsb) fsb.textContent = `Показати ${n} ${plural(n, 'товар', 'товари', 'товарів')}`;
      // active chips
      const chips = [];
      for (const k in sel) sel[k].forEach(v => chips.push([`${k}:${v}`, v]));
      if (sale) chips.push(['flag:sale', 'Зі знижкою']);
      if (avail) chips.push(['flag:avail', 'В наявності']);
      if (minI.value || maxI.value) chips.push(['price', `${minI.value || 0}–${maxI.value || '∞'} ₴`]);
      act.innerHTML = chips.map(([k, t]) => `<button type="button" data-unf="${esc(k)}">${esc(t)}<svg aria-hidden="true"><use href="#i-x"/></svg></button>`).join('');
      if (push) {
        const u = new URLSearchParams();
        for (const k in sel) sel[k].forEach(v => u.append(k, v));
        if (sale) u.set('sale', 1); if (avail) u.set('avail', 1);
        if (minI.value) u.set('min', minI.value); if (maxI.value) u.set('max', maxI.value);
        if (s !== 'pop') u.set('sort', s);
        history.replaceState(null, '', location.pathname + (u.toString() ? '?' + u : ''));
      }
    }
    filters.addEventListener('change', () => apply());
    let tm; [minI, maxI].forEach(i => i.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(apply, 350); }));
    sortS.addEventListener('change', () => apply());
    document.addEventListener('click', e => {
      if (e.target.closest('[data-f-reset]')) { $$('input[type=checkbox]', filters).forEach(i => i.checked = false); minI.value = maxI.value = ''; apply(); }
      const u = e.target.closest('[data-unf]');
      if (u) {
        const k = u.dataset.unf;
        if (k === 'price') { minI.value = maxI.value = ''; }
        else if (k.startsWith('flag:')) $(`[data-f-flag="${k.slice(5)}"]`).checked = false;
        else { const [f, ...v] = k.split(':'); const cb = $(`input[data-f="${f}"][value="${CSS.escape(v.join(':'))}"]`, filters); if (cb) cb.checked = false; }
        apply();
      }
    });
    apply(false);
  }

  /* ---------------- Search (suggest + page) ---------------- */
  let IDX = null;
  const loadIdx = () => IDX ? Promise.resolve(IDX) : fetch(ROOT + 'assets/data/products.json').then(r => r.json()).then(d => {
    IDX = d.map(p => ({ ...p, k: norm(p.n + ' ' + p.c) })); return IDX;
  });
  function norm(s) { return s.toLowerCase().replace(/[ʼ’'`]/g, '').replace(/[×*х]/g, 'x').replace(/ё/g, 'е').replace(/[^a-zа-яіїєґ0-9x ]/gi, ' ').replace(/\s+/g, ' '); }
  function find(q, lim) {
    const t = norm(q).trim().split(' ').filter(Boolean);
    if (!t.length) return [];
    const res = [];
    for (const p of IDX) {
      let sc = 0, ok = true;
      for (const w of t) {
        const stem = w.length > 4 ? w.slice(0, -1) : w; // naive stemming for ua inflections
        const i = p.k.indexOf(stem);
        if (i < 0) { ok = false; break; }
        sc += i === 0 || p.k[i - 1] === ' ' ? 2 : 1;
      }
      if (ok) res.push([sc, p]);
    }
    return res.sort((a, b) => b[0] - a[0]).slice(0, lim).map(x => x[1]);
  }
  const sugg = $('#suggest-top'), qTop = $('#q-top');
  if (qTop && sugg) {
    let act = -1, items = [];
    const draw = async () => {
      const q = qTop.value.trim();
      if (q.length < 2) { sugg.hidden = true; return; }
      await loadIdx();
      items = find(q, 6); act = -1;
      sugg.innerHTML = items.length ? items.map(p => `<a href="${ROOT}${p.u}" role="option"><img src="${ROOT}assets/img/p/${p.i}-0-t.webp" alt="" width="52" height="52" loading="lazy"><span class="s-n">${esc(p.n)}</span><span class="s-p">${fmt(p.p)} ₴</span></a>`).join('') + `<a class="s-all" href="${ROOT}poshuk/?q=${encodeURIComponent(q)}">Усі результати пошуку →</a>`
        : `<div class="s-empty">Нічого не знайдено за запитом «${esc(q)}». Спробуйте інше слово або <button type="button" data-modal="m-consult" style="text-decoration:underline;font-weight:600">попросіть менеджера підібрати</button>.</div>`;
      sugg.hidden = false;
    };
    let tm; qTop.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(draw, 160); });
    qTop.addEventListener('focus', () => { loadIdx(); if (qTop.value.trim().length > 1) draw(); });
    qTop.addEventListener('keydown', e => {
      const links = $$('a', sugg);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); act = (act + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length; links.forEach((l, i) => l.classList.toggle('is-active', i === act)); }
      else if (e.key === 'Enter' && act > -1 && links[act]) { e.preventDefault(); location.href = links[act].href; }
      else if (e.key === 'Escape') sugg.hidden = true;
    });
    document.addEventListener('click', e => { if (!e.target.closest('.hdr__search')) sugg.hidden = true; });
  }
  const sp = $('[data-search-page]');
  if (sp) {
    const q = new URLSearchParams(location.search).get('q') || '';
    sp.value = q;
    const out = $('[data-search-results]');
    if (q) loadIdx().then(() => {
      const r = find(q, 60);
      $('[data-search-h]').textContent = r.length ? `Знайдено ${r.length} за запитом «${q}»` : `Нічого не знайдено за запитом «${q}»`;
      out.innerHTML = r.map(p => `<article class="card" data-id="${p.i}" data-name="${esc(p.n)}" data-price="${p.p}" data-url="${p.u}" data-img="assets/img/p/${p.i}-0-t.webp">
        <a class="card__media" href="${ROOT}${p.u}" tabindex="-1" aria-hidden="true"><img src="${ROOT}assets/img/p/${p.i}-0-m.webp" alt="" loading="lazy" width="600" height="450"></a>
        ${p.o ? `<div class="card__badges"><span class="badge badge--sale">−${Math.round((1 - p.p / p.o) * 100)}%</span></div>` : ''}
        <div class="card__body"><div class="card__meta"><span>${esc(p.c)}</span></div><h3 class="card__name"><a href="${ROOT}${p.u}">${esc(p.n)}</a></h3>
        <div class="card__pr"><div>${p.o ? `<s>${fmt(p.o)} ₴</s>` : ''}<span class="price${p.o ? ' is-sale' : ''}">${fmt(p.p)}<small>₴</small></span></div><button class="card__buy" type="button" data-add aria-label="Додати в кошик"><svg aria-hidden="true"><use href="#i-cart-plus"/></svg></button></div>
        <button class="card__quick" type="button" data-quick>Купити в 1 клік</button></div></article>`).join('') ||
        `<div class="empty"><b class="h3">Спробуйте інший запит</b><p class="muted">Або залиште заявку — менеджер підбере потрібну модель серед понад 170 брендів.</p><button class="btn" type="button" data-modal="m-consult">Допомогти з вибором</button></div>`;
    });
  }

  /* ---------------- Product gallery ---------------- */
  const gal = $('[data-gal]');
  if (gal) {
    const slides = $('[data-slides]', gal), imgs = $$('img', slides), thumbs = $$('[data-thumb]', gal), dots = $$('.gal__dots i', gal);
    let cur = 0;
    const go = (n, smooth = true) => { cur = (n + imgs.length) % imgs.length; slides.scrollTo({ left: cur * slides.clientWidth, behavior: smooth && !reduce ? 'smooth' : 'auto' }); mark(); };
    const mark = () => { thumbs.forEach((t, i) => t.setAttribute('aria-current', i === cur)); dots.forEach((d, i) => d.classList.toggle('on', i === cur)); };
    thumbs.forEach(t => t.addEventListener('click', () => go(+t.dataset.thumb)));
    $$('[data-gal-dir]', gal).forEach(b => b.addEventListener('click', () => go(cur + +b.dataset.galDir)));
    let st; slides.addEventListener('scroll', () => { clearTimeout(st); st = setTimeout(() => { cur = Math.round(slides.scrollLeft / slides.clientWidth); mark(); }, 60); }, { passive: true });
    // lightbox
    const lb = $('[data-lb]'), lbImg = $('[data-lb-img]');
    let li = 0;
    const lbShow = n => { li = (n + imgs.length) % imgs.length; lbImg.src = imgs[li].src; lbImg.alt = imgs[li].alt; };
    imgs.forEach((im, i) => im.addEventListener('click', () => { lbShow(i); lb.classList.add('on'); document.body.style.overflow = 'hidden'; $('[data-lb-close]').focus(); }));
    const lbClose = () => { lb.classList.remove('on'); document.body.style.overflow = ''; go(li, false); };
    $('[data-lb-close]').addEventListener('click', lbClose);
    lb.addEventListener('click', e => { if (e.target === lb) lbClose(); });
    $$('[data-lb-dir]').forEach(b => b.addEventListener('click', () => lbShow(li + +b.dataset.lbDir)));
    document.addEventListener('keydown', e => {
      if (!lb.classList.contains('on')) return;
      if (e.key === 'Escape') lbClose(); if (e.key === 'ArrowRight') lbShow(li + 1); if (e.key === 'ArrowLeft') lbShow(li - 1);
    });
    if (imgs.length < 2) $$('.lb-p, .lb-n', lb).forEach(b => b.hidden = true);
  }

  // sticky buy bar (mobile)
  const sbar = $('[data-sbar]'), mainBuy = $('.buy__cta');
  if (sbar && mainBuy && 'IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => sbar.classList.toggle('on', !e.isIntersecting && e.boundingClientRect.top < 0)).observe(mainBuy);
  }
  // scrollspy
  const spy = $('[data-spy]');
  if (spy && 'IntersectionObserver' in window) {
    const links = $$('a', spy);
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(l => l.classList.toggle('on', l.getAttribute('href') === '#' + e.target.id)); }), { rootMargin: '-30% 0px -60% 0px' });
    links.forEach(l => { const s = $(l.getAttribute('href')); if (s) io.observe(s); });
  }

  /* ---------------- Misc ---------------- */
  // lazy map
  $$('[data-map-load]').forEach(b => b.addEventListener('click', () => {
    const m = b.closest('[data-map]');
    m.innerHTML = `<iframe src="${m.dataset.map}" title="Карта" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>`;
  }));
  // lift option
  const lift = $('[data-lift]'); if (lift) lift.addEventListener('change', () => $('[data-lift-more]').hidden = !lift.checked);
  // thanks page
  const last = store.get('sofino_last_order', null), tt = $('[data-thanks-t]');
  if (tt && last) { tt.insertAdjacentHTML('afterbegin', `Ваше замовлення на <b>${fmt(last.total)} ₴</b> прийнято. `); localStorage.removeItem('sofino_last_order'); }
  // keep the active info tab visible in the horizontal strip (mobile)
  const sideOn = $('.side a[aria-current=page]');
  if (sideOn && sideOn.parentElement.scrollWidth > sideOn.parentElement.clientWidth) sideOn.parentElement.scrollLeft = sideOn.offsetLeft - sideOn.parentElement.offsetLeft - 16;
  // close mobile nav when following anchor
  $$('#nav a').forEach(a => a.addEventListener('click', () => { const n = $('#nav'); if (n.classList.contains('on')) closeLayer(n); }));
})();
