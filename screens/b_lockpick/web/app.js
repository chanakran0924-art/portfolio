const root = document.getElementById("lockpick");
const collarEl = document.getElementById("lp-collar");
const cylinderEl = document.getElementById("lp-cylinder");
const driverEl = document.getElementById("lp-driver");
const pinEl = document.getElementById("lp-pin");
const titleEl = document.getElementById("lp-title");
const pinsEl = document.getElementById("lp-pins");
const healthEl = document.getElementById("lp-health-fill");
const statusEl = document.getElementById("lp-status");
const hintMoveEl = document.getElementById("lp-hint-move");
const hintTurnEl = document.getElementById("lp-hint-turn");
const cancelEl = document.getElementById("lp-cancel");

const TURN_SPEED = 150;   // degrees per second while holding the turn key
const RETURN_SPEED = 320; // degrees per second when the key is released
const FULL_TURN = 90;     // cylinder rotation that opens one pin

const state = {
    open: false,
    done: false,
    id: null,
    pins: 3,
    current: 0,
    sweet: 16,      // width of the correct angle range (degrees)
    falloff: 35,    // how far outside the sweet range the lock still turns a bit
    shrink: 2,
    minSweet: 6,
    breakMs: 1200,
    lockoutMs: 700,
    lives: 0,       // pins the player may break, 0 = unlimited
    livesLeft: 0,
    labels: {},
    pinAngle: 0,    // -90 (left) .. 90 (right), 0 = straight up
    target: 0,      // centre of the sweet range for the current pin
    sweetNow: 16,
    rotation: 0,    // cylinder rotation 0 .. FULL_TURN
    health: 1200,
    turning: false,
    lockedUntil: 0,
    last: 0,
    frame: null,
    statusTimer: null
};

function post(name, body) {
    if (typeof GetParentResourceName !== "function") {
        return;
    }
    fetch(`https://${GetParentResourceName()}/${name}`, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify(body || {})
    }).catch(() => {});
}

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

// Header dots: pins left to break when lives are limited, otherwise lock progress
function renderPins() {
    pinsEl.replaceChildren();
    if (state.lives > 0) {
        for (let i = 0; i < state.lives; i++) {
            const dot = document.createElement("span");
            dot.className = "lp-dot " + (i < state.livesLeft ? "life" : "lost");
            pinsEl.appendChild(dot);
        }
    } else {
        for (let i = 0; i < state.pins; i++) {
            const dot = document.createElement("span");
            dot.className = "lp-dot";
            if (i < state.current) {
                dot.classList.add("done");
            } else if (i === state.current) {
                dot.classList.add("current");
            }
            pinsEl.appendChild(dot);
        }
    }

    let title = state.labels.title || "";
    if (state.lives > 0 && state.pins > 1) {
        title += ` ${state.current}/${state.pins}`;
    }
    titleEl.textContent = title;
}

function renderHealth() {
    const ratio = clamp(state.health / state.breakMs, 0, 1);
    healthEl.style.width = `${ratio * 100}%`;
    healthEl.classList.toggle("low", ratio < 0.35);
}

function newPin() {
    state.sweetNow = Math.max(state.minSweet, state.sweet - state.shrink * state.current);
    state.target = (Math.random() * 2 - 1) * (80 - state.sweetNow / 2);
    state.rotation = 0;
    state.health = state.breakMs;
    renderHealth();
}

// How far the cylinder can turn with the pin at this angle
function allowedRotation(angle) {
    const off = Math.abs(angle - state.target) - state.sweetNow / 2;
    if (off <= 0) {
        return FULL_TURN;
    }
    return FULL_TURN * Math.max(0, 1 - off / state.falloff);
}

function setStatus(text, ms) {
    statusEl.textContent = text || "";
    clearTimeout(state.statusTimer);
    if (ms) {
        state.statusTimer = setTimeout(() => {
            if (!state.done) {
                statusEl.textContent = "";
            }
        }, ms);
    }
}

function breakPin(now) {
    state.turning = false;
    state.rotation = 0;
    state.lockedUntil = now + state.lockoutMs;
    root.classList.remove("broken");
    void root.offsetWidth; // restart the shake animation
    root.classList.add("broken");
    pinEl.classList.add("broken");

    if (state.lives > 0) {
        state.livesLeft -= 1;
        renderPins();
        if (state.livesLeft <= 0) {
            // out of pins: show the break, then report failure
            state.done = true;
            setStatus(state.labels.failed);
            setTimeout(() => finish(false, "broken"), 900);
            return;
        }
    }

    setStatus(state.labels.miss, state.lockoutMs);
    setTimeout(() => {
        root.classList.remove("broken");
        pinEl.classList.remove("broken"); // new pin snaps back in place
        state.health = state.breakMs;
        state.pinAngle = 0;
        renderHealth();
    }, state.lockoutMs);
}

function pinOpened() {
    state.current += 1;
    renderPins();
    if (state.current >= state.pins) {
        state.done = true;
        root.classList.add("success");
        setStatus(state.labels.success);
        setTimeout(() => finish(true), 500);
        return;
    }
    state.turning = false;
    newPin();
}

function tick(now) {
    if (!state.open) {
        state.frame = null;
        return;
    }
    const dt = Math.min(0.05, (now - state.last) / 1000);
    state.last = now;

    let jitter = 0;
    const locked = state.done || now < state.lockedUntil;

    if (!locked && state.turning) {
        const allowed = allowedRotation(state.pinAngle);
        if (state.rotation < allowed) {
            state.rotation = Math.min(allowed, state.rotation + TURN_SPEED * dt);
        } else {
            // forcing it: the pin bends and wears out
            state.health -= dt * 1000;
            jitter = (Math.random() * 2 - 1) * 1.8;
            renderHealth();
            if (state.health <= 0) {
                breakPin(now);
            }
        }
        if (state.rotation >= FULL_TURN - 0.5) {
            pinOpened();
        }
    } else if (!state.done) {
        state.rotation = Math.max(0, state.rotation - RETURN_SPEED * dt);
    }

    const turn = `rotateZ(${state.rotation + jitter}deg)`;
    cylinderEl.style.transform = turn;
    driverEl.style.transform = turn;
    pinEl.style.transform = `rotateZ(${state.pinAngle + jitter}deg)`;
    renderGlow();
    state.frame = requestAnimationFrame(tick);
}

// Warm glow around the lock when the pin is close to the right angle
function renderGlow() {
    if (state.done) {
        collarEl.style.filter = "drop-shadow(0 0 20px rgba(255, 255, 255, 0.75))";
        return;
    }
    const distance = Math.abs(state.pinAngle - state.target);
    const proximity = 1 - clamp(distance / (state.falloff * 0.8), 0, 1);
    if (proximity > 0.3) {
        const alpha = (proximity - 0.3) * 0.5;
        collarEl.style.filter = `drop-shadow(0 0 ${proximity * 14}px rgba(255, 255, 255, ${alpha}))`;
    } else {
        collarEl.style.filter = "none";
    }
}

function close() {
    state.open = false;
    state.done = false;
    state.turning = false;
    clearTimeout(state.statusTimer);
    root.classList.remove("visible", "broken", "success");
    pinEl.classList.remove("broken");
    document.body.classList.remove("lp-open");
    if (state.frame) {
        cancelAnimationFrame(state.frame);
        state.frame = null;
    }
}

// reason: "solved", "broken" (out of pins) or "cancel" (ESC)
function finish(success, reason) {
    if (!state.open) {
        return;
    }
    const id = state.id;
    close();
    post("result", { id, success, reason: reason || (success ? "solved" : "cancel") });
}

function open(data) {
    state.id = data.id;
    state.pins = Math.max(1, Number(data.pins) || 3);
    state.sweet = Number(data.sweet) || 16;
    state.falloff = Number(data.falloff) || 35;
    state.shrink = Number(data.shrink) || 0;
    state.minSweet = Number(data.minSweet) || 6;
    state.breakMs = Number(data.breakMs) || 1200;
    state.lockoutMs = Number(data.lockoutMs) || 700;
    state.labels = data.labels || {};
    state.lives = Math.max(0, Math.floor(Number(data.lives) || 0));
    state.livesLeft = state.lives;
    state.current = 0;
    state.pinAngle = 0;
    state.turning = false;
    state.lockedUntil = 0;
    state.done = false;

    hintMoveEl.textContent = state.labels.hintMove || "";
    hintTurnEl.textContent = state.labels.hintTurn || "";
    cancelEl.textContent = state.labels.cancel || "";
    setStatus("");
    root.classList.remove("broken", "success");
    pinEl.classList.remove("broken");
    renderPins();
    newPin();

    state.open = true;
    root.classList.add("visible");
    document.body.classList.add("lp-open");
    state.last = performance.now();
    if (!state.frame) {
        state.frame = requestAnimationFrame(tick);
    }
}

window.addEventListener("message", (event) => {
    const data = event.data || {};
    if (data.action === "open") {
        // style "tumbler" is handled by tumbler.js, "dial" by dial.js
        if (data.style === "tumbler" && window.Tumbler) {
            window.Tumbler.open(data);
        } else if (data.style === "dial" && window.Dial) {
            window.Dial.open(data);
        } else {
            open(data);
        }
    } else if (data.action === "close") {
        close();
        if (window.Tumbler) {
            window.Tumbler.close();
        }
        if (window.Dial) {
            window.Dial.close();
        }
    }
});

window.addEventListener("mousemove", (event) => {
    // the pin cannot move while the lock is being turned
    if (!state.open || state.turning || state.done) {
        return;
    }
    // the pin pivots on the keyhole, the centre of the collar image
    const box = collarEl.getBoundingClientRect();
    const dx = event.clientX - (box.left + box.width / 2);
    const dy = event.clientY - (box.top + box.height / 2);
    state.pinAngle = clamp(Math.atan2(dx, -dy) * 180 / Math.PI, -90, 90);
});

function isTurnKey(code) {
    return code === "Space" || code === "KeyW" || code === "KeyA" || code === "KeyS" || code === "KeyD"
        || code === "ArrowLeft" || code === "ArrowRight";
}

window.addEventListener("keydown", (event) => {
    if (!state.open) {
        return;
    }
    if (isTurnKey(event.code)) {
        event.preventDefault();
        if (performance.now() >= state.lockedUntil) {
            state.turning = true;
        }
    } else if (event.code === "Escape" || event.code === "Backspace") {
        event.preventDefault();
        finish(false);
    }
});

window.addEventListener("keyup", (event) => {
    if (isTurnKey(event.code)) {
        state.turning = false;
    }
});

window.addEventListener("blur", () => {
    state.turning = false;
});

post("ready");
