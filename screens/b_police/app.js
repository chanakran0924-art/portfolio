// b_police charges panel: pick a charge for a suspect, or create / edit / delete charges.
// Lua sends { action: 'open', data, targetName, canApply } and { action: 'close' }.

const resource = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'b_police';

const $ = (id) => document.getElementById(id);
const panel = $('panel');
const listView = $('list-view');
const formView = $('form-view');
const listEl = $('list');
const emptyEl = $('empty');
const searchEl = $('search');
const confirmEl = $('confirm');
const statusEl = $('status');

let data = null;          // { list, canCreate, canManageAll, canFine, canJail, myCharId, maxFine, maxJail }
let canApply = false;     // opened on a suspect (true) or from the station (false)
let selectedId = null;    // charge picked for the suspect, waiting for confirm
let armedDeleteId = null; // delete needs a second click
let editingId = null;     // charge being edited, null = new
let busy = false;

function post(endpoint, payload) {
    return fetch(`https://${resource}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(payload || {}),
    }).then((res) => res.json()).catch(() => null);
}

// Lua encodes an empty table as {} instead of []
function normalize(payload) {
    if (payload && !Array.isArray(payload.list)) payload.list = Object.values(payload.list || {});
    return payload;
}

function setStatus(text, kind) {
    statusEl.textContent = text || '';
    statusEl.className = `status${kind ? ` ${kind}` : ''}`;
}

function describe(charge) {
    const parts = [];
    if (charge.fine > 0) parts.push(`ปรับ $${charge.fine}`);
    if (charge.jail > 0) parts.push(`จำคุก ${charge.jail} นาที`);
    return parts.join(' + ');
}

function canEdit(charge) {
    return data.canCreate && (data.canManageAll || charge.createdCharId === data.myCharId);
}

function canUse(charge) {
    return charge.jail > 0 ? data.canJail : data.canFine;
}

function chip(text, extra) {
    const el = document.createElement('span');
    el.className = `chip${extra ? ` ${extra}` : ''}`;
    el.textContent = text;
    return el;
}

// ---------------------------------------------------------------- list

function renderList() {
    const query = searchEl.value.trim().toLowerCase();
    const charges = data.list.filter((c) => !query || c.label.toLowerCase().includes(query));
    listEl.replaceChildren();
    emptyEl.classList.toggle('hidden', charges.length > 0);
    emptyEl.textContent = data.list.length === 0
        ? (data.canCreate ? 'ยังไม่มีข้อหา กด "+ สร้างข้อหา" เพื่อเพิ่ม' : 'ยังไม่มีข้อหา')
        : 'ไม่พบข้อหาที่ค้นหา';

    for (const charge of charges) {
        const usable = canUse(charge);
        const row = document.createElement('div');
        row.className = 'row';
        if (canApply) row.classList.add(usable ? 'clickable' : 'locked');
        if (charge.id === selectedId) row.classList.add('selected');

        const main = document.createElement('div');
        main.className = 'row-main';
        const label = document.createElement('span');
        label.className = 'row-label';
        label.textContent = charge.label;
        const meta = document.createElement('span');
        meta.className = 'row-meta';
        if (charge.fine > 0) meta.append(chip(`$${charge.fine}`));
        if (charge.jail > 0) meta.append(chip(`คุก ${charge.jail} นาที`, 'chip-jail'));
        if (canApply && !usable) meta.append('ยศยังไม่พอส่งเข้าคุก');
        else if (charge.createdBy) meta.append(`โดย ${charge.createdBy}`);
        main.append(label, meta);
        row.append(main);

        if (canEdit(charge)) {
            const actions = document.createElement('div');
            actions.className = 'row-actions';

            const edit = document.createElement('button');
            edit.type = 'button';
            edit.className = 'icon-btn';
            edit.title = 'แก้ไข';
            edit.textContent = '✎';
            edit.addEventListener('click', (e) => { e.stopPropagation(); openForm(charge); });

            const del = document.createElement('button');
            del.type = 'button';
            const armed = armedDeleteId === charge.id;
            del.className = `icon-btn danger${armed ? ' armed' : ''}`;
            del.title = 'ลบ';
            del.textContent = armed ? 'ยืนยันลบ' : '✕';
            del.addEventListener('click', (e) => { e.stopPropagation(); onDelete(charge); });

            actions.append(edit, del);
            row.append(actions);
        }

        if (canApply && usable) {
            row.addEventListener('click', () => {
                selectedId = selectedId === charge.id ? null : charge.id;
                armedDeleteId = null;
                renderList();
                renderConfirm();
            });
        }
        listEl.append(row);
    }
}

function renderConfirm() {
    const charge = canApply && data.list.find((c) => c.id === selectedId);
    confirmEl.classList.toggle('hidden', !charge);
    if (!charge) return;
    $('confirm-label').textContent = charge.label;
    $('confirm-detail').textContent = charge.jail > 0
        ? `${describe(charge)} · ส่งเข้าคุกทันที`
        : describe(charge);
}

$('confirm-apply').addEventListener('click', () => {
    if (selectedId == null || busy) return;
    busy = true;
    post('apply', { id: selectedId }).finally(() => { busy = false; });
});

async function onDelete(charge) {
    if (armedDeleteId !== charge.id) {
        armedDeleteId = charge.id;
        return renderList();
    }
    if (busy) return;
    busy = true;
    const res = await post('delete', { id: charge.id });
    busy = false;
    armedDeleteId = null;
    if (res && res.ok) {
        data = normalize(res.data);
        if (selectedId === charge.id) selectedId = null;
        setStatus(res.message, 'ok');
    } else {
        setStatus(res && res.error ? res.error : 'ลบไม่สำเร็จ', 'error');
    }
    renderList();
    renderConfirm();
}

searchEl.addEventListener('input', () => { armedDeleteId = null; renderList(); });

// ---------------------------------------------------------------- form

const fLabel = $('f-label');
const fFine = $('f-fine');
const fJail = $('f-jail');
const formError = $('form-error');

function openForm(charge) {
    editingId = charge ? charge.id : null;
    armedDeleteId = null;
    fLabel.value = charge ? charge.label : '';
    fFine.value = charge ? charge.fine : 0;
    fJail.value = charge ? charge.jail : 0;
    fFine.max = data.maxFine;
    fJail.max = data.maxJail;
    $('hint-fine').textContent = `สูงสุด $${data.maxFine}`;
    $('hint-jail').textContent = `สูงสุด ${data.maxJail} นาที`;
    formError.classList.add('hidden');
    $('eyebrow').textContent = 'ข้อหา';
    $('title').textContent = charge ? 'แก้ไขข้อหา' : 'สร้างข้อหาใหม่';
    listView.classList.add('hidden');
    formView.classList.remove('hidden');
    setStatus('');
    fLabel.focus();
}

function closeForm() {
    formView.classList.add('hidden');
    listView.classList.remove('hidden');
    setHeader();
    renderList();
    renderConfirm();
}

function formFail(text) {
    formError.textContent = text;
    formError.classList.remove('hidden');
}

$('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    const label = fLabel.value.trim().replace(/\s+/g, ' ');
    const fine = Number(fFine.value || 0);
    const jail = Number(fJail.value || 0);
    if (!label) return formFail('ใส่ชื่อข้อหา');
    if (!Number.isInteger(fine) || fine < 0 || fine > data.maxFine) return formFail(`ค่าปรับต้องเป็น 0 - ${data.maxFine}`);
    if (!Number.isInteger(jail) || jail < 0 || jail > data.maxJail) return formFail(`เวลาจำคุกต้องเป็น 0 - ${data.maxJail} นาที`);
    if (fine + jail <= 0) return formFail('ต้องมีค่าปรับหรือเวลาจำคุกอย่างน้อยหนึ่งอย่าง');

    busy = true;
    $('form-save').disabled = true;
    const res = await post('save', { id: editingId, label, fine, jail });
    busy = false;
    $('form-save').disabled = false;
    if (!res || !res.ok) return formFail(res && res.error ? res.error : 'บันทึกไม่สำเร็จ');
    data = normalize(res.data);
    closeForm();
    setStatus(res.message, 'ok');
});

$('form-cancel').addEventListener('click', closeForm);
$('new-charge').addEventListener('click', () => openForm(null));

// ---------------------------------------------------------------- open / close

function setHeader() {
    $('eyebrow').textContent = canApply ? 'ตั้งข้อหา' : 'ข้อหา';
    $('title').textContent = canApply ? panel.dataset.targetName : 'จัดการข้อหา';
}

// ---------------------------------------------------------------- wanted poster

const posterEl = $('poster');
const posterImg = $('poster-img');
const posterSil = $('poster-sil');
const posterQueue = [];
let posterTimer = null;
let posterShowing = false;
let previewing = false;

posterImg.addEventListener('error', () => {
    posterImg.classList.add('hidden');
    posterSil.classList.remove('hidden');
});

function fillPoster(p) {
    $('poster-name').textContent = p.name || '?';
    $('poster-reason').textContent = p.reason || '...';
    $('poster-reward').textContent = `$${Number(p.reward) || 0}`;
    $('poster-officer').textContent = p.officer ? `ออกโดย ${p.officer}` : '';
    const photo = typeof p.photo === 'string' && p.photo.startsWith('https://') ? p.photo : '';
    posterImg.classList.toggle('hidden', !photo);
    posterSil.classList.toggle('hidden', Boolean(photo));
    if (photo && posterImg.getAttribute('src') !== photo) posterImg.src = photo;
    if (!photo) posterImg.removeAttribute('src');
}

function hidePoster(then) {
    clearTimeout(posterTimer);
    if (posterEl.classList.contains('hidden')) return then && then();
    posterEl.classList.add('leaving');
    posterTimer = setTimeout(() => {
        posterEl.classList.add('hidden');
        posterEl.classList.remove('leaving', 'preview');
        if (then) then();
    }, 320);
}

function showNextPoster() {
    if (posterShowing || previewing || posterQueue.length === 0) return;
    const p = posterQueue.shift();
    posterShowing = true;
    fillPoster(p);
    posterEl.classList.remove('hidden', 'leaving', 'preview');
    posterTimer = setTimeout(() => hidePoster(() => {
        posterShowing = false;
        showNextPoster();
    }), Math.max(3, Number(p.seconds) || 12) * 1000);
}

// form: live preview on the right while typing
const wReason = $('w-reason');
const wReward = $('w-reward');
const wPhoto = $('w-photo');
const wantedView = $('wanted-view');
const wantedError = $('wanted-error');
let wantedTargetName = '';
let maxReward = 5000;

function updatePreview() {
    fillPoster({
        name: wantedTargetName,
        reason: wReason.value.trim() || 'ข้อหา...',
        reward: wReward.value,
        photo: wPhoto.value.trim(),
    });
}

function openWantedForm(message) {
    wantedTargetName = message.targetName || '';
    maxReward = Number(message.maxReward) || 5000;
    wReason.value = '';
    wReward.value = 100;
    wReward.max = maxReward;
    wPhoto.value = '';
    $('hint-reward').textContent = `สูงสุด $${maxReward}`;
    $('w-photo-field').classList.toggle('hidden', message.allowPhoto !== true);
    wantedError.classList.add('hidden');

    data = null;
    listView.classList.add('hidden');
    formView.classList.add('hidden');
    wantedView.classList.remove('hidden');
    $('eyebrow').textContent = 'ออกประกาศจับ';
    $('title').textContent = wantedTargetName;
    setStatus('');
    panel.classList.remove('hidden');

    // the preview takes the poster spot; a real poster on screen goes away first
    previewing = true;
    clearTimeout(posterTimer);
    posterShowing = false;
    updatePreview();
    posterEl.classList.remove('hidden', 'leaving');
    posterEl.classList.add('preview');
    wReason.focus();
}

function endPreview() {
    if (!previewing) return;
    previewing = false;
    hidePoster(showNextPoster);
}

[wReason, wReward, wPhoto].forEach((el) => el.addEventListener('input', updatePreview));

$('wanted-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const reason = wReason.value.trim().replace(/\s+/g, ' ');
    const reward = Number(wReward.value || 0);
    const photo = wPhoto.value.trim();
    const fail = (text) => { wantedError.textContent = text; wantedError.classList.remove('hidden'); };
    if (!reason) return fail('ใส่ข้อหา');
    if (!Number.isInteger(reward) || reward < 0 || reward > maxReward) return fail(`ค่าหัวต้องเป็น 0 - ${maxReward}`);
    if (photo && !/^https:\/\/\S+$/.test(photo)) return fail('ลิงก์รูปต้องขึ้นต้นด้วย https://');
    hide();
    post('wanted', { reason, reward, photo: photo || null });
});

$('wanted-cancel').addEventListener('click', () => requestClose());

function open(message) {
    data = normalize(message.data);
    wantedView.classList.add('hidden');
    canApply = message.canApply === true;
    panel.dataset.targetName = message.targetName || '';
    selectedId = null;
    armedDeleteId = null;
    searchEl.value = '';
    $('new-charge').classList.toggle('hidden', !data.canCreate);
    formView.classList.add('hidden');
    listView.classList.remove('hidden');
    setHeader();
    setStatus(canApply ? 'เลือกข้อหา แล้วกด "ตั้งข้อหา"' : '');
    renderList();
    renderConfirm();
    panel.classList.remove('hidden');
}

function hide() {
    panel.classList.add('hidden');
    wantedView.classList.add('hidden');
    data = null;
    endPreview();
}

function requestClose() {
    hide();
    post('close');
}

$('close').addEventListener('click', requestClose);

document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || panel.classList.contains('hidden')) return;
    if (!formView.classList.contains('hidden')) return closeForm();
    requestClose();
});

window.addEventListener('message', (event) => {
    const message = event.data || {};
    if (message.action === 'open' && message.data) open(message);
    else if (message.action === 'wantedForm') openWantedForm(message);
    else if (message.action === 'poster') { posterQueue.push(message); showNextPoster(); }
    else if (message.action === 'close') hide();
});
