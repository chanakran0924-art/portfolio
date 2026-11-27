const IS_PREVIEW = typeof GetParentResourceName === 'undefined';
const RESOURCE = IS_PREVIEW ? 'b_crafting' : GetParentResourceName();

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
};

function post(name, data = {}) {
    if (IS_PREVIEW) return console.log('[nui]', name, data);
    fetch(`https://${RESOURCE}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(data),
    }).catch(() => {});
}

// ---------------------------------------------------------------- icons
const ICONS = {
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    break: '<path d="M4 20 20 4"/><path d="M14 4h6v6"/><path d="M10 20H4v-6"/>',
    hammer: '<path d="m14 12-8.5 8.5a2.1 2.1 0 0 1-3-3L11 9"/><path d="M15 13 9 7l4-4 2 1 3-1 3 3-1 3 1 2z"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5"/><path d="M12 13v8"/>',
    pin: '<path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    cross: '<path d="M6 6l12 12M18 6 6 18"/>',
    table: '<path d="M3 8h18"/><path d="M5 8v11M19 8v11"/><path d="M5 13h14"/><path d="M8 5h8v3H8z"/>',
    lock: '<rect x="5" y="11" width="14" height="10"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
};

function icon(name) {
    const span = document.createElement('span');
    span.innerHTML = `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square" stroke-linejoin="miter">${ICONS[name] || ''}</svg>`;
    return span.firstChild;
}

function fillIcons(root = document) {
    root.querySelectorAll('[data-icon]').forEach((e) => e.replaceChildren(icon(e.dataset.icon)));
}

let imagePath = 'nui://vorp_inventory/html/img/items/%s.png';

// รูปจากกระเป๋า (vorp_inventory) ตามชื่อไอเทม ไม่มีรูป = ไอคอนกล่อง
function itemImage(entry) {
    const img = document.createElement('img');
    img.src = imagePath.replace('%s', entry.item);
    img.alt = '';
    img.onerror = () => {
        const ph = icon('box');
        ph.classList.add('placeholder');
        img.replaceWith(ph);
    };
    return img;
}

function hideAll() {
    $('craft').classList.add('hidden');
    $('manager').classList.add('hidden');
    $('confirm').classList.add('hidden');
    $('backdrop').classList.add('hidden');
}

function showPanel(id) {
    $('backdrop').classList.remove('hidden');
    $(id).classList.remove('hidden');
}

function close() {
    hideAll();
    post('close');
}

const fmtTime = (ms) => {
    const s = ms / 1000;
    if (s < 60) return `${s.toFixed(1).replace(/\.0$/, '')} วิ`;
    return `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')} นาที`;
};

// ---------------------------------------------------------------- craft
const craft = { data: null, category: null, recipe: null };

// VIP (b_card): ทั้งชุดเสร็จใน vipTime ถ้าสั้นกว่าเวลาปกติ
const craftTime = (r, amount) => {
    const normal = r.time * amount;
    const vip = craft.data && craft.data.vipTime;
    return vip ? Math.min(normal, vip) : normal;
};

function maxFor(recipe) {
    if (recipe.skillLocked) return 0;   // ยังไม่มีสกิลที่สูตรต้องการ
    let max = craft.data.maxAmount;
    for (const ing of recipe.ingredients) {
        const can = ing.keep ? (ing.have >= ing.amount ? Infinity : 0) : Math.floor(ing.have / ing.amount);
        max = Math.min(max, can);
    }
    return max;
}

function categoryLabel(id) {
    const c = craft.data.categories.find((x) => x.id === id);
    return c ? c.label : id;
}

function openCraft(data) {
    // เปิดค้างอยู่แล้ว (อัปเดตหลังคราฟเสร็จ) -> ไม่ต้องเล่นอนิเมชันเปิดใหม่
    const refresh = !$('craft').classList.contains('hidden');
    if (!refresh) hideAll();
    setCrafting(false);
    craft.data = data;
    imagePath = data.imagePath || imagePath;
    $('craft-title').textContent = data.title;

    // คงหมวด/สูตรเดิมไว้ตอนเปิดใหม่หลังคราฟเสร็จ
    if (!data.categories.some((c) => c.id === craft.category)) {
        craft.category = data.categories[0] ? data.categories[0].id : null;
    }

    const tabs = $('categories');
    tabs.replaceChildren();
    tabs.classList.toggle('hidden', data.categories.length < 2);
    for (const c of data.categories) {
        const b = el('button', 'tab', c.label);
        b.dataset.id = c.id;
        b.append(el('span', 'count', String(data.recipes.filter((r) => r.category === c.id).length)));
        b.onclick = () => { craft.category = c.id; craft.recipe = null; $('amt').value = 1; renderRecipes(); };
        tabs.append(b);
    }

    renderRecipes();
    if (!refresh) showPanel('craft');
}

function renderRecipes() {
    for (const t of $('categories').children) t.classList.toggle('active', t.dataset.id === craft.category);

    const list = craft.data.recipes.filter((r) => r.category === craft.category);
    const ul = $('recipe-list');
    ul.replaceChildren();

    $('empty').classList.toggle('hidden', list.length > 0);
    $('detail').classList.toggle('hidden', list.length === 0);
    if (!list.length) return;

    if (!list.some((r) => r.id === craft.recipe)) craft.recipe = list[0].id;

    for (const r of list) {
        const ok = maxFor(r) > 0;
        const li = el('li', 'recipe');
        li.dataset.id = r.id;
        if (!ok) li.classList.add('locked');

        const thumb = el('div', 'thumb');
        thumb.append(itemImage(r.result));

        const name = el('div', 'recipe-name');
        name.append(el('strong', null, r.label));
        const sub = el('small');
        sub.append(el('i', 'dot'), document.createTextNode(ok ? `พร้อมคราฟ · x${r.result.amount}`
            : (r.skillLocked ? `ต้องมีสกิล ${r.skillLocked}` : 'ส่วนประกอบไม่พอ')));
        name.append(sub);

        const chance = el('span', 'recipe-chance');
        chance.append(chanceText(r));
        li.append(thumb, name, chance);
        li.onclick = () => { craft.recipe = r.id; $('amt').value = 1; renderDetail(); };
        ul.append(li);
    }
    renderDetail();
}

// "25%" หรือ "25% +5%" (โบนัสจากสกิลเป็นสีเหลือง)
function chanceText(r) {
    const frag = document.createDocumentFragment();
    frag.append(`${r.baseChance ?? r.chance}%`);
    if (r.bonus > 0) frag.append(el('span', 'bonus', `+${r.bonus}%`));
    return frag;
}

function currentRecipe() {
    return craft.data.recipes.find((r) => r.id === craft.recipe);
}

function getAmount() {
    const max = Math.max(1, maxFor(currentRecipe()));
    let n = parseInt($('amt').value, 10);
    if (!Number.isFinite(n) || n < 1) n = 1;
    return Math.min(n, max);
}

function renderDetail() {
    const r = currentRecipe();
    if (!r) return;

    for (const li of $('recipe-list').children) li.classList.toggle('active', li.dataset.id === r.id);

    const amount = getAmount();
    const max = maxFor(r);
    $('amt').value = amount;

    $('d-img-box').replaceChildren(itemImage(r.result));
    $('d-qty').textContent = `x${r.result.amount * amount}`;
    $('d-category').textContent = categoryLabel(r.category).toUpperCase();
    $('d-name').textContent = r.label;
    $('d-yield').textContent = max > 0
        ? `คราฟ ${amount} ครั้ง · ได้สูงสุด ${r.result.amount * amount} ชิ้น · ทำได้อีก ${max} ครั้ง`
        : `ได้ ${r.result.amount} ชิ้นต่อครั้ง`;

    const chance = Math.max(0, Math.min(100, r.chance));
    // แสดง % ที่ตั้งไว้ในสูตร แล้วต่อด้วยโบนัสจากสกิล (สีเหลือง) - วงแหวนแสดงโอกาสรวม
    $('d-chance').replaceChildren(chanceText(r));
    $('d-ring').style.strokeDashoffset = 100 - chance;
    $('d-time').textContent = fmtTime(craftTime(r, amount));
    $('d-lose').textContent = chance >= 100 ? '—' : `${r.failLose}%`;

    // แยก 3 หมวด: ต้องมี (successOnly), ส่วนประกอบ, ค่าใช้จ่าย (เงิน)
    const required = r.ingredients.filter((ing) => ing.successOnly && !ing.money);
    const items = r.ingredients.filter((ing) => !ing.successOnly && !ing.money);
    const money = r.ingredients.filter((ing) => ing.money);

    let missing = 0;
    const needOf = (ing) => (ing.keep ? ing.amount : ing.amount * amount);
    for (const ing of r.ingredients) if (ing.have < needOf(ing)) missing++;

    $('d-required').replaceChildren(...required.map((ing) => ingredientRow(ing, needOf(ing))));
    $('d-required-wrap').classList.toggle('hidden', required.length === 0);
    $('d-ingredients').replaceChildren(...items.map((ing) => ingredientRow(ing, needOf(ing))));

    const moneyBox = $('d-money');
    moneyBox.replaceChildren();
    if (money.length) {
        const need = money.reduce((sum, ing) => sum + needOf(ing), 0);
        const have = money[0].have;
        const enough = have >= need;
        moneyBox.classList.toggle('missing', !enough);
        moneyBox.append(el('b', null, `$${fmtMoney(need)}`),
            el('span', null, enough ? `มี $${fmtMoney(have)}` : `ขาด $${fmtMoney(need - have)}`));
    }
    $('d-money-wrap').classList.toggle('hidden', money.length === 0);

    const ready = $('d-ready');
    ready.textContent = missing ? `ขาด ${missing} อย่าง` : 'ครบแล้ว';
    ready.classList.toggle('bad', missing > 0);

    $('craft-btn').disabled = max < 1;
    $('craft-btn-text').textContent = r.skillLocked ? `ต้องมีสกิล ${r.skillLocked}` : (max < 1 ? 'ของไม่พอ' : 'คราฟ');
}

function fmtMoney(n) {
    return Number(n).toLocaleString('en-US');
}

// แถวไอเทม (รูป + ชื่อ + จำนวน) ใช้ทั้งหมวด "ต้องมี" และ "ส่วนประกอบ"
function ingredientRow(ing, need) {
    const enough = ing.have >= need;
    const li = el('li', 'ing');
    if (!enough) li.classList.add('missing');

    const thumb = el('div', 'ing-img');
    thumb.append(itemImage(ing));

    const body = el('div', 'ing-body');
    const name = el('div', 'ing-name', ing.label);
    if (ing.keep) name.append(el('span', 'tag', 'เครื่องมือ'));
    const count = el('div', 'ing-count');
    const have = el('span');
    have.append(el('b', null, String(ing.have)), document.createTextNode(` / ${need}`));
    count.append(have, el('span', null, enough ? (ing.keep ? 'ไม่ถูกใช้' : '') : `ขาด ${need - ing.have}`));

    const bar = el('div', 'ing-bar');
    const fill = el('i');
    fill.style.width = `${Math.min(100, (ing.have / need) * 100)}%`;
    bar.append(fill);

    body.append(name, count, bar);

    const mark = el('span', 'ing-check');
    mark.append(icon(enough ? 'check' : 'cross'));

    li.append(thumb, body, mark);
    return li;
}

$('amt-minus').onclick = () => { $('amt').value = getAmount() - 1; renderDetail(); };
$('amt-plus').onclick = () => { $('amt').value = getAmount() + 1; renderDetail(); };
$('amt-max').onclick = () => { $('amt').value = Math.max(1, maxFor(currentRecipe())); renderDetail(); };
$('amt').onchange = renderDetail;

// ---------------------------------------------------------------- crafting progress
const progress = { raf: null };

function setCrafting(on, label) {
    document.body.classList.toggle('crafting', on);
    $('craft-progress').classList.toggle('hidden', !on);
    $('cp-cancel').classList.toggle('hidden', !on);
    $('stepper').classList.toggle('hidden', on);
    $('craft-btn').classList.toggle('hidden', on);
    if (on) {
        $('cp-label').textContent = label;
        $('cp-time').textContent = '';
        $('cp-fill').style.width = '0%';
    } else {
        cancelAnimationFrame(progress.raf);
    }
}

function startProgress(duration) {
    cancelAnimationFrame(progress.raf);
    const start = performance.now();
    const tick = (now) => {
        const t = Math.min(1, (now - start) / duration);
        $('cp-fill').style.width = `${t * 100}%`;
        $('cp-time').textContent = `${(Math.max(0, duration - (now - start)) / 1000).toFixed(1)} วิ`;
        if (t < 1) progress.raf = requestAnimationFrame(tick);
    };
    progress.raf = requestAnimationFrame(tick);
}

$('craft-btn').onclick = () => {
    const r = currentRecipe();
    if (!r || maxFor(r) < 1) return;
    const amount = getAmount();
    setCrafting(true, `กำลังคราฟ ${r.label} x${amount}`);
    post('craft', { tableId: craft.data.tableId, recipeId: r.id, amount });
    if (IS_PREVIEW) {
        startProgress(craftTime(r, amount));
        setTimeout(() => setCrafting(false), craftTime(r, amount));
    }
};

$('cp-cancel').onclick = () => {
    post('cancelCraft');
    if (IS_PREVIEW) setCrafting(false);
};

// ---------------------------------------------------------------- manager
const manager = { type: null };

function askConfirm(text, onYes) {
    $('confirm-text').textContent = text;
    $('confirm').classList.remove('hidden');
    $('confirm-yes').onclick = () => { $('confirm').classList.add('hidden'); onYes(); };
    $('confirm-no').onclick = () => $('confirm').classList.add('hidden');
}

function openManager(data) {
    hideAll();
    const types = data.types || [];
    if (!types.some((t) => t.id === manager.type)) manager.type = types[0] ? types[0].id : null;

    const chips = $('m-types');
    chips.replaceChildren();
    for (const t of types) {
        const b = el('button', 'chip', t.label);
        b.classList.toggle('active', t.id === manager.type);
        b.onclick = () => {
            manager.type = t.id;
            for (const c of chips.children) c.classList.toggle('active', c === b);
        };
        chips.append(b);
    }

    const typeLabel = Object.fromEntries(types.map((t) => [t.id, t.label]));
    const me = data.myCoords || { x: 0, y: 0, z: 0 };

    const list = data.tables || [];
    $('m-count').textContent = String(list.length);
    const ul = $('m-list');
    ul.replaceChildren();
    if (!list.length) ul.append(el('li', 'trow empty-row', 'ยังไม่มีโต๊ะ'));

    for (const t of list) {
        const c = t.coords;
        const dist = Math.hypot(c.x - me.x, c.y - me.y, c.z - me.z);

        const li = el('li', 'trow');
        const ic = el('span', 'trow-icon');
        ic.append(icon(t.locked ? 'lock' : 'table'));

        const info = el('div', 'trow-info');
        const title = el('strong', null, t.name);
        if (t.locked) title.append(el('span', 'tag', 'CONFIG'));
        info.append(title);
        info.append(el('small', 'mono',
            `${typeLabel[t.type] || t.type} · ${c.x.toFixed(1)}, ${c.y.toFixed(1)}, ${c.z.toFixed(1)} · ${Math.round(dist)}m`));

        const tp = el('button', 'ghost-btn', 'วาร์ป');
        tp.onclick = () => { hideAll(); post('teleport', { id: t.id }); };

        const del = el('button', 'ghost-btn danger', 'ลบ');
        del.disabled = !!t.locked;
        del.title = t.locked ? 'โต๊ะจาก config.lua ลบได้ที่ไฟล์เท่านั้น' : '';
        del.onclick = () => askConfirm(`ลบโต๊ะ "${t.name}" ?`, () => post('remove', { id: t.id }));

        li.append(ic, info, tp, del);
        ul.append(li);
    }

    showPanel('manager');
}

$('m-place').onclick = () => {
    if (!manager.type) return;
    hideAll();
    post('place', { type: manager.type, name: $('m-name').value.trim(), blip: $('m-blip').checked });
};

// ---------------------------------------------------------------- placement
function showPlacement(msg) {
    $('placement').classList.toggle('hidden', !msg.show);
    if (msg.show) {
        $('p-name').textContent = msg.name || 'โต๊ะใหม่';
        $('p-model').textContent = msg.model || '';
    }
}

function placementInfo(msg) {
    $('p-x').textContent = msg.x.toFixed(2);
    $('p-y').textContent = msg.y.toFixed(2);
    $('p-z').textContent = msg.z.toFixed(2);
    $('p-h').textContent = `${msg.heading.toFixed(0)}°`;
}

// ---------------------------------------------------------------- events
fillIcons();
document.querySelectorAll('[data-close]').forEach((b) => (b.onclick = close));

document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('confirm').classList.contains('hidden')) return $('confirm').classList.add('hidden');
    if (!$('craft').classList.contains('hidden') || !$('manager').classList.contains('hidden')) close();
});

window.addEventListener('message', ({ data: msg }) => {
    switch (msg.action) {
        case 'openCraft': return openCraft(msg.data);
        case 'openManager': return openManager(msg.data);
        case 'placement': return showPlacement(msg);
        case 'placementInfo': return placementInfo(msg);
        case 'craftStart': return startProgress(msg.duration);
        case 'craftStop': return setCrafting(false);
        case 'close': setCrafting(false); return hideAll();
    }
});

// ---------------------------------------------------------------- preview (เปิด index.html ในเบราว์เซอร์)
if (IS_PREVIEW) {
    document.body.classList.add('preview');
    $('preview-bar').classList.remove('hidden');

    const mockCraft = {
        tableId: 'c1', title: 'Workbench', maxAmount: 10, imagePath,
        categories: [{ id: 'tools', label: 'เครื่องมือ' }, { id: 'materials', label: 'วัตถุดิบ' }],
        recipes: [
            { id: 'axe', category: 'tools', label: 'ขวาน', result: { item: 'axe', amount: 1 }, chance: 75, time: 8000, failLose: 100,
              ingredients: [
                  { item: 'b_wood', label: 'ไม้', amount: 3, have: 30 },
                  { item: 'iron', label: 'เหล็ก', amount: 2, have: 0 },
                  { item: 'hammer', label: 'ค้อน', amount: 1, have: 1, keep: true },
              ] },
            { id: 'knife', category: 'tools', label: 'มีดล่าสัตว์', result: { item: 'knife', amount: 1 }, chance: 90, time: 5000, failLose: 50,
              ingredients: [{ item: 'b_wood', label: 'ไม้', amount: 1, have: 30 }, { item: 'iron', label: 'เหล็ก', amount: 1, have: 4 }] },
            { id: 'plank', category: 'materials', label: 'แผ่นไม้', result: { item: 'wood_plank', amount: 2 }, chance: 100, time: 3000, failLose: 100,
              ingredients: [{ item: 'b_wood', label: 'ไม้', amount: 1, have: 30 }] },
        ],
    };
    const mockManager = {
        types: [{ id: 'cooking', label: 'โต๊ะทำอาหาร' }, { id: 'medic', label: 'โต๊ะยา' }, { id: 'workbench', label: 'โต๊ะช่าง' }],
        myCoords: { x: 340, y: 1470, z: 179 },
        tables: [
            { id: 'c1', name: 'Workbench', type: 'workbench', locked: true, coords: { x: 348.355, y: 1472.952, z: 179.739 } },
            { id: 'p1', name: 'หมอเมืองแบล็ควอเตอร์', type: 'medic', coords: { x: -812.4, y: -1285.2, z: 43.6 } },
        ],
    };

    document.querySelectorAll('[data-preview]').forEach((b) => (b.onclick = () => {
        hideAll();
        showPlacement({ show: false });
        const v = b.dataset.preview;
        if (v === 'craft') openCraft(mockCraft);
        if (v === 'manager') openManager(mockManager);
        if (v === 'placement') {
            showPlacement({ show: true, name: 'โต๊ะช่าง', model: 'p_benchwork01x' });
            placementInfo({ x: 348.36, y: 1472.95, z: 179.74, heading: 297 });
        }
    }));
    openCraft(mockCraft);
}
