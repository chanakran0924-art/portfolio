const box = document.getElementById('quest');
const count = document.getElementById('quest-count');
const title = document.getElementById('quest-title');
const step = document.getElementById('quest-step');
const items = document.getElementById('quest-items');
const dist = document.getElementById('quest-dist');
const wait = document.getElementById('quest-wait');
const bar = document.getElementById('quest-bar');

let lastKey = '';
let waitEnd = 0;
let waitTimer = null;
let hiddenByGame = false;
let hasQuest = false;

function refreshVisible() {
    box.classList.toggle('visible', hasQuest && !hiddenByGame);
}

// นับถอยหลังในหน้าเว็บเอง Lua ส่งมาแค่ตอนขั้นตอนเปลี่ยน
function drawWait() {
    const left = Math.max(0, Math.ceil((waitEnd - Date.now()) / 1000));
    if (left <= 0) {
        wait.textContent = '';
        clearInterval(waitTimer);
        waitTimer = null;
        return;
    }
    const s = left % 60;
    wait.textContent = `คุยได้ในอีก ${Math.floor(left / 60)}:${s < 10 ? '0' : ''}${s}`;
}

function setWait(seconds) {
    clearInterval(waitTimer);
    waitTimer = null;
    waitEnd = Date.now() + seconds * 1000;
    if (seconds > 0) {
        waitTimer = setInterval(drawWait, 1000);
    }
    drawWait();
}

function setQuest(q) {
    hasQuest = Boolean(q);
    if (!q) {
        lastKey = '';
        setWait(0);
        refreshVisible();
        return;
    }

    title.textContent = q.title || '';
    step.textContent = q.text || '';
    count.textContent = q.total ? `${Math.min(q.step, q.total)}/${q.total}` : '';
    bar.style.width = `${q.total ? Math.min(100, ((q.step - 1) / q.total) * 100) : 0}%`;

    items.textContent = '';
    (q.items || []).forEach((item) => {
        const li = document.createElement('li');
        const name = document.createElement('span');
        const amount = document.createElement('b');
        name.textContent = item.label;
        amount.textContent = `x${item.count}`;
        li.append(name, amount);
        items.appendChild(li);
    });
    items.classList.toggle('visible', (q.items || []).length > 0);

    setWait(Number(q.wait) || 0);

    // ขั้นตอนเปลี่ยน (ไม่ใช่ครั้งแรกที่ขึ้น) ให้กรอบกะพริบ
    const key = `${q.tier}:${q.step}`;
    if (lastKey && lastKey !== key) {
        box.classList.remove('flash');
        void box.offsetWidth;
        box.classList.add('flash');
    }
    lastKey = key;
    refreshVisible();
}

function setDistance(meters) {
    if (typeof meters !== 'number' || meters < 0) {
        dist.textContent = '';
        return;
    }
    dist.textContent = meters >= 1000
        ? `ห่าง ${(meters / 1000).toFixed(1)} กม.`
        : `ห่าง ${Math.round(meters)} ม.`;
}

window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data) {
        return;
    }
    if (data.action === 'quest') {
        setQuest(data.quest);
    } else if (data.action === 'questDistance') {
        setDistance(data.meters);
        hiddenByGame = Boolean(data.hidden);
        refreshVisible();
    }
});
