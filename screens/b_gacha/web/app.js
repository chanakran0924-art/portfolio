(() => {
    const RESOURCE = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'b_gacha';

    const root = document.getElementById('gacha');
    const reel = document.querySelector('.reel');
    const track = document.getElementById('track');
    const pool = document.getElementById('pool');
    const countEl = document.getElementById('box-count');
    const btnSpin = document.getElementById('btn-spin');
    const btnClose = document.getElementById('btn-close');
    const result = document.getElementById('result');
    const resultTitle = document.getElementById('result-title');
    const resultTile = document.getElementById('result-tile');
    const btnAgain = document.getElementById('btn-again');
    const btnResultClose = document.getElementById('btn-result-close');
    const qty = document.getElementById('qty');
    const qtyMinus = document.getElementById('qty-minus');
    const qtyPlus = document.getElementById('qty-plus');
    const btnBulk = document.getElementById('btn-bulk');
    const btnAll = document.getElementById('btn-all');

    // Glyph shown when a reward has no image (or the image fails to load)
    const ICONS = { item: '📦', weapon: '🔫', $: '$', G: 'G', horse: '🐎', wagon: '🚃' };

    let box = null;          // current box payload from the server
    let spinning = false;
    let waitingResult = false;
    let failsafe = null;     // unlocks the menu if the result never arrives
    let tickFrame = null;
    let lastRun = { bulk: false, amount: 1 }; // what "เปิดอีก" repeats

    function post(name, data = {}) {
        return fetch(`https://${RESOURCE}/${name}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=UTF-8' },
            body: JSON.stringify(data),
        }).catch(() => {});
    }

    // ---------------------------------------------------------------- tiles

    function setRarity(el, color) {
        const c = /^#[0-9a-f]{6}$/i.test(color || '') ? color : '#9a9a9a';
        el.style.setProperty('--rarity', c);
        el.style.setProperty('--rarity-soft', c + '38');
        el.style.setProperty('--rarity-glow', c + '99');
    }

    function art(reward) {
        const wrap = document.createElement('div');
        wrap.className = 'tile-art';
        const icon = () => {
            wrap.textContent = '';
            const span = document.createElement('span');
            span.className = 'tile-icon';
            span.textContent = ICONS[reward.icon] || '?';
            wrap.appendChild(span);
        };
        if (reward.image) {
            const img = document.createElement('img');
            img.alt = '';
            img.draggable = false;
            img.onerror = icon;
            img.src = reward.image;
            wrap.appendChild(img);
        } else {
            icon();
        }
        return wrap;
    }

    function makeTile(reward) {
        const el = document.createElement('div');
        el.className = 'tile';
        setRarity(el, reward.color);
        el.appendChild(art(reward));
        if (reward.amount) {
            const amount = document.createElement('div');
            amount.className = 'tile-amount';
            amount.textContent = reward.amount;
            el.appendChild(amount);
        }
        const label = document.createElement('div');
        label.className = 'tile-label';
        label.textContent = reward.label;
        el.appendChild(label);
        if (reward.mailed) {
            const badge = document.createElement('div');
            badge.className = 'tile-badge';
            badge.textContent = 'ส่งเข้าเมล';
            el.appendChild(badge);
        }
        return el;
    }

    function makePoolRow(reward) {
        const row = document.createElement('div');
        row.className = 'pool-row';
        setRarity(row, reward.color);
        row.appendChild(art(reward));

        const name = document.createElement('div');
        name.className = 'pool-name';
        name.textContent = reward.amount ? `${reward.label} ${reward.amount}` : reward.label;
        const rarity = document.createElement('small');
        rarity.textContent = reward.rarity;
        name.appendChild(rarity);
        row.appendChild(name);
        return row;
    }

    function step() {
        const styles = getComputedStyle(root);
        return parseFloat(styles.getPropertyValue('--tile-w')) + parseFloat(styles.getPropertyValue('--tile-gap'));
    }

    function fillTrack(tiles) {
        track.style.transition = 'none';
        track.style.transform = 'translateX(0)';
        track.textContent = '';
        tiles.forEach((reward) => track.appendChild(makeTile(reward)));
    }

    // Idle view: the box's rewards repeated, centred on a tile
    function showIdleTrack() {
        const tiles = [];
        while (tiles.length < 20) tiles.push(...box.rewards);
        fillTrack(tiles);
        const s = step();
        const offset = 8 * s + s / 2 - reel.clientWidth / 2;
        track.style.transform = `translateX(${-offset}px)`;
    }

    // ---------------------------------------------------------------- sound

    let audio = null;
    function tick() {
        try {
            audio = audio || new (window.AudioContext || window.webkitAudioContext)();
            const osc = audio.createOscillator();
            const gain = audio.createGain();
            osc.type = 'square';
            osc.frequency.value = 1400;
            gain.gain.setValueAtTime(0.04, audio.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.04);
            osc.connect(gain).connect(audio.destination);
            osc.start();
            osc.stop(audio.currentTime + 0.05);
        } catch (e) { /* no audio is fine */ }
    }

    function watchTicks() {
        const s = step();
        const half = reel.clientWidth / 2;
        let last = -1;
        const loop = () => {
            const x = new DOMMatrixReadOnly(getComputedStyle(track).transform).m41;
            const index = Math.floor((half - x) / s);
            if (index !== last) {
                if (last !== -1) tick();
                last = index;
            }
            if (spinning) tickFrame = requestAnimationFrame(loop);
        };
        tickFrame = requestAnimationFrame(loop);
    }

    // ---------------------------------------------------------------- state

    // Amount for "open many", kept between 1 and the boxes the player has
    function getQty() {
        const max = Math.max(1, box ? box.count : 1);
        const n = Math.floor(Number(qty.value));
        return Math.min(max, Math.max(1, Number.isFinite(n) ? n : 1));
    }

    function setQty(n) {
        qty.value = n;
        qty.value = getQty();
        btnBulk.textContent = `เปิด ${qty.value} กล่อง`;
    }

    function updateButtons() {
        const busy = spinning || waitingResult;
        const none = !box || box.count < 1;
        btnSpin.disabled = busy || none;
        btnClose.disabled = busy;
        btnAgain.disabled = none;
        btnBulk.disabled = busy || none;
        btnAll.disabled = busy || none;
        qty.disabled = busy || none;
        qtyMinus.disabled = busy || none;
        qtyPlus.disabled = busy || none;
        if (box) {
            qty.max = Math.max(1, box.count);
            setQty(qty.value);
        }
    }

    function unlock() {
        clearTimeout(failsafe);
        if (!spinning) {
            waitingResult = false;
            updateButtons();
        }
    }

    // "เปิดอีก" repeats the last open: same number of boxes (or what is left)
    function againAmount() {
        return lastRun.bulk ? Math.min(lastRun.amount, box ? box.count : 0) : 1;
    }

    function setAgainLabel() {
        const n = againAmount();
        btnAgain.textContent = lastRun.bulk && n > 1 ? `เปิดอีก ${n} กล่อง` : 'เปิดอีก';
    }

    function openAgain() {
        if (!box || box.count < 1) return;
        if (lastRun.bulk && againAmount() > 1) requestBulk(againAmount());
        else requestSpin();
    }

    // Result card "ปิด": back to the box page while boxes are left, close the menu when none are
    function closeResult() {
        if (box && box.count > 0) {
            result.hidden = true;
            updateButtons();
        } else {
            post('close');
        }
    }

    function requestBulk(amount) {
        if (!box || spinning || waitingResult || box.count < 1) return;
        lastRun = { bulk: true, amount };
        waitingResult = true;
        result.hidden = true;
        updateButtons();
        post('bulk', { key: box.key, amount });
        clearTimeout(failsafe);
        failsafe = setTimeout(() => {
            waitingResult = false;
            updateButtons();
        }, 15000);
    }

    function showBulkResult(data) {
        clearTimeout(failsafe);
        // Let the strip settle on the rarest reward before the summary pops up
        setTimeout(() => revealBulk(data), spinning ? 700 : 450);
    }

    function revealBulk(data) {
        spinning = false;
        waitingResult = false;
        box.count = data.count;
        countEl.textContent = data.count;
        updateButtons();

        result.querySelectorAll('.result-rarity, .result-note').forEach((el) => el.remove());
        resultTile.textContent = '';
        resultTitle.textContent = `เปิด ${data.opened} กล่อง ได้รับ`;
        setAgainLabel();
        if ((data.rewards || []).some((r) => r.mailed)) {
            const note = document.createElement('div');
            note.className = 'result-note';
            note.textContent = 'กระเป๋าเต็ม ของที่มีป้าย "ส่งเข้าเมล" อยู่ในกล่องจดหมายแล้ว (F5 > MAIL)';
            resultTile.parentElement.insertBefore(note, resultTile.nextSibling);
        }
        const grid = document.createElement('div');
        grid.className = 'result-grid';
        (data.rewards || []).forEach((reward) => {
            const el = makeTile(reward);
            if (!reward.ok) el.classList.add('failed');
            grid.appendChild(el);
        });
        resultTile.appendChild(grid);
        if (data.refund > 0) {
            const note = document.createElement('div');
            note.className = 'result-note';
            note.textContent = `ให้ของบางส่วนไม่สำเร็จ คืนกล่อง ${data.refund} กล่อง`;
            resultTile.parentElement.insertBefore(note, resultTile.nextSibling);
        }
        result.hidden = false;
    }

    function open(data) {
        box = data;
        spinning = false;
        waitingResult = false;
        clearTimeout(failsafe);
        result.hidden = true;
        countEl.textContent = box.count;
        pool.textContent = '';
        box.rewards.forEach((reward) => pool.appendChild(makePoolRow(reward)));
        root.classList.add('visible');
        root.setAttribute('aria-hidden', 'false');
        updateButtons();
        requestAnimationFrame(showIdleTrack);
    }

    function close() {
        root.classList.remove('visible');
        root.setAttribute('aria-hidden', 'true');
        cancelAnimationFrame(tickFrame);
        clearTimeout(failsafe);
        spinning = false;
        waitingResult = false;
        box = null;
    }

    function requestSpin() {
        if (!box || spinning || waitingResult || box.count < 1) return;
        lastRun = { bulk: false, amount: 1 };
        waitingResult = true;
        result.hidden = true;
        updateButtons();
        post('spin', { key: box.key });
        // The server answers with spin or denied; this only covers a lost event
        clearTimeout(failsafe);
        failsafe = setTimeout(unlock, 10000);
    }

    function spin(data) {
        clearTimeout(failsafe);
        spinning = true;
        waitingResult = true;
        updateButtons();
        fillTrack(data.strip);

        const s = step();
        const tileW = parseFloat(getComputedStyle(root).getPropertyValue('--tile-w'));
        const jitter = (Math.random() - 0.5) * tileW * 0.7;
        const target = (data.winIndex - 1) * s + tileW / 2 - reel.clientWidth / 2 + jitter;
        const duration = Math.max(1000, data.duration - 300);

        void track.offsetWidth; // apply the reset before starting the transition
        track.style.transition = `transform ${duration}ms cubic-bezier(0.08, 0.62, 0.1, 1)`;
        track.style.transform = `translateX(${-target}px)`;
        watchTicks();

        setTimeout(() => {
            spinning = false;
            const win = track.children[data.winIndex - 1];
            if (win) win.classList.add('win');
        }, duration);

        // If the result never comes, let the player close the menu
        failsafe = setTimeout(() => {
            waitingResult = false;
            updateButtons();
        }, data.duration + 5000);
    }

    function showResult(data) {
        clearTimeout(failsafe);
        const reveal = () => {
            spinning = false;
            waitingResult = false;
            box.count = data.count;
            countEl.textContent = data.count;
            updateButtons();

            resultTile.textContent = '';
            result.querySelectorAll('.result-rarity, .result-note').forEach((el) => el.remove());
            setAgainLabel();
            if (data.ok) {
                resultTitle.textContent = 'ยินดีด้วย คุณได้รับ';
                const el = makeTile(data.reward);
                resultTile.appendChild(el);
                const rarity = document.createElement('div');
                rarity.className = 'result-rarity';
                setRarity(rarity, data.reward.color);
                rarity.textContent = data.reward.rarity;
                resultTile.parentElement.insertBefore(rarity, resultTile.nextSibling);
                if (data.reward.mailed) {
                    const note = document.createElement('div');
                    note.className = 'result-note';
                    note.textContent = 'กระเป๋าเต็ม ส่งเข้ากล่องจดหมายแล้ว (F5 > MAIL)';
                    rarity.after(note);
                }
            } else {
                resultTitle.textContent = 'ให้ของไม่สำเร็จ คืนกล่องให้แล้ว';
            }
            result.hidden = false;
        };
        // Let the strip settle before the card pops up
        setTimeout(reveal, spinning ? 700 : 350);
    }

    // ---------------------------------------------------------------- input

    btnSpin.addEventListener('click', requestSpin);
    btnAgain.addEventListener('click', openAgain);
    btnClose.addEventListener('click', () => post('close'));
    btnResultClose.addEventListener('click', closeResult);
    btnBulk.addEventListener('click', () => requestBulk(getQty()));
    btnAll.addEventListener('click', () => box && requestBulk(box.count));
    qtyMinus.addEventListener('click', () => setQty(getQty() - 1));
    qtyPlus.addEventListener('click', () => setQty(getQty() + 1));
    qty.addEventListener('input', () => { btnBulk.textContent = `เปิด ${getQty()} กล่อง`; });
    qty.addEventListener('change', () => setQty(qty.value));

    document.addEventListener('keydown', (e) => {
        if (!box) return;
        if (e.target === qty && e.key !== 'Escape') return; // typing a number
        if (e.key === 'Escape' || e.key === 'Backspace') {
            if (spinning || waitingResult) return;
            if (!result.hidden) closeResult(); // result card open: same as its "ปิด"
            else post('close');
        } else if (e.code === 'Space' || e.key === 'Enter') {
            e.preventDefault();
            if (!result.hidden) openAgain(); // result card open: same as "เปิดอีก"
            else requestSpin();
        }
    });

    window.addEventListener('message', (e) => {
        const data = e.data || {};
        switch (data.action) {
            case 'open': open(data.box); break;
            case 'spin': if (box) spin(data); break;
            case 'result': if (box) showResult(data); break;
            case 'bulkResult': if (box) showBulkResult(data); break;
            case 'denied': if (box) unlock(); break;
            case 'close': close(); break;
        }
    });
})();
