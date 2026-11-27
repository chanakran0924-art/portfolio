// Safe dial style: turn the dial 0-99 in the direction shown, listen for the clicks getting louder,
// press SPACE on the right number. Directions alternate each number, like a real safe.
(() => {
    const root = document.getElementById("dial");
    const faceEl = document.getElementById("dl-face");
    const dialEl = document.getElementById("dl-dial");
    const comboEl = document.getElementById("dl-combo");
    const dirEl = document.getElementById("dl-dir");
    const readEl = document.getElementById("dl-read");
    const titleEl = document.getElementById("dl-title");
    const dotsEl = document.getElementById("dl-pins");
    const statusEl = document.getElementById("dl-status");
    const hintMoveEl = document.getElementById("dl-hint-move");
    const hintLockEl = document.getElementById("dl-hint-lock");
    const cancelEl = document.getElementById("dl-cancel");

    const RIGHT = 1;          // turning right = clockwise
    const LEFT = -1;

    const s = {
        open: false,
        done: false,
        id: null,
        angle: 0,             // face rotation in degrees (clockwise +)
        lastNumber: 0,
        lastDir: 0,
        targets: [],
        found: [],
        index: 0,
        lives: 0,
        livesLeft: 0,
        keys: { left: false, right: false },
        cfg: {},
        labels: {},
        last: 0,
        frame: null,
        statusTimer: null,
        glowUntil: 0,
        shake: 0,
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

    // number under the pointer: turning right (clockwise) counts down, like a real dial
    function numberAt(angle) {
        return ((Math.round(-angle / 3.6) % 100) + 100) % 100;
    }

    function distance(a, b) {
        const d = Math.abs(a - b) % 100;
        return Math.min(d, 100 - d);
    }

    function requiredDir() {
        return s.index % 2 === 0 ? RIGHT : LEFT;
    }

    // ---- Sound (Web Audio, no files) ----

    let audio = null;

    function ctx() {
        if (!(s.cfg.volume > 0)) {
            return null;
        }
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            audio = audio || new AudioCtx();
            if (audio.state === "suspended") {
                audio.resume();
            }
            return audio;
        } catch (err) {
            return null;
        }
    }

    // short metal tick; strength 0-1 makes it louder and brighter
    function tick(strength) {
        const a = ctx();
        if (!a) {
            return;
        }
        const t = a.currentTime;
        const osc = a.createOscillator();
        osc.type = "square";
        osc.frequency.value = 1800 + strength * 1400;
        const gain = a.createGain();
        const vol = s.cfg.volume * (0.04 + strength * 0.4);
        gain.gain.setValueAtTime(vol, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
        const band = a.createBiquadFilter();
        band.type = "bandpass";
        band.frequency.value = 2600;
        band.Q.value = 2;
        osc.connect(band).connect(gain).connect(a.destination);
        osc.start(t);
        osc.stop(t + 0.03);
    }

    // heavy "thunk" when the wheel lines up
    function thunk() {
        const a = ctx();
        if (!a) {
            return;
        }
        const t = a.currentTime;
        const osc = a.createOscillator();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(220, t);
        osc.frequency.exponentialRampToValueAtTime(70, t + 0.12);
        const gain = a.createGain();
        gain.gain.setValueAtTime(s.cfg.volume * 0.9, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        osc.connect(gain).connect(a.destination);
        osc.start(t);
        osc.stop(t + 0.2);
    }

    // ---- Render ----

    function buildFace() {
        faceEl.replaceChildren();
        for (let n = 0; n < 100; n++) {
            const tickEl = document.createElement("i");
            tickEl.className = "dl-tick" + (n % 10 === 0 ? " big" : n % 5 === 0 ? " mid" : "");
            tickEl.style.transform = `rotate(${n * 3.6}deg)`;
            faceEl.appendChild(tickEl);
            if (n % 10 === 0) {
                const label = document.createElement("span");
                label.className = "dl-num";
                label.textContent = String(n);
                label.style.transform = `rotate(${n * 3.6}deg) translateY(calc(var(--dl-r) * -0.74)) rotate(${-n * 3.6}deg)`;
                faceEl.appendChild(label);
            }
        }
    }

    function renderCombo() {
        comboEl.replaceChildren();
        s.targets.forEach((_, i) => {
            const slot = document.createElement("span");
            slot.className = "dl-slot";
            if (i < s.index) {
                slot.classList.add("done");
                slot.textContent = String(s.found[i]).padStart(2, "0");
            } else {
                slot.textContent = "--";
                if (i === s.index) {
                    slot.classList.add("current");
                }
            }
            comboEl.appendChild(slot);
        });
        dirEl.textContent = s.done ? "" : (requiredDir() === RIGHT ? s.labels.turnRight : s.labels.turnLeft) || "";
        dirEl.classList.toggle("left", requiredDir() === LEFT);
    }

    function renderDots() {
        dotsEl.replaceChildren();
        for (let i = 0; i < s.lives; i++) {
            const dot = document.createElement("span");
            dot.className = "lp-dot " + (i < s.livesLeft ? "life" : "lost");
            dotsEl.appendChild(dot);
        }
        titleEl.textContent = `${s.labels.title || ""} ${s.index}/${s.targets.length}`;
    }

    function setStatus(text, ms) {
        statusEl.textContent = text || "";
        clearTimeout(s.statusTimer);
        if (ms) {
            s.statusTimer = setTimeout(() => {
                if (!s.done) {
                    statusEl.textContent = "";
                }
            }, ms);
        }
    }

    function flash(cls) {
        root.classList.remove(cls);
        void root.offsetWidth;
        root.classList.add(cls);
    }

    // ---- Logic ----

    // called whenever the number under the pointer changes
    function crossed(number, dir) {
        const target = s.targets[s.index];
        if (target === undefined) {
            return;
        }
        const d = distance(number, target);
        const right = dir === requiredDir();
        if (right && d <= s.cfg.tolerance) {
            thunk();
            s.glowUntil = performance.now() + 350;
            s.shake = 1;
        } else if (right && d <= s.cfg.near) {
            const strength = 1 - d / (s.cfg.near + 1);
            tick(strength);
            s.shake = Math.max(s.shake, strength * 0.6);
        } else {
            tick(0); // faint click on every number
        }
    }

    function lockIn() {
        if (s.done) {
            return;
        }
        const number = numberAt(s.angle);
        const target = s.targets[s.index];
        if (distance(number, target) <= s.cfg.tolerance && s.lastDir === requiredDir()) {
            s.found.push(target);
            s.index += 1;
            thunk();
            flash("click");
            setStatus((s.labels.numberSet || "%d").replace("%d", String(target).padStart(2, "0")), 900);
            renderCombo();
            renderDots();
            if (s.index >= s.targets.length) {
                s.done = true;
                root.classList.add("success");
                setStatus(s.labels.success);
                setTimeout(() => finish(true), 700);
            }
            return;
        }
        // wrong number: costs one try when tries are limited
        flash("broken");
        if (s.lives > 0) {
            s.livesLeft -= 1;
            renderDots();
            if (s.livesLeft <= 0) {
                s.done = true;
                setStatus(s.labels.dialFailed || s.labels.failed);
                setTimeout(() => finish(false, "broken"), 900);
                return;
            }
        }
        setStatus(s.labels.wrongNumber, 900);
    }

    function turn(delta) {
        if (s.done || !delta) {
            return;
        }
        s.angle += delta;
        s.lastDir = delta > 0 ? RIGHT : LEFT;
        const number = numberAt(s.angle);
        if (number !== s.lastNumber) {
            // fast turns can skip numbers: click once per number passed
            const steps = Math.min(10, distance(number, s.lastNumber));
            for (let i = 0; i < steps; i++) {
                const n = (s.lastNumber - s.lastDir * (i + 1) + 100) % 100;
                crossed(n, s.lastDir);
            }
            s.lastNumber = number;
        }
    }

    function tick_(now) {
        if (!s.open) {
            s.frame = null;
            return;
        }
        const dt = Math.min(0.05, (now - s.last) / 1000);
        s.last = now;

        const keyDir = (s.keys.right ? 1 : 0) - (s.keys.left ? 1 : 0);
        if (keyDir) {
            turn(keyDir * s.cfg.speed * 3.6 * dt);
        }

        s.shake = Math.max(0, s.shake - dt * 3);
        const jx = (Math.random() * 2 - 1) * s.shake * 2.2;
        const jy = (Math.random() * 2 - 1) * s.shake * 2.2;
        faceEl.style.transform = `rotate(${s.angle}deg)`;
        dialEl.style.transform = `translate(${jx}px, ${jy}px)`;
        dialEl.classList.toggle("glow", now < s.glowUntil);
        readEl.textContent = String(numberAt(s.angle)).padStart(2, "0");

        s.frame = requestAnimationFrame(tick_);
    }

    // ---- Open / close ----

    function scale() {
        root.style.setProperty("--dl-scale", clamp(window.innerHeight / 1080, 0.6, 1.6).toFixed(3));
    }

    function makeTargets(count) {
        const list = [];
        let prev = 0;
        while (list.length < count) {
            const n = Math.floor(Math.random() * 100);
            // keep numbers apart so each one needs a real turn
            if (distance(n, prev) >= 15 && !list.includes(n)) {
                list.push(n);
                prev = n;
            }
        }
        return list;
    }

    function close() {
        s.open = false;
        s.done = false;
        s.keys.left = s.keys.right = false;
        clearTimeout(s.statusTimer);
        root.classList.remove("visible", "broken", "success", "click");
        document.body.classList.remove("lp-open");
        if (s.frame) {
            cancelAnimationFrame(s.frame);
            s.frame = null;
        }
    }

    function finish(success, reason) {
        if (!s.open) {
            return;
        }
        const id = s.id;
        close();
        post("result", { id, success, reason: reason || (success ? "solved" : "cancel") });
    }

    function open(data) {
        s.id = data.id;
        s.labels = data.labels || {};
        s.cfg = {
            tolerance: Math.max(0, Math.floor(Number(data.tolerance) || 0)),
            near: Math.max(2, Number(data.near) || 10),
            speed: Math.max(4, Number(data.speed) || 20),
            volume: data.volume === undefined ? 0.6 : clamp(Number(data.volume) || 0, 0, 1)
        };
        s.lives = Math.max(0, Math.floor(Number(data.lives) || 0));
        s.livesLeft = s.lives;
        s.targets = makeTargets(clamp(Math.floor(Number(data.pins) || 3), 2, 5));
        s.found = [];
        s.index = 0;
        s.angle = Math.random() * 360;
        s.lastNumber = numberAt(s.angle);
        s.lastDir = 0;
        s.done = false;
        s.shake = 0;

        hintMoveEl.textContent = s.labels.hintTurn2 || "";
        hintLockEl.textContent = s.labels.hintLock || "";
        cancelEl.textContent = s.labels.cancel || "";
        setStatus("");
        root.classList.remove("broken", "success", "click");
        buildFace();
        renderCombo();
        renderDots();
        scale();

        s.open = true;
        root.classList.add("visible");
        document.body.classList.add("lp-open");
        s.last = performance.now();
        if (!s.frame) {
            s.frame = requestAnimationFrame(tick_);
        }
    }

    // ---- Input ----

    // keyboard only: A / D turn the dial, SPACE locks the number (no mouse)
    function setKey(code, down) {
        if (code === "KeyA" || code === "ArrowLeft") {
            s.keys.left = down;
            return true;
        }
        if (code === "KeyD" || code === "ArrowRight") {
            s.keys.right = down;
            return true;
        }
        return false;
    }

    window.addEventListener("keydown", (event) => {
        if (!s.open) {
            return;
        }
        if (setKey(event.code, true)) {
            event.preventDefault();
        } else if (event.code === "Space" || event.code === "Enter") {
            event.preventDefault();
            if (!event.repeat) {
                lockIn();
            }
        } else if (event.code === "Escape" || event.code === "Backspace") {
            event.preventDefault();
            finish(false);
        }
    });

    window.addEventListener("keyup", (event) => {
        if (s.open) {
            setKey(event.code, false);
        }
    });

    window.addEventListener("blur", () => {
        s.keys.left = s.keys.right = false;
    });

    window.addEventListener("resize", scale);

    window.Dial = { open, close, isOpen: () => s.open };
})();
