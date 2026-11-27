const resource = typeof GetParentResourceName === "function" ? GetParentResourceName() : "b_barbershop";

const $ = (id) => document.getElementById(id);

// parts = [{ id, label, styles[style - 1][color - 1] = { label, swatch? }, noneLabel?, prices: { style, color } }]
// noneLabel: the part has a style 0 with no colour (no beard)
let parts = [];
let active = null; // the part shown now
// owned[part] = worn now, picks[part] = picked in this visit, style / color null until known / picked
let owned = {};
let picks = {};
let prices = {}; // price per part
let price = 0;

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

// nil fields of lua tables do not arrive at all
function slot(value) {
    return { style: value && value.style != null ? value.style : null, color: value && value.color != null ? value.color : null };
}

function colorsOf(part, style) {
    return (style && part.styles[style - 1]) || [];
}

function minStyle(part) {
    return part.noneLabel ? 0 : 1;
}

function wrap(value, min, max) {
    if (value < min) return max;
    if (value > max) return min;
    return value;
}

function styleName(part, style) {
    if (style === 0) return part.noneLabel;
    return `แบบ ${style}`;
}

// ---------------------------------------------------------------- render

function renderTabs() {
    const nav = $("tabs");
    nav.innerHTML = "";
    nav.classList.toggle("hidden", parts.length < 2);
    for (const part of parts) {
        const button = el("button", "tab", part.label);
        button.classList.toggle("active", part === active);
        button.classList.toggle("changed", (prices[part.id] || 0) > 0);
        button.onclick = () => selectPart(part);
        nav.appendChild(button);
    }
    $("prices").textContent = `ทรงใหม่ $${active.prices.style} · เปลี่ยนสีอย่างเดียว $${active.prices.color}`;
}

function renderStyles() {
    const pick = picks[active.id];
    const mine = owned[active.id];
    $("style-title").textContent = `ทรง${active.label}`;
    const shown = pick.style === 0 ? active.noneLabel : (pick.style || "–");
    $("style-value").textContent = `${shown} / ${active.styles.length}`;
    $("style-owned").classList.toggle("hidden", pick.style === null || pick.style !== mine.style);
}

function renderColors() {
    const pick = picks[active.id];
    const mine = owned[active.id];
    const colors = colorsOf(active, pick.style);
    $("colors-block").classList.toggle("hidden", !pick.style);
    $("color-value").textContent = `${pick.color || "–"} / ${colors.length}`;
    const list = $("colors");
    list.innerHTML = "";
    colors.forEach((color, i) => {
        const index = i + 1;
        const button = el("button", "color");
        button.classList.toggle("selected", pick.color === index);
        button.classList.toggle("owned", mine.style === pick.style && mine.color === index);
        const swatch = el("span", "swatch");
        if (color.swatch) swatch.style.background = color.swatch;
        else swatch.classList.add("unknown");
        button.append(swatch, el("span", "", color.label));
        button.onclick = () => pickColor(index);
        list.appendChild(button);
    });
}

function renderSummary() {
    const list = $("cart-lines");
    list.innerHTML = "";
    for (const part of parts) {
        const cost = prices[part.id] || 0;
        if (cost <= 0) continue;
        const pick = picks[part.id];
        const color = colorsOf(part, pick.style)[pick.color - 1];
        const value = color ? `${styleName(part, pick.style)} · ${color.label}` : styleName(part, pick.style);
        const li = el("li");
        li.append(el("span", "", part.label), el("span", "", `${value} · $${cost}`));
        list.appendChild(li);
    }
    $("cart-empty").classList.toggle("hidden", price > 0);
    $("total").textContent = `$${price}`;
    $("buy").disabled = price <= 0;
}

function render() {
    renderTabs();
    renderStyles();
    renderColors();
    renderSummary();
}

// ---------------------------------------------------------------- picking

async function preview() {
    render();
    const result = await post("preview", { part: active.id, ...picks[active.id] });
    if (typeof result.price === "number") {
        price = result.price;
        prices = result.prices || {};
    }
    renderTabs();
    renderSummary();
}

function selectPart(part) {
    active = part;
    render();
}

function stepPart(dir) {
    const index = parts.indexOf(active);
    selectPart(parts[wrap(index + dir, 0, parts.length - 1)]);
}

function pickStyle(style) {
    const pick = picks[active.id];
    if (style === 0) {
        picks[active.id] = { style: 0, color: 0 };
        preview();
        return;
    }
    // keep the same colour on the new style when it has it
    const before = colorsOf(active, pick.style)[pick.color - 1];
    const same = before ? colorsOf(active, style).findIndex((color) => color.label === before.label) : -1;
    picks[active.id] = { style, color: same >= 0 ? same + 1 : 1 };
    preview();
}

function pickColor(color) {
    picks[active.id] = { style: picks[active.id].style, color };
    preview();
}

function stepStyle(dir) {
    const current = picks[active.id].style;
    const start = current === null ? (dir > 0 ? minStyle(active) - 1 : minStyle(active)) : current;
    pickStyle(wrap(start + dir, minStyle(active), active.styles.length));
}

function stepColor(dir) {
    const pick = picks[active.id];
    if (!pick.style) return;
    pickColor(wrap((pick.color || 1) + dir, 1, colorsOf(active, pick.style).length));
}

$("style-prev").onclick = () => stepStyle(-1);
$("style-next").onclick = () => stepStyle(1);
$("color-prev").onclick = () => stepColor(-1);
$("color-next").onclick = () => stepColor(1);

// ---------------------------------------------------------------- buttons

$("buy").onclick = async () => {
    $("buy").disabled = true;
    const result = await post("buy");
    if (!result.ok) $("buy").disabled = price <= 0;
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

const ZOOM_STEP = 0.1; // metres per W / S press
const CAMERA_INTERVAL = 66; // about 15 updates a second
let camera = { distance: 0.9, minDistance: 0.4, maxDistance: 2.0, height: 0, minHeight: -0.4, maxHeight: 0.3 };

// sliders go 0-100: zoom to the right = closer, height to the right = higher
function showCamera(state) {
    if (!state || state.distance === undefined) return;
    camera = state;
    $("cam-zoom").value = Math.round(((camera.maxDistance - camera.distance) / (camera.maxDistance - camera.minDistance)) * 100);
    $("cam-height").value = Math.round(((camera.height - camera.minHeight) / (camera.maxHeight - camera.minHeight)) * 100);
}

let cameraTimer = null;
let lastCameraSent = 0;

function sendCamera() {
    const send = async () => {
        lastCameraSent = Date.now();
        const zoom = Number($("cam-zoom").value) / 100;
        const up = Number($("cam-height").value) / 100;
        await post("camera", {
            distance: camera.maxDistance - zoom * (camera.maxDistance - camera.minDistance),
            height: camera.minHeight + up * (camera.maxHeight - camera.minHeight),
        });
    };
    // smooth while dragging, the last value always arrives
    clearTimeout(cameraTimer);
    const wait = CAMERA_INTERVAL - (Date.now() - lastCameraSent);
    if (wait <= 0) send();
    else cameraTimer = setTimeout(send, wait);
}

$("cam-zoom").addEventListener("input", sendCamera);
$("cam-height").addEventListener("input", sendCamera);

window.addEventListener("keydown", (e) => {
    if ($("shop").classList.contains("hidden")) return;
    const key = e.key.toLowerCase();
    if (key === "a") post("rotate", { amount: -10 });
    if (key === "d") post("rotate", { amount: 10 });
    if (key === "w") post("camera", { zoomStep: -ZOOM_STEP }).then(showCamera);
    if (key === "s") post("camera", { zoomStep: ZOOM_STEP }).then(showCamera);
    if (key === "q") stepPart(-1);
    if (key === "e") stepPart(1);
    if (key === "arrowleft") stepStyle(-1);
    if (key === "arrowright") stepStyle(1);
    if (key === "arrowup") stepColor(-1);
    if (key === "arrowdown") stepColor(1);
    if (key === "escape") post("close");
});

// ---------------------------------------------------------------- messages from lua

window.addEventListener("message", (event) => {
    const data = event.data;
    if (data.action === "open") {
        parts = (data.catalog && data.catalog.parts) || [];
        // a part with no styles (vorp_character not giving the eyebrows) is left out
        parts = parts.filter((part) => part.styles && part.styles.length > 0);
        owned = {};
        picks = {};
        for (const part of parts) {
            owned[part.id] = slot(data.owned && data.owned[part.id]);
            picks[part.id] = { ...owned[part.id] };
        }
        prices = {};
        price = 0;
        active = parts[0];
        $("shop-name").textContent = data.shop || "";
        showCamera(data.camera);
        render();
        $("shop").classList.remove("hidden");
    } else if (data.action === "close") {
        $("shop").classList.add("hidden");
    }
});
