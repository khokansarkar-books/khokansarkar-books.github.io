// Practice exam engine. Questions come from assets/exams/<name>.js. Everything is stored in the reader's own browser.
(function () {
  var exam = window.PRACTICE_EXAM, root = document.getElementById('exam');
  if (!exam || !root) return;
  var KEY = 'practice:' + exam.key, byId = {}, LETTERS = 'ABCD';
  exam.questions.forEach(function (q) { byId[q.id] = q; });
  var store = { attempts: [], seen: {}, current: null }, run = null, ticker = null, spoken = '';

  /* Storage: works without it, but then nothing is remembered. */
  try { store = Object.assign(store, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} }

  /* Small helpers */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function text(s) { return esc(s).replace(/`([^`]+)`/g, '<code>$1</code>'); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function clock(s) { s = Math.max(0, Math.round(s)); var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + ('0' + m).slice(-2) : m) + ':' + ('0' + s % 60).slice(-2); }
  function $(sel) { return root.querySelector(sel); }
  function all(sel) { return [].slice.call(root.querySelectorAll(sel)); }
  function on(sel, fn) { all(sel).forEach(function (el) { el.addEventListener('click', function () { fn(el); }); }); }
  function show(html, focus) { root.innerHTML = html; root.parentNode.classList.toggle('running', !!run); if (focus) { var f = $(focus); if (f) { f.focus({ preventScroll: true }); } if (root.getBoundingClientRect().top < 0) root.scrollIntoView(); } }

  /* Choose questions: the exam's section weights, and questions the reader has seen least. */
  function pick(list, n) {
    return shuffle(list).sort(function (a, b) { return (store.seen[a.id] || 0) - (store.seen[b.id] || 0); }).slice(0, n);
  }
  function weighted(n) {
    var parts = exam.sections.map(function (s, i) { var x = n * s.weight / 100; return { i: i + 1, n: Math.floor(x), rest: x % 1 }; });
    var left = n - parts.reduce(function (t, p) { return t + p.n; }, 0);
    parts.slice().sort(function (a, b) { return b.rest - a.rest; }).slice(0, left).forEach(function (p) { p.n++; });
    return shuffle(parts.reduce(function (out, p) { return out.concat(pick(exam.questions.filter(function (q) { return q.section === p.i; }), p.n)); }, []));
  }
  function start(mode, questions, minutes, label) {
    run = { mode: mode, label: label, ids: [], order: {}, answers: {}, flags: {}, at: 0, limit: minutes * 60, left: minutes * 60, used: 0 };
    questions.forEach(function (q) { run.ids.push(q.id); run.order[q.id] = shuffle([0, 1, 2, 3]); store.seen[q.id] = (store.seen[q.id] || 0) + 1; });
    store.current = run; save(); begin();
  }
  function begin() {
    var last = Date.now();
    clearInterval(ticker); spoken = '';
    ticker = setInterval(function () {
      var now = Date.now(), gone = (now - last) / 1000; last = now;
      run.used += gone;
      if (run.limit) {
        run.left -= gone;
        var t = $('.time b'); if (t) { t.textContent = clock(run.left); t.parentNode.classList.toggle('low', run.left < 300); }
        var mark = run.left < 60 ? 'One minute left' : run.left < 600 && run.limit > 1200 ? 'Ten minutes left' : '';
        if (mark && mark !== spoken) { spoken = mark; var say = $('.say'); if (say) say.textContent = mark; }
        if (run.left <= 0) { finish(true); return; }
      }
      save();
    }, 1000);
    question();
  }

  /* Start screen */
  function home(focus) {
    clearInterval(ticker); run = null;
    var saved = store.current && store.current.ids.every(function (id) { return byId[id]; }) ? store.current : null;
    var quick = Math.round(exam.questionsPerExam / 3), quickMin = Math.round(exam.minutes / 3), seen = exam.questions.filter(function (q) { return store.seen[q.id]; }).length;
    show(
      (saved ? '<div class="resume"><div><h2>You have an unfinished ' + esc(saved.label.toLowerCase()) + '</h2><p>' + Object.keys(saved.answers).length + ' of ' + saved.ids.length + ' answered' + (saved.limit ? ', ' + clock(saved.left) + ' left. The clock stopped when you left.' : '.') + '</p></div><p class="links"><button class="btn main" data-do="resume">Continue</button><button class="btn" data-do="discard">Discard it</button></p></div>' : '') +
      '<div class="modes"><section class="mode main-mode"><h2 tabindex="-1">Full exam</h2><p class="facts"><b>' + exam.questionsPerExam + '</b> questions <b>' + exam.minutes + '</b> minutes</p><p>Same length and section mix as the real exam. Answers are shown only when you finish.</p><button class="btn main" data-do="full">Start full exam</button></section>' +
      '<section class="mode"><h2>Quick test</h2><p class="facts"><b>' + quick + '</b> questions <b>' + quickMin + '</b> minutes</p><p>The same pace in a third of the time.</p><button class="btn" data-do="quick">Start quick test</button></section>' +
      '<section class="mode"><h2>Study by section</h2><p>No clock. You see the answer and the reason after each question.</p><label>Section<select id="study-section"><option value="0">All sections</option>' + exam.sections.map(function (s, i) { return '<option value="' + (i + 1) + '">' + esc(s.name) + ' (' + s.weight + '%)</option>'; }).join('') + '</select></label><button class="btn" data-do="study">Start studying</button></section></div>' +
      '<p class="bank">' + exam.questions.length + ' questions in the bank. You have seen ' + seen + '. New ones come first.</p>' +
      (store.attempts.length ? '<h2>Your results</h2><div class="scroll"><table class="history"><thead><tr><th>Date</th><th>Test</th><th>Score</th><th>Time</th></tr></thead><tbody>' + store.attempts.slice(0, 10).map(function (a) { return '<tr><td>' + esc(new Date(a.on).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })) + '</td><td>' + esc(a.label) + '</td><td>' + a.right + ' of ' + a.total + ' (' + Math.round(100 * a.right / a.total) + '%)</td><td>' + clock(a.used) + '</td></tr>'; }).join('') + '</tbody></table></div><p><button class="plain" data-do="clear">Clear my results</button></p>' : ''),
      focus && '.mode h2');
    on('[data-do]', function (b) {
      var d = b.dataset.do;
      if (d === 'resume') { run = saved; begin(); }
      if (d === 'discard') { store.current = null; save(); home(true); }
      if (d === 'full') start('exam', weighted(exam.questionsPerExam), exam.minutes, 'Full exam');
      if (d === 'quick') start('exam', weighted(quick), quickMin, 'Quick test');
      if (d === 'study') {
        var s = +$('#study-section').value, list = s ? exam.questions.filter(function (q) { return q.section === s; }) : exam.questions;
        start('study', pick(list, s ? list.length : 20), 0, s ? 'Study: ' + exam.sections[s - 1].name : 'Study: all sections');
      }
      if (d === 'clear') {
        if (b.dataset.sure) { store.attempts = []; store.seen = {}; save(); home(true); } else { b.dataset.sure = 1; b.textContent = 'Press again to clear every result'; }
      }
    });
  }

  /* One question */
  function status(id) { return (run.answers[id] !== undefined ? ' answered' : '') + (run.flags[id] ? ' flagged' : ''); }
  function grid() {
    return '<ol class="grid">' + run.ids.map(function (id, i) {
      var mark = ''; if (run.mode === 'study' && run.answers[id] !== undefined) mark = run.answers[id] === byId[id].answer ? ' right' : ' wrong';
      return '<li><button type="button" data-go="' + i + '" class="' + status(id) + mark + '"' + (i === run.at ? ' aria-current="true"' : '') + ' aria-label="Question ' + (i + 1) + (run.answers[id] !== undefined ? ', answered' : ', not answered') + (run.flags[id] ? ', marked for review' : '') + '">' + (i + 1) + '</button></li>';
    }).join('') + '</ol>';
  }
  function options(q, order, chosen, reveal) {
    return order.map(function (o, i) {
      var cls = reveal ? (o === q.answer ? ' right' : o === chosen ? ' wrong' : '') : '';
      var note = reveal ? (o === q.answer ? '<em>Correct answer' + (o === chosen ? ', and yours' : '') + '</em>' : o === chosen ? '<em>Your answer</em>' : '') : '';
      return '<label class="opt' + cls + '"><input type="radio" name="o-' + q.id + '" value="' + o + '"' + (o === chosen ? ' checked' : '') + (reveal ? ' disabled' : '') + '><span class="letter" aria-hidden="true">' + LETTERS[i] + '</span><span class="body">' + text(q.options[o]) + note + '</span></label>';
    }).join('');
  }
  function question(keepFocus) {
    var id = run.ids[run.at], q = byId[id], chosen = run.answers[id], study = run.mode === 'study', reveal = study && chosen !== undefined, lastOne = run.at === run.ids.length - 1;
    show(
      '<div class="bar"><p class="where">Question <b>' + (run.at + 1) + '</b> of ' + run.ids.length + '</p>' + (run.limit ? '<p class="time' + (run.left < 300 ? ' low' : '') + '">Time left <b>' + clock(run.left) + '</b></p>' : '') + '<button type="button" class="btn small" data-do="review">' + (study ? 'Finish' : 'Review and submit') + '</button></div><p class="say" role="status"></p>' +
      '<div class="desk"><div class="sheet">' + (study ? '<p class="meta">' + esc(exam.sections[q.section - 1].name) + ': ' + esc(q.topic) + '</p>' : '') +
      '<fieldset><legend tabindex="-1">' + text(q.question) + '</legend>' + options(q, run.order[id], chosen, reveal) + '</fieldset>' +
      (reveal ? '<div class="why" role="status"><b>' + (chosen === q.answer ? 'Correct.' : 'Not correct.') + '</b> ' + text(q.why) + '</div>' : '') +
      '<div class="move"><button type="button" class="btn" data-do="prev"' + (run.at ? '' : ' disabled') + '>Previous</button><button type="button" class="btn flag" data-do="flag" aria-pressed="' + !!run.flags[id] + '">' + (run.flags[id] ? 'Marked for review' : 'Mark for review') + '</button><button type="button" class="btn main" data-do="next">' + (lastOne ? (study ? 'Finish' : 'Review and submit') : 'Next') + '</button></div>' +
      '<p class="keys">Keys: A to D to answer, N for next, P for previous, M to mark.</p></div>' +
      '<aside class="map" aria-label="Questions"><h2>Questions</h2>' + grid() + '<p class="key"><span class="k answered"></span>Answered <span class="k flagged"></span>Marked</p></aside></div>',
      keepFocus ? null : 'legend');
    var here = $('.map [aria-current]'), box = $('.map .grid'); box.scrollTop = here.offsetTop - box.offsetTop - box.clientHeight / 2;
    all('input[type=radio]').forEach(function (r) { r.addEventListener('change', function () { answer(+r.value); }); });
    on('[data-go]', function (b) { run.at = +b.dataset.go; save(); question(); });
    on('[data-do]', function (b) { act(b.dataset.do); });
  }
  function answer(o) {
    var id = run.ids[run.at];
    if (run.mode === 'study' && run.answers[id] !== undefined) return;
    run.answers[id] = o; save();
    if (run.mode === 'study') { question(true); var n = $('[data-do=next]'); if (n) n.focus({ preventScroll: true }); return; }
    all('input[type=radio]').forEach(function (r) { r.checked = +r.value === o; });
    var cell = $('[data-go="' + run.at + '"]'); cell.classList.add('answered');
  }
  function act(d) {
    if (d === 'prev' && run.at) { run.at--; save(); question(); }
    if (d === 'next') { if (run.at < run.ids.length - 1) { run.at++; save(); question(); } else act('review'); }
    if (d === 'flag') { var id = run.ids[run.at]; if (run.flags[id]) delete run.flags[id]; else run.flags[id] = 1; save(); question(true); $('.flag').focus({ preventScroll: true }); }
    if (d === 'review') { if (run.mode === 'study') finish(); else review(); }
  }
  document.addEventListener('keydown', function (e) {
    if (!run || !$('.sheet') || e.metaKey || e.ctrlKey || e.altKey || /SELECT|TEXTAREA/.test(e.target.tagName) || (e.target.tagName === 'INPUT' && e.target.type !== 'radio')) return;
    var k = e.key.toLowerCase(), i = LETTERS.toLowerCase().indexOf(k);
    if (k.length === 1 && i > -1) answer(run.order[run.ids[run.at]][i]);
    else if (k === 'n') act('next'); else if (k === 'p') act('prev'); else if (k === 'm') act('flag'); else return;
    e.preventDefault();
  });

  /* Check before submitting */
  function review() {
    var open = run.ids.filter(function (id) { return run.answers[id] === undefined; }).length, marked = Object.keys(run.flags).length;
    show('<div class="bar"><p class="where">Review</p><p class="time' + (run.left < 300 ? ' low' : '') + '">Time left <b>' + clock(run.left) + '</b></p></div><p class="say" role="status"></p><div class="check"><h2 tabindex="-1">' + (open ? plural(open, 'question') + ' not answered' : 'Every question is answered') + '</h2><p>' + (marked ? plural(marked, 'question') + ' marked for review. ' : '') + 'Choose a number to go back to it. ' + (open ? 'A question without an answer counts as wrong, so a guess can only help.' : '') + '</p>' + grid() + '<p class="key"><span class="k answered"></span>Answered <span class="k flagged"></span>Marked</p><p class="links"><button class="btn main" data-do="submit">Submit and see my score</button><button class="btn" data-do="back">Back to the questions</button></p></div>', '.check h2');
    on('[data-go]', function (b) { run.at = +b.dataset.go; save(); question(); });
    on('[data-do]', function (b) { if (b.dataset.do === 'submit') finish(); else question(); });
  }

  /* Results */
  function finish(late) {
    clearInterval(ticker);
    var r = run, ids = r.mode === 'study' ? r.ids.filter(function (id) { return r.answers[id] !== undefined; }) : r.ids;
    store.current = null; run = null;
    if (!ids.length) { save(); home(true); return; }
    var isRight = function (id) { return r.answers[id] === byId[id].answer; }, right = ids.filter(isRight).length, pct = Math.round(100 * right / ids.length);
    store.attempts.unshift({ on: Date.now(), label: r.label, right: right, total: ids.length, used: Math.round(r.used) });
    store.attempts = store.attempts.slice(0, 20); save();
    var parts = exam.sections.map(function (s, i) { var mine = ids.filter(function (id) { return byId[id].section === i + 1; }); return { i: i + 1, name: s.name, total: mine.length, right: mine.filter(isRight).length }; }).filter(function (p) { return p.total; });
    var weak = parts.slice().sort(function (a, b) { return a.right / a.total - b.right / b.total; })[0], missed = ids.filter(function (id) { return !isRight(id); });
    show('<div class="result"><p class="meta">' + esc(r.label) + (late ? '. Time ran out, so your answers were submitted.' : '') + '</p><h2 tabindex="-1"><b>' + pct + '%</b> ' + right + ' of ' + ids.length + ' correct</h2><p>Time used: ' + clock(r.used) + '. ' + (r.mode === 'study' ? '' : 'Databricks does not publish a pass mark, so there is no pass or fail here. A steady 80% or more across several tests is a sensible target.') + '</p>' +
      '<h3>By section</h3><ul class="bars">' + parts.map(function (p) { var v = Math.round(100 * p.right / p.total); return '<li><span class="name">' + esc(p.name) + '</span><span class="track"><i style="width:' + v + '%"></i></span><span class="num">' + p.right + ' of ' + p.total + '</span></li>'; }).join('') + '</ul>' +
      '<p class="links">' + (missed.length ? '<button class="btn main" data-do="missed">Practise the ' + plural(missed.length, 'question') + ' you missed</button>' : '') + (missed.length && parts.length > 1 ? '<button class="btn" data-do="weak">Study ' + esc(weak.name) + '</button>' : '') + '<button class="btn" data-do="home">Back to the start</button></p>' +
      '<h3>Your answers</h3><div class="chips" role="group" aria-label="Show answers"><button type="button" data-show="all" aria-pressed="false">All ' + ids.length + '</button><button type="button" data-show="miss" aria-pressed="false">Missed ' + missed.length + '</button><button type="button" data-show="flag" aria-pressed="false">Marked ' + Object.keys(r.flags).length + '</button></div><ol class="answers"></ol></div>', '.result h2');
    function list(kind) {
      all('[data-show]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.show === kind)); });
      var shown = ids.filter(function (id) { return kind === 'all' || (kind === 'miss' ? !isRight(id) : r.flags[id]); });
      $('.answers').innerHTML = shown.map(function (id) {
        var q = byId[id];
        return '<li><p class="meta">Question ' + (r.ids.indexOf(id) + 1) + ', ' + esc(exam.sections[q.section - 1].name) + ': ' + esc(q.topic) + (r.answers[id] === undefined ? '. Not answered.' : '') + '</p><fieldset><legend>' + text(q.question) + '</legend>' + options(q, r.order[id], r.answers[id], true) + '</fieldset><div class="why">' + text(q.why) + '</div></li>';
      }).join('') || '<li>Nothing to show here.</li>';
    }
    list(missed.length ? 'miss' : 'all');
    on('[data-show]', function (b) { list(b.dataset.show); });
    on('[data-do]', function (b) {
      if (b.dataset.do === 'home') home(true);
      if (b.dataset.do === 'missed') start('study', shuffle(missed.map(function (id) { return byId[id]; })), 0, 'Study: missed questions');
      if (b.dataset.do === 'weak') { var l = exam.questions.filter(function (q) { return q.section === weak.i; }); start('study', pick(l, l.length), 0, 'Study: ' + weak.name); }
    });
  }
  home();
})();
