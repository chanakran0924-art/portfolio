const resource = typeof GetParentResourceName === "function" ? GetParentResourceName() : "b_clothing";

const $ = (id) => document.getElementById(id);

const TABS = ["mp", "npc", "special", "body"];

let catalog = null;
const catalogs = {}; // [gender] = catalog, lua sends each one only on the first visit
let owned = { meta: {}, body: {}, mp: {} };
let tab = "mp";
let category = null;
let search = "";
let view = "list"; // "list" = categories with steppers, "editor" = one category with its grid and dye
// the dye panel is one element: it sits in the editor, or under a category of the list when "ย้อมสี" is opened there
const dyeBlock = $("dye-block");
let dyeCat = null; // category the dye panel works on
let dyeOpenKey = null; // category whose dye panel is open in the list
let activeKey = null; // category stepped last, highlighted in the list
let groupByTab = {}; // group shown in each tab
// last choice per tab and category so going back keeps it: picks["mp:Hat"] = { model, variant }
let picks = {};
// categories with a piece picked in this visit (only those can be dyed) and their dye
let picked = {};
let dyes = {};

function post(name, data = {}) {
    return fetch(`https://${resource}/${name}`, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify(data),
    }).then((r) => r.json()).catch(() => ({}));
}

function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function isMeta() {
    return tab === "npc" || tab === "special";
}

// ---------------------------------------------------------------- cart

function renderCart(summary) {
    if (!summary || !summary.lines) return;
    const list = $("cart-lines");
    list.innerHTML = "";
    for (const line of summary.lines) {
        const li = el("li");
        const name = el("span", "", line.label);
        if (line.text) name.appendChild(el("span", "detail", line.text));
        li.append(name, el("span", "", `$${line.price}`));
        list.appendChild(li);
    }
    $("cart-empty").classList.toggle("hidden", summary.lines.length > 0);
    $("total").textContent = `$${summary.total || 0}`;
}

// ---------------------------------------------------------------- tabs and categories

function renderTabs() {
    const nav = $("tabs");
    nav.innerHTML = "";
    for (const key of TABS) {
        if (!catalog[key] || catalog[key].length === 0) continue;
        const button = el("button", key === tab ? "active" : "", catalog.tabs[key]);
        button.onclick = () => {
            tab = key;
            renderTabs();
            showCategories();
        };
        nav.appendChild(button);
    }
}

function countOf(cat) {
    if (tab === "mp") return cat.models.length;
    if (isMeta()) return cat.items.length;
    return cat.shapes + cat.items.length; // arms / legs: mp shapes first, then the NPC ones
}

// arms / legs tab: picks past the mp shapes are NPC pieces
function bodyNpcItem(pick) {
    return tab === "body" && pick.model > category.shapes ? category.items[pick.model - category.shapes - 1] : null;
}

function matches(text) {
    return !search || text.toLowerCase().includes(search);
}

function categoryMatches(cat) {
    if (matches(cat.label) || matches(cat.key)) return true;
    return isMeta() && cat.items.some((item) => matches(item.label));
}

// ‹ value › buttons of the category list
function nav(value, total, onStep, extraClass = "") {
    const box = el("div", `nav ${extraClass}`.trim());
    const prev = el("button", "", "‹");
    const next = el("button", "", "›");
    prev.onclick = () => onStep(-1);
    next.onclick = () => onStep(1);
    const text = el("span", "nav-value", value);
    text.appendChild(el("small", "", ` / ${total}`));
    box.append(prev, text, next);
    return box;
}

// name of the picked piece when it is not just a number
function pickedName(pick) {
    if (pick.model === 0) return pick.initial ? "" : "ไม่ใส่";
    if (isMeta()) return category.items[pick.model - 1].label;
    if (tab === "body") {
        const npcItem = bodyNpcItem(pick);
        return npcItem ? `NPC · ${npcItem.label}` : `แบบ MP ${pick.model}`;
    }
    return "";
}

// ---------------------------------------------------------------- groups (head, upper body, feet...)

// groups of the current tab that have categories, in the order of Config.Groups
function tabGroups() {
    const present = new Set(catalog[tab].map((cat) => cat.group));
    return catalog.groups.filter((group) => present.has(group.key));
}

function currentGroup() {
    const groups = tabGroups();
    if (!groups.some((group) => group.key === groupByTab[tab])) groupByTab[tab] = groups.length ? groups[0].key : null;
    return groupByTab[tab];
}

function setFocusButton(focus) {
    document.querySelectorAll(".focus button").forEach((b) => b.classList.toggle("active", b.dataset.focus === focus));
}

function renderGroups() {
    const nav = $("groups");
    nav.innerHTML = "";
    const groups = tabGroups();
    // one group only (arms / legs) or a search across all groups: no buttons needed
    nav.classList.toggle("hidden", groups.length < 2 || !!search);
    const active = currentGroup();
    for (const group of groups) {
        const button = el("button", group.key === active ? "active" : "", group.label);
        button.onclick = () => {
            groupByTab[tab] = group.key;
            focusCamera(group.focus);
            showCategories();
        };
        nav.appendChild(button);
    }
}

function showCategories() {
    view = "list";
    renderGroups();
    $("editor").classList.add("hidden");
    $("editor").insertBefore(dyeBlock, $("remove")); // back home, it moves to the dye panel again below if one is open
    $("dye-panel").classList.add("hidden");
    const list = $("categories");
    const scroll = list.scrollTop;
    list.classList.remove("hidden");
    list.innerHTML = "";

    const group = currentGroup();
    for (const cat of catalog[tab].filter((c) => categoryMatches(c) && (search || c.group === group))) {
        category = cat;
        const pick = currentPick();
        const dyeable = tab !== "body" && !!picked[cat.key];
        const dyeOpen = dyeable && dyeOpenKey === cat.key;

        const row = el("div", "row");
        row.classList.toggle("active", activeKey === cat.key || dyeOpen);

        // one line: name (opens the full grid) · ‹ n / total › · dye dot
        const main = el("div", "row-main");
        const name = el("button", "row-label", cat.label);
        name.title = "ดูทั้งหมด";
        name.onclick = () => openCategory(cat);
        if ((isMeta() || tab === "body") && owned.meta[cat.key]) name.appendChild(el("span", "tag", "ใส่อยู่"));
        main.append(name, nav(String(pick.model), countOf(cat), (dir) => {
            category = cat;
            stepModel(dir);
        }));

        if (dyeable) {
            const dot = el("button", "dye-dot" + (dyes[cat.key] ? " on" : "") + (dyeOpen ? " open" : ""));
            dot.title = "ย้อมสี";
            dot.onclick = () => {
                dyeOpenKey = dyeOpen ? null : cat.key;
                showCategories();
            };
            main.appendChild(dot);
        } else {
            main.appendChild(el("span", "dye-dot placeholder"));
        }
        row.appendChild(main);

        // second, smaller line only once something is picked: piece name and colour
        const variants = variantCount(pick);
        const pieceName = pickedName(pick);
        if (pieceName || (pick.model > 0 && variants > 1)) {
            const extra = el("div", "row-extra");
            extra.appendChild(el("span", "row-sub", pieceName || "สี"));
            if (variants > 1) {
                extra.appendChild(nav(String(pick.variant), variants, (dir) => {
                    category = cat;
                    stepVariant(dir);
                }, "small"));
            }
            row.appendChild(extra);
        }

        if (dyeOpen) {
            $("dye-panel").appendChild(dyeBlock);
            $("dye-panel").classList.remove("hidden");
            $("dye-panel-title").textContent = cat.label;
            dyeCat = cat;
            renderDye();
        }
        list.appendChild(row);
    }
    category = null;
    if (!list.children.length) list.appendChild(el("p", "muted empty", "ไม่พบหมวดที่ค้นหา"));
    list.scrollTop = scroll;
}

// 0 = nothing worn in the category, arms and legs can not be taken off so they start at 1
function firstModel() {
    return tab === "body" ? 1 : 0;
}

function isRemoved(pick) {
    return !pick.initial && pick.model === 0;
}

function stepModel(dir) {
    activeKey = category.key;
    // picks start on what is worn now, every press moves one step from there
    const pick = currentPick();
    pick.initial = false;
    pick.model = wrap(pick.model + dir, countOf(category), firstModel());
    pick.variant = 1;
    if (isRemoved(pick)) removeCurrent();
    else preview();
}

function stepVariant(dir) {
    activeKey = category.key;
    const pick = currentPick();
    pick.variant = wrap(pick.variant + dir, variantCount(pick));
    preview();
}

function wrap(value, max, min = 1) {
    if (value < min) return max;
    if (value > max) return min;
    return value;
}

async function removeCurrent() {
    const pick = currentPick();
    pick.initial = false;
    pick.model = 0;
    pick.variant = 1;
    picked[category.key] = false;
    dyes[category.key] = null;
    if (dyeOpenKey === category.key) dyeOpenKey = null;
    const key = category.key;
    refresh();
    renderCart(await post("remove", { category: key }));
}

function refresh() {
    if (view === "editor") renderEditor();
    else showCategories();
}

// ---------------------------------------------------------------- editor

function pickKey() {
    return `${tab}:${category.key}`;
}

function currentPick() {
    const key = pickKey();
    if (!picks[key]) {
        const mine = owned.meta[category.key];
        // position of the owned NPC / special piece in this category, -1 when none
        const index = mine && category.items ? category.items.findIndex((item) => item.id === mine.id) : -1;
        if (tab === "body") {
            picks[key] = index >= 0
                ? { model: category.shapes + index + 1, variant: mine.variant || 1, initial: true }
                : { model: owned.body[category.key] || 1, variant: 1, initial: true };
        } else if (isMeta()) {
            picks[key] = { model: index + 1, variant: index >= 0 ? mine.variant || 1 : 1, initial: true };
        } else {
            // the mp piece worn now, 0 when nothing is worn in this category
            const worn = owned.mp[category.key];
            picks[key] = { model: worn ? worn.model : 0, variant: worn ? worn.variant : 1, initial: true };
        }
    }
    return picks[key];
}

function variantCount(pick) {
    if (pick.model === 0) return 1;
    if (tab === "mp") return category.models[pick.model - 1] || 1;
    if (isMeta()) return category.items[pick.model - 1].variants;
    const npcItem = bodyNpcItem(pick);
    return npcItem ? npcItem.variants : 1;
}

function renderModels(pick) {
    const grid = $("models");
    grid.innerHTML = "";
    grid.classList.toggle("labels", isMeta() || tab === "body");

    const add = (index, text, isOwned) => {
        const tile = el("button", "tile", text);
        if (pick.model === index) tile.classList.add("selected");
        if (isOwned) tile.classList.add("owned");
        tile.onclick = () => {
            pick.model = index;
            pick.variant = 1;
            pick.initial = false;
            preview();
        };
        grid.appendChild(tile);
    };

    const mine = owned.meta[category.key];
    const visible = (item) => matches(item.label) || matches(category.label);
    if (isMeta()) {
        category.items.forEach((item, i) => {
            if (visible(item)) add(i + 1, item.label, mine && mine.id === item.id);
        });
    } else if (tab === "body") {
        for (let i = 1; i <= category.shapes; i++) add(i, `แบบ ${i}`, !mine && owned.body[category.key] === i);
        category.items.forEach((item, i) => {
            if (visible(item)) add(category.shapes + i + 1, `NPC · ${item.label}`, mine && mine.id === item.id);
        });
    } else {
        for (let i = 1; i <= countOf(category); i++) add(i, String(i), false);
    }
}

function renderVariants(pick) {
    const grid = $("variants");
    grid.innerHTML = "";
    const count = variantCount(pick);
    $("variants-block").classList.toggle("hidden", (tab === "body" && !bodyNpcItem(pick)) || pick.model === 0);
    for (let i = 1; i <= count; i++) {
        const tile = el("button", "tile", String(i));
        if (pick.variant === i) tile.classList.add("selected");
        tile.onclick = () => {
            pick.variant = i;
            preview();
        };
        grid.appendChild(tile);
    }
}

function renderDye() {
    const canDye = tab !== "body";
    $("dye-block").classList.toggle("hidden", !canDye);
    if (!canDye) return;

    const enabled = !!picked[dyeCat.key];
    const dye = dyes[dyeCat.key];
    $("dye-hint").classList.toggle("hidden", enabled);
    $("dye-controls").classList.toggle("disabled", !enabled);
    $("dye-price").textContent = `+$${catalog.tintPrice}`;

    const chips = $("palettes");
    chips.innerHTML = "";
    const none = el("button", dye ? "" : "selected", "สีเดิม");
    none.onclick = () => setDye(null);
    chips.appendChild(none);
    for (const palette of catalog.palettes) {
        const chip = el("button", dye && dye.palette === palette.hash ? "selected" : "", palette.label);
        chip.onclick = () => setDye({ ...(dye || { tint0: 0, tint1: 0, tint2: 0 }), palette: palette.hash });
        chips.appendChild(chip);
    }
    for (const input of document.querySelectorAll("#dye-controls input[type=range]")) {
        input.value = dye ? dye[input.dataset.tint] : 0;
        input.nextElementSibling.textContent = input.value;
        input.disabled = !dye;
    }
    $("dye-save").disabled = !dye;

    const saved = $("dye-saved");
    saved.innerHTML = "";
    loadSavedDyes().forEach((savedDye, index) => {
        const chip = el("button", sameDye(savedDye, dye) ? "selected" : "", dyeText(savedDye));
        chip.onclick = () => setDye({ ...savedDye });
        chip.oncontextmenu = (e) => {
            e.preventDefault();
            const list = loadSavedDyes();
            list.splice(index, 1);
            storeSavedDyes(list);
            renderDye();
        };
        saved.appendChild(chip);
    });
    $("dye-saved-block").classList.toggle("hidden", !saved.children.length);

    // dyes picked for other pieces in this visit, to match colours between pieces
    const copy = $("dye-copy");
    copy.innerHTML = "";
    for (const [key, other] of Object.entries(dyes)) {
        if (!other || key === dyeCat.key) continue;
        const chip = el("button", sameDye(other, dye) ? "selected" : "", labelOf(key));
        chip.onclick = () => setDye({ ...other });
        copy.appendChild(chip);
    }
    $("dye-copy-block").classList.toggle("hidden", !copy.children.length);
}

// ---------------------------------------------------------------- dye helpers

const SAVED_DYES_KEY = "b_clothing_saved_dyes";
const MAX_SAVED_DYES = 12;

function loadSavedDyes() {
    try {
        const list = JSON.parse(localStorage.getItem(SAVED_DYES_KEY) || "[]");
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
}

function storeSavedDyes(list) {
    try {
        localStorage.setItem(SAVED_DYES_KEY, JSON.stringify(list.slice(0, MAX_SAVED_DYES)));
    } catch {
        // storage can be unavailable, saved dyes are only a convenience
    }
}

function sameDye(a, b) {
    return !!a && !!b && a.palette === b.palette && a.tint0 === b.tint0 && a.tint1 === b.tint1 && a.tint2 === b.tint2;
}

function dyeText(dye) {
    const palette = catalog.palettes.find((p) => p.hash === dye.palette);
    return `${palette ? palette.label : "?"} · ${dye.tint0}/${dye.tint1}/${dye.tint2}`;
}

function labelOf(key) {
    for (const name of TABS) {
        const cat = (catalog[name] || []).find((c) => c.key === key);
        if (cat) return cat.label;
    }
    return key;
}

function randomTint() {
    return Math.floor(Math.random() * 255);
}

function renderEditor() {
    const pick = currentPick();
    $("category-name").textContent = category.label;
    $("price").textContent = tab === "body" && category.items.length ? `$${category.price} · NPC $${category.npcPrice}` : `$${category.price}`;
    $("models-title").textContent = isMeta() ? "ชิ้น" : "แบบ";
    $("remove").classList.toggle("hidden", tab === "body");
    renderModels(pick);
    renderVariants(pick);
    $("editor").insertBefore(dyeBlock, $("remove"));
    dyeCat = category;
    renderDye();
}

function openCategory(cat) {
    view = "editor";
    category = cat;
    $("dye-panel").classList.add("hidden"); // the editor has the dye controls itself
    $("categories").classList.add("hidden");
    $("editor").classList.remove("hidden");
    $("editor").scrollTop = 0;
    renderEditor();
}

async function preview() {
    const pick = currentPick();
    const data = { tab, category: category.key };
    if (tab === "mp") {
        data.model = pick.model;
        data.variant = pick.variant;
    } else if (isMeta()) {
        data.id = category.items[pick.model - 1].id;
        data.variant = pick.variant;
    } else if (bodyNpcItem(pick)) {
        data.tab = "npc";
        data.id = bodyNpcItem(pick).id;
        data.variant = pick.variant;
    } else {
        data.shape = pick.model;
    }
    // a new piece starts with its own colours
    picked[category.key] = true;
    dyes[category.key] = null;
    refresh();
    renderCart(await post("preview", data));
}

// ---------------------------------------------------------------- dye

const SLIDER_INTERVAL = 66; // about 15 updates a second

// sliders fire on every pixel: the returned function runs fn at most every ms while dragging,
// and the last call always runs (with the arguments of that last call)
function throttleLatest(fn, ms) {
    let timer = null;
    let last = 0;
    return (...args) => {
        const run = () => {
            last = Date.now();
            fn(...args);
        };
        clearTimeout(timer);
        const wait = ms - (Date.now() - last);
        if (wait <= 0) run();
        else timer = setTimeout(run, wait);
    };
}

const postDye = throttleLatest(async (key) => {
    const dye = dyes[key];
    renderCart(await post("tint", dye ? { category: key, ...dye } : { category: key }));
}, SLIDER_INTERVAL);

function sendDye() {
    postDye(dyeCat.key);
}

function setDye(dye) {
    dyes[dyeCat.key] = dye;
    sendDye();
    // the list redraws too so the dye dot of the row shows it is dyed
    if (view === "list") showCategories();
    else renderDye();
}

$("dye-random").onclick = () => {
    const palette = catalog.palettes[Math.floor(Math.random() * catalog.palettes.length)];
    setDye({ palette: palette.hash, tint0: randomTint(), tint1: randomTint(), tint2: randomTint() });
};

$("dye-save").onclick = () => {
    const dye = dyes[dyeCat.key];
    if (!dye) return;
    const list = loadSavedDyes().filter((savedDye) => !sameDye(savedDye, dye));
    list.unshift({ palette: dye.palette, tint0: dye.tint0, tint1: dye.tint1, tint2: dye.tint2 });
    storeSavedDyes(list);
    renderDye();
};

for (const input of document.querySelectorAll("#dye-controls input[type=range]")) {
    input.addEventListener("input", () => {
        input.nextElementSibling.textContent = input.value;
        const dye = dyes[dyeCat.key];
        if (!dye) return;
        dye[input.dataset.tint] = Number(input.value);
        sendDye();
    });
}

// ---------------------------------------------------------------- buttons

$("back").onclick = showCategories;

$("dye-close").onclick = () => {
    dyeOpenKey = null;
    showCategories();
};

$("search").addEventListener("input", () => {
    search = $("search").value.trim().toLowerCase();
    refresh();
});

$("remove").onclick = removeCurrent;

for (const button of document.querySelectorAll(".focus button")) {
    button.onclick = () => focusCamera(button.dataset.focus);
}

$("buy").onclick = async () => {
    $("buy").disabled = true;
    await post("buy");
    $("buy").disabled = false;
};

$("close").onclick = () => post("close");

// ---------------------------------------------------------------- rotate the character

let dragging = false;
let lastX = 0;
let pendingRotate = 0;

$("drag-area").addEventListener("mousedown", (e) => {
    dragging = true;
    lastX = e.clientX;
});
window.addEventListener("mouseup", () => (dragging = false));
window.addEventListener("mousemove", (e) => {
    if (!dragging) return;
    pendingRotate += (e.clientX - lastX) * 0.4;
    lastX = e.clientX;
});
// send the drag a few times a second instead of on every mouse move
setInterval(() => {
    if (Math.abs(pendingRotate) >= 1) {
        post("rotate", { amount: pendingRotate });
        pendingRotate = 0;
    }
}, 50);

// ---------------------------------------------------------------- camera sliders (zoom, up / down)

const ZOOM_STEP = 0.15; // metres per W / S press
let camera = null; // limits and values from lua (shop.lua cameraState), set on open

// sliders go 0-100: zoom to the right = closer, height to the right = higher
function showCamera(state) {
    if (!state || state.distance === undefined) return;
    camera = state;
    $("cam-zoom").value = Math.round(((camera.maxDistance - camera.distance) / (camera.maxDistance - camera.minDistance)) * 100);
    $("cam-height").value = Math.round(((camera.height - camera.minHeight) / (camera.maxHeight - camera.minHeight)) * 100);
}

// same pace as the dye sliders: smooth while dragging, the last value always arrives
const sendCamera = throttleLatest(() => {
    if (!camera) return;
    const zoom = Number($("cam-zoom").value) / 100;
    const up = Number($("cam-height").value) / 100;
    post("camera", {
        distance: camera.maxDistance - zoom * (camera.maxDistance - camera.minDistance),
        height: camera.minHeight + up * (camera.maxHeight - camera.minHeight),
    });
}, SLIDER_INTERVAL);

$("cam-zoom").addEventListener("input", sendCamera);
$("cam-height").addEventListener("input", sendCamera);

// focus buttons and groups reset the camera, the sliders follow
async function focusCamera(focus) {
    setFocusButton(focus);
    showCamera(await post("focus", { focus }));
}

window.addEventListener("keydown", (e) => {
    if ($("shop").classList.contains("hidden") || document.activeElement === $("search")) {
        if (e.key === "Escape") $("search").blur();
        return;
    }
    const key = e.key.toLowerCase();
    if (key === "a") post("rotate", { amount: -10 });
    if (key === "d") post("rotate", { amount: 10 });
    if (key === "w") post("camera", { zoomStep: -ZOOM_STEP }).then(showCamera);
    if (key === "s") post("camera", { zoomStep: ZOOM_STEP }).then(showCamera);
    if (key === "escape") post("close");
});

// ---------------------------------------------------------------- messages from lua

window.addEventListener("message", (event) => {
    const data = event.data;
    if (data.action === "open") {
        if (data.catalog) catalogs[data.gender] = data.catalog;
        catalog = catalogs[data.gender];
        // empty lua tables arrive as arrays
        const objectOf = (value) => (value && !Array.isArray(value) ? value : {});
        owned = { meta: objectOf(data.owned.meta), body: objectOf(data.owned.body), mp: objectOf(data.owned.mp) };
        picks = {};
        picked = {};
        dyes = {};
        dyeOpenKey = null;
        activeKey = null;
        groupByTab = {};
        tab = "mp";
        search = "";
        $("search").value = "";
        $("shop-name").textContent = data.shop || "";
        renderCart({ total: 0, lines: [] });
        setFocusButton("full");
        showCamera(data.camera); // the lua side opens on the full body camera
        renderTabs();
        showCategories();
        $("shop").classList.remove("hidden");
    } else if (data.action === "close") {
        $("shop").classList.add("hidden");
    }
});
