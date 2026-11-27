const root = document.getElementById('root');
const stage = document.getElementById('stage');
const membersList = document.getElementById('members');
const candidatesList = document.getElementById('candidates');
const memberSummary = document.getElementById('memberSummary');
const resourceName = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'b_tamin';

let data = { members: [], candidates: [], maxHearts: 6 };
let hideTimer;
let refreshTimer;

function post(name, body) {
    return fetch(`https://${resourceName}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(body || {}),
    }).catch(() => {});
}

function fitToScreen() {
    const scale = Math.min(1, window.innerWidth / 1100, window.innerHeight / 760);
    stage.style.setProperty('--scale', scale.toFixed(3));
}

function agoText(seconds) {
    if (seconds == null) {
        return 'ยังไม่เคยปรากฏตัว';
    }
    const hours = Math.floor(seconds / 3600);
    if (hours < 1) {
        return 'ออฟไลน์ · ไม่ถึง 1 ชม. ที่แล้ว';
    }
    if (hours < 24) {
        return `ออฟไลน์ · ${hours} ชม. ที่แล้ว`;
    }
    return `ออฟไลน์ · ${hours} ชม. ที่แล้ว (${Math.floor(hours / 24)} วัน)`;
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) {
        node.className = className;
    }
    if (text != null) {
        node.textContent = text;
    }
    return node;
}

const HEART_PATH = 'M12 21s-7.5-4.6-10-9.3C0.3 8.2 2.2 4 6 4c2.2 0 3.6 1.2 4.5 2.5h3C14.4 5.2 15.8 4 18 4c3.8 0 5.7 4.2 4 7.7C19.5 16.4 12 21 12 21z';

function hearts(lost, max) {
    const wrap = el('div', 'hearts');
    wrap.title = `หัวใจคงเหลือ ${max - lost} จาก ${max}`;
    for (let i = 0; i < max; i++) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', HEART_PATH);
        path.setAttribute('class', i < max - lost ? 'full' : 'lost');
        svg.appendChild(path);
        wrap.appendChild(svg);
    }
    return wrap;
}

function renderMembers() {
    membersList.replaceChildren();
    const online = data.members.filter((m) => m.online).length;
    memberSummary.textContent = `สาวกแห่งหมอก ${data.members.length} ตน · ตื่นอยู่ ${online} ตน`;

    if (data.members.length === 0) {
        membersList.appendChild(el('li', 'empty', 'ยังไม่มีชื่อใดถูกจารึก...'));
        return;
    }

    for (const member of data.members) {
        const row = el('li', `row member${member.online ? ' online' : ''}`);
        row.appendChild(el('span', 'mark'));

        const info = el('div');
        info.appendChild(el('div', 'name', member.name));
        info.appendChild(el('div', 'meta', member.online
            ? `ออนไลน์ · ID ${member.serverId}`
            : agoText(member.lastSeenAgo)));
        row.appendChild(info);

        row.appendChild(hearts(member.heartsLost, data.maxHearts));

        // กดสองครั้งเพื่อยืนยัน กันกดพลาด
        const button = el('button', null, 'ลบชื่อ');
        let confirmTimer;
        button.addEventListener('click', () => {
            if (!button.classList.contains('confirm')) {
                button.classList.add('confirm');
                button.textContent = 'แน่ใจ?';
                confirmTimer = setTimeout(() => {
                    button.classList.remove('confirm');
                    button.textContent = 'ลบชื่อ';
                }, 3000);
                return;
            }
            clearTimeout(confirmTimer);
            button.disabled = true;
            row.classList.add('removing');
            post('remove', { charId: member.charId });
        });
        row.appendChild(button);
        membersList.appendChild(row);
    }
}

function renderCandidates() {
    candidatesList.replaceChildren();
    if (data.candidates.length === 0) {
        candidatesList.appendChild(el('li', 'empty', 'ไม่มีวิญญาณใดอยู่ใกล้พอให้จารึก... พาเขามายืนต่อหน้าคุณ'));
        return;
    }

    for (const candidate of data.candidates) {
        const row = el('li', 'row candidate');
        const info = el('div');
        info.appendChild(el('div', 'name', candidate.name));
        info.appendChild(el('div', 'meta', `ID ${candidate.serverId} · ห่าง ${candidate.distance} ม.`));
        row.appendChild(info);

        const button = el('button', null, 'จารึกชื่อ');
        button.addEventListener('click', () => {
            button.disabled = true;
            button.textContent = 'กำลังจารึก...';
            post('add', { serverId: candidate.serverId });
        });
        row.appendChild(button);
        candidatesList.appendChild(row);
    }
}

// table ว่างจาก Lua อาจมาเป็น {} แทน []
function asArray(value) {
    if (Array.isArray(value)) {
        return value;
    }
    return value ? Object.values(value) : [];
}

function setData(newData) {
    if (!newData) {
        return;
    }
    data = {
        members: asArray(newData.members),
        candidates: asArray(newData.candidates),
        maxHearts: newData.maxHearts || 6,
    };
}

function render() {
    renderMembers();
    renderCandidates();
}

function openBook(newData) {
    setData(newData);
    render();
    fitToScreen();
    clearTimeout(hideTimer);
    root.classList.remove('hidden');
    // รอให้ display เปลี่ยนก่อน ไม่งั้นท่าเปิดปกจะไม่เล่น
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('open')));

    // อัปเดตคนที่ยืนอยู่ใกล้และสถานะออนไลน์ระหว่างเปิดอ่าน
    clearInterval(refreshTimer);
    refreshTimer = setInterval(() => post('refresh'), 5000);
}

function closeBook() {
    clearInterval(refreshTimer);
    root.classList.remove('open');
    hideTimer = setTimeout(() => root.classList.add('hidden'), 1300);
}

// แผงหัวใจของทมิฬ ขึ้น 6 วินาทีแล้วจางหาย
const heartsPanel = document.getElementById('hearts-panel');
let heartsTimer;

function showHeartsPanel(info, text) {
    const max = info.maxHearts || 0;
    const left = Math.max(0, Math.min(max, info.heartsLeft || 0));
    document.getElementById('hearts-title').textContent = text.Title || '';
    document.getElementById('hearts-row').replaceChildren(hearts(max - left, max));
    document.getElementById('hearts-night').textContent = (text.NightHealth || '%d')
        .replace('%d', info.nightHealth || 0);

    const souls = document.getElementById('hearts-souls');
    if (!info.soulsPerHeart) {
        souls.textContent = '';
    } else if (left >= max) {
        souls.textContent = text.SoulsFull || '';
    } else {
        souls.textContent = (text.Souls || '%d/%d')
            .replace('%d', info.souls || 0)
            .replace('%d', info.soulsPerHeart);
    }

    heartsPanel.classList.add('show');
    clearTimeout(heartsTimer);
    heartsTimer = setTimeout(() => heartsPanel.classList.remove('show'), 6000);
}

window.addEventListener('message', (event) => {
    const message = event.data || {};
    if (message.action === 'open') {
        openBook(message.data);
    } else if (message.action === 'data') {
        setData(message.data);
        render();
    } else if (message.action === 'close') {
        closeBook();
    } else if (message.action === 'blind') {
        document.getElementById('blind').style.opacity = message.darkness || 0;
    } else if (message.action === 'hearts') {
        showHeartsPanel(message.data || {}, message.text || {});
    } else if (message.action === 'hud') {
        const line = document.querySelector(`.hud-line[data-slot="${message.slot}"]`);
        if (line) {
            if (message.text) {
                line.textContent = message.text;
            }
            line.classList.toggle('show', Boolean(message.text));
        }
    }
});

window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && root.classList.contains('open')) {
        closeBook();
        post('close');
    }
});

window.addEventListener('resize', fitToScreen);
