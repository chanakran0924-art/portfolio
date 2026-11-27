'use strict';

// ตำราเชฟ: เปิดด้วย action 'openBook' จาก client.lua ปิดแล้วส่ง 'closeBook' กลับ
(() => {
    const q = (id) => document.getElementById(id);
    const resourceName = typeof GetParentResourceName === 'function' ? GetParentResourceName() : null;

    const ui = {
        layer: q('book-layer'),
        book: q('book'),
        coverTitle: q('cover-title'),
        coverSub: q('cover-sub'),
        emblem: q('cover-emblem'),
        eyebrow: q('book-eyebrow'),
        where: q('book-where'),
        title: q('book-title'),
        progress: q('book-progress'),
        progressFill: q('book-progress-fill'),
        catList: q('cat-list'),
        tabs: q('book-tabs'),
        catTitle: q('cat-title'),
        catCount: q('cat-count'),
        grid: q('recipe-grid'),
        pageNo: q('page-no'),
        tip: q('book-tip'),
    };

    let book = null;      // payload จาก server
    let current = 0;      // index หมวดที่เปิดอยู่
    let closing = false;
    const timers = [];

    // รูปบนปก (Config.Books[].emblem) ไม่ใส่ = หมวกเชฟเดิมใน index.html
    const EMBLEMS = {
        chef: ui.emblem.innerHTML,
        // ไม้เท้าแอสคลีเพียส (งูพันไม้เท้า) สัญลักษณ์การแพทย์
        medic: '<path d="M32 7v51" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>'
            + '<path d="M28 7h8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'
            + '<path d="M39 15c-6-3-14-1-13 4 1 5 13 4 13 10s-13 5-13 11 12 5 12 10c0 4-5 5-8 5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'
            + '<path d="M39 15c2 1 3 3 1 4-2 1-4 0-4-2" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>',
    };

    const LOCK ='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="15.5" r="1.4" fill="currentColor"/></svg>';

    // สถานะสูตร: found = เคยทำแล้ว, known = มีสกิลแต่ยังไม่เคยทำ (สีเทา), locked = ยังไม่อัปสกิล (เห็นสูตรแต่ขาวดำ)
    function stateOf(r) {
        if (r.state) return r.state;
        return r.unlocked ? 'found' : 'locked';   // ข้อมูลแบบเก่า
    }

    function post(name, body) {
        if (!resourceName) return;
        fetch(`https://${resourceName}/${name}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=UTF-8' },
            body: JSON.stringify(body || {}),
        }).catch(() => {});
    }

    function list(value) {
        if (Array.isArray(value)) return value;
        if (value && typeof value === 'object') return Object.values(value);
        return [];
    }

    function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
    function clearTimers() { while (timers.length) clearTimeout(timers.pop()); }

    function itemIcon(item, label) {
        const img = document.createElement('img');
        img.src = book.imagePath.replace('%s', item);
        img.alt = '';
        img.onerror = () => {
            const fb = document.createElement('span');
            fb.className = 'fallback';
            fb.textContent = Array.from(label || item || '?')[0];
            img.replaceWith(fb);
        };
        return img;
    }

    function countOf(cat) {
        const recipes = list(cat.recipes);
        return { found: recipes.filter((r) => stateOf(r) === 'found').length, total: recipes.length };
    }

    // ---------------------------------------------------------------- render
    function renderIndex() {
        ui.catList.innerHTML = '';
        ui.tabs.innerHTML = '';

        list(book.categories).forEach((cat, i) => {
            const { found, total } = countOf(cat);

            const li = document.createElement('li');
            li.className = i === current ? 'active' : '';
            li.innerHTML = `<span class="num">${i + 1}</span><span class="name"></span><span class="dots"></span><span class="cnt">${found}/${total}</span>`;
            li.querySelector('.name').textContent = cat.label;
            li.addEventListener('click', () => selectCategory(i));
            ui.catList.appendChild(li);

            const tab = document.createElement('button');
            tab.className = 'tab' + (i === current ? ' active' : '');
            tab.textContent = cat.label;
            tab.title = cat.label;
            tab.addEventListener('click', () => selectCategory(i));
            ui.tabs.appendChild(tab);
        });
    }

    // เขียนหน้าหมวด index ลงใน grid/title/count ที่ให้มา (ใช้ทั้งหน้าจริงและแผ่นที่กำลังพลิก)
    function fillCategory(target, index, interactive) {
        const cat = list(book.categories)[index];
        target.grid.innerHTML = '';
        if (!cat) return;

        const { found, total } = countOf(cat);
        target.title.textContent = cat.label;
        target.count.textContent = total ? `ค้นพบ ${found} จาก ${total} สูตร` : 'ยังไม่มีสูตรในหมวดนี้';
        target.pageNo.textContent = String(index + 2);

        const recipes = list(cat.recipes);
        if (!recipes.length) {
            const empty = document.createElement('p');
            empty.className = 'empty-cat';
            empty.textContent = 'หน้านี้ยังว่างอยู่';
            target.grid.appendChild(empty);
            return;
        }

        recipes.forEach((r, i) => {
            const card = document.createElement('div');
            const state = stateOf(r);
            card.className = 'recipe' + (state === 'found' ? '' : ' ' + state);
            card.style.animationDelay = interactive ? `${i * 40}ms` : '0ms';
            if (!interactive) card.style.animation = 'none';

            const frame = document.createElement('div');
            frame.className = 'recipe-frame';
            if (state === 'locked' && !r.item) frame.innerHTML = LOCK;   // ข้อมูลแบบเก่า (ไม่มีสูตร)
            else frame.appendChild(itemIcon(r.item, r.label));

            const name = document.createElement('span');
            name.className = 'recipe-name';
            name.textContent = r.label || '???';

            card.append(frame, name);
            if (interactive) {
                card.addEventListener('mouseenter', (e) => showTip(r, e));
                card.addEventListener('mousemove', moveTip);
                card.addEventListener('mouseleave', hideTip);
            }
            target.grid.appendChild(card);
        });
    }

    const rightPage = { title: ui.catTitle, count: ui.catCount, grid: ui.grid, pageNo: ui.pageNo };

    function renderCategory() {
        hideTip();
        fillCategory(rightPage, current, true);
    }

    // แผ่นกระดาษชั่วคราวสำหรับพลิก: ด้านหน้า = หน้าขวา (มีเนื้อหาหมวด) ด้านหลัง = กระดาษเปล่า (หน้าซ้าย)
    function makeTurner() {
        const turner = document.createElement('div');
        turner.className = 'turner';

        const front = document.createElement('div');
        front.className = 'face page turn-front';
        front.innerHTML = '<div class="page-inner"><h2 class="cat-title"></h2><p class="cat-count"></p><div class="recipe-grid"></div></div><span class="page-no"></span><span class="turn-shade"></span>';

        const back = document.createElement('div');
        back.className = 'face page turn-back';
        back.innerHTML = '<span class="turn-shade"></span>';

        turner.append(front, back);
        ui.book.appendChild(turner);
        return {
            el: turner,
            page: {
                title: front.querySelector('.cat-title'),
                count: front.querySelector('.cat-count'),
                grid: front.querySelector('.recipe-grid'),
                pageNo: front.querySelector('.page-no'),
            },
        };
    }

    let turning = null;

    function finishTurn() {
        if (!turning) return;
        const t = turning;
        turning = null;
        if (t.after) t.after();
        t.el.remove();
    }

    function selectCategory(i) {
        if (i === current || !book) return;
        if (turning) finishTurn();   // กดรัวๆ: จบแผ่นเดิมทันทีแล้วพลิกแผ่นใหม่

        const from = current;
        const forward = i > from;
        current = i;
        renderIndex();
        hideTip();

        const t = makeTurner();
        if (forward) {
            // หน้าเดิมพลิกไปทางซ้าย เผยหน้าใหม่ที่อยู่ข้างใต้
            fillCategory(t.page, from, false);
            renderCategory();
            t.el.classList.add('turn-forward');
        } else {
            // หน้าใหม่พลิกกลับมาจากทางซ้าย ทับหน้าเดิม แล้วค่อยเปลี่ยนหน้าจริง
            fillCategory(t.page, i, false);
            t.after = renderCategory;
            t.el.classList.add('turn-back');
        }
        turning = t;
        t.el.addEventListener('animationend', (e) => { if (e.target === t.el && turning === t) finishTurn(); });
    }

    // ---------------------------------------------------------------- tooltip
    function showTip(r, e) {
        ui.tip.innerHTML = '';
        const state = stateOf(r);
        ui.tip.classList.toggle('tip-mono', state === 'locked');
        if (state !== 'locked' || r.ingredients) {
            const name = document.createElement('div');
            name.className = 'tip-name';
            name.textContent = r.amount > 1 ? `${r.label} x${r.amount}` : r.label;
            const sub = document.createElement('div');
            sub.className = 'tip-sub' + (state === 'locked' ? ' tip-need' : '');
            const chance = r.chance != null && r.chance < 100 ? ` · โอกาสสำเร็จ ${r.chance}%` : '';
            if (state === 'locked') sub.textContent = r.skillLabel ? `ต้องอัปสกิล: ${r.skillLabel}${chance}` : `ต้องอัปสกิลก่อน${chance}`;
            else sub.textContent = state === 'known'
                ? `ยังไม่เคยทำ ลองทำที่${book.where || 'กองไฟ'}ดู${chance}`
                : `ใช้เวลา ${Math.ceil((r.time || 0) / 1000)} วินาที ต่อ 1 ชุด${chance}`;
            const title = document.createElement('div');
            title.className = 'tip-title';
            title.textContent = 'วัตถุดิบ';
            ui.tip.append(name, sub, title);

            list(r.ingredients).forEach((ing) => {
                const row = document.createElement('div');
                row.className = 'tip-row';
                const ico = document.createElement('span');
                ico.className = 'ico';
                ico.appendChild(itemIcon(ing.item, ing.label));
                const lbl = document.createElement('span');
                lbl.className = 'lbl';
                lbl.textContent = ing.label;
                const amt = document.createElement('span');
                amt.className = 'amt';
                amt.textContent = `x${ing.amount}`;
                row.append(ico, lbl, amt);
                ui.tip.appendChild(row);
            });
        } else {
            // ยังไม่อัปสกิล: บอกชื่อ + สกิลที่ต้องอัป แต่วัตถุดิบเป็น ? ทั้งหมด
            const name = document.createElement('div');
            name.className = 'tip-name';
            name.textContent = r.label || '???';
            const sub = document.createElement('div');
            sub.className = 'tip-sub tip-need';
            sub.textContent = r.skillLabel ? `ต้องอัปสกิล: ${r.skillLabel}` : 'ต้องอัปสกิลก่อน';
            const title = document.createElement('div');
            title.className = 'tip-title';
            title.textContent = 'วัตถุดิบ';
            ui.tip.append(name, sub, title);

            for (let n = 0; n < Math.max(1, r.ingredientCount || 0); n++) {
                const row = document.createElement('div');
                row.className = 'tip-row unknown';
                row.innerHTML = '<span class="ico"><span class="q">?</span></span><span class="lbl">???</span><span class="amt">x?</span>';
                ui.tip.appendChild(row);
            }
        }
        ui.tip.classList.remove('hidden');
        moveTip(e);
    }

    function moveTip(e) {
        const pad = 16;
        const w = ui.tip.offsetWidth;
        const h = ui.tip.offsetHeight;
        let x = e.clientX + pad;
        let y = e.clientY + pad;
        if (x + w > window.innerWidth - 8) x = e.clientX - w - pad;
        if (y + h > window.innerHeight - 8) y = e.clientY - h - pad;
        ui.tip.style.left = `${x}px`;
        ui.tip.style.top = `${y}px`;
    }

    function hideTip() { ui.tip.classList.add('hidden'); }

    // ---------------------------------------------------------------- open / close
    function openBook(payload) {
        clearTimers();
        finishTurn();
        book = payload;
        book.imagePath = book.imagePath || 'nui://vorp_inventory/html/img/items/%s.png';
        current = 0;
        closing = false;
        window.bookOpen = true;

        ui.coverTitle.textContent = book.coverTitle || book.title || 'ตำราเชฟ';
        ui.title.textContent = book.title || 'ตำราเชฟ';
        ui.coverSub.textContent = book.subtitle || 'RECIPE BOOK';
        ui.emblem.innerHTML = EMBLEMS[book.emblem] || EMBLEMS.chef;
        if (book.theme) ui.layer.dataset.theme = book.theme;
        else delete ui.layer.dataset.theme;
        ui.eyebrow.textContent = book.eyebrow || 'บันทึกสูตรอาหาร';
        ui.where.textContent = book.where || 'กองไฟ';
        ui.progress.textContent = `${book.found || 0} / ${book.total || 0}`;
        ui.progressFill.style.width = '0';
        renderIndex();
        renderCategory();

        // ลำดับ: หนังสือปิดโผล่ขึ้นมา -> ปกพลิกเปิด + เลื่อนมากลาง
        ui.book.className = 'book';
        ui.layer.classList.remove('hidden', 'closing');
        void ui.book.offsetWidth;
        ui.book.classList.add('shown');
        later(() => {
            ui.book.classList.add('open');
            const pct = book.total ? (book.found / book.total) * 100 : 0;
            ui.progressFill.style.width = `${pct}%`;
        }, 380);
    }

    function closeBook() {
        if (!window.bookOpen || closing) return;
        closing = true;
        clearTimers();
        hideTip();
        finishTurn();

        // ปกพลิกกลับ -> จางหาย
        ui.book.classList.remove('open');
        ui.layer.classList.add('closing');
        post('closeBook');
        later(() => {
            ui.layer.classList.add('hidden');
            ui.layer.classList.remove('closing');
            ui.book.className = 'book';
            window.bookOpen = false;
            closing = false;
        }, 760);
    }

    document.querySelectorAll('[data-book-close]').forEach((b) => b.addEventListener('click', closeBook));

    window.addEventListener('keydown', (e) => {
        if (!window.bookOpen) return;
        if (e.key === 'Escape' || e.key === 'Backspace') closeBook();
        // ลูกศรซ้าย/ขวา = เปลี่ยนหมวด
        const count = list(book && book.categories).length;
        if (e.key === 'ArrowRight' && count) selectCategory((current + 1) % count);
        if (e.key === 'ArrowLeft' && count) selectCategory((current - 1 + count) % count);
    });

    window.addEventListener('message', (e) => {
        const msg = e.data || {};
        if (msg.action === 'openBook') openBook(msg.data);
        if (msg.action === 'closeBook') closeBook();
    });

    // ---------------------------------------------------------------- ดูในเบราว์เซอร์: index.html#book
    if (!resourceName && location.hash === '#book') {
        document.body.style.setProperty('background', 'radial-gradient(ellipse at 50% 70%, #3b2a1c 0%, #141210 60%, #0b0b0b 100%)', 'important');
        openBook({
            title: 'ตำราเชฟ',
            found: 1,
            total: 4,
            categories: [
                { id: 'cat1', label: 'ผักและผลไม้', recipes: [
                    { id: 'apple', state: 'found', label: 'Apple', item: 'apple', amount: 1, time: 5000,
                      ingredients: [{ item: 'carrot', label: 'แครอท', amount: 1 }, { item: 'water', label: 'Water', amount: 1 }] },
                    { id: 'corn_bread', state: 'known', label: 'ขนมปังข้าวโพด', item: 'corn_bread', amount: 1, time: 5000,
                      ingredients: [{ item: 'corn_i', label: 'ข้าวโพด', amount: 1 }, { item: 'bread', label: 'ขนมปัง', amount: 1 }] },
                    { id: 'potato_hunger', state: 'locked', label: 'มันฝรั่งอบ', ingredientCount: 3, skillLabel: 'นักปรุงรส' },
                ] },
                { id: 'cat2', label: 'เนื้อสัตว์', recipes: [{ id: 'x3', state: 'locked', label: 'ปลาย่าง', ingredientCount: 3, skillLabel: 'ยอดเชฟ' }] },
                { id: 'cat3', label: 'ซุปและสตู', recipes: [] },
                { id: 'cat4', label: 'ของหวานและเครื่องดื่ม', recipes: [] },
            ],
        });
    }
})();
