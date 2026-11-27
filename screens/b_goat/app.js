// Goat HUD: food / water / ready-to-milk bars. Lua sends { action: "hud", show, food, water, ready,
// milkLeft, milkTimes, minStat, state } only when something changed.

const hud = document.getElementById("hud");
const stateEl = document.getElementById("state");
const hintEl = document.getElementById("hint");
const leftEl = document.getElementById("left");

const STATE_TEXT = { eating: "กำลังกินหญ้า", drinking: "กำลังดื่มน้ำ", wandering: "เดินเล่น" };

function setStat(id, value, low) {
    const el = document.getElementById(id);
    const v = Math.max(0, Math.min(100, Math.round(value || 0)));
    el.querySelector(".fill").style.width = v + "%";
    el.querySelector(".value").textContent = v + "%";
    el.classList.toggle("low", !!low);
    return v;
}

function render(d) {
    const food = setStat("food", d.food, d.food < d.minStat);
    const water = setStat("water", d.water, d.water < d.minStat);
    const ready = setStat("milk", d.ready, false);
    document.getElementById("milk").classList.toggle("full", ready >= 100);

    stateEl.textContent = STATE_TEXT[d.state] || "";
    stateEl.classList.toggle("on", !!STATE_TEXT[d.state]);

    let hint = "";
    let good = false;
    if (ready >= 100) {
        hint = "รีดนมได้แล้ว กด R ข้างแพะ (ลงจากหลังก่อน)";
        good = true;
    } else if (food < d.minStat || water < d.minStat) {
        hint = `ให้อาหารและน้ำถึง ${d.minStat}% นมถึงจะเพิ่ม`;
    } else {
        hint = "นมกำลังเพิ่ม";
    }
    hintEl.textContent = hint;
    hintEl.classList.toggle("good", good);

    leftEl.replaceChildren();
    for (let i = 0; i < (d.milkTimes || 0); i++) {
        const dot = document.createElement("i");
        if (i < d.milkLeft) dot.className = "on";
        leftEl.appendChild(dot);
    }
    leftEl.title = `รีดได้อีก ${d.milkLeft} ครั้ง`;
}

window.addEventListener("message", (event) => {
    const d = event.data;
    if (!d || d.action !== "hud") return;
    if (d.show) render(d);
    hud.classList.toggle("show", !!d.show);
});
