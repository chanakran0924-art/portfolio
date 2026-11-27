const $ = (id) => document.getElementById(id);
const inGame = typeof GetParentResourceName === 'function';
const resource = inGame ? GetParentResourceName() : 'b_noticeboard';
const PALETTE = ['#d8b47a', '#8fb48a', '#7fa3c8', '#c98a6b', '#a99bc9'];

let cfg = null;
let cats = {};         // [id] = { label, color }
let notes = [];
let cards = [];        // [{ node, q }] การ์ดของแท็บปัจจุบัน ค้นหา = ซ่อน/แสดง ไม่สร้างใหม่
let clockOffset = 0;   // เวลา server - เวลาเครื่อง (วินาที)
let tab = 'all';
let viewing = null;
let removeArmed = false;
let sending = false;
let formCategory = null;
let picked = null;     // { name, label, count } ไอเทมที่เลือกแนบในฟอร์ม
let invItems = null;   // ไอเทมในกระเป๋า (null = กำลังโหลด)

function post(name, data = {}) {
    if (!inGame) return previewPost(name, data);
    fetch(`https://${resource}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(data),
    }).catch(() => {});
}

const fmt = (text, ...args) => {
    let i = 0;
    return String(text).replace(/%[sd]/g, () => args[i++]);
};

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
}

const now = () => Date.now() / 1000 + clockOffset;

function dot(id) {
    const node = el('span', 'dot');
    node.style.setProperty('--c', (cats[id] || {}).color || PALETTE[0]);
    return node;
}

function chip(id) {
    const node = el('span', 'chip');
    node.append(dot(id), (cats[id] || {}).label || id);
    return node;
}

// รูปไอเทมจาก vorp_inventory ไม่มีรูป = ซ่อน
function itemImg(name, className) {
    const img = el('img', className);
    img.alt = '';
    img.onerror = () => { img.style.visibility = 'hidden'; };
    img.src = fmt(cfg.imagePath, name);
    return img;
}

function itemRow(item, className) {
    const row = el('div', className);
    row.append(itemImg(item.name, 'item-img'), item.label, el('span', 'qty', `x${item.count}`));
    return row;
}

const isCategory = (id) => id !== 'all' && id !== 'mine';
const inTab = (note, id) => id === 'all' || (id === 'mine' ? note.mine : note.category === id);

function duration(seconds) {
    const t = cfg.text;
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    if (days > 0) return `${days} ${t.days}`;
    if (hours > 0) return `${hours} ${t.hours}`;
    return `${Math.max(1, Math.floor(seconds / 60))} ${t.minutes}`;
}

function ago(created) {
    const diff = now() - created;
    if (diff < 60) return cfg.text.justNow;
    return `${duration(diff)}${cfg.text.ago}`;
}

// ---------------------------------------------------------------- render
function renderTabs() {
    const t = cfg.text;
    const tabs = [{ id: 'all', label: t.all }, ...cfg.categories, { id: 'mine', label: t.mine }];
    const box = $('tabs');
    box.replaceChildren();
    for (const item of tabs) {
        const btn = el('button', 'tab' + (tab === item.id ? ' active' : ''));
        if (isCategory(item.id)) btn.appendChild(dot(item.id));
        btn.append(item.label, el('span', 'count', notes.filter((n) => inTab(n, item.id)).length));
        btn.onclick = () => { tab = item.id; render(); };
        box.appendChild(btn);
    }
    $('countText').textContent = fmt(t.countOf, notes.length, cfg.maxBoard);
}

function applySearch() {
    const q = $('search').value.trim().toLowerCase();
    let shown = 0;
    for (const card of cards) {
        const match = !q || card.q.includes(q);
        card.node.classList.toggle('hidden', !match);
        if (match) shown++;
    }
    $('empty').classList.toggle('hidden', shown > 0);
    $('notes').classList.toggle('hidden', shown === 0);
}

function renderNotes() {
    const box = $('notes');
    box.replaceChildren();
    cards = [];
    notes.filter((n) => inTab(n, tab)).forEach((note, i) => {
        const card = el('article', 'card');
        card.style.animationDelay = Math.min(i, 12) * 18 + 'ms';

        const top = el('div', 'card-top');
        top.appendChild(chip(note.category));
        if (note.mine) top.appendChild(el('span', 'mine-badge', cfg.text.yours));

        const foot = el('div', 'card-foot');
        foot.append(el('span', null, note.author || ago(note.created)), el('span', null, cfg.shared ? note.board : ago(note.created)));

        card.append(top, el('h3', null, note.title), el('div', 'price', note.price));
        if (note.item) card.appendChild(itemRow(note.item, 'item-row'));
        card.append(el('p', 'card-body', note.body), foot);
        card.onclick = () => openViewer(note);
        box.appendChild(card);
        const q = [note.title, note.body, note.price, note.author || '', note.item ? note.item.label : ''];
        cards.push({ node: card, q: q.join(' ').toLowerCase() });
    });
    applySearch();
}

function render() {
    renderTabs();
    renderNotes();
}

// ---------------------------------------------------------------- ประกาศเต็มใบ
function fact(dl, label, value) {
    if (!value) return;
    const dd = el('dd', null, value);
    dl.append(el('dt', null, label), dd);
    return dd;
}

// NUI (CEF) มักไม่ให้ใช้ navigator.clipboard ใช้ execCommand ผ่าน textarea ชั่วคราวก่อน
function copyText(text) {
    const ta = el('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0;user-select:text;';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
    ta.remove();
    if (!ok && navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
}

function copyButton(text) {
    const btn = el('button', 'copy-btn', cfg.text.copy);
    btn.type = 'button';
    btn.onclick = () => {
        copyText(text);
        btn.textContent = cfg.text.copied;
        btn.classList.add('done');
        setTimeout(() => { btn.textContent = cfg.text.copy; btn.classList.remove('done'); }, 1500);
    };
    return btn;
}

function openViewer(note) {
    const t = cfg.text;
    viewing = note;
    removeArmed = false;
    $('vTag').replaceWith(Object.assign(chip(note.category), { id: 'vTag' }));
    $('vMine').textContent = t.yours;
    $('vMine').classList.toggle('hidden', !note.mine);
    $('vTitle').textContent = note.title;
    $('vPrice').textContent = note.price;
    $('vItem').replaceChildren();
    $('vItem').classList.toggle('hidden', !note.item);
    if (note.item) $('vItem').append(...itemRow(note.item, '').childNodes);
    $('vBody').textContent = note.body;

    const facts = $('vFacts');
    facts.replaceChildren();
    const author = fact(facts, t.by, note.author);
    if (author) author.appendChild(copyButton(note.author));
    if (cfg.shared) fact(facts, t.at, note.board);
    fact(facts, t.postedAt, ago(note.created));
    if (note.expires) fact(facts, t.expires, duration(Math.max(0, note.expires - now())));

    $('vInterest').textContent = t.interest;
    $('vInterest').disabled = false;
    $('vInterest').classList.toggle('hidden', !cfg.interest || note.mine);
    $('vRemove').textContent = t.remove;
    $('vRemove').classList.remove('armed');
    $('vRemove').classList.toggle('hidden', !note.canRemove);
    $('vClose').textContent = t.close;
    $('viewer').classList.remove('hidden');
}

function closeViewer() {
    viewing = null;
    $('viewer').classList.add('hidden');
}

$('vInterest').onclick = () => {
    if (!viewing) return;
    post('interest', { id: viewing.id });
    $('vInterest').disabled = true;
    setTimeout(() => { $('vInterest').disabled = false; }, 2000);
};

$('vRemove').onclick = () => {
    if (!viewing) return;
    // กดสองครั้งเพื่อยืนยัน กันลบพลาด
    if (!removeArmed) {
        removeArmed = true;
        $('vRemove').textContent = cfg.text.confirmRemove;
        $('vRemove').classList.add('armed');
        return;
    }
    post('remove', { id: viewing.id });
    closeViewer();
};
$('vClose').onclick = closeViewer;
$('viewer').onclick = (e) => { if (e.target === $('viewer')) closeViewer(); };

// ---------------------------------------------------------------- ฟอร์มติดประกาศ
function renderFormChips() {
    const box = $('fCategory');
    box.replaceChildren();
    for (const cat of cfg.categories) {
        const btn = el('button', cat.id === formCategory ? 'active' : '');
        btn.type = 'button';
        btn.append(dot(cat.id), cat.label);
        btn.onclick = () => { formCategory = cat.id; renderFormChips(); };
        box.appendChild(btn);
    }
}

function openForm() {
    const t = cfg.text;
    $('fHeading').textContent = t.newPost;
    $('lCategory').textContent = t.category;
    $('lTitle').textContent = t.title;
    $('lPrice').textContent = t.price;
    $('lBody').textContent = t.body;
    $('fTitle').maxLength = cfg.limits.title;
    $('fPrice').maxLength = cfg.limits.price;
    $('fBody').maxLength = cfg.limits.body;
    $('fTitle').placeholder = t.titlePh;
    $('fPrice').placeholder = t.pricePh;
    $('fBody').placeholder = t.bodyPh;
    $('fSubmit').textContent = t.submit;
    $('fCancel').textContent = t.cancel;

    const fee = $('fFee');
    fee.replaceChildren();
    if (cfg.fee > 0) {
        const [before, after] = t.fee.split('%s');
        fee.append(before, el('b', null, `${cfg.feeLabel} x${cfg.fee}`), after || '');
    } else {
        fee.append(t.feeFree);
    }
    if (cfg.hours > 0) fee.append(' · ', fmt(t.lifeHours, cfg.hours));

    formCategory = isCategory(tab) ? tab : cfg.categories[0].id;
    renderFormChips();

    $('itemField').classList.toggle('hidden', !cfg.item);
    $('lItem').textContent = t.item;
    $('pickBtn').textContent = t.itemPick;
    $('lCount').textContent = t.itemCount;
    picked = null;
    renderPicked();

    sending = false;
    $('fSubmit').disabled = false;
    updateCount();
    $('form').classList.remove('hidden');
    $('fTitle').focus();
}

function closeForm() {
    $('form').classList.add('hidden');
    closePicker();
}

// ---------------------------------------------------------------- ไอเทมแนบ
function renderPicked() {
    $('picked').classList.toggle('hidden', !picked);
    $('pickBtn').classList.toggle('hidden', !!picked);
    if (!picked) return;
    $('pImg').style.visibility = '';
    $('pImg').onerror = () => { $('pImg').style.visibility = 'hidden'; };
    $('pImg').src = fmt(cfg.imagePath, picked.name);
    $('pName').textContent = picked.label;
    $('pHave').textContent = fmt(cfg.text.itemHave, picked.count);
    $('fItemCount').max = picked.count;
    $('fItemCount').value = 1;
}

function renderInv() {
    const t = cfg.text;
    const grid = $('invGrid');
    grid.replaceChildren();
    const q = $('invSearch').value.trim().toLowerCase();
    const list = (invItems || []).filter((it) => !q || it.label.toLowerCase().includes(q) || it.name.includes(q));
    $('invEmpty').textContent = invItems ? t.itemEmpty : t.itemLoading;
    $('invEmpty').classList.toggle('hidden', list.length > 0);
    for (const item of list) {
        const btn = el('button', 'inv-item');
        btn.type = 'button';
        btn.append(itemImg(item.name), el('span', null, item.label), el('span', 'qty', fmt(t.itemHave, item.count)));
        btn.onclick = () => pickItem(item);
        grid.appendChild(btn);
    }
}

function openPicker() {
    invItems = null;
    $('invSearch').value = '';
    $('invSearch').placeholder = cfg.text.itemSearch;
    $('invClose').textContent = cfg.text.cancel;
    renderInv();
    $('picker').classList.remove('hidden');
    post('inventory');
}

function closePicker() {
    $('picker').classList.add('hidden');
}

function pickItem(item) {
    picked = item;
    if (!$('fTitle').value.trim()) $('fTitle').value = item.label.slice(0, cfg.limits.title);
    closePicker();
    renderPicked();
}

$('pickBtn').onclick = openPicker;
$('pRemove').onclick = () => { picked = null; renderPicked(); };
$('invClose').onclick = closePicker;
$('invSearch').addEventListener('input', renderInv);
$('picker').onclick = (e) => { if (e.target === $('picker')) closePicker(); };
$('fItemCount').addEventListener('change', () => {
    const n = Math.floor(Number($('fItemCount').value) || 1);
    $('fItemCount').value = Math.min(Math.max(n, 1), picked ? picked.count : 1);
});

function updateCount() {
    $('bodyCount').textContent = `${[...$('fBody').value].length} / ${cfg.limits.body}`;
}
$('fBody').addEventListener('input', updateCount);

$('postForm').onsubmit = (e) => {
    e.preventDefault();
    if (sending) return;
    const title = $('fTitle').value.trim();
    const body = $('fBody').value.trim();
    if (!title) return $('fTitle').focus();
    if (!body) return $('fBody').focus();
    sending = true;
    $('fSubmit').disabled = true;
    // ปุ่มล็อกจน server ตอบ postResult (สำเร็จ = ปิดฟอร์ม, ไม่สำเร็จ = ปลดให้แก้แล้วส่งใหม่)
    post('post', {
        title, price: $('fPrice').value.trim(), body, category: formCategory,
        item: picked ? picked.name : null,
        itemCount: picked ? Math.floor(Number($('fItemCount').value) || 1) : null,
    });
};
$('fCancel').onclick = closeForm;

// ---------------------------------------------------------------- บอร์ด
function openBoard(data) {
    cfg = data;
    cats = {};
    cfg.categories.forEach((c, i) => { cats[c.id] = { label: c.label, color: c.color || PALETTE[i % PALETTE.length] }; });
    const t = cfg.text;
    tab = 'all';
    notes = [];
    $('boardName').textContent = data.board;
    $('heading').textContent = t.heading;
    $('search').value = '';
    $('search').placeholder = t.search;
    $('newText').textContent = t.newPost;
    $('emptyText').textContent = t.empty;
    closeViewer();
    closeForm();
    render();
    $('root').classList.remove('hidden');
}

function hideAll() {
    $('root').classList.add('hidden');
    closeViewer();
    closeForm();
}

function closeBoard() {
    hideAll();
    post('close');
}

$('newBtn').onclick = openForm;
$('closeBtn').onclick = closeBoard;
$('search').addEventListener('input', applySearch);

document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || $('root').classList.contains('hidden')) return;
    if (!$('picker').classList.contains('hidden')) return closePicker();
    if (!$('form').classList.contains('hidden')) return closeForm();
    if (!$('viewer').classList.contains('hidden')) return closeViewer();
    closeBoard();
});

window.addEventListener('message', (e) => {
    const msg = e.data || {};
    if (msg.action === 'open') openBoard(msg.data);
    else if (msg.action === 'close') hideAll();
    else if (msg.action === 'list' && cfg) {
        notes = Array.isArray(msg.payload) ? msg.payload : [];
        clockOffset = msg.now - Date.now() / 1000;
        render();
    } else if (msg.action === 'postResult') {
        sending = false;
        $('fSubmit').disabled = false;
        if (msg.payload) {
            $('postForm').reset();
            picked = null;
            closeForm();
        }
    } else if (msg.action === 'inventory') {
        invItems = Array.isArray(msg.payload) ? msg.payload : [];
        renderInv();
    }
});

// ---------------------------------------------------------------- ดูตัวอย่างในเบราว์เซอร์ (เปิด web/index.html ตรงๆ)
function previewPost(name, data) {
    console.log('[nui]', name, data);
    const reply = (msg) => setTimeout(() => window.postMessage(msg, '*'), 300);
    if (name === 'inventory') {
        reply({ action: 'inventory', payload: [
            { name: 'pelt_deer', label: 'หนังกวาง', count: 20 },
            { name: 'iron', label: 'แร่เหล็ก', count: 54 },
            { name: 'consumable_herb_ginseng', label: 'โสม', count: 7 },
            { name: 'apple', label: 'แอปเปิล', count: 12 },
        ] });
    } else if (name === 'post') {
        reply({ action: 'postResult', payload: false });
    }
}

if (!inGame) {
    document.body.style.background = 'linear-gradient(135deg, #3a3a3a, #121212)';
    const t0 = Math.floor(Date.now() / 1000);
    openBoard({
        board: 'Armadillo', shared: true, fee: 100, feeLabel: 'เงิน', hours: 24, maxBoard: 100, interest: true,
        item: true, imagePath: 'nui://vorp_inventory/html/img/items/%s.png',
        limits: { title: 40, price: 30, body: 300 },
        categories: [{ id: 'sell', label: 'ขาย' }, { id: 'buy', label: 'รับซื้อ' }, { id: 'service', label: 'บริการ' }, { id: 'other', label: 'อื่นๆ' }],
        text: {
            heading: 'บอร์ดประกาศ', all: 'ทั้งหมด', newPost: 'ติดประกาศ', mine: 'ของฉัน', yours: 'ของคุณ', empty: 'ยังไม่มีประกาศ', search: 'ค้นหาประกาศ',
            countOf: '%d / %d ประกาศ', title: 'หัวข้อ', titlePh: 'เช่น ขายหนังกวาง', price: 'ราคา', pricePh: 'เช่น $10 / ชิ้น, ต่อรองได้',
            body: 'รายละเอียด', bodyPh: 'ของที่ขาย จำนวน ติดต่อที่ไหน เวลาไหน', category: 'หมวด', submit: 'ติดประกาศ', cancel: 'ยกเลิก',
            fee: 'ค่าติดประกาศ %s', feeFree: 'ติดฟรี', lifeHours: 'อยู่ %d ชม.',
            interest: 'สนใจ', remove: 'เอาลง', confirmRemove: 'ยืนยันเอาลง', by: 'โดย', at: 'ที่', postedAt: 'ติดเมื่อ', expires: 'เหลือ',
            justNow: 'เมื่อสักครู่', ago: 'ที่แล้ว', days: 'วัน', hours: 'ชม.', minutes: 'นาที', close: 'ปิด',
            item: 'ไอเทม (ไม่บังคับ)', itemPick: '+ เลือกจากกระเป๋า', itemSearch: 'ค้นหาไอเทม', itemLoading: 'กำลังโหลดกระเป๋า...',
            itemEmpty: 'ไม่มีไอเทมในกระเป๋า', itemHave: 'มี %d', itemCount: 'จำนวน', copy: 'คัดลอก', copied: 'คัดลอกแล้ว',
        },
    });
    window.postMessage({
        action: 'list', now: t0, payload: [
            { id: 6, category: 'sell', title: 'ขายหนังกวางคุณภาพดี', price: '$4 / ผืน', body: 'มี 20 ผืน หาได้ที่ร้านขายเนื้อวาเลนไทน์ตอนเย็น', item: { name: 'pelt_deer', label: 'หนังกวาง', count: 20 }, author: 'John Marston', board: 'Valentine', created: t0 - 1800, mine: false, canRemove: false },
            { id: 5, category: 'buy', title: 'รับซื้อแร่เหล็ก', price: 'ให้ราคาดี', body: 'ต้องการ 100 ก้อน\nส่งที่โรงตีเหล็กแบล็ควอเตอร์', author: 'Sadie Adler', board: 'Blackwater', created: t0 - 7200, mine: true, canRemove: true },
            { id: 4, category: 'service', title: 'รับคุ้มกันเกวียนขนของ', price: '$25 / เที่ยว', body: 'ทุกเส้นทางระหว่างเมือง มีคนคุ้มกัน 3 คน', author: 'Charles Smith', board: 'Rhodes', created: t0 - 20000, mine: false, canRemove: false },
            { id: 3, category: 'sell', title: 'ม้าอาราเบียนขาว', price: '$1,250', body: 'อายุ 4 ปี ฝึกแล้ว เชื่อง วิ่งเร็ว นัดดูตัวที่คอกม้าแซงต์เดอนี', author: 'Arthur Morgan', board: 'Saint Denis', created: t0 - 90000, mine: false, canRemove: false },
            { id: 2, category: 'other', title: 'ตามหาสุนัขหาย', price: 'มีรางวัล $50', body: 'สุนัขพันธุ์ฮาวด์สีน้ำตาล หายแถวสตรอว์เบอร์รี', author: 'Mary Linton', board: 'Strawberry', created: t0 - 150000, mine: false, canRemove: false },
            { id: 1, category: 'buy', title: 'รับซื้อสมุนไพรทุกชนิด', price: '$1 - $3 / ช่อ', body: 'จ่ายเงินสดทันที', author: 'Hosea Matthews', board: 'Annesburg', created: t0 - 200000, mine: false, canRemove: false },
        ],
    }, '*');
}
