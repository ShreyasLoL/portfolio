/* ============================================================
   Theme unit: toggle, persistence, and circular reveal
   ============================================================ */
(function () {
  'use strict';

  var toggle = document.querySelector('.theme-toggle');
  if (!toggle) return;

  var root = document.documentElement;
  var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var isSwitching = false;

  /** Read saved theme, falling back to null (system default). */
  function savedTheme() {
    try {
      return localStorage.getItem('theme');
    } catch (e) {
      return null;
    }
  }

  /** Persist theme choice. */
  function saveTheme(name) {
    try {
      localStorage.setItem('theme', name);
    } catch (e) {
      // Storage unavailable — silently ignore.
    }
  }

  /** Get the currently effective theme. */
  function effectiveTheme() {
    var explicit = root.getAttribute('data-theme');
    if (explicit === 'dark' || explicit === 'light') return explicit;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  var themeColorMetas = document.querySelectorAll('meta[name="theme-color"]');

  /** Point the browser chrome at the active --color-bg (single source: CSS). */
  function syncThemeColor() {
    var bg = getComputedStyle(root).getPropertyValue('--color-bg').trim();
    if (!bg) return;
    themeColorMetas.forEach(function (meta) {
      meta.setAttribute('content', bg);
    });
  }

  /** Apply a theme by name ('light' | 'dark'). */
  function applyTheme(name) {
    root.setAttribute('data-theme', name);
    // Same tick as the attribute, so inside the View Transition callback the
    // browser chrome switches with the page.
    syncThemeColor();
  }

  // On load: apply saved preference, or sync current theme to meta.
  var stored = savedTheme();
  if (stored === 'dark' || stored === 'light') {
    applyTheme(stored);
  } else {
    syncThemeColor();
  }

  // Sync if system color scheme changes and no override is stored.
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
    if (!savedTheme()) {
      syncThemeColor();
    }
  });

  /* ---- Self-hosted button-sounds sprites for theme switch ---- */
  var SOUND_URLS = {
    light: 'assets/sounds/synth-on.mp3',
    dark: 'assets/sounds/synth-off.mp3'
  };
  var SOUND_VOLUME = 0.45;
  var SAMPLE_COUNT = 8;

  var audioCtx = null;
  var bufferPromises = {};
  var decodedBuffers = {};
  var lastSamples = { light: 0, dark: 0 };
  var pointerTriggered = false;
  var pointerResetTimer = 0;

  function getAudioContext() {
    if (audioCtx) return audioCtx;
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      audioCtx = new Ctx();
    } catch (e) {
      return null;
    }
    return audioCtx;
  }

  function loadSoundBuffer(key) {
    if (decodedBuffers[key]) return Promise.resolve(decodedBuffers[key]);
    if (bufferPromises[key]) return bufferPromises[key];

    var ctx = getAudioContext();
    var url = SOUND_URLS[key];
    if (!ctx || !url || !window.fetch) return Promise.resolve(null);

    bufferPromises[key] = fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.arrayBuffer();
      })
      .then(function (arr) {
        return ctx.decodeAudioData(arr);
      })
      .then(function (buf) {
        decodedBuffers[key] = buf;
        return buf;
      })
      .catch(function () {
        delete bufferPromises[key];
        return null;
      });

    return bufferPromises[key];
  }

  function preloadThemeSounds() {
    loadSoundBuffer('light');
    loadSoundBuffer('dark');
  }

  function pickSampleIndex(key) {
    var prev = lastSamples[key] || 0;
    var k = Math.floor(Math.random() * SAMPLE_COUNT) + 1;
    if (k === prev) {
      k = (k % SAMPLE_COUNT) + 1;
    }
    lastSamples[key] = k;
    return k;
  }

  function startSpriteSlice(ctx, buf, offsetSec, durationSec) {
    if (!buf) return;
    var src = ctx.createBufferSource();
    src.buffer = buf;
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(SOUND_VOLUME, ctx.currentTime);
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime, offsetSec, durationSec);
  }

  function playSprite(key, mode, sampleIdx) {
    var ctx = getAudioContext();
    if (!ctx) return;

    var offsetSec = mode === 'release' ? sampleIdx + 0.2 : sampleIdx;
    var durationSec = mode === 'press' ? 0.19 : (mode === 'release' ? 0.79 : 0.99);

    try {
      var ready = ctx.state === 'suspended' ? ctx.resume() : Promise.resolve();
      var bufReady = loadSoundBuffer(key);
      Promise.all([ready, bufReady])
        .then(function (results) {
          try {
            startSpriteSlice(ctx, results[1], offsetSec, durationSec);
          } catch (e) { }
        })
        .catch(function () { });
    } catch (e) {
      // Audio unavailable — never block theme toggle.
    }
  }

  toggle.addEventListener('pointerenter', preloadThemeSounds);
  toggle.addEventListener('focus', preloadThemeSounds);

  toggle.addEventListener('pointerdown', function (e) {
    if (isSwitching) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    var next = effectiveTheme() === 'dark' ? 'light' : 'dark';
    var sampleIdx = pickSampleIndex(next);

    if (pointerResetTimer) {
      clearTimeout(pointerResetTimer);
      pointerResetTimer = 0;
    }
    pointerTriggered = true;

    playSprite(next, 'press', sampleIdx);

    var released = false;
    function onPointerEnd() {
      if (released) return;
      released = true;
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      playSprite(next, 'release', sampleIdx);
      pointerResetTimer = setTimeout(function () {
        pointerTriggered = false;
        pointerResetTimer = 0;
      }, 50);
    }

    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);
  });

  toggle.addEventListener('click', function () {
    // Ignore clicks while a switch is running: a second startViewTransition
    // would skip the current one (instant jump) and race its cleanup.
    if (isSwitching) return;

    var next = effectiveTheme() === 'dark' ? 'light' : 'dark';

    if (pointerTriggered) {
      pointerTriggered = false;
      if (pointerResetTimer) {
        clearTimeout(pointerResetTimer);
        pointerResetTimer = 0;
      }
    } else {
      playSprite(next, 'full', pickSampleIndex(next));
    }

    // No View Transitions or reduced motion — instant switch.
    if (!document.startViewTransition || prefersReducedMotion.matches) {
      applyTheme(next);
      saveTheme(next);
      return;
    }

    isSwitching = true;
    var toDark = next === 'dark';

    // Toggle button center is the origin light spreads from / is pulled into.
    var rect = toggle.getBoundingClientRect();
    var x = rect.left + rect.width / 2;
    var y = rect.top + rect.height / 2;
    var radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    var atButton = 'circle(0px at ' + x + 'px ' + y + 'px)';
    var fullPage = 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)';

    // Both classes must be on <html> before the snapshot is taken so the
    // z-index order is correct from the first frame.
    root.classList.add('theme-switching');
    root.classList.toggle('theme-transition-dark', toDark);

    var transition = document.startViewTransition(function () {
      applyTheme(next);
      saveTheme(next);
    });

    var reveal = null;

    transition.ready
      .then(function () {
        // To light: new layer spreads outward from the button like rays.
        // To dark: old (light) layer on top is pulled back into the button.
        // fill: 'forwards' holds the end frame until the pseudo tree is torn down.
        reveal = root.animate(
          { clipPath: toDark ? [fullPage, atButton] : [atButton, fullPage] },
          {
            duration: 600,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'forwards',
            pseudoElement: toDark
              ? '::view-transition-old(root)'
              : '::view-transition-new(root)'
          }
        );
      })
      .catch(function () { });

    function cleanup() {
      // Cancel the animation on cleanup so fill: forwards does not leak
      // onto pseudo-elements of subsequent transitions.
      if (reveal) {
        reveal.cancel();
      }
      root.classList.remove('theme-switching', 'theme-transition-dark');
      isSwitching = false;
    }

    transition.finished.then(cleanup, cleanup);
  });
})();

/* ============================================================
   Avatar unit: decode and fade-in over placeholder
   ============================================================ */
(function () {
  'use strict';

  var avatarImg = document.querySelector('.avatar img');
  if (!avatarImg) return;

  /** Fade the photo in over its placeholder once it can paint in one go. */
  function showAvatar() {
    function reveal() {
      avatarImg.classList.add('loaded');
    }
    // decode() waits for the pixels, so the fade never starts on a blank image.
    if (avatarImg.decode) {
      avatarImg.decode().then(reveal, reveal);
    } else {
      reveal();
    }
  }

  // A cached image can finish before this script runs, so its load event
  // is already gone. A missing image is complete with naturalWidth 0; the
  // inline onerror swaps in the placeholder, so leave it alone.
  if (avatarImg.complete && avatarImg.naturalWidth > 0) {
    showAvatar();
  } else if (!avatarImg.complete) {
    avatarImg.addEventListener('load', showAvatar);
  }
})();

/* ============================================================
   Work unit: progressively enhanced tabs and optional links
   ============================================================ */
(function () {
  'use strict';

  var tablist = document.querySelector('.work-tablist');
  var panels = document.querySelector('.work-panels');
  if (!tablist || !panels) return;

  var workMajor = document.querySelector('.work-major');
  var pager = document.querySelector('.work-pager');
  var prevBtn = pager ? pager.querySelector('.work-pager-prev') : null;
  var nextBtn = pager ? pager.querySelector('.work-pager-next') : null;
  var tabs = Array.prototype.slice.call(tablist.querySelectorAll('[role="tab"]'));
  var activeTab = tabs.filter(function (tab) {
    return tab.getAttribute('aria-selected') === 'true';
  })[0] || tabs[0];
  var underline = tablist.querySelector('.work-tab-underline');
  var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function tabLabel(tab) {
    return tab.classList.contains('work-tab--redacted') ? 'redacted' : tab.textContent.trim();
  }

  function scrollWorkIntoView(anchorEl, extraOffset) {
    if (!anchorEl) return;
    var topbarH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--height-topbar')) || 80;
    var offset = extraOffset || 0;
    var rect = anchorEl.getBoundingClientRect();
    if (rect.top < topbarH + offset) {
      var targetY = Math.max(0, window.scrollY + rect.top - topbarH - offset);
      window.scrollTo({
        top: targetY,
        behavior: prefersReducedMotion.matches ? 'auto' : 'smooth'
      });
    }
  }

  function updatePager(index) {
    if (!pager || !prevBtn || !nextBtn) return;
    if (index > 0) {
      var prevName = tabLabel(tabs[index - 1]);
      prevBtn.hidden = false;
      prevBtn.textContent = '\u2190 ' + prevName;
      prevBtn.setAttribute('aria-label', 'Previous project: ' + prevName);
    } else {
      prevBtn.hidden = true;
    }
    if (index < tabs.length - 1) {
      var nextName = tabLabel(tabs[index + 1]);
      nextBtn.hidden = false;
      nextBtn.textContent = nextName + ' \u2192';
      nextBtn.setAttribute('aria-label', 'Next project: ' + nextName);
    } else {
      nextBtn.hidden = true;
    }
  }

  function panelFor(tab) {
    return document.getElementById(tab.getAttribute('aria-controls'));
  }

  function moveUnderline(tab, instant) {
    if (!tab || !underline) return;
    if (instant) {
      tablist.classList.remove('is-ready');
    }
    underline.style.setProperty('--tab-x', tab.offsetLeft + 'px');
    underline.style.setProperty('--tab-scale', String(tab.offsetWidth));
    if (instant) {
      void underline.offsetWidth;
      tablist.classList.add('is-ready');
    }
  }

  function syncPanelState(panel, selected) {
    panel.classList.toggle('is-current', selected);
    panel.setAttribute('aria-hidden', String(!selected));
    panel.tabIndex = selected ? 0 : -1;
  }

  function tabForHash(hash) {
    var raw = String(hash || '').replace(/^#/, '').toLowerCase();
    if (!raw) return null;
    if (raw.indexOf('work/') === 0) raw = raw.slice(5);
    for (var i = 0; i < tabs.length; i++) {
      var slug = tabs[i].getAttribute('data-slug');
      if (slug && slug.toLowerCase() === raw) return tabs[i];
    }
    return null;
  }

  function syncUrlForTab(tab) {
    if (!window.history || !window.history.replaceState) return;
    var slug = tab ? tab.getAttribute('data-slug') : '';
    var nextHash = '';
    if (slug) {
      nextHash = '#' + slug;
    } else if (tabForHash(window.location.hash)) {
      nextHash = '#work';
    } else {
      return;
    }
    if (window.location.hash !== nextHash) {
      try {
        window.history.replaceState(null, '', nextHash);
      } catch (e) { }
    }
  }

  function setTab(tab, moveFocus, opts) {
    opts = opts || {};
    if (!tab || tab === activeTab) {
      if (moveFocus && tab) tab.focus();
      if (!opts.skipUrl) syncUrlForTab(tab);
      return;
    }

    var oldTab = activeTab;
    var oldPanel = panelFor(oldTab);
    var nextPanel = panelFor(tab);
    var dir = tabs.indexOf(tab) > tabs.indexOf(oldTab) ? 1 : -1;
    activeTab = tab;

    tabs.forEach(function (item) {
      var selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
    });

    if (oldPanel) {
      oldPanel.setAttribute('data-dir', String(-dir));
      if (opts.instant) oldPanel.classList.add('is-staging');
      syncPanelState(oldPanel, false);
      if (opts.instant) {
        void oldPanel.offsetWidth;
        oldPanel.classList.remove('is-staging');
      }
    }
    if (nextPanel) {
      if (opts.instant || parseFloat(getComputedStyle(nextPanel).opacity) <= 0.05) {
        nextPanel.classList.add('is-staging');
        nextPanel.setAttribute('data-dir', String(dir));
        void nextPanel.offsetWidth;
        nextPanel.classList.remove('is-staging');
      }
      syncPanelState(nextPanel, true);
    }

    moveUnderline(tab, Boolean(opts.instant));
    updatePager(tabs.indexOf(tab));
    syncRailSelection(tabs.indexOf(tab), Boolean(opts.instant));
    if (!opts.skipUrl) syncUrlForTab(tab);
    if (moveFocus) tab.focus();
  }

  panels.classList.add('is-enhanced');
  panels.querySelectorAll('.work-panel').forEach(function (panel) {
    var selected = panel.id === activeTab.getAttribute('aria-controls');
    panel.hidden = false;
    syncPanelState(panel, selected);
  });

  if (pager) {
    pager.hidden = false;
    updatePager(tabs.indexOf(activeTab));
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', function () {
      var idx = tabs.indexOf(activeTab);
      if (idx > 0) {
        setTab(tabs[idx - 1], false);
        scrollWorkIntoView(workMajor || tablist, 16);
      }
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', function () {
      var idx = tabs.indexOf(activeTab);
      if (idx < tabs.length - 1) {
        setTab(tabs[idx + 1], false);
        scrollWorkIntoView(workMajor || tablist, 16);
      }
    });
  }

  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () { setTab(tab, false); });
  });

  tablist.addEventListener('keydown', function (event) {
    var index = tabs.indexOf(document.activeElement);
    if (index < 0) return;

    var next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;

    event.preventDefault();
    setTab(tabs[next], true);
    tabs[next].scrollIntoView({
      block: 'nearest',
      inline: 'center',
      behavior: prefersReducedMotion.matches ? 'auto' : 'smooth'
    });
  });

  window.addEventListener('resize', function () {
    moveUnderline(activeTab, true);
    if (window.innerWidth >= 1200) moveRailDot(tabs.indexOf(activeTab), true);
    updateRail();
  }, { passive: true });
  moveUnderline(activeTab, true);

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      moveUnderline(activeTab, true);
      if (window.innerWidth >= 1200) moveRailDot(tabs.indexOf(activeTab), true);
      updateRail();
    });
  }

  /* ---- Option A: quiet state-driven left-margin project rail ---- */
  var workSection = document.getElementById('work');
  var rail = null;
  var railDot = null;
  var railBtns = [];
  var railFrame = 0;
  var railVisible = false;
  var railExitDir = '';
  var railDotPositioned = false;

  function moveRailDot(index, instant) {
    if (!rail || !railDot || window.innerWidth < 1200) return;
    var btn = railBtns[index];
    if (!btn || !btn.offsetHeight) return;
    if (instant) rail.classList.remove('is-ready');
    railDot.style.setProperty('--rail-dot-y', (btn.offsetTop + btn.offsetHeight / 2) + 'px');
    railDotPositioned = true;
    if (instant) {
      void railDot.offsetHeight;
      rail.classList.add('is-ready');
    }
  }

  function syncRailSelection(index, instant) {
    if (!rail) return;
    railBtns.forEach(function (btn, i) {
      if (i === index) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    });
    moveRailDot(index, instant);
  }

  function updateRail() {
    railFrame = 0;
    if (!rail) return;
    var nextVisible = false;
    var nextExit = '';

    if (window.innerWidth >= 1200) {
      var topbarH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--height-topbar')) || 80;
      var tablistRect = tablist.getBoundingClientRect();
      var panelsRect = panels.getBoundingClientRect();

      if (!railVisible) {
        nextVisible = tablistRect.bottom <= topbarH + 4 && panelsRect.bottom > topbarH + 200;
        if (!nextVisible) {
          nextExit = panelsRect.bottom <= topbarH + 200 ? 'up' : '';
        }
      } else {
        nextVisible = tablistRect.bottom <= topbarH + 20 && panelsRect.bottom > topbarH + 170;
        if (!nextVisible) {
          nextExit = panelsRect.bottom <= topbarH + 170 ? 'up' : '';
        }
      }
    }

    if (!nextVisible && nextExit !== railExitDir) {
      railExitDir = nextExit;
      if (nextExit) rail.setAttribute('data-exit', nextExit);
      else rail.removeAttribute('data-exit');
    }

    if (nextVisible !== railVisible) {
      railVisible = nextVisible;
      if (nextVisible) {
        if (!railDotPositioned) moveRailDot(tabs.indexOf(activeTab), true);
        rail.classList.add('is-visible');
        rail.setAttribute('aria-hidden', 'false');
        railBtns.forEach(function (btn) {
          btn.tabIndex = 0;
        });
      } else {
        rail.classList.remove('is-visible');
        rail.setAttribute('aria-hidden', 'true');
        railBtns.forEach(function (btn) {
          btn.tabIndex = -1;
        });
      }
    }
  }

  function scheduleRailUpdate() {
    if (!railFrame) {
      railFrame = window.requestAnimationFrame(updateRail);
    }
  }

  if (workSection) {
    rail = document.createElement('nav');
    rail.className = 'work-rail';
    rail.setAttribute('aria-label', 'Project quick switcher');
    rail.setAttribute('aria-hidden', 'true');

    railDot = document.createElement('span');
    railDot.className = 'work-rail-dot';
    railDot.setAttribute('aria-hidden', 'true');
    rail.appendChild(railDot);

    tabs.forEach(function (tab, idx) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'work-rail-btn';
      btn.tabIndex = -1;
      var bars = tab.querySelector('.redacted-bars');
      if (bars) {
        btn.classList.add('work-rail-btn--redacted');
        btn.setAttribute('aria-label', 'Redacted');
        btn.appendChild(bars.cloneNode(true));
      } else {
        btn.textContent = tab.textContent.trim();
      }
      btn.addEventListener('click', function () {
        setTab(tabs[idx], false);
        scrollWorkIntoView(panels, 8);
      });
      railBtns.push(btn);
      rail.appendChild(btn);
    });

    (workMajor || workSection).appendChild(rail);
    syncRailSelection(tabs.indexOf(activeTab), true);
    updateRail();
    window.addEventListener('scroll', scheduleRailUpdate, { passive: true });
    window.addEventListener('load', updateRail, { passive: true });
  }

  function scrollToWorkSection(instant) {
    if (!workSection) return;
    var topbarH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--height-topbar')) || 80;
    var targetY = Math.max(0, workSection.offsetTop - topbarH);
    window.scrollTo({
      top: targetY,
      behavior: (instant || prefersReducedMotion.matches) ? 'auto' : 'smooth'
    });
  }

  var initialHashTab = tabForHash(window.location.hash);
  if (initialHashTab) {
    setTab(initialHashTab, false, { skipUrl: true, instant: true });
    window.requestAnimationFrame(function () {
      scrollToWorkSection(true);
    });
  }

  window.addEventListener('hashchange', function () {
    var matched = tabForHash(window.location.hash);
    if (matched) {
      setTab(matched, false, { skipUrl: true });
      scrollToWorkSection(false);
    }
  });

  panels.querySelectorAll('.work-link[data-url]').forEach(function (link) {
    var url = link.getAttribute('data-url').trim();
    if (!url) return;
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.hidden = false;
  });

  panels.querySelectorAll('.work-media[data-url]').forEach(function (media) {
    var url = media.getAttribute('data-url').trim();
    if (!url) return;
    var anchor = document.createElement('a');
    anchor.className = 'work-media-link';
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    while (media.firstChild) anchor.appendChild(media.firstChild);
    media.appendChild(anchor);
    media.classList.add('is-linked');
  });

  document.querySelectorAll('.minor-row').forEach(function (row) {
    var url = (row.getAttribute('data-url') || row.getAttribute('href') || '').trim();
    if (!url) return;
    var anchor = row.tagName === 'A' ? row : document.createElement('a');
    if (anchor !== row) {
      anchor.className = row.className;
      anchor.setAttribute('data-url', url);
      while (row.firstChild) anchor.appendChild(row.firstChild);
      row.parentNode.replaceChild(anchor, row);
    }
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.classList.add('is-linked');
    if (!anchor.querySelector('.minor-arrow')) {
      var arrow = document.createElement('span');
      arrow.className = 'minor-arrow';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '\u2197';
      var meta = anchor.querySelector('.minor-meta');
      if (meta) meta.appendChild(arrow);
      else anchor.appendChild(arrow);
    }
  });
})();

/* ============================================================
   Reveal unit: scroll-reveal via IntersectionObserver
   ============================================================ */
(function () {
  'use strict';

  var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var elements = document.querySelectorAll('.reveal');
  if (!elements.length) return;

  function revealTarget(target) {
    if (target.hasAttribute('data-reveal-group')) {
      target.querySelectorAll('.reveal').forEach(function (el) {
        el.classList.add('visible');
      });
    } else {
      target.classList.add('visible');
    }
  }

  if (!prefersReducedMotion.matches && 'IntersectionObserver' in window) {
    var targets = [];
    document.querySelectorAll('[data-reveal-group]').forEach(function (group) {
      targets.push(group);
    });
    elements.forEach(function (el) {
      if (!el.closest('[data-reveal-group]')) targets.push(el);
    });

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting || entry.boundingClientRect.top < 0) {
            revealTarget(entry.target);
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.01 }
    );

    targets.forEach(function (target) {
      observer.observe(target);
    });
  } else {
    elements.forEach(function (el) {
      el.classList.add('visible');
    });
  }
})();

/* Enable :active press states on iOS Safari without blocking scroll. */
document.addEventListener('touchstart', function () { }, { passive: true });

/* Heatmap integration point; repo highlighting is intentionally unimplemented. */
window.highlightRepo = function highlightRepo(repo) {
  void repo;
};

/* ============================================================
   Hero unit: entrance and snap-distance progress
   ============================================================ */
(function () {
  'use strict';

  var root = document.documentElement;
  var hero = document.querySelector('.hero');
  var name = document.querySelector('.hero-name');
  var topbar = document.querySelector('.topbar');
  var work = document.querySelector('#work');
  var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!hero || !name || !topbar || !work) return;

  var workTargets = [
    document.getElementById('work-heading'),
    work.querySelector('.work-tablist'),
    work.querySelector('.work-panels'),
    work.querySelector('.work-pager')
  ].filter(Boolean);

  var snapDistance = 1;
  var targetP = 0;
  var currentP = 0;
  var frame = 0;
  var lastFrameTime = 0;
  var scrollIdleTimer = 0;
  var lastWrittenP = null;
  var lastWrittenW = null;

  function writeProgress(value) {
    var progress = Math.max(0, Math.min(1, value));
    var pStr = progress.toFixed(4);
    if (pStr !== lastWrittenP) {
      lastWrittenP = pStr;
      hero.style.setProperty('--p', pStr);
      topbar.style.setProperty('--p', pStr);
      root.classList.toggle('is-past-hero', progress >= (prefersReducedMotion.matches ? 0.5 : 0.6));
    }
    var workReveal = Math.max(0, Math.min(1, (progress - 0.08) / 0.47));
    var wStr = workReveal.toFixed(4);
    if (wStr !== lastWrittenW) {
      lastWrittenW = wStr;
      workTargets.forEach(function (el) {
        el.style.setProperty('--w', wStr);
      });
    }
  }

  function animateProgress(now) {
    var dt = lastFrameTime ? Math.min(now - lastFrameTime, 100) : 16.6667;
    lastFrameTime = now;
    var factor = 1 - Math.pow(1 - 0.14, dt / 16.6667);
    currentP += (targetP - currentP) * factor;
    if (Math.abs(targetP - currentP) <= 0.001) {
      currentP = targetP;
      frame = 0;
      lastFrameTime = 0;
      writeProgress(currentP);
      if (currentP >= 1) hero.classList.remove('is-scrolling');
      return;
    }
    writeProgress(currentP);
    frame = window.requestAnimationFrame(animateProgress);
  }

  function measureSnapDistance() {
    var topbarHeight = parseFloat(getComputedStyle(root).getPropertyValue('--height-topbar')) || 0;
    var maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    var rawDistance = Math.min(work.offsetTop - topbarHeight, window.innerHeight, maxScroll);
    snapDistance = Math.max(1, rawDistance);
  }

  function updateTarget() {
    targetP = Math.max(0, Math.min(1, window.scrollY / snapDistance));
    if (prefersReducedMotion.matches) {
      currentP = targetP;
      writeProgress(currentP);
    } else if (Math.abs(targetP - currentP) > 0.001 && !frame) {
      lastFrameTime = 0;
      frame = window.requestAnimationFrame(animateProgress);
    } else if (Math.abs(targetP - currentP) <= 0.001) {
      currentP = targetP;
      writeProgress(currentP);
    }
  }

  function snapProgressToTarget() {
    measureSnapDistance();
    targetP = Math.max(0, Math.min(1, window.scrollY / snapDistance));
    if (frame) {
      window.cancelAnimationFrame(frame);
      frame = 0;
      lastFrameTime = 0;
    }
    currentP = targetP;
    writeProgress(currentP);
    if (currentP >= 1 || currentP <= 0) hero.classList.remove('is-scrolling');
  }

  window.addEventListener('scroll', function () {
    updateTarget();
    if (!prefersReducedMotion.matches && (currentP < 1 || targetP < 1)) {
      hero.classList.add('is-scrolling');
      window.clearTimeout(scrollIdleTimer);
      scrollIdleTimer = window.setTimeout(function () { hero.classList.remove('is-scrolling'); }, 120);
    }
  }, { passive: true });
  window.addEventListener('scrollend', snapProgressToTarget, { passive: true });
  window.addEventListener('hashchange', snapProgressToTarget, { passive: true });
  window.addEventListener('load', snapProgressToTarget, { passive: true });
  window.addEventListener('resize', snapProgressToTarget, { passive: true });
  snapProgressToTarget();

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(snapProgressToTarget);
    if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', snapProgressToTarget);
  }

  if (!prefersReducedMotion.matches && window.scrollY === 0) {
    [name, document.querySelector('.hero-title'), document.querySelector('.hero-quote')].filter(Boolean).forEach(function (element) {
      element.classList.add('is-entering');
      element.addEventListener('animationend', function () { element.classList.remove('is-entering'); }, { once: true });
    });
  }
})();

/* ============================================================
   Nav unit: active nav item follows section entry
   ============================================================ */
(function () {
  'use strict';

  var nav = document.querySelector('.topbar nav');
  var navDot = nav ? nav.querySelector('.nav-dot') : null;
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('.nav-link'));
  var sections = Array.prototype.slice.call(document.querySelectorAll('.section:not([hidden])'));
  var activeLink = null;
  var isClickScrolling = false;
  var clickScrollTimer = 0;

  function moveDot(link, instant) {
    if (!link || !navDot || !nav) return;
    if (instant) {
      nav.classList.remove('is-ready');
    }
    var center = link.offsetLeft + link.offsetWidth / 2;
    navDot.style.setProperty('--dot-x', center + 'px');
    if (instant) {
      void navDot.offsetWidth;
      nav.classList.add('is-ready');
    }
  }

  function setActiveNav(id, instant) {
    var nextLink = null;
    navLinks.forEach(function (link) {
      if (link.getAttribute('data-section') === id) {
        link.setAttribute('aria-current', 'location');
        nextLink = link;
      } else {
        link.removeAttribute('aria-current');
      }
    });
    if (nextLink && (nextLink !== activeLink || instant)) {
      activeLink = nextLink;
      moveDot(nextLink, Boolean(instant));
    }
  }

  function unlockClickScroll() {
    if (!isClickScrolling) return;
    isClickScrolling = false;
    window.clearTimeout(clickScrollTimer);
    window.removeEventListener('scrollend', unlockClickScroll);
  }

  function lockClickScroll() {
    isClickScrolling = true;
    window.clearTimeout(clickScrollTimer);
    window.removeEventListener('scrollend', unlockClickScroll);
    window.addEventListener('scrollend', unlockClickScroll, { once: true, passive: true });
    clickScrollTimer = window.setTimeout(unlockClickScroll, 900);
  }

  navLinks.forEach(function (link) {
    link.addEventListener('click', function () {
      var id = link.getAttribute('data-section');
      if (!id) return;
      lockClickScroll();
      setActiveNav(id, false);
    });
  });

  function updateActiveNav() {
    if (isClickScrolling || !sections.length) return;
    var line = window.innerHeight * 0.3;
    var active = sections[0];
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
      active = sections[sections.length - 1];
    } else {
      sections.forEach(function (section) {
        if (section.getBoundingClientRect().top <= line) active = section;
      });
    }
    if (active) setActiveNav(active.id, false);
  }

  if (sections.length) setActiveNav(sections[0].id, true);

  window.addEventListener('scroll', updateActiveNav, { passive: true });
  window.addEventListener('resize', function () {
    if (activeLink) moveDot(activeLink, true);
  }, { passive: true });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () {
      if (activeLink) moveDot(activeLink, true);
    });
    if (document.fonts.addEventListener) {
      document.fonts.addEventListener('loadingdone', function () {
        if (activeLink) moveDot(activeLink, true);
      });
    }
  }

  if ('IntersectionObserver' in window) {
    var navObserver = new IntersectionObserver(updateActiveNav, {
      rootMargin: '-20% 0px -35% 0px',
      threshold: 0
    });
    sections.forEach(function (section) { navObserver.observe(section); });
  }
})();
