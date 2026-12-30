// Everything here is optional: without JavaScript, every book and post is still a normal link.
(function () {
  // Open a book in place on the home page.
  var openItem = null, panel = null;
  function closePanel(focus) {
    if (!openItem) return;
    var link = openItem.querySelector('a.open');
    link.setAttribute('aria-expanded', 'false');
    openItem.classList.remove('is-open');
    panel.remove();
    openItem = panel = null;
    if (focus) link.focus();
  }
  function openPanel(item) {
    closePanel();
    var link = item.querySelector('a.open');
    panel = document.createElement('li');
    panel.className = 'peek';
    panel.id = 'open-book';
    panel.appendChild(item.querySelector('template').content.cloneNode(true));
    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'close';
    close.textContent = 'Close';
    close.addEventListener('click', function () { closePanel(true); });
    panel.appendChild(close);
    openItem = item;
    item.classList.add('is-open');
    link.setAttribute('aria-expanded', 'true');
    place();
    panel.scrollIntoView({ block: 'nearest' });
  }
  // Put the panel after the last visible book on the same row.
  function place() {
    if (!openItem) return;
    panel.remove();
    var last = openItem, next = openItem;
    while ((next = next.nextElementSibling)) {
      if (next.hidden) continue;
      if (next.offsetTop !== openItem.offsetTop) break;
      last = next;
    }
    last.after(panel);
    panel.style.setProperty('--x', openItem.offsetLeft + openItem.offsetWidth / 2 + 'px');
  }
  document.querySelectorAll('.case a.open').forEach(function (link) {
    link.setAttribute('aria-expanded', 'false');
    link.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      var item = link.closest('.vol');
      if (item === openItem) closePanel(); else openPanel(item);
    });
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePanel(true); });
  addEventListener('resize', place);

  // Search and series buttons, on the home page and the blog.
  var tools = document.querySelector('.tools');
  if (tools) {
    tools.hidden = false;
    var isLibrary = tools.dataset.filter === 'library';
    var items = [].slice.call(document.querySelectorAll(isLibrary ? '#library .vol' : '#posts .post-item'));
    var input = tools.querySelector('input'), chips = [].slice.call(tools.querySelectorAll('.chips button'));
    var status = tools.querySelector('.status'), none = document.querySelector('.none'), series = '';
    var noun = isLibrary ? 'book' : 'post';
    var apply = function () {
      closePanel();
      var words = input.value.toLowerCase().split(/\s+/).filter(Boolean), shown = 0;
      items.forEach(function (item) {
        var home = isLibrary ? item.closest('.case').dataset.series : item.dataset.series;
        var ok = (!series || home === series) && words.every(function (w) { return item.dataset.text.indexOf(w) > -1; });
        item.hidden = !ok;
        if (ok) shown++;
      });
      document.querySelectorAll('.case').forEach(function (c) { c.hidden = !c.querySelector('.vol:not([hidden])'); });
      chips.forEach(function (c) { c.setAttribute('aria-pressed', String(c.dataset.series === series)); });
      none.hidden = shown > 0;
      status.textContent = words.length || series ? shown + ' ' + noun + (shown === 1 ? '' : 's') : '';
    };
    chips.forEach(function (c) { c.addEventListener('click', function () { series = c.dataset.series; apply(); }); });
    input.addEventListener('input', apply);
    none.querySelector('.reset').addEventListener('click', function () { series = ''; input.value = ''; apply(); input.focus(); });
    if (input.value) apply();
  }

  // Copy buttons on code.
  if (navigator.clipboard) document.querySelectorAll('.post pre').forEach(function (pre) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'copy'; b.textContent = 'Copy';
    b.addEventListener('click', function () {
      navigator.clipboard.writeText(pre.innerText.replace(/\n$/, '')).then(function () { b.textContent = 'Copied'; }, function () { b.textContent = 'Not copied'; })
        .then(function () { setTimeout(function () { b.textContent = 'Copy'; }, 1800); });
    });
    var box = document.createElement('div'); box.className = 'code-box';
    pre.before(box); box.append(pre, b);
  });
})();
