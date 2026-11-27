const resource = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'b_forge';
const $ = (id) => document.getElementById(id);

function post(name, data = {}) {
    return fetch(`https://${resource}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(data),
    }).then((r) => r.json()).catch(() => ({}));
}

let open = false;
let mode = 'fill';
let text = {};
let placeables = [];
let recipes = [];
let bag = [];
let pieces = [];
let drag = null;
const tiltHeld = { a: false, d: false };

function setMode(next) {
    mode = next || 'fill';
    const bench = $('bench');
    bench.classList.remove('mode-heat', 'mode-drag', 'mode-tilt');
    if (mode !== 'fill') bench.classList.add('mode-' + mode);
    if (mode !== 'fill') $('search').blur();
}

function tiltKey(e) {
    if (e.code === 'KeyA' || e.key === 'a' || e.key === 'A') return 'a';
    if (e.code === 'KeyD' || e.key === 'd' || e.key === 'D') return 'd';
    return '';
}

function sendTilt() {
    const dir = (tiltHeld.d ? 1 : 0) - (tiltHeld.a ? 1 : 0);
    post('tilt', { dir });
}

const fmt = (s, ...a) => { let i = 0; return (s || '').replace(/%d|%s/g, () => a[i++]); };
const screen = (e) => ({ x: e.clientX / window.innerWidth, y: e.clientY / window.innerHeight, aspect: window.innerWidth / window.innerHeight });
const counts = () => pieces.reduce((c, key) => { c[key] = (c[key] || 0) + 1; return c; }, {});

const MIN_SLOTS = 25;
const tip = $('tip');

function showTip(e, label) {
    tip.textContent = label;
    tip.style.left = e.clientX + 'px';
    tip.style.top = e.clientY + 'px';
    tip.classList.remove('hidden');
}

function renderBag() {
    const grid = $('items');
    grid.replaceChildren();
    const query = $('search').value.trim().toLowerCase();
    const shown = bag.filter((b) => !query || String(b.label).toLowerCase().includes(query) || b.name.includes(query));
    const have = counts();

    shown.forEach((b) => {
        const it = placeables.find((p) => p.item === b.name);
        const on = it ? have[it.key] || 0 : 0;
        const usable = !!it && on < it.max;
        const el = document.createElement('div');
        el.className = 'slot filled ' + (usable ? 'usable' : 'locked');
        const img = document.createElement('img');
        img.alt = '';
        img.src = (text.imagePath || 'nui://vorp_inventory/html/img/items/%s.png').replace('%s', b.name);
        const count = document.createElement('span');
        count.className = 'count';
        count.textContent = b.count;
        el.append(img, count);
        if (it && on > 0) {
            const tag = document.createElement('span');
            tag.className = 'table-tag';
            tag.textContent = `${on}/${it.max}`;
            el.append(tag);
        }
        const label = it ? `${b.label} · ${fmt(text.onCup, on, it.max)}` : b.label;
        el.addEventListener('mousemove', (e) => { if (!drag) showTip(e, label); });
        el.addEventListener('mouseleave', () => tip.classList.add('hidden'));
        el.addEventListener('mousedown', (e) => {
            if (e.button !== 0 || !usable) return;
            tip.classList.add('hidden');
            startDrag(e, { from: 'bag', key: it.key, image: img.src });
        });
        grid.append(el);
    });
    for (let i = shown.length; i < MIN_SLOTS; i++) {
        const el = document.createElement('div');
        el.className = 'slot';
        grid.append(el);
    }
}

$('search').addEventListener('input', () => renderBag());

function itemImg(name) {
    return (text.imagePath || 'nui://vorp_inventory/html/img/items/%s.png').replace('%s', name);
}

function cupMatches(recipe, have) {
    const ore = recipe.ore || {};
    const keys = Object.keys(ore);
    if (keys.length < 1) return false;
    if (keys.some((k) => (have[k] || 0) !== ore[k])) return false;
    return Object.keys(have).every((k) => ore[k]);
}

function renderRecipes() {
    const list = $('recipe-list');
    list.replaceChildren();
    const have = counts();
    recipes.forEach((r) => {
        const ready = cupMatches(r, have);
        const card = document.createElement('article');
        card.className = 'recipe' + (ready ? ' ready' : '');

        const head = document.createElement('div');
        head.className = 'recipe-head';
        if (r.result) {
            const img = document.createElement('img');
            img.alt = '';
            img.src = itemImg(r.result);
            head.append(img);
        }
        const title = document.createElement('h3');
        title.textContent = r.label || '';
        if (ready) {
            const tag = document.createElement('span');
            tag.className = 'ready-tag';
            tag.textContent = text.recipeReady || '';
            title.append(tag);
        }
        head.append(title);
        if (r.amount) {
            const amount = document.createElement('span');
            amount.className = 'amount';
            amount.textContent = 'x' + r.amount;
            head.append(amount);
        }
        card.append(head);

        Object.entries(r.ore || {}).forEach(([k, n]) => {
            const p = placeables.find((x) => x.key === k);
            const got = have[k] || 0;
            const row = document.createElement('div');
            row.className = 'line' + (got === n ? ' done' : got > n ? ' over' : '');
            if (p) {
                const img = document.createElement('img');
                img.alt = '';
                img.src = itemImg(p.item);
                row.append(img);
            }
            const name = document.createElement('span');
            name.textContent = p ? p.label : k;
            const need = document.createElement('span');
            need.className = 'need';
            need.textContent = `${got}/${n}`;
            row.append(name, need);
            card.append(row);
        });

        if (r.fuel) {
            const fuel = document.createElement('p');
            fuel.className = 'fuel';
            fuel.textContent = (text.fuelLabel || 'เชื้อไฟ') + ' ' + r.fuel;
            card.append(fuel);
        }
        list.append(card);
    });
}

function render() {
    renderBag();
    renderRecipes();
}

const ghost = $('ghost');

function startDrag(e, d) {
    drag = d;
    ghost.src = d.image;
    ghost.classList.remove('hidden');
    moveGhost(e);
    if (d.from === 'cup') $('bag').classList.add('drop-target');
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
    if (d.from === 'crucible') {
        post('dropCup', screen(e));
        return;
    }
    const onUi = e.target.closest && e.target.closest('.bag, .footer, .recipes');
    if (d.from === 'bag') {
        if (!onUi) post('drop', { key: d.key });
    } else if (overBag(e)) {
        post('take', { index: d.index });
    } else {
        post('restore');
    }
}

let lastMove = null;
let moveFrame = false;
document.addEventListener('mousemove', (e) => {
    if (!drag) return;
    if (drag.from !== 'crucible') {
        moveGhost(e);
        return;
    }
    lastMove = screen(e);
    if (moveFrame) return;
    moveFrame = true;
    requestAnimationFrame(() => {
        moveFrame = false;
        if (drag && drag.from === 'crucible' && lastMove) post('moveCup', lastMove);
    });
});
document.addEventListener('mouseup', (e) => { if (e.button === 0) endDrag(e); });

document.addEventListener('mousedown', async (e) => {
    if (!open || e.button !== 0 || drag) return;
    if (e.target.closest && e.target.closest('.bag, .footer, .recipes')) return;
    const hit = await post('pick', screen(e));
    if (hit && hit.cup) {
        drag = { from: 'crucible' };
        return;
    }
    if (hit && hit.index) startDrag(e, { from: 'cup', index: hit.index, key: hit.key, image: hit.image });
});

document.addEventListener('keydown', (e) => {
    if (!open) return;
    const key = tiltKey(e);
    if (key && (mode === 'tilt' || mode === 'drag')) {
        e.preventDefault();
        if (e.repeat) return;
        tiltHeld[key] = true;
        if (mode === 'drag') {
            drag = null;
            ghost.classList.add('hidden');
            post('tiltStart', { dir: (tiltHeld.d ? 1 : 0) - (tiltHeld.a ? 1 : 0) });
        } else {
            sendTilt();
        }
        return;
    }
    if (e.key === 'Escape') {
        if (drag) {
            const from = drag.from;
            drag = null;
            ghost.classList.add('hidden');
            if (from === 'crucible') post('dropCup', { cancel: true });
            else post('restore');
            return;
        }
        post('close');
    }
});

document.addEventListener('keyup', (e) => {
    if (!open || (mode !== 'tilt' && mode !== 'drag')) return;
    const key = tiltKey(e);
    if (!key) return;
    tiltHeld[key] = false;
    if (mode === 'tilt') sendTilt();
});

function setText() {
    $('t-bag').textContent = text.bag || '';
    $('t-recipes').textContent = text.recipes || '';
    $('search').placeholder = text.search || 'Search';
    $('search').value = '';
    $('t-bagHint').textContent = text.bagHint || '';
    $('t-keys').textContent = text.keys || '';
}

window.addEventListener('message', (e) => {
    const data = e.data || {};
    if (data.action === 'open') {
        open = true;
        text = data.text || {};
        text.imagePath = data.imagePath;
        placeables = data.placeables || [];
        recipes = data.recipes || [];
        bag = data.bag || [];
        pieces = data.pieces || [];
        setMode('fill');
        setText();
        render();
        $('bench').classList.remove('hidden');
    } else if (data.action === 'cup') {
        if (!open) return;
        pieces = data.pieces || [];
        if (data.bag) bag = data.bag;
        render();
    } else if (data.action === 'stopDrag') {
        drag = null;
        ghost.classList.add('hidden');
    } else if (data.action === 'mode') {
        setMode(data.mode);
        if (data.keys) {
            text.keys = data.keys;
            $('t-keys').textContent = data.keys;
        }
    } else if (data.action === 'close') {
        open = false;
        mode = 'fill';
        drag = null;
        tiltHeld.a = false;
        tiltHeld.d = false;
        ghost.classList.add('hidden');
        tip.classList.add('hidden');
        $('bag').classList.remove('drop-target');
        $('bench').classList.add('hidden');
    }
});
