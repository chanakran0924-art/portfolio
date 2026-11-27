const root = document.getElementById("exp-root");
let displayDuration = 4000;
let hideTimer = null;
let lastPercent;

function percentOf(d) {
    if (d.maxed) return 100;
    return Math.min(100, Math.max(0, (d.exp / Math.max(1, d.need)) * 100));
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function createCard(d, fromPercent) {
    const card = el("article", "exp-card");
    if (d.leveledUp > 0) card.classList.add("levelup");

    const head = el("div", "exp-head");
    head.append(el("span", "exp-level", `Lv.${d.level}`));

    if (d.leveledUp > 0) {
        head.append(el("span", "exp-levelup-text", "LEVEL UP"));
    } else if (d.gained > 0) {
        head.append(el("span", "exp-gain", `+${d.gained} EXP`));
    }

    const bar = el("div", "exp-bar");
    const fill = el("div", "exp-fill");
    fill.style.width = `${fromPercent}%`;
    bar.append(fill);

    const foot = el("div", "exp-foot");
    foot.append(
        el("span", null, d.maxed ? "เลเวลสูงสุด" : `${d.exp} / ${d.need} EXP`),
        el("span", null, `แต้ม ${d.points}`)
    );

    card.append(head, bar, foot);

    const target = percentOf(d);
    window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => { fill.style.width = `${target}%`; });
    });
    lastPercent = target;
    return card;
}

function show(card, duration) {
    root.replaceChildren(card);
    root.classList.add("visible");
    window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => root.classList.remove("visible"), duration);
}

function onExp(d) {
    let from;
    if (d.leveledUp > 0) {
        from = 0;
    } else if (lastPercent !== undefined) {
        from = lastPercent;
    } else {
        from = Math.max(0, ((d.exp - d.gained) / Math.max(1, d.need)) * 100);
    }
    show(createCard(d, from), displayDuration);
}

// ---------------------------------------------------------------- skill tree
const tree = document.getElementById("tree");
const treeViewport = document.getElementById("tree-viewport");
const treeBoard = document.getElementById("tree-board");
const treeLinks = document.getElementById("tree-links");
const treeHint = document.getElementById("tree-hint");
const defaultHint = treeHint.textContent;
const SVG_NS = "http://www.w3.org/2000/svg";
let treeConfig = null;
let skillsConfig = {};      // Config.Skills: [id ของช่อง] = { label, description, cost, requires }
let treeData = null;        // เลเวล/แต้ม/สกิลที่อัปแล้วล่าสุด
let nodeEls = {};           // [id] = { el, requires, n }
let pendingUnlock = null;   // ช่องที่คลิกครั้งแรก รอคลิกยืนยัน

function postNui(name, body) {
    if (typeof GetParentResourceName !== "function") return;
    fetch(`https://${GetParentResourceName()}/${name}`, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify(body || {})
    }).catch(() => {});
}

function updateTreeStats(d) {
    document.getElementById("tree-level").textContent = `Lv.${d.level}`;
    document.getElementById("tree-points").textContent = d.points;
    document.getElementById("tree-exp-text").textContent = d.maxed ? "เลเวลสูงสุด" : `${d.exp} / ${d.need} EXP`;
    document.getElementById("tree-fill").style.width = `${percentOf(d)}%`;
}

// ระยะของวง (หน่วยช่อง)
const HUB_RADIUS = 2.4;
const RING_STEP = 1.3;

// สร้างโครงครึ่งวงกลม: จุดเริ่มล่างกลาง → จุดแยกบนวงชั้นใน → ช่องเรียงบนวงชั้นถัดไป
// เส้นระหว่างช่องที่อยู่วงเดียวกันวาดเป็นเส้นโค้ง (ดู buildTree)
function arcLayout(config) {
    const branches = Math.max(1, Number(config.branches) || 3);
    const rows = Math.max(1, Number(config.rows) || 3);
    const perRow = Math.max(1, Number(config.nodesPerRow) || 4);
    const span = Math.min(360, Math.max(60, Number(config.arcSpan) || 180));
    const names = Array.isArray(config.labels) ? config.labels : [];
    const rad = (deg) => (deg * Math.PI) / 180;
    const at = (deg, r) => ({ x: Math.cos(rad(deg)) * r, y: Math.sin(rad(deg)) * r, angle: deg, ring: r });

    // 270 = ด้านบน, มุมเพิ่ม = หมุนตามเข็มนาฬิกาบนจอ
    const start = 270 - span / 2;
    const sector = span / branches;
    const laneGap = (sector * 0.62) / Math.max(1, rows - 1);

    const nodes = [];
    const links = [];
    const labels = [];
    const outer = HUB_RADIUS + perRow * RING_STEP;
    const hubs = [];

    for (let b = 0; b < branches; b++) {
        const center = start + sector * (b + 0.5);
        const hubId = `b${b + 1}`;
        nodes.push({ id: hubId, hub: true, ...at(center, HUB_RADIUS) });
        hubs.push(hubId);

        for (let r = 0; r < rows; r++) {
            const laneAngle = rows === 1 ? center : center + (r - (rows - 1) / 2) * laneGap;
            for (let n = 0; n < perRow; n++) {
                const id = `${hubId}_r${r + 1}_n${n + 1}`;
                let prev;
                if (n > 0) {
                    prev = `${hubId}_r${r + 1}_n${n}`;          // ต่อจากชั้นก่อนหน้า (เส้นตรงตามรัศมี)
                } else {
                    prev = hubId;                                // ช่องแรกของทุกแถวต่อจากจุดแยกโดยตรง
                }
                nodes.push({ id, requires: [prev], ...at(laneAngle, HUB_RADIUS + (n + 1) * RING_STEP) });
            }
        }

        if (typeof names[b] === "string" && names[b] !== "") {
            labels.push({ text: names[b], ...at(center, outer + 1.2) });
        }
    }

    // วงชั้นในเชื่อมจุดแยกทุกสาย (เส้นโค้งตกแต่ง)
    for (let i = 1; i < hubs.length; i++) links.push([hubs[i - 1], hubs[i]]);

    return { nodes, labels, links };
}

// วาดต้นสกิลจาก Config.Tree: ย่อ/ขยายให้พอดีพื้นที่ แล้ววางช่องตามพิกัด x/y
function buildTree(config) {
    let nodes = (config && Array.isArray(config.nodes)) ? config.nodes : [];
    let labels = (config && Array.isArray(config.labels)) ? config.labels : [];
    let extraLinks = [];
    let statsAt = null;
    if (nodes.length === 0 && config) {
        ({ nodes, labels, links: extraLinks } = arcLayout(config));
        statsAt = { x: 0, y: 0 };   // หลอด EXP อยู่ตรงกลางล่างของครึ่งวงกลม
    }
    if (nodes.length === 0) return;

    const points = nodes.concat(labels, statsAt ? [{ x: 0, y: 0.9 }] : []);
    const minX = Math.min(...points.map((p) => p.x)) - 1;
    const maxX = Math.max(...points.map((p) => p.x)) + 1;
    const minY = Math.min(...points.map((p) => p.y)) - 1;
    const maxY = Math.max(...points.map((p) => p.y)) + 1;

    const availW = treeViewport.clientWidth - 24;
    const availH = treeViewport.clientHeight - 24;
    const unit = Math.max(28, Math.min(90, availW / (maxX - minX), availH / (maxY - minY)));
    const size = Math.round(unit * 0.72);

    const width = (maxX - minX) * unit;
    const height = (maxY - minY) * unit;
    const px = (x) => (x - minX) * unit;
    const py = (y) => (y - minY) * unit;

    treeBoard.style.width = `${width}px`;
    treeBoard.style.height = `${height}px`;
    treeLinks.setAttribute("viewBox", `0 0 ${width} ${height}`);
    treeLinks.replaceChildren();
    treeBoard.querySelectorAll(".node, .tree-label").forEach((n) => n.remove());

    const byId = {};
    nodes.forEach((n) => { byId[n.id] = n; });

    // ช่องที่อยู่วงเดียวกัน = เส้นโค้งตามวง, ต่างวง = เส้นตรง
    function drawLink(a, b) {
        if (!a || !b) return;
        const sameRing = a.ring !== undefined && a.ring > 0 && a.ring === b.ring;
        if (sameRing) {
            const path = document.createElementNS(SVG_NS, "path");
            const r = a.ring * unit;
            const sweep = b.angle > a.angle ? 1 : 0;
            const large = Math.abs(b.angle - a.angle) > 180 ? 1 : 0;
            path.setAttribute("d", `M ${px(a.x)} ${py(a.y)} A ${r} ${r} 0 ${large} ${sweep} ${px(b.x)} ${py(b.y)}`);
            treeLinks.append(path);
        } else {
            const line = document.createElementNS(SVG_NS, "line");
            line.setAttribute("x1", px(a.x));
            line.setAttribute("y1", py(a.y));
            line.setAttribute("x2", px(b.x));
            line.setAttribute("y2", py(b.y));
            treeLinks.append(line);
        }
    }

    // Config.Skills[id].requires ใช้แทนเส้นตามโครง
    const requiresOf = (n) => {
        const skill = skillsConfig[n.id];
        if (skill && Array.isArray(skill.requires)) return skill.requires;
        return Array.isArray(n.requires) ? n.requires : [];
    };

    extraLinks.forEach(([a, b]) => drawLink(byId[a], byId[b]));
    nodes.forEach((n) => {
        requiresOf(n).forEach((parentId) => drawLink(byId[parentId], n));
    });

    nodeEls = {};
    pendingUnlock = null;
    nodes.forEach((n) => {
        const node = el("button", n.root ? "node root" : n.hub ? "node hub" : "node");
        node.type = "button";
        const s = n.root ? Math.round(size * 1.3) : n.hub ? Math.round(size * 1.15) : size;
        node.style.left = `${px(n.x)}px`;
        node.style.top = `${py(n.y)}px`;
        node.style.width = `${s}px`;
        node.style.height = `${s}px`;

        const skill = skillsConfig[n.id];
        if (skill) {
            node.classList.add("has-skill");
            // icon = ชื่อไฟล์ใน web/icons (ไม่ต้องใส่ .svg) ใช้เป็น mask สีเลยเปลี่ยนตามสถานะช่อง
            if (typeof skill.icon === "string" && /^[\w-]+$/.test(skill.icon)) {
                node.classList.add("has-icon");
                const icon = el("span", "node-icon");
                icon.style.setProperty("--icon", `url("icons/${skill.icon}.svg")`);
                node.append(icon);
            }
            node.append(el("span", "node-name", skill.label || skill.name || n.id));
        } else if (!n.root) {
            // ช่องที่ยังไม่มีสกิล = เร็วๆ นี้ (จุดแยกของสายที่ว่างมีป้าย Coming Soon)
            node.classList.add("coming-soon", "has-icon");
            const icon = el("span", "node-icon");
            icon.style.setProperty("--icon", 'url("icons/coming_soon.svg")');
            node.append(icon);
            if (n.hub) node.append(el("span", "node-name", "Coming Soon"));
        }
        nodeEls[n.id] = { el: node, requires: requiresOf(n), n };

        node.addEventListener("mouseenter", () => {
            treeHint.textContent = nodeHint(n.id);
            showTooltip(n.id);
        });
        node.addEventListener("mouseleave", () => {
            if (pendingUnlock === n.id) pendingUnlock = null;
            treeHint.textContent = defaultHint;
            hideTooltip();
        });
        node.addEventListener("click", () => onNodeClick(n.id));
        node.addEventListener("dblclick", (event) => event.stopPropagation());
        treeBoard.append(node);
    });
    updateNodeStates();

    const stats = document.getElementById("tree-stats");
    if (statsAt) {
        stats.classList.add("on-board");
        stats.style.left = `${px(statsAt.x)}px`;
        stats.style.top = `${py(statsAt.y)}px`;
    } else {
        stats.classList.remove("on-board");
        stats.style.left = "";
        stats.style.top = "";
    }

    labels.forEach((l) => {
        const label = el("span", "tree-label", l.text);
        label.style.left = `${px(l.x)}px`;
        label.style.top = `${py(l.y)}px`;
        treeBoard.append(label);
    });

    resetView();
}

// ---------------------------------------------------------------- unlock
function skillLabel(id) {
    const skill = skillsConfig[id];
    return skill ? (skill.label || skill.name || id) : id;
}

function isUnlocked(id) {
    return !!(treeData && Array.isArray(treeData.skills) && treeData.skills.includes(id));
}

function missingRequire(id) {
    const info = nodeEls[id];
    return info ? info.requires.find((req) => !isUnlocked(req)) : undefined;
}

function skillCost(id) {
    const skill = skillsConfig[id];
    return skill ? Math.max(0, Math.floor(Number(skill.cost ?? 1))) : 0;
}

// ช่องจะอัปได้เมื่อ: มีสกิล, ยังไม่อัป, ช่องก่อนหน้าอัปครบ, แต้มพอ
function canUnlock(id) {
    return !!skillsConfig[id] && !isUnlocked(id) && missingRequire(id) === undefined
        && !!treeData && treeData.points >= skillCost(id);
}

function updateNodeStates() {
    Object.keys(nodeEls).forEach((id) => {
        const { el: node } = nodeEls[id];
        node.classList.toggle("unlocked", isUnlocked(id));
        node.classList.toggle("available", canUnlock(id));
        node.classList.toggle("locked", !!skillsConfig[id] && !isUnlocked(id) && missingRequire(id) !== undefined);
    });
}

function nodeHint(id) {
    const info = nodeEls[id];
    const skill = skillsConfig[id];
    if (!skill) {
        if (info && info.n.root) return "จุดเริ่มต้น";
        return "Coming Soon — สกิลใหม่เร็วๆ นี้";
    }
    const head = `${skillLabel(id)}${skill.description ? ` — ${skill.description}` : ""}`;
    if (isUnlocked(id)) return `${head} · อัปแล้ว`;
    const req = missingRequire(id);
    if (req !== undefined) return `${head} · ต้องอัป ${skillLabel(req)} ก่อน`;
    const cost = skillCost(id);
    if (!treeData || treeData.points < cost) return `${head} · ใช้ ${cost} แต้ม (แต้มไม่พอ)`;
    if (pendingUnlock === id) return `คลิกอีกครั้งเพื่ออัป ${skillLabel(id)} (ใช้ ${cost} แต้ม)`;
    return `${head} · ใช้ ${cost} แต้ม — คลิกเพื่ออัป`;
}

// กล่องรายละเอียดตอนชี้เมาส์ (อยู่นอก board จึงไม่ย่อ/ขยายตามซูม)
const tooltip = document.getElementById("tree-tooltip");
let tooltipId = null;

function tooltipStatus(id) {
    if (isUnlocked(id)) return { text: "อัปแล้ว", cls: "ok" };
    const req = missingRequire(id);
    if (req !== undefined) return { text: `ต้องอัป ${skillLabel(req)} ก่อน`, cls: "bad" };
    if (!treeData || treeData.points < skillCost(id)) return { text: "แต้มไม่พอ", cls: "bad" };
    if (pendingUnlock === id) return { text: "คลิกอีกครั้งเพื่อยืนยัน", cls: "go" };
    return { text: "คลิกเพื่ออัป", cls: "go" };
}

function showTooltip(id) {
    const skill = skillsConfig[id];
    const info = nodeEls[id];
    if (!skill || !info) return hideTooltip();
    tooltipId = id;

    const status = tooltipStatus(id);
    const cost = skillCost(id);
    tooltip.replaceChildren(
        el("div", "tt-title", skillLabel(id)),
        el("div", "tt-desc", skill.description || ""),
        el("div", "tt-meta", `ใช้ ${cost} แต้ม · มีอยู่ ${treeData ? treeData.points : 0} แต้ม`),
        el("div", `tt-status ${status.cls}`, status.text)
    );
    tooltip.hidden = false;

    // วางข้างขวาของช่อง ถ้าล้นจอให้ไปฝั่งซ้าย
    const vp = treeViewport.getBoundingClientRect();
    const r = info.el.getBoundingClientRect();
    const w = tooltip.offsetWidth;
    const h = tooltip.offsetHeight;
    let left = r.right - vp.left + 14;
    if (left + w > vp.width - 8) left = r.left - vp.left - w - 14;
    const top = Math.min(vp.height - h - 8, Math.max(8, r.top - vp.top + r.height / 2 - h / 2));
    tooltip.style.left = `${Math.max(8, left)}px`;
    tooltip.style.top = `${top}px`;
}

function hideTooltip() {
    tooltipId = null;
    tooltip.hidden = true;
}

// คลิกครั้งแรก = เลือก, คลิกซ้ำ = ยืนยันอัป
function onNodeClick(id) {
    if (dragMoved) return;
    if (!canUnlock(id)) {
        pendingUnlock = null;
        treeHint.textContent = nodeHint(id);
        if (tooltipId === id) showTooltip(id);
        return;
    }
    if (pendingUnlock !== id) {
        pendingUnlock = id;
        treeHint.textContent = nodeHint(id);
        showTooltip(id);
        return;
    }
    pendingUnlock = null;
    unlocking = id;
    treeHint.textContent = `กำลังอัป ${skillLabel(id)}...`;
    postNui("unlock", { id });
}

let unlocking = null;
function setTreeData(d) {
    treeData = d;
    updateTreeStats(d);
    updateNodeStates();
    if (tooltipId) showTooltip(tooltipId);
    if (unlocking && isUnlocked(unlocking)) {
        treeHint.textContent = `อัป ${skillLabel(unlocking)} แล้ว`;
        unlocking = null;
    }
}

// ---------------------------------------------------------------- zoom / pan
const ZOOM_MIN = 0.5;
const ZOOM_MAX = 2.5;
const view = { s: 1, tx: 0, ty: 0 };
let drag = null;
let dragMoved = false;   // ลากเลื่อนจอ = ไม่นับเป็นคลิกช่อง

function applyView() {
    treeBoard.style.transform = `translate(${view.tx}px, ${view.ty}px) scale(${view.s})`;
}

function resetView() {
    view.s = 1;
    view.tx = (treeViewport.clientWidth - treeBoard.offsetWidth) / 2;
    view.ty = (treeViewport.clientHeight - treeBoard.offsetHeight) / 2;
    applyView();
}

// ซูมเข้าหาตำแหน่งเมาส์
treeViewport.addEventListener("wheel", (event) => {
    event.preventDefault();
    hideTooltip();
    const rect = treeViewport.getBoundingClientRect();
    const mx = event.clientX - rect.left;
    const my = event.clientY - rect.top;
    const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, view.s * (event.deltaY < 0 ? 1.12 : 1 / 1.12)));
    const k = next / view.s;
    view.tx = mx - (mx - view.tx) * k;
    view.ty = my - (my - view.ty) * k;
    view.s = next;
    applyView();
}, { passive: false });

treeViewport.addEventListener("mousedown", (event) => {
    if (event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, tx: view.tx, ty: view.ty };
    dragMoved = false;
    treeViewport.classList.add("dragging");
});

window.addEventListener("mousemove", (event) => {
    if (!drag) return;
    if (Math.abs(event.clientX - drag.x) + Math.abs(event.clientY - drag.y) > 4) dragMoved = true;
    view.tx = drag.tx + event.clientX - drag.x;
    view.ty = drag.ty + event.clientY - drag.y;
    applyView();
});

window.addEventListener("mouseup", () => {
    drag = null;
    treeViewport.classList.remove("dragging");
});

treeViewport.addEventListener("dblclick", resetView);

window.addEventListener("resize", () => {
    if (!tree.hidden && treeConfig) buildTree(treeConfig);
});

function openTree(d, config, skills) {
    treeConfig = config;
    skillsConfig = (skills && !Array.isArray(skills)) ? skills : {};
    treeData = d;
    tree.hidden = false;
    buildTree(config);
    setTreeData(d);
    root.classList.remove("visible");
}

function closeTree() {
    tree.hidden = true;
    hideTooltip();
    treeHint.textContent = defaultHint;
}

document.getElementById("tree-close").addEventListener("click", () => postNui("close"));
window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !tree.hidden) postNui("close");
});

window.addEventListener("message", (event) => {
    const msg = event.data;
    if (!msg) return;

    if (msg.action === "configure") {
        displayDuration = Math.max(1000, Number(msg.duration) || 4000);
    } else if (msg.action === "exp" && msg.data) {
        if (!tree.hidden) {
            setTreeData(msg.data);
        } else {
            onExp(msg.data);
        }
    } else if (msg.action === "show" && msg.data) {
        show(createCard(msg.data, 0), displayDuration + 2000);
    } else if (msg.action === "openTree" && msg.data) {
        openTree(msg.data, msg.tree, msg.skills);
    } else if (msg.action === "treeData" && msg.data) {
        if (!tree.hidden) setTreeData(msg.data);
    } else if (msg.action === "treeMessage" && msg.text) {
        unlocking = null;
        treeHint.textContent = msg.text;
    } else if (msg.action === "closeTree") {
        closeTree();
    }
});

if (typeof GetParentResourceName === "function") {
    fetch(`https://${GetParentResourceName()}/ready`, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify({})
    }).catch((error) => console.error("Failed to signal skills UI readiness:", error));
}
