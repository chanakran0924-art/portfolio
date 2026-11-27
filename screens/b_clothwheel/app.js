const resourceName = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'b_clothwheel';

const backdrop = document.getElementById('backdrop');
const wheel = document.getElementById('wheel');
const ring = document.getElementById('ring');
const centerEyebrow = document.getElementById('center-eyebrow');
const centerLabel = document.getElementById('center-label');
const centerHint = document.getElementById('center-hint');

// geometry in viewBox units (viewBox is 520 wide, centred on 0,0)
const VIEW = 520;
const OUTER = 250;
const INNER = 104;
const GAP_DEG = 1.2;
const ICON_SIZE = 50;

// line icons on a 24 grid, `solid` paths are filled
const ICONS = {
    hat: '<path d="M2.5 16.5c3 1.8 16 1.8 19 0"/><path d="M6 16c0-4.5 1-8.6 3.2-9.2 1.4-.4 2 .9 2.8.9s1.4-1.3 2.8-.9C17 7.4 18 11.5 18 16"/><path d="M6.3 13.2c3.4 1.1 8 1.1 11.4 0"/>',
    glasses: '<circle cx="6.5" cy="14" r="3.2"/><circle cx="17.5" cy="14" r="3.2"/><path d="M9.7 13.6c1.4-1.2 3.2-1.2 4.6 0"/><path d="M3.3 13.5 2 9.5M20.7 13.5 22 9.5"/>',
    mask: '<path d="M5 10.5C5 6 8 3 12 3s7 3 7 7.5"/><path d="M4 11h16l-1.6 5.6C17.5 19.6 15 21 12 21s-5.5-1.4-6.4-4.4z"/><path d="M8 14.5h8M9 17.5h6"/>',
    bandana: '<path d="M4 6.5c4.5 2 11.5 2 16 0"/><path d="M4 6.5 12 20l8-13.5"/><path d="M8.5 9.4 12 15l3.5-5.6"/>',
    bandanaUp: '<circle cx="12" cy="9.5" r="6"/><path class="solid" d="M6.2 11h11.6l-1 3.4C16 17.4 14.2 19 12 19s-4-1.6-4.8-4.6z" opacity=".45"/><path d="M6.2 11h11.6l-1 3.4C16 17.4 14.2 19 12 19s-4-1.6-4.8-4.6z"/><path d="M12 22v-2"/>',
    tie: '<path d="M9 3h6l-1.6 3.4h-2.8z"/><path d="M10.6 6.4 9 17l3 4 3-4-1.6-10.6"/>',
    shirt: '<path d="M8.5 3 3 6l2.2 4.4L7.5 9.3V21h9V9.3l2.3 1.1L21 6l-5.5-3c-.6 1.6-1.9 2.6-3.5 2.6S9.1 4.6 8.5 3z"/>',
    collar: '<path d="M8.5 3 3 6l2.2 4.4L7.5 9.3V21h9V9.3l2.3 1.1L21 6l-5.5-3"/><path d="M8.5 3 12 9.5 15.5 3"/><circle class="solid" cx="12" cy="13" r=".9"/><circle class="solid" cx="12" cy="16.5" r=".9"/>',
    sleeve: '<path d="M5 3h7.5l3 8.5H8z"/><path d="M7.5 11.5h8.5l.8 3H6.8z"/><path d="M8.2 14.5 9.6 21h4l2.7-6.5"/>',
    vest: '<path d="M8.5 3 5 6v14h6.2l.8-2.5.8 2.5H19V6l-3.5-3L12 11z"/><circle class="solid" cx="10.3" cy="14" r=".8"/><circle class="solid" cx="10.3" cy="17" r=".8"/>',
    suspenders: '<path d="M8 2.5v8.5M16 2.5v8.5"/><path d="M8 7l8-2"/><path d="M5.5 11h13v10h-4.3L12 14.5 9.8 21H5.5z"/>',
    coat: '<path d="M8.5 3 4 6v15h7.5V9.5M15.5 3 20 6v15h-7.5V9.5"/><path d="M8.5 3 12 9.5 15.5 3"/><path d="M6 16h3M15 16h3"/>',
    coatClosed: '<path d="M8.5 3 4 6v15h16V6l-4.5-3"/><path d="M8.5 3 12 9.5 15.5 3"/><path d="M12 9.5V21"/><circle class="solid" cx="13.6" cy="12.5" r=".8"/><circle class="solid" cx="13.6" cy="15.5" r=".8"/><circle class="solid" cx="13.6" cy="18.5" r=".8"/>',
    poncho: '<path d="M9 4h6l7.5 12.5L12 21 1.5 16.5z"/><path d="M9.5 4c.4 2 4.6 2 5 0"/><path d="M5 15l2 1M17 16l2-1"/>',
    cloak: '<path d="M8.5 3h7"/><path d="M8.5 3C7 8 5 14 3 21h18c-2-7-4-13-5.5-18"/><path d="M10 3c-.5 6-1 12-2 18M14 3c.5 6 1 12 2 18"/>',
    glove: '<path d="M7.5 21v-4.5L4.4 12a1.4 1.4 0 0 1 2.3-1.6L8 12.2V5.6a1.4 1.4 0 0 1 2.8 0V11V4.4a1.4 1.4 0 0 1 2.8 0V11V5.4a1.4 1.4 0 0 1 2.8 0v6.2-3.9a1.4 1.4 0 0 1 2.8 0v7.6c0 2.6-1.3 4.5-2.6 5.7z"/><path d="M7.5 18.5h9.5"/>',
    gauntlet: '<path d="M8.5 15V5.6a1.4 1.4 0 0 1 2.8 0V10V4.4a1.4 1.4 0 0 1 2.8 0V10V5.4a1.4 1.4 0 0 1 2.8 0V15"/><path d="M8.5 11 6.3 9.4a1.3 1.3 0 0 0-1.8 1.8L7 15"/><path d="M6 15h12l1.5 7h-15z"/>',
    bracelet: '<ellipse cx="12" cy="12" rx="8.5" ry="4.5"/><ellipse cx="12" cy="12" rx="5.5" ry="2.4"/><circle class="solid" cx="12" cy="16.5" r="1.1"/>',
    pants: '<path d="M6 3h12l1 18h-5.2L12 10.5 10.2 21H5z"/><path d="M6 6h12"/><path d="M12 6v4.5"/>',
    skirt: '<path d="M8 4h8l4.5 16h-17z"/><path d="M8 7h8"/><path d="M10 7 8.5 20M14 7l1.5 13"/>',
    dress: '<path d="M9.2 3 10 7.2 8 11 4 21h16l-4-10-2-3.8.8-4.2"/><path d="M8 11h8"/><path d="M10 3c.5 1.2 3.5 1.2 4 0"/>',
    chaps: '<path d="M5 3h5l-.5 18H4.5z"/><path d="M14 3h5l.5 18h-5z"/><path d="M5 3h14"/><path d="M4.6 8H3M4.5 12H3M4.5 16H3M19.4 8H21M19.5 12H21M19.5 16H21"/>',
    boot: '<path d="M7 3h6v10l5.6 2.7c1.6.8 2.4 2 2.4 3.3V21H5l1-6z"/><path d="M5.3 18.5h15.7"/><path d="M7 6h6"/>',
    tuck: '<path d="M8 13v8"/><path d="M8 13h5l5.6 2.7c1.6.8 2.4 2 2.4 3.3V21H5l1-4.5z"/><path d="M10.5 2v8m-3-3 3 3 3-3"/>',
    spur: '<circle cx="16" cy="14" r="3"/><path d="M16 8.5V11M16 17v2.5M10.5 14H13M19 14h2.5M12.1 10.1l1.8 1.8M18.1 16.1l1.8 1.8M19.9 10.1l-1.8 1.8M13.9 16.1l-1.8 1.8"/><path d="M2.5 11.5 13 14"/>',
    spats: '<path d="M7 3h6v10l5.6 2.7c1.6.8 2.4 2 2.4 3.3V21H5l1-6z"/><path class="solid" d="M6.6 10h6.8v4.8l3 1.4H6.2z" opacity=".4"/><path d="M6.6 10h6.8"/>',
    gunbelt: '<path d="M2.5 8.5h19v4h-19z"/><rect x="10" y="7.5" width="4" height="6" rx=".8"/><path d="M15.5 12.5 16.5 21h3.5l1-8.5"/><path d="M4.5 8.5v4M6.5 8.5v4M8.5 8.5v4"/>',
    belt: '<path d="M2 10h20v4H2z"/><rect x="8.5" y="8.5" width="6" height="7" rx="1.2"/><path d="M11.5 12H16"/>',
    buckle: '<rect x="4.5" y="6.5" width="15" height="11" rx="2.5"/><rect x="8" y="10" width="8" height="4" rx="1"/><path d="M12 10v4"/>',
    holster: '<path d="M8 3h6.5l1 4.5-1 13.5H9.5L8 7.5z"/><path d="M14.5 7.5h3.5"/><circle class="solid" cx="11.5" cy="10" r=".8"/>',
    satchel: '<path d="M4 9.5h16V20H4z"/><path d="M4 9.5c.5 3.6 15.5 3.6 16 0"/><circle class="solid" cx="12" cy="12.6" r="1"/><path d="M7 9.5C7 4 17 4 17 9.5"/>',
    bandolier: '<path d="M5 3l14 18"/><path d="M9.6 3l12 15.5"/><path d="M8.4 7.4l2.3-1.8M10.9 10.6l2.3-1.8M13.4 13.8l2.3-1.8M15.9 17l2.3-1.8"/>',
    pouch: '<rect x="6" y="8" width="12" height="12" rx="2.5"/><path d="M6 12h12"/><path d="M10 8V5h4v3"/><circle class="solid" cx="12" cy="14.5" r=".9"/>',
    gem: '<path d="M7 4h10l4 5-9 11L3 9z"/><path d="M3 9h18M9.5 4 8 9l4 11 4-11-1.5-5"/>',
    undress: '<path d="M8.5 3 3 6l2.2 4.4L7.5 9.3V21h9V9.3l2.3 1.1L21 6l-5.5-3c-.6 1.6-1.9 2.6-3.5 2.6S9.1 4.6 8.5 3z"/><path d="M4 21 20 4"/>',
    hanger: '<path d="M10 6.2a2 2 0 1 1 3.4 1.4c-.8.7-1.4 1.1-1.4 2.2"/><path d="M12 9.8 2.8 16.6c-.9.7-.4 2.1.8 2.1h16.8c1.2 0 1.7-1.4.8-2.1z"/>',
};

// stack of open wheels: { title, items, path }
let stack = [];
let active = -1;
let closeKey = 'K';
let busy = false;

function post(name, body) {
    return fetch(`https://${resourceName}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(body || {}),
    }).then((response) => response.json()).catch(() => ({ ok: false }));
}

function polar(radius, deg) {
    const rad = (deg * Math.PI) / 180;
    return [radius * Math.cos(rad), radius * Math.sin(rad)];
}

function f(n) {
    return n.toFixed(2);
}

function slicePath(startDeg, endDeg) {
    const [ox0, oy0] = polar(OUTER, startDeg);
    const [ox1, oy1] = polar(OUTER, endDeg);
    const [ix1, iy1] = polar(INNER, endDeg);
    const [ix0, iy0] = polar(INNER, startDeg);
    const large = endDeg - startDeg > 180 ? 1 : 0;
    return `M ${f(ox0)} ${f(oy0)} A ${OUTER} ${OUTER} 0 ${large} 1 ${f(ox1)} ${f(oy1)} `
        + `L ${f(ix1)} ${f(iy1)} A ${INNER} ${INNER} 0 ${large} 0 ${f(ix0)} ${f(iy0)} Z`;
}

function current() {
    return stack[stack.length - 1];
}

function render() {
    const level = current();
    const items = level.items;
    const count = items.length;
    const step = 360 / count;
    const iconScale = ICON_SIZE / 24;
    const iconRadius = (OUTER + INNER) / 2 + 4;

    let svg = '';

    items.forEach((item, index) => {
        const mid = -90 + index * step;
        const start = mid - step / 2 + GAP_DEG / 2;
        const end = mid + step / 2 - GAP_DEG / 2;
        const [ix, iy] = polar(iconRadius, mid);
        const classes = ['slice-group'];
        if (item.danger) classes.push('danger');

        let more = '';
        if (item.hasItems) {
            for (let dot = -1; dot <= 1; dot++) {
                const [dx, dy] = polar(OUTER - 16, mid + dot * 3.2);
                more += `<circle class="more" cx="${f(dx)}" cy="${f(dy)}" r="2.2"/>`;
            }
        }

        svg += `<g class="${classes.join(' ')}" style="--i:${index}" data-index="${index}">`
            + `<path class="slice" d="${slicePath(start, end)}"/>`
            + `<g transform="translate(${f(ix)} ${f(iy)})"><g class="icon">`
            + `<g transform="translate(${-ICON_SIZE / 2} ${-ICON_SIZE / 2}) scale(${iconScale})">${ICONS[item.icon] || ICONS.shirt}</g>`
            + '</g></g>'
            + more
            + '</g>';
    });

    ring.innerHTML = svg;

    centerEyebrow.textContent = stack.length > 1 ? level.title : 'ตู้เสื้อผ้า';
    centerHint.textContent = stack.length > 1 ? 'คลิกขวา · กลับ' : 'Esc · ปิด';
    setActive(-1);
}

function groups() {
    return ring.querySelectorAll('.slice-group');
}

function setActive(index) {
    active = index;
    groups().forEach((el, i) => el.classList.toggle('active', i === index));

    const item = index >= 0 ? current().items[index] : null;
    centerLabel.classList.toggle('danger', Boolean(item && item.danger));
    if (item) {
        centerLabel.textContent = item.label;
    } else {
        centerLabel.textContent = stack.length > 1 ? 'กลับ' : 'ปิด';
    }
}

function indexFromPointer(event) {
    const rect = wheel.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const scale = rect.width / VIEW;
    if (Math.hypot(dx, dy) < INNER * scale) {
        return -1;
    }
    const count = current().items.length;
    const step = 360 / count;
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    return ((Math.round(deg / step) % count) + count) % count;
}

function flash(index) {
    const el = groups()[index];
    if (!el) return;
    el.classList.remove('flash');
    void el.getBoundingClientRect();
    el.classList.add('flash');
}

function setBusy(value) {
    busy = value;
    wheel.classList.toggle('busy', busy);
}

async function choose(index) {
    const level = current();
    const item = level.items[index];
    if (!item || busy) return;

    if (item.hasItems) {
        stack.push({ title: item.label, items: item.items, path: [...level.path, index + 1] });
        render();
        return;
    }

    flash(index);
    // lua tables start at 1
    await post('select', { path: [...level.path, index + 1] });
}

function back() {
    if (busy) return;
    if (stack.length > 1) {
        stack.pop();
        render();
    } else {
        close();
    }
}

function close() {
    post('close');
}

function hide() {
    wheel.classList.add('hidden');
    backdrop.classList.add('hidden');
    stack = [];
    active = -1;
}

window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || typeof data !== 'object') return;

    if (data.action === 'open' && Array.isArray(data.items) && data.items.length > 0) {
        closeKey = typeof data.closeKey === 'string' ? data.closeKey.toUpperCase() : 'K';
        stack = [{ title: 'ตู้เสื้อผ้า', items: data.items, path: [] }];
        setBusy(data.busy === true);
        wheel.classList.remove('hidden');
        backdrop.classList.remove('hidden');
        render();
    } else if (data.action === 'close') {
        hide();
    } else if (data.action === 'busy') {
        setBusy(data.busy === true);
    }
});

document.addEventListener('mousemove', (event) => {
    if (!stack.length) return;
    const index = indexFromPointer(event);
    if (index !== active) setActive(index);
});

document.addEventListener('mousedown', (event) => {
    if (!stack.length) return;
    if (event.button === 2) {
        back();
        return;
    }
    if (event.button !== 0) return;
    const index = indexFromPointer(event);
    if (index < 0) {
        back();
    } else {
        choose(index);
    }
});

document.addEventListener('contextmenu', (event) => event.preventDefault());

document.addEventListener('keydown', (event) => {
    if (!stack.length) return;
    if (event.key === 'Escape' && busy) {
        close();
    } else if (event.key === 'Escape' || event.key === 'Backspace') {
        back();
    } else if (event.key.toUpperCase() === closeKey) {
        close();
    }
});
