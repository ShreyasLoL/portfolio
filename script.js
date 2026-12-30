/* ============================================================
   Display cadence unit: passive Hz detector & adaptive motion scale
   ============================================================ */
(function () {
  'use strict';

  if (!window.requestAnimationFrame || !window.matchMedia) return;

  var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (prefersReducedMotion.matches) return;

  var root = document.documentElement;
  var TARGET_SAMPLES = 22;
  var MAX_FRAMES = TARGET_SAMPLES * 3;
  var MIN_DT = 2;
  var MAX_DT = 50;

  var rafId = 0;
  var resizeTimer = 0;
  var incomplete = false;
  var dppxQuery = null;

  function classifyHz(measured) {
    if (measured <= 48) return { hz: 30, tier: 'low', scale: 0.80 };
    if (measured <= 70) return { hz: 60, tier: '60', scale: 0.94 };
    if (measured <= 105) return { hz: 90, tier: '90', scale: 1.00 };
    if (measured <= 134) return { hz: 120, tier: '120', scale: 1.06 };
    if (measured <= 190) return { hz: 144, tier: '144', scale: 1.10 };
    return { hz: 240, tier: '240', scale: 1.14 };
  }

  function applyMeasurement(deltas) {
    var sorted = deltas.slice().sort(function (a, b) { return a - b; });
    var trim = Math.floor(sorted.length * 0.2);
    var core = sorted.length > trim * 2 + 1
      ? sorted.slice(trim, sorted.length - trim)
      : sorted;
    var mid = core.length >> 1;
    var medianDt = (core.length % 2 === 1)
      ? core[mid]
      : (core[mid - 1] + core[mid]) * 0.5;
    if (!(medianDt > 0) || !isFinite(medianDt)) return false;

    var measured = Math.round(1000 / medianDt);
    var info = classifyHz(measured);
    root.dataset.hz = String(info.hz);
    root.dataset.hzTier = info.tier;
    root.style.setProperty('--motion-scale', String(info.scale));
    window.__displayHz = {
      hz: info.hz,
      tier: info.tier,
      scale: info.scale,
      measured: measured
    };
    return true;
  }

  function cancelSample() {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function sampleDisplayHz() {
    cancelSample();
    if (prefersReducedMotion.matches) {
      incomplete = false;
      return;
    }
    if (document.hidden) {
      incomplete = true;
      return;
    }

    incomplete = false;
    var deltas = [];
    var lastTs = 0;
    var frames = 0;

    function step(ts) {
      rafId = 0;
      if (prefersReducedMotion.matches) {
        incomplete = false;
        return;
      }
      if (document.hidden) {
        incomplete = true;
        return;
      }

      if (lastTs) {
        frames += 1;
        var dt = ts - lastTs;
        if (dt >= MIN_DT && dt <= MAX_DT) {
          deltas.push(dt);
        }
      }
      lastTs = ts;

      if (deltas.length >= TARGET_SAMPLES) {
        applyMeasurement(deltas);
        return;
      }
      if (frames >= MAX_FRAMES) {
        if (deltas.length >= 5) {
          applyMeasurement(deltas);
        } else {
          incomplete = true;
        }
        return;
      }

      rafId = window.requestAnimationFrame(step);
    }

    rafId = window.requestAnimationFrame(step);
  }

  function onDppxChange() {
    watchDppx();
    sampleDisplayHz();
  }

  function watchDppx() {
    if (dppxQuery) {
      if (dppxQuery.removeEventListener) {
        dppxQuery.removeEventListener('change', onDppxChange);
      } else if (dppxQuery.removeListener) {
        dppxQuery.removeListener(onDppxChange);
      }
      dppxQuery = null;
    }
    var dpr = window.devicePixelRatio || 1;
    dppxQuery = window.matchMedia('(resolution: ' + dpr + 'dppx)');
    if (dppxQuery.addEventListener) {
      dppxQuery.addEventListener('change', onDppxChange);
    } else if (dppxQuery.addListener) {
      dppxQuery.addListener(onDppxChange);
    }
  }

  watchDppx();

  window.addEventListener('resize', function () {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(sampleDisplayHz, 500);
  }, { passive: true });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (rafId) {
        cancelSample();
        incomplete = true;
      }
    } else if (incomplete) {
      sampleDisplayHz();
    }
  });

  if (document.hidden) {
    incomplete = true;
  } else {
    // Wait for first paint before measuring frame cadence.
    rafId = window.requestAnimationFrame(function () {
      rafId = 0;
      sampleDisplayHz();
    });
  }
})();

function getMotionScale() {
  var s = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--motion-scale'));
  return (s > 0 && isFinite(s)) ? s : 1;
}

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
    light: '/assets/sounds/synth-on.mp3',
    dark: '/assets/sounds/synth-off.mp3'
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

    var transition = document.startViewTransition(function () {
      applyTheme(next);
      saveTheme(next);
    });

    var reveal = null;
    var ease = getComputedStyle(root).getPropertyValue('--ease').trim() || 'cubic-bezier(0.22, 1, 0.36, 1)';

    transition.ready
      .then(function () {
        // To light: new layer spreads outward from the button like rays.
        // To dark: old (light) layer on top is pulled back into the button.
        // fill: 'forwards' holds the end frame until the pseudo tree is torn down.
        reveal = root.animate(
          { clipPath: toDark ? [fullPage, atButton] : [atButton, fullPage] },
          {
            duration: Math.round(600 * getMotionScale()),
            easing: ease,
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
    var contentEl = document.getElementById('sheet-content');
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
    var sheetContentAnim = null;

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
      if (sheetContentAnim) {
        sheetContentAnim.cancel();
        sheetContentAnim = null;
      }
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

    function stepSheet(delta, opts) {
      opts = opts || {};
      if (!cards.length || currentIndex < 0) return;
      var next = (currentIndex + delta + cards.length) % cards.length;
      if (sheetContentAnim) {
        sheetContentAnim.cancel();
        sheetContentAnim = null;
      }
      renderSheet(next);
      if (!opts.instant && !prefersReducedMotion.matches && contentEl && contentEl.animate) {
        var shift = delta > 0 ? 10 : -10;
        var ease = getComputedStyle(document.documentElement).getPropertyValue('--ease').trim() || 'cubic-bezier(0.22, 1, 0.36, 1)';
        sheetContentAnim = contentEl.animate(
          [
            { opacity: 0.45, transform: 'translate3d(' + shift + 'px, 0, 0)' },
            { opacity: 1, transform: 'translate3d(0, 0, 0)' }
          ],
          { duration: Math.round(160 * getMotionScale()), easing: ease }
        );
      }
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

      // Pointer-tracked spotlight sheen on fine pointers (frame-rate-independent lerp)
      if (media && finePointer.matches && !prefersReducedMotion.matches) {
        var rafId = 0;
        var lastTs = 0;
        var curX = 0;
        var curY = 0;
        var targetX = 0;
        var targetY = 0;
        var hasPos = false;

        function applySpotlight() {
          media.style.setProperty('--mx', curX.toFixed(1) + 'px');
          media.style.setProperty('--my', curY.toFixed(1) + 'px');
        }

        function stopSpotlight() {
          if (rafId) {
            window.cancelAnimationFrame(rafId);
            rafId = 0;
          }
          lastTs = 0;
        }

        function tickSpotlight(ts) {
          rafId = 0;
          var dtSec = lastTs ? (ts - lastTs) / 1000 : 1 / 60;
          if (dtSec < 0) dtSec = 0;
          else if (dtSec > 0.05) dtSec = 0.05;
          lastTs = ts;

          var dx = targetX - curX;
          var dy = targetY - curY;
          if (Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) {
            curX = targetX;
            curY = targetY;
            applySpotlight();
            lastTs = 0;
            return;
          }

          var alpha = 1 - Math.exp(-18 * dtSec);
          curX += dx * alpha;
          curY += dy * alpha;
          if (Math.abs(targetX - curX) < 0.25 && Math.abs(targetY - curY) < 0.25) {
            curX = targetX;
            curY = targetY;
            applySpotlight();
            lastTs = 0;
            return;
          }

          applySpotlight();
          rafId = window.requestAnimationFrame(tickSpotlight);
        }

        card.addEventListener('pointerenter', function (e) {
          if (e.pointerType !== 'mouse') return;
          stopSpotlight();
          var r = media.getBoundingClientRect();
          targetX = e.clientX - r.left;
          targetY = e.clientY - r.top;
          curX = targetX;
          curY = targetY;
          hasPos = true;
          applySpotlight();
        }, { passive: true });

        card.addEventListener('pointermove', function (e) {
          if (e.pointerType !== 'mouse') return;
          var r = media.getBoundingClientRect();
          targetX = e.clientX - r.left;
          targetY = e.clientY - r.top;
          if (!hasPos) {
            curX = targetX;
            curY = targetY;
            hasPos = true;
            applySpotlight();
            return;
          }
          if (!rafId) {
            lastTs = 0;
            rafId = window.requestAnimationFrame(tickSpotlight);
          }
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
        stepSheet(1, { instant: true });
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepSheet(-1, { instant: true });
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
   Masthead & Topbar unit: scroll states and one-shot entrance
   ============================================================ */
(function () {
  'use strict';

  var root = document.documentElement;
  var topbar = document.querySelector('.topbar');
  var heroName = document.getElementById('hero-name');
  var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!topbar) return;

  function syncTopbar() {
    var y = window.scrollY;
    root.classList.toggle('is-scrolled', y > 12);
    if (heroName) {
      var topbarH = parseFloat(getComputedStyle(root).getPropertyValue('--height-topbar')) || 80;
      var rect = heroName.getBoundingClientRect();
      root.classList.toggle('is-past-hero', rect.bottom <= topbarH - 8);
    } else {
      root.classList.toggle('is-past-hero', y > 120);
    }
  }

  window.addEventListener('scroll', syncTopbar, { passive: true });
  window.addEventListener('resize', syncTopbar, { passive: true });
  window.addEventListener('load', syncTopbar, { passive: true });
  syncTopbar();

  var backToTop = document.querySelector('.back-to-top');
  if (backToTop) {
    backToTop.addEventListener('click', function () {
      window.scrollTo({
        top: 0,
        behavior: prefersReducedMotion.matches ? 'auto' : 'smooth'
      });
    });
  }

  if (!prefersReducedMotion.matches && window.scrollY === 0) {
    [
      document.querySelector('.hero-identity'),
      document.querySelector('.hero-quote'),
      document.querySelector('.hero-actions')
    ].filter(Boolean).forEach(function (el) {
      el.classList.add('is-entering');
      el.addEventListener('animationend', function () {
        el.classList.remove('is-entering');
      }, { once: true });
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
   Ambient field unit: viewport-fixed isoluminant burgundy corner veil
   ============================================================ */
(function () {
  'use strict';

  var canvas = document.querySelector('.ambient-field');
  if (!canvas || !canvas.getContext) return;

  var ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;

  var BASE_ABGR = (255 << 24) | (11 << 16) | (10 << 8) | 10; // #0A0A0B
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

  // Precompute isoluminant RGB + dither-mix fields once on a 128x128 grid.
  var fieldR = new Float32Array(GRID * GRID);
  var fieldG = new Float32Array(GRID * GRID);
  var fieldB = new Float32Array(GRID * GRID);
  var fieldMix = new Float32Array(GRID * GRID);

  (function buildFields() {
    for (var gy = 0; gy < GRID; gy++) {
      var ny = gy / GRID_MAX;
      var rowOff = gy * GRID;

      for (var gx = 0; gx < GRID; gx++) {
        var nx = gx / GRID_MAX;

        // 2-step domain warp for organic smoky fume veils.
        var w1x = (fbm2(nx * 2.1 + 1.3, ny * 2.0 + 0.7, 17) - 0.5) * 0.30;
        var w1y = (fbm2(nx * 2.1 + 5.7, ny * 2.0 + 3.9, 41) - 0.5) * 0.26;
        var ux = nx + w1x;
        var uy = ny + w1y;

        var w2x = (fbm2(ux * 3.0 + 2.4, uy * 2.7 + 1.1, 83) - 0.5) * 0.14;
        var w2y = (fbm2(ux * 3.0 + 7.1, uy * 2.7 + 4.6, 107) - 0.5) * 0.12;
        var vx = ux + w2x;
        var vy = uy + w2y;

        // Soft smoky veil ribbons (gentle ridge + fBm body).
        var nBody = fbm2(vx * 2.4 + 1.8, vy * 2.1 + 1.2, 67);
        var veil = 1 - Math.abs(fbm2(vx * 2.8 + 4.3, vy * 2.5 + 2.7, 131) - 0.5) * 1.4;
        if (veil < 0) veil = 0;
        var fumeTex = 0.62 + 0.38 * (0.55 * nBody + 0.45 * veil);

        // Option A: elliptical top-left corner veil melting into uniform #0A0A0B.
        var d = Math.hypot(ux * 1.18, uy * 1.55);
        var corner = 1 - smoothstep5(0.05, 0.96, d);
        var density = corner * fumeTex;
        if (density > 1) density = 1;
        else if (density < 0) density = 0;

        // Isoluminant 3-tone wine-smoke targets (all within ~0.6 luma of #0A0A0B's 10.07):
        //   0.0 -> midnight plum-garnet  (17.5, 7.6, 15.8)
        //   0.5 -> aged claret burgundy  (22.5, 6.8, 11.4)
        //   1.0 -> smoked oxblood-ember  (20.5, 7.8,  9.6)
        var hMix = fbm2(vx * 1.8 + 9.2, vy * 1.7 + 3.4, 173);
        var tR, tG, tB;
        if (hMix < 0.5) {
          var t0 = hMix * 2;
          tR = 17.5 + (22.5 - 17.5) * t0;
          tG = 7.6 + (6.8 - 7.6) * t0;
          tB = 15.8 + (11.4 - 15.8) * t0;
        } else {
          var t1 = (hMix - 0.5) * 2;
          tR = 22.5 + (20.5 - 22.5) * t1;
          tG = 6.8 + (7.8 - 6.8) * t1;
          tB = 11.4 + (9.6 - 11.4) * t1;
        }

        var idx = rowOff + gx;
        fieldR[idx] = 10.0 + (tR - 10.0) * density;
        fieldG[idx] = 10.0 + (tG - 10.0) * density;
        fieldB[idx] = 11.0 + (tB - 11.0) * density;
        // Pure flat #0A0A0B beyond the veil (mix=0); smooth TPDF dither across the entire corner veil.
        fieldMix[idx] = density <= 0.002 ? 0 : (density < 0.12 ? density / 0.12 : 1.0);
      }
    }
  })();

  // Precompute 128x128 orthogonal IGN TPDF dither LUT tuned for ultra-low luma smoothness.
  var LUT_SIZE = 128;
  var LUT_MASK = LUT_SIZE - 1;
  var ditherR = new Float32Array(LUT_SIZE * LUT_SIZE);
  var ditherG = new Float32Array(LUT_SIZE * LUT_SIZE);
  var ditherB = new Float32Array(LUT_SIZE * LUT_SIZE);

  (function buildDitherLUT() {
    for (var ly = 0; ly < LUT_SIZE; ly++) {
      var ry1 = 0.00583715 * ly;
      var ry2 = 0.06711056 * ly;
      var row = ly * LUT_SIZE;

      for (var lx = 0; lx < LUT_SIZE; lx++) {
        var p1 = 0.06711056 * lx + ry1;
        p1 = (p1 - (p1 | 0)) * 52.9829189;
        var n1 = p1 - (p1 | 0);

        var p2 = 0.00583715 * lx + ry2;
        p2 = (p2 - (p2 | 0)) * 52.9829189;
        var n2 = p2 - (p2 | 0);

        var tpdf = (n1 + n2 - 1.0) * 0.78;
        var k = row + lx;
        ditherR[k] = tpdf;
        ditherG[k] = tpdf * 0.85;
        ditherB[k] = tpdf * 0.92;
      }
    }
  })();

  var rowR = new Float32Array(GRID);
  var rowG = new Float32Array(GRID);
  var rowB = new Float32Array(GRID);
  var rowMix = new Float32Array(GRID);

  var lastW = 0;
  var lastH = 0;
  var resizeTimer = 0;

  function renderAmbient() {
    var t0 = window.performance && window.performance.now ? window.performance.now() : 0;
    var vw = window.innerWidth || 1280;
    var vh = window.innerHeight || 900;
    var w = Math.max(320, Math.min(vw, 1920));
    var h = Math.max(480, Math.min(vh, 1200));
    lastW = w;
    lastH = h;

    canvas.width = w;
    canvas.height = h;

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

        var ri = r < 0 ? 0 : (r > 26 ? 26 : ((r + 0.5) | 0));
        var gi = g < 0 ? 0 : (g > 12 ? 12 : ((g + 0.5) | 0));
        var bi = b < 0 ? 0 : (b > 18 ? 18 : ((b + 0.5) | 0));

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
    var nextH = Math.max(480, Math.min(window.innerHeight || 900, 1200));
    if (Math.abs(nextW - lastW) < 80 && Math.abs(nextH - lastH) < 120) return;
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(renderAmbient, 250);
  }, { passive: true });
})();

/* ============================================================
   Email menu unit: client picker popover and copy-to-clipboard
   ============================================================ */
(function () {
  'use strict';

  var wrap = document.querySelector('.email-menu-wrap');
  var trigger = wrap ? wrap.querySelector('.email-trigger') : null;
  var menu = document.getElementById('email-menu');
  if (!wrap || !trigger || !menu) return;

  var rawHref = (trigger.getAttribute('href') || '').trim();
  var email = (trigger.getAttribute('data-email') || '').trim()
    || (rawHref.indexOf('mailto:') === 0 ? rawHref.slice(7).split('?')[0].trim() : '');
  var items = Array.prototype.slice.call(menu.querySelectorAll('.email-menu-item'));
  var copyBtn = menu.querySelector('[data-email-copy]');
  var copyLabel = copyBtn ? copyBtn.querySelector('.email-copy-label') : null;
  var copyHint = copyBtn ? copyBtn.querySelector('.email-menu-hint') : null;
  var defaultCopyLabel = copyLabel ? copyLabel.textContent : 'Copy email';
  var defaultCopyHint = copyHint ? copyHint.textContent : 'copy';
  var resetTimer = 0;
  var closeTimer = 0;
  var instantRaf = 0;

  if (email) {
    var encoded = encodeURIComponent(email);
    var gmail = menu.querySelector('[data-email-client="gmail"]');
    var outlook = menu.querySelector('[data-email-client="outlook"]');
    var mailto = menu.querySelector('[data-email-client="mailto"]');
    if (gmail) gmail.href = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + encoded;
    if (outlook) outlook.href = 'https://outlook.live.com/mail/0/deeplink/compose?to=' + encoded;
    if (mailto) mailto.href = 'mailto:' + email;
    trigger.href = 'mailto:' + email;
  }

  function isOpen() {
    return menu.classList.contains('is-open');
  }

  function clearInstant() {
    if (instantRaf) {
      window.cancelAnimationFrame(instantRaf);
      instantRaf = 0;
    }
    menu.classList.remove('is-instant');
  }

  function finishInstant() {
    void menu.offsetWidth;
    instantRaf = window.requestAnimationFrame(function () {
      instantRaf = 0;
      menu.classList.remove('is-instant');
    });
  }

  function openMenu(focusFirst, instant) {
    window.clearTimeout(closeTimer);
    clearInstant();
    if (instant) {
      menu.classList.add('is-instant');
    }
    wrap.classList.add('is-open');
    menu.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    menu.setAttribute('aria-hidden', 'false');
    menu.inert = false;
    if (instant) finishInstant();
    if (focusFirst && items.length) {
      items[0].focus();
    }
  }

  function closeMenu(restoreFocus, instant) {
    window.clearTimeout(closeTimer);
    if (!isOpen()) return;
    clearInstant();
    if (instant) {
      menu.classList.add('is-instant');
    }
    wrap.classList.remove('is-open');
    menu.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
    menu.setAttribute('aria-hidden', 'true');
    menu.inert = true;
    if (instant) finishInstant();
    if (restoreFocus) {
      trigger.focus();
    }
  }

  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } catch (e) { }
    document.body.removeChild(ta);
  }

  function markCopied() {
    if (!copyBtn) return;
    window.clearTimeout(resetTimer);
    window.clearTimeout(closeTimer);
    copyBtn.classList.add('is-copied');
    if (copyLabel) copyLabel.textContent = 'Copied \u2713';
    if (copyHint) copyHint.textContent = 'copied';
    closeTimer = window.setTimeout(function () {
      closeMenu(false);
    }, 900);
    resetTimer = window.setTimeout(function () {
      copyBtn.classList.remove('is-copied');
      if (copyLabel) copyLabel.textContent = defaultCopyLabel;
      if (copyHint) copyHint.textContent = defaultCopyHint;
    }, 1600);
  }

  trigger.addEventListener('click', function (e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    if (isOpen()) {
      closeMenu(false);
    } else {
      openMenu(false);
    }
  });

  trigger.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      openMenu(true, true);
    }
  });

  items.forEach(function (item) {
    if (item.tagName === 'A') {
      item.addEventListener('click', function () {
        closeMenu(false);
      });
    }
  });

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      if (!email) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(email).then(markCopied, function () {
          fallbackCopy(email);
          markCopied();
        });
      } else {
        fallbackCopy(email);
        markCopied();
      }
    });
  }

  menu.addEventListener('keydown', function (e) {
    if (!items.length) return;
    var idx = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1) % items.length].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length].focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0].focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1].focus();
    }
  });

  document.addEventListener('pointerdown', function (e) {
    if (isOpen() && !wrap.contains(e.target)) {
      closeMenu(false);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen()) {
      e.preventDefault();
      closeMenu(true, true);
    }
  });
})();

/* ============================================================
   Local time unit: Bengaluru 12-hour AM/PM IST clock
   ============================================================ */
(function () {
  'use strict';

  var timeEl = document.querySelector('.hero-time');
  if (!timeEl || !window.Intl || !Intl.DateTimeFormat) return;

  var tz = timeEl.getAttribute('data-tz') || 'Asia/Kolkata';
  var displayFmt = null;
  var isoFmt = null;
  try {
    displayFmt = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
    isoFmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    });
  } catch (e) {
    return;
  }

  var alignTimer = 0;
  var tickTimer = 0;

  function render() {
    var now = new Date();
    var formatted = displayFmt.format(now).replace(/[\u00a0\u202f]/g, ' ') + ' IST';
    if (timeEl.textContent !== formatted) {
      timeEl.textContent = formatted;
    }
    var hhmm = isoFmt.format(now);
    if (timeEl.getAttribute('datetime') !== hhmm) {
      timeEl.setAttribute('datetime', hhmm);
    }
    return now;
  }

  function stopTimers() {
    if (alignTimer) {
      window.clearTimeout(alignTimer);
      alignTimer = 0;
    }
    if (tickTimer) {
      window.clearInterval(tickTimer);
      tickTimer = 0;
    }
  }

  function startTimers(now) {
    stopTimers();
    if (document.hidden) return;
    var delay = (60 - now.getSeconds()) * 1000 + 250;
    alignTimer = window.setTimeout(function () {
      alignTimer = 0;
      if (document.hidden) return;
      render();
      tickTimer = window.setInterval(function () {
        if (document.hidden) {
          stopTimers();
          return;
        }
        render();
      }, 60000);
    }, delay);
  }

  var initial = render();
  startTimers(initial);

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      stopTimers();
    } else {
      var now = render();
      startTimers(now);
    }
  });
})();
