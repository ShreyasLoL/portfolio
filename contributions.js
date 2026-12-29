/* ============================================================
   Contribution grid unit (section 01)
   ============================================================

   Data contract (GitHub GraphQL contributionCalendar shape):
     {
       totalContributions: number,
       weeks: [ { contributionDays: [ { date: "YYYY-MM-DD",
                                        contributionCount: number,
                                        weekday: 0-6 } ] } ]
     }
   Snapshot metadata is ignored. loadCalendar() owns the data location. */
(function () {
  'use strict';

  var root = document.querySelector('.contrib');
  if (!root) return;

  var grid = root.querySelector('.contrib-grid');
  var scroller = root.querySelector('.contrib-scroll');
  var monthsContainer = root.querySelector('.contrib-months');
  var tooltip = root.querySelector('.contrib-tooltip');
  var totalEl = root.querySelector('.contrib-total');
  var readoutEl = root.querySelector('.contrib-readout');
  var weekdayEls = root.querySelectorAll('.contrib-weekday');
  var live = root.querySelector('.contrib-live');
  var prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var TOOLTIP_GAP = 6;
  var TOOLTIP_OPEN_DELAY_MS = 140;
  var TOOLTIP_WARM_WINDOW_MS = 400;
  var ENTER_WAVE_MS = 850;
  var CACHE_KEY = 'gh-contrib-v1';
  var CACHE_TTL = 30 * 60 * 1000;
  var LIVE_TIMEOUT_MS = 3500;
  var LEVEL_ENUM = {
    NONE: 0,
    FIRST_QUARTILE: 1,
    SECOND_QUARTILE: 2,
    THIRD_QUARTILE: 3,
    FOURTH_QUARTILE: 4
  };

  /* ---- Data layer ---- */

  function readCache() {
    try {
      var raw = sessionStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.cal || (Date.now() - parsed.ts) > CACHE_TTL) return null;
      return parsed.cal;
    } catch (e) {
      return null;
    }
  }

  function writeCache(cal) {
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), cal: cal }));
    } catch (e) { }
  }

  function normalizeLivePayload(data) {
    if (!data || !Array.isArray(data.contributions) || !data.contributions.length) {
      throw new Error('Unexpected live calendar shape');
    }
    var weeks = [];
    var week = null;
    var sum = 0;

    data.contributions.forEach(function (entry) {
      if (!entry || !entry.date) return;
      var weekday = new Date(entry.date + 'T00:00:00Z').getUTCDay();
      if (weekday === 0 || week === null) {
        week = { contributionDays: [] };
        weeks.push(week);
      }
      var count = Number(entry.count) || 0;
      sum += count;
      var lvl = (typeof entry.level === 'number' && entry.level >= 0 && entry.level <= 4)
        ? entry.level
        : null;
      week.contributionDays.push({
        date: entry.date,
        contributionCount: count,
        weekday: weekday,
        level: lvl
      });
    });

    if (!weeks.length) throw new Error('Empty live weeks');

    var total = (data.total && typeof data.total.lastYear === 'number')
      ? data.total.lastYear
      : sum;

    return { totalContributions: total, weeks: weeks };
  }

  function loadStaticFallback() {
    return fetch(root.getAttribute('data-src'), { cache: 'no-cache' }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
  }

  /** Resolve to a calendar object: fresh session cache -> live CORS API -> static JSON fallback. */
  function loadCalendar() {
    var cached = readCache();
    if (cached) return Promise.resolve(cached);

    var liveUrl = root.getAttribute('data-live-src');
    if (!liveUrl) return loadStaticFallback();

    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, LIVE_TIMEOUT_MS) : 0;

    return fetch(liveUrl, controller ? { signal: controller.signal } : undefined)
      .then(function (res) {
        if (timer) clearTimeout(timer);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        var cal = normalizeLivePayload(data);
        writeCache(cal);
        return cal;
      })
      .catch(function () {
        if (timer) clearTimeout(timer);
        return loadStaticFallback();
      });
  }

  /* ---- Helpers ---- */

  /** "1 contribution" / "12 contributions" */
  function countLabel(n) {
    return n.toLocaleString('en-US') + (n === 1 ? ' contribution' : ' contributions');
  }

  /** "2026-10-07" -> "Oct 07, 2026" (string-based, so no timezone drift). */
  function formatDate(iso) {
    var p = iso.split('-');
    return MONTHS[Number(p[1]) - 1] + ' ' + p[2] + ', ' + p[0];
  }

  /** Quartile thresholds of the non-zero counts. */
  function thresholds(days) {
    var nz = days
      .map(function (d) { return d.count; })
      .filter(function (c) { return c > 0; })
      .sort(function (a, b) { return a - b; });
    if (!nz.length) return [Infinity, Infinity, Infinity];
    function q(p) { return nz[Math.floor(p * (nz.length - 1))]; }
    return [q(0.25), q(0.5), q(0.75)];
  }

  function levelFor(count, t) {
    if (count <= 0) return 0;
    if (count <= t[0]) return 1;
    if (count <= t[1]) return 2;
    if (count <= t[2]) return 3;
    return 4;
  }

  /* ---- Rendering ---- */

  var days = [];     // flat list in date order
  var byPos = {};    // "col:weekday" -> index into days
  var numWeeks = 53;
  var monthByKey = {};
  var activeMonthEl = null;
  var activeWeekdayEl = null;
  var activeDaysCount = 0;
  var bestStreakCount = 0;
  var levelStats = [];

  function setReadout(parts) {
    if (!readoutEl) return;
    while (readoutEl.firstChild) readoutEl.removeChild(readoutEl.firstChild);
    parts.forEach(function (part) {
      if (part.strong) {
        var span = document.createElement('span');
        span.className = 'contrib-readout-val';
        span.textContent = part.text;
        readoutEl.appendChild(span);
      } else {
        readoutEl.appendChild(document.createTextNode(part.text));
      }
    });
  }

  function showDefaultReadout() {
    var parts = [
      { strong: true, text: activeDaysCount.toLocaleString('en-US') },
      { text: activeDaysCount === 1 ? ' active day' : ' active days' }
    ];
    if (bestStreakCount > 0) {
      parts.push({ text: ' \u00B7 ' });
      parts.push({ strong: true, text: bestStreakCount.toLocaleString('en-US') + 'd' });
      parts.push({ text: ' best streak' });
    }
    setReadout(parts);
  }

  function showLevelReadout(lvl) {
    var s = levelStats[lvl];
    if (!s) {
      showDefaultReadout();
      return;
    }
    if (lvl === 0) {
      setReadout([
        { strong: true, text: s.count.toLocaleString('en-US') },
        { text: s.count === 1 ? ' quiet day \u00B7 0 / day' : ' quiet days \u00B7 0 / day' }
      ]);
      return;
    }
    var range = s.min === s.max ? String(s.min) : s.min + '\u2013' + s.max;
    setReadout([
      { strong: true, text: s.count.toLocaleString('en-US') },
      { text: (s.count === 1 ? ' day \u00B7 ' : ' days \u00B7 ') + range + ' / day' }
    ]);
  }

  function clearCrosshair() {
    if (activeMonthEl) {
      activeMonthEl.classList.remove('is-axis-active');
      activeMonthEl = null;
    }
    if (activeWeekdayEl) {
      activeWeekdayEl.classList.remove('is-axis-active');
      activeWeekdayEl = null;
    }
  }

  function setCrosshair(d) {
    clearCrosshair();
    if (!d) return;
    var mEl = monthByKey[d.date.slice(0, 7)] || null;
    var wEl = weekdayEls[d.weekday] || null;
    if (mEl) {
      mEl.classList.add('is-axis-active');
      activeMonthEl = mEl;
    }
    if (wEl && wEl.textContent) {
      wEl.classList.add('is-axis-active');
      activeWeekdayEl = wEl;
    }
  }

  function render(cal) {
    if (!cal || !Array.isArray(cal.weeks) || !cal.weeks.length) {
      throw new Error('Unexpected calendar shape');
    }

    numWeeks = cal.weeks.length;
    root.style.setProperty('--cg-cols', String(numWeeks));

    cal.weeks.forEach(function (week, col) {
      (week.contributionDays || []).forEach(function (day) {
        var weekday = Number(day.weekday);
        if (!(weekday >= 0 && weekday <= 6)) {
          weekday = new Date(day.date + 'T00:00:00Z').getUTCDay();
        }
        var lvl = null;
        if (typeof day.level === 'number' && day.level >= 0 && day.level <= 4) {
          lvl = day.level;
        } else if (day.contributionLevel && LEVEL_ENUM[day.contributionLevel] !== undefined) {
          lvl = LEVEL_ENUM[day.contributionLevel];
        }
        byPos[col + ':' + weekday] = days.length;
        days.push({
          date: day.date,
          count: Number(day.contributionCount) || 0,
          weekday: weekday,
          level: lvl,
          computedLevel: 0,
          col: col,
          el: null
        });
      });
    });

    if (!days.length) throw new Error('No days');

    var t = thresholds(days);
    var frag = document.createDocumentFragment();
    levelStats = [0, 1, 2, 3, 4].map(function () {
      return { count: 0, min: Infinity, max: 0 };
    });
    var run = 0;
    activeDaysCount = 0;
    bestStreakCount = 0;

    days.forEach(function (d, i) {
      var lvl = levelFor(d.count, t);
      d.computedLevel = lvl;
      var st = levelStats[lvl];
      st.count += 1;
      if (d.count < st.min) st.min = d.count;
      if (d.count > st.max) st.max = d.count;
      if (d.count > 0) {
        activeDaysCount += 1;
        run += 1;
        if (run > bestStreakCount) bestStreakCount = run;
      } else {
        run = 0;
      }

      var el = document.createElement('span');
      el.className = 'contrib-cell';
      el.setAttribute('aria-hidden', 'true');
      el.setAttribute('data-level', lvl);
      el.setAttribute('data-i', i);
      el.style.gridColumn = d.col + 1;
      el.style.gridRow = d.weekday + 1;
      el.style.setProperty('--col', d.col);
      el.style.setProperty('--row', d.weekday);
      if (d.count > 0) {
        el.classList.add('is-clickable');
      }
      d.el = el;
      frag.appendChild(el);
    });

    // Today marker: most recent cell gets a 1px outline
    days[days.length - 1].el.classList.add('is-today');

    grid.appendChild(frag);

    // Month labels: position above first week containing day 1 of each month (skip partial first month)
    monthByKey = {};
    if (monthsContainer) {
      monthsContainer.innerHTML = '';
      var lastCol = -10;
      cal.weeks.forEach(function (week, col) {
        var daysInWeek = week.contributionDays || [];
        if (!daysInWeek.length) return;
        var firstDayOfMonth = null;
        for (var k = 0; k < daysInWeek.length; k++) {
          var dateParts = daysInWeek[k].date.split('-');
          var dayNum = Number(dateParts[2]);
          if (dayNum === 1) {
            firstDayOfMonth = daysInWeek[k];
            break;
          }
        }
        if (firstDayOfMonth) {
          if (col - lastCol >= 3 && col <= numWeeks - 2) {
            var mParts = firstDayOfMonth.date.split('-');
            var mName = MONTHS[Number(mParts[1]) - 1];
            var mSpan = document.createElement('span');
            mSpan.className = 'contrib-month';
            mSpan.textContent = mName;
            mSpan.style.gridColumnStart = col + 1;
            monthsContainer.appendChild(mSpan);
            monthByKey[firstDayOfMonth.date.slice(0, 7)] = mSpan;
            lastCol = col;
          }
        }
      });
    }

    var total = typeof cal.totalContributions === 'number'
      ? cal.totalContributions
      : days.reduce(function (s, d) { return s + d.count; }, 0);

    while (totalEl.firstChild) totalEl.removeChild(totalEl.firstChild);
    var numSpan = document.createElement('span');
    numSpan.className = 'contrib-total-num';
    numSpan.textContent = total.toLocaleString('en-US');
    totalEl.appendChild(numSpan);
    totalEl.appendChild(document.createTextNode((total === 1 ? ' contribution' : ' contributions') + ' in the last year'));

    showDefaultReadout();
    grid.setAttribute('role', 'img');
    grid.setAttribute('aria-label', countLabel(total) + ' in the last year');
    grid.tabIndex = 0;

    updateFit();
    // When the grid scrolls (narrow screens), start at the most recent weeks.
    scroller.scrollLeft = scroller.scrollWidth;
  }

  /** Size cells from container width on desktop so it fills the frame edge-to-edge. */
  function updateFit() {
    var isDesktop = window.matchMedia('(min-width: 721px)').matches;
    var availW = scroller.clientWidth;
    var cs = getComputedStyle(root);
    var gutter = parseFloat(cs.getPropertyValue('--cg-label-w')) || 34;
    var gap = parseFloat(cs.getPropertyValue('--cg-gap')) || 3;
    if (isDesktop && availW >= 580) {
      var cellW = ((availW - gutter) - (numWeeks - 1) * gap) / numWeeks;
      root.style.setProperty('--cg-cell', cellW + 'px');
      scroller.classList.add('is-fit');
    } else {
      root.style.removeProperty('--cg-cell');
      scroller.classList.remove('is-fit');
    }
  }

  /* ---- Tooltip (fade + directional nudge, warm skip-delay) ---- */

  var tipOpenTimer = 0;
  var tipWarmUntil = 0;
  var enterTimer = 0;

  function clearEntering() {
    if (enterTimer) {
      window.clearTimeout(enterTimer);
      enterTimer = 0;
    }
    root.classList.remove('is-entering');
  }

  function clearTipTimer() {
    if (tipOpenTimer) {
      window.clearTimeout(tipOpenTimer);
      tipOpenTimer = 0;
    }
  }

  function isTipWarm() {
    return tooltip.classList.contains('is-active') || Date.now() < tipWarmUntil;
  }

  function tooltipText(d) {
    var label = d.count === 0 ? 'No contributions' : countLabel(d.count);
    return formatDate(d.date) + ' \u00B7 ' + label;
  }

  /** Show the tooltip for a day, clamped inside the column. */
  function showTooltip(i, instant) {
    var d = days[i];
    if (!d) return;
    clearTipTimer();
    while (tooltip.firstChild) tooltip.removeChild(tooltip.firstChild);
    var valSpan = document.createElement('span');
    valSpan.className = 'contrib-tooltip-val';
    valSpan.textContent = d.count === 0 ? 'No contributions' : countLabel(d.count);
    tooltip.appendChild(valSpan);
    tooltip.appendChild(document.createTextNode(' \u00B7 ' + formatDate(d.date)));

    var wrap = root.getBoundingClientRect();
    var cell = d.el.getBoundingClientRect();
    var tip = tooltip.getBoundingClientRect();
    var tw = tip.width;
    var th = tip.height;

    // Centered on the cell, clamped to the column's left and right edges.
    var x = cell.left - wrap.left + cell.width / 2 - tw / 2;
    x = Math.floor(Math.max(0, Math.min(x, wrap.width - tw)));

    // Above the cell; below it only if the viewport top would cut it off.
    var isBelow = cell.top - th - TOOLTIP_GAP < 0;
    var y = isBelow
      ? cell.bottom - wrap.top + TOOLTIP_GAP
      : cell.top - wrap.top - th - TOOLTIP_GAP;

    tooltip.classList.toggle('is-below', isBelow);
    tooltip.style.transform = 'translate(' + x + 'px, ' + Math.round(y) + 'px)';
    if (instant) {
      tooltip.setAttribute('data-instant', '');
    } else {
      tooltip.removeAttribute('data-instant');
    }
    tooltip.classList.add('is-active');
  }

  function scheduleTooltip(i) {
    clearTipTimer();
    if (isTipWarm()) {
      showTooltip(i, true);
      return;
    }
    tipOpenTimer = window.setTimeout(function () {
      tipOpenTimer = 0;
      showTooltip(i, false);
    }, TOOLTIP_OPEN_DELAY_MS);
  }

  function hideTooltip() {
    clearTipTimer();
    if (tooltip.classList.contains('is-active')) {
      tipWarmUntil = Date.now() + TOOLTIP_WARM_WINDOW_MS;
    }
    tooltip.removeAttribute('data-instant');
    tooltip.classList.remove('is-active');
  }

  /* ---- External link navigation ---- */

  function openDay(d) {
    if (d && d.count > 0) {
      var url = 'https://github.com/ShreyasLoL?tab=overview&from=' + d.date + '&to=' + d.date;
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  /* ---- Interaction ---- */

  var active = -1; // keyboard position

  function setActive(i) {
    if (active >= 0 && days[active]) days[active].el.classList.remove('is-active');
    active = i;
    var el = days[i].el;
    el.classList.add('is-active');

    // Keep the cell inside the scroll box without scrolling the page.
    var s = scroller.getBoundingClientRect();
    var c = el.getBoundingClientRect();
    var leftOffset = scroller.classList.contains('is-fit') ? 4 : 36;
    if (c.left < s.left + leftOffset) {
      scroller.scrollLeft -= s.left + leftOffset - c.left;
    } else if (c.right > s.right - 4) {
      scroller.scrollLeft += c.right - (s.right - 4);
    }

    showTooltip(i, true);
    setCrosshair(days[i]);
    live.textContent = tooltipText(days[i]);
  }

  function clearActive() {
    if (active >= 0 && days[active]) days[active].el.classList.remove('is-active');
  }

  function bindInteractions() {
    var pinnedLevel = null;

    // Pointer: delegated hover over cells (floating tooltip + axis crosshair).
    grid.addEventListener('pointerover', function (e) {
      var cell = e.target.closest('.contrib-cell');
      if (!cell || !grid.contains(cell)) return;
      var idx = Number(cell.getAttribute('data-i'));
      setCrosshair(days[idx]);
      if (e.pointerType === 'touch') {
        showTooltip(idx, isTipWarm());
      } else {
        scheduleTooltip(idx);
      }
    });

    // Touch fires pointerleave right after the tap; keep the tooltip until
    // the next tap elsewhere. With keyboard focus, fall back to its cell.
    grid.addEventListener('pointerleave', function (e) {
      if (e.pointerType === 'touch') return;
      clearTipTimer();
      if (document.activeElement === grid && active >= 0 && grid.matches(':focus-visible')) {
        showTooltip(active, true);
        setCrosshair(days[active]);
      } else {
        hideTooltip();
        clearCrosshair();
      }
    });

    document.addEventListener('pointerdown', function (e) {
      if (!grid.contains(e.target)) {
        hideTooltip();
        clearCrosshair();
      }
      if (pinnedLevel !== null && !e.target.closest('.contrib-swatches')) {
        pinnedLevel = null;
        root.removeAttribute('data-filter-level');
        showDefaultReadout();
      }
    });

    // Click: open GitHub overview for days with > 0 contributions
    grid.addEventListener('click', function (e) {
      var cell = e.target.closest('.contrib-cell');
      if (cell && grid.contains(cell)) {
        var idx = Number(cell.getAttribute('data-i'));
        openDay(days[idx]);
      }
    });

    // Keyboard: one tab stop, arrows move between days.
    grid.addEventListener('focus', function () {
      if (!grid.matches(':focus-visible')) return;
      setActive(active >= 0 ? active : days.length - 1);
    });

    grid.addEventListener('blur', function () {
      clearActive();
      hideTooltip();
      clearCrosshair();
    });

    grid.addEventListener('keydown', function (e) {
      if (active < 0) active = days.length - 1;
      var d = days[active];
      var next;

      switch (e.key) {
        case 'ArrowRight': next = byPos[(d.col + 1) + ':' + d.weekday]; break;
        case 'ArrowLeft':  next = byPos[(d.col - 1) + ':' + d.weekday]; break;
        case 'ArrowDown':  next = byPos[d.col + ':' + (d.weekday + 1)]; break;
        case 'ArrowUp':    next = byPos[d.col + ':' + (d.weekday - 1)]; break;
        case 'Home':       next = 0; break;
        case 'End':        next = days.length - 1; break;
        case 'Enter':      openDay(d); return;
        case 'Escape':     hideTooltip(); clearCrosshair(); return;
        default: return;
      }

      e.preventDefault();
      if (next !== undefined) setActive(next);
    });

    // Legend filter swatches
    var swatches = root.querySelectorAll('.contrib-swatches .contrib-cell');
    swatches.forEach(function (swatch) {
      var lvl = swatch.getAttribute('data-level');
      function startFilter() {
        clearEntering();
        clearCrosshair();
        root.setAttribute('data-filter-level', lvl);
        showLevelReadout(Number(lvl));
      }
      function stopFilter() {
        if (pinnedLevel !== null) {
          root.setAttribute('data-filter-level', pinnedLevel);
          showLevelReadout(Number(pinnedLevel));
        } else {
          root.removeAttribute('data-filter-level');
          showDefaultReadout();
        }
      }
      function togglePin() {
        clearEntering();
        clearCrosshair();
        if (pinnedLevel === lvl) {
          pinnedLevel = null;
          root.removeAttribute('data-filter-level');
          showDefaultReadout();
        } else {
          pinnedLevel = lvl;
          root.setAttribute('data-filter-level', lvl);
          showLevelReadout(Number(lvl));
        }
      }
      swatch.addEventListener('pointerenter', function (e) {
        if (e.pointerType === 'touch') return;
        startFilter();
      });
      swatch.addEventListener('pointerleave', function (e) {
        if (e.pointerType === 'touch') return;
        stopFilter();
      });
      swatch.addEventListener('click', togglePin);
      swatch.addEventListener('focus', startFilter);
      swatch.addEventListener('blur', stopFilter);
      swatch.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          pinnedLevel = null;
          root.removeAttribute('data-filter-level');
          showDefaultReadout();
          swatch.blur();
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          togglePin();
        }
      });
    });

    // Positions go stale when the grid scrolls or the layout changes.
    scroller.addEventListener('scroll', function () {
      clearTipTimer();
      hideTooltip();
    }, { passive: true });

    window.addEventListener('resize', function () {
      hideTooltip();
      updateFit();
    });
  }

  /* ---- Entrance ---- */

  function bindEntrance() {
    function reveal() {
      root.classList.add('is-visible');
      if (!prefersReducedMotion.matches) {
        root.classList.add('is-entering');
        enterTimer = window.setTimeout(clearEntering, ENTER_WAVE_MS);
      }
    }

    if (prefersReducedMotion.matches || !('IntersectionObserver' in window)) {
      reveal();
      return;
    }

    var observer = new IntersectionObserver(function (entries) {
      if (entries.some(function (entry) { return entry.isIntersecting; })) {
        reveal();
        observer.disconnect();
      }
    }, { threshold: 0.1 });

    observer.observe(root);
  }

  /* ---- Boot ---- */

  updateFit();

  loadCalendar()
    .then(function (cal) {
      render(cal);
      bindInteractions();
      bindEntrance();
    })
    .catch(function () {
      // On any failure, render nothing.
      root.hidden = true;
    });
})();
