// Redeem box (players) and code panel (admins). Every call goes through client/client.lua,
// the server checks everything again.
(() => {
    const RES = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'b_redeemcode';
    const post = (name, body) => fetch(`https://${RES}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(body || {}),
    }).then(r => r.json()).catch(() => null);

    const $ = id => document.getElementById(id);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    // Lua sends an empty table as {} instead of []
    const arr = v => Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []);

    const RANDOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const randomCode = (n = 10) => Array.from({ length: n }, () => RANDOM_CHARS[Math.floor(Math.random() * RANDOM_CHARS.length)]).join('');

    let toastTimer = null;
    function toast(text, bad) {
        const el = $('toast');
        el.textContent = text;
        el.className = 'toast' + (bad ? ' bad' : '');
        el.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { el.hidden = true; }, 3000);
    }

    // clipboard API is blocked in the game browser, execCommand still works
    function copy(text) {
        const area = document.createElement('textarea');
        area.value = text;
        document.body.appendChild(area);
        area.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        area.remove();
        toast(ok ? `คัดลอก ${text} แล้ว` : 'คัดลอกไม่ได้', !ok);
    }

    function closeAll() {
        post('close');
    }

    // ================================================================ redeem box
    const R = { busy: false };

    function openRedeem() {
        $('admin').hidden = true;
        $('redeem').hidden = false;
        $('redeem-input').value = '';
        setRedeemMsg('', '');
        $('redeem-got').hidden = true;
        $('redeem-got').innerHTML = '';
        setTimeout(() => $('redeem-input').focus(), 30);
    }

    function setRedeemMsg(text, kind) {
        const el = $('redeem-msg');
        el.textContent = text;
        el.className = 'msg' + (kind ? ' ' + kind : '');
    }

    $('redeem-input').addEventListener('input', e => {
        const clean = e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
        if (clean !== e.target.value) e.target.value = clean;
    });

    $('redeem-form').addEventListener('submit', async e => {
        e.preventDefault();
        if (R.busy) return;
        const code = $('redeem-input').value.trim();
        if (code.length < 4) return setRedeemMsg('ใส่โค้ดอย่างน้อย 4 ตัว', 'bad');

        R.busy = true;
        $('redeem-btn').disabled = true;
        setRedeemMsg('กำลังตรวจโค้ด...', '');
        $('redeem-got').hidden = true;
        const res = await post('redeem', { code });
        R.busy = false;
        $('redeem-btn').disabled = false;

        if (!res || !res.ok) return setRedeemMsg((res && res.error) || 'ใช้โค้ดไม่สำเร็จ', 'bad');
        setRedeemMsg(`รับของจากโค้ด ${res.code} สำเร็จ ของเข้ากระเป๋าแล้ว`, 'ok');
        $('redeem-got').innerHTML = arr(res.items).map(it => `<li><span>${esc(it.label || it.name)}</span><b>x${Number(it.count) || 0}</b></li>`).join('');
        $('redeem-got').hidden = false;
        $('redeem-input').value = '';
    });

    // ================================================================ admin panel
    const A = { items: [], codes: [], now: 0, offset: 0, limits: {}, picked: [], filter: '', suggestIndex: 0, deleteArmed: null };

    function setData(data) {
        if (!data) return;
        if (data.codes !== undefined) A.codes = arr(data.codes);
        if (data.now) A.offset = Number(data.now) - Date.now() / 1000; // server clock - browser clock
        if (data.items) A.items = arr(data.items);
        if (data.limits) A.limits = data.limits;
    }
    const serverNow = () => Date.now() / 1000 + A.offset;

    function openAdmin(data) {
        $('redeem').hidden = true;
        $('admin').hidden = false;
        $('claims').hidden = true;
        setData(data);
        renderPicked();
        renderCodes();
        setCreateMsg('', '');
    }

    function setCreateMsg(text, kind) {
        const el = $('create-msg');
        el.textContent = text;
        el.className = 'msg' + (kind ? ' ' + kind : '');
    }

    // ---------------- item picker
    function suggestions() {
        const q = $('c-search').value.trim().toLowerCase();
        if (!q) return [];
        return A.items.filter(it => `${it.label} ${it.name}`.toLowerCase().includes(q)).slice(0, 40);
    }

    function renderSuggest() {
        const list = suggestions();
        const box = $('c-suggest');
        if (!$('c-search').value.trim()) { box.hidden = true; return; }
        A.suggestIndex = Math.min(A.suggestIndex, Math.max(0, list.length - 1));
        box.innerHTML = list.length
            ? list.map((it, i) => `<button type="button" class="${i === A.suggestIndex ? 'on' : ''}" data-item="${esc(it.name)}"><b>${esc(it.label)}</b><span>${esc(it.name)}</span></button>`).join('')
            : '<div class="none">ไม่พบไอเทม</div>';
        box.hidden = false;
    }

    function addItem(name) {
        const it = A.items.find(x => x.name === name);
        if (!it) return;
        const existing = A.picked.find(x => x.name === name);
        if (existing) existing.count += 1;
        else {
            if (A.picked.length >= (A.limits.maxItems || 10)) return toast(`ใส่ได้ไม่เกิน ${A.limits.maxItems || 10} อย่าง`, true);
            A.picked.push({ name: it.name, label: it.label, count: 1 });
        }
        $('c-search').value = '';
        $('c-suggest').hidden = true;
        renderPicked();
        $('c-search').focus();
    }

    function renderPicked() {
        const max = A.limits.maxItems || 10;
        $('c-items-count').textContent = `${A.picked.length}/${max}`;
        $('c-items').innerHTML = A.picked.length
            ? A.picked.map((it, i) => `<li><div><b>${esc(it.label)}</b><small>${esc(it.name)}</small></div>
                <input type="number" min="1" max="${A.limits.maxCount || 1000}" step="1" value="${it.count}" data-count="${i}" aria-label="จำนวน">
                <button type="button" class="x" data-remove="${i}" aria-label="เอาออก">&times;</button></li>`).join('')
            : '<li class="empty">ยังไม่มีไอเทม ค้นหาด้านบนแล้วคลิกเพื่อเพิ่ม</li>';
    }

    $('c-search').addEventListener('input', () => { A.suggestIndex = 0; renderSuggest(); });
    $('c-search').addEventListener('keydown', e => {
        const list = suggestions();
        if (e.key === 'ArrowDown') { e.preventDefault(); A.suggestIndex = Math.min(list.length - 1, A.suggestIndex + 1); renderSuggest(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); A.suggestIndex = Math.max(0, A.suggestIndex - 1); renderSuggest(); }
        else if (e.key === 'Enter') { e.preventDefault(); if (list[A.suggestIndex]) addItem(list[A.suggestIndex].name); }
    });
    $('c-suggest').addEventListener('mousedown', e => {
        const b = e.target.closest('[data-item]');
        if (b) { e.preventDefault(); addItem(b.dataset.item); }
    });
    $('c-search').addEventListener('blur', () => setTimeout(() => { $('c-suggest').hidden = true; }, 120));
    $('c-search').addEventListener('focus', renderSuggest);

    $('c-items').addEventListener('input', e => {
        const i = e.target.dataset.count;
        if (i === undefined) return;
        A.picked[Number(i)].count = Math.floor(Number(e.target.value)) || 0;
    });
    $('c-items').addEventListener('click', e => {
        const b = e.target.closest('[data-remove]');
        if (!b) return;
        A.picked.splice(Number(b.dataset.remove), 1);
        renderPicked();
    });

    $('c-code').addEventListener('input', e => {
        const clean = e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
        if (clean !== e.target.value) e.target.value = clean;
    });
    $('c-random').addEventListener('click', () => { $('c-code').value = randomCode(); });

    // ---------------- create
    let creating = false;
    $('create-form').addEventListener('submit', async e => {
        e.preventDefault();
        if (creating) return;
        const code = $('c-code').value.trim();
        const maxUses = Number($('c-uses').value);
        const duration = Number($('c-dur').value);
        const maxCount = A.limits.maxCount || 1000;

        if (code && (code.length < 4 || code.length > 32)) return setCreateMsg('โค้ดต้องยาว 4-32 ตัว', 'bad');
        if (!Number.isInteger(maxUses) || maxUses < 0) return setCreateMsg('จำนวนคนที่รับได้ต้องเป็นเลขเต็ม 0 ขึ้นไป', 'bad');
        if (!Number.isInteger(duration) || duration < 0) return setCreateMsg('ระยะเวลาต้องเป็นเลขเต็ม 0 ขึ้นไป', 'bad');
        if (!A.picked.length) return setCreateMsg('เพิ่มไอเทมอย่างน้อย 1 อย่าง', 'bad');
        const bad = A.picked.find(it => !Number.isInteger(it.count) || it.count < 1 || it.count > maxCount);
        if (bad) return setCreateMsg(`จำนวนของ ${bad.label} ต้องอยู่ระหว่าง 1-${maxCount}`, 'bad');

        creating = true;
        $('create-btn').disabled = true;
        setCreateMsg('กำลังสร้าง...', '');
        const res = await post('adminCreate', {
            code, maxUses, duration, unit: $('c-unit').value,
            items: A.picked.map(it => ({ name: it.name, count: it.count })),
        });
        creating = false;
        $('create-btn').disabled = false;

        if (!res || !res.ok) return setCreateMsg((res && res.error) || 'สร้างโค้ดไม่สำเร็จ', 'bad');
        setData(res);
        setCreateMsg('', '');
        $('created-code').textContent = res.created;
        $('created').hidden = false;
        $('c-code').value = '';
        A.picked = [];
        renderPicked();
        renderCodes();
    });
    $('created-copy').addEventListener('click', () => copy($('created-code').textContent));

    // ---------------- code list
    function timeLeft(seconds) {
        if (seconds <= 0) return 'หมดอายุแล้ว';
        const d = Math.floor(seconds / 86400), h = Math.floor(seconds % 86400 / 3600), m = Math.ceil(seconds % 3600 / 60);
        if (d > 0) return `เหลือ ${d} วัน ${h} ชม.`;
        if (h > 0) return `เหลือ ${h} ชม. ${m} นาที`;
        return `เหลือ ${m} นาที`;
    }
    const dateText = ts => ts ? new Date(ts * 1000).toLocaleString('th-TH', { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '-';

    function codeState(c) {
        const expired = c.expiresAt && c.expiresAt <= serverNow();
        if (!c.active) return ['ปิดอยู่', 'bad'];
        if (expired) return ['หมดอายุ', 'bad'];
        if (c.maxUses > 0 && c.uses >= c.maxUses) return ['รับครบแล้ว', 'warn'];
        return ['ใช้งานได้', 'ok'];
    }

    function renderCodes() {
        const q = A.filter.toLowerCase();
        const list = A.codes.filter(c => !q || `${c.code} ${arr(c.items).map(i => `${i.label} ${i.name}`).join(' ')}`.toLowerCase().includes(q));
        $('code-count').textContent = `${A.codes.length} โค้ด`;
        $('code-list').innerHTML = list.length ? list.map(c => {
            const [label, kind] = codeState(c);
            const uses = c.maxUses > 0 ? `${c.uses}/${c.maxUses} คน` : `${c.uses} คน (ไม่จำกัด)`;
            const expiry = c.expiresAt ? `${timeLeft(c.expiresAt - serverNow())} · ถึง ${dateText(c.expiresAt)}` : 'ไม่หมดอายุ';
            const items = arr(c.items).map(i => `${esc(i.label || i.name)} x${Number(i.count) || 0}`).join(', ');
            const armed = A.deleteArmed === c.id;
            return `<div class="code-row${kind === 'ok' ? '' : ' dim'}">
                <div class="code-top"><b class="code mono">${esc(c.code)}</b><span class="chip ${kind}">${label}</span></div>
                <div class="code-meta">รับแล้ว ${uses} · ${esc(expiry)} · สร้างโดย ${esc(c.createdBy || '-')} ${esc(dateText(c.createdAt))}</div>
                <div class="code-items">${items || '-'}</div>
                <div class="code-acts">
                    <button type="button" class="btn sm" data-op="copy" data-code="${esc(c.code)}">คัดลอก</button>
                    <button type="button" class="btn sm" data-op="claims" data-id="${c.id}" data-code="${esc(c.code)}">คนที่รับ (${c.uses})</button>
                    <button type="button" class="btn sm" data-op="toggle" data-id="${c.id}">${c.active ? 'ปิดโค้ด' : 'เปิดโค้ด'}</button>
                    <button type="button" class="btn sm red" data-op="delete" data-id="${c.id}">${armed ? 'กดอีกครั้งเพื่อลบ' : 'ลบ'}</button>
                </div></div>`;
        }).join('') : `<div class="list-empty">${A.codes.length ? 'ไม่พบโค้ดที่ค้นหา' : 'ยังไม่มีโค้ด สร้างได้จากฝั่งซ้าย'}</div>`;
    }

    $('code-filter').addEventListener('input', e => { A.filter = e.target.value; renderCodes(); });

    let armTimer = null;
    $('code-list').addEventListener('click', async e => {
        const b = e.target.closest('[data-op]');
        if (!b) return;
        const id = Number(b.dataset.id);
        const op = b.dataset.op;
        if (op === 'copy') return copy(b.dataset.code);
        if (op === 'claims') return showClaims(id, b.dataset.code);
        if (op === 'delete' && A.deleteArmed !== id) {
            A.deleteArmed = id;
            clearTimeout(armTimer);
            armTimer = setTimeout(() => { A.deleteArmed = null; renderCodes(); }, 3000);
            return renderCodes();
        }
        A.deleteArmed = null;
        b.disabled = true;
        const res = await post(op === 'delete' ? 'adminDelete' : 'adminToggle', { id });
        if (!res || !res.ok) { b.disabled = false; return toast((res && res.error) || 'ทำไม่สำเร็จ', true); }
        setData(res);
        renderCodes();
        toast(op === 'delete' ? 'ลบโค้ดแล้ว' : 'เปลี่ยนสถานะแล้ว');
    });

    async function showClaims(id, code) {
        const m = $('claims');
        m.innerHTML = `<div class="card"><header class="card-head"><div><small>คนที่รับโค้ด</small><h1 class="mono">${esc(code)}</h1></div><button type="button" class="x" data-close-modal>&times;</button></header><p class="msg" style="padding:0 20px">กำลังโหลด...</p></div>`;
        m.hidden = false;
        const res = await post('adminClaims', { id });
        if (m.hidden) return;
        const list = res && res.ok ? arr(res.claims) : null;
        m.querySelector('.card').innerHTML = `<header class="card-head"><div><small>คนที่รับโค้ด</small><h1 class="mono">${esc(code)}</h1></div><button type="button" class="x" data-close-modal>&times;</button></header>
            ${list === null ? '<p class="msg bad" style="padding:0 20px">โหลดรายชื่อไม่ได้</p>'
                : list.length ? `<ul class="claims">${list.map(c => `<li><div>${esc(c.name || '-')}<br><span>Char ID ${esc(c.charId ?? '-')} · ${esc(c.claimer)}</span></div><span>${esc(dateText(c.at))}</span></li>`).join('')}</ul>`
                : '<p class="msg" style="padding:0 20px 16px">ยังไม่มีคนรับ</p>'}`;
    }
    $('claims').addEventListener('click', e => {
        if (e.target === $('claims') || e.target.closest('[data-close-modal]')) $('claims').hidden = true;
    });

    // time left keeps counting while the panel is open
    setInterval(() => { if (!$('admin').hidden && !A.deleteArmed) renderCodes(); }, 30000);

    // ================================================================ shared
    document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeAll));

    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        if ($('redeem').hidden && $('admin').hidden) return;
        e.preventDefault();
        if (!$('claims').hidden) { $('claims').hidden = true; return; }
        if (!$('c-suggest').hidden) { $('c-suggest').hidden = true; return; }
        closeAll();
    });

    window.addEventListener('message', e => {
        const msg = e.data || {};
        if (msg.action === 'openRedeem') openRedeem();
        else if (msg.action === 'openAdmin') {
            $('created').hidden = true;
            openAdmin(msg.data);
        } else if (msg.action === 'close') {
            $('redeem').hidden = true;
            $('admin').hidden = true;
            $('claims').hidden = true;
        }
    });
})();
