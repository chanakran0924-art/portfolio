const resource = typeof GetParentResourceName === "function" ? GetParentResourceName() : "b_buffalofight";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => document.querySelectorAll(selector);

const RESULT_TEXT = { hit: "โดน", blocked: "บล็อกไว้", miss: "หลบได้" };
const TEAM_NAME = { 1: "ทีม A", 2: "ทีม B" };
const STATE_TEXT = { lobby: "รอคน", select: "เลือกควาย", fight: "กำลังสู้" };

// filled by the "config" message from lua
const cfg = {
    buffalo: [], moves: [], min: 0, max: 0, fee: 0, maxPerTeam: 4, nameMax: 24, passwordMax: 12,
    staminaMax: 100, forfeitKey: "R", myId: null,
};

const view = {
    match: null,
    myIndex: null,
    endsAt: 0,
    cooldowns: {},       // [moveId] = { until, total } in Date.now() time
    blocking: false,
    money: 0,
    mode: 1,             // mode picked on the create screen
    busy: false,
    lobby: null,         // our room while the select screen is open
    selectEndsAt: 0,
    myPick: null,        // buffalo id picked on the select screen, shown before the server echoes it
    hover: null,         // buffalo id under the mouse on the select screen
};

function post(name, data = {}) {
    return fetch(`https://${resource}/${name}`, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify(data),
    }).then((response) => response.json()).catch(() => null);
}

function money(value) {
    return "$" + Math.floor(value || 0).toLocaleString("en-US");
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function moveById(id) {
    return cfg.moves.find((move) => move.id === id);
}

function buffaloById(id) {
    return cfg.buffalo.find((buffalo) => buffalo.id === id);
}

/** our team and entry in a room, or null */
function findMe(room) {
    if (!room) return null;
    for (let index = 0; index < room.teams.length; index += 1) {
        const member = room.teams[index].find((entry) => entry.source === cfg.myId);
        if (member) return { team: index + 1, member };
    }
    return null;
}

// ---------------------------------------------------------------- buffalo pictures

// silhouettes drawn for this resource, used when a buffalo has no card image
const TAIL = "M22 70C12 74 10 86 16 96L20 94C16 86 18 78 26 76Z";
const SHAPES = {
    bison: {
        body: "M22 78C18 60 26 42 46 36C58 20 84 12 108 18C126 22 138 32 146 44L160 46C174 48 184 58 184 70C184 82 176 90 166 92L158 94C156 102 148 106 142 100L138 94L134 120L124 120L120 96L84 98L80 121L70 121L67 98C54 98 46 104 44 121L34 121L34 96C26 92 22 86 22 78Z",
        extra: "M152 46C154 36 162 32 168 36C162 38 160 42 160 48ZM160 90L156 108L168 94Z",
        eye: [168, 60],
    },
    bull: {
        body: "M26 72C24 58 34 48 52 46C72 38 104 36 126 40C138 42 146 48 152 54L166 56C178 58 186 66 184 76C182 84 176 88 168 88L162 90C160 98 152 100 148 94L142 90L138 120L128 120L124 94L82 96L78 121L68 121L66 96C54 96 48 102 46 121L36 121L36 94C30 88 26 80 26 72Z",
        extra: "M158 54C160 40 172 30 186 32C176 36 168 44 166 56Z",
        eye: [170, 66],
    },
    ox: {
        body: "M20 74C20 60 32 52 50 50C76 44 110 44 132 46C142 48 150 52 156 58L168 60C178 62 184 70 182 80C180 86 174 90 168 90L162 92C160 99 152 101 148 96L142 92L140 121L130 121L126 96L80 98L76 121L66 121L64 98C52 98 44 104 42 121L32 121L32 96C24 90 20 82 20 74Z",
        extra: "M156 58C150 44 156 30 170 26C164 34 162 44 164 56ZM164 58C172 48 186 46 196 52C186 52 176 56 170 62Z",
        eye: [170, 70],
    },
};

function buffaloSvg(buffalo) {
    const shape = SHAPES[buffalo.shape] || SHAPES.bison;
    const color = buffalo.color || "#5a3b24";
    return `<svg viewBox="0 0 200 130">`
        + `<ellipse cx="100" cy="123" rx="78" ry="5" fill="rgba(0,0,0,0.35)"/>`
        + `<path d="${TAIL}" fill="${color}" stroke="rgba(0,0,0,0.6)" stroke-width="2"/>`
        + `<path d="${shape.body}" fill="${color}" stroke="rgba(0,0,0,0.6)" stroke-width="2"/>`
        + `<path d="${shape.extra}" fill="#e9dcc2" stroke="rgba(0,0,0,0.6)" stroke-width="1.5"/>`
        + `<circle cx="${shape.eye[0]}" cy="${shape.eye[1]}" r="2.4" fill="#111"/>`
        + `</svg>`;
}

/** fills an art box with the card image, or the silhouette on a tinted background */
function setArt(node, buffalo) {
    node.classList.toggle("empty", !buffalo);
    if (!buffalo) {
        node.textContent = "?";
        node.style.background = "";
        return;
    }
    if (buffalo.image) {
        node.innerHTML = `<img class="card-img" src="${buffalo.image}" alt="">`;
        node.style.background = "transparent";
    } else {
        node.innerHTML = buffaloSvg(buffalo);
        node.style.background = `radial-gradient(circle at 50% 60%, ${buffalo.accent || "#c8873e"}66, transparent 70%)`;
    }
}

// ---------------------------------------------------------------- battle hud

const board = { matchId: null, rows: [] }; // rows[index] = refs of one fighter row, built once per match

function myFighter() {
    return view.match && view.myIndex ? view.match.fighters[view.myIndex - 1] : null;
}

function setMatch(match, myIndex) {
    const isNew = !view.match || !match || view.match.id !== match.id;
    view.match = match;
    view.myIndex = myIndex || null;
    if (!match) return;
    view.endsAt = Date.now() + (match.remaining || 0);
    if (isNew) {
        view.cooldowns = {};
        view.blocking = false;
        $("#log").textContent = "";
    }
}

function buildBoard() {
    const match = view.match;
    board.matchId = match.id;
    board.rows = [];
    $$("#board .team").forEach((column) => { column.textContent = ""; });
    match.fighters.forEach((fighter, index) => {
        const row = el("div", "fighter" + (view.myIndex === index + 1 ? " mine" : ""));
        const who = el("div", "who");
        const tag = el("span", "tag hidden");
        who.append(el("span", "buffalo", fighter.buffalo.name), el("span", "player muted", fighter.name), tag);

        const hpBar = el("div", "bar hp");
        const hpFill = el("div", "fill");
        const hpValue = el("span", "value");
        hpBar.append(hpFill, hpValue);

        const stBar = el("div", "bar stamina");
        const stFill = el("div", "fill");
        stBar.appendChild(stFill);

        const float = el("span", "float hidden");
        row.append(who, hpBar, stBar, float);
        $(`#board .team[data-team="${fighter.team}"]`).appendChild(row);
        board.rows[index] = { row, tag, hpFill, hpValue, stFill, float };
    });
}

/** writes hp / stamina / tags into the rows that already exist */
function updateBoard() {
    const match = view.match;
    if (!match) return;
    if (board.matchId !== match.id || board.rows.length !== match.fighters.length) buildBoard();

    match.fighters.forEach((fighter, index) => {
        const refs = board.rows[index];
        const hp = Math.max(0, fighter.hp);
        refs.row.classList.toggle("down", !!fighter.ko);
        refs.hpFill.style.width = (hp / fighter.maxHp) * 100 + "%";
        refs.hpValue.textContent = `${hp} / ${fighter.maxHp}`;
        refs.stFill.style.width = (fighter.stamina / cfg.staminaMax) * 100 + "%";
        const tag = fighter.ko ? "ko" : fighter.blocking ? "block" : null;
        refs.tag.className = "tag" + (tag ? ` ${tag}` : " hidden");
        refs.tag.textContent = tag === "ko" ? "ล้ม" : tag === "block" ? "บล็อก" : "";
    });

    $("#turn").textContent = match.phase === "starting" ? "เตรียมตัว" : match.phase === "fight" ? "เวลา" : "จบ";
    const banner = $("#banner");
    banner.classList.toggle("hidden", match.phase !== "ended");
    if (match.phase === "ended") {
        banner.textContent = (match.winner ? `${TEAM_NAME[match.winner]} ชนะ!` : "เสมอ") + (match.reason ? ` (${match.reason})` : "");
    }
    if (match.phase === "starting" && !$("#log").textContent) $("#log").textContent = "กำลังแปลงร่างเป็นควาย...";
}

function floatText(index, text, miss) {
    const refs = board.rows[index - 1];
    if (!refs) return;
    const node = refs.float;
    node.classList.remove("hidden");
    node.classList.toggle("miss", miss);
    node.textContent = text;
    // restart the animation
    node.style.animation = "none";
    void node.offsetWidth;
    node.style.animation = "";
}

// main move in the bottom right corner, the others on an arc around it (px inside #skills)
const WHEEL = (() => {
    const cx = 310, cy = 280, radius = 150;
    const slots = [{ x: cx, y: cy }];
    [180, 135, 90].forEach((deg) => {
        const rad = (deg * Math.PI) / 180;
        slots.push({ x: Math.round(cx + radius * Math.cos(rad)), y: Math.round(cy - radius * Math.sin(rad)) });
    });
    return slots;
})();

const ICONS = {
    charge: '<svg class="icon" viewBox="0 0 64 64" fill="currentColor"><path d="M2 24h14M0 34h16M2 44h14" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M30 30c-6-4-8-12-5-20 3 7 8 10 14 11h10c6-1 11-4 14-11 3 8 1 16-5 20l-3 22c0 4-3 6-7 6h-8c-4 0-7-2-7-6z"/></svg>',
    gore: '<svg class="icon" viewBox="0 0 64 64" fill="currentColor"><path d="M12 56C4 40 8 18 30 6c-8 14-6 30 6 40l-6 4c-6 2-12 4-18 6z"/><path d="M40 20l18-10M44 30l18-6M46 40l16-2" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>',
    block: '<svg class="icon" viewBox="0 0 64 64" fill="currentColor"><path d="M32 4l24 9v17c0 15-10 26-24 30C18 56 8 45 8 30V13z"/><path d="M20 26c3 2 6 3 12 3s9-1 12-3l-3 12c-2 6-6 9-9 9s-7-3-9-9z" fill="rgba(0,0,0,0.35)"/></svg>',
    dodge: '<svg class="icon" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 50C14 26 32 14 52 18"/><path d="M42 8l12 10-10 12"/><path d="M8 34c4-6 8-10 14-13" opacity="0.5"/><path d="M10 20c3-3 6-5 10-6" opacity="0.3"/></svg>',
};

let orbs = []; // { move, orb, cd, cdText } built once, the wheel never changes

function buildSkills() {
    const list = $("#skill-list");
    list.textContent = "";
    orbs = cfg.moves.map((move, index) => {
        const slot = WHEEL[index] || WHEEL[WHEEL.length - 1];
        const orb = el("div", `skill ${move.id}` + (index === 0 ? " main" : ""));
        orb.style.left = slot.x + "px";
        orb.style.top = slot.y + "px";
        orb.innerHTML = ICONS[move.id] || ICONS.charge;
        const cd = el("span", "cd");
        const cdText = el("span", "cd-text");
        orb.append(cd, cdText, el("span", "key", move.key), el("span", "cost", move.hold ? `${move.stamina}+` : String(move.stamina)), el("span", "label", move.label));
        list.appendChild(orb);
        return { move, orb, cd, cdText };
    });
    $("#skill-hint").textContent = cfg.moves.map((move) => `${move.key} ${move.label}`).join("  ·  ") + `  ·  ${cfg.forfeitKey} ค้าง ยอมแพ้`;
    $("#forfeit span").textContent = `${cfg.forfeitKey} ค้าง`;
}

/** stamina dimming, block glow and title: on stats, block and phase changes */
function updateSkillState() {
    const match = view.match;
    const me = myFighter();
    const box = $("#skills");
    box.classList.toggle("hidden", !me || match.phase === "ended");
    if (!me) return;
    const fighting = match.phase === "fight" && !me.ko;
    orbs.forEach(({ move, orb }) => {
        orb.classList.toggle("off", !fighting || me.stamina < move.stamina);
        orb.classList.toggle("active", move.id === "block" && view.blocking);
    });
    $("#skill-title").textContent = me.ko ? "คุณล้มแล้ว" : match.phase === "starting" ? "เตรียมตัว..." : "สู้!";
}

/** cooldown sweep, only animates while some cooldown is running */
let sweeping = false;
function sweepCooldowns() {
    const now = Date.now();
    let running = false;
    orbs.forEach(({ move, cd, cdText }) => {
        const timer = view.cooldowns[move.id];
        const left = timer ? Math.max(0, timer.until - now) : 0;
        if (left > 0) running = true;
        cd.style.background = left > 0 ? `conic-gradient(rgba(0, 0, 0, 0.7) ${(left / timer.total) * 360}deg, transparent 0)` : "transparent";
        cdText.textContent = left > 0 ? (left / 1000).toFixed(left < 1000 ? 1 : 0) : "";
    });
    sweeping = running;
    if (running) requestAnimationFrame(sweepCooldowns);
}

function startSweep() {
    if (!sweeping) {
        sweeping = true;
        requestAnimationFrame(sweepCooldowns);
    }
}

/** forfeit ring: lua sends the hold length once on press and 0 on release */
let forfeitStart = 0, forfeitDuration = 0;
function animateForfeit() {
    const node = $("#forfeit");
    const progress = forfeitDuration ? Math.min(1, (Date.now() - forfeitStart) / forfeitDuration) : 0;
    node.style.setProperty("--hold", String(progress));
    node.classList.toggle("holding", progress > 0);
    if (forfeitDuration && progress < 1) requestAnimationFrame(animateForfeit);
}

function onHit(hit) {
    const match = view.match;
    if (!match) return;
    const target = match.fighters[hit.target - 1];
    const attacker = match.fighters[hit.attacker - 1];
    target.hp = hit.hp;
    if (hit.hp <= 0) target.ko = true;
    updateBoard();
    floatText(hit.target, hit.result === "miss" ? "พลาด!" : `-${hit.damage}`, hit.result === "miss");
    const move = moveById(hit.move);
    $("#log").textContent = `${attacker.buffalo.name} ${move ? move.label : ""} ใส่ ${target.buffalo.name}: ${RESULT_TEXT[hit.result] || ""}${hit.damage ? ` -${hit.damage}` : ""}`;
}

function onStats(stats) {
    const match = view.match;
    if (!match) return;
    match.fighters.forEach((fighter, index) => {
        fighter.hp = stats.hp[index];
        fighter.stamina = stats.stamina[index];
        fighter.blocking = stats.blocking[index];
        fighter.ko = stats.ko[index];
    });
    view.endsAt = Date.now() + (stats.remaining || 0);
    updateBoard();
    updateSkillState();
}

function tick() {
    const left = Math.max(0, Math.ceil((view.endsAt - Date.now()) / 1000));
    const phase = view.match && view.match.phase;
    $("#timer").textContent = phase === "starting" ? String(left)
        : phase === "fight" ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "";
    if (!$("#select").classList.contains("hidden")) {
        $("#select-timer").textContent = String(Math.max(0, Math.ceil((view.selectEndsAt - Date.now()) / 1000)));
    }
}

setInterval(tick, 250);

// ---------------------------------------------------------------- host menu: room list / create / room

const menu = {
    page: "list",        // list | create | room
    rooms: [],
    room: null,          // the room open on the room page
    passwordFor: null,   // locked room id whose password box is open
};

function showPage(page) {
    menu.page = page;
    renderMenu();
}

function renderMenu() {
    $("#money").textContent = money(view.money);
    $("#list-view").classList.toggle("hidden", menu.page !== "list");
    $("#create-view").classList.toggle("hidden", menu.page !== "create");
    $("#lobby-view").classList.toggle("hidden", menu.page !== "room");
    if (menu.page === "list") renderRoomList();
    else if (menu.page === "create") renderCreate();
    else renderRoom();
}

function renderRoomList() {
    const box = $("#rooms");
    box.textContent = "";
    if (!menu.rooms.length) {
        box.appendChild(el("div", "empty-list", "ยังไม่มีห้อง กด \"สร้างห้อง\" เพื่อเปิดห้องแรก"));
        return;
    }
    menu.rooms.forEach((room) => {
        const isRoom = room.kind === "room";
        const wrap = el("div");
        const row = el("button", "room");
        const title = el("span", "title");
        title.append(el("b", "", room.name), el("span", "", `${room.hostName ? "โดย " + room.hostName + " · " : ""}เดิมพัน ${money(room.stake)}`));
        row.append(
            el("span", "lock", room.locked ? "🔒" : ""),
            title,
            el("span", "mode-tag", `${room.mode}v${room.mode}`),
            el("span", "players", `${room.count[0]}/${room.mode} vs ${room.count[1]}/${room.mode}`),
            el("span", `state ${room.phase}`, STATE_TEXT[room.phase] || ""),
        );
        row.disabled = !isRoom || room.phase !== "lobby" || view.busy;
        row.addEventListener("click", () => {
            if (!room.locked) {
                enterRoom(room.id);
                return;
            }
            menu.passwordFor = menu.passwordFor === room.id ? null : room.id;
            renderRoomList();
            const input = $(`#pass-${room.id}`);
            if (input) input.focus();
        });
        wrap.appendChild(row);

        if (isRoom && room.locked && menu.passwordFor === room.id) {
            const pass = el("div", "room-pass");
            const input = el("input");
            input.id = `pass-${room.id}`;
            input.type = "password";
            input.maxLength = cfg.passwordMax;
            input.placeholder = "รหัสผ่าน";
            const go = el("button", "primary", "เข้าห้อง");
            const submit = () => enterRoom(room.id, input.value);
            go.addEventListener("click", submit);
            input.addEventListener("keydown", (event) => { if (event.key === "Enter") submit(); });
            pass.append(input, go);
            wrap.appendChild(pass);
        }
        box.appendChild(wrap);
    });
}

function renderModes() {
    const box = $("#modes");
    box.textContent = "";
    for (let mode = 1; mode <= cfg.maxPerTeam; mode += 1) {
        const button = el("button", "mode" + (view.mode === mode ? " picked" : ""));
        button.append(el("b", "", `${mode}v${mode}`), el("span", "", mode === 1 ? "ตัวต่อตัว" : `ทีมละ ${mode} คน`));
        button.addEventListener("click", () => {
            view.mode = mode;
            renderCreate();
        });
        box.appendChild(button);
    }
}

function renderCreate() {
    renderModes();
    $("#limits").textContent = `(${money(cfg.min)} - ${money(cfg.max)})`;
    const stake = Math.floor(Number($("#stake").value)) || 0;
    $("#create-note").textContent = `ทุกคนลง ${money(stake)} ทีมชนะหารกองกลาง (สนามหัก ${Math.round(cfg.fee * 100)}%)`;
    const named = $("#room-name").value.trim().length > 0;
    $("#create").disabled = view.busy || !named || stake < cfg.min || stake > cfg.max || view.money < stake;
}

function renderRoom() {
    const room = menu.room;
    if (!room) {
        showPage("list");
        return;
    }
    const me = findMe(room);
    const myTeam = me && me.team;
    const isHost = room.host === cfg.myId;
    const selecting = room.phase === "select";
    $("#lobby-info").textContent = `${room.locked ? "🔒 " : ""}${room.name} · ${room.mode}v${room.mode} · เดิมพัน ${money(room.stake)} ต่อคน · เปิดโดย ${room.hostName}`
        + (selecting ? " · กำลังเลือกควาย" : "");

    $$("#teams .lobby-team").forEach((column) => {
        const team = Number(column.dataset.team);
        const members = room.teams[team - 1];
        const slots = column.querySelector(".slots");
        column.querySelector("h3").textContent = `${TEAM_NAME[team]} (${members.length}/${room.mode})`;
        slots.textContent = "";
        members.forEach((member) => {
            const row = el("div", "slot" + (member.source === cfg.myId ? " me" : ""));
            if (member.source === room.host) row.append(el("span", "crown", "★"));
            row.append(el("span", "", member.name));
            slots.appendChild(row);
        });
        for (let i = members.length; i < room.mode; i += 1) {
            if (selecting || myTeam === team) {
                slots.appendChild(el("div", "slot empty", "ว่าง"));
            } else {
                const join = el("button", "slot empty", myTeam ? "ย้ายมาทีมนี้" : `เข้าทีมนี้ (${money(room.stake)})`);
                join.disabled = view.busy || (!myTeam && view.money < room.stake);
                join.addEventListener("click", () => roomAction("join", { id: room.id, team }));
                slots.appendChild(join);
            }
        }
    });

    const enough = room.teams[0].length > 0 && room.teams[1].length > 0;
    const start = $("#start");
    start.classList.toggle("hidden", !isHost || selecting);
    start.disabled = view.busy || !enough;

    const leave = $("#leave");
    leave.classList.toggle("hidden", !myTeam || selecting);
    leave.textContent = isHost ? "ยกเลิกห้อง" : "ออกจากห้อง";
    leave.disabled = view.busy;

    $("#room-back").classList.toggle("hidden", !!myTeam);

    let note = "";
    if (selecting) note = "ผู้เล่นในห้องกำลังเลือกควาย";
    else if (!myTeam) note = "กดช่องว่างเพื่อเข้าทีม พอเริ่มระบบจะพาไปสนามเอง";
    else if (isHost) note = enough ? "พร้อมเริ่มได้ คนไม่ครบก็เริ่มได้" : "ต้องมีอย่างน้อยทีมละ 1 คน";
    else note = "รอคนเปิดห้องกดเริ่ม";
    $("#lobby-note").textContent = note;
}

async function enterRoom(id, password) {
    view.busy = true;
    renderMenu();
    const result = await post("enter", { id, password: password || null });
    view.busy = false;
    if (result && result.lobby) {
        menu.room = result.lobby;
        menu.passwordFor = null;
        showPage("room");
    } else {
        renderMenu();
    }
}

async function roomAction(name, data) {
    view.busy = true;
    renderMenu();
    const result = await post(name, data);
    view.busy = false;
    if (result && typeof result === "object") {
        if (typeof result.money === "number") view.money = result.money;
        if (result.lobby) {
            menu.room = result.lobby;
            menu.page = "room";
        }
    }
    renderMenu();
}

$("#to-create").addEventListener("click", () => {
    $("#stake").value = cfg.min;
    showPage("create");
});
$("#create-back").addEventListener("click", () => showPage("list"));
$("#create").addEventListener("click", () => roomAction("create", {
    name: $("#room-name").value.trim(),
    password: $("#room-password").value.trim() || null,
    mode: view.mode,
    stake: Math.floor(Number($("#stake").value)),
}));
$("#room-back").addEventListener("click", () => {
    post("back");
    menu.room = null;
    showPage("list");
});
$("#start").addEventListener("click", () => roomAction("start"));
$("#leave").addEventListener("click", async () => {
    await roomAction("leave");
    menu.room = null;
    showPage("list");
});
$("#stake").addEventListener("input", renderCreate);
$("#room-name").addEventListener("input", renderCreate);
$("#close").addEventListener("click", () => post("close"));

// ---------------------------------------------------------------- buffalo select

let tiles = []; // { buffalo, tile, marks } built once per select screen

function buildRoster() {
    const roster = $("#roster");
    roster.textContent = "";
    tiles = cfg.buffalo.map((buffalo) => {
        const tile = el("button", "tile");
        const art = el("div", "art");
        setArt(art, buffalo);
        const marks = el("div", "marks");
        tile.append(art, el("span", "name", buffalo.name), marks);
        tile.addEventListener("click", () => {
            if (view.myPick === buffalo.id) return;
            view.myPick = buffalo.id;
            post("pick", { buffalo: buffalo.id });
            post("preview", { buffalo: buffalo.id });
            updateSelect();
        });
        tile.addEventListener("mouseenter", () => { view.hover = buffalo.id; renderDetail(); });
        tile.addEventListener("mouseleave", () => { view.hover = null; renderDetail(); });
        roster.appendChild(tile);
        return { buffalo, tile, marks };
    });
}

/** team cards, roster marks and the lock button from the latest room state */
function updateSelect() {
    const lobby = view.lobby;
    if (!lobby) return;
    const me = findMe(lobby);
    const locked = !!(me && me.member.locked);

    $$("#select .select-team").forEach((column) => {
        const team = Number(column.dataset.team);
        column.textContent = "";
        lobby.teams[team - 1].forEach((member) => {
            const mine = member.source === cfg.myId;
            const card = el("div", "pick-card" + (mine ? " me" : ""));
            const art = el("div", "art");
            const buffalo = buffaloById(mine ? view.myPick : member.buffalo);
            setArt(art, buffalo);
            card.append(art, el("span", "name", buffalo ? buffalo.name : "ยังไม่เลือก"), el("span", "player", member.name));
            if (member.locked) card.append(el("span", "ready", "พร้อม"));
            column.appendChild(card);
        });
    });

    tiles.forEach(({ buffalo, tile, marks }) => {
        tile.classList.toggle("picked", view.myPick === buffalo.id);
        tile.disabled = locked;
        marks.textContent = "";
        lobby.teams.forEach((list, teamIndex) => {
            list.forEach((member) => {
                if (member.source !== cfg.myId && member.buffalo === buffalo.id) {
                    marks.append(el("span", "mark" + (teamIndex === 1 ? " b" : "")));
                }
            });
        });
    });

    const lock = $("#lock");
    lock.disabled = locked || !view.myPick;
    lock.classList.toggle("done", locked);
    lock.textContent = locked ? "พร้อมแล้ว" : "ยืนยัน";
    renderDetail();
}

function renderDetail() {
    const shown = buffaloById(view.hover) || buffaloById(view.myPick) || cfg.buffalo[0];
    if (!shown) return;
    $("#detail-name").textContent = shown.name;
    $("#detail-desc").textContent = shown.desc;
}

// drag in the middle of the screen to turn the preview buffalo, sent at most once per frame
let dragX = null, dragDelta = 0, dragQueued = false;
$("#select-drag").addEventListener("mousedown", (event) => { dragX = event.clientX; });
window.addEventListener("mouseup", () => { dragX = null; });
window.addEventListener("mousemove", (event) => {
    if (dragX === null) return;
    dragDelta += event.clientX - dragX;
    dragX = event.clientX;
    if (dragQueued) return;
    dragQueued = true;
    requestAnimationFrame(() => {
        dragQueued = false;
        if (Math.abs(dragDelta) < 1) return;
        post("rotate", { delta: dragDelta * 0.6 });
        dragDelta = 0;
    });
});

$("#lock").addEventListener("click", async () => {
    if (!view.myPick) return;
    $("#lock").disabled = true;
    // ส่งควายที่เลือกไปพร้อมกับการยืนยัน (server ตั้งค่าแล้วล็อกในครั้งเดียว)
    await post("lock", { buffalo: view.myPick });
});

document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !$("#menu").classList.contains("hidden")) post("close");
});

// ---------------------------------------------------------------- messages from lua

window.addEventListener("message", (event) => {
    const data = event.data || {};
    switch (data.action) {
        case "config":
            Object.assign(cfg, data);
            $("#room-name").maxLength = cfg.nameMax;
            $("#room-password").maxLength = cfg.passwordMax;
            buildSkills();
            break;
        case "battle":
            setMatch(data.match, data.myIndex);
            $("#battle").classList.toggle("hidden", !data.visible);
            if (data.match) {
                updateBoard();
                updateSkillState();
            }
            break;
        case "stats":
            onStats(data.stats);
            break;
        case "hit":
            onHit(data.hit);
            break;
        case "cooldown":
            view.cooldowns[data.move] = { until: Date.now() + data.ms, total: data.ms };
            startSweep();
            break;
        case "blocking":
            view.blocking = !!data.state;
            if (view.match) updateSkillState();
            break;
        case "log":
            $("#log").textContent = data.text || "";
            break;
        case "forfeitHold":
            forfeitStart = Date.now();
            forfeitDuration = data.duration || 0;
            animateForfeit();
            break;
        case "open":
            // lua leaves nil fields out, so a missing lobby means the player is in no room
            view.money = data.money || 0;
            menu.rooms = data.rooms || [];
            menu.room = data.lobby || null;
            menu.passwordFor = null;
            menu.page = menu.room ? "room" : "list";
            $("#stake").value = cfg.min;
            $("#menu").classList.remove("hidden");
            renderMenu();
            break;
        case "rooms":
            menu.rooms = data.rooms || [];
            if (menu.page === "list") renderRoomList();
            break;
        case "room":
            if (menu.room && menu.room.id === data.id) {
                menu.room = data.lobby || null;
                if (!menu.room) menu.page = "list";
                renderMenu();
            }
            break;
        case "close":
            $("#menu").classList.add("hidden");
            break;
        case "select": {
            const opening = $("#select").classList.contains("hidden");
            view.lobby = data.lobby || null;
            view.selectEndsAt = Date.now() + ((view.lobby && view.lobby.remaining) || 0);
            if (opening) {
                const me = findMe(view.lobby);
                view.myPick = me && me.member.buffalo ? me.member.buffalo : null;
                view.hover = null;
                buildRoster();
                $("#select").classList.remove("hidden");
                if (view.myPick) post("preview", { buffalo: view.myPick });
            }
            updateSelect();
            tick();
            break;
        }
        case "selectClose":
            $("#select").classList.add("hidden");
            break;
    }
});
