// Pickpocket minigame "คลำหาเงิน". client.lua gives the NUI mouse focus while it runs.
// The purse holds covered items that all look the same. Hold the hand still on one to feel
// what it is, click to take it. Take `need` money items to win. Moving fast or taking a wrong
// item makes noise; the victim shifts now and then and some items swap places.
// Noise full / time up = lose. Items, feel texts and tuning come from Config.Pickpocket.
(() => {
    const resource = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'b_outlaw';
    const $ = (id) => document.getElementById(id);
    const el = {
        root: $('pick'), title: $('title'), loot: $('loot'), status: $('status'), board: $('board'),
        hand: $('hand'), feel: $('feel'), feelbar: $('feelbar'),
        noise: $('noise'), noiseLabel: $('noise-label'), time: $('time'), hint: $('hint'),
    };

    let g = null;   // running game, null when idle
    let hideTimer = null;

    const rand = (a, b) => a + Math.random() * (b - a);
    const shuffle = (arr) => {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    };

    function post(name, body) {
        fetch(`https://${resource}/${name}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=UTF-8' },
            body: JSON.stringify(body || {}),
        }).catch(() => {});
    }

    function setStatus(text, kind) {
        if (el.status.textContent !== text) el.status.textContent = text;
        el.status.className = `status ${kind}`;
    }

    // free spots inside the purse ellipse, spaced so lumps do not overlap much
    function spots(n) {
        const w = el.board.clientWidth;
        const h = el.board.clientHeight;
        const out = [];
        for (let tries = 0; out.length < n && tries < 3000; tries++) {
            const x = rand(w * 0.12, w * 0.88);
            const y = rand(h * 0.2, h * 0.8);
            const nx = (x - w / 2) / (w * 0.42);
            const ny = (y - h / 2) / (h * 0.36);
            if (nx * nx + ny * ny > 1) continue;
            if (out.every((p) => Math.hypot(p.x - x, p.y - y) > 66)) out.push({ x, y });
        }
        while (out.length < n) out.push({ x: rand(w * 0.2, w * 0.8), y: rand(h * 0.3, h * 0.7) });
        return out;
    }

    function renderLoot() {
        el.loot.innerHTML = '';
        for (let i = 0; i < g.cfg.need; i++) {
            const slot = document.createElement('span');
            slot.className = `slot${i < g.got ? ' got' : ''}`;
            el.loot.appendChild(slot);
        }
    }

    // hit box from the lump's own numbers (no layout read each frame): (x, y) is its centre
    // (margin set in start), hw / hh = half-size of its rotated bounding box, fixed per lump
    function lumpAt(m) {
        for (let i = g.lumps.length - 1; i >= 0; i--) {
            const lump = g.lumps[i];
            if (lump.taken) continue;
            const nx = (m.x - lump.x) / lump.hw;
            const ny = (m.y - lump.y) / lump.hh;
            if (nx * nx + ny * ny <= 1) return lump;
        }
        return null;
    }

    function grab(lump) {
        if (!g || g.ended || lump.taken) return;
        const t = g.text;
        if (lump.item.money) {
            lump.taken = true;
            lump.el.classList.add('taken');
            g.got++;
            renderLoot();
            setStatus(t.got, 'good');
            if (g.got >= g.cfg.need) finish(true, 'done');
            return;
        }
        g.noise += Number(lump.item.noise) || 25;
        g.wrong++;
        lump.el.classList.remove('bad');
        void lump.el.offsetWidth;
        lump.el.classList.add('bad');
        el.root.classList.remove('shake');
        void el.root.offsetWidth;
        el.root.classList.add('shake');
        setStatus(lump.item.loudText || t.wrong, 'danger');
        if (g.cfg.maxWrong && g.wrong > g.cfg.maxWrong) finish(false, 'caught');
    }

    function jostle(now) {
        const left = g.lumps.filter((l) => !l.taken);
        const movers = shuffle(left.slice()).slice(0, Math.min(g.cfg.jostleMoves, left.length));
        const pos = shuffle(movers.map((l) => ({ x: l.x, y: l.y })));
        movers.forEach((l, i) => {
            l.x = pos[i].x;
            l.y = pos[i].y;
            l.el.style.left = `${l.x}px`;
            l.el.style.top = `${l.y}px`;
        });
        g.nextJostle = now + rand(g.cfg.jostleEvery[0], g.cfg.jostleEvery[1]);
        setStatus(g.text.jostle, 'warn');
    }

    function finish(won, reason) {
        if (!g || g.ended) return;
        g.ended = true;
        const t = g.text;
        const elapsed = Math.round(performance.now() - g.startedAt);
        el.feel.classList.remove('show');
        el.feelbar.style.opacity = 0;
        setStatus(won ? t.win : reason === 'timeout' ? t.timeout : t.caught, won ? 'good' : 'danger');
        post('pickDone', { won, reason, ms: elapsed, wrong: g.wrong });
        g = null;
        hide(800);
    }

    function hide(delay) {
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
            el.root.classList.remove('visible', 'loud', 'shake');
            el.root.setAttribute('aria-hidden', 'true');
            el.board.querySelectorAll('.lump').forEach((n) => n.remove());
        }, delay);
    }

    function frame(now) {
        if (!g || g.ended) return;
        const cfg = g.cfg;
        const t = g.text;
        const dt = Math.max(0, Math.min(0.1, (now - g.last) / 1000));
        g.last = now;

        if (now >= g.nextJostle) jostle(now);

        // hand speed (px/s), smoothed so one jerky frame is not a spike
        if (g.mouse && g.prevMouse && dt > 0) {
            const inst = Math.hypot(g.mouse.x - g.prevMouse.x, g.mouse.y - g.prevMouse.y) / dt;
            g.speed = g.speed * 0.7 + inst * 0.3;
        } else if (!g.mouse) {
            g.speed = 0;
        }
        g.prevMouse = g.mouse && { x: g.mouse.x, y: g.mouse.y };

        const fast = g.speed > cfg.loudSpeed;
        if (fast) g.noise += (g.speed - cfg.loudSpeed) * cfg.speedNoise * dt;
        else g.noise = Math.max(0, g.noise - cfg.noiseDecay * dt);
        g.noise = Math.min(100, g.noise);
        el.hand.classList.toggle('fast', fast);
        if (fast && !el.status.classList.contains('danger')) setStatus(t.fast, 'warn');

        // feeling: hold still on the same lump
        const over = g.mouse ? lumpAt(g.mouse) : null;
        if (over !== g.over) {
            g.over = over;
            g.dwell = 0;
            el.feel.classList.remove('show');
        }
        if (over && g.speed < cfg.stillSpeed) g.dwell += dt * 1000;
        else if (over) g.dwell = Math.max(0, g.dwell - dt * 2000);
        el.hand.classList.toggle('feeling', !!over && g.dwell > 0);

        if (over && g.mouse) {
            el.feelbar.style.left = `${g.mouse.x}px`;
            el.feelbar.style.top = `${g.mouse.y + 20}px`;
            el.feelbar.style.opacity = g.dwell > 0 && g.dwell < cfg.feelTime ? 1 : 0;
            el.feelbar.firstElementChild.style.width = `${Math.min(100, (g.dwell / cfg.feelTime) * 100)}%`;
            if (g.dwell >= cfg.feelTime) {
                over.el.classList.add('felt');
                el.feel.textContent = over.item.feel;
                el.feel.style.left = `${g.mouse.x}px`;
                el.feel.style.top = `${g.mouse.y}px`;
                el.feel.classList.add('show');
            }
        } else {
            el.feelbar.style.opacity = 0;
        }

        const left = Math.max(0, 1 - (now - g.startedAt) / cfg.timeLimit);
        el.noise.style.width = `${g.noise}%`;
        el.time.style.width = `${left * 100}%`;
        el.root.classList.toggle('loud', g.noise >= 70);

        if (g.noise >= 100) return finish(false, 'caught');
        if (left <= 0) return finish(false, 'timeout');
        requestAnimationFrame(frame);
    }

    function start(cfg, items, text) {
        clearTimeout(hideTimer);
        el.board.querySelectorAll('.lump').forEach((n) => n.remove());

        el.title.textContent = text.title;
        el.noiseLabel.textContent = text.noise;
        el.hint.textContent = text.hint;
        el.noise.style.width = '0%';
        el.time.style.width = '100%';
        el.feel.classList.remove('show');
        el.feelbar.style.opacity = 0;
        el.root.classList.remove('shake', 'loud');
        el.root.classList.add('visible');
        el.root.setAttribute('aria-hidden', 'false');

        const now = performance.now();
        g = {
            cfg, text, lumps: [], got: 0, wrong: 0, noise: 0, ended: false,
            startedAt: now, last: now, nextJostle: now + rand(cfg.jostleEvery[0], cfg.jostleEvery[1]),
            mouse: null, prevMouse: null, speed: 0, over: null, dwell: 0,
        };

        // layout needs the panel visible to measure the board
        const pos = spots(items.length);
        shuffle(items.slice()).forEach((item, i) => {
            const node = document.createElement('div');
            node.className = 'lump';
            node.innerHTML = '<div class="ring"></div>';
            // random size / tilt so shape gives nothing away
            const w = rand(56, 72);
            const h = rand(40, 50);
            const rot = rand(-25, 25);
            const rad = (rot * Math.PI) / 180;
            const c = Math.abs(Math.cos(rad));
            const s = Math.abs(Math.sin(rad));
            node.style.width = `${w}px`;
            node.style.height = `${h}px`;
            node.style.margin = `${-h / 2}px 0 0 ${-w / 2}px`;   // left/top = centre
            node.style.transform = `rotate(${rot}deg)`;
            node.style.left = `${pos[i].x}px`;
            node.style.top = `${pos[i].y}px`;
            const lump = {
                item, el: node, x: pos[i].x, y: pos[i].y, taken: false,
                hw: (w * c + h * s) / 2, hh: (w * s + h * c) / 2,
            };
            node.addEventListener('mousedown', (e) => {
                e.stopPropagation();
                grab(lump);
            });
            el.board.appendChild(node);
            g.lumps.push(lump);
        });

        renderLoot();
        setStatus(text.idle, 'good');
        requestAnimationFrame(frame);
    }

    el.board.addEventListener('mousemove', (e) => {
        if (!g) return;
        const b = el.board.getBoundingClientRect();
        g.mouse = { x: e.clientX - b.left, y: e.clientY - b.top };
        el.hand.style.left = `${g.mouse.x}px`;
        el.hand.style.top = `${g.mouse.y}px`;
    });
    el.board.addEventListener('mouseleave', () => {
        if (!g) return;
        g.mouse = null;
        g.prevMouse = null;
    });

    window.addEventListener('message', (event) => {
        const data = event.data || {};
        if (data.action === 'pick:start') {
            start(data.settings, data.items, data.text);
        } else if (data.action === 'pick:cancel') {
            if (!g) return;
            g = null;
            hide(0);
        }
    });

    // tell client.lua the page can take messages (anything sent before this is lost)
    post('ready');
})();
