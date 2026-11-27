'use strict';

const $ = (id) => document.getElementById(id);
const resource = typeof GetParentResourceName === 'function' ? GetParentResourceName() : null;

const el = {
    backdrop: $('backdrop'),
    panel: $('cook'),
    title: $('title'),
    timer: $('fire-timer'),
    timerLabel: $('fire-label'),
    timerTime: $('fire-time'),
    timerFill: $('fire-fill'),
    bag: $('bag'),
    bagZone: $('bag-zone'),
    bagEmpty: $('bag-empty'),
    slots: $('slots'),
    stage: document.querySelector('.stage'),
    resultSlot: $('result-slot'),
    resultName: $('result-name'),
    resultMeta: $('result-meta'),
    clearBtn: $('clear-btn'),
    cookBtn: $('cook-btn'),
    cookLabel: $('cook-label'),
    progress: $('progress'),
    progressFill: $('progress-fill'),
    ghost: $('ghost'),
    fuelBtn: $('fuel-btn'),
    stationLabel: $('station-label'),
    progressText: $('progress-text'),
};

// คำที่ใช้ในหน้า ตามจุดคราฟ (กองไฟ = ทำอาหาร, หม้อปรุงยา = ปรุงยา)
function action() {
    return (data && data.action) || 'ทำอาหาร';
}

let fueling = false;    // รอ server ตอบหลังเติมไม้

let data = null;        // payload จาก server
let slots = [];         // [{ item, amount } | null]
let cooking = false;
let waiting = false;    // รอ server ตอบหลังกดทำอาหาร
let fireEndsAt = null;  // Date.now() ที่ไฟดับ (null = ไม่ดับ)
let fireOut = false;
let timerHandle = null;

function post(name, body) {
    if (!resource) return Promise.resolve();
    return fetch(`https://${resource}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(body || {}),
    }).catch(() => {});
}

// ---------------------------------------------------------------- helpers
// Lua ส่ง table ว่างมาเป็น {} ไม่ใช่ [] -> แปลงให้เป็น array เสมอ
function toArray(value) {
    if (Array.isArray(value)) return value;
    if (value && typeof value === 'object') return Object.values(value);
    return [];
}

function itemInfo(item) {
    return (data.items || []).find((i) => i.item === item);
}

function itemLabel(item) {
    const info = itemInfo(item);
    return info ? info.label : item;
}

function placed(item) {
    return slots.reduce((sum, s) => sum + (s && s.item === item ? s.amount : 0), 0);
}

function available(item) {
    const info = itemInfo(item);
    return (info ? info.count : 0) - placed(item);
}

function contents() {
    const map = {};
    slots.forEach((s) => { if (s) map[s.item] = (map[s.item] || 0) + s.amount; });
    return map;
}

// ของในช่องตรงกับสูตรไหน (ต้องตรงกับ matchRecipe ใน server.lua)
// ไอเทมนี้อยู่กลุ่มไหน ('@ชื่อกลุ่ม') ส่งมาจาก server
function groupKeyOf(item) {
    return (data.groupOf && data.groupOf[item]) || null;
}

// ของในช่องตรงกับสูตรนี้ไหม คืนค่าจำนวนครั้ง หรือ null (ต้องตรงกับ matchOne ใน server.lua)
// สูตรที่ใช้กลุ่ม ('@fish_large') นับรวมทุกไอเทมในกลุ่มที่ใส่มา ของในช่องทุกชิ้นต้องถูกใช้
function matchOne(recipe, map) {
    const used = new Set();
    let times = null;
    for (const [key, amount] of Object.entries(recipe.ingredients)) {
        let have = 0;
        if (key.startsWith('@')) {
            for (const [item, n] of Object.entries(map)) {
                if (groupKeyOf(item) === key) { have += n; used.add(item); }
            }
        } else if (map[key]) {
            have = map[key];
            used.add(key);
        }
        if (!have || have % amount !== 0 || (times !== null && have / amount !== times)) return null;
        times = have / amount;
    }
    for (const item of Object.keys(map)) if (!used.has(item)) return null;
    return times;
}

function match(map) {
    if (!Object.keys(map).length || !data.recipes) return null;
    for (const recipe of data.recipes) {
        const times = matchOne(recipe, map);
        if (times) return { recipe, times };
    }
    return null;
}

// รหัสของชุดวัตถุดิบ (ต้องตรงกับ recipeSignature ใน server.lua)
function gcd(a, b) {
    while (b) [a, b] = [b, a % b];
    return a;
}

function signature(map) {
    const keys = Object.keys(map).sort();
    const g = keys.reduce((acc, k) => gcd(acc, map[k]), 0);
    const str = keys.map((k) => `${k}:${map[k] / g}`).join(',');
    let h = 5381;
    for (const byte of new TextEncoder().encode(str)) h = (h * 33 + byte) >>> 0;
    return { h, g };
}

// ของในช่องตรงกับสูตรที่ยังไม่มีสกิลไหม (server ส่งมาแค่รหัส ไม่ส่งชื่อวัตถุดิบ)
function isSkillLocked(map) {
    const locked = toArray(data.skillLocked);
    if (!locked.length || !Object.keys(map).length) return false;

    // เช็คทั้งแบบชื่อไอเทมตรงๆ และแบบรวมเป็นกลุ่ม (สูตรที่ใช้ '@กลุ่ม' เซ็นด้วยชื่อกลุ่ม)
    const grouped = {};
    for (const [item, n] of Object.entries(map)) {
        const key = groupKeyOf(item) || item;
        grouped[key] = (grouped[key] || 0) + n;
    }
    return [signature(map), signature(grouped)].some((sig) =>
        locked.some((l) => l.h === sig.h && sig.g % l.g === 0));
}

function icon(item) {
    const frag = document.createDocumentFragment();
    const img = document.createElement('img');
    img.src = data.imagePath.replace('%s', item);
    img.alt = '';
    img.onerror = () => {
        const fb = document.createElement('span');
        fb.className = 'fallback';
        fb.textContent = (itemLabel(item) || '?').charAt(0);
        img.replaceWith(fb);
    };
    frag.appendChild(img);
    return frag;
}

function countBadge(n) {
    const b = document.createElement('span');
    b.className = 'count';
    b.textContent = n;
    return b;
}

function fmtTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- render
function renderBag() {
    el.bag.innerHTML = '';
    const items = data.items || [];
    el.bagEmpty.classList.toggle('hidden', items.length > 0);

    for (const info of items) {
        const left = available(info.item);
        const wrap = document.createElement('div');
        wrap.className = 'bag-item' + (left <= 0 ? ' used-up' : '');

        const slot = document.createElement('div');
        slot.className = 'slot';
        slot.title = info.label;
        slot.dataset.item = info.item;
        slot.appendChild(icon(info.item));
        slot.appendChild(countBadge(left));
        if (left > 0) slot.addEventListener('pointerdown', (e) => beginDrag(e, { from: 'bag', item: info.item }));

        const name = document.createElement('span');
        name.className = 'name';
        name.textContent = info.label;

        wrap.append(slot, name);
        el.bag.appendChild(wrap);
    }
}

function renderSlots(popIndex) {
    el.slots.innerHTML = '';
    slots.forEach((s, i) => {
        const slot = document.createElement('div');
        slot.className = 'slot cook-slot ' + (s ? 'filled' : 'empty');
        slot.dataset.index = i;

        if (s) {
            slot.title = itemLabel(s.item);
            slot.appendChild(icon(s.item));
            slot.appendChild(countBadge(s.amount));

            const remove = document.createElement('button');
            remove.className = 'remove';
            remove.textContent = '✕';
            remove.title = 'เอาออก';
            remove.addEventListener('pointerdown', (e) => e.stopPropagation());
            remove.addEventListener('click', () => setSlot(i, null));
            slot.appendChild(remove);

            slot.addEventListener('pointerdown', (e) => beginDrag(e, { from: 'slot', index: i, item: s.item }));
        }
        if (i === popIndex) slot.classList.add('pop');

        // คลิกขวา = เอาออก 1, ลูกกลิ้ง = เพิ่ม/ลด 1
        slot.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            if (slots[i]) changeSlot(i, -1);
        });
        slot.addEventListener('wheel', (e) => {
            e.preventDefault();
            if (slots[i]) changeSlot(i, e.deltaY < 0 ? 1 : -1);
        }, { passive: false });

        el.slots.appendChild(slot);
    });
}

function renderResult() {
    const map = contents();
    const empty = Object.keys(map).length === 0;
    const preview = Array.isArray(data.recipes);
    const found = preview ? match(map) : null;

    el.stage.classList.remove('match', 'wrong');
    el.resultSlot.innerHTML = '';
    el.resultMeta.classList.remove('bad');

    let canCook = !empty && !fireOut;

    if (found) {
        const gain = found.recipe.result.amount * found.times;
        el.stage.classList.add('match');
        el.resultSlot.className = 'slot result-slot';
        el.resultSlot.appendChild(icon(found.recipe.result.item));
        el.resultSlot.appendChild(countBadge(gain));
        el.resultName.textContent = found.recipe.label;
        el.resultName.classList.remove('muted');

        const secs = Math.ceil((found.recipe.time * found.times) / 1000);
        if (found.times > data.maxBatch) {
            el.resultMeta.textContent = `ทำได้ครั้งละไม่เกิน ${data.maxBatch} ชุด`;
            el.resultMeta.classList.add('bad');
            canCook = false;
        } else {
            const chance = found.recipe.chance != null && found.recipe.chance < 100 ? ` · โอกาสสำเร็จ ${found.recipe.chance}%` : '';
            el.resultMeta.textContent = `${found.times} ชุด · ใช้เวลา ${secs} วินาที${chance}`;
        }
    } else {
        el.resultSlot.className = 'slot result-slot empty';
        const q = document.createElement('span');
        q.className = 'slot-q';
        q.textContent = '?';
        el.resultSlot.appendChild(q);
        el.resultName.classList.add('muted');

        if (empty) {
            el.resultName.textContent = '—';
            el.resultMeta.textContent = '';
        } else if (preview && isSkillLocked(map)) {
            // ใส่ถูกสูตร แต่ยังไม่มีสกิลของสูตรนั้น
            el.stage.classList.add('wrong');
            el.resultName.textContent = '???';
            el.resultMeta.textContent = (data.text && data.text.skillTooLow) || 'ฝีมือคุณไม่ถึงพอที่จะคราฟสูตรนี้';
            el.resultMeta.classList.add('bad');
            canCook = false;
        } else if (preview) {
            el.stage.classList.add('wrong');
            el.resultName.textContent = 'ไม่รู้จักสูตรนี้';
            el.resultMeta.textContent = 'ของในช่องไม่ตรงกับสูตรไหนเลย';
            el.resultMeta.classList.add('bad');
            canCook = false;
        } else {
            el.resultName.textContent = '???';
            el.resultMeta.textContent = `กด${action()}เพื่อลองดูว่าได้อะไร`;
        }
    }

    if (fireOut) {
        el.resultMeta.textContent = `ไฟดับแล้ว ${action()}ไม่ได้`;
        el.resultMeta.classList.add('bad');
    }

    // ปุ่ม
    el.cookBtn.classList.toggle('cancel', cooking);
    if (cooking) {
        el.cookLabel.textContent = 'ยกเลิก';
        el.cookBtn.disabled = false;
    } else {
        el.cookLabel.textContent = waiting ? 'กำลังเริ่ม...' : action();
        el.cookBtn.disabled = waiting || !canCook;
    }
    el.clearBtn.disabled = cooking || waiting || empty;
}

// ไม้ที่ยังเติมได้ (ถ้าไม้เป็นของทำอาหารด้วย หักส่วนที่อยู่ในช่องออก)
function fuelAvailable() {
    return data && data.fuel ? data.fuel.count - placed(data.fuel.item) : 0;
}

function renderFuel() {
    const fuel = data.fuel;
    el.fuelBtn.classList.toggle('hidden', !fuel);
    if (!fuel) return;

    el.fuelBtn.disabled = fuelAvailable() <= 0 || cooking || waiting || fueling || fireOut;
}

function render(popIndex) {
    if (!data) return;
    renderBag();
    renderSlots(popIndex);
    renderResult();
    renderFuel();
}

function addFuel(amount) {
    if (!data || !data.fuel || fueling || cooking || waiting || fireOut) return;
    amount = Math.min(amount, fuelAvailable());
    if (amount <= 0) return;
    fueling = true;
    renderFuel();
    post('addFuel', { amount });
    // กันปุ่มค้างถ้า server ไม่ตอบ
    setTimeout(() => { if (fueling) { fueling = false; if (data) renderFuel(); } }, 3000);
}

el.fuelBtn.addEventListener('click', (e) => addFuel(e.shiftKey ? 5 : 1));

// ---------------------------------------------------------------- slot actions
function setSlot(i, value) {
    if (cooking || waiting) return;
    slots[i] = value && value.amount > 0 ? value : null;
    render(i);
}

function changeSlot(i, delta) {
    const s = slots[i];
    if (!s) return;
    if (delta > 0 && available(s.item) < delta) return;
    setSlot(i, { item: s.item, amount: s.amount + delta });
}

// ใส่ของจากกระเป๋าลงช่อง i (ช่องที่มีของอื่นอยู่ จะถูกแทนที่ ของเดิมกลับเข้ากระเป๋า)
function addFromBag(i, item, amount) {
    const s = slots[i];
    const current = s && s.item === item ? s.amount : 0;
    const add = Math.min(amount, available(item));
    if (add <= 0) return;
    setSlot(i, { item, amount: current + add });
}

// คลิก (ไม่ลาก) ของในกระเป๋า: ใส่ช่องที่มีของชนิดเดียวกัน หรือช่องว่างแรก
function quickAdd(item, amount) {
    let i = slots.findIndex((s) => s && s.item === item);
    if (i === -1) i = slots.findIndex((s) => !s);
    if (i === -1) return;
    addFromBag(i, item, amount);
}

// ลากจากช่อง i ไปช่อง j: ชนิดเดียวกัน = รวม, ต่างชนิด = สลับ
function moveSlot(i, j) {
    if (i === j) return;
    const a = slots[i];
    const b = slots[j];
    if (b && a && b.item === a.item) {
        slots[j] = { item: a.item, amount: a.amount + b.amount };
        slots[i] = null;
    } else {
        slots[j] = a;
        slots[i] = b;
    }
    render(j);
}

// ---------------------------------------------------------------- drag & drop (pointer events)
let drag = null;

function slotUnder(x, y) {
    const target = document.elementFromPoint(x, y);
    return target ? target.closest('.cook-slot') : null;
}

// ลากไม้มาวางที่กองไฟ (กล่องเวลา) = เติมไฟ
function fireUnder(x, y) {
    if (!drag || !data.fuel || drag.source.item !== data.fuel.item) return false;
    const target = document.elementFromPoint(x, y);
    return !!(target && target.closest('.fire-timer'));
}

function beginDrag(e, source) {
    if (e.button !== 0 || cooking || waiting || fireOut) return;
    e.preventDefault();
    drag = { source, startX: e.clientX, startY: e.clientY, active: false, shift: e.shiftKey, hover: null };
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragEnd, { once: true });
}

function dragAmount() {
    const { source } = drag;
    if (source.from === 'slot') return slots[source.index] ? slots[source.index].amount : 0;
    return drag.shift ? available(source.item) : 1;
}

function onDragMove(e) {
    if (!drag) return;
    if (!drag.active) {
        if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 5) return;
        drag.active = true;
        el.ghost.innerHTML = '';
        el.ghost.appendChild(icon(drag.source.item));
        el.ghost.appendChild(countBadge(dragAmount()));
        el.ghost.classList.remove('hidden');
        if (drag.source.from === 'slot') el.bagZone.classList.add('drop-target');
    }
    drag.shift = drag.shift || e.shiftKey;
    el.ghost.style.left = `${e.clientX}px`;
    el.ghost.style.top = `${e.clientY}px`;

    const over = slotUnder(e.clientX, e.clientY);
    if (over !== drag.hover) {
        if (drag.hover) drag.hover.classList.remove('hover');
        if (over) over.classList.add('hover');
        drag.hover = over;
    }
    el.timer.classList.toggle('drop', fireUnder(e.clientX, e.clientY));
}

function onDragEnd(e) {
    window.removeEventListener('pointermove', onDragMove);
    el.ghost.classList.add('hidden');
    el.bagZone.classList.remove('drop-target');
    if (!drag) return;

    const { source, active } = drag;
    const shift = drag.shift || e.shiftKey;
    const toFire = active && fireUnder(e.clientX, e.clientY);
    el.timer.classList.remove('drop');
    if (drag.hover) drag.hover.classList.remove('hover');
    drag = null;

    if (toFire) {
        if (source.from === 'slot') {
            // ไม้จากช่อง -> เอาออกจากช่องแล้วเติมไฟตามจำนวนนั้น
            const amount = slots[source.index] ? slots[source.index].amount : 0;
            setSlot(source.index, null);
            addFuel(amount);
        } else {
            addFuel(shift ? fuelAvailable() : 1);
        }
        return;
    }

    if (!active) {
        // คลิกเฉยๆ ที่ของในกระเป๋า = ใส่ช่องให้อัตโนมัติ
        if (source.from === 'bag') quickAdd(source.item, shift ? available(source.item) : 1);
        return;
    }

    const over = slotUnder(e.clientX, e.clientY);
    const j = over ? Number(over.dataset.index) : -1;

    if (source.from === 'bag') {
        if (j >= 0) addFromBag(j, source.item, shift ? available(source.item) : 1);
    } else if (j >= 0) {
        moveSlot(source.index, j);
    } else {
        // ลากออกนอกช่อง = คืนเข้ากระเป๋า
        setSlot(source.index, null);
    }
}

// ---------------------------------------------------------------- fire timer
function startTimer(remaining) {
    clearInterval(timerHandle);
    fireOut = false;
    el.timer.classList.remove('low', 'out');

    if (remaining == null) {
        fireEndsAt = null;
        el.timerLabel.textContent = 'ไฟ';
        el.timerTime.textContent = 'ไม่ดับ';
        el.timerFill.style.width = '100%';
        return;
    }

    fireEndsAt = Date.now() + remaining * 1000;
    el.timerLabel.textContent = 'ไฟดับใน';
    const tick = () => {
        const left = Math.max(0, (fireEndsAt - Date.now()) / 1000);
        el.timerTime.textContent = fmtTime(Math.ceil(left));
        el.timerFill.style.width = `${data.lifetime > 0 ? Math.min(100, (left / data.lifetime) * 100) : 100}%`;
        el.timer.classList.toggle('low', left > 0 && left <= 60);

        if (left <= 0 && !fireOut) {
            fireOut = true;
            el.timer.classList.remove('low');
            el.timer.classList.add('out');
            el.timerLabel.textContent = '';
            el.timerTime.textContent = 'ไฟดับแล้ว';
            clearInterval(timerHandle);
            renderResult();
            renderFuel();
        }
    };
    tick();
    timerHandle = setInterval(tick, 250);
}

// ---------------------------------------------------------------- cooking
function setCooking(on, duration) {
    cooking = on;
    waiting = false;
    el.panel.classList.toggle('busy', on);
    el.progress.classList.toggle('hidden', !on);

    el.progressFill.style.transition = 'none';
    el.progressFill.style.width = '0';
    if (on) {
        // บังคับ reflow แล้วค่อยเริ่มวิ่ง
        void el.progressFill.offsetWidth;
        el.progressFill.style.transition = `width ${duration}ms linear`;
        el.progressFill.style.width = '100%';
    }
    renderResult();
    renderFuel();
}

el.cookBtn.addEventListener('click', () => {
    if (cooking) {
        post('cancelCook');
        return;
    }
    if (waiting || fireOut) return;
    const list = slots.filter(Boolean).map((s) => ({ item: s.item, amount: s.amount }));
    if (!list.length) return;
    waiting = true;
    renderResult();
    post('cook', { slots: list });
});

el.clearBtn.addEventListener('click', () => {
    if (cooking || waiting) return;
    slots = slots.map(() => null);
    render();
});

// ---------------------------------------------------------------- open / close
function normalize(payload) {
    payload.items = toArray(payload.items);
    payload.recipes = payload.recipes == null ? null : toArray(payload.recipes);
    payload.groupOf = payload.groupOf && typeof payload.groupOf === 'object' ? payload.groupOf : {};
    payload.imagePath = payload.imagePath || 'nui://vorp_inventory/html/img/items/%s.png';
    payload.maxBatch = payload.maxBatch || 10;
    return payload;
}

function openCook(payload) {
    data = normalize(payload);
    fueling = false;
    el.timer.classList.remove('fueled', 'drop');
    slots = new Array(payload.slots || 4).fill(null);
    cooking = false;
    waiting = false;
    el.title.textContent = payload.title || 'กองไฟ';
    el.stationLabel.textContent = `ช่อง${action()}`;
    el.bagEmpty.textContent = `ไม่มีของที่ใช้${action()}`;
    el.progressText.textContent = `กำลัง${action()}...`;
    el.panel.classList.remove('busy');
    el.progress.classList.add('hidden');
    startTimer(payload.remaining);

    el.backdrop.classList.remove('hidden');
    el.panel.classList.remove('hidden');
    render();
}

// ข้อมูลใหม่หลังทำเสร็จ: สำเร็จ = ล้างช่อง, ไม่สำเร็จ = เก็บช่องไว้แต่ตัดส่วนที่ของไม่พอ
// เวลาเพิ่มขึ้น (มีคนเติมไม้) -> ไฟลุกวูบ
function flareIfLonger(remaining) {
    if (!fireEndsAt || remaining == null) return;
    if (Date.now() + remaining * 1000 > fireEndsAt + 1500) {
        el.timer.classList.remove('fueled');
        void el.timer.offsetWidth;
        el.timer.classList.add('fueled');
    }
}

function refresh(payload, success) {
    fueling = false;
    flareIfLonger(payload.remaining);
    data = normalize(payload);
    if (success) {
        slots = slots.map(() => null);
    } else {
        slots = slots.map((s) => {
            if (!s) return null;
            const info = itemInfo(s.item);
            return info ? { item: s.item, amount: Math.min(s.amount, info.count) } : null;
        });
        // หลายช่องชนิดเดียวกันอาจรวมเกิน ตัดจากช่องท้ายๆ
        for (let i = slots.length - 1; i >= 0; i--) {
            const s = slots[i];
            if (!s) continue;
            const over = -available(s.item);
            if (over > 0) slots[i] = s.amount - over > 0 ? { item: s.item, amount: s.amount - over } : null;
        }
    }
    startTimer(payload.remaining);
    render();
}

function hide() {
    clearInterval(timerHandle);
    el.backdrop.classList.add('hidden');
    el.panel.classList.add('hidden');
    el.ghost.classList.add('hidden');
    drag = null;
    data = null;
}

function closeCook() {
    hide();
    post('close');
}

document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeCook));

// ESC ปิดได้เสมอ (กันเมาส์ค้างถ้าหน้าเปิดไม่ขึ้น)
window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !window.bookOpen) closeCook();
});

window.addEventListener('message', (e) => {
    const msg = e.data || {};
    try {
        switch (msg.action) {
            case 'open': openCook(msg.data); break;
            case 'refresh': if (data) refresh(msg.data, msg.success); break;
            case 'cookStart': if (data) setCooking(true, msg.duration); break;
            case 'cookStop': if (data) setCooking(false); break;
            case 'fireTime': if (data) { flareIfLonger(msg.remaining); startTimer(msg.remaining); } break;
            case 'close': hide(); break;
        }
    } catch (err) {
        // หน้าพัง: แสดง error ใน F8 แล้วคืนเมาส์ให้ผู้เล่น
        console.error('[b_camp] UI error:', err && err.stack ? err.stack : err);
        post('uiError', { message: String(err && err.message ? err.message : err) });
        closeCook();
    }
});

// ---------------------------------------------------------------- เปิดดูในเบราว์เซอร์ (ไม่ได้อยู่ในเกม)
if (!resource && location.hash !== '#book') {
    // พื้นหลังจำลองฉากในเกม (มืดๆ) ไว้ดูหน้าตาในเบราว์เซอร์
    document.body.style.setProperty('background', 'radial-gradient(ellipse at 50% 70%, #3b2a1c 0%, #141210 60%, #0b0b0b 100%)', 'important');
    openCook({
        fireId: 1,
        title: 'กองไฟ',
        remaining: 254,
        lifetime: 900,
        fuel: { item: 'b_wood', label: 'ไม้', count: 12, seconds: 30, max: 900 },
        slots: 4,
        maxBatch: 10,
        imagePath: 'nui://vorp_inventory/html/img/items/%s.png',
        items: [
            { item: 'carrots', label: 'Carrot', count: 4 },
            { item: 'water', label: 'Water', count: 3 },
            { item: 'meat', label: 'เนื้อดิบ', count: 6 },
        ],
        recipes: [
            { ingredients: { carrots: 1, water: 1 }, result: { item: 'apple', amount: 1 }, label: 'Apple', time: 5000 },
        ],
    });
    // index.html#match = ตัวอย่างตอนใส่ของถูกสูตร, #wrong = ผิดสูตร
    if (location.hash === '#match') { slots[0] = { item: 'carrots', amount: 2 }; slots[1] = { item: 'water', amount: 2 }; render(); }
    // #empty = ไม่มีของที่ใช้ทำอาหาร (Lua ส่ง items เป็น {})
    if (location.hash === '#empty') openCook({ fireId: 1, remaining: 45, lifetime: 900, slots: 4, items: {}, recipes: {} });
    if (location.hash === '#wrong') { slots[0] = { item: 'meat', amount: 1 }; slots[2] = { item: 'water', amount: 1 }; render(); }
}
