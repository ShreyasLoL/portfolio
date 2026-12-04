/* ============================================================
   Theme unit: toggle, persistence, and circular reveal
   ============================================================ */
(function () {
  'use strict';

  var toggle = document.querySelector('.theme-toggle');
  if (!toggle) return;

  var root = document.documentElement;
  var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var activeTransition = null;
  var activeReveal = null;
  var switchToken = 0;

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
  var cachedBg = {};
  var toggleOrigin = null;
  var colorTxEls = document.querySelectorAll('a, .work-tab, .minor-title');

  function suppressColorTransitions(off) {
    var val = off ? 'none' : '';
    for (var i = 0; i < colorTxEls.length; i++) {
      colorTxEls[i].style.transition = val;
    }
  }

  function measureToggleOrigin() {
    var rect = toggle.getBoundingClientRect();
    var x = rect.left + rect.width / 2;
    var y = rect.top + rect.height / 2;
    var radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    ) + 2;
    toggleOrigin = { x: x, y: y, radius: radius };
    return toggleOrigin;
  }

  window.addEventListener('resize', function () {
    toggleOrigin = null;
  }, { passive: true });

  /** Point the browser chrome at the active --color-bg (cached per theme). */
  function syncThemeColor(name) {
    var key = name || effectiveTheme();
    var bg = cachedBg[key];
    if (!bg) {
      bg = getComputedStyle(root).getPropertyValue('--color-bg').trim();
      if (!bg) return;
      cachedBg[key] = bg;
    }
    for (var i = 0; i < themeColorMetas.length; i++) {
      themeColorMetas[i].setAttribute('content', bg);
    }
  }

  /** Apply a theme by name ('light' | 'dark'). */
  function applyTheme(name) {
    root.setAttribute('data-theme', name);
    syncThemeColor(name);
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
          } catch (e) {}
        })
        .catch(function () {});
    } catch (e) {
      // Audio unavailable — never block theme toggle.
    }
  }

  toggle.addEventListener('pointerenter', preloadThemeSounds);
  toggle.addEventListener('focus', preloadThemeSounds);

  toggle.addEventListener('pointerdown', function (e) {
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
    var next = effectiveTheme() === 'dark' ? 'light' : 'dark';
    var toDark = next === 'dark';

    if (pointerTriggered) {
      pointerTriggered = false;
      if (pointerResetTimer) {
        clearTimeout(pointerResetTimer);
        pointerResetTimer = 0;
      }
    } else {
      playSprite(next, 'full', pickSampleIndex(next));
    }

    // No View Transitions support — instant switch.
    if (!document.startViewTransition) {
      applyTheme(next);
      saveTheme(next);
      return;
    }

    // Interrupt any active transition cleanly so rapid toggles reverse immediately.
    if (activeReveal) {
      try { activeReveal.cancel(); } catch (e) {}
      activeReveal = null;
    }
    if (activeTransition) {
      try { activeTransition.skipTransition(); } catch (e) {}
      activeTransition = null;
    }

    var token = ++switchToken;
    var saveTimer = 0;

    // Suppress color transitions strictly on ~18 interactive text elements across the snapshot.
    suppressColorTransitions(true);

    if (prefersReducedMotion.matches) {
      var fadeTransition = document.startViewTransition(function () {
        root.setAttribute('data-theme', next);
      });
      activeTransition = fadeTransition;

      fadeTransition.ready
        .then(function () {
          if (token !== switchToken) return;
          activeReveal = root.animate(
            { opacity: [0, 1] },
            {
              duration: 260,
              easing: 'cubic-bezier(0.37, 0, 0.63, 1)',
              fill: 'forwards',
              pseudoElement: '::view-transition-new(root)'
            }
          );
          requestAnimationFrame(function () {
            if (token === switchToken) suppressColorTransitions(false);
          });
          saveTimer = setTimeout(function () {
            saveTheme(next);
          }, 60);
        })
        .catch(function () {});

      function cleanupFade() {
        if (token !== switchToken) return;
        if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; }
        suppressColorTransitions(false);
        saveTheme(next);
        syncThemeColor(next);
        if (activeReveal) {
          try { activeReveal.cancel(); } catch (e) {}
          activeReveal = null;
        }
        activeTransition = null;
      }

      fadeTransition.finished.then(cleanupFade, cleanupFade);
      return;
    }

    var origin = toggleOrigin || measureToggleOrigin();
    var atButton = 'circle(0px at ' + origin.x + 'px ' + origin.y + 'px)';
    var fullPage = 'circle(' + origin.radius.toFixed(2) + 'px at ' + origin.x + 'px ' + origin.y + 'px)';

    // Mutate only data-theme inside the snapshot callback — zero <html> class churn
    // and zero synchronous layout/style/IO work during frame 0.
    var transition = document.startViewTransition(function () {
      root.setAttribute('data-theme', next);
    });
    activeTransition = transition;

    transition.ready
      .then(function () {
        if (token !== switchToken) return;
        // Unified 800ms easeInOutSine across both directions: smooth on 144Hz and 60Hz,
        // synchronized with the 790ms synth-on / synth-off sprite tail.
        activeReveal = root.animate(
          { clipPath: toDark ? [fullPage, atButton] : [atButton, fullPage] },
          {
            duration: 800,
            easing: 'cubic-bezier(0.37, 0, 0.63, 1)',
            fill: 'forwards',
            pseudoElement: toDark
              ? '::view-transition-old(root)'
              : '::view-transition-new(root)'
          }
        );
        requestAnimationFrame(function () {
          if (token === switchToken) suppressColorTransitions(false);
        });
        saveTimer = setTimeout(function () {
          saveTheme(next);
        }, 60);
      })
      .catch(function () {});

    function cleanup() {
      if (token !== switchToken) return;
      if (saveTimer) { clearTimeout(saveTimer); saveTimer = 0; }
      suppressColorTransitions(false);
      saveTheme(next);
      syncThemeColor(next);
      // Cancel the animation on cleanup so fill: forwards does not leak
      // onto pseudo-elements of subsequent transitions.
      if (activeReveal) {
        try { activeReveal.cancel(); } catch (e) {}
        activeReveal = null;
      }
      activeTransition = null;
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

  var tabs = Array.prototype.slice.call(tablist.querySelectorAll('[role="tab"]'));
  var activeTab = tabs.filter(function (tab) {
    return tab.getAttribute('aria-selected') === 'true';
  })[0] || tabs[0];
  var underline = tablist.querySelector('.work-tab-underline');
  var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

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

  function setTab(tab, moveFocus) {
    if (!tab || tab === activeTab) {
      if (moveFocus && tab) tab.focus();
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
      oldPanel.style.setProperty('--panel-x', String(-dir));
      syncPanelState(oldPanel, false);
    }
    if (nextPanel) {
      if (parseFloat(getComputedStyle(nextPanel).opacity) <= 0.05) {
        nextPanel.classList.add('is-staging');
        nextPanel.style.setProperty('--panel-x', String(dir));
        void nextPanel.offsetWidth;
        nextPanel.classList.remove('is-staging');
      }
      syncPanelState(nextPanel, true);
    }

    moveUnderline(tab, false);
    if (moveFocus) tab.focus();
  }

  panels.classList.add('is-enhanced');
  panels.querySelectorAll('.work-panel').forEach(function (panel) {
    var selected = panel.id === activeTab.getAttribute('aria-controls');
    panel.hidden = false;
    syncPanelState(panel, selected);
  });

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

  window.addEventListener('resize', function () { moveUnderline(activeTab, true); }, { passive: true });
  moveUnderline(activeTab, true);

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { moveUnderline(activeTab, true); });
  }

  panels.querySelectorAll('.work-link[data-url]').forEach(function (link) {
    var url = link.getAttribute('data-url').trim();
    if (!url) return;
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.hidden = false;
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
document.addEventListener('touchstart', function () {}, { passive: true });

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
    work.querySelector('.work-panels')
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
