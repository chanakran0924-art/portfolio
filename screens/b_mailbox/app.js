// Mailbox (players), send page (admins) and the envelope HUD. Every call goes through
// client/client.lua and the server checks everything again.
(() => {
    const RES = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'b_mailbox';
    const post = (name, body) => fetch(`https://${RES}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(body || {}),
    }).then(r => r.json()).catch(() => null);

    const $ = id => document.getElementById(id);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    // Lua sends an empty table as {} instead of []
    const arr = v => Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []);
    const num = v => Number(v) || 0;
    const fmt = n => num(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

    let toastTimer = null;
    function toast(text, bad) {
        const el = $('toast');
        el.textContent = text;
        el.className = 'toast' + (bad ? ' bad' : '');
        el.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
    }

    let clockOffset = 0; // server clock - browser clock (seconds)
    function ago(ts) {
        if (!ts) return '';
        const s = Math.max(0, Date.now() / 1000 + clockOffset - ts);
        if (s < 60) return 'เมื่อสักครู่';
        if (s < 3600) return `${Math.floor(s / 60)} นาทีที่แล้ว`;
        if (s < 86400) return `${Math.floor(s / 3600)} ชม.ที่แล้ว`;
        if (s < 86400 * 7) return `${Math.floor(s / 86400)} วันที่แล้ว`;
        const d = new Date(ts * 1000);
        return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
    }

    function closeAll() { post('close'); }

    document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeAll));
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        if (!$('confirm').hidden) { $('confirm').hidden = true; return; }
        if (!$('mailbox').hidden || !$('admin').hidden) closeAll();
    });

    // ================================================================ HUD
    function setHud(count, hud) {
        const el = $('hud');
        if (hud) {
            if (hud.enabled === false) { el.hidden = true; el.dataset.off = '1'; return; }
            if (hud.top) el.style.top = hud.top;
            if (hud.right) el.style.right = hud.right;
        }
        if (el.dataset.off) return;
        const before = num($('hud-count').textContent);
        $('hud-count').textContent = count > 99 ? '99+' : count;
        el.hidden = count < 1;
        if (count > before) {
            el.classList.remove('bump');
            void el.offsetWidth;
            el.classList.add('bump');
        }
    }

    // ================================================================ attachments
    const RIDE = { horse: { glyph: '🐎', text: 'ม้า', unit: 'ตัว' }, cart: { glyph: '🛒', text: 'รถม้า', unit: 'คัน' } };
    const unitOf = it => (RIDE[it.kind] || {}).unit || 'ชิ้น';

    function artHtml(it) {
        if (it.money) return '<span>$</span>';
        if (it.gold) return '<span>G</span>';
        if (RIDE[it.kind]) return `<span>${RIDE[it.kind].glyph}</span>`;
        const glyph = it.kind === 'weapon' ? '🔫' : '📦';
        return `<img src="${esc(it.image)}" alt="" data-glyph="${glyph}">`;
    }

    // broken item image -> glyph
    document.addEventListener('error', e => {
        const img = e.target;
        if (img.tagName === 'IMG' && img.dataset.glyph) {
            const span = document.createElement('span');
            span.textContent = img.dataset.glyph;
            img.replaceWith(span);
        }
    }, true);

    // key = what the server takes: item index (1-based, Lua) or "money" / "gold"
    function attachments(mail) {
        const list = arr(mail.items).map((it, i) => ({ ...it, count: num(it.count), key: i + 1 }));
        if (num(mail.money) > 0) list.push({ money: true, key: 'money', label: 'เงิน', count: `$${fmt(mail.money)}` });
        if (num(mail.gold) > 0) list.push({ gold: true, key: 'gold', label: 'ทอง', count: fmt(mail.gold) });
        return list;
    }

    // panel under the attachments: take the clicked one, choose how many
    function pickHtml(mail, att) {
        const it = M.pick && att.find(a => a.key === M.pick);
        if (!it || !mail.pending) return '<p class="pick-hint">คลิกที่ของเพื่อเลือกรับทีละอย่าง (กระเป๋าใกล้เต็มก็เลือกของที่อยากได้ก่อน)</p>';
        const counted = typeof it.count === 'number';
        const amount = counted ? Math.min(Math.max(1, M.pickAmount || it.count), it.count) : 0;
        return `<div class="pick">
            <b>${esc(it.label || it.name)}</b>
            <span class="pick-have">${counted ? `มี x${it.count}` : esc(it.count)}</span>
            ${counted ? `<div class="stepper">
                <button type="button" data-step="-1" aria-label="ลด">−</button>
                <input type="number" id="pick-amount" min="1" max="${it.count}" value="${amount}" aria-label="จำนวนที่รับ">
                <button type="button" data-step="1" aria-label="เพิ่ม">+</button>
            </div>
            <button type="button" class="btn sm" data-act="pick-max">ทั้งหมด</button>` : ''}
            <button type="button" class="btn pri sm" data-act="pick-take" ${M.busy ? 'disabled' : ''}>รับ${counted ? ` ${amount} ${unitOf(it)}` : ''}</button>
        </div>`;
    }

    // ================================================================ player mailbox
    const M = { mails: [], selected: null, busy: false, pick: null, pickAmount: 0 };

    function setMails(data) {
        if (!data) return;
        if (data.now) clockOffset = num(data.now) - Date.now() / 1000;
        if (data.mails !== undefined) M.mails = arr(data.mails);
        if (M.selected && !M.mails.some(m => m.id === M.selected)) M.selected = null;
        renderList();
        renderView();
    }

    function openMailbox(data) {
        $('admin').hidden = true;
        $('mailbox').hidden = false;
        M.selected = null;
        setMails(data);
        const first = M.mails.find(m => !m.read || m.pending) || M.mails[0];
        if (first) select(first.id);
    }

    function renderList() {
        const list = $('mail-list');
        if (!M.mails.length) {
            list.innerHTML = '<div class="empty-note">ยังไม่มีจดหมาย</div>';
        } else {
            list.innerHTML = M.mails.map(m => `
                <button type="button" class="mail-row${m.read ? '' : ' unread'}${m.id === M.selected ? ' on' : ''}" data-id="${m.id}">
                    <span class="dot"></span>
                    <span class="mid">
                        <span class="subj">${esc(m.subject)}</span>
                        <span class="from">${esc(m.sender)}</span>
                        ${m.pending ? '<span class="gift">มีของแนบ</span>' : ''}
                    </span>
                    <span class="when">${esc(ago(m.at))}</span>
                </button>`).join('');
        }
        $('claim-all').disabled = M.busy || !M.mails.some(m => m.pending);
        $('delete-read').disabled = M.busy || !M.mails.some(m => m.read && !m.pending);
    }

    function renderView() {
        const view = $('mail-view');
        const mail = M.mails.find(m => m.id === M.selected);
        if (!mail) {
            view.innerHTML = `<div class="empty-note">${M.mails.length ? 'เลือกจดหมายทางซ้าย' : 'ไม่มีจดหมาย'}</div>`;
            return;
        }
        const att = attachments(mail);
        view.innerHTML = `
            <div class="mv-head">
                <h2>${esc(mail.subject)}</h2>
                <p>จาก ${esc(mail.sender)} · ${esc(ago(mail.at))}</p>
            </div>
            <div class="mv-body">${esc(mail.body) || '<span style="color:var(--muted)">(ไม่มีข้อความ)</span>'}</div>
            ${att.length ? `
            <div class="mv-attach">
                <h3>ของที่แนบมา</h3>
                <div class="attach-grid">${att.map(it => `
                    <button type="button" class="attach${M.pick === it.key ? ' on' : ''}" data-pick="${it.key}" ${mail.pending ? '' : 'disabled'}>
                        <span class="cnt">${typeof it.count === 'number' ? 'x' + it.count : esc(it.count)}</span>
                        <div class="art">${artHtml(it)}</div>
                        <div class="lbl">${esc(it.label || it.name)}</div>
                    </button>`).join('')}
                </div>
                ${pickHtml(mail, att)}
            </div>` : ''}
            <div class="mv-actions">
                ${mail.pending ? `<button type="button" class="btn pri" data-act="claim" ${M.busy ? 'disabled' : ''}>รับของ</button>` : ''}
                ${!mail.pending ? `<button type="button" class="btn red sm" data-act="delete" ${M.busy ? 'disabled' : ''}>ลบจดหมาย</button>` : ''}
            </div>`;
    }

    async function select(id) {
        if (M.selected !== id) { M.pick = null; M.pickAmount = 0; }
        M.selected = id;
        const mail = M.mails.find(m => m.id === id);
        renderList();
        renderView();
        if (mail && !mail.read) {
            mail.read = true;
            renderList();
            post('read', { id });
        }
    }

    async function run(name, body) {
        if (M.busy) return;
        M.busy = true;
        renderList();
        renderView();
        const res = await post(name, body);
        M.busy = false;
        if (!res) { toast('เซิร์ฟเวอร์ไม่ตอบ ลองใหม่อีกครั้ง', true); renderList(); renderView(); return; }
        if (res.error) toast(res.error, true);
        else if (res.left > 0) toast('กระเป๋าเต็ม ของที่เหลือยังอยู่ในจดหมาย', true);
        else if (res.taken > 0) toast('รับของแล้ว');
        // keep the picked item selected only if it is still the same item (indexes shift when one is used up)
        const before = name === 'claimItem' ? pickedItem() : null;
        setMails(res);
        if (name === 'claimItem') {
            const after = pickedItem();
            const same = before && after && (after.name || after.label) === (before.name || before.label);
            if (!same) M.pick = null;
            M.pickAmount = same && typeof after.count === 'number' ? after.count : 0;
            renderView();
        }
    }

    $('mail-list').addEventListener('click', e => {
        const row = e.target.closest('[data-id]');
        if (row) select(Number(row.dataset.id));
    });
    function pickedItem() {
        const mail = M.mails.find(m => m.id === M.selected);
        return mail && attachments(mail).find(a => a.key === M.pick);
    }

    $('mail-view').addEventListener('click', e => {
        if (!M.selected) return;
        const tile = e.target.closest('[data-pick]');
        if (tile) {
            const key = /^\d+$/.test(tile.dataset.pick) ? Number(tile.dataset.pick) : tile.dataset.pick;
            M.pick = M.pick === key ? null : key;
            const it = pickedItem();
            M.pickAmount = it && typeof it.count === 'number' ? it.count : 0;
            return renderView();
        }
        const step = e.target.closest('[data-step]');
        if (step) {
            const it = pickedItem();
            if (!it) return;
            M.pickAmount = Math.min(it.count, Math.max(1, (M.pickAmount || 1) + Number(step.dataset.step)));
            return renderView();
        }
        const b = e.target.closest('[data-act]');
        if (!b) return;
        if (b.dataset.act === 'claim') run('claim', { id: M.selected });
        if (b.dataset.act === 'delete') run('delete', { id: M.selected });
        if (b.dataset.act === 'pick-max') {
            const it = pickedItem();
            if (it) { M.pickAmount = it.count; renderView(); }
        }
        if (b.dataset.act === 'pick-take' && pickedItem()) {
            const it = pickedItem();
            run('claimItem', { id: M.selected, index: M.pick, amount: typeof it.count === 'number' ? M.pickAmount : 0 });
        }
    });
    $('mail-view').addEventListener('change', e => {
        if (e.target.id !== 'pick-amount') return;
        const it = pickedItem();
        if (!it) return;
        M.pickAmount = Math.min(it.count, Math.max(1, Math.floor(Number(e.target.value)) || 1));
        renderView();
    });
    $('claim-all').addEventListener('click', () => run('claimAll'));
    $('delete-read').addEventListener('click', () => run('deleteRead'));

    // ================================================================ admin
    const A = { items: [], online: [], batches: [], limits: {}, target: 'all', char: null, picked: [], suggestIndex: 0, sending: false };

    function setAdmin(data) {
        if (!data) return;
        // items and horses / carts share one picker; key tells a horse model from an item of the same name
        if (data.items) {
            A.items = arr(data.items).map(it => ({ ...it, kind: 'item' }))
                .concat(arr(data.rides).map(r => ({ ...r })))
                .map(it => ({ ...it, key: `${it.kind}:${it.name}` }));
        }
        if (data.online) A.online = arr(data.online);
        if (data.batches) A.batches = arr(data.batches);
        if (data.limits) A.limits = data.limits;
    }

    function openAdmin(data) {
        $('mailbox').hidden = true;
        $('admin').hidden = false;
        $('confirm').hidden = true;
        setAdmin(data);
        if (!$('m-sender').value) $('m-sender').value = data.defaultSender || '';
        $('m-subject').maxLength = A.limits.maxSubject || 60;
        $('m-body').maxLength = A.limits.maxBody || 1000;
        setTarget(A.target);
        renderPicked();
        renderOnline();
        renderBatches();
        updateLeft();
        setSendMsg('', '');
    }

    function setSendMsg(text, kind) {
        const el = $('send-msg');
        el.textContent = text;
        el.className = 'msg' + (kind ? ' ' + kind : '');
    }

    function updateLeft() {
        $('subject-left').textContent = `${$('m-subject').value.length}/${A.limits.maxSubject || 60}`;
        $('body-left').textContent = `${$('m-body').value.length}/${A.limits.maxBody || 1000}`;
    }
    $('m-subject').addEventListener('input', updateLeft);
    $('m-body').addEventListener('input', updateLeft);

    // ---------------- recipients
    function setTarget(target) {
        A.target = target;
        document.querySelectorAll('#target button').forEach(b => b.classList.toggle('on', b.dataset.target === target));
        $('char-field').hidden = target !== 'char';
        $('online-count').textContent = `${A.online.length} คน`;
    }
    $('target').addEventListener('click', e => {
        const b = e.target.closest('[data-target]');
        if (b) setTarget(b.dataset.target);
    });

    function pickChar(c) {
        A.char = c;
        $('char-search').value = '';
        $('char-suggest').hidden = true;
        const el = $('char-picked');
        if (!c) { el.hidden = true; return; }
        el.innerHTML = `<span><b>${esc(c.name)}</b><small>charid ${c.charId}${c.online ? ' · ออนไลน์' : ' · ออฟไลน์'}</small></span>
            <button type="button" class="x" data-unpick aria-label="เอาออก">&times;</button>`;
        el.hidden = false;
    }
    $('char-picked').addEventListener('click', e => { if (e.target.closest('[data-unpick]')) pickChar(null); });

    function renderOnline() {
        $('online-chips').innerHTML = A.online.map(p =>
            `<button type="button" data-char="${p.charId}" data-name="${esc(p.name)}"><span>[${p.id}]</span>${esc(p.name)}</button>`).join('');
    }
    $('online-chips').addEventListener('click', e => {
        const b = e.target.closest('[data-char]');
        if (b) pickChar({ charId: Number(b.dataset.char), name: b.dataset.name, online: true });
    });

    let searchTimer = null;
    let searchResults = [];
    $('char-search').addEventListener('input', () => {
        clearTimeout(searchTimer);
        const q = $('char-search').value.trim();
        if (!q) { $('char-suggest').hidden = true; return; }
        searchTimer = setTimeout(async () => {
            const res = await post('adminSearch', { query: q });
            if ($('char-search').value.trim() !== q) return;
            searchResults = res && res.ok ? arr(res.results) : [];
            $('char-suggest').innerHTML = searchResults.length
                ? searchResults.map((c, i) => `<button type="button" data-i="${i}"><b>${esc(c.name)}</b><span>charid ${c.charId}${c.online ? ' · ออนไลน์' : ''}</span></button>`).join('')
                : '<div class="none">ไม่พบตัวละคร</div>';
            $('char-suggest').hidden = false;
        }, 300);
    });
    $('char-suggest').addEventListener('mousedown', e => {
        const b = e.target.closest('[data-i]');
        if (b) { e.preventDefault(); pickChar(searchResults[Number(b.dataset.i)]); }
    });
    $('char-search').addEventListener('blur', () => setTimeout(() => { $('char-suggest').hidden = true; }, 150));

    // ---------------- item picker
    function suggestions() {
        const q = $('i-search').value.trim().toLowerCase();
        if (!q) return [];
        return A.items.filter(it => `${it.label} ${it.name} ${(RIDE[it.kind] || {}).text || ''}`.toLowerCase().includes(q)).slice(0, 40);
    }

    function renderSuggest() {
        const list = suggestions();
        const box = $('i-suggest');
        if (!$('i-search').value.trim()) { box.hidden = true; return; }
        A.suggestIndex = Math.min(A.suggestIndex, Math.max(0, list.length - 1));
        box.innerHTML = list.length
            ? list.map((it, i) => `<button type="button" class="${i === A.suggestIndex ? 'on' : ''}" data-item="${esc(it.key)}"><b>${RIDE[it.kind] ? RIDE[it.kind].glyph + ' ' : ''}${esc(it.label)}</b><span>${RIDE[it.kind] ? RIDE[it.kind].text + ' · ' : ''}${esc(it.name)}</span></button>`).join('')
            : '<div class="none">ไม่พบไอเทม</div>';
        box.hidden = false;
    }

    const maxCountOf = it => RIDE[it.kind] ? (A.limits.maxRide || 5) : (A.limits.maxCount || 10000);

    function addItem(key) {
        const it = A.items.find(x => x.key === key);
        if (!it) return;
        const existing = A.picked.find(x => x.key === key);
        if (existing) existing.count = Math.min(maxCountOf(existing), existing.count + 1);
        else {
            if (A.picked.length >= (A.limits.maxItems || 20)) return toast(`ใส่ได้ไม่เกิน ${A.limits.maxItems || 20} อย่าง`, true);
            A.picked.push({ key: it.key, kind: it.kind, name: it.name, label: it.label, count: 1 });
        }
        $('i-search').value = '';
        $('i-suggest').hidden = true;
        renderPicked();
        $('i-search').focus();
    }

    function renderPicked() {
        $('items-count').textContent = `${A.picked.length}/${A.limits.maxItems || 20}`;
        $('i-list').innerHTML = A.picked.length
            ? A.picked.map((it, i) => `<li><div><b>${RIDE[it.kind] ? RIDE[it.kind].glyph + ' ' : ''}${esc(it.label)}</b><small>${RIDE[it.kind] ? RIDE[it.kind].text + ' (เข้าคอก) · ' : ''}${esc(it.name)}</small></div>
                <input type="number" min="1" max="${maxCountOf(it)}" step="1" value="${it.count}" data-count="${i}" aria-label="จำนวน">
                <button type="button" class="x" data-remove="${i}" aria-label="เอาออก">&times;</button></li>`).join('')
            : '<li class="empty">ไม่แนบไอเทม (ส่งแค่ข้อความ / เงิน / ทอง ได้)</li>';
    }

    $('i-search').addEventListener('input', () => { A.suggestIndex = 0; renderSuggest(); });
    $('i-search').addEventListener('keydown', e => {
        const list = suggestions();
        if (e.key === 'ArrowDown') { e.preventDefault(); A.suggestIndex = Math.min(list.length - 1, A.suggestIndex + 1); renderSuggest(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); A.suggestIndex = Math.max(0, A.suggestIndex - 1); renderSuggest(); }
        else if (e.key === 'Enter') { e.preventDefault(); if (list[A.suggestIndex]) addItem(list[A.suggestIndex].name); }
    });
    $('i-suggest').addEventListener('mousedown', e => {
        const b = e.target.closest('[data-item]');
        if (b) { e.preventDefault(); addItem(b.dataset.item); }
    });
    $('i-search').addEventListener('blur', () => setTimeout(() => { $('i-suggest').hidden = true; }, 120));
    $('i-search').addEventListener('focus', renderSuggest);
    $('i-list').addEventListener('input', e => {
        const i = e.target.dataset.count;
        if (i !== undefined) A.picked[Number(i)].count = Math.floor(Number(e.target.value)) || 0;
    });
    $('i-list').addEventListener('click', e => {
        const b = e.target.closest('[data-remove]');
        if (!b) return;
        A.picked.splice(Number(b.dataset.remove), 1);
        renderPicked();
    });

    // ---------------- confirm dialog
    function confirmBox(title, html, okText, danger) {
        return new Promise(resolve => {
            const box = $('confirm');
            box.innerHTML = `<div class="card">
                <header class="card-head"><div><small>ยืนยัน</small><h1>${esc(title)}</h1></div></header>
                <p>${html}</p>
                <div class="acts">
                    <button type="button" class="btn" data-no>ยกเลิก</button>
                    <button type="button" class="btn ${danger ? 'red' : 'pri'}" data-yes>${esc(okText)}</button>
                </div></div>`;
            box.hidden = false;
            box.onclick = e => {
                if (e.target.closest('[data-yes]')) { box.hidden = true; resolve(true); }
                else if (e.target.closest('[data-no]') || e.target === box) { box.hidden = true; resolve(false); }
            };
        });
    }

    function attachSummary(items, money, gold) {
        const parts = arr(items).map(it => `${esc(it.label || it.name)} x${num(it.count)}`);
        if (num(money) > 0) parts.push(`เงิน $${fmt(money)}`);
        if (num(gold) > 0) parts.push(`ทอง ${fmt(gold)}`);
        return parts.length ? parts.join(', ') : 'ไม่มีของแนบ';
    }

    // ---------------- send
    $('send-form').addEventListener('submit', async e => {
        e.preventDefault();
        if (A.sending) return;
        const subject = $('m-subject').value.trim();
        const money = num($('m-money').value);
        const gold = num($('m-gold').value);
        if (!subject) return setSendMsg('ใส่หัวข้อเมล', 'bad');
        if (A.target === 'char' && !A.char) return setSendMsg('เลือกตัวละครที่จะส่งถึง', 'bad');
        if (A.picked.some(it => it.count < 1)) return setSendMsg('จำนวนไอเทมต้องมากกว่า 0', 'bad');

        const who = A.target === 'all' ? '<b>ทุกตัวละครในเซิร์ฟ</b> (รวมคนที่ออฟไลน์)'
            : A.target === 'online' ? `<b>ผู้เล่นที่ออนไลน์ตอนนี้</b> ${A.online.length} คน`
            : `<b>${esc(A.char.name)}</b> (charid ${A.char.charId})`;
        const yes = await confirmBox('ส่งเมล', `ส่ง "${esc(subject)}" ถึง ${who}<br>ของแนบต่อคน: ${attachSummary(A.picked, money, gold)}`, 'ส่งเลย');
        if (!yes) return;

        A.sending = true;
        $('send-btn').disabled = true;
        setSendMsg('กำลังส่ง...', '');
        const res = await post('adminSend', {
            target: A.target, charId: A.char && A.char.charId,
            sender: $('m-sender').value.trim(), subject, body: $('m-body').value,
            items: A.picked.map(it => ({ kind: it.kind, name: it.name, count: it.count })), money, gold,
        });
        A.sending = false;
        $('send-btn').disabled = false;
        if (!res || !res.ok) return setSendMsg((res && res.error) || 'ส่งเมลไม่สำเร็จ', 'bad');

        setSendMsg(`ส่งแล้ว ${res.sent} ฉบับ`, 'ok');
        setAdmin(res);
        renderBatches();
        renderOnline();
        setTarget(A.target);
        // keep sender / recipients; clear the mail itself
        $('m-subject').value = '';
        $('m-body').value = '';
        $('m-money').value = 0;
        $('m-gold').value = 0;
        A.picked = [];
        renderPicked();
        updateLeft();
    });

    // ---------------- history
    function renderBatches() {
        const list = $('batch-list');
        if (!A.batches.length) { list.innerHTML = '<div class="empty-note">ยังไม่เคยส่ง</div>'; return; }
        list.innerHTML = A.batches.map(b => {
            const live = b.recipients - b.recalled;
            return `<div class="batch">
                <div class="batch-top">
                    <b>${esc(b.subject)}</b>
                    <span class="chip">#${b.id}</span>
                    <span class="chip ok">รับของแล้ว ${b.claimed}/${live}</span>
                    <span class="chip">เปิดอ่าน ${b.opened}/${live}</span>
                    ${b.recalled ? `<span class="chip warn">ดึงคืน ${b.recalled}</span>` : ''}
                </div>
                <div class="batch-meta">ถึง ${esc(b.target)} · ผู้ส่ง ${esc(b.sender)} · โดย ${esc(b.by || '-')} · ${esc(ago(b.at))}</div>
                <div class="batch-items">${attachSummary(b.items, b.money, b.gold)}</div>
                ${live > b.claimed ? `<div class="batch-acts"><button type="button" class="btn red sm" data-recall="${b.id}">ดึงเมลที่ยังไม่รับคืน (${live - b.claimed})</button></div>` : ''}
            </div>`;
        }).join('');
    }

    $('batch-list').addEventListener('click', async e => {
        const b = e.target.closest('[data-recall]');
        if (!b) return;
        const id = Number(b.dataset.recall);
        const batch = A.batches.find(x => x.id === id);
        const yes = await confirmBox('ดึงเมลคืน', `ลบเมล "${esc(batch ? batch.subject : id)}" ของคนที่ยังไม่ได้กดรับของ<br>คนที่รับไปแล้วจะไม่ถูกดึงคืน`, 'ดึงคืน', true);
        if (!yes) return;
        const res = await post('adminRecall', { id });
        if (!res || !res.ok) return toast((res && res.error) || 'ดึงคืนไม่สำเร็จ', true);
        toast(`ดึงคืน ${res.removed} ฉบับ`);
        setAdmin(res);
        renderBatches();
    });

    // ================================================================ messages from Lua
    window.addEventListener('message', e => {
        const d = e.data || {};
        switch (d.action) {
            case 'openMailbox': openMailbox(d.data); break;
            case 'openAdmin': openAdmin(d.data); break;
            case 'count': setHud(num(d.count), d.hud); break;
            case 'close':
                $('mailbox').hidden = true;
                $('admin').hidden = true;
                $('confirm').hidden = true;
                break;
        }
    });
})();
