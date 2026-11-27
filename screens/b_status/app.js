const panel = document.getElementById('status');
const dot = document.getElementById('status-dot');
const label = document.getElementById('status-label');
const zone = document.getElementById('status-zone');

// กล่องนับถอยหลัง (บาดเจ็บ / จำคุก) นับในหน้าเว็บเอง Lua ส่งมาแค่ตอนเริ่ม/ปรับเวลา/หาย
function countdown(boxId, timeId, barId) {
    const box = document.getElementById(boxId);
    const time = document.getElementById(timeId);
    const bar = document.getElementById(barId);
    let end = 0;
    let total = 1;
    let timer = null;

    function draw() {
        const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
        if (left <= 0) {
            box.classList.remove('visible');
            clearInterval(timer);
            timer = null;
            return;
        }
        const h = Math.floor(left / 3600);
        const m = Math.floor((left % 3600) / 60);
        const s = left % 60;
        const mm = h > 0 && m < 10 ? `0${m}` : `${m}`;
        time.textContent = `${h > 0 ? `${h}:` : ''}${mm}:${s < 10 ? '0' : ''}${s}`;
        bar.style.width = `${Math.min(100, (left / total) * 100)}%`;
    }

    return function set(seconds, fullSeconds) {
        end = Date.now() + seconds * 1000;
        total = Math.max(fullSeconds || seconds, 1);
        clearInterval(timer);
        timer = null;
        if (seconds > 0) {
            box.classList.add('visible');
            timer = setInterval(draw, 1000);
        }
        draw();
    };
}

const setInjury = countdown('injury', 'injury-time', 'injury-bar');
const setJail = countdown('jail', 'jail-time', 'jail-bar');
const setFoodBuff = countdown('foodbuff', 'foodbuff-time', 'foodbuff-bar');

window.addEventListener('message', (event) => {
    const data = event.data;
    if (data && data.action === 'injury') {
        setInjury(Number(data.seconds) || 0, Number(data.total) || 0);
        return;
    }
    if (data && data.action === 'jail') {
        setJail(Number(data.seconds) || 0, Number(data.total) || 0);
        return;
    }
    if (data && data.action === 'foodbuff') {
        const percent = Number(data.percent) || 0;
        document.getElementById('foodbuff-label').textContent = percent > 0 ? `หิวช้าลง ${percent}%` : 'หิวช้าลง';
        setFoodBuff(Number(data.seconds) || 0, Number(data.total) || 0);
        return;
    }
    if (data && data.action === 'wound') {
        const count = Number(data.count) || 0;
        document.getElementById('wound-info').textContent = count > 0 ? `${count} จุด` : '';
        document.getElementById('wound').classList.toggle('visible', count > 0);
        return;
    }
    if (data && data.action === 'wanted') {
        const count = Number(data.count) || 0;
        const reward = Number(data.reward) || 0;
        document.getElementById('wanted-info').textContent =
            count > 0 ? `${count > 1 ? `${count} ใบ · ` : ''}ค่าหัว $${reward}` : '';
        document.getElementById('wanted').classList.toggle('visible', count > 0);
        return;
    }
    if (!data || data.action !== 'status') {
        return;
    }

    label.textContent = data.label || '';
    dot.style.setProperty('--dot', data.color || '#7fa65a');
    // คาวบอยทมิฬ: ตัวอักษรเป็นสีแดง ส่วนอื่นเหมือนเดิม
    if (data.textColor) {
        panel.style.setProperty('--text', data.textColor);
    } else {
        panel.style.removeProperty('--text');
    }

    // เก็บข้อความเดิมไว้ระหว่างเลื่อนปิด จะได้ไม่หายวูบ
    if (data.zone) {
        zone.textContent = data.zone;
    }
    zone.classList.toggle('visible', Boolean(data.zone));
    panel.classList.add('visible');
});
