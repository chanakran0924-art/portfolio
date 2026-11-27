const copyToClipboard = str => {
    const el = document.createElement('textarea');
    el.value = str;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
 };

// ---------------- input viewer (client/inputs.lua) ----------------
// [label, Windows virtual-key code, width in key units]; null = empty space
const k = (label, code, w = 1) => [label, code, w];
const gap = (w = 1) => [null, null, w];
const letters = s => [...s].map(c => k(c, c.charCodeAt(0)));

const BLOCKS = [
    [ // main keyboard
        [k('Esc', 0x1B), gap(.5), ...Array.from({ length: 12 }, (_, i) => k('F' + (i + 1), 0x70 + i))],
        [k('`', 0xC0), ...letters('1234567890'), k('-', 0xBD), k('=', 0xBB), k('Bksp', 0x08, 2)],
        [k('Tab', 0x09, 1.5), ...letters('QWERTYUIOP'), k('[', 0xDB), k(']', 0xDD), k('\\', 0xDC, 1.5)],
        [k('Caps', 0x14, 1.75), ...letters('ASDFGHJKL'), k(';', 0xBA), k("'", 0xDE), k('Enter', 0x0D, 2.25)],
        [k('Shift', 0x10, 2.25), ...letters('ZXCVBNM'), k(',', 0xBC), k('.', 0xBE), k('/', 0xBF), gap(2.75)],
        [k('Ctrl', 0x11, 1.5), k('Win', 0x5B, 1.25), k('Alt', 0x12, 1.25), k('Space', 0x20, 6.5)],
    ],
    [ // navigation
        [k('PrtSc', 0x2C, 1.3), k('ScrLk', 0x91, 1.3), k('Pause', 0x13, 1.3)],
        [k('Ins', 0x2D, 1.3), k('Home', 0x24, 1.3), k('PgUp', 0x21, 1.3)],
        [k('Del', 0x2E, 1.3), k('End', 0x23, 1.3), k('PgDn', 0x22, 1.3)],
        [gap(3.9)],
        [gap(1.3), k('↑', 0x26, 1.3), gap(1.3)],
        [k('←', 0x25, 1.3), k('↓', 0x28, 1.3), k('→', 0x27, 1.3)],
    ],
    [ // numpad + mouse
        [k('LMB', 0x01, 1.3), k('MMB', 0x04, 1.3), k('RMB', 0x02, 1.3)],
        [k('Num', 0x90), k('/', 0x6F), k('*', 0x6A), k('-', 0x6D)],
        [k('7', 0x67), k('8', 0x68), k('9', 0x69), k('+', 0x6B)],
        [k('4', 0x64), k('5', 0x65), k('6', 0x66), k('X1', 0x05)],
        [k('1', 0x61), k('2', 0x62), k('3', 0x63), k('X2', 0x06)],
        [k('0', 0x60, 2.1), k('.', 0x6E), gap()],
    ],
];

const UNIT = 22, GAP = 3;
const keyEls = {};
const board = document.getElementById('inputs-board');
BLOCKS.forEach(block => {
    const blockEl = document.createElement('div');
    blockEl.className = 'block';
    block.forEach(row => {
        const rowEl = document.createElement('div');
        rowEl.className = 'row';
        row.forEach(([label, code, w]) => {
            const el = document.createElement('div');
            el.className = 'key' + (label === null ? ' gap' : '');
            el.style.width = (w * UNIT + (w - 1) * GAP) + 'px';
            if (label !== null) {
                el.textContent = label;
                keyEls[code] = el;
            }
            rowEl.appendChild(el);
        });
        blockEl.appendChild(rowEl);
    });
    board.appendChild(blockEl);
});

const panel = document.getElementById('inputs');
const camEl = document.getElementById('inputs-cam');
const flags = { aim: 'flag-aim', shoot: 'flag-shoot', run: 'flag-run' };
// camera turn faster than this while aiming is marked red (a hint for snap aiming, not proof)
const SNAP_DEG_PER_SEC = 700;
let lastCam = null;

const angleDiff = (a, b) => { let d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

function showInputs(data) {
    if (data.hide) {
        panel.classList.remove('show');
        lastCam = null;
        return;
    }
    const s = data.state;
    panel.classList.add('show');
    document.getElementById('inputs-name').textContent = data.name || '';
    document.getElementById('inputs-note').classList.toggle('show', !s.raw);

    const down = new Set(s.k || []);
    for (const code in keyEls) keyEls[code].classList.toggle('down', down.has(Number(code)));
    for (const key in flags) document.getElementById(flags[key]).classList.toggle('on', !!s[key]);

    let speed = 0;
    if (lastCam && s.t > lastCam.t) {
        const deg = Math.hypot(angleDiff(s.cam[0], lastCam.cam[0]), angleDiff(s.cam[1], lastCam.cam[1]));
        speed = Math.round(deg / ((s.t - lastCam.t) / 1000));
    }
    lastCam = { cam: s.cam, t: s.t };
    const snap = s.aim && speed > SNAP_DEG_PER_SEC;
    camEl.textContent = 'Camera ' + speed + '°/s';
    camEl.classList.toggle('warn', snap);
    document.getElementById('flag-aim').classList.toggle('warn', snap);
}

window.addEventListener('message', (event) => {
    const data = event.data || {};
    if (data.type === 'inputs') {
        return showInputs(data);
    }
    if (data.string !== undefined) {
        copyToClipboard(data.string);
    }
});
