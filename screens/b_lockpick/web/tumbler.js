// Pin tumbler style: move the pick under a pin, hold SPACE to push it up,
// release when the gold gap sits on the shear line. Pins only set in a hidden order;
// the pin that binds feels stiff (rises slower and shakes).
(() => {
    const root = document.getElementById("tumbler");
    const lockEl = document.getElementById("tb-lock");
    const pickEl = document.getElementById("tb-pick");
    const titleEl = document.getElementById("tb-title");
    const dotsEl = document.getElementById("tb-pins");
    const healthEl = document.getElementById("tb-health-fill");
    const statusEl = document.getElementById("tb-status");
    const hintMoveEl = document.getElementById("tb-hint-move");
    const hintPushEl = document.getElementById("tb-hint-push");
    const cancelEl = document.getElementById("tb-cancel");

    // Lock geometry in px (the whole lock is scaled to the screen)
    const LOCK_W = 560;
    const TOP = 18;          // top of the pin channels
    const SHEAR = 132;       // shear line between housing and plug
    const REST = 214;        // bottom of a key pin when not pushed
    const DRIVER_LEN = 48;
    const MAX_LIFT = 78;     // the pick cannot push higher than this
    const PIN_W = 26;
    const PITCH = 56;        // distance between pins
    const FALL_SPEED = 420;  // px per second when a pin drops back

    const s = {
        open: false,
        done: false,
        id: null,
        pins: [],
        order: [],
        setCount: 0,
        selected: 0,
        pickX: 0,
        pushing: false,
        health: 1000,
        lives: 0,
        livesLeft: 0,
        lockedUntil: 0,
        cfg: {},
        labels: {},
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

    function shuffle(list) {
        for (let i = list.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [list[i], list[j]] = [list[j], list[i]];
        }
        return list;
    }

    function channelX(index) {
        const total = (s.pins.length - 1) * PITCH;
        // leave room on the right where the pick comes in
        return (LOCK_W - 70 - total) / 2 + index * PITCH;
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

    function renderDots() {
        dotsEl.replaceChildren();
        const count = s.lives > 0 ? s.lives : s.pins.length;
        for (let i = 0; i < count; i++) {
            const dot = document.createElement("span");
            if (s.lives > 0) {
                dot.className = "lp-dot " + (i < s.livesLeft ? "life" : "lost");
            } else {
                dot.className = "lp-dot" + (i < s.setCount ? " done" : "");
            }
            dotsEl.appendChild(dot);
        }
        titleEl.textContent = `${s.labels.title || ""} ${s.setCount}/${s.pins.length}`;
    }

    function renderHealth() {
        const ratio = clamp(s.health / s.cfg.breakMs, 0, 1);
        healthEl.style.width = `${ratio * 100}%`;
        healthEl.classList.toggle("low", ratio < 0.35);
    }

    // ---- Sound: metal "click" made with Web Audio (no sound files) ----

    let audio = null;

    function clickPart(ctx, at, volume, pitch) {
        // short noise burst = the snap
        const length = Math.floor(ctx.sampleRate * 0.03);
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
            samples[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 4);
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buffer;
        const band = ctx.createBiquadFilter();
        band.type = "bandpass";
        band.frequency.value = 3200 * pitch;
        band.Q.value = 1.5;
        const noiseGain = ctx.createGain();
        noiseGain.gain.value = volume;
        noise.connect(band).connect(noiseGain).connect(ctx.destination);
        noise.start(at);

        // two quick tones = metal ringing
        [2300, 3650].forEach((freq) => {
            const osc = ctx.createOscillator();
            osc.type = "triangle";
            osc.frequency.value = freq * pitch;
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(volume * 0.35, at);
            gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.12);
            osc.connect(gain).connect(ctx.destination);
            osc.start(at);
            osc.stop(at + 0.13);
        });
    }

    function playSetSound() {
        const volume = s.cfg.volume;
        if (!(volume > 0)) {
            return;
        }
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            audio = audio || new AudioCtx();
            if (audio.state === "suspended") {
                audio.resume();
            }
            const now = audio.currentTime;
            // "แกร๊ก": a sharp click then a softer, lower one
            clickPart(audio, now, volume, 1.0);
            clickPart(audio, now + 0.055, volume * 0.55, 0.8);
        } catch (err) {
            // no audio in this browser: play silently
        }
    }

    function flash(cls) {
        root.classList.remove(cls);
        void root.offsetWidth; // restart the animation
        root.classList.add(cls);
    }

    // ---- Build ----

    function build(count) {
        lockEl.querySelectorAll(".tb-chan").forEach((el) => el.remove());
        s.pins = [];
        for (let i = 0; i < count; i++) {
            const chan = document.createElement("div");
            chan.className = "tb-chan";
            chan.innerHTML = '<div class="tb-spring"></div><div class="tb-driver"></div><div class="tb-key"></div>';
            lockEl.insertBefore(chan, pickEl);
            const keyLen = 24 + Math.random() * 44; // 24..68 px
            s.pins.push({
                el: chan,
                spring: chan.children[0],
                driver: chan.children[1],
                key: chan.children[2],
                keyLen,
                target: REST - keyLen - SHEAR, // lift that puts the gap on the shear line
                lift: 0,
                set: false
            });
        }
        s.pins.forEach((pin, i) => {
            pin.el.style.left = `${channelX(i) - PIN_W / 2}px`;
            pin.key.style.height = `${pin.keyLen}px`;
        });
        s.order = shuffle([...Array(count).keys()]);
    }

    // ---- Logic ----

    function bindingPin() {
        return s.order[s.setCount];
    }

    function dropOneSetPin() {
        for (let i = s.setCount - 1; i >= 0; i--) {
            const pin = s.pins[s.order[i]];
            if (pin.set) {
                pin.set = false;
                pin.el.classList.remove("set");
                s.setCount = i;
                return true;
            }
        }
        return false;
    }

    function breakPick(now) {
        s.pushing = false;
        s.lockedUntil = now + s.cfg.lockoutMs;
        flash("broken");
        pickEl.classList.add("broken");
        if (s.lives > 0) {
            s.livesLeft -= 1;
            renderDots();
            if (s.livesLeft <= 0) {
                s.done = true;
                setStatus(s.labels.failed);
                setTimeout(() => finish(false, "broken"), 900);
                return;
            }
        }
        setStatus(s.labels.miss, s.cfg.lockoutMs);
        setTimeout(() => {
            root.classList.remove("broken");
            pickEl.classList.remove("broken");
            s.health = s.cfg.breakMs;
            renderHealth();
        }, s.cfg.lockoutMs);
    }

    // Player let go of SPACE with the pick under the selected pin
    function release() {
        const index = s.selected;
        const pin = s.pins[index];
        if (!pin || pin.set || pin.lift < 3) {
            return;
        }
        const inZone = Math.abs(pin.lift - pin.target) <= s.cfg.zone / 2;
        if (index === bindingPin()) {
            if (inZone) {
                pin.set = true;
                pin.el.classList.add("set");
                s.setCount += 1;
                renderDots();
                flash("click");
                playSetSound();
                setStatus(s.labels.set, 700);
                if (s.setCount >= s.pins.length) {
                    s.done = true;
                    root.classList.add("success");
                    setStatus(s.labels.success);
                    setTimeout(() => finish(true), 600);
                }
                return;
            }
            // binding pin released at the wrong height
            if (s.cfg.dropOnMiss && dropOneSetPin()) {
                renderDots();
                flash("broken");
                setStatus(s.labels.dropped, 1200);
            } else {
                setStatus(s.labels.missRelease, 900);
            }
            return;
        }
        // not the binding pin: it springs straight back, no damage
        setStatus(s.labels.notBinding, 1100);
    }

    function tick(now) {
        if (!s.open) {
            s.frame = null;
            return;
        }
        const dt = Math.min(0.05, (now - s.last) / 1000);
        s.last = now;
        const locked = s.done || now < s.lockedUntil;

        // pick slides to the selected pin
        const targetX = channelX(s.selected);
        s.pickX += (targetX - s.pickX) * Math.min(1, dt * 14);
        const atPin = Math.abs(targetX - s.pickX) < 4;

        s.pins.forEach((pin, index) => {
            const pushed = !locked && s.pushing && atPin && index === s.selected && !pin.set;
            let jitter = 0;
            if (pushed) {
                const binding = index === bindingPin();
                const speed = binding ? s.cfg.bindRise : s.cfg.rise;
                pin.lift = Math.min(MAX_LIFT, pin.lift + speed * dt);
                if (binding) {
                    jitter = (Math.random() * 2 - 1) * 1.2;
                }
                if (pin.lift >= MAX_LIFT) {
                    // pushing against the top: the pick bends
                    s.health -= dt * 1000;
                    jitter = (Math.random() * 2 - 1) * 2;
                    renderHealth();
                    if (s.health <= 0) {
                        breakPick(now);
                    }
                }
            } else if (pin.lift > 0) {
                pin.lift = Math.max(0, pin.lift - FALL_SPEED * dt);
            }

            const keyBottom = REST - pin.lift;
            const keyTop = keyBottom - pin.keyLen;
            // a set driver pin rests on the plug edge; otherwise it rides on the key pin
            const driverBottom = pin.set ? SHEAR : keyTop;
            const driverTop = driverBottom - DRIVER_LEN;
            pin.key.style.top = `${keyTop}px`;
            pin.driver.style.top = `${driverTop}px`;
            pin.spring.style.top = `${TOP}px`;
            pin.spring.style.height = `${Math.max(6, driverTop - TOP)}px`;
            pin.el.style.transform = jitter ? `translateX(${jitter}px)` : "";
        });

        const selected = s.pins[s.selected];
        const tipY = REST - (atPin && selected ? selected.lift : 0);
        pickEl.style.transform = `translate(${s.pickX}px, ${tipY}px)`;

        s.frame = requestAnimationFrame(tick);
    }

    // ---- Open / close ----

    function scale() {
        root.style.setProperty("--tb-scale", clamp(window.innerHeight / 1080, 0.6, 1.6).toFixed(3));
    }

    function close() {
        s.open = false;
        s.done = false;
        s.pushing = false;
        clearTimeout(s.statusTimer);
        root.classList.remove("visible", "broken", "success", "click");
        pickEl.classList.remove("broken");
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
            zone: Number(data.zone) || 10,
            rise: Number(data.rise) || 110,
            bindRise: Number(data.bindRise) || 70,
            breakMs: Number(data.breakMs) || 1100,
            lockoutMs: Number(data.lockoutMs) || 700,
            dropOnMiss: data.dropOnMiss === true,
            volume: data.volume === undefined ? 0.6 : clamp(Number(data.volume) || 0, 0, 1)
        };
        s.lives = Math.max(0, Math.floor(Number(data.lives) || 0));
        s.livesLeft = s.lives;
        s.setCount = 0;
        s.selected = 0;
        s.pushing = false;
        s.lockedUntil = 0;
        s.done = false;
        s.health = s.cfg.breakMs;

        build(clamp(Math.floor(Number(data.pins) || 5), 2, 7));
        s.selected = s.pins.length - 1;
        s.pickX = channelX(s.selected) + 80;

        hintMoveEl.textContent = s.labels.hintPick || "";
        hintPushEl.textContent = s.labels.hintPush || "";
        cancelEl.textContent = s.labels.cancel || "";
        setStatus("");
        root.classList.remove("broken", "success", "click");
        pickEl.classList.remove("broken");
        renderDots();
        renderHealth();
        scale();

        s.open = true;
        root.classList.add("visible");
        document.body.classList.add("lp-open");
        s.last = performance.now();
        if (!s.frame) {
            s.frame = requestAnimationFrame(tick);
        }
    }

    // ---- Input ----

    function select(index) {
        const next = clamp(index, 0, s.pins.length - 1);
        if (next !== s.selected) {
            s.pushing = false; // moving the pick lets the pin drop
            s.selected = next;
        }
    }

    // keyboard only: A / D move the pick, SPACE pushes (no mouse)
    function isPushKey(code) {
        return code === "Space" || code === "KeyW" || code === "ArrowUp";
    }

    window.addEventListener("keydown", (event) => {
        if (!s.open) {
            return;
        }
        if (isPushKey(event.code)) {
            event.preventDefault();
            if (!s.done && performance.now() >= s.lockedUntil) {
                s.pushing = true;
            }
        } else if (event.code === "KeyA" || event.code === "ArrowLeft") {
            event.preventDefault();
            if (!s.pushing) {
                select(s.selected - 1);
            }
        } else if (event.code === "KeyD" || event.code === "ArrowRight") {
            event.preventDefault();
            if (!s.pushing) {
                select(s.selected + 1);
            }
        } else if (event.code === "Escape" || event.code === "Backspace") {
            event.preventDefault();
            finish(false);
        }
    });

    window.addEventListener("keyup", (event) => {
        if (s.open && isPushKey(event.code) && s.pushing) {
            s.pushing = false;
            if (!s.done) {
                release();
            }
        }
    });

    window.addEventListener("blur", () => {
        s.pushing = false;
    });

    window.addEventListener("resize", scale);

    window.Tumbler = { open, close, isOpen: () => s.open };
})();
