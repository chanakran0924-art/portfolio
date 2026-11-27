// Thai admin panel. Data and actions go through client/panel.lua (NUI callbacks panel*).
(() => {
    const RES = typeof GetParentResourceName === 'function' ? GetParentResourceName() : 'b_admin';
    const post = (name, body) => fetch(`https://${RES}/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(body || {}),
    }).then(r => r.json()).catch(() => null);

    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    const ICON = {
        home: 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',
        users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-3.9 3.1-7 7-7s7 3.1 7 7M16 3.5a4 4 0 0 1 0 7.5M22 21c0-3-1.8-5.5-4.5-6.5',
        shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
        bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
        pin: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
        code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16',
        fly: 'M12 3v18M5 10l7-7 7 7',
        heart: 'M12 20s-8-4.8-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.2 12 20 12 20z',
        mega: 'M3 10v4h3l6 4V6L6 10zM16 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
        copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
        sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
        ban: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.6 5.6l12.8 12.8',
        flag: 'M5 21V4M5 4h12l-2.5 4.5L17 13H5',
    };
    const ic = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON[n]}"/></svg>`;
    const hue = s => [...String(s)].reduce((a, c) => a + c.charCodeAt(0), 0) * 47 % 360;
    const initials = s => String(s || '?').trim().split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase();
    const av = p => `<span class="av" style="background:hsl(${hue(p.PlayerName)} 45% 34%)">${esc(initials(p.PlayerName))}</span>`;
    const money = n => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

    // ---------------- form fields ----------------
    const DURATION = { pat: '[0-9]{1,6}[mhdMHD]', err: 'ใส่ตัวเลขตามด้วย m (นาที) h (ชั่วโมง) หรือ d (วัน) เช่น 30m 12h 2d' };
    const MODEL = { pat: '[A-Za-z0-9_\\-]{3,60}', err: 'ใช้ชื่อโมเดลภาษาอังกฤษ ตัวเลข _ หรือ -' };
    const SVID = { k: 'id', l: 'Server ID', ph: 'เช่น 2', pat: '[0-9]{1,5}', err: 'ใส่ตัวเลข' };
    // vorp_core bans by Steam identifier; a Static ID works only when vorp_core's whitelist is on
    const STEAM_OR_ID = { l: 'Steam hex', ph: 'steam:110000112345678', pat: 'steam:[0-9a-fA-F]{15}|[0-9]{1,8}', err: 'ใส่ steam: ตามด้วย 15 ตัว (0-9, a-f) หรือ Static ID' };
    const BAN_REASON = { k: 'reason', l: 'เหตุผล (แสดงในรายชื่อแบน)', ph: 'เช่น ใช้โปรแกรมช่วยเล่น', pat: '[\\s\\S]{0,200}', err: 'ไม่เกิน 200 ตัวอักษร' };
    const toMinutes = v => { const m = /^(\d+)([mhd])$/i.exec(v); return m ? Number(m[1]) * { m: 1, h: 60, d: 1440 }[m[2].toLowerCase()] : 0; };

    // ---------------- action catalogue ----------------
    // perm = Config action key the button needs; tg = state key for a switch; form = fields asked before sending
    const A = {
        // player: basic
        spectate: { l: 'ส่องผู้เล่น', d: 'ติดกล้องตามหลัง กดส่องอีกครั้งเพื่อกลับ', perm: 'spectate' },
        freeze: { l: 'แช่แข็ง', d: 'ล็อกไม่ให้ขยับ กดอีกครั้งเพื่อปลด', perm: 'freeze_player', tg: p => 'freeze:' + p.serverId },
        revive: { l: 'ชุบชีวิต', d: 'ฟื้นผู้เล่นที่หมดสติ', perm: 'revive_player' },
        heal: { l: 'รักษา', d: 'เติมเลือด สตามิน่า อาหาร และน้ำ', perm: 'heal_player' },
        feed: { l: 'เติมอาหาร/น้ำ', d: () => S.data.feedCleans ? 'อาหาร น้ำ และความสะอาดเต็ม' : 'อาหารและน้ำเต็ม', perm: 'feed_player' },
        goto: { l: 'วาร์ปไปหา', d: 'ไปยังตำแหน่งผู้เล่น', perm: 'tp_to_player' },
        goback: { l: 'กลับจุดเดิม', d: 'กลับไปตำแหน่งก่อนวาร์ป', perm: 'tp_player_back' },
        bring: { l: 'ดึงมาหาเรา', d: 'ย้ายผู้เล่นมาที่ตัวเรา', perm: 'bring_player' },
        sendback: { l: 'ส่งกลับที่เดิม', d: 'ส่งผู้เล่นกลับหลังถูกดึง', perm: 'send_player_back' },
        // player: advanced
        setjob: { l: 'ตั้งอาชีพ', d: 'ชื่ออาชีพ ระดับ และชื่อที่แสดง', perm: 'set_job', refresh: true,
            form: p => ({ t: `ตั้งอาชีพให้ ${p.PlayerName}`, ok: 'บันทึก', f: [
                { k: 'job', l: 'ชื่ออาชีพ (job)', ph: 'เช่น police', pat: '[A-Za-z0-9_]{2,30}', err: 'ใช้ภาษาอังกฤษ ตัวเลข หรือ _' },
                { k: 'grade', l: 'ระดับ (grade)', ph: 'เช่น 1', pat: '[0-9]{1,2}', err: 'ใส่ตัวเลข 0-99' },
                { k: 'label', l: 'ชื่อที่แสดง (เว้นว่างได้)', ph: 'ว่าง = ใช้ชื่อยศจากสคริปต์อาชีพ', pat: '[A-Za-z0-9\\u0E00-\\u0E7F ]{0,40}', err: 'ภาษาไทย อังกฤษ หรือตัวเลข ไม่เกิน 40 ตัว' }] }) },
        setgroup: { l: 'ตั้งกลุ่ม', d: 'user, moderator, admin', perm: 'set_group', refresh: true,
            form: p => ({ t: `ตั้งกลุ่มให้ ${p.PlayerName}`, ok: 'บันทึก', f: [{ k: 'group', l: 'กลุ่ม', ph: 'เช่น admin', pat: '[A-Za-z]{3,20}', err: 'ตัวอักษรภาษาอังกฤษ 3-20 ตัว' }] }) },
        unban: { l: 'ปลดแบน', d: 'เปิดรายชื่อคนที่โดนแบน', perm: 'unban_player', nav: 'bans' },
        kick: { l: 'เตะออกจากเซิร์ฟ', d: 'ต้องใส่เหตุผล', perm: 'kick_player', danger: true,
            form: p => ({ t: `เตะ ${p.PlayerName} ออก`, ok: 'เตะออก', red: true, f: [{ k: 'reason', l: 'เหตุผล', ph: 'เช่น ใช้โปรแกรมช่วยเล่น', pat: '[^.,]{10,100}', err: 'ใส่ 10-100 ตัวอักษร ห้ามใช้จุดหรือจุลภาค' }] }) },
        ban: { l: 'แบน', d: 'กำหนดเวลา หรือแบนถาวร', perm: 'ban_player', danger: true,
            form: p => ({ t: `แบน ${p.PlayerName}`, ok: 'แบน', red: true, f: [{ k: 'time', l: 'ระยะเวลา', ph: '1h, 1d, 1w, 1m, 1y หรือ 0 = ถาวร', pat: '0|[0-9]{1,3}[hdwmy]', err: 'ตัวเลขตามด้วย h d w m y หรือ 0 เพื่อแบนถาวร' }, BAN_REASON] }) },
        respawn: { l: 'บังคับเกิดใหม่', d: 'ผู้เล่นจะเสียของในตัว', perm: 'respawn_player', danger: true,
            form: p => ({ t: `ให้ ${p.PlayerName} เกิดใหม่?`, msg: 'ผู้เล่นจะเกิดใหม่และเสียไอเทมในตัวทั้งหมด', ok: 'ยืนยัน', red: true, f: [] }) },
        unwl: { l: 'ถอด Whitelist', d: 'ผู้เล่นจะเข้าเซิร์ฟไม่ได้', perm: 'whitelist_player', danger: true,
            form: p => ({ t: `ถอด Whitelist ของ ${p.PlayerName}?`, msg: p.SteamId, ok: 'ถอด', red: true, f: [] }) },
        // player: troll
        tkill: { l: 'ฆ่าทันที', d: 'เลือดเป็นศูนย์', perm: 'troll_kill_player' },
        tinvis: { l: 'ทำให้ล่องหน', d: 'กดซ้ำเพื่อให้กลับมาเห็น', perm: 'troll_invisible' },
        tlight: { l: 'ฟ้าผ่า', d: 'ฟ้าผ่าลงที่ตัวผู้เล่น', perm: 'troll_lightning_strike' },
        tfire: { l: 'จุดไฟเผา', d: 'ติดไฟ 5 วินาที', perm: 'troll_set_player_on_fire' },
        theaven: { l: 'ส่งขึ้นฟ้า', d: 'ลอยขึ้นไป 200 เมตร', perm: 'troll_tp_to_heaven' },
        tragdoll: { l: 'ล้มกลิ้ง', d: 'ร่างอ่อน 5 วินาที', perm: 'troll_ragdoll_player' },
        tstam: { l: 'ดูดสตามิน่า', d: 'สตามิน่าหมดทันที', perm: 'troll_drain_player_stam' },
        tcuff: { l: 'ใส่กุญแจมือ', d: 'กดซ้ำเพื่อปลด', perm: 'troll_handcuff_player' },
        thigh: { l: 'ภาพหลอน', d: 'เอฟเฟกต์เมา 15 วินาที', perm: 'troll_temp_high_player' },
        // player: inventory and database
        openinv: { l: 'เปิดกระเป๋าของผู้เล่น', d: 'หน้าต่างกระเป๋าจริง ย้ายของได้', perm: 'check_player_inventory' },
        gitem: { l: 'ให้ไอเทม', d: 'ชื่อไอเทมและจำนวน', perm: 'give_item', refresh: true,
            form: p => ({ t: `ให้ไอเทมแก่ ${p.PlayerName}`, ok: 'ให้', f: [
                { k: 'item', l: 'ชื่อไอเทม', ph: 'เช่น bread', pat: '[A-Za-z0-9_]{2,60}', err: 'ชื่อไอเทมภาษาอังกฤษตามฐานข้อมูล' },
                { k: 'count', l: 'จำนวน', ph: '1', pat: '[0-9]{1,9}', err: 'ใส่ตัวเลข 1-9 หลัก' }] }) },
        gweapon: { l: 'ให้อาวุธ', d: 'ชื่ออาวุธ WEAPON_...', perm: 'give_weapon', refresh: true,
            form: p => ({ t: `ให้อาวุธแก่ ${p.PlayerName}`, ok: 'ให้', f: [{ k: 'weapon', l: 'ชื่ออาวุธ', ph: 'WEAPON_MELEE_KNIFE', pat: '[Ww][Ee][Aa][Pp][Oo][Nn]_[A-Za-z0-9_]{3,50}', err: 'ต้องขึ้นต้นด้วย WEAPON_' }] }) },
        gmoney: { l: 'ให้เงิน', d: () => S.data.moneyItem ? `เพิ่มไอเทม ${S.data.moneyItem}` : 'เงินสดของตัวละคร', perm: 'give_moneygold', refresh: true,
            form: p => ({ t: `ให้เงินแก่ ${p.PlayerName}`, ok: 'ให้', f: [{ k: 'amount', l: 'จำนวนเงิน', ph: 'เช่น 100', pat: '[0-9]{1,7}', err: 'ใส่ตัวเลข' }] }) },
        ggold: { l: 'ให้ทอง', d: 'ทองของตัวละคร', perm: 'give_moneygold', refresh: true,
            form: p => ({ t: `ให้ทองแก่ ${p.PlayerName}`, ok: 'ให้', f: [{ k: 'amount', l: 'จำนวนทอง', ph: 'เช่น 5', pat: '[0-9]{1,6}', err: 'ใส่ตัวเลข' }] }) },
        ghorse: { l: 'ให้ม้า', d: 'ส่งเข้าคอกม้า', perm: 'give_horse',
            form: p => ({ t: `ให้ม้าแก่ ${p.PlayerName}`, ok: 'ให้', f: [
                { k: 'model', l: 'โมเดลม้า', ph: 'A_C_Horse_Arabian_White', ...MODEL },
                { k: 'name', l: 'ชื่อม้า', ph: 'เช่น Storm', pat: '[A-Za-z0-9_]{1,30}', err: 'ภาษาอังกฤษหรือตัวเลข ไม่มีเว้นวรรค' },
                { k: 'sex', l: 'เพศ', select: [['male', 'ตัวผู้'], ['female', 'ตัวเมีย']] }] }) },
        gwagon: { l: 'ให้เกวียน', d: 'ส่งเข้าคอกม้า', perm: 'give_wagon',
            form: p => ({ t: `ให้เกวียนแก่ ${p.PlayerName}`, ok: 'ให้', f: [
                { k: 'model', l: 'โมเดลเกวียน', ph: 'WAGON02X', ...MODEL },
                { k: 'name', l: 'ชื่อเกวียน', ph: 'เช่น Betsy', pat: '[A-Za-z0-9_]{1,30}', err: 'ภาษาอังกฤษหรือตัวเลข ไม่มีเว้นวรรค' }] }) },
        rmoney: { l: 'ลบเงินทั้งหมด', d: 'เฉพาะในกระเป๋า ไม่รวมธนาคาร', perm: 'clear_currency', danger: true, refresh: true,
            form: p => ({ t: `ลบเงินของ ${p.PlayerName}?`, msg: `เงิน ${money(p.Money)} จะเหลือ 0`, ok: 'ลบเงิน', red: true, f: [] }) },
        rgold: { l: 'ลบทองทั้งหมด', d: 'เฉพาะในกระเป๋า ไม่รวมธนาคาร', perm: 'clear_currency', danger: true, refresh: true,
            form: p => ({ t: `ลบทองของ ${p.PlayerName}?`, msg: `ทอง ${money(p.Gold)} จะเหลือ 0`, ok: 'ลบทอง', red: true, f: [] }) },
        ritems: { l: 'ล้างไอเทม', d: 'ลบไอเทมทุกชิ้นในกระเป๋า', perm: 'clear_inventory', danger: true, refresh: true,
            form: p => ({ t: `ล้างไอเทมของ ${p.PlayerName}?`, msg: 'ย้อนกลับไม่ได้', ok: 'ล้างไอเทม', red: true, f: [] }) },
        rweapons: { l: 'ล้างอาวุธ', d: 'ลบอาวุธและกระสุนทั้งหมด', perm: 'clear_inventory', danger: true,
            form: p => ({ t: `ล้างอาวุธของ ${p.PlayerName}?`, msg: 'ย้อนกลับไม่ได้', ok: 'ล้างอาวุธ', red: true, f: [] }) },
        // boosters
        god: { l: 'อมตะ', d: 'ไม่รับความเสียหาย', perm: 'godmode', tg: 'god' },
        noclip: { l: 'บินทะลุ (NoClip)', d: 'W A S D เดิน, Q Z ขึ้นลง, Shift ความเร็ว', perm: 'noclip', tg: 'noclip' },
        ammo: { l: 'กระสุนไม่จำกัด', d: 'ต้องถืออาวุธอยู่', perm: 'infinite_ammo', tg: 'ammo' },
        invis: { l: 'ล่องหน', d: 'คนอื่นมองไม่เห็นเรา', perm: 'invisibility', tg: 'invis' },
        cores: { l: 'Gold Cores', d: 'แกนพลังเป็นทองทั้งหมด', perm: 'golden_cores', tg: 'cores' },
        selfheal: { l: 'รักษาตัวเอง', d: 'เลือด สตามิน่า อาหาร น้ำ และม้าที่ขี่', perm: 'selfheal' },
        selfrevive: { l: 'ฟื้นชีพตัวเอง', d: 'ลุกขึ้นทันทีเมื่อหมดสติ', perm: 'selfrevive' },
        shorse: { l: 'เสกม้า', d: 'ม้าชั่วคราว ไม่บันทึกลงคอก', perm: 'spawn_horse',
            form: () => ({ t: 'เสกม้า', ok: 'เสก', f: [{ k: 'model', l: 'โมเดลม้า', ph: 'A_C_Horse_Arabian_Grey', ...MODEL }] }) },
        swagon: { l: 'เสกเกวียน', d: 'เกวียนชั่วคราว ไม่บันทึกลงคอก', perm: 'spawn_wagon',
            form: () => ({ t: 'เสกเกวียน', ok: 'เสก', f: [{ k: 'model', l: 'โมเดลเกวียน', ph: 'WAGON02X', ...MODEL }] }) },
        // teleports
        tpm: { l: 'วาร์ปไปจุดหมาย', d: 'ไปยังจุดที่ปักบนแผนที่', perm: 'tp_to_waypoint' },
        autotpm: { l: 'วาร์ปอัตโนมัติ', d: 'ปักจุดแล้ววาร์ปทันที', perm: 'tp_to_waypoint', tg: 'autotpm' },
        tpcoords: { l: 'วาร์ปไปพิกัด', d: 'ใส่ X Y Z เอง', perm: 'tp_to_coords',
            form: () => ({ t: 'วาร์ปไปพิกัด', ok: 'วาร์ป', f: ['x', 'y', 'z'].map(k => ({ k, l: k.toUpperCase(), ph: { x: '-297.48', y: '791.12', z: '118.33' }[k], pat: '-?[0-9]{1,5}(\\.[0-9]{1,4})?', err: 'ใส่ตัวเลข เช่น -297.48' })) }) },
        tpplayer: { l: 'วาร์ปไปหาผู้เล่น', d: 'ใส่ Server ID', perm: 'tp_to_player', form: () => ({ t: 'วาร์ปไปหาผู้เล่น', ok: 'วาร์ป', f: [SVID] }) },
        tpbring: { l: 'ดึงผู้เล่นมาหา', d: 'ใส่ Server ID', perm: 'bring_player', form: () => ({ t: 'ดึงผู้เล่นมาหา', ok: 'ดึง', f: [SVID] }) },
        tpsend: { l: 'ส่งผู้เล่นกลับ', d: 'กลับตำแหน่งก่อนถูกดึง', perm: 'send_player_back', form: () => ({ t: 'ส่งผู้เล่นกลับ', ok: 'ส่งกลับ', f: [SVID] }) },
        tpback: { l: 'กลับตำแหน่งล่าสุด', d: 'ของตัวแอดมินเอง', perm: 'tp_player_back' },
        guarma: { l: 'ไป / กลับ Guarma', d: 'ถ้าอยู่ Guarma จะพากลับแผ่นดินใหญ่', perm: 'teleport_to_guarma' },
        // server
        announce: { l: 'ประกาศทั้งเซิร์ฟ', d: 'ข้อความขึ้นจอทุกคน', perm: 'allow_announce',
            form: () => ({ t: 'ประกาศทั้งเซิร์ฟ', msg: 'ขึ้นเป็นแบนเนอร์กลางจอด้านบนของทุกคน (b_menu) พิมพ์ภาษาไทยได้', ok: 'ประกาศ', f: [
                { k: 'message', l: 'ข้อความ', ph: 'เช่น เซิร์ฟจะรีสตาร์ทในอีก 10 นาที', pat: '[\\s\\S]{3,200}', err: 'ใส่ 3-200 ตัวอักษร' },
                { k: 'duration', l: 'แสดงนาน', select: [['10', '10 วินาที'], ['15', '15 วินาที'], ['30', '30 วินาที'], ['5', '5 วินาที']] }] }) },
        reports: { l: 'รายงานจากผู้เล่น', d: 'ดูรายงาน รับเรื่อง และปิดเรื่อง', perm: 'view_reports_menu', nav: 'reports' },
        redeemcodes: { l: 'โค้ดรับของ', d: 'สร้างโค้ด กำหนดไอเทม เวลา และจำนวนคนรับ', perm: 'redeem_codes' },
        mailbox: { l: 'ส่งเมล / แจกของ', d: 'ส่งจดหมายพร้อมไอเทม เงิน ทอง ถึงคนเดียว คนออนไลน์ หรือทุกตัวละคร', perm: 'mailbox_send' },
        rgoto: { l: 'วาร์ปไปหาคนแจ้ง', d: '' },
        rspec: { l: 'ส่องคนที่ถูกรายงาน', d: '' },
        rbring: { l: 'ดึงคนแจ้งมาหา', d: '' },
        plants: { l: 'เพิ่มเวลาต้นไม้ฟาร์ม', d: 'ต้นไม้ b_framafk ทุกต้นในเซิร์ฟ', perm: 'extend_plants', minutes: true,
            form: () => ({ t: 'เพิ่มเวลาต้นไม้ทุกต้น', ok: 'เพิ่มเวลา', f: [{ k: 'minutes', l: 'ระยะเวลา', ph: '30m, 12h หรือ 2d', ...DURATION }] }) },
        cards: { l: 'เพิ่มเวลา Cardframafk', d: 'ทุกใบที่ใช้งานอยู่ รวมคนออฟไลน์', perm: 'extend_cards', minutes: true,
            form: () => ({ t: 'เพิ่มเวลาบัตรทุกใบ', ok: 'เพิ่มเวลา', f: [{ k: 'minutes', l: 'ระยะเวลา', ph: '30m, 12h หรือ 2d', ...DURATION }] }) },
        delhorse: { l: 'ลบม้าที่ขี่อยู่', d: 'ต้องนั่งอยู่บนม้า', perm: 'delete_horse' },
        delwagon: { l: 'ลบเกวียนที่ขับอยู่', d: 'ต้องนั่งที่คนขับ', perm: 'delete_wagon' },
        delradius: { l: 'ลบเกวียนในรัศมี', d: 'ลบทุกคันรอบตัว', perm: 'delete_wagons_radius', danger: true,
            form: () => ({ t: 'ลบเกวียนในรัศมี', ok: 'ลบ', red: true, f: [{ k: 'radius', l: 'รัศมี (เมตร)', ph: 'เช่น 20', pat: '[0-9]{1,2}', err: 'ใส่ตัวเลข 1-99' }] }) },
        cxyz: { l: 'คัดลอก X Y Z', d: 'x = .., y = .., z = ..', perm: 'get_coords' },
        cv3: { l: 'คัดลอก vector3', d: 'vector3(x, y, z)', perm: 'get_coords' },
        cv4: { l: 'คัดลอก vector4', d: 'รวมทิศทางที่หันหน้า', perm: 'get_coords' },
        chead: { l: 'คัดลอกทิศทาง', d: 'heading', perm: 'get_coords' },
        offban: { l: 'แบนผู้เล่นออฟไลน์', d: 'ใช้ Steam hex', perm: 'ban_offline', danger: true,
            form: () => ({ t: 'แบนผู้เล่นออฟไลน์', ok: 'แบน', red: true, f: [
                { k: 'id', ...STEAM_OR_ID },
                { k: 'time', l: 'ระยะเวลา', ph: '1d หรือ 0 = ถาวร', pat: '0|[0-9]{1,3}[hdwmy]', err: 'ตัวเลขตามด้วย h d w m y หรือ 0' }, BAN_REASON] }) },
        offunban: { l: 'ปลดแบน', d: 'ดูรายชื่อคนที่โดนแบน เหตุผล แล้วกดปลดได้เลย', perm: 'unban_player', nav: 'bans' },
        offwl: { l: 'เพิ่ม Whitelist', d: 'ใช้ Steam ID', perm: 'whitelist_player',
            form: () => ({ t: 'เพิ่ม Whitelist', ok: 'เพิ่ม', f: [{ k: 'steam', l: 'Steam ID', ph: 'steam:110000112345678', pat: 'steam:[0-9a-fA-F]{15}', err: 'รูปแบบ steam: ตามด้วย 15 ตัว (0-9, a-f)' }] }) },
        spots: { l: 'แบนจากจุดที่ออกล่าสุด', d: 'วงกลมบนพื้นตรงที่คนออก ชี้แล้วแบน ID หรือ Hardware', perm: 'ban_offline' },
        unbanentry: { l: 'ปลดแบน', d: '' },
        // dev tools
        sped: { l: 'เสก Ped / สัตว์', d: 'ใส่ชื่อโมเดล หรือเลือกจากรายการด้านล่าง', perm: 'devtools_menu',
            form: () => ({ t: 'เสก Ped / สัตว์', ok: 'เสก', f: [{ k: 'model', l: 'โมเดล', ph: 'A_C_Alligator_03', ...MODEL }] }) },
        sveh: { l: 'เสกเกวียน (Dev)', d: 'ใส่ชื่อโมเดล หรือเลือกจากรายการด้านล่าง', perm: 'devtools_menu',
            form: () => ({ t: 'เสกเกวียน', ok: 'เสก', f: [{ k: 'model', l: 'โมเดล', ph: 'STAGECOACH001X', ...MODEL }] }) },
        oprint: { l: 'ดูโมเดลวัตถุใกล้ตัว', d: 'แสดง hash ของวัตถุ', perm: 'devtools_menu' },
        odel: { l: 'ลบวัตถุใกล้ตัว', d: 'ลบวัตถุที่ใกล้ที่สุด', perm: 'devtools_menu', danger: true },
        laser: { l: 'Dev Laser', d: 'ชี้เพื่อดูข้อมูล entity', perm: 'devtools_menu', tg: 'laser' },
        imap: { l: 'IMAP Viewer', d: 'เปิด/ปิด IMAP รอบตัว', perm: 'devtools_menu' },
        scen: { l: 'Scenario Hash', d: 'พิมพ์ลง F8 console', perm: 'devtools_menu', tg: 'scenario' },
        interior: { l: 'Interior ID', d: 'ID ของห้องที่ยืนอยู่', perm: 'devtools_menu' },
        // time and weather (b_timesync)
        settime: { l: 'ตั้งเวลาเอง', d: 'ใส่ชั่วโมงและนาที', perm: 'time_weather', refresh: true,
            form: () => ({ t: 'ตั้งเวลาเซิร์ฟ', ok: 'ตั้งเวลา', f: [
                { k: 'hour', l: 'ชั่วโมง (0-23)', ph: 'เช่น 18', pat: '([01]?[0-9]|2[0-3])', err: 'ใส่ 0-23' },
                { k: 'minute', l: 'นาที (0-59)', ph: 'เช่น 30', pat: '[0-5]?[0-9]', err: 'ใส่ 0-59' }] }) },
        freezetime: { l: 'หยุดเวลา', d: 'นาฬิกาเซิร์ฟไม่เดิน กดอีกครั้งให้เดินต่อ', perm: 'time_weather', refresh: true },
        weather: { l: 'สภาพอากาศ', d: '', perm: 'time_weather', refresh: true },
    };
    const TIME_PRESETS = [['เช้า', 6], ['สาย', 9], ['เที่ยง', 12], ['บ่าย', 15], ['เย็น', 18], ['พลบค่ำ', 20], ['กลางคืน', 22], ['เที่ยงคืน', 0]];

    const NAV = [
        ['home', 'หน้าหลัก', 'home', 'open_menu'],
        ['players', 'ผู้เล่น', 'users', 'players_list_menu'],
        ['server', 'จัดการเซิร์ฟ', 'shield', 'admin_actions_menu'],
        ['boost', 'บูสเตอร์', 'bolt', 'boosters_menu'],
        ['tp', 'วาร์ป', 'pin', 'teleport_menu'],
        ['world', 'เวลา/อากาศ', 'sun', 'time_weather'],
        ['reports', 'รายงาน', 'flag', 'view_reports_menu'],
        ['bans', 'รายชื่อแบน', 'ban', 'unban_player|ban_hardware'],
        ['dev', 'นักพัฒนา', 'code', 'devtools_menu'],
    ];
    const TITLES = { home: 'หน้าหลัก', players: 'จัดการผู้เล่น', server: 'จัดการเซิร์ฟเวอร์', boost: 'บูสเตอร์ของแอดมิน', tp: 'วาร์ป', world: 'เวลาและสภาพอากาศ', bans: 'รายชื่อคนที่โดนแบน', reports: 'รายงานจากผู้เล่น', dev: 'เครื่องมือนักพัฒนา' };
    const TABS = [
        ['basic', 'พื้นฐาน', 'simple_actions_menu', ['spectate', 'freeze', 'revive', 'heal', 'feed', 'goto', 'goback', 'bring', 'sendback']],
        ['adv', 'ขั้นสูง', 'advanced_actions_menu', ['setjob', 'setgroup', 'unban', 'kick', 'ban', 'respawn', 'unwl']],
        ['inv', 'กระเป๋า & ของ', null, []],
        ['troll', 'แกล้ง', 'troll_actions_menu', ['tkill', 'tinvis', 'tlight', 'tfire', 'theaven', 'tragdoll', 'tstam', 'tcuff', 'thigh']],
    ];
    const GIVE = ['gitem', 'gweapon', 'gmoney', 'ggold', 'ghorse', 'gwagon'];
    const REMOVE = ['rmoney', 'rgold', 'ritems', 'rweapons'];

    // ---------------- state ----------------
    const S = { open: false, page: 'home', sel: null, tab: 'basic', filter: '', modelFilter: '', data: { players: [], perms: {}, me: {}, states: {} }, lists: { peds: [], wagons: [] }, log: [], inv: null, invFor: null, bans: null, banFilter: '', reports: null, reportTab: 'open', reportCount: 0 };
    const $ = id => document.getElementById(id);
    // 'a|b' = either permission
    const can = perm => !perm || perm === 'open_menu' || perm.split('|').some(p => S.data.perms[p] === true);
    const players = () => S.data.players || [];
    const player = () => players().find(p => p.serverId === S.sel);
    const desc = a => typeof a.d === 'function' ? a.d() : a.d;
    const tgKey = (a, p) => typeof a.tg === 'function' ? (p ? a.tg(p) : null) : a.tg;
    const PLAYER_ACTIONS = new Set([...TABS.flatMap(t => t[3]), 'openinv', ...GIVE, ...REMOVE]);

    // ---------------- rendering helpers ----------------
    const btn = (key, p) => {
        const a = A[key];
        if (!a || !can(a.perm)) return '';
        const k = tgKey(a, p);
        const on = k && S.data.states[k];
        return `<button class="act${a.danger ? ' danger' : ''}" data-act="${key}"><div><b>${esc(a.l)}</b><span>${esc(desc(a))}</span></div>${a.tg ? `<i class="sw${on ? ' on' : ''}"></i>` : ''}</button>`;
    };
    const grid = (keys, p) => { const html = keys.map(k => btn(k, p)).join(''); return html ? `<div class="acts">${html}</div>` : ''; };
    const sec = (title, sub, body) => body ? `<section class="group"><h2 class="sec">${esc(title)}${sub ? `<small>${esc(sub)}</small>` : ''}</h2>${body}</section>` : '';

    const PAGES = {
        home() {
            const list = players();
            const staff = list.filter(p => p.Group && p.Group !== 'user').length;
            const quick = [['noclip', 'fly'], ['god', 'shield'], ['tpm', 'pin'], ['selfrevive', 'heart'], ['announce', 'mega'], ['cv3', 'copy']]
                .filter(([k]) => can(A[k].perm));
            const firstName = String(S.data.me.name || '').trim().split(/\s+/)[0] || 'แอดมิน';
            return `<div class="home"><div class="stack">
                <div class="hero"><small>B ADMIN</small><h3>สวัสดี, ${esc(firstName)}</h3><p>ผู้เล่นออนไลน์ ${list.length} คน กดที่การ์ดเพื่อจัดการได้ทันที</p>
                    <div class="stats"><div><b>${list.length}</b><span>ผู้เล่นออนไลน์</span></div><div><b>${staff}</b><span>ทีมงานในเซิร์ฟ</span></div><div><b>${S.log.length}</b><span>คำสั่งที่ใช้รอบนี้</span></div></div></div>
                ${quick.length ? sec('ทางลัด', 'ใช้บ่อย', `<div class="tiles">${quick.map(([k, i]) => {
                    const a = A[k]; const on = a.tg && S.data.states[a.tg];
                    return `<button class="tile" data-act="${k}"><div class="row2"><span class="ic">${ic(i)}</span>${a.tg ? `<i class="sw${on ? ' on' : ''}"></i>` : ''}</div><b>${esc(a.l)}</b></button>`;
                }).join('')}</div>`) : ''}
                ${can('players_list_menu') ? sec('ผู้เล่นออนไลน์', `${list.length} คน`, list.length
                    ? `<div class="pcards">${list.map(p => `<button class="pcard" data-player="${p.serverId}">${av(p)}<div><b>${esc(p.PlayerName)}</b><span>ID ${p.serverId} · ${esc(p.Job)}</span></div></button>`).join('')}</div>`
                    : '<div class="empty">ยังไม่มีผู้เล่นออนไลน์</div>') : ''}
            </div>
            <aside class="feed"><h2 class="sec">กิจกรรมล่าสุด</h2>${S.log.length
                ? `<ol>${S.log.map(e => `<li class="${e.bad ? 'bad' : ''}"><span class="t">${e.t}</span><span>${esc(e.msg)}</span></li>`).join('')}</ol>`
                : '<p class="hint">ยังไม่มีกิจกรรมในรอบนี้ ปุ่มที่กดจะขึ้นที่นี่</p>'}</aside></div>`;
        },
        players() {
            const q = S.filter.toLowerCase();
            const list = players().filter(p => !q || `${p.PlayerName} ${p.serverId} ${p.name}`.toLowerCase().includes(q));
            if (!S.sel || !player()) S.sel = (list[0] || players()[0] || {}).serverId ?? null;
            const p = player();
            const tabs = TABS.filter(([k, , perm]) => k === 'inv' ? (can('give_items_menu') || can('remove_items_menu') || can('check_player_inventory')) : can(perm));
            if (!tabs.find(t => t[0] === S.tab) && tabs[0]) S.tab = tabs[0][0];
            const listHtml = list.map(x => `<button class="pitem${x.serverId === S.sel ? ' on' : ''}" data-player="${x.serverId}">${av(x)}<div><b>${esc(x.PlayerName)}</b><span>${esc(x.Job)} · ${esc(x.Group)}</span></div><span class="id">#${x.serverId}</span></button>`).join('')
                || '<p class="hint">ไม่พบผู้เล่นที่ตรงกับคำค้น</p>';
            if (!p) return `<div class="players"><div class="plist"><label class="filter"><input id="pf" placeholder="ค้นหาชื่อหรือ ID" value="${esc(S.filter)}"></label>${listHtml}</div><div class="empty">ยังไม่มีผู้เล่นออนไลน์</div></div>`;

            let body = '';
            if (S.tab === 'inv') {
                const items = S.invFor === p.serverId ? S.inv : null;
                const invList = !can('check_player_inventory') ? ''
                    : items === null ? '<p class="hint">กำลังโหลด...</p>'
                    : items === false ? '<p class="hint">ดูกระเป๋าไม่ได้</p>'
                    : items.length ? `<div class="inv">${items.map(i => `<div><b>${esc(i.label)}</b><span>${esc(i.name)} · x${i.count}</span></div>`).join('')}</div>`
                    : '<div class="empty">กระเป๋าว่าง</div>';
                body = `<div class="stack" style="gap:18px">
                    ${can('check_player_inventory') ? sec('ของในกระเป๋า', '', grid(['openinv'], p) + invList) : ''}
                    ${can('give_items_menu') ? sec('ให้ของ', '', grid(GIVE, p)) : ''}
                    ${can('remove_items_menu') ? sec('ลบของ', 'ย้อนกลับไม่ได้', grid(REMOVE, p)) : ''}</div>`;
            } else {
                const tab = TABS.find(t => t[0] === S.tab);
                body = tab ? (grid(tab[3], p) || '<p class="hint">ไม่มีปุ่มที่คุณมีสิทธิ์ใช้ในแท็บนี้</p>') : '';
            }
            const frozen = S.data.states['freeze:' + p.serverId];
            return `<div class="players">
                <div class="plist"><label class="filter"><input id="pf" placeholder="ค้นหาชื่อหรือ ID" value="${esc(S.filter)}"></label>${listHtml}</div>
                <div class="detail">
                    <div class="dhead">${av(p)}<div><h3>${esc(p.PlayerName)}</h3><div class="chips">
                        <span class="chip acc">${esc(p.Group)}</span><span class="chip">${esc(p.Job)} · ระดับ ${esc(p.Grade)}</span>
                        ${String(p.WLstatus) === 'true' ? '<span class="chip ok">Whitelist</span>' : `<span class="chip bad">Whitelist: ${esc(p.WLstatus)}</span>`}
                        ${frozen ? '<span class="chip acc">ถูกแช่แข็ง</span>' : ''}</div></div></div>
                    <dl class="info">
                        <div><dt>Server ID</dt><dd>${p.serverId}</dd></div><div><dt>Static ID</dt><dd>${esc(p.staticID)}</dd></div>
                        <div><dt>ชื่อ Steam</dt><dd>${esc(p.name)}</dd></div><div><dt>เงิน</dt><dd>${money(p.Money)}</dd></div>
                        <div><dt>ทอง</dt><dd>${money(p.Gold)}</dd></div><div><dt>Identifier</dt><dd class="m">${esc(p.SteamId)}</dd></div>
                    </dl>
                    <div class="tabs">${tabs.map(([k, l]) => `<button class="tab${k === S.tab ? ' on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
                    ${body}
                </div></div>`;
        },
        server() {
            return `<div class="stack">
                ${sec('ทั่วไป', '', grid(['announce', 'plants', 'cards', 'delhorse', 'delwagon', 'delradius']))}
                ${can('view_reports_menu') ? sec('รายงาน', '', grid(['reports'])) : ''}
                ${sec('โค้ดรับของ', 'ผู้เล่นกรอกโค้ดที่ b_setting หรือ /redeem', grid(['redeemcodes']))}
                ${sec('กล่องจดหมาย', 'ผู้เล่นเปิดดูที่ F5 > MAIL หรือ /mail คนออฟไลน์ได้ตอนเข้าเกม', grid(['mailbox']))}
                ${sec('คัดลอกพิกัดของฉัน', 'วางได้ทันทีด้วย Ctrl+V', grid(['cxyz', 'cv3', 'cv4', 'chead']))}
                ${can('offline_actions_menu') ? sec('ผู้เล่นออฟไลน์', 'ไม่ต้องให้ผู้เล่นอยู่ในเซิร์ฟ', grid(['spots', 'offban', 'offunban', 'offwl'])) : ''}</div>`;
        },
        boost: () => `<div class="stack">
            ${sec('เปิด / ปิด', '', grid(['god', 'noclip', 'ammo', 'invis', 'cores']))}
            ${sec('ตัวเอง', '', grid(['selfheal', 'selfrevive']))}
            ${sec('เสกพาหนะ', 'ชั่วคราว ไม่บันทึกลงฐานข้อมูล', grid(['shorse', 'swagon']))}</div>`,
        world() {
            const w = S.data.world;
            if (!w) return '<div class="empty">อ่านเวลาจาก b_timesync ไม่ได้ เช็คว่า b_timesync เปิดอยู่ในเซิร์ฟ</div>';
            const pad = n => String(n).padStart(2, '0');
            const types = S.data.weatherTypes || [];
            const current = types.find(t => t.name === w.weather);
            const presets = TIME_PRESETS.map(([l, h]) =>
                `<button class="act" data-act="settime" data-values='{"hour":${h},"minute":0}'><div><b>${l}</b><span>${pad(h)}:00</span></div></button>`).join('');
            const weathers = types.map(t =>
                `<button class="act${t.name === w.weather ? ' on' : ''}" data-act="weather" data-values='${esc(JSON.stringify({ name: t.name }))}'><div><b>${esc(t.label)}</b><span>${esc(t.name)}</span></div>${t.name === w.weather ? '<i class="sw on"></i>' : ''}</button>`).join('');
            return `<div class="stack">
                <div class="hero"><small>ตอนนี้ในเซิร์ฟ</small><h3>${pad(w.hour)}:${pad(w.minute)} น.</h3>
                    <p>${esc(current ? current.label : w.weather)} (${esc(w.weather)})${w.frozen ? ' · หยุดเวลาอยู่' : ''}${w.autoWeather ? ' · สภาพอากาศเปลี่ยนเองตามรอบของ b_timesync' : ''}</p></div>
                ${sec('ตั้งเวลา', 'ทุกคนในเซิร์ฟเห็นพร้อมกัน', `<div class="acts">${presets}</div>` + grid(['settime']))}
                ${sec('นาฬิกา', '', `<div class="acts"><button class="act" data-act="freezetime"><div><b>${w.frozen ? 'ให้เวลาเดินต่อ' : 'หยุดเวลา'}</b><span>นาฬิกาเซิร์ฟ${w.frozen ? 'หยุดอยู่' : 'กำลังเดิน'}</span></div><i class="sw${w.frozen ? ' on' : ''}"></i></button></div>`)}
                ${sec('สภาพอากาศ', 'ค่อย ๆ เปลี่ยนภายในไม่กี่วินาที', `<div class="acts">${weathers}</div>`)}</div>`;
        },
        bans() {
            if (S.bans === null) { loadBans(); return '<div class="empty">กำลังโหลดรายชื่อ...</div>'; }
            if (S.bans === false) return '<div class="empty">โหลดรายชื่อไม่ได้ กดปุ่มโหลดใหม่ด้านบน</div>';
            const b = S.bans;
            const when = ts => {
                if (!ts) return 'ถาวร';
                const d = new Date((ts + (b.offset || 0)) * 1000);
                return d.toLocaleString('th-TH', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
            };
            const q = S.banFilter.toLowerCase();
            const list = arr(b.bans).filter(e => !q || `${e.charName || ''} ${e.steam} ${e.staticId || ''} ${e.reason || ''}`.toLowerCase().includes(q));
            const btn = (e, kind, label) => `<button class="btn${kind === 'both' ? ' pri' : ''}" data-unban='${esc(JSON.stringify({ steam: e.steam, kind, name: e.charName || e.steam }))}'>${label}</button>`;
            const rows = list.map(e => {
                const hasId = e.idUntil !== undefined, hasHw = e.hwUntil !== undefined;
                const buttons = [
                    hasId && b.canId ? btn(e, 'id', 'ปลดแบน ID') : '',
                    hasHw && b.canHardware ? btn(e, 'hw', 'ปลดแบน Hardware') : '',
                    hasId && hasHw && b.canId && b.canHardware ? btn(e, 'both', 'ปลดทั้งหมด') : '',
                ].join('');
                return `<div class="ban-row">
                    <div class="ban-main"><b>${esc(e.charName || 'ไม่รู้ชื่อตัวละคร')}</b>
                        <div class="chips">${hasId ? `<span class="chip bad">แบน ID ถึง ${esc(when(e.idUntil))}</span>` : ''}${hasHw ? `<span class="chip bad">แบน Hardware ถึง ${esc(when(e.hwUntil))} · ${e.hwKeys || 0} รหัส</span>` : ''}</div>
                        <dl class="ban-info"><div><dt>Static ID</dt><dd>${esc(e.staticId || '-')}</dd></div><div><dt>Steam</dt><dd class="m">${esc(e.steam)}</dd></div>
                            <div><dt>เหตุผล</dt><dd>${esc(e.reason || '-')}</dd></div><div><dt>แบนโดย</dt><dd>${esc(e.bannedBy || '-')}${e.at ? ` · ${esc(when(e.at - (b.offset || 0)))}` : ''}</dd></div></dl></div>
                    <div class="ban-btns">${buttons || '<span class="hint">ไม่มีสิทธิ์ปลดแบนนี้</span>'}</div></div>`;
            }).join('');
            return `<div class="stack">
                ${b.idSupported ? '' : '<div class="empty">ฐานข้อมูลไม่มีคอลัมน์ users.banned / users.banneduntil จึงแสดงได้แค่แบน Hardware</div>'}
                <label class="filter"><input id="bf" placeholder="ค้นหาชื่อ Steam Static ID หรือเหตุผล" value="${esc(S.banFilter)}"></label>
                ${sec('คนที่โดนแบนอยู่', `${list.length} คน`, rows || '<div class="empty">ไม่มีคนที่โดนแบนอยู่</div>')}</div>`;
        },
        reports() {
            const tabs = `<div class="rp-tabs">${[['open', `ยังไม่ปิด (${S.reportCount})`], ['closed', 'ปิดแล้ว']].map(([k, l]) =>
                `<button class="btn${S.reportTab === k ? ' pri' : ''}" data-rtab="${k}">${l}</button>`).join('')}</div>`;
            if (S.reports === null) { loadReports(); return `<div class="stack">${tabs}<div class="empty">กำลังโหลดรายงาน...</div></div>`; }
            if (S.reports === false) return `<div class="stack">${tabs}<div class="empty">โหลดรายงานไม่ได้ กดปุ่มโหลดใหม่ด้านบน</div></div>`;
            const r = S.reports;
            const ago = ts => {
                const s = Math.max(0, (r.now || 0) - (ts || 0));
                if (s < 60) return 'เมื่อกี้';
                if (s < 3600) return `${Math.floor(s / 60)} นาทีที่แล้ว`;
                if (s < 86400) return `${Math.floor(s / 3600)} ชั่วโมงที่แล้ว`;
                return new Date(ts * 1000).toLocaleString('th-TH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
            };
            const STATUS = { open: ['รอแอดมิน', 'bad'], claimed: ['มีคนรับเรื่องแล้ว', 'acc'], closed: ['ปิดแล้ว', 'ok'] };
            const who = (name, id) => `${esc(name || '-')} ${id ? `<span class="chip ok">ID ${id}</span>` : '<span class="off">(ออฟไลน์)</span>'}`;
            const op = (e, o, label, pri) => `<button class="btn${pri ? ' pri' : ''}" data-report='${esc(JSON.stringify({ id: e.id, op: o }))}'>${label}</button>`;
            const act = (key, id, name, perm) => id && can(perm)
                ? `<button class="btn" data-act="${key}" data-values='${esc(JSON.stringify({ id, name: name || '' }))}'>${esc(A[key].l)}</button>` : '';
            const rows = arr(r.reports).map(e => {
                const st = STATUS[e.status] || [e.status, ''];
                const buttons = e.status === 'closed'
                    ? op(e, 'reopen', 'เปิดเรื่องใหม่')
                    : (e.status === 'open' ? op(e, 'claim', 'รับเรื่อง', true) : '') + op(e, 'close', 'ปิดเรื่อง', e.status === 'claimed')
                        + act('rgoto', e.reporterId, e.reporter, 'tp_to_player') + act('rbring', e.reporterId, e.reporter, 'bring_player')
                        + act('rspec', e.targetId, e.target, 'spectate');
                return `<div class="rp-row${e.status === 'open' ? ' open' : ''}">
                    <div class="rp-row-head"><b>#${e.id}</b><span class="chip acc">${esc(e.categoryLabel)}</span><span class="chip ${st[1]}">${esc(st[0])}${e.handledBy ? ` · ${esc(e.handledBy)}` : ''}</span><span class="t">${esc(ago(e.createdAt))}</span></div>
                    <p class="rp-text">${esc(e.message)}</p>
                    <dl class="rp-people"><div><dt>คนแจ้ง</dt><dd>${who(e.reporter, e.reporterId)}</dd></div>
                        ${e.target ? `<div><dt>คนที่ถูกรายงาน</dt><dd>${who(e.target, e.targetId)}</dd></div>` : ''}</dl>
                    <div class="rp-btns">${buttons}</div></div>`;
            }).join('');
            return `<div class="stack">${tabs}${sec(S.reportTab === 'open' ? 'รายงานที่ยังไม่ปิด' : 'ปิดแล้วล่าสุด', 'แสดงไม่เกิน 100 เรื่อง',
                rows || `<div class="empty">${S.reportTab === 'open' ? 'ไม่มีรายงานค้างอยู่' : 'ยังไม่มีรายงานที่ปิดแล้ว'}</div>`)}</div>`;
        },
        tp: () => `<div class="stack">
            ${sec('ตัวเอง', '', grid(['tpm', 'autotpm', 'tpcoords', 'tpback', 'guarma']))}
            ${sec('ผู้เล่น', 'ใช้ Server ID', grid(['tpplayer', 'tpbring', 'tpsend']))}</div>`,
        dev() {
            const q = S.modelFilter.toLowerCase();
            const pick = (list, kind) => list.filter(m => !q || m.toLowerCase().includes(q)).slice(0, 60)
                .map(m => `<button class="model" data-model="${esc(m)}" data-kind="${kind}">${esc(m)}</button>`).join('');
            return `<div class="stack">
                ${sec('เสก', '', grid(['sped', 'sveh']))}
                <section class="group"><h2 class="sec">รายการโมเดล<small>คลิกเพื่อเสก แสดงไม่เกิน 60 รายการ</small></h2>
                    <label class="filter"><input id="mf" placeholder="ค้นหาโมเดล เช่น horse, bear, wagon" value="${esc(S.modelFilter)}"></label>
                    <h2 class="sec"><small>Ped / สัตว์</small></h2><div class="models">${pick(S.lists.peds || [], 'ped') || '<span class="hint">ไม่พบ</span>'}</div>
                    <h2 class="sec"><small>เกวียน</small></h2><div class="models">${pick(S.lists.wagons || [], 'wagon') || '<span class="hint">ไม่พบ</span>'}</div>
                </section>
                ${sec('วัตถุ', '', grid(['oprint', 'odel', 'laser']))}
                ${sec('ตัวดูข้อมูล', '', grid(['imap', 'scen', 'interior']))}</div>`;
        },
    };

    function render() {
        const pages = NAV.filter(n => can(n[3]));
        if (!pages.find(n => n[0] === S.page)) S.page = 'home';
        $('rail').innerHTML = `<div class="logo">BA</div>${pages.map(([k, l, i]) => `<button class="nav${k === S.page ? ' on' : ''}" data-nav="${k}">${ic(i)}${l}${k === 'reports' && S.reportCount > 0 ? `<span class="badge">${S.reportCount}</span>` : ''}</button>`).join('')}<div class="spacer"></div><div class="esc">ESC<br>ปิดเมนู</div>`;
        $('ptitle').textContent = TITLES[S.page];
        const me = S.data.me || {};
        $('me-av').textContent = initials(me.name);
        $('me-av').style.background = `hsl(${hue(me.name || '')} 45% 34%)`;
        $('me-name').textContent = me.name || '';
        $('me-group').textContent = `${me.group || ''} · ID ${me.id ?? ''}`;

        const focused = document.activeElement && document.activeElement.id;
        if (S.loading || S.loadError) {
            $('content').innerHTML = S.loading
                ? '<div class="empty">กำลังโหลดข้อมูล...</div>'
                : `<div class="empty">โหลดข้อมูลไม่สำเร็จ: ${esc(S.loadError)}<br>กดปุ่มโหลดใหม่ด้านบน หรือกด ESC เพื่อปิด แล้วส่งข้อความใน F8 ให้ทีมดู</div>`;
            return;
        }
        $('content').innerHTML = PAGES[S.page]();
        if (focused === 'pf' || focused === 'mf' || focused === 'bf') {
            const f = $(focused);
            if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
        }
        if (S.page === 'players' && S.tab === 'inv' && S.sel && S.invFor !== S.sel && can('check_player_inventory')) loadInventory(S.sel);
    }

    function loadInventory(target) {
        S.invFor = target;
        S.inv = null;
        post('panelInventory', { target }).then(items => {
            if (S.invFor !== target) return;
            S.inv = Array.isArray(items) ? items : (items && typeof items === 'object' ? Object.values(items) : false);
            render();
        });
    }

    let bansLoading = false;
    function loadBans() {
        if (bansLoading) return;
        bansLoading = true;
        post('panelBans').then(data => {
            bansLoading = false;
            S.bans = data && typeof data === 'object' ? data : false;
            if (S.page === 'bans') render();
        });
    }

    // quiet = only update the open count (badge), used when the panel opens on another page
    let reportsLoading = false;
    function loadReports(quiet) {
        if (reportsLoading) return;
        reportsLoading = true;
        const tab = S.reportTab;
        post('panelReports', { closed: tab === 'closed' }).then(data => {
            reportsLoading = false;
            const ok = data && typeof data === 'object';
            if (ok) S.reportCount = Number(data.openCount) || 0;
            if (!quiet && tab === S.reportTab) S.reports = ok ? data : false;
            if (S.open && (S.page === 'reports' || ok)) render();
        });
    }

    function toast(msg, bad) {
        const el = document.createElement('div');
        el.className = 'toast' + (bad ? ' bad' : '');
        el.textContent = msg;
        $('toasts').prepend(el);
        setTimeout(() => el.remove(), 3500);
        while ($('toasts').children.length > 4) $('toasts').lastChild.remove();
    }
    function log(msg, bad) {
        S.log.unshift({ t: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' }), msg, bad });
        S.log = S.log.slice(0, 40);
    }

    // Lua sends an empty table as {} instead of []
    const arr = v => Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []);
    const normalize = d => ({ players: arr(d.players), perms: d.perms || {}, me: d.me || {}, states: d.states || {}, moneyItem: d.moneyItem, feedCleans: d.feedCleans,
        world: d.world || null, weatherTypes: arr(d.weatherTypes) });

    async function refresh() {
        const data = await post('panelRefresh');
        S.loading = false;
        if (!data || data.error) {
            S.loadError = data && data.error ? data.error : 'no answer from client';
            render();
            return false;
        }
        S.loadError = null;
        if (data.lists) S.lists = { peds: arr(data.lists.peds), wagons: arr(data.lists.wagons) };
        S.data = normalize(data);
        S.invFor = null;
        render();
        if (can('view_reports_menu')) loadReports(true);
        return true;
    }

    // ---------------- running actions ----------------
    async function send(key, p, values) {
        const a = A[key];
        const res = await post('panelAction', { id: key, target: p ? p.serverId : null, values: values || {} });
        if (!res) return toast('ส่งคำสั่งไม่สำเร็จ', true);
        const v = values || {};
        const detail = key === 'weather' ? ` ${v.name}` : key === 'settime' ? ` ${String(v.hour).padStart(2, '0')}:${String(v.minute || 0).padStart(2, '0')}` : '';
        const label = p ? `${a.l}: ${p.PlayerName}` : a.l + detail;
        if (!res.ok) {
            const msg = res.error === 'noperms' ? 'คุณไม่มีสิทธิ์ใช้คำสั่งนี้' : String(res.error || 'ทำไม่สำเร็จ').replace(/~[a-z0-9]+~/gi, '');
            log(`${label} (${msg})`, true);
            return toast(msg, true);
        }
        log(label);
        if (res.closed) return;
        if (res.states) S.data.states = res.states;
        toast(`ส่งคำสั่งแล้ว: ${label}`);
        if (key === 'openinv') return;
        if (a.refresh) setTimeout(refresh, 900);
        if (key === 'unbanentry') setTimeout(() => { S.bans = null; render(); }, 900);
        render();
    }

    function run(key) {
        const a = A[key];
        if (a.nav) { S.page = a.nav; S.bans = null; S.banFilter = ''; S.reports = null; return render(); }
        const p = PLAYER_ACTIONS.has(key) ? player() : null;
        if (PLAYER_ACTIONS.has(key) && !p) return toast('เลือกผู้เล่นก่อน', true);
        if (!a.form) return send(key, p);
        openForm(key, a.form(p), p);
    }

    function openForm(key, f, p) {
        const a = A[key];
        const m = $('modal');
        m.innerHTML = `<form id="mform" novalidate><h3>${esc(f.t)}</h3>${f.msg ? `<p class="msg">${esc(f.msg)}</p>` : ''}
            ${f.f.map(x => `<div class="field"><label for="f-${x.k}">${esc(x.l)}</label>${x.select
                ? `<select id="f-${x.k}">${x.select.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select>`
                : `<input id="f-${x.k}" placeholder="${esc(x.ph || '')}" autocomplete="off">`}<div class="err" id="e-${x.k}"></div></div>`).join('')}
            <div class="mrow"><span class="perm">${esc(a.perm || '')}</span><button type="button" class="btn" id="mcancel">ยกเลิก</button><button type="submit" class="btn ${f.red ? 'red' : 'pri'}">${esc(f.ok)}</button></div></form>`;
        m.hidden = false;
        (m.querySelector('input, select') || m.querySelector('button[type=submit]')).focus();
        $('mcancel').onclick = closeModal;
        $('mform').onsubmit = e => {
            e.preventDefault();
            const values = Object.assign({}, f.values);
            let good = true;
            f.f.forEach(x => {
                const v = $('f-' + x.k).value.trim();
                const ok = x.select || new RegExp(`^(?:${x.pat})$`).test(v);
                $('e-' + x.k).textContent = ok ? '' : x.err;
                if (!ok) good = false;
                values[x.k] = v;
            });
            if (!good) return;
            if (a.minutes) values.minutes = toMinutes(values.minutes);
            closeModal();
            send(key, p, values);
        };
    }
    const REPORT_OPS = { claim: 'รับเรื่อง', close: 'ปิดเรื่อง', reopen: 'เปิดเรื่องใหม่' };
    async function updateReport(v) {
        const res = await post('panelReportUpdate', { id: v.id, op: v.op });
        const label = `${REPORT_OPS[v.op]} รายงาน #${v.id}`;
        if (!res || !res.ok) {
            const msg = res && res.error === 'noperms' ? 'คุณไม่มีสิทธิ์ใช้คำสั่งนี้' : (res && res.error) || 'ทำไม่สำเร็จ';
            log(`${label} (${msg})`, true);
            return toast(msg, true);
        }
        log(label);
        toast(label);
        S.reports = null;
        render();
    }

    function closeModal() { $('modal').hidden = true; $('modal').innerHTML = ''; }

    // ---------------- events ----------------
    $('app').addEventListener('click', e => {
        const t = e.target.closest('[data-nav],[data-act],[data-player],[data-tab],[data-model],[data-unban],[data-report],[data-rtab]');
        if (!t) return;
        if (t.dataset.rtab) { S.reportTab = t.dataset.rtab; S.reports = null; return render(); }
        if (t.dataset.report) return updateReport(JSON.parse(t.dataset.report));
        if (t.dataset.unban) {
            const v = JSON.parse(t.dataset.unban);
            const what = { id: 'ปลดแบน ID', hw: 'ปลดแบน Hardware', both: 'ปลดแบนทั้ง ID และ Hardware' }[v.kind];
            return openForm('unbanentry', { t: `${what}?`, msg: `${v.name} (${v.steam})`, ok: 'ปลดแบน', f: [], values: { steam: v.steam, kind: v.kind } }, null);
        }
        if (t.dataset.nav) { S.page = t.dataset.nav; if (S.page === 'bans') S.bans = null; if (S.page === 'reports') S.reports = null; render(); }
        else if (t.dataset.act && t.dataset.values) send(t.dataset.act, null, JSON.parse(t.dataset.values));
        else if (t.dataset.act) run(t.dataset.act);
        else if (t.dataset.player) { S.sel = Number(t.dataset.player); S.page = 'players'; render(); }
        else if (t.dataset.tab) { S.tab = t.dataset.tab; render(); }
        else if (t.dataset.model) send(t.dataset.kind === 'wagon' ? 'sveh' : 'sped', null, { model: t.dataset.model });
    });
    $('app').addEventListener('input', e => {
        if (e.target.id === 'pf') { S.filter = e.target.value; render(); }
        if (e.target.id === 'mf') { S.modelFilter = e.target.value; render(); }
        if (e.target.id === 'bf') { S.banFilter = e.target.value; render(); }
    });
    $('q').addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        const id = Number(e.target.value.trim());
        const p = players().find(x => x.serverId === id);
        if (!p) return toast(`ไม่พบผู้เล่น ID ${e.target.value.trim() || '-'}`, true);
        S.sel = p.serverId; S.page = 'players'; e.target.value = ''; render();
    });
    $('refresh').addEventListener('click', async () => {
        S.loading = true; S.bans = null; S.reports = null; render();
        if (await refresh()) toast('โหลดข้อมูลใหม่แล้ว');
    });
    $('close').addEventListener('click', () => post('panelClose'));
    // ESC always gives the mouse back, even if the panel failed to show
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        if ($('report-root') && !$('report-root').hidden) return; // ui_report.js closes the report form
        if (!$('modal').hidden) return closeModal();
        post('panelClose');
    });

    window.addEventListener('message', e => {
        const msg = e.data || {};
        if (msg.type !== 'panel') return;
        if (msg.action === 'open') {
            S.open = true;
            S.loading = true;
            S.loadError = null;
            S.invFor = null;
            $('panel-root').hidden = false;
            post('panelReady');
            render();
            refresh();
        } else if (msg.action === 'reportsChanged') {
            if (S.page === 'reports') S.reports = null;
            loadReports(S.page !== 'reports');
        } else if (msg.action === 'close') {
            S.open = false;
            closeModal();
            $('panel-root').hidden = true;
        }
    });

    // tells client/panel.lua the page and this script loaded (shown in F8 as "[b_admin] UI page loaded")
    post('panelLoaded');
})();
