// b_textscene NUI
// Lua ส่งข้อความ (ตำแหน่ง + ทิศขวา/บน + ความกว้างเป็นเมตร) และกล้องทุกเฟรม
// ที่นี่คำนวณมุม 4 มุมบนจอ แล้วบิดการ์ด 480px ด้วย matrix3d (homography) ให้ติดผิวจริง

const RESOURCE = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'b_textscene';
const BASE_W = 480;     // ความกว้างการ์ดใน CSS (.card)
const NEAR = 0.15;      // เมตร มุมไหนใกล้กล้องกว่านี้ = ไม่วาด

const $ = (id) => document.getElementById(id);
const post = (name, data = {}) =>
    fetch(`https://${RESOURCE}/${name}`, { method: 'POST', body: JSON.stringify(data) }).catch(() => {});

const state = {
    styles: [],
    durations: [],
    maxLength: 250,
    maxLines: 8,
    view: { distance: 25, readDistance: 6 },
    scenes: new Map(),   // id -> { data, el, ratio, born } (el = null จนกว่าจะเข้าระยะมองเห็น)
    visible: new Map(),  // id -> dist
    focus: null,
    preview: null,       // { el, ratio }
    allowedStyles: [],   // สไตล์ที่คนเปิดหน้าเขียนใช้ได้
    editor: { style: null, duration: 1 },
    readerId: null,
    hintMode: null,      // 'place' | 'focus' | null
};

// ---------------------------------------------------------------- vector
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const arr = (v) => [v.x, v.y, v.z];

// ---------------------------------------------------------------- homography
// หา H ที่พา (0,0) (w,0) (0,h) (w,h) ไปยังจุดบนจอ 4 จุด (แก้สมการ 8 ตัวแปร)
function homography(w, h, dst) {
    const src = [[0, 0], [w, 0], [0, h], [w, h]];
    const A = [];
    for (let i = 0; i < 4; i++) {
        const [x, y] = src[i];
        const [X, Y] = dst[i];
        A.push([x, y, 1, 0, 0, 0, -x * X, -y * X, X]);
        A.push([0, 0, 0, x, y, 1, -x * Y, -y * Y, Y]);
    }
    for (let c = 0; c < 8; c++) {
        let p = c;
        for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
        if (Math.abs(A[p][c]) < 1e-9) return null;
        [A[c], A[p]] = [A[p], A[c]];
        for (let r = 0; r < 8; r++) {
            if (r === c) continue;
            const f = A[r][c] / A[c][c];
            for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k];
        }
    }
    const s = A.map((row, i) => row[8] / row[i]);
    const [a, b, c, d, e, f, g, hh] = s;
    return `matrix3d(${a},${d},0,${g},${b},${e},0,${hh},0,0,1,0,${c},${f},0,1)`;
}

// จุดในโลก -> พิกเซลบนจอ (null = อยู่หลังกล้อง)
function project(p, cam, W, H) {
    const d = sub(p, cam.c);
    const z = dot(d, cam.f);
    if (z < NEAR) return null;
    const x = dot(d, cam.r);
    const y = dot(d, cam.u);
    return [W * 0.5 * (1 + x / (z * cam.th)), H * 0.5 * (1 - y / (z * cam.tv))];
}

// วางการ์ดลงจอ คืน false ถ้าวาดไม่ได้ (หลังกล้อง / หันหลังให้)
function place(el, ratio, s, cam, W, H) {
    const pos = arr(s.pos);
    let right = arr(s.right);
    const up = arr(s.up);
    const upright = s.anchor === 'bottom';
    const wm = s.width;
    const hm = wm * ratio;

    // มองจากด้านหลัง: ป้ายตั้งตรงพลิกให้อ่านได้ทั้งสองฝั่ง, ติดผิวไม่แสดง
    const normal = cross(right, up);
    if (dot(normal, sub(cam.c, pos)) < 0) {
        if (!upright) return false;
        right = mul(right, -1);
    }

    const center = upright ? add(pos, mul(up, hm / 2)) : pos;
    const hr = mul(right, wm / 2);
    const hu = mul(up, hm / 2);
    const corners = [
        add(sub(center, hr), hu), // บนซ้าย
        add(add(center, hr), hu), // บนขวา
        sub(sub(center, hr), hu), // ล่างซ้าย
        sub(add(center, hr), hu), // ล่างขวา
    ];
    const pts = [];
    for (const c of corners) {
        const p = project(c, cam, W, H);
        if (!p) return false;
        pts.push(p);
    }
    const m = homography(BASE_W, BASE_W * ratio, pts);
    if (!m) return false;
    el.style.transform = m;
    return true;
}

// ---------------------------------------------------------------- การ์ด
const SILHOUETTE = '<svg class="wp-sil" viewBox="0 0 120 120" aria-hidden="true">'
    + '<path d="M30 46c2-10 8-16 30-16s28 6 30 16c6 1 12 3 14 6-8 3-22 4-44 4s-36-1-44-4c2-3 8-5 14-6z"/>'
    + '<path d="M44 56c0 14 7 26 16 26s16-12 16-26z"/>'
    + '<path d="M22 120c2-20 16-32 38-32s36 12 38 32z"/></svg>';

function div(cls, text) {
    const el = document.createElement('div');
    el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
}

// ใบประกาศจับของ b_police (poster = { name, reason, reward, photo, officer, status })
// "<span>label</span> text" without innerHTML (text comes from players)
function labelled(cls, label, text, bold) {
    const el = div(cls);
    const s = document.createElement('span');
    s.textContent = label;
    el.append(s);
    if (bold) {
        const b = document.createElement('b');
        b.textContent = text;
        el.append(b);
    } else {
        el.append(` ${text}`);
    }
    return el;
}

function fillWanted(card, poster) {
    const p = poster || {};
    const photo = div('wp-photo');
    photo.innerHTML = SILHOUETTE;
    if (typeof p.photo === 'string' && p.photo.startsWith('https://')) {
        const img = document.createElement('img');
        img.alt = '';
        img.onload = () => { photo.querySelector('.wp-sil')?.remove(); };
        img.onerror = () => img.remove();
        img.src = p.photo;
        photo.appendChild(img);
    }
    card.append(
        div('wp-paper'),
        div('wp-head', 'WANTED'),
        photo,
        div('wp-name', p.name || '?'),
        labelled('wp-reason', 'ข้อหา', p.reason || ''),
        labelled('wp-reward', 'ค่าหัว', `$${Number(p.reward) || 0}`, true),
        div('wp-dead', 'DEAD OR ALIVE'),
        div('wp-foot', p.officer ? `ออกโดย ${p.officer}` : ''),
    );
    if (p.status) card.appendChild(div('wp-stamp', p.status));
}

function setCard(card, style, text, poster) {
    card.className = `card style-${style}`;
    card.replaceChildren();
    if (style === 'wanted') return fillWanted(card, poster);
    card.appendChild(div('card-text', text));
}

function buildCard(style, text, poster) {
    const card = document.createElement('div');
    setCard(card, style, text, poster);
    return card;
}

function measure(entry) {
    if (!entry.el) return;
    const h = entry.el.offsetHeight;
    if (h > 0) entry.ratio = h / BASE_W;
}

// สร้าง DOM เฉพาะตอนข้อความเข้าระยะมองเห็น (ข้อความไกลๆ ไม่กิน layer / ไม่โหลดรูป)
function createEl(entry) {
    const { data } = entry;
    const el = document.createElement('div');
    // เล่นแอนิเมชันเกิดเฉพาะข้อความที่เพิ่งวาง (ไม่ใช่ตอนเดินเข้าระยะของเก่า)
    const fresh = entry.born && performance.now() - entry.born < 2000;
    el.className = 'scene off' + (fresh ? ' born' : '');
    entry.born = 0;
    el.appendChild(buildCard(data.style, data.text, data.poster));
    $('world').appendChild(el);
    entry.el = el;
    entry.opacity = null;
    entry.blur = null;
    measure(entry);
    // fonts the card needs may still be loading: measure again once they are in
    document.fonts.ready.then(() => measure(entry));
}

function destroyEl(entry) {
    if (!entry.el) return;
    entry.el.remove();
    entry.el = null;
}

function addScene(data, born) {
    removeScene(data.id);
    state.scenes.set(data.id, { data, el: null, ratio: 0.3, born: born ? performance.now() : 0 });
}

function removeScene(id) {
    const entry = state.scenes.get(id);
    if (!entry) return;
    destroyEl(entry);
    state.scenes.delete(id);
    if (state.readerId === id) closeReader(true);
}

// ความชัดตามระยะ: ใกล้กว่า readDistance = ชัด, ไกลกว่านั้นค่อยๆ เบลอและจางจนหายที่ distance
function fade(dist) {
    const { distance, readDistance } = state.view;
    if (dist <= readDistance) return { opacity: 1, blur: 0 };
    const t = Math.min(1, (dist - readDistance) / Math.max(0.01, distance - readDistance));
    return { opacity: 1 - t * t, blur: t * 4 };
}

// ---------------------------------------------------------------- ทุกเฟรม
// วนเฉพาะที่มองเห็น ที่เหลือถูกซ่อนไว้แล้วตอนได้ 'visible'
function frame(cam) {
    const W = window.innerWidth;
    const H = window.innerHeight;

    for (const [id, dist] of state.visible) {
        const entry = state.scenes.get(id);
        if (!entry) continue;
        if (!entry.el) createEl(entry);
        const el = entry.el;
        if (!place(el, entry.ratio, entry.data, cam, W, H)) {
            el.classList.add('off');
            continue;
        }
        el.classList.remove('off');
        // เขียน style เฉพาะตอนค่าเปลี่ยน (filter blur เปลี่ยนทีไรต้องวาดใหม่)
        const f = fade(dist);
        const opacity = f.opacity.toFixed(2);
        const blur = f.blur > 0.05 ? `blur(${f.blur.toFixed(1)}px)` : '';
        if (entry.opacity !== opacity) el.style.opacity = entry.opacity = opacity;
        if (entry.blur !== blur) el.style.filter = entry.blur = blur;
        el.classList.toggle('focus', state.focus === id);
    }

    updatePreview(cam.preview, cam, W, H);
}

function updatePreview(p, cam, W, H) {
    if (!p) {
        if (state.preview) {
            state.preview.el.remove();
            state.preview = null;
        }
        return;
    }
    if (!state.preview) {
        const el = document.createElement('div');
        el.className = 'scene preview off';
        el.appendChild(buildCard(p.style, p.text, p.poster));
        $('world').appendChild(el);
        state.preview = { el, ratio: 0.3 };
        measure(state.preview);
    }
    const pv = state.preview;
    if (!p.pos || !place(pv.el, pv.ratio, p, cam, W, H)) {
        pv.el.classList.add('off');
        return;
    }
    pv.el.classList.remove('off');
}

// ---------------------------------------------------------------- แถบปุ่ม
function showHint(html) {
    const el = $('hint');
    if (html === null) {
        el.classList.add('hidden');
        return;
    }
    el.innerHTML = html;
    el.classList.remove('hidden');
}

function placeHint(msg) {
    if (!msg.show) {
        state.hintMode = null;
        showHint(null);
        updatePreview(null);
        return;
    }
    state.hintMode = 'place';
    const mode = msg.mode === 'upright' ? 'ตั้งตรง' : 'ติดผิว';
    showHint(
        (msg.valid ? '' : '<b class="warn">ชี้ไปที่กำแพงหรือพื้น</b>') +
        '<div><kbd>Enter</kbd>วาง</div>' +
        '<div><kbd>Backspace</kbd>ยกเลิก</div>' +
        `<div><kbd>ลูกกลิ้ง</kbd>ขนาด <span>${msg.width.toFixed(2)} ม.</span></div>` +
        '<div><kbd>Q</kbd><kbd>E</kbd>หมุน</div>' +
        `<div><kbd>R</kbd><span>${mode}</span></div>`
    );
}

function focusHint() {
    if (state.hintMode === 'place') return;
    if (state.focus !== null && state.scenes.has(state.focus)) {
        state.hintMode = 'focus';
        showHint('<div><kbd>G</kbd>อ่านข้อความ</div>');
    } else if (state.hintMode === 'focus') {
        state.hintMode = null;
        showHint(null);
    }
}

// ---------------------------------------------------------------- หน้าเขียน
function textLength(s) { return [...s].length; }

function renderChips(container, items, active, onPick) {
    container.innerHTML = '';
    items.forEach((item) => {
        const b = document.createElement('button');
        b.className = 'chip' + (item.value === active ? ' active' : '');
        b.textContent = item.label;
        b.onclick = () => onPick(item.value);
        container.appendChild(b);
    });
}

// ปุ่มเลือกสไตล์ / ระยะเวลา สร้างใหม่เฉพาะตอนเปิดหน้าเขียนหรือกดเลือก ไม่ใช่ทุกครั้งที่พิมพ์
function refreshChips() {
    renderChips($('styles'), state.allowedStyles.map((s) => ({ value: s.id, label: s.label })), state.editor.style, (v) => {
        state.editor.style = v;
        refreshChips();
        refreshEditor();
    });
    $('durations').parentElement.classList.toggle('hidden', state.durations.length <= 1);
    renderChips($('durations'), state.durations.map((label, i) => ({ value: i + 1, label })), state.editor.duration, (v) => {
        state.editor.duration = v;
        refreshChips();
    });
}

function refreshEditor() {
    const text = $('text').value;
    const len = textLength(text);
    const lines = text.split('\n').length;
    const count = $('count');
    count.textContent = `${len} / ${state.maxLength}`;
    const over = len > state.maxLength || lines > state.maxLines;
    count.classList.toggle('over', over);
    $('submit').disabled = over || text.trim() === '' || !state.editor.style;
    setCard($('sample'), state.editor.style || 'do', text.trim() || 'ข้อความตัวอย่าง');
}

function openEditor(admin) {
    state.allowedStyles = state.styles.filter((s) => admin || !s.admin);
    if (!state.allowedStyles.some((s) => s.id === state.editor.style)) {
        state.editor.style = state.allowedStyles[0] ? state.allowedStyles[0].id : null;
    }
    $('editor').classList.remove('hidden');
    refreshChips();
    refreshEditor();
    setTimeout(() => $('text').focus(), 30);
}

function closeEditor(send) {
    $('editor').classList.add('hidden');
    if (send) post('close');
}

function submitEditor() {
    if ($('submit').disabled) return;
    const text = $('text').value.trim();
    closeEditor(false);
    post('editorSubmit', { text, style: state.editor.style, duration: state.editor.duration });
    $('text').value = '';
}

$('text').addEventListener('input', refreshEditor);
$('submit').onclick = submitEditor;
$('cancel').onclick = () => closeEditor(true);

// ---------------------------------------------------------------- หน้าอ่าน
let deleteArmed = false;

function openReader(id, canDelete) {
    const entry = state.scenes.get(id);
    if (!entry) return post('close');
    state.readerId = id;
    setCard($('readCard'), entry.data.style, entry.data.text, entry.data.poster);
    deleteArmed = false;
    const del = $('delete');
    del.textContent = 'ลบข้อความนี้';
    del.classList.toggle('hidden', !canDelete);
    $('reader').classList.remove('hidden');
}

function closeReader(send = true) {
    if (state.readerId === null) return;
    state.readerId = null;
    $('reader').classList.add('hidden');
    if (send) post('close');
}

$('readClose').onclick = () => closeReader(true);
$('delete').onclick = () => {
    if (!deleteArmed) {
        deleteArmed = true;
        $('delete').textContent = 'กดอีกครั้งเพื่อยืนยัน';
        return;
    }
    const id = state.readerId;
    closeReader(false);
    post('delete', { id });
};

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (!$('editor').classList.contains('hidden')) closeEditor(true);
        else closeReader(true);
    } else if (e.key === 'Enter' && e.ctrlKey && !$('editor').classList.contains('hidden')) {
        e.preventDefault();
        submitEditor();
    }
});

// ---------------------------------------------------------------- จาก Lua
window.addEventListener('message', (event) => {
    const msg = event.data;
    switch (msg.action) {
        case 'init':
            state.styles = msg.styles || [];
            state.durations = msg.durations || [];
            state.maxLength = msg.maxLength;
            state.maxLines = msg.maxLines;
            state.view = msg.view || state.view;
            $('text').maxLength = msg.maxLength * 2;
            break;
        case 'scenes':
            for (const id of [...state.scenes.keys()]) removeScene(id);
            (msg.scenes || []).forEach((s) => addScene(s, false));
            break;
        case 'add':
            addScene(msg.scene, true);
            break;
        case 'remove':
            removeScene(msg.id);
            break;
        case 'visible': {
            const prev = state.visible;
            state.visible = new Map((msg.items || []).map((i) => [i.id, i.dist]));
            state.focus = msg.focus ?? null;
            // Lua หยุดส่งกล้องเมื่อไม่มีอะไรให้เห็น ต้องเอาออกเองตรงนี้ ไม่งั้นค้างบนจอ
            // อันที่เพิ่งหลุดจากรายการ: ลบ DOM ทิ้ง (เข้าระยะอีกครั้งค่อยสร้างใหม่)
            for (const id of prev.keys()) {
                const entry = state.scenes.get(id);
                if (entry && !state.visible.has(id)) destroyEl(entry);
            }
            focusHint();
            break;
        }
        case 'cam':
            frame(msg);
            break;
        case 'placeHint':
            placeHint(msg);
            break;
        case 'editor':
            openEditor(msg.admin === true);
            break;
        case 'reader':
            openReader(msg.id, msg.canDelete === true);
            break;
    }
});

// ฟอนต์โหลดเสร็จ ความสูงตัวหนังสือเปลี่ยน วัดใหม่
// (ฟอนต์ใบประกาศจับโหลดตอนมีการ์ดใช้ครั้งแรก หลัง fonts.ready ตอนเปิดหน้า: ใช้ loadingdone ด้วย
// ไม่งั้นความสูงที่วัดไว้สั้นเกิน การ์ดจะโดนบีบแบน)
function remeasureAll() {
    for (const id of state.visible.keys()) {
        const entry = state.scenes.get(id);
        if (entry) measure(entry);
    }
    if (state.preview) measure(state.preview);
}
document.fonts.ready.then(remeasureAll);
document.fonts.addEventListener('loadingdone', remeasureAll);
