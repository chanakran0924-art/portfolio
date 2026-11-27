const resource = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'b_handcraft';
const $ = (id) => document.getElementById(id);

function post(name, data = {}) {
    return fetch(`https://${resource}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(data),
    }).then((r) => r.json()).catch(() => ({}));
}

let open = false;
let text = {};
let items = [];      // { key, label, max, image }
let recipes = [];    // { id, label, needs }
let bag = [];        // { name, label, count } — the whole inventory
let counts = {};     // key -> count on the table
let result = null;   // recipe id waiting on the table
let crafting = false;
let drag = null;     // { from: 'bag' | 'table', key, index }

const fmt = (s, ...a) => { let i = 0; return (s || '').replace(/%d|%s/g, () => a[i++]); };
const screen = (e) => ({ x: e.clientX / window.innerWidth, y: e.clientY / window.innerHeight, aspect: window.innerWidth / window.innerHeight });

// ------------------------------------------------------------ rendering

const MIN_SLOTS = 30;
const tip = $('tip');

function showTip(e, label) {
    tip.textContent = label;
    tip.style.left = e.clientX + 'px';
    tip.style.top = e.clientY + 'px';
    tip.classList.remove('hidden');
}

// the whole bag as an inventory grid; only items the table accepts can be dragged
function renderBag() {
    const grid = $('items');
    grid.innerHTML = '';
    const query = $('search').value.trim().toLowerCase();
    const shown = bag.filter((b) => !query || String(b.label).toLowerCase().includes(query) || b.name.includes(query));

    shown.forEach((b) => {
        const it = items.find((i) => i.item === b.name);
        const on = it ? counts[it.key] || 0 : 0;
        const usable = !!it && on < it.max && !crafting && !result;
        const el = document.createElement('div');
        el.className = 'slot filled ' + (usable ? 'usable' : 'locked');
        el.innerHTML = '<img alt=""><span class="count"></span>';
        el.querySelector('img').src = (text.imagePath || '%s').replace('%s', b.name);
        el.querySelector('.count').textContent = b.count;
        if (it && on > 0) {
            const tag = document.createElement('span');
            tag.className = 'table-tag';
            tag.textContent = `${on}/${it.max}`;
            el.appendChild(tag);
        }
        const label = it ? `${b.label} · ${fmt(text.onTable, on, it.max)}` : b.label;
        el.addEventListener('mousemove', (e) => { if (!drag) showTip(e, label); });
        el.addEventListener('mouseleave', () => tip.classList.add('hidden'));
        el.addEventListener('mousedown', (e) => {
            if (e.button !== 0 || !usable) return;
            tip.classList.add('hidden');
            startDrag(e, { from: 'bag', key: it.key, image: el.querySelector('img').src });
        });
        grid.appendChild(el);
    });
    for (let i = shown.length; i < MIN_SLOTS; i++) {
        const el = document.createElement('div');
        el.className = 'slot';
        grid.appendChild(el);
    }
}

$('search').addEventListener('input', () => renderBag());

// the recipe closest to what lies on the table
function bestRecipe() {
    let best = null;
    let bestScore = -1;
    recipes.forEach((r) => {
        let need = 0;
        let have = 0;
        Object.entries(r.needs).forEach(([k, n]) => { need += n; have += Math.min(counts[k] || 0, n); });
        let extra = 0;
        Object.entries(counts).forEach(([k, n]) => { extra += Math.max(0, n - (r.needs[k] || 0)); });
        const score = have / need - extra * 0.01;
        if (score > bestScore) { bestScore = score; best = r; }
    });
    return best;
}

function exact(r) {
    if (!r) return false;
    for (const [k, n] of Object.entries(r.needs)) if ((counts[k] || 0) !== n) return false;
    for (const [k, n] of Object.entries(counts)) if (n > 0 && !r.needs[k]) return false;
    return true;
}

function showCost(on) {
    const el = $('r-cost');
    const amount = Number(text.cost) || 0;
    el.classList.toggle('hidden', !on || amount <= 0);
    if (on && amount > 0) el.textContent = `${text.costLabel || 'Cost'} $${amount.toLocaleString('en-US')}`;
}

function renderRecipe() {
    const labelOf = (k) => (items.find((i) => i.key === k) || {}).label || k;
    const action = $('r-action');
    const needs = $('r-needs');
    needs.innerHTML = '';
    $('r-others').textContent = '';

    if (result) {
        const r = recipes.find((x) => x.id === result);
        $('r-label').textContent = r ? r.label : result;
        action.textContent = fmt(text.collect, r ? r.label : result);
        action.disabled = crafting;
        action.onclick = () => post('collect');
        showCost(false);
        return;
    }

    const r = bestRecipe();
    if (!r) return;
    $('r-label').textContent = r.label;
    const bits = [];
    const addDot = (cls) => {
        const dot = document.createElement('i');
        dot.className = 'dot' + (cls ? ' ' + cls : '');
        needs.appendChild(dot);
    };
    Object.entries(r.needs).forEach(([k, n]) => {
        const c = counts[k] || 0;
        bits.push(`${labelOf(k)} ${c}/${n}`);
        for (let i = 0; i < n; i++) addDot(i < c ? 'on' : '');
        for (let i = n; i < c; i++) addDot('over');
    });
    Object.entries(counts).forEach(([k, c]) => {
        if (c > 0 && !r.needs[k]) {
            bits.push(`${labelOf(k)} ${c}/0`);
            for (let i = 0; i < c; i++) addDot('over');
        }
    });
    needs.title = bits.join(' · ');
    action.textContent = text.craft;
    action.disabled = crafting || !exact(r);
    showCost(!r.noCost);
    action.onclick = () => post('craft', { id: r.id });
}

function renderBook() {
    const list = $('book-list');
    if (!list) return;
    $('t-recipes').textContent = text.recipes || '';
    list.innerHTML = '';
    recipes.forEach((r) => {
        const el = document.createElement('div');
        el.className = 'book-item';
        const title = document.createElement('h3');
        title.textContent = r.label;
        el.appendChild(title);
        Object.entries(r.needs).forEach(([k, n]) => {
            const it = items.find((i) => i.key === k) || {};
            const inBag = bag.find((b) => b.name === it.item);
            const name = (inBag && inBag.label) || it.label || k;
            const line = document.createElement('div');
            line.className = 'line';
            const img = document.createElement('img');
            img.alt = '';
            img.src = (text.imagePath || '%s').replace('%s', it.item || k);
            const nm = document.createElement('span');
            nm.className = 'name';
            nm.textContent = name;
            const need = document.createElement('span');
            need.className = 'need';
            need.textContent = 'x' + n;
            line.append(img, nm, need);
            el.appendChild(line);
        });
        list.appendChild(el);
    });
}

function render() {
    renderBag();
    renderRecipe();
    renderBook();
}

// ------------------------------------------------------------ drag & drop

const ghost = $('ghost');

function startDrag(e, d) {
    drag = d;
    ghost.src = d.image;
    ghost.classList.remove('hidden');
    moveGhost(e);
    if (d.from === 'table') $('bag').classList.add('drop-target');
}

function moveGhost(e) {
    ghost.style.left = e.clientX + 'px';
    ghost.style.top = e.clientY + 'px';
}

function overBag(e) {
    const r = $('bag').getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
}

function endDrag(e) {
    const d = drag;
    drag = null;
    ghost.classList.add('hidden');
    $('bag').classList.remove('drop-target');
    if (!d) return;
    const onPanel = e.target.closest && e.target.closest('.panel, .bag');
    if (d.from === 'bag') {
        if (!onPanel) post('drop', { key: d.key, ...screen(e) });
    } else if (overBag(e)) {
        post('take', { index: d.index });
    } else {
        post('move', { index: d.index, ...screen(e) });
    }
}

document.addEventListener('mousemove', (e) => { if (drag) moveGhost(e); });
document.addEventListener('mouseup', (e) => { if (e.button === 0) endDrag(e); });

// pressing on the table: ask Lua which piece is under the mouse
document.addEventListener('mousedown', async (e) => {
    if (!open || e.button !== 0 || drag || crafting) return;
    if (e.target.closest && e.target.closest('.panel, .bag')) return;
    const at = screen(e);
    const hit = await post('pick', at);
    if (hit && hit.index) startDrag(e, { from: 'table', index: hit.index, key: hit.key, image: hit.image });
});

document.addEventListener('keydown', (e) => {
    if (!open) return;
    if (mini) {
        if (e.key === 'Escape') { e.preventDefault(); cancelMini(); return; }
    }
    if (e.key === 'Escape') {
        if (drag) { drag = null; ghost.classList.add('hidden'); return; }
        post('close');
    }
});

// ------------------------------------------------------------ messages from Lua

function setText() {
    $('t-title').textContent = text.title || '';
    $('t-bag').textContent = text.bag || '';
    $('search').placeholder = text.search || 'Search';
    $('search').value = '';
    $('t-bagHint').textContent = text.bagHint || '';
    $('t-keys').textContent = text.keys || '';
}

let mini = null;

const HAMMER_ICON = '<svg viewBox="0 0 64 64" aria-hidden="true"><g transform="rotate(40 32 32)"><rect x="28.5" y="20" width="7" height="38" rx="3" fill="currentColor" opacity=".75"/><rect x="12" y="8" width="40" height="18" rx="4" fill="currentColor"/><rect x="12" y="8" width="8" height="18" rx="3" fill="#000" opacity=".18"/></g></svg>';
const BURST_ICON = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="29" cy="38" r="18" fill="currentColor"/><path d="M40 22q6-8 14-6" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path fill="#ffb070" d="M54 8l2.4 5.6L62 16l-5.6 2.4L54 24l-2.4-5.6L46 16l5.6-2.4z"/><circle cx="22" cy="31" r="4" fill="#fff" opacity=".25"/></svg>';

function stopMini() {
    if (mini) mini.timers.forEach(clearTimeout);
    mini = null;
    const plate = $('game');
    plate.classList.add('hidden');
    delete plate.dataset.hit;
    $('pops').replaceChildren();
}

function paintHint() {
    if (!mini) return;
    const t = mini.text;
    const hint = $('game-hint');
    hint.replaceChildren();
    const chip = (cls, label, value) => {
        const el = document.createElement('span');
        el.className = 'chip ' + cls;
        el.textContent = `${label} ${value}`;
        hint.appendChild(el);
    };
    chip('good', t.perfect || 'ค้อน', `${mini.hammerHits}/${mini.hammers}`);
    chip('bad', t.miss || 'ประกาย', mini.bombHits);
    $('game').dataset.hit = mini.bombHits > 0 ? 'miss' : '';
}

function placePop(el, near) {
    const pad = 72;
    const size = 64;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const bagBox = $('bag').getBoundingClientRect();
    const top = Math.max(pad, h * 0.26); // keep clear of the game panel
    let x = pad;
    let y = top;
    for (let i = 0; i < 8; i++) {
        x = pad + Math.random() * Math.max(1, w - pad * 2 - size);
        y = top + Math.random() * Math.max(1, h - top - pad - size);
        const overBag = x < bagBox.right + 8 && y + size > bagBox.top && y < bagBox.bottom;
        if (!overBag) break;
    }
    // near = the previous pop: land close to it, often overlapping
    if (near) {
        x = near.x + (Math.random() - 0.5) * size * 1.8;
        y = near.y + (Math.random() - 0.5) * size * 1.8;
        x = Math.max(pad, Math.min(w - pad - size, x));
        y = Math.max(top, Math.min(h - pad - size, y));
    }
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
}

function floatText(el, label, kind) {
    const f = document.createElement('span');
    f.className = 'float ' + kind;
    f.textContent = label;
    f.style.left = el.style.left;
    f.style.top = el.style.top;
    $('pops').appendChild(f);
    setTimeout(() => f.remove(), 600);
}

function spawnPop(kind, wave) {
    if (!mini) return;
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'pop ' + kind;
    el.innerHTML = kind === 'hammer' ? HAMMER_ICON : BURST_ICON;
    el.setAttribute('aria-label', kind === 'hammer' ? 'hammer' : 'spark');
    el.style.setProperty('--life', `${mini.settings.life || 1000}ms`);
    const ring = document.createElement('i');
    ring.className = 'ring';
    el.appendChild(ring);
    placePop(el, wave.mate());
    wave.add(parseFloat(el.style.left), parseFloat(el.style.top));
    el.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!mini || el.dataset.dead) return;
        el.dataset.dead = '1';
        if (kind === 'hammer') mini.hammerHits += 1;
        else mini.bombHits += 1;
        floatText(el, kind === 'hammer' ? '+' : '−', kind);
        el.classList.add('gone');
        paintHint();
        setTimeout(() => el.remove(), 140);
    });
    $('pops').appendChild(el);
    mini.timers.push(setTimeout(() => {
        el.classList.add('gone');
        setTimeout(() => el.remove(), 140);
    }, mini.settings.life || 1000));
}

function finishMini() {
    if (!mini || mini.done) return;
    mini.done = true;
    const penalty = mini.settings.bombPenalty || 25;
    const raw = (mini.hammerHits / mini.hammers) * 100 - mini.bombHits * penalty;
    const score = Math.max(0, Math.min(100, Math.round(raw)));
    stopMini();
    post('craftScore', { score });
}

function startMini(settings, label) {
    stopMini();
    settings = settings || {};
    const hammers = settings.hammers || 6;
    const bombs = settings.bombs || 3;
    const plan = [];
    for (let i = 0; i < hammers; i++) plan.push('hammer');
    for (let i = 0; i < bombs; i++) plan.push('bomb');
    for (let i = plan.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const swap = plan[i];
        plan[i] = plan[j];
        plan[j] = swap;
    }
    $('game-title').textContent = label.title || '';
    $('game').classList.remove('hidden');
    $('game-time').replaceChildren(document.createElement('i'));
    mini = {
        settings,
        text: label,
        hammers,
        hammerHits: 0,
        bombHits: 0,
        timers: [],
        done: false,
    };
    paintHint();
    const duration = settings.duration || 8000;
    const life = settings.life || 1000;
    const span = Math.max(500, duration - life);
    // one at a time, evenly spread; each may land close to the one before it
    const near = settings.near != null ? settings.near : 0.4;
    let last = null;
    const tracker = {
        add: (x, y) => { last = { x, y }; },
        mate: () => (last && Math.random() < near ? last : null),
    };
    const slot = span / plan.length;
    plan.forEach((kind, i) => {
        const at = slot * i + Math.random() * slot * 0.5;
        mini.timers.push(setTimeout(() => spawnPop(kind, tracker), at));
    });
    mini.timers.push(setTimeout(finishMini, duration));
    const fill = $('game-time').firstChild;
    fill.style.transition = 'none';
    fill.style.width = '100%';
    requestAnimationFrame(() => requestAnimationFrame(() => {
        fill.style.transition = `width ${duration}ms linear`;
        fill.style.width = '0%';
    }));
}

function cancelMini() {
    if (!mini) return;
    stopMini();
    post('craftCancel');
}

window.addEventListener('message', (e) => {
    const d = e.data || {};
    switch (d.action) {
        case 'open':
            text = d.text || {};
            items = d.items || [];
            recipes = d.recipes || [];
            bag = d.bag || [];
            counts = {};
            result = null;
            crafting = false;
            setText();
            open = true;
            $('bench').classList.remove('hidden');
            render();
            break;
        case 'bag':
            bag = d.bag || [];
            if (open) render();
            break;
        case 'table':
            counts = d.counts || {};
            result = d.result || null;
            if (open) render();
            break;
        case 'crafting': {
            crafting = true;
            const bar = $('r-progress');
            const fill = bar.querySelector('i');
            bar.classList.remove('hidden');
            fill.style.transition = 'none';
            fill.style.width = '0';
            requestAnimationFrame(() => {
                fill.style.transition = `width ${d.ms}ms linear`;
                fill.style.width = '100%';
            });
            render();
            break;
        }
        case 'minigame':
            crafting = true;
            startMini(d.settings, d.text || {});
            render();
            break;
        case 'crafted':
            crafting = false;
            stopMini();
            $('r-progress').classList.add('hidden');
            render();
            break;
        case 'close':
            open = false;
            crafting = false;
            drag = null;
            stopMini();
            ghost.classList.add('hidden');
            $('bench').classList.add('hidden');
            break;
    }
});
