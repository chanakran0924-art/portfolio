// Player report form (client/report.lua). The server checks everything again.
(() => {
    const RES = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'b_admin';
    const post = (name, body) => fetch(`https://${RES}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(body || {}),
    }).catch(() => null);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const $ = id => document.getElementById(id);
    const arr = v => Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []);

    // same order and keys as CATEGORIES in server/server_reports.lua
    const ORDER = ['cheat', 'rules', 'bug', 'help', 'other'];
    const MIN = 1, MAX = 500; // same as Config.Report.MinLength / MaxLength
    const R = { category: null, target: null, filter: '', players: [], labels: {}, needsTarget: {} };

    function renderCats() {
        $('rp-cats').innerHTML = ORDER.filter(k => R.labels[k]).map(k =>
            `<button type="button" class="rp-cat${R.category === k ? ' on' : ''}" data-cat="${k}">${esc(R.labels[k])}</button>`).join('');
        const need = R.needsTarget[R.category];
        $('rp-target-label').textContent = need ? 'ผู้เล่นที่จะรายงาน (ต้องเลือก)' : 'ผู้เล่นที่เกี่ยวข้อง (ไม่เลือกก็ได้)';
    }

    function renderPlayers() {
        const q = R.filter.toLowerCase();
        const list = R.players.filter(p => !q || `${p.id} ${p.name}`.toLowerCase().includes(q));
        $('rp-players').innerHTML = list.length
            ? list.map(p => `<button type="button" class="rp-player${R.target === p.id ? ' on' : ''}" data-target="${p.id}"><span class="rp-id">#${p.id}</span>${esc(p.name)}</button>`).join('')
            : `<p class="rp-empty">${R.players.length ? 'ไม่พบผู้เล่นที่ตรงกับคำค้น' : 'ไม่มีผู้เล่นคนอื่นออนไลน์'}</p>`;
    }

    function updateCount() {
        const n = [...$('rp-msg').value.trim()].length;
        $('rp-count').textContent = `${n}/${MAX}`;
        $('rp-count').classList.toggle('bad', n > MAX);
    }

    function open(data) {
        R.labels = data.categories || {};
        R.needsTarget = data.needsTarget || {};
        R.players = arr(data.players);
        R.category = null; R.target = null; R.filter = '';
        $('rp-search').value = '';
        $('rp-msg').value = '';
        $('rp-err').textContent = '';
        renderCats(); renderPlayers(); updateCount();
        $('report-root').hidden = false;
        $('rp-msg').focus();
    }

    function close() {
        $('report-root').hidden = true;
        post('reportClose');
    }

    $('rp-cats').addEventListener('click', e => {
        const b = e.target.closest('[data-cat]');
        if (!b) return;
        R.category = b.dataset.cat;
        $('rp-err').textContent = '';
        renderCats();
    });
    $('rp-players').addEventListener('click', e => {
        const b = e.target.closest('[data-target]');
        if (!b) return;
        const id = Number(b.dataset.target);
        R.target = R.target === id ? null : id; // click again = unselect
        renderPlayers();
    });
    $('rp-search').addEventListener('input', e => { R.filter = e.target.value; renderPlayers(); });
    $('rp-msg').addEventListener('input', updateCount);
    $('rp-close').addEventListener('click', close);
    $('rp-cancel').addEventListener('click', close);

    $('rp-form').addEventListener('submit', e => {
        e.preventDefault();
        const message = $('rp-msg').value.trim();
        const n = [...message].length;
        let err = '';
        if (!R.category) err = 'เลือกก่อนว่าเป็นเรื่องอะไร';
        else if (R.needsTarget[R.category] && R.target === null) err = 'เรื่องนี้ต้องเลือกผู้เล่นที่จะรายงาน';
        else if (n < MIN) err = 'พิมพ์รายละเอียดก่อนส่ง';
        else if (n > MAX) err = `รายละเอียดยาวเกิน ${MAX} ตัวอักษร`;
        $('rp-err').textContent = err;
        if (err) return;
        $('report-root').hidden = true;
        post('reportSubmit', { category: R.category, target: R.target, message });
    });

    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !$('report-root').hidden) close();
    });

    // new report alert for staff: a short bell made with WebAudio, so no sound file is needed
    // [frequency Hz, start s]: report = two rising notes twice (staff alert), announce = soft three-note bell (everyone)
    const SOUNDS = {
        report: [[880, 0], [1318.5, 0.16], [880, 0.5], [1318.5, 0.66]],
        announce: [[659.3, 0], [880, 0.14], [1108.7, 0.28]],
    };
    let audio = null;
    function chime(volume, sound) {
        try {
            audio = audio || new (window.AudioContext || window.webkitAudioContext)();
            if (audio.state === 'suspended') audio.resume();
            const vol = Math.max(0, Math.min(1, Number(volume) || 0.6)) * 0.35;
            const start = audio.currentTime + 0.02;
            (SOUNDS[sound] || SOUNDS.report).forEach(([freq, at]) => {
                const osc = audio.createOscillator();
                const gain = audio.createGain();
                osc.type = 'sine';
                osc.frequency.value = freq;
                gain.gain.setValueAtTime(0.0001, start + at);
                gain.gain.exponentialRampToValueAtTime(vol, start + at + 0.015);
                gain.gain.exponentialRampToValueAtTime(0.0001, start + at + 0.45);
                osc.connect(gain).connect(audio.destination);
                osc.start(start + at);
                osc.stop(start + at + 0.5);
            });
        } catch (err) {
            console.error('[b_admin] report chime:', err);
        }
    }

    window.addEventListener('message', e => {
        const msg = e.data || {};
        if (msg.type !== 'report') return;
        if (msg.action === 'chime') chime(msg.volume, msg.sound);
        else if (msg.action === 'open') open(msg.data || {});
        else if (msg.action === 'close') $('report-root').hidden = true;
    });
})();
