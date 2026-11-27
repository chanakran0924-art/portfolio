// Brake minigame key prompt. Messages from client.lua (SendNUIMessage):
//   { action: "brakeShow", label }            braking started (panel stays hidden)
//   { action: "brakeKey", key, windowMs }     checkpoint reached: show this key
//   { action: "brakeResult", ok }             right key (ok = true) or miss
//   { action: "brakeHide" }                   hide everything
const root = document.getElementById("brake");
const label = document.getElementById("brake-label");
const keycap = document.getElementById("keycap");
const letter = document.getElementById("keycap-letter");
const penalty = document.getElementById("brake-penalty");

// remove and re-add a class so its animation plays again
function replay(el, cls) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
}

function showKey(data) {
    keycap.classList.remove("ok", "miss", "running");
    keycap.style.setProperty("--window", `${Math.max(100, Number(data.windowMs) || 1500)}ms`);
    letter.textContent = data.key || "";
    root.classList.add("visible");
    replay(keycap, "enter");
    replay(keycap, "running");
}

function result(data) {
    keycap.classList.remove("running", "enter");
    if (data.ok) {
        replay(keycap, "ok");
    } else {
        replay(keycap, "miss");
        replay(penalty, "show");
    }
    // hide until the next checkpoint (unless a new key already came in)
    setTimeout(() => {
        if (!keycap.classList.contains("running")) {
            keycap.classList.remove("ok", "miss");
            root.classList.remove("visible");
        }
    }, data.ok ? 300 : 650);
}

window.addEventListener("message", (event) => {
    const data = event.data || {};
    switch (data.action) {
        case "brakeShow":
            // start of braking: set the label, stay hidden until the first checkpoint
            label.textContent = data.label || "";
            letter.textContent = "";
            keycap.classList.remove("ok", "miss", "running", "enter");
            root.classList.remove("visible");
            break;
        case "brakeKey":
            showKey(data);
            break;
        case "brakeResult":
            result(data);
            break;
        case "brakeHide":
            root.classList.remove("visible");
            keycap.classList.remove("running");
            break;
    }
});
