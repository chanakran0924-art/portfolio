(() => {
    const $ = (id) => document.getElementById(id);
    const ui = {
        root: $('death'),
        eyebrow: $('eyebrow'),
        title: $('title'),
        timerBlock: $('timer-block'),
        timerLabel: $('timer-label'),
        timer: $('timer'),
        lineTime: $('line-time'),
        lineHold: $('line-hold'),
        actions: $('actions'),
        call: $('call'),
        callKey: $('call-key'),
        callTitle: $('call-title'),
        callSub: $('call-sub'),
        callChip: $('call-chip'),
        respawn: $('respawn'),
        respawnKey: $('respawn-key'),
        respawnTitle: $('respawn-title'),
        respawnSub: $('respawn-sub'),
        carried: $('carried'),
    };
    let text = {};
    let fee = 0;     // ค่ารักษาตอนกดเกิดใหม่เอง
    let total = 0;   // เวลารอทั้งหมด (ค่าแรกที่ได้หลังเปิด) ใช้คำนวณเส้นเวลา
    let hideTimer = null;

    function mmss(seconds) {
        const s = Math.max(0, Math.floor(seconds || 0));
        return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    }

    function show(t, respawnFee) {
        text = t || {};
        fee = Number(respawnFee) || 0;
        total = 0;
        clearTimeout(hideTimer);
        ui.eyebrow.textContent = text.eyebrow || '';
        ui.title.textContent = text.title || '';
        ui.callKey.textContent = text.callKey || 'G';
        ui.respawnKey.textContent = text.respawnKey || 'E';
        ui.callChip.textContent = text.accepted || '';
        ui.callChip.classList.add('hidden');
        ui.lineTime.style.transform = 'scaleX(0)';
        ui.lineHold.style.transform = 'scaleX(0)';
        ui.root.classList.remove('hidden', 'leaving');
    }

    function hide() {
        if (ui.root.classList.contains('hidden')) return;
        ui.root.classList.add('leaving');
        hideTimer = setTimeout(() => ui.root.classList.add('hidden'), 500);
    }

    function update(d) {
        // เวลา
        const ready = !!d.canRespawn;
        const time = Math.max(0, d.time || 0);
        if (time > total) total = time;
        ui.timerBlock.classList.toggle('ready', ready);
        ui.timerLabel.textContent = ready ? text.respawnReady : text.respawnIn;
        ui.timer.textContent = mmss(time);
        ui.lineTime.style.transform = `scaleX(${ready || !total ? 1 : 1 - time / total})`;

        // เรียกหมอ
        const state = d.medic ? 'coming' : d.called ? 'waiting' : 'idle';
        ui.call.className = `action call ${state}`;
        if (state === 'coming') {
            ui.callTitle.textContent = (text.coming || '%s').replace('%s', d.medic);
            ui.callSub.textContent = d.medicDist != null ? `ระยะ ${d.medicDist} ม.` : text.comingFar;
        } else {
            ui.callTitle.textContent = text.call;
            ui.callSub.textContent = state === 'waiting' ? text.waiting.replace(/\.+$/, '')
                : d.noMedic && text.noMedic ? text.noMedic : text.callHint;
        }
        ui.callChip.classList.toggle('hidden', state !== 'coming' || !text.accepted);

        // เกิดใหม่ (เส้นขาวเต็ม = กดค้างครบ)
        const hold = Math.max(0, Math.min(1, d.hold || 0));
        ui.respawn.classList.toggle('locked', !ready);
        ui.lineHold.style.transform = `scaleX(${hold})`;
        if (hold >= 1) {
            ui.respawnTitle.textContent = text.respawning;
            ui.respawnSub.textContent = '';
        } else {
            ui.respawnTitle.textContent = text.respawn;
            const feeText = fee > 0 && text.respawnFee ? text.respawnFee.replace('%d', fee.toLocaleString()) : '';
            ui.respawnSub.textContent = ready ? feeText : [text.respawnLocked, feeText].filter(Boolean).join(' · ');
        }

        // โดนอุ้ม
        ui.actions.classList.toggle('dim', !!d.carried);
        ui.carried.classList.toggle('hidden', !d.carried);
        ui.carried.textContent = text.carried || '';
    }

    // ---------------------------------------------------------------- เมนูแพทย์ (F7)
    const menu = {
        layer: $('menu'),
        title: $('menu-title'),
        sub: $('menu-sub'),
        count: $('menu-count'),
        list: $('menu-list'),
        empty: $('menu-empty'),
        hint: $('menu-close-hint'),
        panel: document.querySelector('.menu'),
        dutyStatus: $('duty-status'),
        dutyLabel: $('duty-label'),
        dutyBtn: $('duty-btn'),
    };
    let duty = false;
    let menuText = {};
    const preview = !window.invokeNative && !window.GetParentResourceName;

    function post(name, body) {
        if (preview) return;
        fetch(`https://${GetParentResourceName()}/${name}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=UTF-8' },
            body: JSON.stringify(body || {}),
        }).catch(() => {});
    }

    function agoText(seconds) {
        const s = Math.max(0, Math.floor(seconds || 0));
        const t = s < 60 ? `${s} วิ` : `${Math.floor(s / 60)} นาที`;
        return (menuText.ago || '%s').replace('%s', t);
    }

    function menuOpen(t) {
        menuText = t || {};
        menu.title.textContent = menuText.title || '';
        menu.sub.textContent = menuText.subtitle || '';
        menu.empty.textContent = menuText.empty || '';
        menu.hint.textContent = menuText.close || '';
        menu.list.innerHTML = '';
        menu.layer.classList.remove('hidden');
    }

    function menuClose() {
        menu.layer.classList.add('hidden');
    }

    function button(label, ghost, onClick) {
        const b = document.createElement('button');
        b.className = 'case-btn' + (ghost ? ' ghost' : '');
        b.textContent = label;
        b.addEventListener('click', () => {
            b.disabled = true;
            onClick();
        });
        return b;
    }

    function renderDuty(on) {
        duty = !!on;
        menu.panel.classList.toggle('off-duty', !duty);
        menu.dutyStatus.classList.toggle('on', duty);
        menu.dutyLabel.textContent = duty ? menuText.onDuty : menuText.offDuty;
        menu.dutyBtn.textContent = duty ? menuText.dutyOff : menuText.dutyOn;
        menu.dutyBtn.classList.toggle('off', duty);   // อยู่เวร = ปุ่มออกเวรแบบโปร่ง
        menu.dutyBtn.disabled = false;
    }

    let previewCases = [];
    menu.dutyBtn.addEventListener('click', () => {
        menu.dutyBtn.disabled = true;
        if (preview) return renderMenu(previewCases, !duty);
        post('duty', { on: !duty });
    });

    function renderMenu(cases, on) {
        renderDuty(on);
        if (!duty) {
            menu.list.innerHTML = '';
            menu.empty.textContent = menuText.offDutyMsg || '';
            menu.empty.classList.remove('hidden');
            return;
        }
        menu.empty.textContent = menuText.empty || '';
        cases = Array.isArray(cases) ? cases : Object.values(cases || {});
        const open = cases.filter((c) => !c.medic).length;
        menu.count.textContent = String(open);
        menu.count.classList.toggle('zero', open === 0);
        menu.empty.classList.toggle('hidden', cases.length > 0);

        menu.list.innerHTML = '';
        cases.forEach((c) => {
            const li = document.createElement('li');
            const mine = c.medic === true;
            const taken = !!c.medic && !mine;
            li.className = 'case' + (mine ? ' mine' : '') + (taken ? ' taken' : '');

            const dist = document.createElement('div');
            dist.className = 'case-dist';
            dist.innerHTML = '<b></b><small></small>';
            dist.querySelector('b').textContent = c.dist >= 1000 ? (c.dist / 1000).toFixed(1) : String(c.dist);
            dist.querySelector('small').textContent = c.dist >= 1000 ? 'กม.' : (menuText.meters || 'ม.');

            const info = document.createElement('div');
            info.className = 'case-info';
            const name = document.createElement('span');
            name.className = 'case-name';
            name.textContent = c.label;
            const meta = document.createElement('span');
            meta.className = 'case-meta';
            meta.textContent = mine ? `${menuText.mine} · ${agoText(c.ago)}` : agoText(c.ago);
            info.append(name, meta);

            li.append(dist, info);
            if (mine) {
                li.appendChild(button(menuText.cancel, true, () => post('cancel')));
            } else if (taken) {
                const tag = document.createElement('span');
                tag.className = 'case-tag';
                tag.textContent = (menuText.takenBy || '%s').replace('%s', c.medic);
                li.appendChild(tag);
            } else {
                li.appendChild(button(menuText.accept, false, () => post('accept', { id: c.id })));
            }
            menu.list.appendChild(li);
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !menu.layer.classList.contains('hidden')) {
            menuClose();
            post('close');
        }
    });

    window.addEventListener('message', (e) => {
        const d = e.data || {};
        if (d.action === 'show') show(d.text, d.fee);
        else if (d.action === 'hide') hide();
        else if (d.action === 'update') update(d);
        else if (d.action === 'menuOpen') menuOpen(d.text);
        else if (d.action === 'menu') renderMenu(d.cases, d.duty);
        else if (d.action === 'menuClose') menuClose();
        else if (d.action === 'alert') playAlert(d);
    });

    // เสียงเตือนเคสใหม่: สร้างเสียงกระดิ่งด้วย WebAudio (ไม่ต้องมีไฟล์เสียง)
    let audioCtx = null;
    function chime(ctx, at, freq, volume) {
        [1, 2.4].forEach((mult, i) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq * mult;
            const peak = volume * (i === 0 ? 1 : 0.35);
            gain.gain.setValueAtTime(0.0001, at);
            gain.gain.exponentialRampToValueAtTime(peak, at + 0.01);
            gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.6);
            osc.connect(gain).connect(ctx.destination);
            osc.start(at);
            osc.stop(at + 0.65);
        });
    }
    function playAlert(d) {
        try {
            audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
            if (audioCtx.state === 'suspended') audioCtx.resume();
            const times = Math.max(1, d.times || 1);
            const gap = (d.gap || 350) / 1000;
            const volume = Math.min(1, Math.max(0.01, d.volume || 0.4));
            const start = audioCtx.currentTime + 0.05;
            for (let i = 0; i < times; i++) {
                const at = start + i * gap * 2;
                chime(audioCtx, at, 1046.5, volume);        // C6
                chime(audioCtx, at + gap, 1318.5, volume);  // E6
            }
        } catch (err) {
            console.log('[b_medcall] alert sound failed: ' + err);
        }
    }

    // เปิดไฟล์ในเบราว์เซอร์ตรงๆ (ไม่ใช่ในเกม) = แสดงตัวอย่าง (?view=menu = เมนูแพทย์)
    if (preview && new URLSearchParams(location.search).get('view') === 'menu') {
        document.body.style.background = 'linear-gradient(160deg, #6d6a63, #3a3833 60%, #24221f)';
        menuOpen({
            title: 'เมนูแพทย์', subtitle: 'คนที่ต้องการความช่วยเหลือ', empty: 'ยังไม่มีคนต้องการความช่วยเหลือ',
            accept: 'รับเคส', cancel: 'ยกเลิกเคส', mine: 'เคสของคุณ', takenBy: 'หมอ %s รับแล้ว',
            ago: 'เรียกเมื่อ %s ที่แล้ว', meters: 'ม.', close: 'ESC ปิด',
            dutyOn: 'เข้าเวร', dutyOff: 'ออกเวร', onDuty: 'อยู่ในเวร', offDuty: 'นอกเวร',
            offDutyMsg: 'คุณอยู่นอกเวร กดเข้าเวรเพื่อรับแจ้งเตือนเคสและชุบคน',
        });
        const offDuty = new URLSearchParams(location.search).get('duty') === 'off';
        // ตัวอย่าง: กดปุ่มเข้า/ออกเวรสลับรายการได้
        previewCases = [
            { id: 4, label: 'Arthur Morgan', dist: 86, ago: 95, medic: true },
            { id: 6, label: 'Sadie Adler', dist: 342, ago: 40 },
            { id: 7, label: 'Charles Smith', dist: 1280, ago: 12 },
            { id: 5, label: 'Javier Escuella', dist: 610, ago: 210, medic: 'John Marston' },
        ];
        renderMenu(previewCases, !offDuty);
    } else if (preview) {
        document.body.style.background = 'linear-gradient(160deg, #6d6a63, #3a3833 60%, #24221f)';
        show({
            eyebrow: '', title: 'คุณหมดสติ', respawnIn: 'เกิดใหม่ได้ใน', respawnReady: 'เกิดใหม่ได้แล้ว',
            callKey: 'G', call: 'เรียกหมอ', callHint: 'ส่งสัญญาณให้หมอที่ออนไลน์', waiting: 'ส่งเรียกหมอแล้ว รอหมอรับเคส...',
            coming: 'หมอ %s กำลังมา', comingFar: 'อยู่ไกล', accepted: 'รับเคสแล้ว', respawnKey: 'E', respawn: 'กดค้างเพื่อเกิดใหม่',
            respawnLocked: 'ยังเกิดใหม่ไม่ได้', respawning: 'กำลังเกิดใหม่...', carried: 'มีคนกำลังพาตัวคุณไป',
            noMedic: 'ไม่มีหมอเข้าเวร เกิดใหม่ได้เร็วขึ้น', respawnFee: 'ค่ารักษา $%d',
        }, 2000);
        const demo = new URLSearchParams(location.search).get('state');
        const states = {
            idle: { time: 286, canRespawn: false, noMedic: true },
            waiting: { time: 241, canRespawn: false, called: true },
            coming: { time: 198, canRespawn: false, called: true, medic: 'John Marston', medicDist: 124 },
            ready: { time: 0, canRespawn: true, called: true, medic: 'John Marston', medicDist: 32, hold: 0.55 },
            carried: { time: 150, canRespawn: false, carried: true },
        };
        update({ time: 300 });
        if (demo && states[demo]) {
            update(states[demo]);
        } else {
            const order = ['idle', 'waiting', 'coming', 'ready', 'carried'];
            let i = 0;
            update(states[order[0]]);
            setInterval(() => { i = (i + 1) % order.length; update(states[order[i]]); }, 2500);
        }
    }
})();
