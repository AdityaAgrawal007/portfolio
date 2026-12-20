{
  const book = document.getElementById('book');
  const pages = [...book.querySelectorAll(':scope > .pg')];
  const byId = Object.fromEntries(pages.map((p, i) => [p.id, i]));
  const prevBtn = document.getElementById('prev');
  const nextBtn = document.getElementById('next');
  const count = document.getElementById('count');
  const wide = matchMedia('(min-width: 900px) and (min-aspect-ratio: 1/1)');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  // Desktop: every spread is a pair of facing pages, cover included.
  const desktopSpreads = () => {
    const s = [];
    for (let i = 0; i < pages.length; i += 2) s.push([i, i + 1 < pages.length ? i + 1 : null]);
    return s;
  };
  const mobileSpreads = () => pages.map((_, i) => [null, i]);

  let spreads = [];
  let cur = 0;
  let busy = false;

  const store = document.createElement('div');
  store.hidden = true;
  const left = document.createElement('div');
  const right = document.createElement('div');
  left.className = 'slot slot-l';
  right.className = 'slot slot-r';
  book.append(left, right);
  document.body.append(store);
  pages.forEach(p => store.append(p));
  document.documentElement.classList.add('book-on');

  const put = (slot, idx) => {
    [...slot.children].forEach(c => store.append(c));
    if (idx != null) slot.append(pages[idx]);
  };

  const ghost = idx => {
    if (idx == null) { const b = document.createElement('div'); b.className = 'pg pg-blank'; return b; }
    const c = pages[idx].cloneNode(true);
    c.removeAttribute('id');
    c.setAttribute('aria-hidden', 'true');
    c.inert = true;
    return c;
  };

  const total = pages.filter(pg => pg.querySelector('.folio')).length;
  const label = s => {
    const nums = s.filter(i => i != null).map(i => pages[i].querySelector('.folio')?.textContent).filter(Boolean);
    if (!nums.length) return s.includes(0) ? 'Cover' : 'Back cover';
    return (s.includes(0) ? 'Cover · ' : '') + 'Page ' + nums.join('–') + ' of ' + total;
  };

  const setState = () => {
    const s = spreads[cur];
    prevBtn.disabled = cur === 0;
    nextBtn.disabled = cur === spreads.length - 1;
    count.textContent = label(s);
    const first = s.find(i => i != null);
    const id = pages[first].id;
    if (location.hash.slice(1) !== id && !(s.some(i => i != null && pages[i].id === location.hash.slice(1)))) {
      history.replaceState(null, '', '#' + id);
    }
  };

  const show = i => {
    cur = i;
    const [l, r] = spreads[cur];
    put(left, wide.matches ? l : null);
    put(right, r);
    setState();
  };

  const turn = (to, dir) => {
    if (busy || to < 0 || to >= spreads.length || to === cur) return;
    if (calm.matches || Math.abs(to - cur) > 1) { show(to); return; }
    busy = true;
    const from = spreads[cur], next = spreads[to];
    const leaf = document.createElement('div');
    const front = document.createElement('div');
    const back = document.createElement('div');
    leaf.className = 'leaf ' + (dir > 0 ? 'leaf-r' : 'leaf-l');
    front.className = 'face face-front';
    back.className = 'face face-back';
    const shade = document.createElement('div');
    shade.className = 'shade';
    leaf.append(front, back, shade);

    let frames;
    if (wide.matches) {
      if (dir > 0) {
        front.append(ghost(from[1]));
        back.append(ghost(next[0]));
        put(right, next[1]);
      } else {
        front.append(ghost(from[0]));
        back.append(ghost(next[1]));
        put(left, next[0]);
      }
      frames = dir > 0 ? ['rotateY(0deg)', 'rotateY(-180deg)'] : ['rotateY(0deg)', 'rotateY(180deg)'];
    } else {
      // Single page: the old page lifts away to the left, or the earlier page lays back down.
      if (dir > 0) { front.append(ghost(from[1])); back.append(ghost(null)); put(right, next[1]); frames = ['rotateY(0deg)', 'rotateY(-180deg)']; }
      else { front.append(ghost(next[1])); back.append(ghost(null)); frames = ['rotateY(-180deg)', 'rotateY(0deg)']; }
    }
    book.append(leaf);
    cur = to;
    setState();
    const t = { duration: 720, easing: 'cubic-bezier(.45,.05,.2,1)', fill: 'forwards' };
    const a = leaf.animate([{ transform: frames[0] }, { transform: frames[1] }], t);
    shade.animate([{ opacity: 0 }, { opacity: .35, offset: .5 }, { opacity: 0 }], t);
    a.finished.then(() => {
      leaf.remove();
      const [l, r] = spreads[cur];
      put(left, wide.matches ? l : null);
      put(right, r);
      busy = false;
    });
  };

  const fromHash = () => {
    const id = location.hash.slice(1);
    const idx = byId[id];
    if (idx == null) return 0;
    return spreads.findIndex(s => s.includes(idx));
  };

  const layout = () => {
    const keep = spreads.length ? spreads[cur].find(i => i != null) : null;
    spreads = wide.matches ? desktopSpreads() : mobileSpreads();
    book.classList.toggle('two-up', wide.matches);
    const i = keep == null ? fromHash() : spreads.findIndex(s => s.includes(keep));
    show(Math.max(0, i));
  };

  prevBtn.addEventListener('click', () => turn(cur - 1, -1));
  nextBtn.addEventListener('click', () => turn(cur + 1, 1));
  addEventListener('keydown', e => {
    if (e.target.closest('input, textarea')) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); turn(cur + 1, 1); }
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); turn(cur - 1, -1); }
  });
  addEventListener('hashchange', () => {
    const i = fromHash();
    if (i !== cur) turn(i, i > cur ? 1 : -1);
  });

  // Swipe on touch screens
  let sx = null, sy = null;
  book.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  book.addEventListener('touchend', e => {
    if (sx == null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) turn(cur + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    sx = null;
  });

  // Tap the outer half of a page to turn
  book.addEventListener('click', e => {
    if (e.target.closest('a, button')) return;
    const r = book.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    if (x > .82) turn(cur + 1, 1);
    else if (x < .18) turn(cur - 1, -1);
  });

  wide.addEventListener('change', layout);
  layout();
}
