window.CATALOG = [
    {
        group: "ช่าง",
        items: [
            { id: "b_forge", name: "เตาหลอม", how: "ลากเศษแร่ใส่ถ้วย ทอง 15 เหล็ก 25 ทองแดง 35 แล้วลากถ้วยเข้าเตา เทลงบล็อก", preview: "screens/b_forge/preview.html" },
            { id: "b_smelt", name: "ทั่งตีเหล็ก", how: "คลิกแท่งบนทั่ง 100 ครั้ง ได้ลำกล้อง โครง พานท้าย หรือหัวธนู", preview: "screens/b_smelt/index.html", open: { action: "open", need: 100, volume: 0.12 } },
            { id: "b_handcraft", name: "โต๊ะคราฟมือ", how: "ลากของวางบนโต๊ะให้ตรงสูตร ธนูใช้กิ่งไม้ 3 เชือกใช้ใบไม้ 5", preview: "screens/b_handcraft/mock.html" },
            { id: "b_crafting", name: "โต๊ะเมนู", how: "เพชรที่โต๊ะช่าง กุญแจผี ลูกธนู ไดนาไมต์ที่โต๊ะทั่วไป พลาดแล้วเสียวัตถุดิบ", preview: "screens/b_crafting/index.html" },
            { id: "b_camp", name: "กองไฟ", how: "คราฟกองไฟจากสกิลเชฟ วางลงพื้น แล้วลากของเข้าช่องเพื่อทำอาหารหรือยา", preview: "screens/b_camp/index.html" },
            { id: "b_lockpick", name: "งัดกุญแจ", how: "มินิเกมงัดที่ใช้ร่วมกับสคริปต์อื่น กดปุ่มบนแถบพรีวิวเพื่อเริ่ม", preview: "screens/b_lockpick/preview.html" },
            { id: "b_progressbar", name: "หลอดทำงาน", how: "หลอดเวลากลางจอ ที่สคริปต์อื่นเรียกใช้ตอนขุด ตัด หรือคราฟ", preview: "screens/b_progressbar/preview.html" }
        ]
    },
    {
        group: "ทำมาหากิน",
        items: [
            { id: "b_fish", name: "ตกปลา", how: "ใช้เบ็ดในเขตตกปลา แล้วเอาปลาไปขายที่ Fish Trader", preview: "screens/b_fish/index.html", messages: [{ action: "tension", show: true, value: 42, label: "สายเบ็ด", status: "ตึงพอดี", side: 1 }] },
            { id: "b_allfarmer", name: "ปลูกผัก", how: "ซื้อเมล็ด ปลูกในแปลง รอโต แล้วเก็บไปขาย", preview: "screens/b_allfarmer/index.html", messages: [{ action: "growthStatus", visible: true, stage: 2, percent: 60, waterPercent: 40, fertilizerPercent: 0, cropLabel: "แคร์รอต", stageName: "กำลังโต", isOwner: true }, { action: "growthPosition", visible: true, x: 0.35, y: 0.45 }] },
            { id: "b_animal", name: "เลี้ยงหมูและวัว", how: "ซื้อที่พ่อค้าสัตว์ เรียกออกคอก ให้อาหาร อาบน้ำ ฉีดยา แล้วพาไปขายในวง", preview: "screens/b_animal/index.html" },
            { id: "b_goat", name: "เลี้ยงแพะ", how: "ซื้อแพะที่ Rhodes ขี่ไปกินหญ้าและน้ำ อาหารกับน้ำถึง 50% แล้วกด R รีดนม ได้ 5 ครั้ง", preview: "screens/b_goat/index.html" }
        ]
    },
    {
        group: "เมือง",
        items: [
            { id: "b_noticeboard", name: "บอร์ดประกาศ", how: "บอร์ดทุกเมืองใหญ่ อ่านและติดประกาศขายของ", preview: "screens/b_noticeboard/index.html" },
            { id: "b_mailbox", name: "ตู้จดหมาย", how: "รับของ เงิน ม้า หรือเกวียนที่แอดมินหรือระบบส่งให้", preview: "screens/b_mailbox/index.html", messages: [{ action: "openMailbox", data: { now: 1700000000, mails: [{ id: 1, subject: "ของจากร้านพอยต์", sender: "ระบบ", body: "ของที่ซื้อมาถึงแล้ว กดรับได้เลย", read: false, pending: true, at: 1699990000, money: 50, items: [{ label: "ขนมปัง", count: 2 }] }] } }] },
            { id: "b_topup", name: "เติมเงิน", how: "สแกนพร้อมเพย์ ส่งสลิป แต้มเข้าตัว แล้วซื้อของในร้าน รับของทางตู้จดหมาย", preview: "screens/b_topup/index.html", messages: [{ action: "openShop", data: { configured: true, points: 250, pointName: "พอยต์", maxSlipKB: 200, packages: [{ index: 1, points: 100, baht: 100 }, { index: 2, points: 550, baht: 500 }], products: [], orders: [], categories: [] } }] },
            { id: "b_redeemcode", name: "โค้ดของขวัญ", how: "แอดมินสร้างโค้ด ผู้เล่นกรอกแล้วได้ของ", preview: "screens/b_redeemcode/index.html", messages: [{ action: "openRedeem" }] },
            { id: "b_gacha", name: "กล่องสุ่ม", how: "ใช้ไอเท็มกล่อง ดูของรางวัล แล้วหมุนแถบเพื่อรับของ", preview: "screens/b_gacha/preview.html" },
            { id: "b_bank", name: "ธนาคาร", how: "ฝากถอน ดูประวัติ และอัปเกรดตู้เซฟด้วยเควส", folder: "แก้ก้อนล็อค/b_bank", preview: "screens/b_bank/index.html", messages: [{ action: "quest", quest: { title: "ตู้เซฟ", text: "ฝากเงินให้ครบขั้น", step: 2, total: 4, items: [] } }] },
            { id: "b_dream", name: "หมอดู", how: "จ่ายเงินให้หมอดู ส่งข้อความเข้าความฝันของคนอื่น", preview: "screens/b_dream/index.html", messages: [{ action: "teller", data: { money: 80, tarot: { readyIn: 0 }, dream: true, tiers: [{ id: "short", label: "ความฝันสั้น", price: 10 }, { id: "long", label: "ความฝันยาว", price: 25 }] } }] },
            { id: "b_barbershop", name: "ร้านตัดผม", how: "เปลี่ยนผม หนวด และคิ้ว", preview: "screens/b_barbershop/index.html", messages: [{ action: "open", shop: "ร้านตัดผม", owned: { hair: { style: 1 } }, catalog: { parts: [{ id: "hair", label: "ผม", styles: [[], []], noneLabel: "โล้น", prices: { style: 5, color: 2 } }, { id: "beard", label: "หนวด", styles: [[]], prices: { style: 3, color: 1 } }] } }] },
            { id: "b_clothing", name: "ร้านเสื้อผ้า", how: "เปลี่ยนเสื้อ กางเกง แขน และขา", folder: "แก้ก้อนล็อค/b_clothing", preview: "screens/b_clothing/index.html", messages: [{ action: "open", shop: "ร้านเสื้อผ้า", gender: "male", owned: { meta: {}, body: {}, mp: {} }, catalog: { tabs: { mp: "ชุด", body: "ร่างกาย", meta: "เครื่องประดับ" }, groups: [], palettes: [], tintPrice: 1, mp: [], body: [], meta: [] } }] },
            { id: "b_clothwheel", name: "ถอดเสื้อผ้า", how: "วงล้อเลือกชิ้นที่จะถอดหรือใส่ จากคำสั่งเสื้อผ้าของตัวละคร", preview: "screens/b_clothwheel/index.html", messages: [{ action: "open", items: [{ label: "เสื้อ" }, { label: "หมวก", hasItems: true, items: [{ label: "ถอดหมวก" }, { label: "ใส่หมวก" }] }, { label: "ถุงมือ" }] }] }
        ]
    },
    {
        group: "คน กฎ และสกิล",
        items: [
            { id: "b_menu", name: "เมนูเลือก", how: "เมนูที่ร้านและ NPC เปิดให้เลือก", preview: "screens/b_menu/index.html", messages: [{ action: "open", title: "ร้านค้าทั่วไป", subtitle: "เลือกอย่างใดอย่างหนึ่ง", options: [{ id: "bread", label: "ขนมปัง", description: "$2" }, { id: "water", label: "น้ำ", description: "$1" }, { id: "cancel", label: "ยกเลิก" }] }] },
            { id: "b_skills", name: "สกิล", how: "เก็บ EXP แล้วอัปสาย Work หรือ Specialist กดเปิดต้นไม้สกิลในพรีวิว", preview: "screens/b_skills/preview.html" },
            { id: "b_outlaw", name: "สายโจร", how: "ตาเหยี่ยว ล้วงกระเป๋า ตามรอย และวางรังลับด้วย /hideout", preview: "screens/b_outlaw/index.html", messages: [{ action: "pick:start", settings: { need: 1, maxWrong: 2, jostleMoves: 1, jostleEvery: [9000, 12000], loudSpeed: 800, speedNoise: 0.02, noiseDecay: 8, stillSpeed: 30, feelTime: 700, timeLimit: 20000 }, items: [{ name: "เงิน" }, { name: "นาฬิกา" }, { name: "หิน" }], text: { title: "ล้วงกระเป๋า", noise: "เสียงดัง", hint: "คลำช้า ๆ แล้วกดค้าง" } }] },
            { id: "b_police", name: "ตำรวจ", how: "เข้าเวร คลังอาวุธ ค้นตัว ปรับและขัง ใบประกาศจับ", preview: "screens/b_police/index.html", messages: [{ action: "open", canApply: true, targetName: "Arthur", data: { list: [{ id: 1, label: "ปล้นร้าน", fine: 50, jail: 10, createdBy: "สนธยา" }, { id: 2, label: "ทำร้ายร่างกาย", fine: 25, jail: 0 }], canCreate: true, canManageAll: true, canFine: true, canJail: true, myCharId: 1, maxFine: 500, maxJail: 60 } }] },
            { id: "b_medcall", name: "เรียกหมอ", how: "คนหมดสติเรียกหมอ คนมีสกิลพิทักษ์ชีวันรับเคสแล้วไปชุบ", preview: "screens/b_medcall/index.html", messages: [{ action: "menuOpen", text: { title: "เรียกหมอ", subtitle: "เคสที่รอ", empty: "ไม่มีเคส", close: "Esc ปิด", dutyOn: "เข้าเวร", dutyOff: "ออกเวร" } }, { action: "menu", duty: true, cases: [{ name: "Arthur", dist: 120, medic: false }, { name: "Sadie", dist: 40, medic: true }] }] },
            { id: "b_wound", name: "บาดแผล", how: "หมอตรวจร่างกายคนอื่นเป็นโฮโลแกรม แล้วเล่นมินิเกมฉีดยา", folder: "แก้ก้อนล็อค/b_wound", preview: "screens/b_wound/index.html" },
            { id: "b_bankrob", name: "ปล้นธนาคาร", how: "จี้พนักงาน เปิดประตูทีละบาน แล้วเก็บของในตู้เซฟ", folder: "แก้ก้อนล็อค/b_bankrob", preview: "screens/b_bankrob/index.html", messages: [{ action: "brakeKey", key: "E", windowMs: 4000, label: "เบรก" }] },
            { id: "b_trainrob", name: "ปล้นรถไฟ", how: "หยุดรถไฟขบวนปล้น งัดตู้เซฟ แล้วเก็บถุงของ", folder: "แก้ก้อนล็อค/b_trainrob", preview: "screens/b_trainrob/index.html", messages: [{ action: "brakeShow", label: "หยุดรถไฟ" }, { action: "brakeKey", key: "F", windowMs: 3500 }] },
            { id: "b_buffalofight", name: "ชนควาย", how: "สังเวียนชนควาย มีพนัน", folder: "แก้ก้อนล็อค/b_buffalofight", preview: "screens/b_buffalofight/index.html", messages: [{ action: "open", money: 200, rooms: [] }] },
            { id: "b_tamin", name: "ทามิน", how: "บทบาทในเมืองหมอก เลือดกลางวันกลางคืนต่างกัน ดูดวิญญาณและฉีกหัวใจ", preview: "screens/b_tamin/index.html", messages: [{ action: "open", data: { maxHearts: 6, members: [{ name: "ราตรี", heartsLost: 2, online: true, serverId: 12 }], candidates: [{ name: "คนแปลกหน้า", serverId: 8, distance: 3 }] } }] },
            { id: "b_gunspin", name: "หมุนปืน", how: "รายการท่าหมุนปืนโชว์ทางซ้ายจอ กดเลขเพื่อเล่นท่า", preview: "screens/b_gunspin/index.html", messages: [{ action: "show", title: "หมุนปืน", hint: "กดเลขเพื่อเล่นท่า", tricks: ["หมุนนิ้ว", "ควงหลัง", "โยนรับ"] }] },
            { id: "b_textscene", name: "ข้อความในฉาก", how: "พิมพ์ /textscene เขียน do notice chalk หรือ paint แล้วแปะบนผนังหรือพื้น", folder: "แก้ก้อนล็อค/b_textscene", preview: "screens/b_textscene/index.html", messages: [{ action: "init", styles: [{ id: "do", label: "do" }, { id: "notice", label: "ประกาศ" }, { id: "chalk", label: "ชอล์ก" }], durations: [{ id: "hour", label: "1 ชั่วโมง" }], maxLength: 80, maxLines: 4 }, { action: "editor", admin: false }] },
            { id: "b_chat", name: "แชท", how: "ช่องแชทของเซิร์ฟเวอร์", folder: "แก้ก้อนล็อค/b_chat", preview: "screens/b_chat/index.html", messages: [{ action: "nearbyMessage", message: { author: "Arthur", text: "เย็นนี้มีงานที่บาร์" } }, { action: "open" }] },
            { id: "b_terms", name: "ข้อตกลง", how: "เข้าเซิร์ฟเวอร์ครั้งแรกต้องกดยอมรับ เวอร์ชันใหม่ต้องยอมรับอีกครั้ง", preview: "screens/b_terms/index.html" },
            { id: "b_status", name: "สถานะมุมจอ", how: "ป้ายเขตและสถานะมุมขวาบน รวมอาการบาดเจ็บหลังถูกชุบ", preview: "screens/b_status/index.html", messages: [{ action: "status", label: "วาเลนไทน์", color: "#7fa65a" }, { action: "injury", seconds: 90, total: 180 }, { action: "wanted", count: 1, reward: 50 }] },
            { id: "b_notifications", name: "แจ้งเตือน", how: "กล่องข้อความที่สคริปต์อื่นเรียกใช้", preview: "screens/b_notifications/index.html", messages: [{ action: "configure", position: "top-right", maximumVisible: 4 }, { action: "showNotification", kind: "success", title: "คราฟสำเร็จ", text: "ได้ธนู 1 กระบอก", duration: 60000 }] },
            { id: "gitbook", name: "คู่มือในเกม", how: "หนังสือคู่มือผู้เล่น ทั้งงานขาว งานดำ และกฎ อยู่นอกโฟลเดอร์ redm", preview: "screens/gitbook/index.html" }
        ]
    },
    {
        group: "ระบบหลังบ้าน",
        items: [
            { id: "b_admin", name: "เมนูแอดมิน", how: "เมนูของทีมงาน ไม่ใช่ของผู้เล่น", preview: "screens/b_admin/ui.html", messages: [{ type: "panel", action: "open" }] },
            { id: "b_setting", name: "ตั้งค่าผู้เล่น", how: "หน้าตั้งค่าในเกม", folder: "งาน/b_setting", preview: "screens/b_setting/index.html" }
        ]
    }
];
