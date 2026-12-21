(() => {
  const dialog = document.querySelector('#screen');
  const panels = [...dialog.querySelectorAll('.player')];
  const header = document.querySelector('header.site-header') || document.querySelector('header');
  const routes = document.querySelectorAll('.routes');
  const siteKey = url => url.origin + url.pathname.replace(/\/index\.html$/, '/').replace(/\/$/, '');

  // Track active hls.js instances for deterministic cleanup verification.
  window.__videositeHlsCount = 0;

  // --- 1. Route menus & preconnect ---
  const routeBases = [];
  const preconnected = new Set();
  function preconnectOrigin(href) {
    try {
      const origin = new URL(href, location.href).origin;
      if (origin === location.origin || preconnected.has(origin)) return;
      preconnected.add(origin);
      const link = document.createElement('link');
      link.rel = 'preconnect';
      link.href = origin;
      link.crossOrigin = 'anonymous';
      document.head.append(link);
      setTimeout(() => link.remove(), 12000);
    } catch { /* Ignore invalid URL */ }
  }

  for (const menu of routes) {
    for (const link of menu.querySelectorAll('a')) {
      if (siteKey(link) === siteKey(location)) {
        const current = document.createElement('span');
        current.textContent = '当前 · ' + link.textContent;
        link.parentNode.prepend(current);
        link.remove();
      } else {
        routeBases.push(link.href);
      }
    }
    menu.hidden = !menu.querySelector('a');
    menu.addEventListener('keydown', event => {
      if (event.key === 'Escape' && menu.open) {
        event.preventDefault();
        event.stopPropagation();
        menu.open = false;
        menu.querySelector('summary').focus();
      }
    });
  }
  document.addEventListener('click', event => {
    for (const menu of routes) if (!menu.contains(event.target)) menu.open = false;
  });
  dialog.addEventListener('close', () => {
    for (const menu of routes) menu.open = false;
  });

  const dockRoutesTab = document.querySelector('#dockRoutesTab');
  if (dockRoutesTab) {
    dockRoutesTab.hidden = !document.querySelector('header .routes a');
  }

  const lines = [...dialog.querySelectorAll('.routes a')].map(link => [link, link.href]);
  const close = dialog.querySelector('.toolbar button');
  const buttons = document.querySelectorAll('[data-watch]');
  const heroWatchButtons = document.querySelectorAll('[data-hero-watch]');
  const collectionNav = document.querySelector('.collections.lg-segmented');
  const segPill = collectionNav?.querySelector('.lg-seg-pill');
  const collectionLinks = [...document.querySelectorAll('.collections a')];
  const articles = [...document.querySelectorAll('article[data-collection]')];
  const heroShowcase = document.querySelector('#heroShowcase');
  const searchInput = document.querySelector('#gallerySearch');
  const mobileSearchInput = document.querySelector('#mobileSearchInput');
  const emptyHint = document.querySelector('#galleryEmpty');
  const countBadge = document.querySelector('#galleryCount');

  // --- 2. Pointer-tracking Liquid Glass specular sheen ---
  document.addEventListener('pointermove', event => {
    const glass = event.target?.closest?.('.lg-glass');
    if (!glass) return;
    const rect = glass.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    glass.style.setProperty('--mx', `${Math.round(event.clientX - rect.left)}px`);
    glass.style.setProperty('--my', `${Math.round(event.clientY - rect.top)}px`);
  }, {passive: true});

  // --- 3. Sliding Liquid Glass Pill on Segmented Collections ---
  function positionSegPill() {
    if (!collectionNav || !segPill) return;
    const active = collectionLinks.find(l => l.hasAttribute('aria-current'));
    if (!active) { segPill.classList.remove('is-ready'); return; }
    segPill.style.width = active.offsetWidth + 'px';
    segPill.style.transform = `translateX(${active.offsetLeft}px)`;
    segPill.classList.add('is-ready');
  }

  // --- 4. Collection filter + instant search (desktop & mobile synced) ---
  let activeHash = '';
  let searchQuery = '';

  function applyFilters() {
    const query = searchQuery.trim().toLowerCase();
    let visible = 0;
    for (const article of articles) {
      const inCollection = !activeHash || article.dataset.collection === activeHash.slice(1);
      const inSearch = !query || (article.dataset.search || '').includes(query);
      const show = inCollection && inSearch;
      article.hidden = !show;
      if (show) visible++;
    }
    if (heroShowcase) heroShowcase.hidden = Boolean(activeHash || query);
    if (emptyHint) emptyHint.hidden = visible > 0 || articles.length === 0;
    if (countBadge) {
      countBadge.textContent = (activeHash || query)
        ? `${visible} / ${articles.length} 部视频`
        : `${articles.length} 部视频`;
    }
  }

  function setSearchValue(val, source) {
    searchQuery = val || '';
    if (searchInput && source !== searchInput) searchInput.value = searchQuery;
    if (mobileSearchInput && source !== mobileSearchInput) mobileSearchInput.value = searchQuery;
    applyFilters();
  }

  function showCollection() {
    const selected = collectionLinks.find(link => link.hash === location.hash);
    activeHash = selected?.hash || '';
    for (const link of collectionLinks) {
      if (link.hash === activeHash) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
    for (const link of document.querySelectorAll('header .routes a')) link.hash = activeHash;
    applyFilters();
    requestAnimationFrame(positionSegPill);
  }
  window.addEventListener('hashchange', showCollection);
  window.addEventListener('resize', () => { positionSegPill(); positionDockLens(); }, {passive: true});
  searchInput?.addEventListener('input', () => setSearchValue(searchInput.value, searchInput));
  mobileSearchInput?.addEventListener('input', () => setSearchValue(mobileSearchInput.value, mobileSearchInput));
  showCollection();

  // --- 5. Hero Showcase Carousel (auto-advance + dots + touch swipe) ---
  (() => {
    if (!heroShowcase) return;
    const slides = [...heroShowcase.querySelectorAll('.hero-slide')];
    const dots = [...heroShowcase.querySelectorAll('.hero-dot')];
    if (slides.length <= 1) return;
    let cur = 0;
    let timer = 0;

    function go(idx) {
      cur = (idx + slides.length) % slides.length;
      slides.forEach((s, i) => s.classList.toggle('is-active', i === cur));
      dots.forEach((d, i) => d.classList.toggle('is-active', i === cur));
    }
    function arm() {
      clearInterval(timer);
      timer = setInterval(() => {
        if (!document.hidden && !dialog.open && !heroShowcase.hidden) go(cur + 1);
      }, 6000);
    }
    dots.forEach((dot, i) => {
      dot.addEventListener('click', () => { go(i); arm(); });
    });
    let sx = 0;
    heroShowcase.addEventListener('pointerdown', e => { sx = e.clientX; }, {passive: true});
    heroShowcase.addEventListener('pointerup', e => {
      const dx = e.clientX - sx;
      if (Math.abs(dx) > 42) { go(cur + (dx < 0 ? 1 : -1)); arm(); }
    }, {passive: true});
    arm();
  })();

  // --- 6. iOS Large Title scroll collapse ---
  if (header) {
    let ticking = false;
    window.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        header.classList.toggle('is-scrolled', window.scrollY > 12);
      });
    }, {passive: true});
  }

  // --- 7. Mobile iOS 26 Floating Liquid Glass Dock + Drag Lens + Bottom Sheet ---
  const dockPill = document.querySelector('#lgDockPill');
  const dockLens = document.querySelector('#lgDockLens');
  const dockRow = document.querySelector('#lgDockRow');
  const dockSearchBtn = document.querySelector('#dockSearchBtn');
  const dockSearchBar = document.querySelector('#lgDockSearchBar');
  const dockSearchCancel = document.querySelector('#dockSearchCancel');
  const sheetBackdrop = document.querySelector('#lgSheetBackdrop');
  const sheetEl = document.querySelector('#lgSheet');
  const sheetTitle = document.querySelector('#lgSheetTitle');
  const sheetBody = document.querySelector('#lgSheetBody');
  const sheetClose = document.querySelector('#lgSheetClose');

  function visibleDockTabs() {
    return dockPill ? [...dockPill.querySelectorAll('.lg-dock-tab:not([hidden])')] : [];
  }

  function positionDockLens(activeBtn) {
    if (!dockPill || !dockLens) return;
    const tabs = visibleDockTabs();
    const target = activeBtn || tabs.find(t => t.classList.contains('is-active')) || tabs[0];
    if (!target || !target.offsetWidth) return;
    dockLens.style.width = target.offsetWidth + 'px';
    dockLens.style.setProperty('--lens-x', target.offsetLeft + 'px');
    dockLens.style.transform = `translateX(${target.offsetLeft}px)`;
  }

  function setDockActive(name) {
    const tabs = visibleDockTabs();
    let chosen = null;
    for (const tab of tabs) {
      const match = tab.dataset.dockTab === name;
      tab.classList.toggle('is-active', match);
      if (match) chosen = tab;
    }
    positionDockLens(chosen);
  }

  function closeSheet() {
    if (!sheetBackdrop || sheetBackdrop.hidden) return;
    sheetBackdrop.hidden = true;
    sheetEl.style.transform = '';
    setDockActive('home');
  }

  function openSheet(mode) {
    if (!sheetBackdrop || !sheetBody || !sheetTitle) return;
    sheetBody.innerHTML = '';
    if (mode === 'collections') {
      sheetTitle.textContent = '选择作品分组';
      for (const link of collectionLinks) {
        const a = document.createElement('a');
        a.href = link.getAttribute('href') || '#';
        a.className = 'lg-sheet-item' + (link.hasAttribute('aria-current') ? ' is-active' : '');
        a.textContent = link.textContent;
        a.onclick = () => { closeSheet(); };
        sheetBody.append(a);
      }
    } else if (mode === 'routes') {
      sheetTitle.textContent = '切换访问线路';
      for (const node of document.querySelectorAll('header .routes div > *')) {
        if (node.tagName === 'A') {
          const a = document.createElement('a');
          a.href = node.href;
          a.className = 'lg-sheet-item';
          a.textContent = node.textContent;
          sheetBody.append(a);
        } else {
          const div = document.createElement('div');
          div.className = 'lg-sheet-item is-active';
          div.textContent = node.textContent;
          sheetBody.append(div);
        }
      }
    }
    sheetBackdrop.hidden = false;
  }

  function activateDockTab(name) {
    setDockActive(name);
    if (name === 'home') {
      closeSheet();
      window.scrollTo({top: 0, behavior: 'smooth'});
    } else if (name === 'collections' || name === 'routes') {
      openSheet(name);
    }
  }

  if (dockPill && dockLens) {
    requestAnimationFrame(() => positionDockLens());
    let dragActive = false;
    let dragged = false;
    let startX = 0;
    let hoveredTab = null;

    dockPill.addEventListener('pointerdown', event => {
      const tabs = visibleDockTabs();
      if (!tabs.length) return;
      dragActive = true;
      dragged = false;
      startX = event.clientX;
      hoveredTab = event.target.closest('.lg-dock-tab');
      try { dockPill.setPointerCapture(event.pointerId); } catch { /* Ignore */ }
    });

    dockPill.addEventListener('pointermove', event => {
      if (!dragActive) return;
      const tabs = visibleDockTabs();
      if (tabs.length < 2) return;
      const rect = dockPill.getBoundingClientRect();
      if (!dragged && Math.abs(event.clientX - startX) > 6) {
        dragged = true;
        dockLens.classList.add('is-dragging');
      }
      if (!dragged) return;
      const pad = 5;
      const lensW = dockLens.offsetWidth || (rect.width - pad * 2) / tabs.length;
      const rawX = event.clientX - rect.left - lensW / 2;
      const clampedX = Math.max(pad, Math.min(rect.width - pad - lensW, rawX));
      dockLens.style.setProperty('--lens-x', clampedX + 'px');
      dockLens.style.transform = `translateX(${clampedX}px) scaleX(1.06) scaleY(.95)`;
      // Highlight tab under finger
      const rel = Math.max(0, Math.min(0.999, (event.clientX - rect.left - pad) / Math.max(1, rect.width - pad * 2)));
      const idx = Math.floor(rel * tabs.length);
      hoveredTab = tabs[idx];
      tabs.forEach((t, i) => t.classList.toggle('is-active', i === idx));
    });

    const endDockDrag = () => {
      if (!dragActive) return;
      dragActive = false;
      dockLens.classList.remove('is-dragging');
      const target = hoveredTab || visibleDockTabs().find(t => t.classList.contains('is-active'));
      if (target) activateDockTab(target.dataset.dockTab);
      else positionDockLens();
    };
    dockPill.addEventListener('pointerup', endDockDrag);
    dockPill.addEventListener('pointercancel', () => {
      dragActive = false;
      dockLens.classList.remove('is-dragging');
      positionDockLens();
    });
  }

  // Mobile Search Orb -> Floating Liquid Glass Search Bar
  dockSearchBtn?.addEventListener('click', () => {
    if (!dockRow || !dockSearchBar) return;
    dockRow.hidden = true;
    dockSearchBar.hidden = false;
    mobileSearchInput?.focus();
  });
  dockSearchCancel?.addEventListener('click', () => {
    setSearchValue('', mobileSearchInput);
    if (dockSearchBar) dockSearchBar.hidden = true;
    if (dockRow) dockRow.hidden = false;
    requestAnimationFrame(() => positionDockLens());
  });

  // Bottom sheet dismiss (backdrop click, close button, swipe down)
  sheetClose?.addEventListener('click', closeSheet);
  sheetBackdrop?.addEventListener('click', e => { if (e.target === sheetBackdrop) closeSheet(); });
  if (sheetEl) {
    let sy = 0, dy = 0, pulling = false;
    sheetEl.addEventListener('pointerdown', e => {
      if (sheetBody?.scrollTop > 0) return;
      pulling = true; sy = e.clientY; dy = 0;
      sheetEl.style.transition = 'none';
    });
    sheetEl.addEventListener('pointermove', e => {
      if (!pulling) return;
      dy = Math.max(0, e.clientY - sy);
      if (dy > 0) sheetEl.style.transform = `translateY(${dy}px)`;
    });
    const releaseSheet = () => {
      if (!pulling) return;
      pulling = false;
      sheetEl.style.transition = '';
      if (dy > 80) closeSheet();
      else sheetEl.style.transform = '';
    };
    sheetEl.addEventListener('pointerup', releaseSheet);
    sheetEl.addEventListener('pointercancel', releaseSheet);
  }

  // --- 8. Storage helpers & media origin failover memory ---
  const storage = 'videosite.' + location.pathname + '.';
  const qualityKey = storage + 'quality';
  const badHostKey = storage + 'bad_hosts_v1';
  const hlsMime = 'application/vnd.apple.mpegurl';

  function read(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function save(key, value) {
    try { localStorage.setItem(key, value); } catch { /* Private browsing */ }
  }

  function noteBadOrigin(origin) {
    try {
      const now = Date.now();
      const map = JSON.parse(read(badHostKey) || '{}');
      map[origin] = now + 10 * 60 * 1000;
      for (const [k, exp] of Object.entries(map)) if (exp < now) delete map[k];
      save(badHostKey, JSON.stringify(map));
    } catch { /* Ignore */ }
  }

  // --- 9. Progressive HD WebP cover sharpening (pauses while player is open) ---
  (() => {
    const pending = new Set();
    const inflight = new Map();
    const upgraded = new Set();
    const swapping = new WeakSet();
    let paused = false;
    let lastScrollAt = 0;
    let timer = 0;

    const needsUpgrade = img => {
      const hd = img.dataset.hd;
      if (!hd || upgraded.has(img) || inflight.has(img) || !img.naturalWidth) return false;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const scale = Math.max(img.offsetWidth / img.naturalWidth, img.offsetHeight / img.naturalHeight) * dpr;
      return scale > 1.05;
    };

    function crossfadeSwap(img, hdUrl, preloaded) {
      if (!img.isConnected || swapping.has(img)) return;
      const parent = img.parentElement;
      if (!parent) { img.src = hdUrl; upgraded.add(img); return; }
      swapping.add(img);
      const clone = preloaded || document.createElement('img');
      clone.alt = '';
      clone.setAttribute('aria-hidden', 'true');
      clone.className = 'cover-hd-overlay';
      if (!preloaded) clone.src = hdUrl;
      img.after(clone);
      requestAnimationFrame(() => {
        clone.classList.add('is-visible');
        setTimeout(() => {
          if (img.isConnected) {
            img.decoding = 'sync';
            img.src = hdUrl;
            upgraded.add(img);
          }
          clone.remove();
          swapping.delete(img);
        }, 300);
      });
    }

    function pump() {
      timer = 0;
      if (paused || !pending.size) return;
      const wait = lastScrollAt + 280 - performance.now();
      if (wait > 0) {
        timer = setTimeout(pump, wait);
        return;
      }
      for (const img of [...pending]) {
        if (inflight.size >= 4) break;
        pending.delete(img);
        if (!img.isConnected || !needsUpgrade(img)) continue;
        const hdUrl = img.dataset.hd;
        const loader = new Image();
        inflight.set(img, loader);
        loader.onload = async () => {
          if (inflight.get(img) !== loader || !img.isConnected) return;
          try { await loader.decode?.(); } catch { /* Ignore */ }
          if (inflight.get(img) !== loader || !img.isConnected) return;
          inflight.delete(img);
          crossfadeSwap(img, hdUrl, loader);
          schedule(30);
        };
        loader.onerror = () => {
          inflight.delete(img);
          schedule(30);
        };
        loader.src = hdUrl;
      }
    }

    function schedule(delay = 60) {
      if (!timer && !paused) timer = setTimeout(pump, delay);
    }

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(entries => {
        for (const {target, isIntersecting} of entries) {
          if (!isIntersecting) {
            pending.delete(target);
            const active = inflight.get(target);
            if (active) { active.onload = active.onerror = null; active.src = ''; inflight.delete(target); }
            continue;
          }
          if (target.complete && needsUpgrade(target)) pending.add(target);
        }
        schedule();
      }, {rootMargin: '120px 0px'});

      for (const img of document.querySelectorAll('.cover img[data-hd]')) {
        img.addEventListener('error', () => {
          if (img.dataset.fallback && img.src !== img.dataset.fallback) {
            img.src = img.dataset.fallback;
          }
        }, {once: true});
        img.addEventListener('load', () => {
          if (!upgraded.has(img)) io.observe(img);
        });
        if (img.complete && img.naturalWidth) io.observe(img);
      }
    }

    window.addEventListener('scroll', () => { lastScrollAt = performance.now(); }, {passive: true});
    window.__setCoverSharpenPaused = flag => {
      paused = !!flag;
      if (paused) {
        clearTimeout(timer);
        timer = 0;
        for (const [img, loader] of inflight.entries()) {
          loader.onload = loader.onerror = null;
          loader.src = '';
          pending.add(img);
        }
        inflight.clear();
      } else {
        schedule(80);
      }
    };
  })();

  // --- 10. Lazy hls.js loader & bandwidth estimate ---
  let hlsBundle;
  function warm() {
    if (hlsBundle) return hlsBundle;
    if (window.Hls) {
      hlsBundle = Promise.resolve(window.Hls);
      return hlsBundle;
    }
    hlsBundle = new Promise(resolve => {
      const script = document.createElement('script');
      script.src = 'vendor/hlsjs/hls.min.js';
      script.onload = () => resolve(window.Hls || null);
      script.onerror = () => resolve(null);
      document.head.append(script);
    });
    return hlsBundle;
  }

  function initialBandwidth() {
    const entry = performance.getEntriesByType('resource').find(e => e.name.endsWith('/hls.min.js'));
    const measured = entry?.transferSize > 30000
      ? 8000 * entry.encodedBodySize / Math.max(1, entry.responseEnd - entry.responseStart) : 0;
    if (measured) return Math.min(9000000, Math.max(800000, measured));
    return 6000000;
  }

  // --- 11. SVG icons & time formatting ---
  const ICONS = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.4v13.2c0 .9 1 1.4 1.7.9l10.2-6.6c.7-.4.7-1.4 0-1.8L9.7 4.5C9 4 8 4.5 8 5.4z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4.2" height="14" rx="1.4"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.4"/></svg>',
    back10: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9l5 4"/><path d="M6 9h7a6 6 0 1 1-6 6"/></svg>',
    fwd10: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 5l5 4-5 4"/><path d="M18 9h-7a6 6 0 1 0 6 6"/></svg>',
    vol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
    muted: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H3v6h3l5 4V5z"/><path d="M22 9l-6 6M16 9l6 6"/></svg>',
    pip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><rect x="12" y="11" width="7" height="5" rx="1" fill="currentColor" stroke="none"/></svg>',
    full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>',
    exitFull: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>',
    spinner: '<svg class="vs-spinner" viewBox="0 0 28 28" aria-hidden="true"><g stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="14" y1="3.5" x2="14" y2="8.2"/><line x1="14" y1="3.5" x2="14" y2="8.2" transform="rotate(45 14 14)" opacity=".86"/><line x1="14" y1="3.5" x2="14" y2="8.2" transform="rotate(90 14 14)" opacity=".72"/><line x1="14" y1="3.5" x2="14" y2="8.2" transform="rotate(135 14 14)" opacity=".58"/><line x1="14" y1="3.5" x2="14" y2="8.2" transform="rotate(180 14 14)" opacity=".44"/><line x1="14" y1="3.5" x2="14" y2="8.2" transform="rotate(225 14 14)" opacity=".32"/><line x1="14" y1="3.5" x2="14" y2="8.2" transform="rotate(270 14 14)" opacity=".22"/><line x1="14" y1="3.5" x2="14" y2="8.2" transform="rotate(315 14 14)" opacity=".14"/></g></svg>'
  };

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const total = Math.floor(sec);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  dialog.oncancel = event => {
    event.preventDefault();
    close.click();
  };
  dialog.onclick = event => {
    if (event.target === dialog) close.click();
  };

  // --- 12. Mobile Full-Sheet Swipe-Down-to-Dismiss Gesture on Player ---
  const playerGrabber = document.querySelector('#playerGrabber');
  const playerToolbar = dialog.querySelector('.toolbar');
  const playerDrawer = document.querySelector('#playerDrawer');
  const playerDrawerMeta = document.querySelector('#playerDrawerMeta');
  const playerDrawerChapters = document.querySelector('#playerDrawerChapters');

  for (const handle of [playerGrabber, playerToolbar]) {
    if (!handle) continue;
    let sy = 0, dy = 0, active = false;
    handle.addEventListener('pointerdown', e => {
      if (!matchMedia('(max-width: 767px)').matches) return;
      if (e.target.closest('button, details, a')) return;
      active = true; sy = e.clientY; dy = 0;
      dialog.style.transition = 'none';
      try { handle.setPointerCapture(e.pointerId); } catch { /* Ignore */ }
    });
    handle.addEventListener('pointermove', e => {
      if (!active) return;
      dy = Math.max(0, e.clientY - sy);
      if (dy > 0) {
        const scale = Math.max(0.92, 1 - dy / 1600);
        dialog.style.transform = `translateY(${dy}px) scale(${scale})`;
        dialog.style.opacity = String(Math.max(0.45, 1 - dy / 420));
      }
    });
    const finishPull = () => {
      if (!active) return;
      active = false;
      dialog.style.transition = '';
      dialog.style.transform = '';
      dialog.style.opacity = '';
      if (dy > 95) close.click();
    };
    handle.addEventListener('pointerup', finishPull);
    handle.addEventListener('pointercancel', finishPull);
  }

  // --- 13. Main Player Dialog Controller ---
  async function openFilm(index, start, paused = false) {
    if (dialog.open) return;
    closeSheet();
    const panel = panels[index];
    const video = panel.querySelector('video');
    const {playlist, mp4, step} = video.dataset;
    const chapters = (() => {
      try { return JSON.parse(panel.dataset.chapters || '[]'); } catch { return []; }
    })();
    const key = storage + 'position.' + mp4;
    const lifecycle = new AbortController();
    const signal = lifecycle.signal;

    let position = Number(start ?? panel.dataset.position ?? read(key)) || 0;
    let hlsInst = null;
    let timer = 0;
    let idleTimer = 0;
    let closed = false;
    let fallback = false;
    let retry = false;
    let mediaRecoveryUsed = false;
    let nativeHlsMode = false;
    let playing = !paused;
    let pending = true;
    let rate = 1;
    let scrubbing = false;
    let controlsMounted = false;

    window.__setCoverSharpenPaused?.(true);
    for (const base of routeBases.slice(0, 2)) preconnectOrigin(base);

    // Ambient poster backdrop in dialog
    const ambient = dialog.querySelector('.dialog-ambient');
    if (ambient) {
      const posterUrl = video.dataset.posterHd || video.poster;
      ambient.style.backgroundImage = posterUrl ? `url("${posterUrl}")` : '';
    }

    // Populate inline chapter drawer (uses data-seek, not data-start)
    let drawerPills = [];
    if (playerDrawer && playerDrawerChapters) {
      playerDrawerChapters.innerHTML = '';
      if (chapters.length) {
        playerDrawer.hidden = false;
        if (playerDrawerMeta) playerDrawerMeta.textContent = `${chapters.length} 个章节 · 下拉顶部可关闭`;
        drawerPills = chapters.map(ch => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'player-chapter-pill';
          btn.dataset.seek = String(ch.time);
          const sp = document.createElement('span');
          sp.textContent = formatTime(ch.time);
          btn.append(sp, document.createTextNode(ch.title || '跳转'));
          btn.onclick = () => {
            if (Number.isFinite(video.duration)) {
              video.currentTime = ch.time;
              position = ch.time;
              if (video.paused) play();
              syncProgressUI();
            }
          };
          playerDrawerChapters.append(btn);
          return {btn, time: ch.time};
        });
      } else {
        playerDrawer.hidden = true;
      }
    }

    function syncActiveChapterPill(curSec) {
      if (!drawerPills.length) return;
      let activeIdx = -1;
      for (let i = 0; i < drawerPills.length; i++) {
        if (drawerPills[i].time <= curSec + 0.5) activeIdx = i;
      }
      drawerPills.forEach((p, i) => p.btn.classList.toggle('is-active', i === activeIdx));
    }

    // Poster overlay for zero-flash :has(> video.is-ready) fade-out
    const posterImg = document.createElement('img');
    posterImg.className = 'player-poster';
    posterImg.alt = '';
    posterImg.setAttribute('aria-hidden', 'true');
    posterImg.src = video.dataset.posterHd || video.poster || '';
    video.classList.remove('is-ready');
    panel.append(posterImg);

    const status = document.createElement('div');
    status.className = 'play-status';
    status.setAttribute('role', 'status');
    const setStatus = text => {
      if (!text) { status.textContent = ''; return; }
      status.innerHTML = ICONS.spinner + '<span></span>';
      status.lastElementChild.textContent = text;
    };
    setStatus('正在加载播放器…');
    panel.append(status);

    panel.hidden = false;
    dialog.querySelector('h2').textContent = panel.dataset.title;
    dialog.showModal();

    function updateLine() {
      for (const [line, base] of lines) {
        const url = new URL(base);
        url.searchParams.set('film', index);
        url.searchParams.set('video', panel.dataset.film);
        url.hash = panel.dataset.collection;
        url.searchParams.set('t', position.toFixed(2));
        if (!playing) url.searchParams.set('paused', '1');
        line.href = url;
      }
    }
    updateLine();

    function remember() {
      if (!pending && video.readyState && !video.error) position = video.ended ? 0 : video.currentTime;
      panel.dataset.position = position;
      save(key, position);
      updateLine();
    }
    window.addEventListener('pagehide', remember, {signal});

    function destroyHls() {
      if (hlsInst) {
        try { hlsInst.destroy(); } catch { /* Ignore */ }
        hlsInst = null;
        window.__videositeHlsCount = Math.max(0, window.__videositeHlsCount - 1);
      }
    }

    const menu = document.createElement('select');
    menu.className = 'film-quality';
    menu.setAttribute('aria-label', '画质');
    menu.add(new Option('自动', 'auto'));
    for (const height of video.dataset.levels.split(',')) {
      menu.add(new Option(height + 'p', height));
    }
    menu.value = read(qualityKey);
    if (!menu.value) menu.value = 'auto';

    let controlsEl = null, bigPlayBtn = null, playBtn = null, muteBtn = null, volRange = null;
    let timeEl = null, progHolder = null, progBuf = null, progFill = null, progThumb = null;
    let previewEl = null, previewMeta = null, rateSel = null, fullBtn = null, pipBtn = null, doubleTapHint = null;

    function showControls(persist = false) {
      if (!controlsEl) return;
      panel.classList.add('is-controls-visible');
      clearTimeout(idleTimer);
      if (!persist && !video.paused && !scrubbing) {
        idleTimer = setTimeout(() => {
          if (!video.paused && !scrubbing && !controlsEl.matches(':hover') && !controlsEl.contains(document.activeElement)) {
            panel.classList.remove('is-controls-visible');
          }
        }, 2600);
      }
    }

    function syncPlayUI() {
      if (!playBtn) return;
      const isPaused = video.paused;
      playBtn.innerHTML = isPaused ? ICONS.play : ICONS.pause;
      playBtn.setAttribute('aria-label', isPaused ? '播放' : '暂停');
      if (bigPlayBtn) {
        bigPlayBtn.innerHTML = ICONS.play;
        bigPlayBtn.hidden = !isPaused || pending;
      }
      if (isPaused) showControls(true);
    }

    function syncVolumeUI() {
      if (!muteBtn) return;
      const isMuted = video.muted || video.volume === 0;
      muteBtn.innerHTML = isMuted ? ICONS.muted : ICONS.vol;
      muteBtn.setAttribute('aria-label', isMuted ? '取消静音' : '静音');
      if (volRange) volRange.value = isMuted ? '0' : String(video.volume);
    }

    function syncFullscreenUI() {
      if (!fullBtn) return;
      const isFull = document.fullscreenElement === panel || document.fullscreenElement === dialog;
      fullBtn.innerHTML = isFull ? ICONS.exitFull : ICONS.full;
      fullBtn.setAttribute('aria-label', isFull ? '退出全屏' : '全屏');
    }

    function syncProgressUI() {
      if (!progFill || !timeEl) return;
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      const cur = dur ? Math.min(dur, Math.max(0, video.currentTime)) : 0;
      const pct = dur ? (cur / dur) * 100 : 0;
      if (!scrubbing) {
        progFill.style.width = pct.toFixed(2) + '%';
        progThumb.style.left = pct.toFixed(2) + '%';
        progHolder?.setAttribute('aria-valuenow', String(Math.round(cur)));
        if (dur) progHolder?.setAttribute('aria-valuemax', String(Math.round(dur)));
      }
      if (progBuf && dur && video.buffered.length) {
        let end = 0;
        for (let i = 0; i < video.buffered.length; i++) {
          if (video.buffered.start(i) <= cur + 0.5 && video.buffered.end(i) > end) {
            end = video.buffered.end(i);
          }
        }
        progBuf.style.width = Math.min(100, (end / dur) * 100).toFixed(2) + '%';
      }
      timeEl.textContent = `${formatTime(cur)} / ${formatTime(dur)}`;
      syncActiveChapterPill(cur);
    }

    function renderChapterDots() {
      if (!progHolder || !chapters.length || !Number.isFinite(video.duration) || video.duration <= 0) return;
      progHolder.querySelectorAll('.vs-chapter-dot').forEach(el => el.remove());
      for (const ch of chapters) {
        const dot = document.createElement('span');
        dot.className = 'vs-chapter-dot';
        dot.style.left = ((ch.time / video.duration) * 100).toFixed(2) + '%';
        dot.title = ch.title ? `${formatTime(ch.time)} ${ch.title}` : formatTime(ch.time);
        progHolder.append(dot);
      }
    }

    function findChapterLabel(sec) {
      let label = '';
      for (const ch of chapters) {
        if (ch.time <= sec + 0.5) label = ch.title || '';
      }
      return label;
    }

    function mountControls() {
      if (controlsMounted) return;
      controlsMounted = true;
      video.controls = false;

      bigPlayBtn = document.createElement('button');
      bigPlayBtn.type = 'button';
      bigPlayBtn.className = 'vs-big-play';
      bigPlayBtn.setAttribute('aria-label', '播放');
      bigPlayBtn.innerHTML = ICONS.play;
      bigPlayBtn.hidden = true;
      bigPlayBtn.onclick = () => { play(); };

      doubleTapHint = document.createElement('div');
      doubleTapHint.className = 'vs-tap-hint';
      doubleTapHint.hidden = true;

      controlsEl = document.createElement('div');
      controlsEl.className = 'vs-controls';
      controlsEl.innerHTML = `
        <div class="vs-progress-wrap">
          <div class="vs-progress-holder" role="slider" tabindex="0" aria-label="播放进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <div class="vs-progress-track">
              <div class="vs-progress-buf"></div>
              <div class="vs-progress-fill"></div>
            </div>
            <div class="vs-progress-thumb"></div>
            <div class="seek-preview" hidden><span class="seek-preview-meta"></span></div>
          </div>
        </div>
        <div class="vs-bar-row">
          <div class="vs-bar-left">
            <button type="button" class="vs-btn vs-play" aria-label="播放"></button>
            <button type="button" class="vs-btn vs-skip" data-delta="-10" aria-label="后退 10 秒">${ICONS.back10}</button>
            <button type="button" class="vs-btn vs-skip" data-delta="10" aria-label="前进 10 秒">${ICONS.fwd10}</button>
            <span class="vs-time">00:00 / 00:00</span>
            <div class="vs-vol-wrap">
              <button type="button" class="vs-btn vs-mute" aria-label="静音"></button>
              <input type="range" class="vs-vol" min="0" max="1" step="0.05" value="1" aria-label="音量">
            </div>
          </div>
          <div class="vs-bar-right">
            <select class="vs-rate" aria-label="倍速">
              <option value="0.5">0.5×</option>
              <option value="1" selected>1×</option>
              <option value="1.25">1.25×</option>
              <option value="1.5">1.5×</option>
              <option value="2">2×</option>
            </select>
            <button type="button" class="vs-btn vs-pip" aria-label="画中画" hidden>${ICONS.pip}</button>
            <button type="button" class="vs-btn vs-full" aria-label="全屏">${ICONS.full}</button>
          </div>
        </div>`;

      playBtn = controlsEl.querySelector('.vs-play');
      muteBtn = controlsEl.querySelector('.vs-mute');
      volRange = controlsEl.querySelector('.vs-vol');
      timeEl = controlsEl.querySelector('.vs-time');
      progHolder = controlsEl.querySelector('.vs-progress-holder');
      progBuf = controlsEl.querySelector('.vs-progress-buf');
      progFill = controlsEl.querySelector('.vs-progress-fill');
      progThumb = controlsEl.querySelector('.vs-progress-thumb');
      previewEl = controlsEl.querySelector('.seek-preview');
      previewMeta = controlsEl.querySelector('.seek-preview-meta');
      rateSel = controlsEl.querySelector('.vs-rate');
      pipBtn = controlsEl.querySelector('.vs-pip');
      fullBtn = controlsEl.querySelector('.vs-full');

      const rightBar = controlsEl.querySelector('.vs-bar-right');
      rightBar.insertBefore(menu, pipBtn);
      if (document.pictureInPictureEnabled && !video.disablePictureInPicture) {
        pipBtn.hidden = false;
      }

      panel.append(bigPlayBtn, doubleTapHint, controlsEl);

      playBtn.onclick = () => (video.paused ? play() : video.pause());
      for (const skipBtn of controlsEl.querySelectorAll('.vs-skip')) {
        skipBtn.onclick = () => {
          const delta = Number(skipBtn.dataset.delta);
          if (Number.isFinite(video.duration)) {
            video.currentTime = Math.min(video.duration, Math.max(0, video.currentTime + delta));
            syncProgressUI();
          }
          showControls();
        };
      }
      muteBtn.onclick = () => { video.muted = !video.muted; syncVolumeUI(); };
      volRange.oninput = () => {
        video.volume = Number(volRange.value);
        video.muted = video.volume === 0;
        syncVolumeUI();
      };
      rateSel.onchange = () => {
        rate = Number(rateSel.value) || 1;
        video.playbackRate = rate;
      };
      pipBtn.onclick = async () => {
        try {
          if (document.pictureInPictureElement) await document.exitPictureInPicture();
          else await video.requestPictureInPicture();
        } catch { /* Unsupported */ }
      };
      fullBtn.onclick = () => toggleFullscreen();

      let lastTapAt = 0;
      let tapTimer = 0;
      video.addEventListener('click', event => {
        const now = performance.now();
        const rect = video.getBoundingClientRect();
        const relX = (event.clientX - rect.left) / Math.max(1, rect.width);
        if (event.pointerType === 'touch' || matchMedia('(pointer: coarse)').matches) {
          if (now - lastTapAt < 280) {
            clearTimeout(tapTimer);
            lastTapAt = 0;
            const delta = relX < 0.35 ? -10 : relX > 0.65 ? 10 : 0;
            if (delta && Number.isFinite(video.duration)) {
              video.currentTime = Math.min(video.duration, Math.max(0, video.currentTime + delta));
              syncProgressUI();
              doubleTapHint.textContent = delta > 0 ? '+10 秒' : '-10 秒';
              doubleTapHint.dataset.side = delta > 0 ? 'right' : 'left';
              doubleTapHint.hidden = false;
              setTimeout(() => { doubleTapHint.hidden = true; }, 520);
            } else {
              video.paused ? play() : video.pause();
            }
          } else {
            lastTapAt = now;
            tapTimer = setTimeout(() => {
              if (panel.classList.contains('is-controls-visible') && !video.paused) {
                panel.classList.remove('is-controls-visible');
              } else {
                showControls();
              }
            }, 260);
          }
        } else {
          video.paused ? play() : video.pause();
          showControls();
        }
      }, {signal});

      panel.addEventListener('pointermove', () => showControls(), {signal, passive: true});
      panel.addEventListener('pointerleave', () => {
        if (!video.paused && !scrubbing) panel.classList.remove('is-controls-visible');
      }, {signal});

      const stepSec = Number(step) || 1;
      const previewSpriteUrl = playlist.replace('index.m3u8', 'preview.jpg');

      function updatePreviewAtClientX(clientX) {
        if (!Number.isFinite(video.duration) || video.duration <= 0) return null;
        const rect = progHolder.getBoundingClientRect();
        if (!rect.width) return null;
        const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
        const ratio = x / rect.width;
        const targetSec = Math.min(video.duration - 0.01, Math.max(0, ratio * video.duration));
        const frame = Math.floor(targetSec / stepSec);
        if (!previewEl.style.backgroundImage) {
          previewEl.style.backgroundImage = `url("${previewSpriteUrl}")`;
        }
        previewEl.style.backgroundPosition = `${-(frame % 8) * 160}px ${-Math.floor(frame / 8) * 90}px`;
        previewEl.style.left = Math.max(80, Math.min(rect.width - 80, x)) + 'px';
        const ch = findChapterLabel(targetSec);
        previewMeta.textContent = ch ? `${formatTime(targetSec)} · ${ch}` : formatTime(targetSec);
        previewEl.hidden = false;
        return {ratio, targetSec};
      }

      progHolder.addEventListener('pointermove', event => {
        const res = updatePreviewAtClientX(event.clientX);
        if (scrubbing && res) {
          progFill.style.width = (res.ratio * 100).toFixed(2) + '%';
          progThumb.style.left = (res.ratio * 100).toFixed(2) + '%';
        }
      }, {signal});

      progHolder.addEventListener('pointerdown', event => {
        if (event.button && event.button !== 0) return;
        scrubbing = true;
        try { progHolder.setPointerCapture(event.pointerId); } catch { /* Ignore */ }
        const res = updatePreviewAtClientX(event.clientX);
        if (res) {
          progFill.style.width = (res.ratio * 100).toFixed(2) + '%';
          progThumb.style.left = (res.ratio * 100).toFixed(2) + '%';
        }
        showControls(true);
      }, {signal});

      const finishScrub = event => {
        if (!scrubbing) {
          previewEl.hidden = true;
          return;
        }
        scrubbing = false;
        const res = updatePreviewAtClientX(event.clientX);
        if (res && Number.isFinite(video.duration)) {
          video.currentTime = res.targetSec;
          position = res.targetSec;
          syncProgressUI();
        }
        previewEl.hidden = true;
        showControls();
      };
      progHolder.addEventListener('pointerup', finishScrub, {signal});
      progHolder.addEventListener('pointercancel', () => { scrubbing = false; previewEl.hidden = true; }, {signal});
      progHolder.addEventListener('pointerleave', () => { if (!scrubbing) previewEl.hidden = true; }, {signal});

      document.addEventListener('fullscreenchange', syncFullscreenUI, {signal});
      syncPlayUI();
      syncVolumeUI();
      syncFullscreenUI();
      showControls(true);
    }

    function toggleFullscreen() {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      } else if (panel.requestFullscreen) {
        panel.requestFullscreen().catch(() => { video.webkitEnterFullscreen?.(); });
      } else if (video.webkitEnterFullscreen) {
        video.webkitEnterFullscreen();
      }
    }

    close.onclick = () => {
      lifecycle.abort();
      remember();
      closed = true;
      clearTimeout(timer);
      clearTimeout(idleTimer);
      dialog.onkeydown = null;
      dialog.style.transform = '';
      dialog.style.opacity = '';
      destroyHls();
      video.pause();
      video.removeAttribute('src');
      video.load();
      video.controls = false;
      video.preload = 'none';
      video.classList.remove('is-ready');
      status.remove();
      posterImg.remove();
      controlsEl?.remove();
      bigPlayBtn?.remove();
      doubleTapHint?.remove();
      panel.classList.remove('is-controls-visible');
      panel.hidden = true;
      if (playerDrawer) playerDrawer.hidden = true;
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
      dialog.close();
      window.__setCoverSharpenPaused?.(false);
    };

    const HlsClass = await Promise.race([warm(), new Promise(resolve => {
      timer = setTimeout(() => resolve(null), 12000);
    })]);
    clearTimeout(timer);
    if (closed) return;

    const canNativeHls = Boolean(video.canPlayType(hlsMime) || video.canPlayType('application/x-mpegURL'));
    const canHlsJs = Boolean(HlsClass && HlsClass.isSupported());

    if (canHlsJs) {
      mountControls();
    } else {
      video.controls = true;
      video.preload = 'auto';
      nativeHlsMode = canNativeHls;
      fallback = !canNativeHls;
    }

    function play() {
      const promise = video.play();
      promise?.catch(error => {
        if (!closed && error.name === 'NotAllowedError') {
          playing = false;
          clearTimeout(timer);
          setStatus('请点击播放继续');
          syncPlayUI();
          updateLine();
        }
      });
    }

    function watchdog() {
      clearTimeout(timer);
      if (playing || pending) timer = setTimeout(recover, 15000);
    }

    function recover() {
      if (closed) return;
      clearTimeout(timer);
      if (fallback) {
        noteBadOrigin(location.origin);
        setStatus(lines.length ? '视频加载失败，请切换线路或重新打开' : '视频加载失败，请稍后重试');
        return;
      }
      if (retry) fallback = true;
      retry = true;
      load();
    }

    function load() {
      pending = true;
      mediaRecoveryUsed = false;
      menu.disabled = fallback;
      setStatus(fallback ? '正在加载备用 MP4…' : retry ? '正在重试…' : '正在加载视频…');
      destroyHls();

      const manual = menu.value !== 'auto';
      const src = fallback
        ? mp4
        : manual
          ? playlist.replace(/index\.m3u8$/, menu.value + '.m3u8')
          : playlist;

      if (!fallback && canHlsJs && !nativeHlsMode) {
        const hls = new HlsClass({
          enableWorker: true,
          startFragPrefetch: true,
          lowLatencyMode: false,
          abrEwmaDefaultEstimate: initialBandwidth(),
          capLevelToPlayerSize: true,
          capLevelOnFPSDrop: true,
          maxBufferLength: 24,
          maxMaxBufferLength: 42,
          maxBufferSize: 24 * 1000 * 1000,
          backBufferLength: 15,
          maxBufferHole: 0.5,
          highBufferWatchdogPeriod: 2,
          startPosition: position > 0 ? position : -1,
          fragLoadPolicy: {
            default: {
              maxTimeToFirstByteMs: 12000,
              maxLoadTimeMs: 30000,
              timeoutRetry: {maxNumRetry: 2, retryDelayMs: 500, maxRetryDelayMs: 2500},
              errorRetry: {maxNumRetry: 2, retryDelayMs: 600, maxRetryDelayMs: 3000}
            }
          },
          manifestLoadPolicy: {
            default: {
              maxTimeToFirstByteMs: 10000,
              maxLoadTimeMs: 20000,
              timeoutRetry: {maxNumRetry: 2, retryDelayMs: 500, maxRetryDelayMs: 2000},
              errorRetry: {maxNumRetry: 2, retryDelayMs: 600, maxRetryDelayMs: 2500}
            }
          }
        });
        hlsInst = hls;
        window.__videositeHlsCount++;

        hls.on(HlsClass.Events.ERROR, (_ev, data) => {
          if (closed || hlsInst !== hls) return;
          const code = Number(data?.response?.code) || 0;
          const detail = String(data?.details || '');
          const hardHttp = (detail === 'manifestLoadError' || detail === 'levelLoadError') &&
            (code === 403 || code === 404 || code === 410);
          if (!data?.fatal && !hardHttp) return;
          if (data.type === HlsClass.ErrorTypes.MEDIA_ERROR && !mediaRecoveryUsed) {
            mediaRecoveryUsed = true;
            try { hls.recoverMediaError(); return; } catch { /* Fall through */ }
          }
          if (data.type === HlsClass.ErrorTypes.MEDIA_ERROR && canNativeHls && !nativeHlsMode) {
            nativeHlsMode = true;
            load();
            return;
          }
          recover();
        });

        hls.on(HlsClass.Events.MANIFEST_PARSED, () => {
          if (closed || hlsInst !== hls) return;
          video.playbackRate = rate;
          if (playing) play();
        });

        hls.attachMedia(video);
        hls.loadSource(src);
      } else {
        video.src = src;
        video.load();
        if (playing) play();
      }
      watchdog();
    }

    menu.onchange = () => {
      save(qualityKey, menu.value);
      remember();
      retry = false;
      fallback = false;
      load();
    };

    function displayHeight() {
      if (video.videoHeight) {
        menu.options[0].textContent = (fallback ? 'MP4 ' : '自动 ') + video.videoHeight + 'p';
        if (fallback) menu.value = 'auto';
      }
    }

    const on = (event, handler) => video.addEventListener(event, handler, {signal});

    on('error', () => {
      if (!hlsInst) recover();
    });

    function beginVod() {
      if (!pending || !video.readyState || !Number.isFinite(video.duration) || video.duration <= 0) return;
      pending = false;
      video.classList.add('is-ready');
      if (position >= video.duration) position = 0;
      if (position > 0 && Math.abs(video.currentTime - position) > 0.25) {
        video.currentTime = position;
      }
      video.playbackRate = rate;
      if (rateSel) rateSel.value = String(rate);
      if (playing && video.paused) play();
      if (!playing) {
        clearTimeout(timer);
        setStatus('');
      }
      displayHeight();
      renderChapterDots();
      syncProgressUI();
      syncPlayUI();
    }

    on('loadedmetadata', beginVod);
    on('durationchange', beginVod);
    on('loadeddata', () => { video.classList.add('is-ready'); beginVod(); });
    on('canplay', () => {
      beginVod();
      if (!playing && !pending) {
        clearTimeout(timer);
        setStatus('');
      }
    });
    on('resize', displayHeight);
    on('ratechange', () => {
      if (!pending) {
        rate = video.playbackRate;
        if (rateSel) rateSel.value = String(rate);
      }
    });
    on('volumechange', syncVolumeUI);
    on('playing', () => {
      playing = true;
      video.classList.add('is-ready');
      clearTimeout(timer);
      setStatus('');
      displayHeight();
      syncPlayUI();
      updateLine();
      showControls();
    });
    on('waiting', () => {
      if (!playing) return;
      setStatus('正在缓冲…');
      watchdog();
    });
    on('pause', () => {
      if (pending || video.error) return;
      playing = false;
      clearTimeout(timer);
      setStatus('');
      syncPlayUI();
      remember();
    });
    on('ended', () => {
      syncPlayUI();
      remember();
    });
    on('progress', syncProgressUI);
    on('timeupdate', () => {
      if (pending || video.seeking || !video.readyState) return;
      position = video.currentTime;
      syncProgressUI();
      updateLine();
    });

    dialog.onkeydown = event => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest('.routes,select,input')) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        if (video.duration) {
          video.currentTime = Math.min(video.duration, Math.max(0, video.currentTime + (event.key === 'ArrowLeft' ? -5 : 5)));
          syncProgressUI();
        }
      } else if (event.key === 'k' || (event.key === ' ' && !event.target.closest('button,a'))) {
        video.paused ? play() : video.pause();
      } else if (event.key === 'm') {
        video.muted = !video.muted;
        syncVolumeUI();
      } else if (event.key === 'f') {
        toggleFullscreen();
      } else return;
      event.preventDefault();
      showControls();
    };

    load();
  }

  for (const button of buttons) {
    button.onclick = () => openFilm(Number(button.dataset.watch), button.dataset.start);
    for (const event of ['pointerenter', 'focus', 'touchstart']) {
      button.addEventListener(event, warm, {once: true, passive: true});
    }
  }
  for (const button of heroWatchButtons) {
    button.onclick = () => openFilm(Number(button.dataset.heroWatch));
    for (const event of ['pointerenter', 'focus', 'touchstart']) {
      button.addEventListener(event, warm, {once: true, passive: true});
    }
  }

  if (matchMedia('(min-width: 960px) and (pointer: fine)').matches &&
      !navigator.connection?.saveData && 'requestIdleCallback' in window) {
    window.addEventListener('load', () => requestIdleCallback(() => {
      if (!document.hidden) warm();
    }, {timeout: 1200}), {once: true});
  }

  const params = new URLSearchParams(location.search);
  const legacy = params.get('film');
  const film = params.has('video')
    ? panels.findIndex(panel => panel.dataset.film === params.get('video'))
    : /^\d+$/.test(legacy) ? Number(legacy) : -1;
  if (film >= 0 && film < panels.length) {
    const time = Number(params.get('t'));
    openFilm(film, Number.isFinite(time) ? Math.max(0, time) : 0, params.has('paused'));
    for (const key of ['film', 'video', 't', 'paused']) params.delete(key);
    const query = params.toString();
    history.replaceState(null, '', location.pathname + (query ? '?' + query : '') + location.hash);
  }

  if ('serviceWorker' in navigator && /^https?:$/i.test(location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }, {once: true});
  }
})();
