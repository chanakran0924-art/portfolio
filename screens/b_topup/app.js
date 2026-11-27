// Top up / point shop (players) and shop editor (admins). Every call goes through
// client/client.lua and the server checks everything again.
(() => {
    const RES = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'b_topup';
    const post = (name, body) => fetch(`https://${RES}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(body || {}),
    }).then(r => r.json()).catch(() => null);

    const $ = id => document.getElementById(id);
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    // Lua sends an empty table as {} instead of []
    const arr = v => Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []);
    const num = v => Number(v) || 0;
    const fmt = n => num(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

    let pointName = 'พอยต์';
    let imagePath = '';
    function setPointName(name) {
        pointName = name || pointName;
        document.querySelectorAll('[data-pn]').forEach(el => { el.textContent = pointName; });
    }

    let toastTimer = null;
    function toast(text, bad) {
        const el = $('toast');
        el.textContent = text;
        el.className = 'toast' + (bad ? ' bad' : '');
        el.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
    }

    function when(ts) {
        if (!ts) return '';
        const d = new Date(ts * 1000);
        const p = n => String(n).padStart(2, '0');
        return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
    }

    function imgSrc(image) {
        if (!image) return '';
        if (/^(https?|nui):\/\//.test(image)) return image;
        return imagePath + image + '.png';
    }

    // broken picture -> glyph
    document.addEventListener('error', e => {
        const img = e.target;
        if (img.tagName === 'IMG' && img.dataset.glyph) {
            const span = document.createElement('span');
            if (img.dataset.glyph === 'gift') {
                span.className = 'art-gift';
                span.innerHTML = GIFT_SVG;
            } else {
                span.textContent = img.dataset.glyph;
            }
            img.replaceWith(span);
        }
    }, true);

    // ================================================================ confirm
    let confirmResolve = null;
    function confirmBox(title, text, okText) {
        $('c-title').textContent = title;
        $('c-text').innerHTML = text;
        $('c-yes').textContent = okText || 'ตกลง';
        $('confirm').hidden = false;
        return new Promise(resolve => { confirmResolve = resolve; });
    }
    function confirmDone(answer) {
        $('confirm').hidden = true;
        if (confirmResolve) confirmResolve(answer);
        confirmResolve = null;
    }
    $('c-yes').addEventListener('click', () => confirmDone(true));
    $('c-no').addEventListener('click', () => confirmDone(false));

    // ================================================================ close
    function closeAll() {
        stopQr();
        $('qr').hidden = true;
        post('close');
    }
    function hideAll() {
        stopQr();
        ['shop', 'admin', 'qr', 'confirm'].forEach(id => { $(id).hidden = true; });
        $('i-suggest').hidden = true;
    }

    document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeAll));
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        if (!$('confirm').hidden) return confirmDone(false);
        if (!$('qr').hidden) return closeQr();
        if (!$('i-suggest').hidden) { $('i-suggest').hidden = true; return; }
        if (!$('shop').hidden || !$('admin').hidden) closeAll();
    });

    // ================================================================ player page
    const S = { data: null, tab: 'topup', cat: '', points: 0, busy: false };

    function setBalance(points, bump) {
        S.points = num(points);
        $('balance').textContent = fmt(S.points);
        if (bump) {
            const el = $('balance-box');
            el.classList.remove('bump');
            void el.offsetWidth;
            el.classList.add('bump');
        }
        if (S.data) renderStore();
    }

    function setTab(tab) {
        S.tab = tab;
        document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
        document.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== tab; });
    }
    document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
    $('balance-box').addEventListener('click', () => setTab('topup'));

    function setShopData(data) {
        S.data = data;
        S.data.packages = arr(data.packages);
        S.data.products = arr(data.products);
        S.data.orders = arr(data.orders);
        S.data.categories = arr(data.categories);
        setPointName(data.pointName);
        imagePath = data.imagePath || '';
        $('test-badge').hidden = true;
        if (num(data.maxSlipKB) > 0) maxSlipChars = Math.floor(num(data.maxSlipKB) * 1024 * 4 / 3);
        $('topup-off').hidden = !!data.configured;
        setBalance(data.points);
        renderPackages();
        renderCustom();
        renderStore();
        renderOrders();
    }

    function openShop(data) {
        hideAll();
        setShopData(data);
        setTab('topup');
        $('shop').hidden = false;
    }

    async function refresh() {
        const res = await post('refresh');
        if (res && res.ok) setShopData(res);
    }

    // stack of 1-4 coins, bigger packages get more
    function coins(count) {
        let svg = '';
        for (let i = 0; i < count; i++) { // bottom coin first, so the upper ones sit on top
            const y = 33 - i * 7;
            svg += `<ellipse cx="24" cy="${y + 4}" rx="16" ry="6" class="c-side"/>
                    <rect x="8" y="${y}" width="32" height="4" class="c-side"/>
                    <ellipse cx="24" cy="${y}" rx="16" ry="6" class="c-top"/>
                    <ellipse cx="24" cy="${y}" rx="10" ry="3.4" class="c-ring"/>`;
        }
        return `<svg class="coins" viewBox="0 0 48 46" aria-hidden="true">${svg}</svg>`;
    }

    function renderPackages() {
        const off = !S.data.configured;
        const list = S.data.packages;
        const bonusOf = p => p.points > p.baht ? Math.round((p.points / p.baht - 1) * 100) : 0;
        const best = list.reduce((top, p) => bonusOf(p) > (top ? bonusOf(top) : 0) ? p : top, null);
        $('packages').innerHTML = list.map((p, i) => {
            const bonus = bonusOf(p);
            const extra = p.points - p.baht;
            const tier = Math.min(4, 1 + Math.floor(i * 4 / Math.max(1, list.length)));
            return `<button type="button" class="pkg${p === best ? ' best' : ''}" data-pkg="${p.index}" ${off ? 'disabled' : ''}>
                ${p === best ? '<span class="best-tag">คุ้มที่สุด</span>' : ''}
                ${bonus > 0 ? `<span class="bonus">+${bonus}%</span>` : ''}
                ${coins(tier)}
                <span class="pts">${fmt(p.points)}</span>
                <span class="pn">${esc(pointName)}</span>
                <span class="extra">${extra > 0 ? `โบนัส +${fmt(extra)}` : '&nbsp;'}</span>
                <span class="price">฿${fmt(p.baht)}</span>
            </button>`;
        }).join('') || '<div class="empty-note">ยังไม่มีแพ็กเกจ</div>';
    }

    async function createOrder(body, btn) {
        if (S.busy) return;
        S.busy = true;
        btn.disabled = true;
        const res = await post('createOrder', body);
        S.busy = false;
        btn.disabled = false;
        if (!res || !res.ok) return toast((res && res.error) || 'สร้าง QR ไม่สำเร็จ', true);
        showQr(res);
    }

    $('packages').addEventListener('click', e => {
        const btn = e.target.closest('[data-pkg]');
        if (btn) createOrder({ index: num(btn.dataset.pkg) }, btn);
    });

    // ---- amount the player types
    function customCheck() {
        const c = S.data && S.data.custom;
        const raw = $('custom-baht').value.trim();
        const baht = Number(raw);
        let text = '';
        let ok = false;
        if (raw !== '') {
            if (!Number.isInteger(baht)) text = 'ใส่เป็นบาทเต็ม';
            else if (baht < c.min || baht > c.max) text = `เติมได้ ${fmt(c.min)} - ${fmt(c.max)} บาท`;
            else {
                const points = Math.floor(baht * num(c.rate));
                ok = points > 0;
                text = `ได้ ${fmt(points)} ${pointName}`;
            }
        }
        $('custom-points').textContent = text;
        $('custom-points').classList.toggle('bad', raw !== '' && !ok);
        $('custom-go').disabled = !ok || !S.data.configured;
        return ok ? baht : null;
    }

    function renderCustom() {
        const c = S.data.custom;
        $('custom').hidden = !c;
        if (!c) return;
        $('custom-baht').min = c.min;
        $('custom-baht').max = c.max;
        $('custom-baht').placeholder = '';
        $('custom-baht').disabled = !S.data.configured;
        const quick = [100, 200, 500, 1000, 3000].filter(v => v >= c.min && v <= c.max).slice(0, 4);
        $('custom-quick').innerHTML = quick.map(v =>
            `<button type="button" data-quick="${v}" ${S.data.configured ? '' : 'disabled'}>฿${fmt(v)}</button>`).join('');
        customCheck();
    }

    $('custom-baht').addEventListener('input', customCheck);
    $('custom-quick').addEventListener('click', e => {
        const btn = e.target.closest('[data-quick]');
        if (!btn) return;
        $('custom-baht').value = btn.dataset.quick;
        customCheck();
        $('custom-baht').focus();
    });
    $('custom').addEventListener('submit', e => {
        e.preventDefault();
        const baht = customCheck();
        if (baht !== null) createOrder({ baht }, $('custom-go'));
    });

    function contentsList(p) {
        const lines = arr(p.items).map(it => [esc(it.label || it.name), `×${fmt(it.count)}`]);
        if (num(p.money) > 0) lines.push(['เงิน', `$${fmt(p.money)}`]);
        if (num(p.gold) > 0) lines.push(['ทอง', fmt(p.gold)]);
        return lines.map(([name, count]) => `<li><span>${name}</span><b>${count}</b></li>`).join('');
    }

    const GIFT_SVG = `<svg class="gift" viewBox="0 0 48 48" aria-hidden="true">
        <rect x="8" y="20" width="32" height="22" rx="3"/><rect x="5" y="13" width="38" height="9" rx="2"/>
        <path d="M24 13v29" class="g-band"/><path d="M24 13c-4-7-12-7-12-2 0 3 6 2 12 2zM24 13c4-7 12-7 12-2 0 3-6 2-12 2z" class="g-bow"/>
    </svg>`;

    function productArt(p) {
        const items = arr(p.items);
        const image = p.image || (items[0] && items[0].kind !== 'weapon' ? items[0].name : '');
        if (image) return `<img src="${esc(imgSrc(image))}" alt="" data-glyph="gift">`;
        if (num(p.gold) > 0) return `<span class="art-coins gold">${coins(num(p.gold) >= 50 ? 4 : num(p.gold) >= 10 ? 3 : 2)}</span>`;
        if (num(p.money) > 0) return `<span class="art-coins">${coins(3)}</span>`;
        return GIFT_SVG;
    }

    function renderStore() {
        const products = S.data.products;
        const used = S.data.categories.filter(c => products.some(p => p.category === c));
        if (S.cat && !used.includes(S.cat)) S.cat = '';
        $('cats').innerHTML = used.length > 1
            ? [['', 'ทั้งหมด'], ...used.map(c => [c, c])].map(([v, l]) =>
                `<button type="button" data-cat="${esc(v)}" class="${S.cat === v ? 'on' : ''}">${esc(l)}</button>`).join('')
            : '';
        const list = products.filter(p => !S.cat || p.category === S.cat);
        $('products').innerHTML = list.map(p => {
            const short = !p.freeNow && S.points < p.price;
            return `
            <div class="product${p.freeNow ? ' free' : ''}${short ? ' short' : ''}">
                <div class="art">
                    ${p.freeNow ? '<span class="free-tag">ฟรีครั้งแรก</span>' : ''}
                    ${used.length > 1 ? `<span class="cat-tag">${esc(p.category)}</span>` : ''}
                    ${productArt(p)}
                </div>
                <div class="info">
                    <h3>${esc(p.name)}</h3>
                    ${p.description ? `<p>${esc(p.description)}</p>` : ''}
                    <ul class="contents">${contentsList(p)}</ul>
                </div>
                <div class="buy">
                    <button type="button" class="price-btn" data-buy="${p.id}" ${short ? 'disabled' : ''}>
                        ${p.freeNow
                            ? `<span>รับฟรี</span><s>${fmt(p.price)}</s>`
                            : `<span>${fmt(p.price)}</span><small>${esc(pointName)}</small>`}
                    </button>
                    ${short ? `<small class="need">ขาดอีก ${fmt(p.price - S.points)} ${esc(pointName)}</small>` : ''}
                </div>
            </div>`;
        }).join('') || '<div class="empty-note">ยังไม่มีสินค้า</div>';
    }

    $('cats').addEventListener('click', e => {
        const btn = e.target.closest('[data-cat]');
        if (!btn) return;
        S.cat = btn.dataset.cat;
        renderStore();
    });

    $('products').addEventListener('click', async e => {
        const btn = e.target.closest('[data-buy]');
        if (!btn || S.busy) return;
        const p = S.data.products.find(x => x.id === num(btn.dataset.buy));
        if (!p) return;
        const ok = p.freeNow
            ? await confirmBox('รับของฟรี',
                `รับ <b>${esc(p.name)}</b> ฟรี?<br>
                 <small style="color:var(--muted)">ฟรีได้ครั้งเดียวต่อบัญชี ครั้งต่อไปราคา ${fmt(p.price)} ${esc(pointName)} ของจะส่งเข้ากล่องจดหมาย</small>`,
                'รับฟรี')
            : await confirmBox('ยืนยันการซื้อ',
                `ซื้อ <b>${esc(p.name)}</b> ด้วย <b>${fmt(p.price)} ${esc(pointName)}</b>?<br>
                 <small style="color:var(--muted)">ของจะส่งเข้ากล่องจดหมาย คงเหลือหลังซื้อ ${fmt(S.points - p.price)} ${esc(pointName)}</small>`,
                'ซื้อเลย');
        if (!ok) return;
        S.busy = true;
        btn.disabled = true;
        const res = await post('buy', { id: p.id });
        S.busy = false;
        if (!res || !res.ok) {
            toast((res && res.error) || 'ซื้อไม่สำเร็จ', true);
            return refresh();
        }
        if (res.products) S.data.products = arr(res.products);
        setBalance(res.points);
        toast(`${res.free ? 'รับฟรี' : 'ซื้อ'} ${p.name} แล้ว ของอยู่ในกล่องจดหมาย`);
    });

    const STATUS = {
        pending: ['รอสลิป', 'warn'],
        paid: ['สำเร็จ', 'ok'],
        expired: ['หมดเวลา', ''],
        cancelled: ['ยกเลิกแล้ว', ''],
        failed: ['ไม่สำเร็จ', 'bad'],
    };

    const STATUS_ICON = {
        pending: '<path d="M12 7v5l3 2"/><circle cx="12" cy="12" r="8"/>',
        paid: '<path d="M7 12.5l3.2 3.2L17 9"/>',
        expired: '<path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/>',
        cancelled: '<path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/>',
        failed: '<path d="M8.5 8.5l7 7M15.5 8.5l-7 7"/>',
    };

    function renderOrders() {
        const orders = S.data.orders;
        const st = S.data.stats || {};
        $('order-stats').innerHTML = orders.length ? `
            <div><small>เติมสำเร็จ</small><b>${fmt(st.paid)}</b><span>ครั้ง</span></div>
            <div><small>ยอดเติมรวม</small><b>฿${fmt(st.baht)}</b></div>
            <div><small>ได้รับรวม</small><b>${fmt(st.points)}</b><span>${esc(pointName)}</span></div>
            <div class="${num(st.waiting) ? 'warn' : ''}"><small>รอส่งสลิป</small><b>${fmt(st.waiting)}</b><span>รายการ</span></div>` : '';
        $('order-stats').hidden = !orders.length;
        $('orders').innerHTML = orders.map(o => {
            const [label, kind] = STATUS[o.status] || [o.status, ''];
            const canShow = o.status === 'pending' && o.open;
            const state = o.status === 'pending' && !o.open ? 'expired' : (o.status === 'cancelled' ? 'expired' : o.status);
            return `<div class="order s-${state}">
                <svg class="o-icon" viewBox="0 0 24 24" aria-hidden="true">${STATUS_ICON[state] || STATUS_ICON.failed}</svg>
                <div class="o-main">
                    <div class="o-amount"><b>฿${fmt(o.baht)}</b><span>&rarr;</span><strong>${fmt(o.points)}</strong><small>${esc(pointName)}</small></div>
                    <div class="o-meta">ออเดอร์ #${o.id} · ${when(o.at)}</div>
                </div>
                <span class="chip ${kind}">${label}</span>
                ${canShow ? `<div class="o-acts">
                    <button type="button" class="o-cancel" data-cancel="${o.id}">ยกเลิก</button>
                    <button type="button" class="o-send" data-qr="${o.id}">ส่งสลิป</button>
                </div>` : ''}
            </div>`;
        }).join('') || '<div class="empty-note">ยังไม่เคยเติม<br><small>ไปที่แท็บเติมพอยต์เพื่อเริ่มเติม</small></div>';
    }

    $('orders').addEventListener('click', async e => {
        const cancel = e.target.closest('[data-cancel]');
        if (cancel) {
            if (S.busy) return;
            const o = S.data.orders.find(x => x.id === num(cancel.dataset.cancel));
            if (!o) return;
            const ok = await confirmBox('ยกเลิกออเดอร์',
                `ยกเลิกออเดอร์ #${o.id} <b>฿${fmt(o.baht)}</b>?<br>
                 <small style="color:var(--muted)">ถ้าโอนเงินไปแล้ว อย่ายกเลิก ให้กดส่งสลิปแทน ออเดอร์ที่ยกเลิกแล้วส่งสลิปไม่ได้</small>`,
                'ยกเลิกออเดอร์');
            if (!ok) return;
            S.busy = true;
            cancel.disabled = true;
            const res = await post('cancelOrder', { id: o.id });
            S.busy = false;
            if (!res || !res.ok) {
                toast((res && res.error) || 'ยกเลิกไม่สำเร็จ', true);
                return refresh();
            }
            S.data.orders = arr(res.orders);
            S.data.stats = res.stats;
            renderOrders();
            toast(`ยกเลิกออเดอร์ #${o.id} แล้ว`);
            return;
        }
        const btn = e.target.closest('[data-qr]');
        if (!btn || S.busy) return;
        S.busy = true;
        const res = await post('orderQr', { id: num(btn.dataset.qr) });
        S.busy = false;
        if (!res || !res.ok) {
            toast((res && res.error) || 'เปิด QR ไม่ได้', true);
            return refresh();
        }
        showQr(res);
    });

    // ================================================================ QR + slip
    const Q = { orderId: null, done: false, sending: false, image: '' };
    const SLIP_MAX_SIDE = 1600; // slip QR stays readable, file stays small
    let maxSlipChars = 1500 * 1024 * 4 / 3;

    function stopQr() { /* nothing runs in the background any more */ }

    function setQrStatus(text, kind, spin) {
        const el = $('qr-status');
        el.className = 'qr-status' + (kind ? ' ' + kind : '');
        el.innerHTML = (spin ? '<i class="spin"></i>' : '') + esc(text || '');
    }

    function qrSvg(text) {
        const qr = qrcode(0, 'M');
        qr.addData(text);
        qr.make();
        return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    }

    function clearSlip() {
        Q.image = '';
        $('slip-preview').hidden = true;
        $('slip-preview').removeAttribute('src');
        $('slip-hint').hidden = false;
        $('slip-drop').classList.remove('has');
        $('slip-file').value = '';
        $('slip-send').disabled = true;
    }

    function showQr(res) {
        const o = res.order;
        Q.orderId = o.id;
        Q.done = false;
        Q.sending = false;
        let src = '';
        try { src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(qrSvg(res.qrText || '')); } catch (_) { /* bad text */ }
        $('qr-img').src = src;
        $('qr-img').parentElement.classList.remove('dim');
        $('qr-paid').hidden = true;
        $('qr-title').textContent = `ออเดอร์ #${o.id}`;
        $('qr-amount').innerHTML = `<b>฿${fmt(o.baht)}</b><span>ได้ ${fmt(o.points)} ${esc(pointName)}</span>`;
        $('qr-done').hidden = true;
        $('qr-note').textContent = `โอนแล้วส่งสลิปได้ภายใน ${fmt(o.hoursLeft)} ชม. ปิดหน้านี้แล้วกลับมาส่งทีหลังได้ที่แท็บประวัติเติม`;
        clearSlip();
        $('slip-drop').classList.remove('off');
        setQrStatus(src ? '' : 'สร้าง QR ไม่ได้ ติดต่อแอดมิน', src ? '' : 'bad');
        $('qr').hidden = false;
    }

    // shrink the picture and turn it into base64 JPEG
    function readSlip(file) {
        return new Promise((resolve, reject) => {
            if (!file || !/^image\//.test(file.type)) return reject(new Error('ไฟล์ต้องเป็นรูปภาพ'));
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
                URL.revokeObjectURL(url);
                const scale = Math.min(1, SLIP_MAX_SIDE / Math.max(img.width, img.height));
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(img.width * scale));
                canvas.height = Math.max(1, Math.round(img.height * scale));
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#fff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                for (const quality of [0.9, 0.75, 0.6]) {
                    const data = canvas.toDataURL('image/jpeg', quality);
                    const base64 = data.slice(data.indexOf(',') + 1);
                    if (base64.length <= maxSlipChars) return resolve({ preview: data, base64 });
                }
                reject(new Error('รูปใหญ่เกินไป ลองครอปให้เหลือแค่สลิป'));
            };
            img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('เปิดรูปนี้ไม่ได้')); };
            img.src = url;
        });
    }

    async function takeSlip(file) {
        if ($('qr').hidden || Q.done || Q.sending) return;
        try {
            const slip = await readSlip(file);
            Q.image = slip.base64;
            $('slip-preview').src = slip.preview;
            $('slip-preview').hidden = false;
            $('slip-hint').hidden = true;
            $('slip-drop').classList.add('has');
            $('slip-send').disabled = false;
            setQrStatus('');
        } catch (err) {
            setQrStatus(err.message, 'bad');
        }
    }

    document.addEventListener('paste', e => {
        if ($('qr').hidden) return;
        const items = Array.from((e.clipboardData && e.clipboardData.items) || []);
        const item = items.find(it => it.kind === 'file' && /^image\//.test(it.type));
        if (!item) return setQrStatus('ในคลิปบอร์ดไม่มีรูป แคปหรือคัดลอกรูปสลิปก่อน', 'bad');
        e.preventDefault();
        takeSlip(item.getAsFile());
    });
    $('slip-file').addEventListener('change', () => takeSlip($('slip-file').files[0]));
    const drop = $('slip-drop');
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', e => {
        e.preventDefault();
        drop.classList.remove('over');
        takeSlip(e.dataTransfer && e.dataTransfer.files[0]);
    });

    $('slip-send').addEventListener('click', async () => {
        if (!Q.image || Q.sending || Q.done) return;
        Q.sending = true;
        const id = Q.orderId;
        $('slip-send').disabled = true;
        $('slip-drop').classList.add('off');
        setQrStatus('กำลังตรวจสลิป...', '', true);
        const res = await post('submitSlip', { orderId: id, image: Q.image });
        Q.sending = false;
        if (id !== Q.orderId || Q.done) return;
        $('slip-drop').classList.remove('off');
        if (res && res.ok) return paidQr(res.added, res.points);
        $('slip-send').disabled = !Q.image;
        setQrStatus((res && res.error) || 'ตรวจสลิปไม่สำเร็จ ลองใหม่อีกครั้ง', 'bad');
    });

    function paidQr(added, points) {
        Q.done = true;
        $('qr-img').parentElement.classList.add('dim');
        $('qr-paid').hidden = false;
        $('slip-send').disabled = true;
        $('slip-drop').classList.add('off');
        setQrStatus(added ? `ได้รับ ${fmt(added)} ${pointName} แล้ว` : `${pointName}เข้าแล้ว`, 'ok');
        setBalance(points, true);
        $('qr-done-text').innerHTML = (added ? `ได้รับ <b>+${fmt(added)}</b> ${esc(pointName)} · ` : '')
            + `คงเหลือ ${fmt(points)} ${esc(pointName)}`;
        $('qr-done').hidden = false;
    }

    function closeQr() {
        if (Q.sending) return toast('กำลังตรวจสลิป รอสักครู่', true);
        Q.orderId = null;
        clearSlip();
        $('qr').hidden = true;
        refresh();
    }
    $('qr-close').addEventListener('click', closeQr);
    $('qr-done-close').addEventListener('click', closeQr);
    $('qr-done-shop').addEventListener('click', () => { closeQr(); setTab('store'); });

    // ================================================================ admin
    const A = { products: [], items: [], categories: [], editing: null, picked: [], maxItems: 20, busy: false };

    function openAdmin(data) {
        hideAll();
        setPointName(data.pointName);
        imagePath = data.imagePath || '';
        A.items = arr(data.items);
        A.categories = arr(data.categories);
        A.maxItems = num(data.maxItems) || 20;
        $('e-cat').innerHTML = A.categories.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
        setProducts(data.products);
        loadEditor(null);
        $('g-msg').textContent = '';
        $('admin').hidden = false;
    }

    function setProducts(list) {
        A.products = arr(list);
        renderPlist();
    }

    function renderPlist() {
        $('plist').innerHTML = A.products.map(p => `
            <button type="button" class="prow ${A.editing === p.id ? 'on' : ''} ${p.enabled ? '' : 'off'}" data-pid="${p.id}">
                <div><b>${esc(p.name)}</b><small>${esc(p.category)}${p.firstFree ? ' · ฟรีครั้งแรก' : ''}${p.enabled ? '' : ' · ปิดขาย'}</small></div>
                <small>${fmt(p.price)}</small>
            </button>`).join('') || '<div class="empty-note">ยังไม่มีสินค้า</div>';
    }

    $('plist').addEventListener('click', e => {
        const btn = e.target.closest('[data-pid]');
        if (!btn) return;
        loadEditor(A.products.find(p => p.id === num(btn.dataset.pid)) || null);
    });
    $('p-new').addEventListener('click', () => loadEditor(null));

    function setMsg(id, text, kind) {
        const el = $(id);
        el.textContent = text || '';
        el.className = 'msg' + (kind ? ' ' + kind : '');
    }

    function loadEditor(p) {
        A.editing = p ? p.id : null;
        $('e-title').textContent = p ? `แก้สินค้า #${p.id}` : 'เพิ่มสินค้า';
        $('e-name').value = p ? p.name : '';
        $('e-desc').value = p ? p.description : '';
        $('e-cat').value = p ? p.category : (A.categories[0] || '');
        $('e-price').value = p ? p.price : '';
        $('e-image').value = p ? p.image : '';
        $('e-sort').value = p ? p.sort : 0;
        $('e-money').value = p ? p.money : 0;
        $('e-gold').value = p ? p.gold : 0;
        $('e-enabled').checked = p ? !!p.enabled : true;
        $('e-firstfree').checked = p ? !!p.firstFree : false;
        A.picked = p ? arr(p.items).map(it => ({ kind: it.kind || 'item', name: it.name, label: it.label || it.name, count: num(it.count) })) : [];
        $('e-delete').hidden = !p;
        setMsg('e-msg', '');
        $('i-search').value = '';
        renderPicked();
        renderPlist();
    }

    // ---- item picker
    let suggestOn = 0;
    function suggestions() {
        const q = $('i-search').value.trim().toLowerCase();
        if (!q) return [];
        return A.items.filter(it => it.name.toLowerCase().includes(q) || String(it.label).toLowerCase().includes(q)).slice(0, 40);
    }
    function renderSuggest() {
        if ($('i-kind').value !== 'item') { $('i-suggest').hidden = true; return; }
        const list = suggestions();
        const q = $('i-search').value.trim();
        if (!q) { $('i-suggest').hidden = true; return; }
        suggestOn = Math.min(suggestOn, Math.max(0, list.length - 1));
        $('i-suggest').innerHTML = list.map((it, i) =>
            `<button type="button" data-item="${esc(it.name)}" class="${i === suggestOn ? 'on' : ''}">${esc(it.label)}<span>${esc(it.name)}</span></button>`
        ).join('') || '<div class="none">ไม่พบไอเทม</div>';
        $('i-suggest').hidden = false;
    }
    $('i-kind').addEventListener('change', () => {
        $('i-search').placeholder = $('i-kind').value === 'item' ? 'ค้นหาไอเทม (ชื่อหรือรหัส)' : 'ชื่ออาวุธ เช่น WEAPON_REVOLVER_CATTLEMAN';
        renderSuggest();
    });
    $('i-search').addEventListener('input', () => { suggestOn = 0; renderSuggest(); });
    $('i-search').addEventListener('keydown', e => {
        const list = suggestions();
        if (e.key === 'ArrowDown') { suggestOn = Math.min(suggestOn + 1, list.length - 1); renderSuggest(); e.preventDefault(); }
        else if (e.key === 'ArrowUp') { suggestOn = Math.max(suggestOn - 1, 0); renderSuggest(); e.preventDefault(); }
        else if (e.key === 'Enter') {
            e.preventDefault();
            if ($('i-kind').value === 'item' && list[suggestOn]) addItem(list[suggestOn].name);
            else addItem($('i-search').value.trim());
        }
    });
    $('i-suggest').addEventListener('mousedown', e => {
        const btn = e.target.closest('[data-item]');
        if (btn) { e.preventDefault(); addItem(btn.dataset.item); }
    });
    $('i-search').addEventListener('blur', () => setTimeout(() => { $('i-suggest').hidden = true; }, 120));
    $('i-add').addEventListener('click', () => {
        const list = suggestions();
        if ($('i-kind').value === 'item' && list[suggestOn]) addItem(list[suggestOn].name);
        else addItem($('i-search').value.trim());
    });

    function addItem(name) {
        const kind = $('i-kind').value;
        if (!name) return;
        let label = name;
        if (kind === 'item') {
            const it = A.items.find(x => x.name === name);
            if (!it) return toast('ไม่พบไอเทมนี้ เลือกจากรายการ', true);
            label = it.label;
        } else {
            name = name.toUpperCase();
            if (!/^WEAPON_[A-Z0-9_]+$/.test(name)) return toast('ชื่ออาวุธต้องขึ้นต้นด้วย WEAPON_', true);
        }
        const count = Math.max(1, Math.floor(num($('i-count').value) || 1));
        const same = A.picked.find(x => x.kind === kind && x.name === name);
        if (same) same.count += count;
        else {
            if (A.picked.length >= A.maxItems) return toast(`ใส่ได้ไม่เกิน ${A.maxItems} อย่าง`, true);
            A.picked.push({ kind, name, label, count });
        }
        $('i-search').value = '';
        $('i-count').value = 1;
        $('i-suggest').hidden = true;
        renderPicked();
    }

    function renderPicked() {
        $('i-list').innerHTML = A.picked.map((it, i) => `
            <li>
                <div><b>${esc(it.label)}</b><small>${it.kind === 'weapon' ? 'อาวุธ · ' : ''}${esc(it.name)}</small></div>
                <input type="number" min="1" value="${it.count}" data-count="${i}">
                <button type="button" class="x" data-remove="${i}" aria-label="เอาออก">&times;</button>
            </li>`).join('') || '<li class="empty">ยังไม่มีของ (ใส่แค่เงิน / ทองก็ได้)</li>';
    }
    $('i-list').addEventListener('input', e => {
        const i = e.target.dataset.count;
        if (i !== undefined && A.picked[i]) A.picked[i].count = Math.max(1, Math.floor(num(e.target.value) || 1));
    });
    $('i-list').addEventListener('click', e => {
        const btn = e.target.closest('[data-remove]');
        if (!btn) return;
        A.picked.splice(num(btn.dataset.remove), 1);
        renderPicked();
    });

    // ---- save / delete
    $('editor').addEventListener('submit', async e => {
        e.preventDefault();
        if (A.busy) return;
        const product = {
            id: A.editing,
            name: $('e-name').value.trim(),
            description: $('e-desc').value.trim(),
            category: $('e-cat').value,
            price: num($('e-price').value),
            image: $('e-image').value.trim(),
            sort: num($('e-sort').value),
            money: num($('e-money').value),
            gold: num($('e-gold').value),
            enabled: $('e-enabled').checked,
            firstFree: $('e-firstfree').checked,
            items: A.picked.map(it => ({ kind: it.kind, name: it.name, count: it.count })),
        };
        if (!product.name) return setMsg('e-msg', 'ใส่ชื่อสินค้า', 'bad');
        if (product.price < 1) return setMsg('e-msg', 'ใส่ราคา', 'bad');
        A.busy = true;
        setMsg('e-msg', 'กำลังบันทึก...');
        const res = await post('adminSave', { product });
        A.busy = false;
        if (!res || !res.ok) return setMsg('e-msg', (res && res.error) || 'บันทึกไม่สำเร็จ', 'bad');
        setProducts(res.products);
        loadEditor(A.products.find(p => p.id === res.savedId) || null);
        setMsg('e-msg', 'บันทึกแล้ว', 'ok');
    });

    $('e-delete').addEventListener('click', async () => {
        const p = A.products.find(x => x.id === A.editing);
        if (!p || A.busy) return;
        const ok = await confirmBox('ลบสินค้า', `ลบ <b>${esc(p.name)}</b> ออกจากร้าน? (ถ้าแค่อยากซ่อน ให้เอาติ๊ก "เปิดขาย" ออกแทน)`, 'ลบ');
        if (!ok) return;
        A.busy = true;
        const res = await post('adminDelete', { id: p.id });
        A.busy = false;
        if (!res || !res.ok) return setMsg('e-msg', (res && res.error) || 'ลบไม่สำเร็จ', 'bad');
        setProducts(res.products);
        loadEditor(null);
        toast('ลบสินค้าแล้ว');
    });

    // ---- give / take points
    $('give').addEventListener('submit', async e => {
        e.preventDefault();
        if (A.busy) return;
        const target = Math.floor(num($('g-target').value));
        const amount = Math.trunc(num($('g-amount').value));
        if (target < 1 || !amount) return setMsg('g-msg', 'ใส่ ID และจำนวน', 'bad');
        const ok = await confirmBox(amount > 0 ? `ให้${pointName}` : `หัก${pointName}`,
            `${amount > 0 ? 'ให้' : 'หัก'} <b>${fmt(Math.abs(amount))} ${esc(pointName)}</b> ผู้เล่น ID <b>${target}</b>?`);
        if (!ok) return;
        A.busy = true;
        const res = await post('adminPoints', { target, amount });
        A.busy = false;
        if (!res || !res.ok) return setMsg('g-msg', (res && res.error) || 'ไม่สำเร็จ', 'bad');
        setMsg('g-msg', `${res.name}: คงเหลือ ${fmt(res.balance)} ${pointName}`, 'ok');
        $('g-amount').value = '';
    });

    // ================================================================ messages from Lua
    window.addEventListener('message', e => {
        const msg = e.data || {};
        if (msg.action === 'openShop') openShop(msg.data);
        else if (msg.action === 'openAdmin') openAdmin(msg.data);
        else if (msg.action === 'close') hideAll();
        else if (msg.action === 'paid') {
            const d = msg.data || {};
            if (!$('qr').hidden && Q.orderId === d.orderId) paidQr(d.added, d.points);
            else if (S.data) setBalance(d.points, true);
            if (!$('shop').hidden) refresh();
        } else if (msg.action === 'points') {
            if (S.data) setBalance(msg.points, true);
        }
    });
})();
