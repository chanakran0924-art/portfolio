const root = document.getElementById("progress");
const label = document.getElementById("progress-label");
const percent = document.getElementById("progress-percent");
const fill = document.getElementById("progress-fill");

let currentId = null;
let startedAt = 0;
let duration = 0;
let frame = null;

function render() {
    const elapsed = performance.now() - startedAt;
    const ratio = Math.min(1, Math.max(0, elapsed / duration));
    fill.style.strokeDashoffset = `${100 - ratio * 100}`;
    percent.textContent = `${Math.floor(ratio * 100)}%`;

    if (ratio < 1) {
        frame = requestAnimationFrame(render);
    } else {
        frame = null;
    }
}

function start(data) {
    if (frame) {
        cancelAnimationFrame(frame);
    }

    currentId = data.id;
    duration = Math.max(1, Number(data.duration) || 1);
    startedAt = performance.now() - Math.max(0, Number(data.elapsed) || 0);
    label.textContent = data.label || "";

    root.classList.add("visible");
    render();
}

function stop(data) {
    if (data.id != null && data.id !== currentId) {
        return;
    }

    if (frame) {
        cancelAnimationFrame(frame);
        frame = null;
    }
    currentId = null;
    root.classList.remove("visible");
}

function configure(data) {
    const style = document.documentElement.style;
    if (typeof data.bottomOffsetPercent === "number") {
        style.setProperty("--bottom", `${data.bottomOffsetPercent}vh`);
    }
    if (typeof data.size === "number") {
        style.setProperty("--size", `${data.size}px`);
    }
    root.classList.toggle("hide-percent", data.showPercent === false);
}

// Move a running bar (Update export): elapsed = how far along it should be now
function update(data) {
    if (data.id !== currentId) {
        return;
    }
    startedAt = performance.now() - Math.max(0, Number(data.elapsed) || 0);
    if (data.flash) {
        root.classList.remove("penalty");
        void root.offsetWidth; // restart the animation
        root.classList.add("penalty");
    }
    if (!frame) {
        render();
    }
}

window.addEventListener("message", (event) => {
    const data = event.data || {};
    switch (data.action) {
        case "start":
            start(data);
            break;
        case "update":
            update(data);
            break;
        case "stop":
            stop(data);
            break;
        case "configure":
            configure(data);
            break;
    }
});

if (typeof GetParentResourceName === "function") {
    fetch(`https://${GetParentResourceName()}/ready`, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify({})
    }).catch(() => {});
}
