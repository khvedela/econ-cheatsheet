(function () {
  'use strict';
  var COURSES = {
    all: 'All', C0: 'Course info', C1: 'Ch.1 Financial literacy', C2: 'Ch.2 Money',
    C3: 'Ch.3 Financial crises', X: 'Extra topics', S: 'Summaries', G: 'Glossary'
  };
  var SHORT = { C0: 'Info', C1: 'Ch.1', C2: 'Ch.2', C3: 'Ch.3', X: 'Extra', S: 'Summary', G: 'Glossary' };

  var STOP = new Set(('a an the of to in on at for and or is are was were be been what which who whom how why when where ' +
    'do does did can could would should will with by from as that this these those it its into about between vs versus ' +
    'me my i you your explain define definition meaning tell give show please there their they them than then de la le les des du et').split(' '));

  var SYN = {
    crash: ['crisis', 'collapse'], bitcoin: ['crypto'], btc: ['bitcoin', 'crypto'], crypto: ['bitcoin', 'cryptocurrency'],
    cryptocurrency: ['crypto'], fdr: ['roosevelt', 'new', 'deal'], depression: ['1929'], herd: ['herding', 'group', 'mimetic'],
    herding: ['group', 'mimetic'], mimetic: ['herding', 'group'], ecb: ['central', 'bank'], fed: ['central', 'bank'],
    brexit: ['pound', 'referendum'], dotcom: ['internet', 'nasdaq'], weimar: ['germany', '1923'], lolr: ['lender', 'last', 'resort'],
    tbtf: ['too', 'big', 'fail'], ev: ['expected', 'value'], expectation: ['expected', 'value'], inflation: ['inflation'],
    cash: ['fiduciary', 'banknotes'], banknote: ['fiduciary', 'fiat'], cheque: ['scriptural', 'check'], check: ['scriptural', 'cheque'],
    deposit: ['deposits', 'scriptural'], kahneman: ['system'], thaler: ['nudge'], wwi: ['war'], ww1: ['war'], usa: ['us', 'american'],
    us: ['usa', 'american'], america: ['us', 'american'], women: ['gender', 'female'], men: ['gender', 'male'], gender: ['women', 'female'],
    young: ['gen', 'age', 'generation'], youth: ['young', 'age'], age: ['generation'], old: ['boomers', 'age'], liquidity: ['liquid'],
    run: ['runs'], quiz: ['question'], chart: ['figure'], graph: ['figure', 'chart'], figure: ['chart'], table: ['figure'],
    savings: ['saving', 'save'], saving: ['savings'], risk: ['risky'], tulips: ['tulip'], bubbles: ['bubble'], gold: ['commodity'],
    barter: ['bartering'], literacy: ['financial'], nobel: ['thaler'], pension: ['retirement'], retirement: ['pension']
  };

  function norm(s) {
    return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/œ/g, 'oe').replace(/[’']/g, ' ').replace(/[^a-z0-9%.\-]+/g, ' ')
      .replace(/(^|\s)[.\-]+|[.\-]+(\s|$)/g, ' ').trim();
  }
  function stem(w) {
    if (/^\d/.test(w) || w.length <= 3) return w;
    if (w.length > 5 && /ies$/.test(w)) return w.slice(0, -3) + 'y';
    if (w.length > 5 && /ing$/.test(w)) return w.slice(0, -3);
    if (w.length > 4 && /ed$/.test(w)) return w.slice(0, -2);
    if (w.length > 4 && /(ses|xes|zes|ches|shes)$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }
  function tokens(s) {
    return norm(s).split(/\s+/).filter(Boolean);
  }
  function stripHtml(h) {
    return h.replace(/<sup>/g, '^').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&[a-z]+;/g, ' ');
  }
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i]; var best = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < best) best = cur[j];
      }
      if (best > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }

  // ---------- build index ----------
  var VOCAB = new Set();
  var DOCS = KB.map(function (e, i) {
    var text = stripHtml(e.b);
    var f = { t: tokens(e.t), k: tokens(e.k || ''), b: tokens(text) };
    var maps = {};
    ['t', 'k', 'b'].forEach(function (key) {
      var m = new Map();
      f[key].forEach(function (w) { var s = stem(w); m.set(s, (m.get(s) || 0) + 1); VOCAB.add(s); });
      maps[key] = m;
    });
    return { e: e, i: i, maps: maps, ntitle: ' ' + norm(e.t) + ' ', ntext: ' ' + norm(e.t + ' ' + (e.k || '') + ' ' + text) + ' ' };
  });
  var VOCAB_ARR = Array.from(VOCAB);

  // expand a query term to a set of {term, weight}
  var expandCache = new Map();
  function expand(q) {
    if (expandCache.has(q)) return expandCache.get(q);
    var out = new Map();
    var s = stem(q);
    out.set(s, 1);
    if (q.length >= 3 && !/^\d+$/.test(q)) {
      VOCAB_ARR.forEach(function (v) {
        if (v !== s && v.length > s.length && v.indexOf(s) === 0) out.set(v, Math.max(out.get(v) || 0, 0.7));
      });
    }
    if (!VOCAB.has(s) && q.length >= 4 && !/\d/.test(q)) {
      var maxd = q.length >= 8 ? 2 : 1;
      VOCAB_ARR.forEach(function (v) {
        if (/\d/.test(v)) return;
        var d = lev(s, v, maxd);
        if (d <= maxd) out.set(v, Math.max(out.get(v) || 0, d === 1 ? 0.6 : 0.45));
      });
    }
    (SYN[q] || SYN[s] || []).forEach(function (w) { var sw = stem(w); if (!out.has(sw)) out.set(sw, 0.5); });
    expandCache.set(q, out);
    return out;
  }

  function search(query, course) {
    var raw = tokens(query);
    var qs = raw.filter(function (w) { return !STOP.has(w); });
    if (!qs.length) qs = raw;
    if (!qs.length) return [];
    var nq = ' ' + norm(query) + ' ';
    var expansions = qs.map(expand);
    var res = [];
    DOCS.forEach(function (d) {
      if (course !== 'all' && d.e.c !== course) return;
      var score = 0, matched = 0;
      expansions.forEach(function (ex) {
        var best = 0;
        ex.forEach(function (w, term) {
          var s = 0;
          var t = d.maps.t.get(term), k = d.maps.k.get(term), b = d.maps.b.get(term);
          if (t) s += 10; if (k) s += 6; if (b) s += 1.5 + Math.min(b, 6) * 0.5;
          s *= w;
          if (s > best) best = s;
        });
        if (best > 0) matched++;
        score += best;
      });
      if (!score) return;
      var cov = matched / qs.length;
      score *= Math.pow(cov, 2);
      if (qs.length > 1 && nq.trim().length > 3) {
        if (d.ntitle.indexOf(nq) >= 0) score += 25;
        else if (d.ntext.indexOf(nq) >= 0) score += 12;
      }
      if (d.e.c === 'G' || d.e.c === 'S') score *= 0.92;
      res.push({ d: d, score: score });
    });
    res.sort(function (a, b) { return b.score - a.score; });
    return res;
  }

  // ---------- UI ----------
  var $q = document.getElementById('q');
  var $res = document.getElementById('results');
  var $chips = document.getElementById('chips');
  var $info = document.getElementById('info');
  var course = 'all';

  Object.keys(COURSES).forEach(function (k) {
    var b = document.createElement('button');
    b.className = 'chip'; b.textContent = COURSES[k]; b.dataset.c = k;
    b.onclick = function () { course = k; paintChips(); run(); };
    $chips.appendChild(b);
  });
  function paintChips() {
    Array.prototype.forEach.call($chips.children, function (b) { b.classList.toggle('on', b.dataset.c === course); });
  }

  function esc(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function card(e, open) {
    var el = document.createElement('article');
    el.className = 'card' + (open ? ' open' : '');
    el.innerHTML = '<header><span class="dot d-' + e.c + '" title="' + SHORT[e.c] + '"></span><h2>' + esc(e.t) + '</h2>' +
      (e.p ? '<span class="pg">' + esc(e.p) + '</span>' : '') + '<span class="chev">›</span></header><div class="body">' + e.b + '</div>';
    el.querySelector('header').onclick = function () { el.classList.toggle('open'); };
    return el;
  }

  function highlight(root, terms) {
    if (!terms.length) return;
    var re = new RegExp('(' + terms.map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')', 'gi');
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var nodes = [], n;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      var txt = node.nodeValue;
      re.lastIndex = 0;
      if (!re.test(txt)) return;
      var frag = document.createDocumentFragment(), last = 0;
      txt.replace(re, function (m, _g, off) {
        frag.appendChild(document.createTextNode(txt.slice(last, off)));
        var mk = document.createElement('mark'); mk.textContent = m; frag.appendChild(mk);
        last = off + m.length;
      });
      frag.appendChild(document.createTextNode(txt.slice(last)));
      node.parentNode.replaceChild(frag, node);
    });
  }

  function browse() {
    $res.innerHTML = '';
    var groups = {};
    KB.forEach(function (e) { if (course === 'all' || e.c === course) (groups[e.c] = groups[e.c] || []).push(e); });
    var n = 0;
    Object.keys(COURSES).forEach(function (c) {
      if (!groups[c]) return;
      var h = document.createElement('h3'); h.className = 'group'; h.textContent = COURSES[c] + ' (' + groups[c].length + ')';
      $res.appendChild(h);
      groups[c].forEach(function (e) { $res.appendChild(card(e, false)); n++; });
    });
    $info.textContent = n + ' topics. Search below, or tap a title.';
  }

  function run() {
    var q = $q.value.trim();
    if (!q) { browse(); return; }
    var r = search(q, course);
    $res.innerHTML = '';
    window.scrollTo(0, 0);
    if (!r.length) {
      $info.textContent = 'No match for "' + q + '"' + (course !== 'all' ? ' in ' + COURSES[course] + ' — tap All.' : '. Try fewer or other words.');
      return;
    }
    var top = r[0].score;
    var shown = r.filter(function (x, i) { return i < 4 || x.score >= top * 0.12; }).slice(0, 25);
    $info.textContent = r.length + ' matching topic' + (r.length > 1 ? 's' : '') + (shown.length < r.length ? ' (best ' + shown.length + ' shown)' : '') + (course !== 'all' ? ' — filtered to ' + COURSES[course] + ', tap All for everything' : '');
    var terms = tokens(q).filter(function (w) { return !STOP.has(w) && w.length > 1; }).map(stem);
    shown.forEach(function (x, i) {
      var el = card(x.d.e, i < 3);
      highlight(el, terms);
      $res.appendChild(el);
    });
  }

  var timer;
  $q.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(run, 120); });
  $q.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { clearTimeout(timer); run(); $q.blur(); } if (ev.key === 'Escape') { $q.value = ''; run(); } });
  document.getElementById('clear').onclick = function () { $q.value = ''; run(); $q.focus(); };
  document.getElementById('expand').onclick = function () {
    var cards = $res.querySelectorAll('.card'); var anyClosed = Array.prototype.some.call(cards, function (c) { return !c.classList.contains('open'); });
    Array.prototype.forEach.call(cards, function (c) { c.classList.toggle('open', anyClosed); });
  };
  document.addEventListener('keydown', function (ev) { if (ev.key === '/' && document.activeElement !== $q) { ev.preventDefault(); $q.focus(); } });

  var $top = document.getElementById('top');
  $top.onclick = function () { window.scrollTo({ top: 0, behavior: 'smooth' }); };
  window.addEventListener('scroll', function () { $top.classList.toggle('show', window.scrollY > 400); }, { passive: true });

  paintChips();
  run();

  // offline status + service worker
  var $st = document.getElementById('status');
  function net() { $st.textContent = navigator.onLine ? 'Online' : 'Offline'; $st.className = navigator.onLine ? 'on' : 'off'; }
  window.addEventListener('online', net); window.addEventListener('offline', net); net();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').then(function () {
      document.getElementById('ready').textContent = 'Saved offline ·';
    }).catch(function () {});
  }
  window.__search = search; // for testing
})();
