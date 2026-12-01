(function () {
  'use strict';

  const THEME_STORAGE_KEY = 'theme';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function initTheme() {
    const mqDark = window.matchMedia('(prefers-color-scheme: dark)');
    const btn = document.getElementById('themeToggle');
    const themeColor = document.querySelector('meta[name="theme-color"]');

    function storedTheme() {
      try { return localStorage.getItem(THEME_STORAGE_KEY); } catch (e) { return null; }
    }

    function applyTheme(dark) {
      document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
      if (btn) btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
      if (themeColor) themeColor.setAttribute('content', dark ? '#16171a' : '#f6f5f2');
    }

    const stored = storedTheme();
    applyTheme(stored === 'dark' || (stored !== 'light' && mqDark.matches));

    // Follow the system setting until the visitor picks a theme explicitly.
    mqDark.addEventListener('change', function (e) {
      const s = storedTheme();
      if (s !== 'dark' && s !== 'light') applyTheme(e.matches);
    });

    if (btn) {
      btn.addEventListener('click', function () {
        const dark = document.documentElement.getAttribute('data-theme') !== 'dark';
        function commit() {
          applyTheme(dark);
          try { localStorage.setItem(THEME_STORAGE_KEY, dark ? 'dark' : 'light'); } catch (e) {}
        }
        // New theme expands as a circle from the toggle where View Transitions exist.
        if (!document.startViewTransition || reduceMotion) { commit(); return; }
        const r = btn.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
        document.startViewTransition(commit).ready.then(function () {
          document.documentElement.animate(
            { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + end + 'px at ' + x + 'px ' + y + 'px)'] },
            { duration: 420, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' }
          );
        }).catch(function () {});
      });
    }
  }

  // On wide layouts publication titles and authors stay on one line. The
  // ticker scrolls a clipped line into view: on hover for mouse users, on
  // keyboard focus, and on tap for touch screens.
  function initPublicationTickers() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var mqWide = window.matchMedia('(min-width: 769px)');
    var canHover = window.matchMedia('(hover: hover)').matches;
    var speedPxPerSec = 70;
    var returnSpeedPxPerSec = 48;
    var items = document.querySelectorAll('.pub-item');

    function lines(item) {
      return item.querySelectorAll('.title, .authors');
    }

    function cancelTick(item) {
      if (item._pubTickerRaf != null) {
        cancelAnimationFrame(item._pubTickerRaf);
        item._pubTickerRaf = null;
      }
    }

    function stopItemTicker(item) {
      cancelTick(item);
      item._pubTickerOn = false;
      item.classList.remove('pub-item--ticker-reveal');
      lines(item).forEach(function (el) { el.scrollLeft = 0; });
    }

    function animate(item, targets, durationFor, positionAt, done) {
      var startTs = null;
      function frame(ts) {
        if (!mqWide.matches) {
          stopItemTicker(item);
          return;
        }
        if (startTs === null) startTs = ts;
        var elapsed = ts - startTs;
        var allDone = true;
        targets.forEach(function (tgt) {
          var durMs = durationFor(tgt);
          var p = durMs <= 0 ? 1 : Math.min(1, elapsed / durMs);
          tgt.el.scrollLeft = positionAt(tgt, p);
          if (p < 1) allDone = false;
        });
        if (!allDone) {
          item._pubTickerRaf = requestAnimationFrame(frame);
        } else {
          item._pubTickerRaf = null;
          if (done) done();
        }
      }
      item._pubTickerRaf = requestAnimationFrame(frame);
    }

    function start(item) {
      cancelTick(item);
      if (!mqWide.matches) return;
      item._pubTickerOn = true;
      item.classList.add('pub-item--ticker-reveal');
      lines(item).forEach(function (el) { el.scrollLeft = 0; });

      var targets = [];
      lines(item).forEach(function (el) {
        var maxScroll = el.scrollWidth - el.clientWidth;
        if (maxScroll > 0) targets.push({ el: el, max: maxScroll });
      });
      if (!targets.length) return;

      animate(item, targets,
        function (t) { return (t.max / speedPxPerSec) * 1000; },
        function (t, p) { return t.max * p; });
    }

    function rewind(item) {
      cancelTick(item);
      item._pubTickerOn = false;
      if (!mqWide.matches) {
        stopItemTicker(item);
        return;
      }

      var targets = [];
      lines(item).forEach(function (el) {
        if (el.scrollLeft > 0) targets.push({ el: el, start: el.scrollLeft });
      });
      if (!targets.length) {
        item.classList.remove('pub-item--ticker-reveal');
        return;
      }

      animate(item, targets,
        function (t) { return (t.start / returnSpeedPxPerSec) * 1000; },
        function (t, p) { return t.start * (1 - p); },
        function () { item.classList.remove('pub-item--ticker-reveal'); });
    }

    mqWide.addEventListener('change', function () {
      if (!mqWide.matches) items.forEach(stopItemTicker);
    });

    items.forEach(function (item) {
      if (canHover) {
        item.addEventListener('mouseenter', function () { start(item); });
        item.addEventListener('mouseleave', function () {
          if (!item.contains(document.activeElement)) rewind(item);
        });
      }

      item.addEventListener('focusin', function () {
        if (!item._pubTickerOn) start(item);
      });
      item.addEventListener('focusout', function (e) {
        if (!item.contains(e.relatedTarget)) rewind(item);
      });

      if (!canHover) {
        var body = item.querySelector('.pub-body');
        if (body) {
          body.addEventListener('click', function () {
            if (!mqWide.matches) return;
            var on = item._pubTickerOn;
            items.forEach(function (other) {
              if (other !== item && other._pubTickerOn) rewind(other);
            });
            if (on) rewind(item); else start(item);
          });
        }
      }
    });

    if (!canHover) {
      document.addEventListener('click', function (e) {
        if (e.target.closest && e.target.closest('.pub-body')) return;
        items.forEach(function (item) {
          if (item._pubTickerOn) rewind(item);
        });
      });
    }
  }

  /* ---------- Research graph: drifting icons, agents that seek them out ---------- */
  function initResearchGraph() {
    var canvas = document.createElement('canvas');
    canvas.className = 'research-graph';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(canvas, document.body.firstChild);
    var ctx = canvas.getContext('2d');

    var VW = 0, VH = 0, dpr = 1, docH = 0, builtW = -1, builtH = -1;
    var nodes = [], adj = [], edges = [], agents = [];
    var running = false, lastTs = 0, clock = 0;
    var particles = [], respawns = [];
    var G = { step: 58, buckets: {}, hard: [] };   // layout grid, kept for relocating icons
    var DRIFT = 7;      // how far an icon may wander from its home position
    var SPEED = 46;     // agent speed in px/s while on screen

    function rng(seed) {
      return function () {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
    }
    function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) * 1.4; }

    // themes: data, security, hardware, agents
    var KINDS = ['db', 'table', 'tree', 'lock', 'key', 'shield', 'chip', 'server', 'ssd', 'bolt',
      'cloud', 'terminal', 'gear', 'graph', 'doc', 'search'];

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      VW = document.documentElement.clientWidth; VH = window.innerHeight;
      canvas.width = Math.round(VW * dpr); canvas.height = Math.round(VH * dpr);
      canvas.style.width = VW + 'px'; canvas.style.height = VH + 'px';
    }

    function hardRects() {
      var pad = DRIFT + 9, list = [];
      document.querySelectorAll('.avatar, .pub-btn, .theme-toggle').forEach(function (el) {
        var r = el.getBoundingClientRect();
        if (r.width) list.push({ x0: r.left - pad, y0: r.top + scrollY - pad, x1: r.right + pad, y1: r.bottom + scrollY + pad });
      });
      return list;
    }
    function inside(x, y, list) {
      for (var i = 0; i < list.length; i++) {
        var o = list[i];
        if (x > o.x0 && x < o.x1 && y > o.y0 && y < o.y1) return true;
      }
      return false;
    }
    function segBlocked(a, b, list) {
      for (var s = 1; s < 10; s++) {
        var t = s / 10;
        if (inside(a.hx + (b.hx - a.hx) * t, a.hy + (b.hy - a.hy) * t, list)) return true;
      }
      return false;
    }

    function build() {
      var oldNodes = nodes;
      builtW = VW;
      docH = Math.max(document.documentElement.scrollHeight, VH);
      builtH = docH;
      var rand = rng(616), hard = hardRects();
      var step = VW < 600 ? 44 : 58;
      nodes = [];
      var buckets = {};
      for (var gy = step * 0.5; gy < docH - 8; gy += step) {
        for (var gx = step * 0.5; gx < VW; gx += step) {
          var skip = rand() < 0.4, jx = rand(), jy = rand(), k = rand(), hue = rand();
          if (skip) continue;
          var x = gx + (jx - 0.5) * step * 0.7, y = gy + (jy - 0.5) * step * 0.7;
          if (y < 10 || y > docH - 10 || x < 10 || x > VW - 10 || inside(x, y, hard)) continue;
          var n = {
            id: nodes.length, hx: x, hy: y, ox: 0, oy: 0, vx: 0, vy: 0, x: x, y: y,
            kind: KINDS[Math.floor(k * KINDS.length)], hue: Math.floor(hue * 360),
            rot: 0, pulse: 0, caught: -99, alive: true, born: -99, eatBy: null, eatT: 0
          };
          // keep drift state when the page is rebuilt so nothing jumps
          var prev = oldNodes[n.id];
          if (prev && Math.abs(prev.hx - x) < 1 && Math.abs(prev.hy - y) < 1) {
            n.ox = prev.ox; n.oy = prev.oy; n.vx = prev.vx; n.vy = prev.vy; n.pulse = prev.pulse; n.caught = prev.caught;
            n.kind = prev.kind; n.hue = prev.hue; n.born = prev.born; n.rot = prev.rot;
            n.alive = prev.alive && !prev.eatBy;
            n.x = prev.x; n.y = prev.y;
          }
          nodes.push(n);
          var key = Math.floor(x / step) + ':' + Math.floor(y / step);
          (buckets[key] = buckets[key] || []).push(n.id);
        }
      }
      adj = nodes.map(function () { return []; });
      edges = [];
      G = { step: step, buckets: buckets, hard: hard };
      var seen = {}, maxD = step * 1.75;
      nodes.forEach(function (a, i) {
        var near = [], bx = Math.floor(a.hx / step), by = Math.floor(a.hy / step);
        for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
          (buckets[(bx + dx) + ':' + (by + dy)] || []).forEach(function (j) {
            if (j === i) return;
            var d = Math.hypot(a.hx - nodes[j].hx, a.hy - nodes[j].hy);
            if (d < maxD) near.push({ j: j, d: d });
          });
        }
        near.sort(function (p, q) { return p.d - q.d; });
        near.slice(0, 3).forEach(function (m) {
          var key = Math.min(i, m.j) + '-' + Math.max(i, m.j);
          if (seen[key] || segBlocked(a, nodes[m.j], hard)) return;
          seen[key] = 1;
          edges.push([i, m.j]);
          adj[i].push(m.j); adj[m.j].push(i);
        });
      });
      // agents keep their position across rebuilds; only their plan is dropped
      var want = VW < 600 ? 2 : 4;
      agents.forEach(function (ag) { ag.path = []; ag.target = -1; ag.at = -1; });
      while (agents.length > want) agents.pop();
      while (agents.length < want) {
        var s = randomNode(rand);
        if (s < 0) break;
        agents.push({ x: nodes[s].x, y: nodes[s].y, at: s, path: [], target: -1, wait: rand() * 1.2, trail: [], dir: 1, phase: agents.length * 1.7 });
      }
    }

    function randomNode(rand) {
      var vis = [];
      nodes.forEach(function (n, i) { if (n.hy > scrollY + 20 && n.hy < scrollY + VH - 20) vis.push(i); });
      if (!vis.length) return nodes.length ? 0 : -1;
      return vis[Math.floor(rand() * vis.length)];
    }

    function nearestNode(x, y) {
      var best = -1, bd = Infinity;
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        if (Math.abs(n.y - y) > 160) continue;
        var d = Math.hypot(n.x - x, n.y - y);
        if (d < bd) { bd = d; best = i; }
      }
      if (best < 0) {
        for (var j = 0; j < nodes.length; j++) {
          var dd = Math.hypot(nodes[j].x - x, nodes[j].y - y);
          if (dd < bd) { bd = dd; best = j; }
        }
      }
      return best;
    }

    // choose an on-screen icon nobody is heading for and that hasn't been visited lately
    // how much of an icon is currently on the canvas (0 = eaten, 1 = whole)
    function presence(n) {
      if (!n.alive) return 0;
      if (n.eatBy) return 1 - n.eatT;
      var t = (clock - n.born) / 0.5;
      return t >= 1 ? 1 : Math.max(0, t);
    }
    function edible(n) { return n.alive && !n.eatBy && clock - n.born > 0.5; }
    function easeOutBack(t) { var k = 1.9; t -= 1; return 1 + (k + 1) * t * t * t + k * t * t; }

    function burst(x, y, col) {
      for (var i = 0; i < 12; i++) {
        var a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 90;
        particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, decay: 1.2 + Math.random() * 0.8, col: col, sz: 1.4 + Math.random() * 1.6 });
      }
      particles.push({ ring: true, x: x, y: y, life: 1, decay: 2.2, col: col });
    }

    function bucketKey(x, y) { return Math.floor(x / G.step) + ':' + Math.floor(y / G.step); }
    function nearbyIds(x, y) {
      var out = [], bx = Math.floor(x / G.step), by = Math.floor(y / G.step);
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
        var b = G.buckets[(bx + dx) + ':' + (by + dy)];
        if (b) out.push.apply(out, b);
      }
      return out;
    }

    // a free spot anywhere on screen: clear of content badges, agents, other icons and the old spot
    function freeSpot(old) {
      var best = null, bestGap = -1;
      for (var k = 0; k < 50; k++) {
        var x = 14 + Math.random() * (VW - 28);
        var y = scrollY + 30 + Math.random() * (VH - 60);
        if (y > docH - 14 || inside(x, y, G.hard)) continue;
        if (Math.hypot(x - old.hx, y - old.hy) < 160) continue;
        if (agents.some(function (ag) { return Math.hypot(ag.x - x, ag.y - y) < 90; })) continue;
        var gap = Infinity;
        nearbyIds(x, y).forEach(function (j) {
          var m = nodes[j];
          if (m !== old && m.alive) gap = Math.min(gap, Math.hypot(m.hx - x, m.hy - y));
        });
        if (gap > G.step * 0.6) return { x: x, y: y };
        if (gap > bestGap) { bestGap = gap; best = { x: x, y: y }; }
      }
      return best;
    }

    function relocate(n, x, y) {
      var id = n.id, ob = G.buckets[bucketKey(n.hx, n.hy)];
      if (ob) { var at = ob.indexOf(id); if (at >= 0) ob.splice(at, 1); }
      adj[id].forEach(function (j) { adj[j] = adj[j].filter(function (k) { return k !== id; }); });
      adj[id] = [];
      edges = edges.filter(function (e) { return e[0] !== id && e[1] !== id; });
      // agents routed through the old spot re-plan from where they stand
      agents.forEach(function (ag) {
        if (ag.at === id) ag.at = -1;
        if (ag.path.indexOf(id) >= 0) { ag.path = []; ag.target = -1; ag.at = -1; }
      });
      n.hx = n.x = x; n.hy = n.y = y; n.ox = n.oy = n.vx = n.vy = 0;
      var key = bucketKey(x, y);
      (G.buckets[key] = G.buckets[key] || []).push(id);
      var near = [];
      nearbyIds(x, y).forEach(function (j) {
        if (j === id) return;
        var d = Math.hypot(nodes[j].hx - x, nodes[j].hy - y);
        if (d < G.step * 1.75) near.push({ j: j, d: d });
      });
      near.sort(function (p, q) { return p.d - q.d; });
      near.slice(0, 3).forEach(function (m) {
        if (segBlocked(n, nodes[m.j], G.hard)) return;
        edges.push([id, m.j]);
        adj[id].push(m.j); adj[m.j].push(id);
      });
    }

    function respawn() {
      var dead = [];
      nodes.forEach(function (n) { if (!n.alive && !n.eatBy) dead.push(n); });
      if (!dead.length) return;
      var m = dead[Math.floor(Math.random() * dead.length)];
      var spot = freeSpot(m);
      if (spot) relocate(m, spot.x, spot.y);
      m.alive = true; m.born = clock; m.eatBy = null; m.eatT = 0;
      m.kind = KINDS[Math.floor(Math.random() * KINDS.length)];
      m.hue = Math.floor(Math.random() * 360);
      m.pulse = 1;
    }


    function chooseTarget(ag) {
      var lo = scrollY + 30, hi = scrollY + VH - 30, best = -1, bestScore = -Infinity;
      var taken = {};
      agents.forEach(function (o) { if (o !== ag && o.target >= 0) taken[o.target] = 1; });
      for (var k = 0; k < 40; k++) {
        var i = Math.floor(Math.random() * nodes.length), n = nodes[i];
        if (!n || n.hy < lo || n.hy > hi || taken[i] || i === ag.at || !edible(n)) continue;
        var d = Math.hypot(n.x - ag.x, n.y - ag.y);
        var spread = Infinity;
        agents.forEach(function (o) { if (o !== ag) spread = Math.min(spread, Math.hypot(o.x - n.x, o.y - n.y)); });
        var score = -Math.abs(d - 220) + Math.min(spread, 400) * 0.6 + Math.min(clock - n.caught, 30) * 6;
        if (score > bestScore) { bestScore = score; best = i; }
      }
      return best;
    }

    function bfs(from, to) {
      if (from < 0 || to < 0) return null;
      if (from === to) return [to];
      var prev = {}, q = [from], h = 0;
      prev[from] = -1;
      while (h < q.length && q.length < 4000) {
        var u = q[h++];
        for (var k = 0; k < adj[u].length; k++) {
          var v = adj[u][k];
          if (v in prev) continue;
          prev[v] = u;
          if (v === to) {
            var path = [v];
            while (prev[path[0]] !== from) path.unshift(prev[path[0]]);
            return path;
          }
          q.push(v);
        }
      }
      return null;
    }

    function plan(ag) {
      ag.target = chooseTarget(ag);
      if (ag.target < 0) { ag.wait = 0.5; return; }
      var start = ag.at >= 0 ? ag.at : nearestNode(ag.x, ag.y);
      var p = bfs(start, ag.target);
      // no route along edges: walk to the nearest icon, then cut straight across
      ag.path = p || [ag.target];
      if (ag.at < 0 && start >= 0 && ag.path[0] !== start) ag.path.unshift(start);
      ag.at = -1;
    }

    function colors() {
      var cs = getComputedStyle(document.documentElement);
      var dark = document.documentElement.getAttribute('data-theme') === 'dark';
      return {
        line: cs.getPropertyValue('--border').trim(),
        accent: cs.getPropertyValue('--accent').trim(),
        bg: cs.getPropertyValue('--bg').trim(),
        sat: dark ? 70 : 62, lit: dark ? 66 : 44
      };
    }

    function drawIcon(n, c) {
      var col = 'hsl(' + n.hue + ' ' + c.sat + '% ' + c.lit + '%)';
      var pr = presence(n);
      if (pr <= 0) return;
      var grow = n.eatBy ? pr : (clock - n.born < 0.5 ? easeOutBack(pr) : 1);
      var s = grow * (1 + (n.eatBy ? 0 : n.pulse * 0.25));
      var px = n.x, py = n.y;
      if (n.eatBy) { px += (n.eatBy.x - n.x) * n.eatT; py += (n.eatBy.y - 10 - n.y) * n.eatT; }
      ctx.save();
      ctx.translate(px, py);
      if (n.eatBy) ctx.rotate(n.eatT * 2.5);
      ctx.scale(s, s);
      ctx.lineWidth = 1.2;
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.strokeStyle = col;
      ctx.fillStyle = c.bg;
      var B = function () { ctx.beginPath(); };
      switch (n.kind) {
        case 'db':
          B(); ctx.ellipse(0, -4, 5, 2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          B(); ctx.moveTo(-5, -4); ctx.lineTo(-5, 4); ctx.ellipse(0, 4, 5, 2, 0, Math.PI, 0, true); ctx.lineTo(5, -4); ctx.stroke();
          B(); ctx.ellipse(0, 0, 5, 2, 0, 0, Math.PI); ctx.stroke();
          break;
        case 'table':
          B(); ctx.rect(-6, -5, 12, 10); ctx.fill(); ctx.stroke();
          B(); ctx.moveTo(-6, -1.5); ctx.lineTo(6, -1.5); ctx.moveTo(-6, 1.8); ctx.lineTo(6, 1.8);
          ctx.moveTo(-1.5, -5); ctx.lineTo(-1.5, 5); ctx.stroke();
          break;
        case 'tree':
          B(); ctx.moveTo(0, -3); ctx.lineTo(-4, 3); ctx.moveTo(0, -3); ctx.lineTo(4, 3); ctx.stroke();
          B(); ctx.rect(-2.5, -6, 5, 3.5); ctx.rect(-6.5, 2.5, 5, 3.5); ctx.rect(1.5, 2.5, 5, 3.5); ctx.fill(); ctx.stroke();
          break;
        case 'lock':
          B(); ctx.arc(0, -2.5, 3, Math.PI, 0); ctx.stroke();
          B(); ctx.rect(-4.5, -2.5, 9, 7); ctx.fill(); ctx.stroke();
          B(); ctx.arc(0, 1, 1, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
          break;
        case 'key':
          B(); ctx.arc(-3, 0, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          B(); ctx.moveTo(0, 0); ctx.lineTo(6, 0); ctx.moveTo(4, 0); ctx.lineTo(4, 2.5); ctx.moveTo(6, 0); ctx.lineTo(6, 2.5); ctx.stroke();
          break;
        case 'shield':
          B(); ctx.moveTo(0, -6); ctx.lineTo(5, -4); ctx.lineTo(5, 0); ctx.quadraticCurveTo(5, 4, 0, 6);
          ctx.quadraticCurveTo(-5, 4, -5, 0); ctx.lineTo(-5, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
          B(); ctx.moveTo(-2, 0); ctx.lineTo(-0.5, 1.6); ctx.lineTo(2.3, -1.6); ctx.stroke();
          break;
        case 'chip':
          B(); ctx.rect(-4, -4, 8, 8); ctx.fill(); ctx.stroke();
          B();
          [-2, 2].forEach(function (o) {
            ctx.moveTo(o, -4); ctx.lineTo(o, -6.5); ctx.moveTo(o, 4); ctx.lineTo(o, 6.5);
            ctx.moveTo(-4, o); ctx.lineTo(-6.5, o); ctx.moveTo(4, o); ctx.lineTo(6.5, o);
          });
          ctx.stroke();
          break;
        case 'server':
          B(); ctx.rect(-6, -5.5, 12, 5); ctx.rect(-6, 0.5, 12, 5); ctx.fill(); ctx.stroke();
          ctx.fillStyle = col; ctx.fillRect(-4, -3.6, 1.6, 1.4); ctx.fillRect(-4, 2.4, 1.6, 1.4);
          break;
        case 'ssd':
          B(); ctx.rect(-6.5, -3.5, 13, 7); ctx.fill(); ctx.stroke();
          ctx.fillStyle = col;
          for (var q = -4.5; q < 4; q += 3) ctx.fillRect(q, -1.5, 2, 3);
          break;
        case 'bolt':
          B(); ctx.moveTo(1.5, -6); ctx.lineTo(-3.5, 1); ctx.lineTo(0, 1); ctx.lineTo(-1.5, 6); ctx.lineTo(3.5, -1); ctx.lineTo(0, -1); ctx.closePath();
          ctx.fill(); ctx.stroke();
          break;
        case 'cloud':
          B(); ctx.moveTo(-4, 4); ctx.arc(-3.5, 1, 3, Math.PI * 0.55, Math.PI * 1.5); ctx.arc(0.5, -1.5, 3.8, Math.PI * 1.15, Math.PI * 1.9);
          ctx.arc(4, 1.5, 2.6, Math.PI * 1.5, Math.PI * 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
          break;
        case 'terminal':
          B(); ctx.rect(-6.5, -5, 13, 10); ctx.fill(); ctx.stroke();
          B(); ctx.moveTo(-4, -2); ctx.lineTo(-1.5, 0); ctx.lineTo(-4, 2); ctx.moveTo(0, 2.5); ctx.lineTo(3.5, 2.5); ctx.stroke();
          break;
        case 'gear':
          ctx.rotate(n.rot);
          B();
          for (var t = 0; t < 6; t++) {
            var a = t * Math.PI / 3;
            ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4); ctx.lineTo(Math.cos(a) * 6.3, Math.sin(a) * 6.3);
          }
          ctx.stroke();
          B(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          B(); ctx.arc(0, 0, 1.5, 0, Math.PI * 2); ctx.stroke();
          break;
        case 'graph':
          B(); ctx.moveTo(-4, 3); ctx.lineTo(0, -4); ctx.lineTo(4.5, 3); ctx.lineTo(-4, 3); ctx.stroke();
          B(); ctx.arc(0, -4, 2, 0, Math.PI * 2); ctx.moveTo(-2, 3); ctx.arc(-4, 3, 2, 0, Math.PI * 2);
          ctx.moveTo(6.5, 3); ctx.arc(4.5, 3, 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          break;
        case 'doc':
          B(); ctx.moveTo(-4.5, -6); ctx.lineTo(2, -6); ctx.lineTo(4.5, -3.5); ctx.lineTo(4.5, 6); ctx.lineTo(-4.5, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
          B(); ctx.moveTo(-2.5, -1); ctx.lineTo(2.5, -1); ctx.moveTo(-2.5, 1.5); ctx.lineTo(2.5, 1.5); ctx.moveTo(-2.5, 4); ctx.lineTo(1, 4); ctx.stroke();
          break;
        default: // search
          B(); ctx.arc(-1, -1, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          B(); ctx.moveTo(2, 2); ctx.lineTo(5.5, 5.5); ctx.stroke();
      }
      ctx.restore();
      if (n.pulse > 0 && !n.eatBy) {
        ctx.save();
        ctx.globalAlpha = n.pulse * 0.7;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(n.x, n.y, 8 + (1 - n.pulse) * 14, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }

    function drawAgent(ag, c) {
      var bob = Math.sin(clock * 7 + ag.phase) * 0.8;
      ctx.save();
      var ch = ag.chomp || 0, sq = Math.sin(ch * Math.PI);
      ctx.translate(ag.x, ag.y - 10 + bob);
      ctx.scale(ag.dir * (1 + sq * 0.25), 1 - sq * 0.2);
      var body = ch > 0.05 && ag.tint ? ag.tint : c.accent;
      ctx.fillStyle = body;
      ctx.strokeStyle = body;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, -9); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -9.6, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-6, -6, 12, 9, 3); else ctx.rect(-6, -6, 12, 9);
      ctx.fill();
      ctx.fillStyle = c.bg;
      ctx.beginPath(); ctx.arc(-1.2, -1.8, 1.3, 0, Math.PI * 2); ctx.arc(3, -1.8, 1.3, 0, Math.PI * 2); ctx.fill();
      if (sq > 0.2) { ctx.fillRect(-2, 0.6, 6, 1.4 + sq * 1.6); } // open mouth while chomping
      ctx.fillStyle = body;
      ctx.fillRect(-4, 4, 3, 2.5); ctx.fillRect(1, 4, 3, 2.5);
      ctx.restore();
    }

    function drift(dt) {
      // Ornstein-Uhlenbeck walk around each icon's home: random but always bounded
      var sq = Math.sqrt(dt);
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        n.vx += (-n.ox * 1.6 - n.vx * 1.8) * dt + gauss() * 16 * sq;
        n.vy += (-n.oy * 1.6 - n.vy * 1.8) * dt + gauss() * 16 * sq;
        n.ox += n.vx * dt; n.oy += n.vy * dt;
        var r = Math.hypot(n.ox, n.oy);
        if (r > DRIFT) { n.ox *= DRIFT / r; n.oy *= DRIFT / r; n.vx *= -0.3; n.vy *= -0.3; }
        n.x = n.hx + n.ox; n.y = n.hy + n.oy;
        if (n.kind === 'gear') n.rot += dt * 0.6;
        if (n.pulse > 0) n.pulse = Math.max(0, n.pulse - dt / 1.1);
        if (n.eatBy) {
          n.eatT += dt / 0.32;
          if (n.eatT >= 1) {
            n.alive = false; n.eatBy = null; n.eatT = 0;
            respawns.push(clock + 0.8 + Math.random() * 1.4);
          }
        }
      }
      for (var r2 = respawns.length - 1; r2 >= 0; r2--) {
        if (clock >= respawns[r2]) { respawns.splice(r2, 1); respawn(); }
      }
      for (var p = particles.length - 1; p >= 0; p--) {
        var q = particles[p];
        q.life -= dt * q.decay;
        if (q.life <= 0) { particles.splice(p, 1); continue; }
        if (!q.ring) { q.vx *= 1 - 3 * dt; q.vy *= 1 - 3 * dt; q.x += q.vx * dt; q.y += q.vy * dt; }
      }
      agents.forEach(function (ag) { if (ag.chomp > 0) ag.chomp = Math.max(0, ag.chomp - dt / 0.45); });
    }

    function moveAgents(dt) {
      agents.forEach(function (ag) {
        // trail: fade old points
        while (ag.trail.length && clock - ag.trail[0].t > 4) ag.trail.shift();
        if (ag.wait > 0) { ag.wait -= dt; return; }
        if (!ag.path.length) { plan(ag); return; }
        var tgt = nodes[ag.path[0]];
        if (!tgt) { ag.path = []; return; }
        var dx = tgt.x - ag.x, dy = tgt.y - ag.y, d = Math.hypot(dx, dy);
        // an agent scrolled out of view hurries back instead of teleporting
        var onScreen = ag.y > scrollY - 20 && ag.y < scrollY + VH + 20;
        var v = SPEED * (onScreen ? 1 : 6);
        if (Math.abs(dx) > 0.5) ag.dir = dx > 0 ? 1 : -1;
        if (d <= v * dt) {
          ag.x = tgt.x; ag.y = tgt.y;
          var id = ag.path.shift();
          ag.at = id;
          var mine = !ag.path.length;
          // eat whatever icon it lands on, unless another agent is heading for that one
          var claimed = agents.some(function (o) { return o !== ag && o.target === id; });
          if (edible(tgt) && !claimed) {
            var c0 = colors(), col = 'hsl(' + tgt.hue + ' ' + c0.sat + '% ' + c0.lit + '%)';
            burst(tgt.x, tgt.y, col);
            tgt.eatBy = ag; tgt.eatT = 0; tgt.caught = clock;
            ag.chomp = 1; ag.tint = col; ag.wait = mine ? 0.9 : 0.4;
          }
          if (mine) {
            ag.target = -1;
          } else if (!edible(nodes[ag.target])) {
            ag.path = []; // someone else got there first
          } else if (!onScreen || nodes[ag.target].hy < scrollY || nodes[ag.target].hy > scrollY + VH) {
            ag.path = []; // the target scrolled away: re-plan from here
          }
        } else {
          ag.x += dx / d * v * dt; ag.y += dy / d * v * dt;
        }
        var last = ag.trail[ag.trail.length - 1];
        if (!last || Math.hypot(last.x - ag.x, last.y - ag.y) > 3) ag.trail.push({ x: ag.x, y: ag.y, t: clock });
      });
    }

    function draw() {
      var c = colors(), y0 = scrollY - 30, y1 = scrollY + VH + 30;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, VW, VH);
      ctx.translate(0, -scrollY);
      ctx.globalAlpha = 1;
      ctx.lineWidth = 1;
      ctx.strokeStyle = c.line;
      ctx.beginPath();
      var partial = [];
      edges.forEach(function (e) {
        var a = nodes[e[0]], b = nodes[e[1]];
        if (Math.max(a.y, b.y) < y0 || Math.min(a.y, b.y) > y1) return;
        var pr = Math.min(presence(a), presence(b));
        if (pr < 1) { partial.push([a, b, pr]); return; }
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      });
      ctx.stroke();
      partial.forEach(function (e) {
        ctx.globalAlpha = e[2];
        ctx.beginPath(); ctx.moveTo(e[0].x, e[0].y); ctx.lineTo(e[1].x, e[1].y); ctx.stroke();
      });
      ctx.globalAlpha = 1;
      // trails
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      agents.forEach(function (ag) {
        var tr = ag.trail;
        for (var i = 1; i < tr.length; i++) {
          var age = clock - tr[i].t;
          if (Math.hypot(tr[i].x - tr[i - 1].x, tr[i].y - tr[i - 1].y) > 60) continue;
          ctx.globalAlpha = Math.max(0, 1 - age / 4) * 0.85;
          ctx.beginPath(); ctx.moveTo(tr[i - 1].x, tr[i - 1].y); ctx.lineTo(tr[i].x, tr[i].y); ctx.stroke();
        }
        if (tr.length) {
          ctx.globalAlpha = 0.85;
          ctx.beginPath(); ctx.moveTo(tr[tr.length - 1].x, tr[tr.length - 1].y); ctx.lineTo(ag.x, ag.y); ctx.stroke();
        }
      });
      ctx.globalAlpha = 1;
      nodes.forEach(function (n) {
        if (n.y < y0 || n.y > y1) return;
        drawIcon(n, c);
      });
      particles.forEach(function (q) {
        ctx.globalAlpha = Math.max(0, q.life);
        if (q.ring) {
          ctx.strokeStyle = q.col; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(q.x, q.y, 4 + (1 - q.life) * 20, 0, Math.PI * 2); ctx.stroke();
        } else {
          ctx.fillStyle = q.col;
          ctx.fillRect(q.x - q.sz / 2, q.y - q.sz / 2, q.sz, q.sz);
        }
      });
      ctx.globalAlpha = 1;
      if (!reduceMotion) agents.forEach(function (ag) { if (ag.y > y0 && ag.y < y1) drawAgent(ag, c); });
    }

    function frame(ts) {
      if (!running) return;
      var dt = Math.min(0.05, (ts - (lastTs || ts)) / 1000);
      lastTs = ts;
      clock += dt;
      drift(dt);
      moveAgents(dt);
      draw();
      requestAnimationFrame(frame);
    }
    function setRunning(on) {
      if (reduceMotion) { draw(); return; }
      if (on && !running) { running = true; lastTs = 0; requestAnimationFrame(frame); }
      if (!on) running = false;
    }

    resize();
    build();
    draw();
    setRunning(!document.hidden);
    document.addEventListener('visibilitychange', function () { setRunning(!document.hidden); });
    window.addEventListener('scroll', function () { if (!running) draw(); }, { passive: true });
    // Mobile browsers change the viewport height while scrolling (address bar);
    // that only needs a canvas resize. Re-lay the graph only when the page shape changes.
    var rt;
    function relayout() {
      clearTimeout(rt);
      rt = setTimeout(function () {
        resize();
        var h = Math.max(document.documentElement.scrollHeight, VH);
        if (VW !== builtW || Math.abs(h - builtH) > 40) build();
        draw();
      }, 150);
    }
    window.addEventListener('resize', relayout);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);
    if (window.ResizeObserver) new ResizeObserver(relayout).observe(document.querySelector('.container') || document.body);
    new MutationObserver(function () { if (!running) draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  function main() {
    initTheme();
    initPublicationTickers();
    initResearchGraph();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', main);
  } else {
    main();
  }
})();
