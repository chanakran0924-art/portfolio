const tellerScreen = document.getElementById('teller');
const tarotScreen = document.getElementById('tarot');
const tabsBox = document.getElementById('tabs');
const dreamPane = document.getElementById('dreamPane');
const tarotPane = document.getElementById('tarotPane');
const tarotStatus = document.getElementById('tarotStatus');
const dreamScreen = document.getElementById('dream');
const noteScreen = document.getElementById('note');
const form = document.getElementById('tellerForm');
const toInput = document.getElementById('to');
const messageInput = document.getElementById('message');
const count = document.getElementById('count');
const tiersBox = document.getElementById('tiers');
const signRow = document.getElementById('signRow');
const signInput = document.getElementById('sign');
const castBtn = document.getElementById('cast');
const resourceName = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'b_dream';

let teller = { teller: 0, tiers: [], money: 0, maxLength: 300 };
let selectedTier = null;
let dreamTimers = [];
// 'dream' | 'tarot' แท็บที่เลือกอยู่ในหน้าหมอดู
let currentTab = 'dream';

function post(name, body) {
    return fetch(`https://${resourceName}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(body || {}),
    }).catch(() => {});
}

// นับเป็นตัวอักษร (สระ/วรรณยุกต์ไทยนับแยก) ให้ตรงกับ utf8.len ฝั่งเซิร์ฟเวอร์
function length(text) {
    return [...text].length;
}

function hideAll() {
    tellerScreen.classList.add('hidden');
    tarotScreen.classList.add('hidden');
    noteScreen.classList.add('hidden');
    dreamScreen.classList.add('hidden');
    dreamScreen.classList.remove('ending');
    dreamTimers.forEach(clearTimeout);
    dreamTimers = [];
}

// ============ หมอดู ============

function waitText(seconds) {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.ceil((seconds % 3600) / 60);
    return hours > 0 ? `${hours} ชม. ${minutes} นาที` : `${minutes} นาที`;
}

function updateForm() {
    if (currentTab === 'tarot') {
        const tarot = teller.tarot;
        castBtn.textContent = `จ่าย $${tarot.price} เปิดไพ่`;
        castBtn.disabled = tarot.readyIn > 0 || teller.money < tarot.price;
        return;
    }

    const used = length(messageInput.value.trim());
    count.textContent = `${used} / ${teller.maxLength}`;
    count.classList.toggle('over', used > teller.maxLength);

    signRow.classList.toggle('hidden', !(selectedTier && selectedTier.canSign));
    const price = selectedTier ? selectedTier.price : 0;
    castBtn.textContent = `จ่าย $${price} เริ่มพิธี`;
    castBtn.disabled = !selectedTier || used === 0 || used > teller.maxLength
        || toInput.value.trim() === '' || teller.money < price;
}

function selectTier(tier) {
    selectedTier = tier;
    for (const button of tiersBox.children) {
        button.classList.toggle('active', button.dataset.id === tier.id);
    }
    updateForm();
}

function setTab(tab) {
    currentTab = tab;
    for (const button of tabsBox.children) {
        button.classList.toggle('active', button.dataset.tab === tab);
    }
    dreamPane.classList.toggle('hidden', tab !== 'dream');
    tarotPane.classList.toggle('hidden', tab !== 'tarot');
    document.getElementById('tellerTitle').textContent = tab === 'tarot' ? 'ไพ่ทำนายแห่งมาดาม' : 'ส่งข้อความผ่านความฝัน';
    updateForm();
}

for (const button of tabsBox.children) {
    button.addEventListener('click', () => setTab(button.dataset.tab));
}

function openTeller(data) {
    hideAll();
    teller = data;
    // ปิดระบบส่งความฝันไว้ เหลือแค่ไพ่ ไม่ต้องมีแท็บ
    const dreamEnabled = data.dream !== false;
    tabsBox.classList.toggle('hidden', !(dreamEnabled && data.tarot));
    if (data.tarot) {
        tarotStatus.textContent = data.tarot.readyIn > 0
            ? `ไพ่จะพร้อมเปิดให้เจ้าอีกครั้งใน ${waitText(data.tarot.readyIn)}`
            : 'ไพ่พร้อมแล้ว... นั่งลงสิ';
    }
    currentTab = 'dream';
    toInput.value = '';
    messageInput.value = '';
    signInput.checked = false;
    document.getElementById('money').textContent = `เงินของคุณ $${Number(data.money || 0).toFixed(2)}`;

    tiersBox.replaceChildren();
    for (const tier of data.tiers || []) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'tier';
        button.dataset.id = tier.id;
        const title = document.createElement('b');
        title.textContent = tier.label;
        const price = document.createElement('em');
        price.textContent = `$${tier.price}`;
        title.appendChild(price);
        const desc = document.createElement('p');
        desc.textContent = tier.desc || '';
        button.append(title, desc);
        button.addEventListener('click', () => selectTier(tier));
        tiersBox.appendChild(button);
    }

    tellerScreen.classList.remove('hidden');
    if (data.tiers && data.tiers.length) {
        selectTier(data.tiers[0]);
    }
    if (dreamEnabled) {
        setTab('dream');
        toInput.focus();
    } else {
        setTab('tarot');
    }
}

// ============ ไพ่ทาโรต์ ============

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

function svgUse(id, viewBox) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', viewBox);
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#${id}`);
    svg.appendChild(use);
    return svg;
}

function openTarot(data) {
    hideAll();
    const table = document.getElementById('tarotTable');
    table.replaceChildren();

    for (const card of data.cards || []) {
        const slot = el('div', 'slot');
        slot.appendChild(el('div', 'slot-label', card.position));

        const cardBox = el('div', 'card');
        const inner = el('div', 'card-inner');
        const back = el('div', 'face back');
        back.appendChild(svgUse('back-sigil', '0 0 100 100'));
        const front = el('div', 'face front');
        front.append(
            el('div', 'numeral', card.numeral),
            svgUse(`icon-${card.icon}`, '0 0 100 120'),
            el('div', 'card-name', card.name),
            el('div', 'card-en', card.en),
        );
        inner.append(back, front);
        cardBox.appendChild(inner);
        cardBox.addEventListener('click', () => {
            cardBox.classList.add('flipped');
            slot.classList.add('revealed');
        });

        slot.append(cardBox, el('div', 'prophecy', `"${card.text}"`));
        table.appendChild(slot);
    }

    tarotScreen.classList.remove('hidden');
}

form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (castBtn.disabled) {
        return;
    }
    // กันกดซ้ำ ถ้าเซิร์ฟเวอร์ปฏิเสธ (หาชื่อไม่เจอ ฯลฯ) ปุ่มจะกลับมากดได้
    castBtn.disabled = true;
    setTimeout(updateForm, 1500);
    if (currentTab === 'tarot') {
        post('tarot', { teller: teller.teller });
        return;
    }
    post('send', {
        teller: teller.teller,
        to: toInput.value.trim(),
        message: messageInput.value.trim(),
        tier: selectedTier.id,
        sign: signInput.checked,
    });
});

toInput.addEventListener('input', updateForm);
messageInput.addEventListener('input', updateForm);

// ============ ความฝัน ============

function playDream(data) {
    hideAll();
    const voice = document.getElementById('voice');
    const lines = document.getElementById('dreamLines');
    voice.textContent = `— ${data.from} —`;
    lines.replaceChildren();

    // ค่อยๆ ปรากฏทีละท่อน หน่วงตามจำนวนตัวอักษรของท่อนก่อนหน้า
    const letterMs = data.letterMs || 55;
    let delay = 1800;
    for (const segment of data.segments || []) {
        const span = document.createElement('span');
        span.textContent = segment.t;
        if (segment.f) {
            span.className = 'faded';
        }
        span.style.animationDelay = `${delay}ms`;
        lines.appendChild(span);
        delay += length(segment.t) * letterMs;
    }

    dreamScreen.classList.remove('hidden');
    const endAt = delay + 1400 + (data.holdMs || 6000);
    dreamTimers.push(setTimeout(() => dreamScreen.classList.add('ending'), endAt));
    dreamTimers.push(setTimeout(() => post('dreamDone'), endAt + 2000));
}

// ============ บันทึกความฝัน ============

function openNote(data) {
    hideAll();
    document.getElementById('noteDate').textContent = data.dreamtAt ? `ฝันเมื่อ ${data.dreamtAt}` : '';
    document.getElementById('noteText').textContent = data.text || '';
    document.getElementById('noteFrom').textContent = data.from || '';
    noteScreen.classList.remove('hidden');
}

// ============ ทั่วไป ============

window.addEventListener('message', (event) => {
    const { action, data } = event.data || {};
    if (action === 'teller') {
        openTeller(data || {});
    } else if (action === 'tarot') {
        openTarot(data || {});
    } else if (action === 'dream') {
        playDream(data || {});
    } else if (action === 'note') {
        openNote(data || {});
    } else if (action === 'close') {
        hideAll();
    }
});

for (const button of document.querySelectorAll('[data-close]')) {
    button.addEventListener('click', () => {
        post('close');
        hideAll();
    });
}

document.addEventListener('keydown', (event) => {
    // ระหว่างฝันปิดเองไม่ได้
    if (event.key === 'Escape' && dreamScreen.classList.contains('hidden')) {
        post('close');
        hideAll();
    }
});
