// Logout spots (client/spots.lua): a dot per spot at its screen position, a card on hover / click with ban buttons.
(() => {
    const RES = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'b_admin';
    const post = (name, body) => fetch(`https://${RES}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(body || {}),
    }).then(r => r.json()).catch(() => null);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const root = document.getElementById('spots-root');
    const dotsEl = document.getElementById('spots-dots');
    const card = document.getElementById('spots-card');
    const DURATIONS = [['1d', '1 วัน'], ['3d', '3 วัน'], ['7d', '7 วัน'], ['30d', '30 วัน'], ['0', 'ถาวร']];

    const S = { spots: [], canHardware: false, now: 0, points: [], hover: null, pinned: null, cursor: true, confirm: null, time: '7d' };
    const dots = new Map(); // spot index -> element

    const ago = ts => {
        const s = Math.max(0, S.now - ts);
        if (s < 3600) return `${Math.floor(s / 60)} นาทีที่แล้ว`;
        if (s < 86400) return `${Math.floor(s / 3600)} ชม. ที่แล้ว`;
        return `${Math.floor(s / 86400)} วันที่แล้ว`;
    };

    function setHover(index) {
        if (S.hover === index) return;
        S.hover = index;
        post('spotsHover', { index });
    }

    function renderDots() {
        const seen = new Set();
        for (const p of S.points) {
            seen.add(p.i);
            let el = dots.get(p.i);
            if (!el) {
                el = document.createElement('button');
                el.className = 'spot-dot';
                el.dataset.index = p.i;
                const spot = S.spots[p.i - 1];
                el.innerHTML = `<span>${esc(spot.charName || spot.steamName || '?')}</span>`;
                if (spot.hwBanned) el.classList.add('banned');
                dotsEl.appendChild(el);
                dots.set(p.i, el);
            }
            el.style.left = (p.x * 100) + '%';
            el.style.top = (p.y * 100) + '%';
            el.style.setProperty('--size', Math.max(14, 34 - p.d * 0.2) + 'px');
            el.classList.toggle('on', p.i === (S.pinned ?? S.hover));
        }
        for (const [i, el] of dots) {
            if (!seen.has(i)) { el.remove(); dots.delete(i); }
        }
        placeCard();
    }

    function placeCard() {
        const index = S.pinned ?? S.hover;
        const p = S.points.find(x => x.i === index);
        if (!index || !p) { card.hidden = true; return; }
        if (card.dataset.index !== String(index) || card.dataset.rev !== String(S.rev)) renderCard(index);
        card.hidden = false;
        const w = card.offsetWidth, h = card.offsetHeight;
        let left = p.x * innerWidth + 24, top = p.y * innerHeight - h / 2;
        if (left + w > innerWidth - 12) left = p.x * innerWidth - w - 24;
        top = Math.min(Math.max(12, top), innerHeight - h - 12);
        card.style.left = left + 'px';
        card.style.top = top + 'px';
    }

    function renderCard(index) {
        const s = S.spots[index - 1];
        card.dataset.index = index;
        card.dataset.rev = S.rev;
        const row = (k, v, mono) => `<div class="spot-row"><dt>${k}</dt><dd class="${mono ? 'm' : ''}">${esc(v || '-')}</dd></div>`;
        const tokens = (s.tokens || []);
        const pinned = S.pinned === index;
        let actions = '';
        if (pinned) {
            if (S.confirm) {
                const what = { id: 'แบน ID (Steam hex)', hw: 'แบน Hardware', both: 'แบนทั้ง ID และ Hardware' }[S.confirm];
                const timeLabel = (DURATIONS.find(d => d[0] === S.time) || [, S.time])[1];
                actions = `<div class="spot-confirm">ยืนยัน${what} ${esc(s.charName || s.steam)} ${timeLabel}?
                    <div class="spot-btns"><button class="btn" data-spot="cancel">ยกเลิก</button><button class="btn red" data-spot="do">ยืนยันแบน</button></div></div>`;
            } else {
                actions = `<label class="spot-label">ระยะเวลา</label>
                    <div class="spot-times">${DURATIONS.map(([v, l]) => `<button class="chip${S.time === v ? ' acc' : ''}" data-time="${v}">${l}</button>`).join('')}</div>
                    <label class="spot-label" for="spot-reason">เหตุผล</label><input id="spot-reason" class="spot-input" placeholder="เช่น ใช้โปรแกรมช่วยเล่น" maxlength="200">
                    <div class="spot-btns">
                        <button class="btn red" data-spot="id" ${s.steam ? '' : 'disabled title="ไม่มี Steam hex"'}>แบน ID</button>
                        ${S.canHardware ? `<button class="btn red" data-spot="hw">แบน Hardware</button><button class="btn red" data-spot="both" ${s.steam ? '' : 'disabled'}>แบนทั้งสอง</button>` : ''}
                    </div>`;
            }
        } else {
            actions = '<p class="hint">คลิกที่วงกลมเพื่อเลือกคนนี้และแบน</p>';
        }
        card.innerHTML = `<h3>${esc(s.charName || 'ไม่มีชื่อตัวละคร')}</h3>
            <div class="chips">${s.hwBanned ? '<span class="chip bad">แบน Hardware แล้ว</span>' : ''}<span class="chip">ออก ${ago(s.leftAt)}</span></div>
            <dl class="spot-info">
                ${row('ชื่อ Steam', s.steamName)}${row('Static ID', s.staticId)}${row('charid', s.charId)}
                ${row('Steam hex', s.steam, true)}${row('Discord ID', s.discord, true)}${row('License', s.license, true)}
                ${row('Hardware ID', tokens.length ? `${tokens[0]}${tokens.length > 1 ? `  (+${tokens.length - 1})` : ''}` : '', true)}
                ${row('เหตุผลที่ออก', s.reason)}
            </dl>${actions}`;
        const reasonInput = card.querySelector('#spot-reason');
        if (reasonInput) reasonInput.value = S.reason || '';
    }

    document.addEventListener('mousemove', e => {
        if (!S.active) return;
        const el = e.target.closest && e.target.closest('.spot-dot');
        if (S.pinned) return;
        setHover(el ? Number(el.dataset.index) : null);
        placeCard();
    });

    root.addEventListener('click', e => {
        const dot = e.target.closest('.spot-dot');
        if (dot) {
            S.pinned = Number(dot.dataset.index); S.confirm = null; S.reason = ''; S.rev = (S.rev || 0) + 1;
            setHover(S.pinned); placeCard();
            return;
        }
        const timeBtn = e.target.closest('[data-time]');
        if (timeBtn) { S.time = timeBtn.dataset.time; S.rev++; placeCard(); return; }
        const act = e.target.closest('[data-spot]');
        if (act) {
            const a = act.dataset.spot;
            if (a === 'cancel') { S.confirm = null; S.rev++; return placeCard(); }
            if (a === 'do') {
                const index = S.pinned;
                post('spotsBan', { index, mode: S.confirm, time: S.time, reason: S.reason || '' });
                if (S.confirm !== 'id') S.spots[index - 1].hwBanned = true;
                const el = dots.get(index); if (el && S.confirm !== 'id') el.classList.add('banned');
                S.confirm = null; S.pinned = null; S.rev++; placeCard();
                return;
            }
            S.confirm = a; S.rev++; placeCard();
            return;
        }
        if (!e.target.closest('#spots-card')) { S.pinned = null; S.confirm = null; S.rev = (S.rev || 0) + 1; placeCard(); }
    });

    root.addEventListener('input', e => { if (e.target.id === 'spot-reason') S.reason = e.target.value; });

    document.getElementById('spots-exit').addEventListener('click', () => post('spotsExit'));

    window.addEventListener('message', e => {
        const m = e.data || {};
        if (m.type !== 'spots') return;
        if (m.action === 'start') {
            S.active = true;
            S.spots = Array.isArray(m.spots) ? m.spots : Object.values(m.spots || {});
            S.canHardware = !!m.canHardware; S.now = m.now || Math.floor(Date.now() / 1000);
            S.points = []; S.hover = null; S.pinned = null; S.confirm = null; S.rev = 0;
            dots.forEach(el => el.remove()); dots.clear();
            document.getElementById('spots-count').textContent = S.spots.length;
            root.hidden = false;
        } else if (m.action === 'frame') {
            S.points = Array.isArray(m.points) ? m.points : Object.values(m.points || {});
            renderDots();
        } else if (m.action === 'cursor') {
            S.cursor = !!m.on;
            root.classList.toggle('nocursor', !S.cursor);
            document.getElementById('spots-mode').textContent = S.cursor ? 'เมาส์' : 'หมุนกล้อง';
        } else if (m.action === 'stop') {
            S.active = false;
            root.hidden = true;
            card.hidden = true;
        }
    });
})();
