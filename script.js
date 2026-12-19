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
   Work unit: bento grid spotlight, monograph sheet, and links
   ============================================================ */
(function () {
  'use strict';

  var workSection = document.getElementById('work');
  var bento = document.querySelector('.work-bento');
  var sheet = document.getElementById('project-sheet');
  var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

  if (bento && sheet) {
    var cards = Array.prototype.slice.call(bento.querySelectorAll('.bento-card[data-slug]'));
    var panelEl = sheet.querySelector('.project-sheet-panel');
    var indexEl = document.getElementById('sheet-index');
    var mediaEl = document.getElementById('sheet-media');
    var titleEl = document.getElementById('sheet-title');
    var metaEl = document.getElementById('sheet-meta');
    var linksEl = document.getElementById('sheet-links');
    var bodyEl = document.getElementById('sheet-body');
    var prevBtn = sheet.querySelector('[data-sheet-prev]');
    var nextBtn = sheet.querySelector('[data-sheet-next]');
    var closeEls = sheet.querySelectorAll('[data-sheet-close]');

    var currentIndex = -1;
    var lastTrigger = null;

    function pad2(n) {
      return n < 10 ? '0' + n : String(n);
    }

    function cardIndexForHash(hash) {
      var raw = String(hash || '').replace(/^#/, '').toLowerCase();
      if (!raw) return -1;
      if (raw.indexOf('work/') === 0) raw = raw.slice(5);
      for (var i = 0; i < cards.length; i++) {
        if ((cards[i].getAttribute('data-slug') || '').toLowerCase() === raw) return i;
      }
      return -1;
    }

    function replaceHash(nextHash) {
      if (!window.history || !window.history.replaceState) return;
      if (window.location.hash !== nextHash) {
        try {
          window.history.replaceState(null, '', nextHash);
        } catch (e) { }
      }
    }

    function renderSheet(index) {
      var card = cards[index];
      if (!card) return;
      currentIndex = index;

      if (indexEl) {
        indexEl.textContent = pad2(index + 1) + ' / ' + pad2(cards.length);
      }

      if (mediaEl) {
        mediaEl.innerHTML = '';
        var srcMedia = card.querySelector('.bento-media');
        if (srcMedia) {
          var clone = srcMedia.cloneNode(true);
          clone.style.removeProperty('--mx');
          clone.style.removeProperty('--my');
          mediaEl.appendChild(clone);
        }
      }

      var titleLink = card.querySelector('.bento-title-link');
      if (titleEl) {
        titleEl.textContent = titleLink
          ? titleLink.childNodes[0].textContent.trim()
          : (card.getAttribute('data-slug') || '');
      }

      var meta = card.querySelector('.bento-meta');
      if (metaEl) metaEl.textContent = meta ? meta.textContent.trim() : '';

      var detail = card.querySelector('.bento-detail');
      if (linksEl) {
        linksEl.innerHTML = '';
        var srcLinks = detail ? detail.querySelector('.work-links') : null;
        if (srcLinks) {
          var clonedLinks = srcLinks.cloneNode(true);
          clonedLinks.querySelectorAll('.work-link[data-url]').forEach(function (link) {
            var url = link.getAttribute('data-url').trim();
            if (!url) return;
            link.href = url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.hidden = false;
          });
          while (clonedLinks.firstChild) linksEl.appendChild(clonedLinks.firstChild);
        }
      }

      if (bodyEl) {
        bodyEl.innerHTML = '';
        var srcBody = detail ? detail.querySelector('.work-body') : null;
        if (srcBody) {
          var clonedBody = srcBody.cloneNode(true);
          while (clonedBody.firstChild) bodyEl.appendChild(clonedBody.firstChild);
        }
      }

      if (panelEl) panelEl.scrollTop = 0;
    }

    function openSheet(index, opts) {
      opts = opts || {};
      if (index < 0 || index >= cards.length) return;
      if (!sheet.classList.contains('is-open')) {
        lastTrigger = opts.trigger || document.activeElement;
      }
      renderSheet(index);
      sheet.classList.add('is-open');
      sheet.setAttribute('aria-hidden', 'false');
      document.documentElement.classList.add('is-sheet-open');
      if (!opts.skipUrl) {
        var slug = cards[index].getAttribute('data-slug');
        if (slug) replaceHash('#' + slug);
      }
      if (panelEl && !opts.skipFocus) {
        panelEl.focus({ preventScroll: true });
      }
    }

    function closeSheet(opts) {
      opts = opts || {};
      if (!sheet.classList.contains('is-open')) return;
      sheet.classList.remove('is-open');
      sheet.setAttribute('aria-hidden', 'true');
      document.documentElement.classList.remove('is-sheet-open');
      if (!opts.skipUrl && cardIndexForHash(window.location.hash) >= 0) {
        replaceHash('#work');
      }
      if (lastTrigger && typeof lastTrigger.focus === 'function' && !opts.skipFocus) {
        lastTrigger.focus({ preventScroll: true });
      }
      lastTrigger = null;
    }

    function stepSheet(delta) {
      if (!cards.length || currentIndex < 0) return;
      var next = (currentIndex + delta + cards.length) % cards.length;
      renderSheet(next);
      var slug = cards[next].getAttribute('data-slug');
      if (slug) replaceHash('#' + slug);
    }

    cards.forEach(function (card, idx) {
      var openBtn = card.querySelector('.bento-open');
      var media = card.querySelector('.bento-media');
      if (openBtn) {
        openBtn.addEventListener('click', function () {
          openSheet(idx, { trigger: openBtn });
        });
      }
      if (media) {
        media.addEventListener('click', function () {
          openSheet(idx, { trigger: openBtn || media });
        });
      }

      // Pointer-tracked spotlight sheen on fine pointers (rAF-throttled)
      if (media && finePointer.matches && !prefersReducedMotion.matches) {
        var rafId = 0;
        var lastX = 0;
        var lastY = 0;
        card.addEventListener('pointermove', function (e) {
          if (e.pointerType !== 'mouse') return;
          lastX = e.clientX;
          lastY = e.clientY;
          if (rafId) return;
          rafId = window.requestAnimationFrame(function () {
            rafId = 0;
            var r = media.getBoundingClientRect();
            media.style.setProperty('--mx', (lastX - r.left).toFixed(1) + 'px');
            media.style.setProperty('--my', (lastY - r.top).toFixed(1) + 'px');
          });
        }, { passive: true });
      }
    });

    closeEls.forEach(function (el) {
      el.addEventListener('click', function () { closeSheet(); });
    });
    if (prevBtn) prevBtn.addEventListener('click', function () { stepSheet(-1); });
    if (nextBtn) nextBtn.addEventListener('click', function () { stepSheet(1); });

    document.addEventListener('keydown', function (event) {
      if (!sheet.classList.contains('is-open')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeSheet();
        return;
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepSheet(1);
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepSheet(-1);
        return;
      }
      if (event.key === 'Tab' && panelEl) {
        var focusables = Array.prototype.slice.call(
          panelEl.querySelectorAll('a[href], button:not([hidden]):not([disabled]), [tabindex]:not([tabindex="-1"])')
        ).filter(function (el) { return !el.hidden && el.offsetParent !== null; });
        if (!focusables.length) return;
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === panelEl)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    });

    function scrollToWorkSection(instant) {
      if (!workSection) return;
      var topbarH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--height-topbar')) || 80;
      var targetY = Math.max(0, workSection.offsetTop - topbarH);
      window.scrollTo({
        top: targetY,
        behavior: (instant || prefersReducedMotion.matches) ? 'auto' : 'smooth'
      });
    }

    var initialIdx = cardIndexForHash(window.location.hash);
    if (initialIdx >= 0) {
      window.requestAnimationFrame(function () {
        scrollToWorkSection(true);
        openSheet(initialIdx, { skipUrl: true });
      });
    }

    window.addEventListener('hashchange', function () {
      var matched = cardIndexForHash(window.location.hash);
      if (matched >= 0) {
        scrollToWorkSection(false);
        openSheet(matched, { skipUrl: true });
      } else if (sheet.classList.contains('is-open')) {
        closeSheet({ skipUrl: true });
      }
    });
  }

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
    work.querySelector('.work-bento')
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

/* ============================================================
   Ambient field unit: one-time dithered obsidian-plum pixel canvas
   ============================================================ */
(function () {
  'use strict';

  var canvas = document.querySelector('.ambient-field');
  if (!canvas || !canvas.getContext) return;

  var ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;

  var BASE = 11; // #0B0B0B
  var BASE_ABGR = (255 << 24) | (BASE << 16) | (BASE << 8) | BASE;
  var GRID = 128;
  var GRID_MAX = GRID - 1;

  function hash2(ix, iy, seed) {
    var n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function smoothstep(t) {
    return t * t * (3 - 2 * t);
  }

  function smoothstep5(edge0, edge1, x) {
    var t = (x - edge0) / (edge1 - edge0);
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  function valueNoise2D(x, y, seed) {
    var x0 = Math.floor(x);
    var y0 = Math.floor(y);
    var fx = smoothstep(x - x0);
    var fy = smoothstep(y - y0);

    var a = hash2(x0, y0, seed);
    var b = hash2(x0 + 1, y0, seed);
    var c = hash2(x0, y0 + 1, seed);
    var d = hash2(x0 + 1, y0 + 1, seed);

    var ab = a + (b - a) * fx;
    var cd = c + (d - c) * fx;
    return ab + (cd - ab) * fy;
  }

  function fbm2(x, y, seed) {
    return 0.68 * valueNoise2D(x, y, seed)
      + 0.32 * valueNoise2D(x * 2.13 + 3.7, y * 2.13 + 1.9, seed + 29);
  }

  function pool(nx, ny, cx, cy, rx, ry) {
    var dx = (nx - cx) / rx;
    var dy = (ny - cy) / ry;
    var dist2 = dx * dx + dy * dy;
    if (dist2 >= 1) return 0;
    var t = 1 - dist2;
    return t * t * (3 - 2 * t);
  }

  // Precompute target RGB + mix fields once on 128x128 grid (avoids 3.24M ramp evals).
  var fieldR = new Float32Array(GRID * GRID);
  var fieldG = new Float32Array(GRID * GRID);
  var fieldB = new Float32Array(GRID * GRID);
  var fieldMix = new Float32Array(GRID * GRID);

  (function buildFields() {
    for (var gy = 0; gy < GRID; gy++) {
      var ny = gy / GRID_MAX;
      var fadeY = 1 - smoothstep5(0.24, 0.96, ny);
      var rowOff = gy * GRID;

      for (var gx = 0; gx < GRID; gx++) {
        var nx = gx / GRID_MAX;

        // 1-step domain warp so the canopy forms organic silk ribbons instead of circles.
        var wx = (fbm2(nx * 2.4 + 1.1, ny * 2.4 + 0.7, 17) - 0.5) * 0.42;
        var wy = (fbm2(nx * 2.4 + 6.3, ny * 2.4 + 4.1, 41) - 0.5) * 0.36;
        var ux = nx + wx;
        var uy = ny + wy;

        var rib = fbm2(ux * 2.8 + 2.1, uy * 2.4 + 1.5, 67);
        var organic = 0.42 + 0.72 * rib;

        var pA = pool(ux, uy, 0.14, 0.14, 0.62, 0.50) * 0.96;
        var pB = pool(ux, uy, 0.86, 0.22, 0.58, 0.52) * 0.92;
        var pC = pool(ux, uy, 0.50, 0.06, 0.52, 0.36) * 0.58;
        var canopy = 1 - (1 - pA) * (1 - pB) * (1 - pC);

        // Gently richer in outer margins so center hero type stays calm.
        var centerDist = Math.abs(nx - 0.5) * 2.0;
        var flank = 0.80 + 0.24 * (centerDist < 1 ? centerDist : 1);

        var d = canopy * organic * flank * fadeY;
        if (d > 1) d = 1;
        else if (d < 0) d = 0;

        var hv = fbm2(ux * 2.2 + 8.4, uy * 2.2 + 3.1, 103) + (0.5 - ux) * 0.22;
        if (hv > 1) hv = 1;
        else if (hv < 0) hv = 0;

        // 4-stop ultra-dark midnight ramp: indigo (0) -> obsidian violet (0.35) -> plum (0.70) -> wine-black (1.0).
        var dR, dG, dB;
        if (hv < 0.35) {
          var t0 = hv / 0.35;
          dR = 2.8 + (5.6 - 2.8) * t0;
          dG = 0.8 + (0.7 - 0.8) * t0;
          dB = 11.2 + (11.8 - 11.2) * t0;
        } else if (hv < 0.70) {
          var t1 = (hv - 0.35) / 0.35;
          dR = 5.6 + (7.0 - 5.6) * t1;
          dG = 0.7 + (0.6 - 0.7) * t1;
          dB = 11.8 + (10.6 - 11.8) * t1;
        } else {
          var t2 = (hv - 0.70) / 0.30;
          dR = 7.0 + (7.4 - 7.0) * t2;
          dG = 0.6 + (0.5 - 0.6) * t2;
          dB = 10.6 + (8.4 - 10.6) * t2;
        }

        var idx = rowOff + gx;
        fieldR[idx] = BASE + dR * d;
        fieldG[idx] = BASE + dG * d;
        fieldB[idx] = BASE + dB * d;
        fieldMix[idx] = d <= 0.002 ? 0 : (d < 0.357143 ? d * 2.8 : 1.0);
      }
    }
  })();

  // Precompute 128x128 orthogonal IGN + R2 isoluminant chromatic dither LUT once (<0.5ms).
  var LUT_SIZE = 128;
  var LUT_MASK = LUT_SIZE - 1;
  var ditherR = new Float32Array(LUT_SIZE * LUT_SIZE);
  var ditherG = new Float32Array(LUT_SIZE * LUT_SIZE);
  var ditherB = new Float32Array(LUT_SIZE * LUT_SIZE);

  (function buildDitherLUT() {
    for (var ly = 0; ly < LUT_SIZE; ly++) {
      var ry1 = 0.00583715 * ly;
      var ry2 = 0.06711056 * ly;
      var ry3 = 0.56984029 * ly;
      var ry4 = 0.75487767 * ly + 0.371;
      var row = ly * LUT_SIZE;

      for (var lx = 0; lx < LUT_SIZE; lx++) {
        var p1 = 0.06711056 * lx + ry1;
        p1 = (p1 - (p1 | 0)) * 52.9829189;
        var n1 = p1 - (p1 | 0);

        var p2 = 0.00583715 * lx + ry2;
        p2 = (p2 - (p2 | 0)) * 52.9829189;
        var n2 = p2 - (p2 | 0);

        var p3 = 0.75487767 * lx + ry3;
        var n3 = p3 - (p3 | 0);

        var p4 = 0.56984029 * lx + ry4;
        var n4 = p4 - (p4 | 0);

        var luma = (n1 + n2 - 1.0) * 0.85;
        var hueA = (n3 - 0.5) * 2.4;
        var hueB = (n4 - 0.5) * 1.4;

        var k = row + lx;
        ditherR[k] = luma * 0.9 + hueA * 0.65 + hueB * 0.55;
        ditherG[k] = luma * 0.35 - hueB * 0.25;
        ditherB[k] = luma * 1.05 - hueA * 0.55 + hueB * 0.85;
      }
    }
  })();

  var rowR = new Float32Array(GRID);
  var rowG = new Float32Array(GRID);
  var rowB = new Float32Array(GRID);
  var rowMix = new Float32Array(GRID);

  var lastW = 0;
  var resizeTimer = 0;

  function renderAmbient() {
    var t0 = window.performance && window.performance.now ? window.performance.now() : 0;
    var vw = window.innerWidth || 1280;
    var vh = window.innerHeight || 900;
    var w = Math.max(320, Math.min(vw, 1920));
    var h = Math.min(Math.max(Math.round(vh * 2.5), 1800), 2600);
    h = Math.min(h, Math.max(1600, document.documentElement.scrollHeight || h));
    lastW = w;

    canvas.width = w;
    canvas.height = h;
    canvas.style.height = h + 'px';

    var imgData = ctx.createImageData(w, h);
    var pixels = new Uint32Array(imgData.data.buffer);

    var scaleX = GRID_MAX / (w > 1 ? w - 1 : 1);
    var scaleY = GRID_MAX / (h > 1 ? h - 1 : 1);

    // Precompute horizontal grid indices & fractions once.
    var gx0Arr = new Int32Array(w);
    var gx1Arr = new Int32Array(w);
    var fxArr = new Float32Array(w);
    for (var px = 0; px < w; px++) {
      var gxf = px * scaleX;
      var gx0 = gxf | 0;
      gx0Arr[px] = gx0;
      gx1Arr[px] = gx0 < GRID_MAX ? gx0 + 1 : GRID_MAX;
      fxArr[px] = gxf - gx0;
    }

    for (var y = 0; y < h; y++) {
      var gyf = y * scaleY;
      var gy0 = gyf | 0;
      var gy1 = gy0 < GRID_MAX ? gy0 + 1 : GRID_MAX;
      var fy = gyf - gy0;
      var invFy = 1 - fy;

      var gRow0 = gy0 * GRID;
      var gRow1 = gy1 * GRID;
      var pRow = y * w;

      // Vertical scanline interpolation once per row (128 cells instead of w pixels).
      var rowMaxMix = 0;
      for (var gx = 0; gx < GRID; gx++) {
        var i0 = gRow0 + gx;
        var i1 = gRow1 + gx;
        var m = fieldMix[i0] * invFy + fieldMix[i1] * fy;
        rowMix[gx] = m;
        if (m > rowMaxMix) rowMaxMix = m;
        rowR[gx] = fieldR[i0] * invFy + fieldR[i1] * fy;
        rowG[gx] = fieldG[i0] * invFy + fieldG[i1] * fy;
        rowB[gx] = fieldB[i0] * invFy + fieldB[i1] * fy;
      }

      if (rowMaxMix <= 0.005) {
        pixels.fill(BASE_ABGR, pRow, pRow + w);
        continue;
      }

      var lutRow = (y & LUT_MASK) << 7;

      for (var x = 0; x < w; x++) {
        var gxA = gx0Arr[x];
        var gxB = gx1Arr[x];
        var fx = fxArr[x];

        var m0 = rowMix[gxA];
        var mix = m0 + (rowMix[gxB] - m0) * fx;
        if (mix <= 0.005) {
          pixels[pRow + x] = BASE_ABGR;
          continue;
        }

        var r0 = rowR[gxA];
        var g0 = rowG[gxA];
        var b0 = rowB[gxA];
        var lutIdx = lutRow | (x & LUT_MASK);

        var r = r0 + (rowR[gxB] - r0) * fx + ditherR[lutIdx] * mix;
        var g = g0 + (rowG[gxB] - g0) * fx + ditherG[lutIdx] * mix;
        var b = b0 + (rowB[gxB] - b0) * fx + ditherB[lutIdx] * mix;

        var ri = r < 10 ? 10 : (r > 22 ? 22 : ((r + 0.5) | 0));
        var gi = g < 10 ? 10 : (g > 14 ? 14 : ((g + 0.5) | 0));
        var bi = b < 10 ? 10 : (b > 27 ? 27 : ((b + 0.5) | 0));

        pixels[pRow + x] = (255 << 24) | (bi << 16) | (gi << 8) | ri;
      }
    }

    ctx.putImageData(imgData, 0, 0);
    if (t0) {
      canvas.dataset.renderMs = (window.performance.now() - t0).toFixed(1);
    }
  }

  // Always schedule after first paint so FCP is unblocked; CSS fallback covers dark frame 0.
  window.requestAnimationFrame(renderAmbient);

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function (e) {
    if (e.matches && !lastW) renderAmbient();
  });

  window.addEventListener('resize', function () {
    var nextW = Math.max(320, Math.min(window.innerWidth || 1280, 1920));
    if (Math.abs(nextW - lastW) < 80) return;
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(renderAmbient, 250);
  }, { passive: true });
})();
