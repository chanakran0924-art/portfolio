// หน้าตรวจร่างกาย (โฮโลแกรม) + มินิเกมรักษา (ฉีดยา / เย็บแผล) + ข้อความลอยตามตัว
const $ = (id) => document.getElementById(id);
const resource = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'b_wound';

function post(name, data) {
    return fetch(`https://${resource}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(data || {}),
    }).catch(() => {});
}

// จุดวางเครื่องหมายแผลบนรูป (พิกัดใน viewBox 200 x 440)
const CENTER = {
    head: [100, 36], neck: [100, 72], chest: [100, 116], abdomen: [100, 186],
    right_arm: [40, 182], left_arm: [160, 182], right_leg: [84, 322], left_leg: [116, 322],
};
const METHODS = ['inject', 'stitch'];

let text = {};
let exam = null;          // ข้อมูลล่าสุดจาก Lua
let selected = null;      // ส่วนที่คลิกเลือก หรือ 'injury' (null = ทุกส่วน)
let receivedAt = 0;       // performance.now() ตอนได้ข้อมูล ใช้นับเวลาถอยหลัง
let ticker = null;

const fmt = (sec) => {
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return h > 0 ? `${h} ชม. ${m} น.` : `${m}:${String(s).padStart(2, '0')}`;
};
const elapsed = () => (performance.now() - receivedAt) / 1000;
const partLabel = (id) => (exam.parts.find((p) => p.id === id) || {}).label || id;
const methodLabel = (method) => (text.methods || {})[method] || method;
const injured = () => exam.injury - elapsed() > 0;
const whatLabel = (what) => (what === 'injury' ? text.injuryShort : partLabel(what));
const hasCondition = (what) => (what === 'injury' ? injured() : exam.wounds.some((w) => w.part === what));

// ขั้นที่ต้องทำตอนนี้ของวิธีรักษา (ล้าง > เย็บ > พัน) { step, stage, total }
function stepOf(what, method) {
    const steps = (exam.steps || {})[method] || [method];
    const stage = Math.min((exam.stages || {})[what] || 1, steps.length);
    return { step: steps[stage - 1], stage, total: steps.length };
}

// ปุ่มรักษาของสิ่งที่เลือก: 1 ปุ่มต่อวิธี { what: 'ส่วน:วิธี' | 'injury', title }
function treatOptions() {
    const option = (what, method, label) => {
        const s = stepOf(what, method);
        const name = (text.steps || {})[s.step] || s.step;
        const progress = s.total > 1 ? ` (${s.stage}/${s.total})` : '';
        return { what, title: text.treatWhat.replace('%s', name).replace('%s', label) + progress };
    };
    if (selected === 'injury') return injured() ? [option('injury', 'inject', text.injuryShort)] : [];
    return METHODS
        .filter((m) => exam.wounds.some((w) => w.part === selected && w.method === m))
        .map((m) => option(`${selected}:${m}`, m, partLabel(selected)));
}

// ---------------------------------------------------------------- ผลตรวจ
function renderBody() {
    const hurt = new Set(exam.wounds.map((w) => w.part));
    document.querySelectorAll('#body [data-part]').forEach((el) => {
        el.classList.toggle('hurt', hurt.has(el.dataset.part));
        el.classList.toggle('selected', el.dataset.part === selected);
    });

    const markers = $('markers');
    markers.innerHTML = '';
    const counts = {};
    exam.wounds.forEach((w) => { counts[w.part] = (counts[w.part] || 0) + w.count; });
    Object.keys(counts).forEach((part) => {
        const c = CENTER[part];
        if (!c) return;
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.setAttribute('class', 'marker');
        g.innerHTML = `<circle class="ring" cx="${c[0]}" cy="${c[1]}" r="9"/>`
            + `<circle cx="${c[0]}" cy="${c[1]}" r="7"/>`
            + `<text x="${c[0]}" y="${c[1]}">${counts[part]}</text>`;
        markers.appendChild(g);
    });
}

function renderChips() {
    const chips = $('chips');
    chips.innerHTML = '';
    const add = (label, cls) => {
        const span = document.createElement('span');
        span.className = `chip ${cls || ''}`;
        span.textContent = label;
        chips.appendChild(span);
    };
    if (exam.dead) add(text.dead, 'warn');
    if (!exam.dead && !injured() && exam.wounds.length === 0) add(text.normal, 'ok');
}

function listItem(title, left, method, count, onClick) {
    const li = document.createElement('li');
    li.className = 'item';
    li.innerHTML = `<span class="dot"></span><div><b></b><small></small></div><span class="count"></span>`;
    li.querySelector('b').textContent = title;
    const small = li.querySelector('small');
    small.dataset.left = left;
    small.dataset.method = method;
    li.querySelector('.count').textContent = count > 1 ? text.times.replace('%d', count) : '';
    li.addEventListener('click', onClick);
    return li;
}

function renderList() {
    const list = $('list');
    list.innerHTML = '';
    const wounds = selected ? exam.wounds.filter((w) => w.part === selected) : exam.wounds;
    const showInjury = injured() && (!selected || selected === 'injury');

    $('filter-label').textContent = selected ? whatLabel(selected) : text.allParts;
    $('filter-clear').classList.toggle('hidden', !selected);

    // บาดเจ็บหลังฟื้น: รายการแยก ฉีดยารักษาแยกจากแผล
    if (showInjury) list.appendChild(listItem(text.injury, exam.injury, 'inject', 1, () => select('injury')));
    wounds.forEach((w) => list.appendChild(listItem(w.text, w.left, w.method, w.count, () => select(w.part))));

    const empty = $('empty');
    empty.textContent = selected ? text.noPartWound : text.normal;
    empty.classList.toggle('hidden', wounds.length > 0 || showInjury);
}

let treatKey = '';   // ปุ่มชุดเดิม = ไม่สร้างใหม่ (กันคลิกหายตอนอัปเดตทุกวินาที)

function renderTreat() {
    const box = $('treat-actions');
    const hint = $('treat-hint');
    let reason = '';
    if (!exam.canTreat) reason = text.needSkill;
    else if (exam.dead) reason = text.deadHint;
    else if (exam.wounds.length === 0 && !injured()) reason = text.nothing;
    else if (!selected) reason = text.pick;
    else if (!hasCondition(selected)) reason = text.noPartWound;

    const options = reason ? [] : treatOptions();
    const cooldownOf = (o) => (exam.cooldowns[o.what] || 0) - elapsed();
    const key = reason + '|' + options.map((o) => o.title + (cooldownOf(o) > 0 ? '*' : '')).join(',');
    if (key !== treatKey) {
        treatKey = key;
        box.innerHTML = '';
        const list = options.length ? options : [null];
        list.forEach((o) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'treat';
            if (!o) {
                btn.textContent = text.treat;
                btn.disabled = true;
            } else {
                btn.textContent = o.title;
                btn.disabled = cooldownOf(o) > 0;
                btn.addEventListener('click', () => { if (!btn.disabled) post('treat', { what: o.what }); });
            }
            box.appendChild(btn);
        });
    }

    const waiting = options.map(cooldownOf).filter((c) => c > 0);
    hint.textContent = reason || (waiting.length ? text.cooldown.replace('%d', Math.ceil(Math.max(...waiting))) : '');
}

// ทุกวินาที: เวลาที่เหลือของแผล / บาดเจ็บหลังฟื้น / cooldown
function tick() {
    if (!exam) return;
    document.querySelectorAll('.item small').forEach((el) => {
        el.textContent = `${text.left} ${fmt(Number(el.dataset.left) - elapsed())} · ${text.how} ${methodLabel(el.dataset.method)}`;
    });
    renderTreat();
}

function render() {
    renderBody();
    renderChips();
    renderList();
    tick();
}

function select(what) {
    selected = selected === what ? null : what;
    render();
}

document.querySelectorAll('#body [data-part]').forEach((el) => {
    el.addEventListener('click', () => select(el.dataset.part));
    el.addEventListener('mouseenter', () => {
        if (!exam) return;
        const n = exam.wounds.filter((w) => w.part === el.dataset.part).length;
        $('part-tip').textContent = partLabel(el.dataset.part) + (n ? ` · ${n}` : '');
    });
    el.addEventListener('mouseleave', () => { $('part-tip').textContent = ''; });
});
$('filter-clear').addEventListener('click', () => select(selected));

function applyText() {
    $('eyebrow').textContent = text.eyebrow;
    $('title').textContent = text.title;
    $('close-hint').textContent = text.close;
    $('side-r').textContent = text.right;
    $('side-l').textContent = text.left_side;
    $('game-eyebrow').textContent = text.treat;
    $('game-cancel').textContent = text.gameCancel;
}

// ---------------------------------------------------------------- มินิเกม (ร่วม)
const game = { active: false, finishing: false, raf: 0 };

function setRounds() {
    $('rounds').querySelectorAll('i').forEach((el, i) => {
        el.className = i < game.round ? 'done' : i === game.round ? 'now' : '';
    });
}

// มินิเกมแต่ละขั้น: init / frame / กด (down) / ปล่อย (up) / จำนวนรอบ
const STEPS = {
    inject: { area: 'arm', total: (s) => s.rounds, init: () => injectInit(), frame: (dt) => injectFrame(dt), down: () => injectPress() },
    clean: { area: 'clean', total: (s) => s.spots, init: () => cleanInit() },
    stitch: { area: 'stitch', total: (s) => s.points, init: () => stitchInit(), frame: (dt, now) => stitchFrame(now), down: () => stitchPress() },
    bandage: { area: 'band', total: (s) => s.wraps, init: () => bandInit(), frame: (dt) => bandFrame(dt), down: () => bandDown(), up: () => bandUp() },
};

function frame(now) {
    if (!game.active) return;
    const dt = Math.min(0.05, (now - game.last) / 1000);
    game.last = now;
    const def = STEPS[game.step];
    if (def.frame) def.frame(dt, now);
    if (!game.active) return;   // พลาดระหว่างเฟรม
    const left = 1 - (now - game.startedAt) / (game.settings.timeLimit * 1000);
    $('timebar').style.transform = `scaleX(${Math.max(0, left)})`;
    if (left <= 0) return finishGame(false);
    game.raf = requestAnimationFrame(frame);
}

function startGame(step, settings) {
    game.step = STEPS[step] ? step : 'inject';
    const def = STEPS[game.step];
    game.settings = settings;
    game.active = true;
    game.finishing = false;
    game.locked = false;
    game.holding = false;
    game.mouseDown = false;
    game.round = 0;
    game.startedAt = game.last = performance.now();

    const g = (text.games || {})[game.step] || {};
    $('game-title').textContent = g.title || '';
    $('game-hint').textContent = g.hint || '';

    const total = def.total(settings);
    const rounds = $('rounds');
    rounds.innerHTML = '';
    for (let i = 0; i < total; i++) rounds.appendChild(document.createElement('i'));
    game.total = total;
    $('game-result').textContent = '';
    $('game-result').className = 'game-result';

    Object.values(STEPS).forEach((d) => $(d.area).classList.toggle('hidden', d !== def));
    def.init();
    setRounds();

    $('panel').classList.add('hidden');
    $('game').classList.remove('hidden');
    cancelAnimationFrame(game.raf);
    game.raf = requestAnimationFrame(frame);
}

// SPACE / เมาส์ลง และปล่อย
function press() {
    if (!game.active || game.locked) return;
    const def = STEPS[game.step];
    if (def.down) def.down();
}

function release() {
    game.mouseDown = false;
    if (!game.active) return;
    const def = STEPS[game.step];
    if (def.up) def.up();
}

function stopGame() {
    game.active = false;
    cancelAnimationFrame(game.raf);
}

function showPanel() {
    $('game').classList.add('hidden');
    $('panel').classList.remove('hidden');
}

function finishGame(success) {
    stopGame();
    game.finishing = true;
    setRounds();
    const g = (text.games || {})[game.step] || {};
    const result = $('game-result');
    result.textContent = success ? g.success : g.fail;
    result.className = `game-result ${success ? 'ok' : 'fail'}`;
    post('minigame', { success });
    setTimeout(() => {
        game.finishing = false;
        showPanel();
    }, 1100);
}

function cancelGame() {
    stopGame();
    post('minigame', { cancel: true });
    showPanel();
}

// ---------------------------------------------------------------- ฉีดยา: เข็มวิ่งไปกลับ หยุดในเส้นเลือด
function injectZone() {
    const s = game.settings;
    const width = Math.max(0.06, s.zone - s.zoneStep * game.round);
    game.zoneStart = 0.08 + Math.random() * (0.84 - width);
    game.zoneEnd = game.zoneStart + width;
    game.speed = s.speed + s.speedStep * game.round;
    const vein = $('vein');
    vein.style.left = `${game.zoneStart * 100}%`;
    vein.style.width = `${width * 100}%`;
    setRounds();
}

function injectInit() {
    game.pos = 0;
    game.dir = 1;
    $('arm').className = 'arm';
    injectZone();
}

function injectFrame(dt) {
    if (game.locked) return;
    game.pos += game.dir * game.speed * dt;
    if (game.pos >= 1) { game.pos = 1; game.dir = -1; }
    if (game.pos <= 0) { game.pos = 0; game.dir = 1; }
    $('needle').style.left = `${game.pos * 100}%`;
}

function injectPress() {
    const arm = $('arm');
    if (game.pos >= game.zoneStart && game.pos <= game.zoneEnd) {
        game.round++;
        game.locked = true;
        arm.className = 'arm hit';
        if (game.round >= game.total) return finishGame(true);
        setTimeout(() => {
            if (!game.active) return;
            arm.className = 'arm';
            game.locked = false;
            injectZone();
        }, 350);
    } else {
        arm.className = 'arm miss';
        finishGame(false);
    }
}

// ---------------------------------------------------------------- เย็บแผล: วงแหวนหดเข้าหาจุดเย็บ กดตอนพอดี
// วงแหวนเริ่มใหญ่ 3 เท่าของจุด หดจนหายใน ringTime วินาที กดได้ตอนขนาด 1 ± window
const RING_START = 3;

function stitchInit() {
    const s = game.settings;
    const box = $('stitch-points');
    box.innerHTML = '';
    $('threads').innerHTML = '';
    $('stitch').className = 'stitch';
    game.points = [];
    for (let i = 0; i < s.points; i++) {
        // สลับบน/ล่างของแผล ไล่จากซ้ายไปขวา
        const x = s.points > 1 ? 14 + (72 * i) / (s.points - 1) : 50;
        const y = i % 2 === 0 ? 24 : 76;
        const el = document.createElement('div');
        el.className = 'sp';
        el.style.left = `${x}%`;
        el.style.top = `${y}%`;
        el.innerHTML = '<i class="ring"></i>';
        box.appendChild(el);
        game.points.push({ x, y, el });
    }
    game.ringTime = s.ringTime;
    stitchActivate();
}

function stitchActivate() {
    game.points.forEach((p, i) => {
        p.el.className = i < game.round ? 'sp done' : i === game.round ? 'sp active' : 'sp';
    });
    game.ringStart = performance.now();
    game.scale = RING_START;
    game.locked = false;
    setRounds();
}

function stitchFrame(now) {
    if (game.locked) return;
    const t = (now - game.ringStart) / 1000;
    game.scale = RING_START * (1 - t / game.ringTime);
    const ring = game.points[game.round].el.querySelector('.ring');
    if (game.scale <= 0) {
        $('stitch').className = 'stitch miss';
        return finishGame(false);
    }
    ring.style.transform = `scale(${game.scale})`;
    ring.classList.toggle('good', Math.abs(game.scale - 1) <= game.settings.window);
}

function stitchPress() {
    if (Math.abs(game.scale - 1) > game.settings.window) {
        $('stitch').className = 'stitch miss';
        return finishGame(false);
    }
    // ด้ายจากจุดก่อนหน้ามาจุดนี้
    if (game.round > 0) {
        const a = game.points[game.round - 1];
        const b = game.points[game.round];
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', a.x);
        line.setAttribute('y1', a.y);
        line.setAttribute('x2', b.x);
        line.setAttribute('y2', b.y);
        $('threads').appendChild(line);
    }
    game.points[game.round].el.className = 'sp done';
    game.round++;
    if (game.round >= game.total) return finishGame(true);
    game.ringTime *= 1 - game.settings.ringStep;
    game.locked = true;
    setTimeout(() => {
        if (game.active) stitchActivate();
    }, 250);
}

// ---------------------------------------------------------------- ล้างแผล: กดเมาส์ค้างถูคราบจนหมด
const SCRUB_RADIUS = 34;   // px รอบเมาส์ที่นับว่าถูโดนคราบ

function cleanInit() {
    const box = $('dirt');
    box.innerHTML = '';
    game.dirt = [];
    for (let i = 0; i < game.total; i++) {
        // กระจายไปตามแนวแผล สุ่มขึ้นลงเล็กน้อย
        const x = 10 + (80 * (i + Math.random() * 0.6)) / game.total;
        const y = 30 + Math.random() * 40;
        const el = document.createElement('div');
        el.className = 'dirt';
        el.style.left = `${x}%`;
        el.style.top = `${y}%`;
        box.appendChild(el);
        game.dirt.push({ x, y, hp: 1, el });
    }
}

function cleanMove(event) {
    if (!game.active || game.step !== 'clean' || !game.mouseDown) return;
    const rect = $('clean').getBoundingClientRect();
    const mx = event.clientX - rect.left;
    const my = event.clientY - rect.top;
    game.dirt.forEach((d) => {
        if (d.hp <= 0) return;
        const dx = (d.x / 100) * rect.width - mx;
        const dy = (d.y / 100) * rect.height - my;
        if (dx * dx + dy * dy > SCRUB_RADIUS * SCRUB_RADIUS) return;
        d.hp -= game.settings.scrub;
        d.el.style.opacity = Math.max(0, d.hp);
        if (d.hp <= 0) {
            game.round++;
            setRounds();
        }
    });
    if (game.round >= game.total) finishGame(true);
}

// ---------------------------------------------------------------- พันแผล: ค้างดึงผ้าให้ตึง ปล่อยในช่องเขียว
function bandZone() {
    const s = game.settings;
    const width = Math.max(0.06, s.zone - s.zoneStep * game.round);
    game.zoneStart = 0.5 + Math.random() * (0.42 - width);
    game.zoneEnd = game.zoneStart + width;
    game.speed = s.fill + s.fillStep * game.round;
    game.tension = 0;
    game.holding = false;
    const zone = $('band-zone');
    zone.style.left = `${game.zoneStart * 100}%`;
    zone.style.width = `${width * 100}%`;
    $('band-fill').style.width = '0%';
    $('band-label').textContent = `${game.round + 1}/${game.total}`;
    setRounds();
}

function bandInit() {
    $('band').className = 'band';
    bandZone();
}

function bandFrame(dt) {
    if (game.locked || !game.holding) return;
    game.tension += game.speed * dt;
    if (game.tension >= 1) {
        game.tension = 1;
        $('band').className = 'band miss';
        finishGame(false);
    }
    $('band-fill').style.width = `${game.tension * 100}%`;
}

function bandDown() {
    game.holding = true;
}

function bandUp() {
    if (!game.holding || game.locked) return;
    game.holding = false;
    const band = $('band');
    if (game.tension < game.zoneStart || game.tension > game.zoneEnd) {
        band.className = 'band miss';
        return finishGame(false);
    }
    game.round++;
    band.className = 'band hit';
    if (game.round >= game.total) return finishGame(true);
    game.locked = true;
    setTimeout(() => {
        if (!game.active) return;
        band.className = 'band';
        game.locked = false;
        bandZone();
    }, 350);
}

$('arm').addEventListener('mousedown', press);
$('stitch').addEventListener('mousedown', press);
$('band').addEventListener('mousedown', press);
$('clean').addEventListener('mousedown', (event) => {
    game.mouseDown = true;
    cleanMove(event);
});
$('clean').addEventListener('mousemove', cleanMove);
window.addEventListener('mouseup', release);

// ---------------------------------------------------------------- ข้อความลอยตามตัว
// label = { id, x, y (0-1), text } ใช้ element เดิมตาม id ไม่ให้กระพริบ
const overlayEls = new Map();

function renderOverlay(labels, tag) {
    const layer = $('overlay');
    const keep = new Set();
    labels.forEach((label) => {
        keep.add(label.id);
        // เก็บ element ลูกไว้ เขียนเฉพาะค่าที่เปลี่ยน (ข้อความนี้มาทุก ~33 ms)
        let entry = overlayEls.get(label.id);
        if (!entry) {
            const el = document.createElement('div');
            el.className = 'wound-label';
            el.innerHTML = '<b></b><span></span>';
            layer.appendChild(el);
            entry = { el, b: el.querySelector('b'), span: el.querySelector('span'), tag: null, text: null, transform: '' };
            overlayEls.set(label.id, entry);
        }
        const t = tag || '';
        if (entry.tag !== t) {
            entry.tag = t;
            entry.b.textContent = t;
            entry.b.style.display = t ? '' : 'none';
        }
        if (entry.text !== label.text) {
            entry.text = label.text;
            entry.span.textContent = label.text;
        }
        // ขยับด้วย transform (ไม่แตะ left/top ไม่ต้องคำนวณ layout ใหม่ทุกเฟรม)
        const x = Math.round(label.x * window.innerWidth);
        const y = Math.round(label.y * window.innerHeight);
        const transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
        if (entry.transform !== transform) {
            entry.transform = transform;
            entry.el.style.transform = transform;
        }
    });
    overlayEls.forEach((entry, id) => {
        if (!keep.has(id)) {
            entry.el.remove();
            overlayEls.delete(id);
        }
    });
}

// ---------------------------------------------------------------- ข้อความจาก Lua / ปุ่ม
function close() {
    stopGame();
    clearInterval(ticker);
    ticker = null;
    exam = null;
    selected = null;
    treatKey = '';
    $('exam').classList.add('hidden');
    showPanel();
}

window.addEventListener('message', (event) => {
    const msg = event.data || {};
    if (msg.action === 'exam') {
        text = msg.text || text;
        exam = msg;
        exam.cooldowns = exam.cooldowns || {};
        receivedAt = performance.now();
        treatKey = '';
        // รักษาสิ่งที่เลือกไว้หายแล้ว = กลับไปดูทุกส่วน
        if (selected && !hasCondition(selected)) selected = null;
        applyText();
        render();
        $('exam').classList.remove('hidden');
        if (!game.active && !game.finishing) showPanel();
        if (!ticker) ticker = setInterval(tick, 1000);
    } else if (msg.action === 'minigame') {
        startGame(msg.step, msg.settings);
    } else if (msg.action === 'close') {
        close();
    } else if (msg.action === 'overlay') {
        renderOverlay(msg.labels || [], msg.tag);
    }
});

window.addEventListener('keydown', (event) => {
    if (!exam) return;
    if (event.key === 'Escape') {
        if (game.active) cancelGame();
        else if (!game.finishing) post('close');
    } else if (event.code === 'Space') {
        event.preventDefault();
        if (!event.repeat) press();
    }
});

window.addEventListener('keyup', (event) => {
    if (exam && event.code === 'Space' && game.holding) release();
});

// เปิดไฟล์ในเบราว์เซอร์ตรงๆ = ตัวอย่างหน้าจอ (กดปุ่มรักษาเพื่อลองมินิเกม)
if (typeof GetParentResourceName !== 'function') {
    const demoGames = {
        inject: { rounds: 3, speed: 0.8, speedStep: 0.25, zone: 0.2, zoneStep: 0.03, timeLimit: 20 },
        clean: { spots: 6, scrub: 0.08, timeLimit: 15 },
        stitch: { points: 5, ringTime: 1.6, ringStep: 0.08, window: 0.3, timeLimit: 30 },
        bandage: { wraps: 3, fill: 0.7, fillStep: 0.2, zone: 0.18, zoneStep: 0.03, timeLimit: 25 },
    };
    // ?step=clean ฯลฯ = ลองขั้นนั้นตรงๆ
    const forced = new URLSearchParams(location.search).get('step');
    post = (name, data) => {
        if (name === 'treat') {
            const method = data.what === 'injury' ? 'inject' : data.what.split(':')[1];
            const step = forced || stepOf(data.what, method).step;
            startGame(step, demoGames[step]);
        }
        return Promise.resolve();
    };
    window.postMessage({
        action: 'exam',
        parts: [
            { id: 'head', label: 'ศีรษะ' }, { id: 'neck', label: 'คอ' }, { id: 'chest', label: 'หน้าอก' },
            { id: 'abdomen', label: 'ท้อง' }, { id: 'right_arm', label: 'แขนขวา' }, { id: 'left_arm', label: 'แขนซ้าย' },
            { id: 'right_leg', label: 'ขาขวา' }, { id: 'left_leg', label: 'ขาซ้าย' },
        ],
        wounds: [
            { part: 'neck', text: 'มีรอยกัด เลือดออกบริเวณคอ', method: 'stitch', count: 1, left: 9800 },
            { part: 'right_arm', text: 'มีรอยกระสุน เลือดออกบริเวณแขนขวา', method: 'stitch', count: 2, left: 7200 },
            { part: 'right_arm', text: 'มีรอยฟกช้ำบริเวณแขนขวา', method: 'inject', count: 1, left: 7000 },
        ],
        injury: 240, dead: false, canTreat: true, cooldowns: {}, stages: {},
        steps: { inject: ['inject'], stitch: ['clean', 'stitch', 'bandage'] },
        text: {
            eyebrow: 'ผลการตรวจร่างกาย', title: 'ตรวจร่างกาย', normal: 'ไม่พบบาดแผล', dead: 'หมดสติ',
            injury: 'บาดเจ็บหลังฟื้น เดินช้า วิ่งไม่ได้', left: 'หายเองใน', times: 'x%d', allParts: 'ทุกส่วน',
            noPartWound: 'ส่วนนี้ไม่พบบาดแผล', treat: 'รักษา', needSkill: 'เฉพาะผู้มีสกิลพิทักษ์ชีวันเท่านั้นที่รักษาได้',
            deadHint: 'คนไข้หมดสติ ต้องชุบชีวิตก่อน', nothing: 'ไม่พบอาการที่ต้องรักษา', cooldown: 'รักษาอย่างนี้ได้อีกใน %d วินาที',
            injuryShort: 'บาดเจ็บหลังฟื้น', treatWhat: '%s: %s', how: 'รักษาด้วย',
            pick: 'คลิกส่วนที่บาดเจ็บ หรือรายการด้านบน เพื่อเลือกสิ่งที่จะรักษา',
            close: 'ESC ปิด', methods: { inject: 'ฉีดยา', stitch: 'ล้าง เย็บ พันแผล' },
            steps: { inject: 'ฉีดยา', clean: 'ล้างแผล', stitch: 'เย็บแผล', bandage: 'พันแผล' },
            games: {
                inject: { title: 'ฉีดยา', hint: 'กด SPACE หรือคลิก ตอนเข็มอยู่ในเส้นเลือด', success: 'ฉีดยาสำเร็จ', fail: 'พลาด เข็มไม่โดนเส้นเลือด' },
                clean: { title: 'ล้างแผล', hint: 'กดเมาส์ค้างแล้วถูไปมาบนคราบจนสะอาด', success: 'ล้างแผลสะอาดแล้ว', fail: 'ไม่ทันเวลา แผลยังไม่สะอาด' },
                stitch: { title: 'เย็บแผล', hint: 'กด SPACE หรือคลิก ตอนวงแหวนหดพอดีจุดเย็บ', success: 'เย็บแผลเรียบร้อย', fail: 'พลาด แทงเข็มผิดจังหวะ' },
                bandage: { title: 'พันแผล', hint: 'กด SPACE หรือเมาส์ค้างดึงผ้าให้ตึง ปล่อยตอนอยู่ในช่องเขียว', success: 'พันแผลเรียบร้อย', fail: 'พลาด ผ้าหลวมหรือตึงเกินไป' },
            },
            gameCancel: 'ESC ยกเลิก', right: 'ขวา', left_side: 'ซ้าย',
        },
    }, '*');
}
