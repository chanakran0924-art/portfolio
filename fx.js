(function () {
    // The art (colour journey, flowers, fades, monologue) is slow and gentle, so it always plays.
    // Only harsh motion (smooth-scroll jumps) follows the OS "reduce motion" setting, via `calm`.
    var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var reduce = false;
    var fine = window.matchMedia("(pointer: fine)").matches;

    // every visit starts at the opening scene: no restored scroll position, no #hash jump
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    scrollTo(0, 0);
    var $ = function (s, r) { return (r || document).querySelector(s); };
    var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

    /* ---------- text splitting (Thai-safe) ---------- */
    function graphemes(s) {
        if (window.Intl && Intl.Segmenter) {
            return Array.from(new Intl.Segmenter("th", { granularity: "grapheme" }).segment(s), function (x) { return x.segment; });
        }
        return Array.from(s);
    }
    function words(s) {
        if (window.Intl && Intl.Segmenter) {
            return Array.from(new Intl.Segmenter("th", { granularity: "word" }).segment(s), function (x) { return x.segment; });
        }
        return s.split(/(\s+)/);
    }

    $$("[data-split]").forEach(function (el, row) {
        var text = el.textContent;
        el.textContent = "";
        el.setAttribute("aria-label", text);
        graphemes(text).forEach(function (g, i) {
            var s = document.createElement("span");
            s.className = "ch";
            s.setAttribute("aria-hidden", "true");
            s.textContent = g;
            s.style.transitionDelay = (0.5 + row * 0.5 + i * 0.07) + "s";
            el.appendChild(s);
        });
    });

    var scrub = $("#scrub"), scrubWords = [];
    if (scrub) {
        var txt = scrub.textContent;
        scrub.textContent = "";
        words(txt).forEach(function (w) {
            if (!w.trim()) { scrub.appendChild(document.createTextNode(w)); return; }
            var s = document.createElement("span");
            s.className = "w";
            s.textContent = w;
            scrub.appendChild(s);
            scrubWords.push(s);
        });
    }

    /* ---------- loader ---------- */
    var line = $("#loader-line"), loader = $("#loader");
    var t0 = performance.now(), dur = reduce ? 1 : 3200;
    document.body.classList.add("loading");
    (function load(now) {
        var k = Math.min(1, (now - t0) / dur);
        line.style.transform = "scaleX(" + k + ")";
        if (k < 1) return requestAnimationFrame(load);
        loader.classList.add("wait");
        var entered = false;
        function enter(e) {
            if (entered) return; entered = true;
            loader.removeEventListener("pointerdown", enter);
            removeEventListener("keydown", enter);
            var a = document.getElementById("bgm");
            if (a) { a.volume = Number(document.getElementById("vol").value) / 100; a.play().catch(function () {}); }
            if (window.__countEntry) window.__countEntry();
            scrollTo(0, 0);
            loader.classList.add("done");
            document.body.classList.remove("loading");
            document.body.classList.add("ready");
            if (window.__ghostStroke) setTimeout(window.__ghostStroke, 900);
        }
        loader.addEventListener("pointerdown", enter);
        addEventListener("keydown", enter);
    })(t0);

    /* ---------- loader: flowers at the edges grow, bloom, wilt and die — like light projected on a wall ---------- */
    (function () {
        var host = $("#loader");
        if (!host || reduce) return;
        var cv = document.createElement("canvas");
        cv.className = "bloom";
        cv.setAttribute("aria-hidden", "true");
        host.insertBefore(cv, host.firstChild);
        var cx = cv.getContext("2d"), dpr = Math.min(window.devicePixelRatio || 1, 2), W = 0, H = 0;
        function size() { W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0); }
        size();
        addEventListener("resize", size);

        var PETALS = [
            [201, 122, 128], [214, 168, 96], [142, 59, 74], [155, 139, 180], [232, 214, 196], [190, 92, 70], [226, 190, 200]
        ];
        var STEM = [104, 120, 88], DEAD = [118, 92, 70];
        function rnd(a, b) { return a + Math.random() * (b - a); }
        function lerp(a, b, t) { return a + (b - a) * t; }
        function mixc(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
        function rgba(c, a) { return "rgba(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + "," + a.toFixed(3) + ")"; }
        function ease(t) { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }
        // life stages in seconds
        var GROW = 2.6, BLOOM = 1.8, HOLD = 2.4, WILT = 3.2, DIE = 1.8, LIFE = GROW + BLOOM + HOLD + WILT + DIE;

        function spawn() {
            var side = Math.random(), x, y, dir;
            var m = Math.min(W, H);
            if (side < 0.36) { x = -4; y = rnd(H * 0.25, H * 1.02); dir = rnd(-1.2, -0.2); }            // left edge, reaching in and up
            else if (side < 0.72) { x = W + 4; y = rnd(H * 0.25, H * 1.02); dir = Math.PI + rnd(0.2, 1.2); } // right edge
            else { x = Math.random() < 0.5 ? rnd(0, W * 0.24) : rnd(W * 0.76, W); y = H + 4; dir = -Math.PI / 2 + rnd(-0.5, 0.5); } // bottom corners
            var len = rnd(0.18, 0.42) * m;
            var bend = rnd(-0.6, 0.6);
            var n = 5 + (Math.random() * 4 | 0);
            var petals = [];
            for (var i = 0; i < n * 2; i++) petals.push({ a: (i / n) * Math.PI * 2 + (i >= n ? Math.PI / n : 0) + rnd(-0.15, 0.15), l: i >= n ? rnd(0.55, 0.72) : rnd(0.85, 1.15), fall: Math.random() < 0.55, fx: 0, fy: 0, vx: rnd(-12, 12), vy: rnd(8, 22), spin: rnd(-1.5, 1.5) });
            return {
                x: x, y: y, dir: dir, len: len, bend: bend, t: -rnd(0, 0.4),
                size: rnd(0.12, 0.22) * m * 0.55, col: PETALS[Math.random() * PETALS.length | 0],
                petals: petals, leaves: [rnd(0.32, 0.45), rnd(0.55, 0.72)], leafSide: Math.random() < 0.5 ? 1 : -1,
                sway: rnd(0, 6.28)
            };
        }

        // point on the stem at fraction s, with droop applied while wilting
        function stemPoint(f, s, droop, now) {
            var sway = Math.sin(now * 0.6 + f.sway) * 0.04 * s;
            var a = f.dir + f.bend * s * 0.9 + sway;
            // gravity pulls the upper part of the stem down as it wilts
            var down = Math.PI / 2;
            var d = a + (angDiff(a, down)) * droop * s * s * 0.85;
            return { a: d };
        }
        function angDiff(a, b) { var d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

        function walk(f, upto, droop, now, cb) {
            var steps = 28, x = f.x, y = f.y, seg = f.len / steps, last = null;
            for (var i = 1; i <= steps; i++) {
                var s = i / steps;
                if (s > upto + 1e-6) break;
                var a = stemPoint(f, s, droop, now).a;
                x += Math.cos(a) * seg; y += Math.sin(a) * seg;
                last = { x: x, y: y, a: a, s: s };
                cb(last);
            }
            return last;
        }

        var flowers = [], next = 0, t0 = performance.now(), running = true;
        // open on a garden already in motion: some sprouting, some in bloom, some wilting
        for (var s0 = 0; s0 < 9; s0++) { var f0 = spawn(); f0.t = rnd(0.8, GROW + BLOOM + HOLD + WILT * 0.6); flowers.push(f0); }
        function frame(ms) {
            if (!running) return;
            var now = (ms - t0) / 1000;
            cx.clearRect(0, 0, W, H);
            if (now > next && flowers.length < 16) { flowers.push(spawn()); next = now + rnd(0.28, 0.7); }
            // projector flicker: the whole image breathes a little
            cv.style.opacity = (0.88 + Math.sin(now * 7.3) * 0.02 + Math.sin(now * 2.1) * 0.03).toFixed(3);

            for (var k = flowers.length - 1; k >= 0; k--) {
                var f = flowers[k];
                f.t += 1 / 60;
                var t = f.t;
                if (t >= LIFE) { flowers.splice(k, 1); continue; }
                if (t < 0) continue;
                var grow = ease(t / GROW);
                var bloom = ease((t - GROW) / BLOOM);
                var wilt = ease((t - GROW - BLOOM - HOLD) / WILT);
                var die = ease((t - GROW - BLOOM - HOLD - WILT) / DIE);
                var alpha = 1 - die;
                var stemCol = mixc(STEM, DEAD, wilt);

                // stem
                cx.save();
                cx.lineCap = "round";
                cx.shadowColor = rgba(stemCol, 0.35 * alpha);
                cx.shadowBlur = 6;
                cx.strokeStyle = rgba(stemCol, 0.85 * alpha);
                cx.lineWidth = Math.max(1.2, f.len * 0.012);
                cx.beginPath();
                cx.moveTo(f.x, f.y);
                var tip = walk(f, grow, wilt, now, function (p) { cx.lineTo(p.x, p.y); });
                cx.stroke();

                // leaves unfurl along the stem
                walk(f, grow, wilt, now, function (p) {
                    f.leaves.forEach(function (at, li) {
                        if (Math.abs(p.s - Math.round(at * 28) / 28) > 1e-6) return;
                        var open = ease((grow - at) / 0.25);
                        if (open <= 0) return;
                        var side = (li % 2 ? -1 : 1) * f.leafSide;
                        var la = p.a + side * (0.9 - wilt * 0.5) + side * wilt * 0.6;
                        var L = f.len * 0.16 * open * (1 - wilt * 0.25);
                        cx.save();
                        cx.translate(p.x, p.y);
                        cx.rotate(la);
                        cx.fillStyle = rgba(mixc(STEM, DEAD, wilt * 1.1), 0.75 * alpha);
                        cx.beginPath();
                        cx.moveTo(0, 0);
                        cx.quadraticCurveTo(L * 0.5, -L * 0.32, L, 0);
                        cx.quadraticCurveTo(L * 0.5, L * 0.32, 0, 0);
                        cx.fill();
                        cx.restore();
                    });
                });
                cx.restore();

                if (!tip || grow < 0.98) continue;

                // flower head: bud → bloom → droop → petals fall
                var head = f.size * (0.35 + 0.65 * bloom);
                var petalCol = mixc(f.col, DEAD, wilt * 0.85);
                cx.save();
                cx.translate(tip.x, tip.y);
                cx.shadowColor = rgba(f.col, 0.55 * alpha * (1 - wilt * 0.7));
                cx.shadowBlur = 16;
                f.petals.forEach(function (p, i) {
                    var gone = p.fall && wilt > 0.35 + (i % 3) * 0.15;
                    if (gone) {
                        // a fallen petal drifts down on its own
                        p.fx += p.vx / 60 + Math.sin(now * 2 + i) * 0.4;
                        p.fy += p.vy / 60;
                        p.vy += 0.25;
                    }
                    var open = bloom * (1 - wilt * 0.45);
                    var a = p.a + Math.sin(now * 0.8 + i) * 0.04;
                    // wilting petals sag toward the ground
                    a = a + angDiff(a, Math.PI / 2) * wilt * 0.55;
                    var L = head * p.l * (0.45 + open * 0.55);
                    var Wd = head * 0.42 * (0.4 + open * 0.6) * (1 - wilt * 0.35);
                    cx.save();
                    cx.translate(p.fx, p.fy);
                    cx.rotate(a + (gone ? p.spin * (p.fy / 60) : 0));
                    var g = cx.createLinearGradient(0, 0, L, 0);
                    g.addColorStop(0, rgba(mixc(petalCol, [60, 30, 30], 0.25), 0.9 * alpha));
                    g.addColorStop(1, rgba(petalCol, (gone ? 0.6 : 0.85) * alpha));
                    cx.fillStyle = g;
                    cx.beginPath();
                    cx.moveTo(0, 0);
                    cx.bezierCurveTo(L * 0.3, -Wd, L * 0.85, -Wd * 0.8, L, 0);
                    cx.bezierCurveTo(L * 0.85, Wd * 0.8, L * 0.3, Wd, 0, 0);
                    cx.fill();
                    cx.restore();
                });
                // centre
                cx.fillStyle = rgba(mixc([92, 64, 40], DEAD, wilt), 0.9 * alpha);
                cx.beginPath(); cx.arc(0, 0, head * 0.16, 0, 6.2832); cx.fill();
                cx.restore();
            }
            requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
        // stop drawing once the visitor has entered and the loader has faded away
        new MutationObserver(function () {
            if (host.classList.contains("done")) setTimeout(function () { running = false; cv.remove(); }, 1200);
        }).observe(host, { attributes: true, attributeFilter: ["class"] });
    })();

    /* ---------- pointer: cursor, lens ---------- */
    var px = 0, py = 0, cx = 0, cy = 0;
    var cursor = $("#cursor"), lens = $("#lens");
    var lx = -999, ly = -999;
    addEventListener("pointermove", function (e) {
        px = e.clientX; py = e.clientY;
        if (lens) {
            var r = lens.getBoundingClientRect();
            var x = e.clientX - r.left, y = e.clientY - r.top;
            if (x > -80 && y > -80 && x < r.width + 80 && y < r.height + 80) {
                lens.style.setProperty("--lx", x + "px");
                lens.style.setProperty("--ly", y + "px");
                lens.classList.add("live");
            } else {
                lens.classList.remove("live");
            }
        }
    });
    if (fine && !reduce) {
        document.body.classList.add("has-cursor");
        document.addEventListener("pointerover", function (e) {
            var t = e.target.closest && e.target.closest("a, button, .pick, input, .skills li, .poster");
            cursor.classList.toggle("big", !!t);
        });
    }
    function loop() {
        cx += (px - cx) * 0.18; cy += (py - cy) * 0.18;
        cursor.style.transform = "translate(" + cx + "px," + cy + "px)";
        requestAnimationFrame(loop);
    }
    if (!reduce) requestAnimationFrame(loop);
    else cursor.style.display = "none";


    /* ---------- brush flick, first screen only ---------- */
    if (!reduce) {
        var hero = $("#home"), pc = $("#paint"), pctx = pc.getContext("2d");
        var pdpr = Math.min(window.devicePixelRatio || 1, 2);
        var palette = ["#e23b2b", "#1d3fbf", "#e2a31a", "#141414", "#d4538a", "#128a62"];
        var plast = null, ptime = 0;
        function psize() {
            var r = hero.getBoundingClientRect();
            pc.width = Math.max(1, Math.round(r.width * pdpr));
            pc.height = Math.max(1, Math.round(r.height * pdpr));
        }
        psize();
        addEventListener("resize", psize);
        function speck(x, y, rad, rot) {
            pctx.beginPath();
            pctx.ellipse(x, y, Math.max(0.6, rad), Math.max(0.6, rad * (0.45 + Math.random() * 0.8)), rot, 0, 6.2832);
            pctx.fill();
        }
        hero.addEventListener("pointermove", function (e) {
            var r = hero.getBoundingClientRect();
            if (r.top < -80 || r.bottom < innerHeight * 0.55) { plast = null; return; }
            var x = (e.clientX - r.left) * pdpr, y = (e.clientY - r.top) * pdpr;
            var now = performance.now();
            if (!plast) { plast = { x: x, y: y }; ptime = now; return; }
            var dt = Math.max(8, now - ptime);
            var dx = x - plast.x, dy = y - plast.y, dist = Math.hypot(dx, dy) || 1;
            var speed = dist / pdpr / dt;
            plast = { x: x, y: y }; ptime = now;
            if (speed < 0.35) return;
            var kick = Math.min(speed, 2.4);
            var ang = Math.atan2(dy, dx);
            var col = palette[(Math.random() * palette.length) | 0];
            var n = Math.min(18, Math.round(5 + kick * 6));
            pctx.fillStyle = col;
            pctx.globalAlpha = 0.92;
            for (var i = 0; i < n; i++) {
                var a = ang + (Math.random() - 0.5) * 1.15;
                var fly = (4 + Math.random() * (14 + kick * 28)) * pdpr;
                speck(x + Math.cos(a) * fly, y + Math.sin(a) * fly, (0.6 + Math.random() * Math.random() * (2.2 + kick * 2.4)) * pdpr, a);
            }
            pctx.strokeStyle = col;
            pctx.lineCap = "round";
            pctx.globalAlpha = 0.8;
            pctx.lineWidth = (0.7 + Math.random() * 1.1) * pdpr;
            pctx.beginPath();
            pctx.moveTo(x, y);
            pctx.lineTo(x + Math.cos(ang) * (8 + kick * 14) * pdpr, y + Math.sin(ang) * (8 + kick * 14) * pdpr);
            pctx.stroke();
        });
        hero.addEventListener("pointerleave", function () { plast = null; });
        (function fade() {
            pctx.globalCompositeOperation = "destination-out";
            pctx.globalAlpha = 1;
            pctx.fillStyle = "rgba(0,0,0,0.008)";
            pctx.fillRect(0, 0, pc.width, pc.height);
            pctx.globalCompositeOperation = "source-over";
            requestAnimationFrame(fade);
        })();
    }

    /* ---------- portrait revealed by the brush ---------- */
    (function () {
        var hero = $("#home"), rc = $("#reveal"), whisper = $(".whisper");
        if (!rc) return;
        if (!fine && whisper) whisper.textContent = "ลากนิ้ว แล้วคุณจะเห็นผม";
        var rctx = rc.getContext("2d"), dpr = Math.min(window.devicePixelRatio || 1, 2);
        var mask = document.createElement("canvas"), mctx = mask.getContext("2d");
        var art = document.createElement("canvas"), actx = art.getContext("2d");
        var img = new Image(), ready = false, idle = 0, touched = false;
        img.src = "portrait.jpg";
        function layout() {
            var r = hero.getBoundingClientRect();
            [rc, mask, art].forEach(function (c) { c.width = Math.max(1, Math.round(r.width * dpr)); c.height = Math.max(1, Math.round(r.height * dpr)); });
            if (!img.naturalWidth) return;
            // portrait fills the hero height, centred, toned like a faded film still
            var h = art.height * 1.02, w = h * img.naturalWidth / img.naturalHeight;
            actx.filter = "grayscale(1) contrast(1.18) brightness(1.04) sepia(0.18)";
            var top = (art.height - h) * 0.4;
            actx.drawImage(img, (art.width - w) / 2, top, w, h);
            actx.filter = "none";
            // feather the photo into the paper so no rectangle edge shows
            var fx = art.width / 2, fy = top + h * 0.36;
            var fg = actx.createRadialGradient(fx, fy, w * 0.12, fx, fy, w * 0.58);
            fg.addColorStop(0, "rgba(0,0,0,1)");
            fg.addColorStop(0.6, "rgba(0,0,0,0.75)");
            fg.addColorStop(1, "rgba(0,0,0,0)");
            actx.globalCompositeOperation = "destination-in";
            actx.fillStyle = fg;
            actx.fillRect(0, 0, art.width, art.height);
            actx.globalCompositeOperation = "source-over";
            ready = true;
        }
        img.onload = layout;
        addEventListener("resize", layout);
        function blob(x, y, rad, a) {
            var g = mctx.createRadialGradient(x, y, 0, x, y, rad);
            g.addColorStop(0, "rgba(0,0,0," + a + ")");
            g.addColorStop(0.35, "rgba(0,0,0," + (a * 0.7) + ")");
            g.addColorStop(0.7, "rgba(0,0,0," + (a * 0.2) + ")");
            g.addColorStop(1, "rgba(0,0,0,0)");
            mctx.fillStyle = g;
            mctx.beginPath(); mctx.arc(x, y, rad, 0, 6.2832); mctx.fill();
        }
        var last = null;
        function stroke(cx, cy, speed) {
            var x = cx * dpr, y = cy * dpr;
            var rad = (110 + Math.min(speed, 2.5) * 70) * dpr;
            if (last) {
                var dx = x - last.x, dy = y - last.y, d = Math.hypot(dx, dy), n = Math.max(1, Math.floor(d / (18 * dpr)));
                for (var i = 1; i <= n; i++) blob(last.x + dx * i / n, last.y + dy * i / n, rad, 0.07);
            } else blob(x, y, rad, 0.1);
            last = { x: x, y: y };
            idle = 0;
            if (!touched && whisper) { touched = true; setTimeout(function () { whisper.classList.add("gone"); }, 2200); }
        }
        var lt = 0, lx = 0, ly = 0;
        hero.addEventListener("pointermove", function (e) {
            if (reduce) return;
            var r = hero.getBoundingClientRect(), now = performance.now();
            var sp = Math.hypot(e.clientX - lx, e.clientY - ly) / Math.max(8, now - lt);
            lx = e.clientX; ly = e.clientY; lt = now;
            stroke(e.clientX - r.left, e.clientY - r.top, sp);
        });
        hero.addEventListener("pointerleave", function () { last = null; });
        // a slow phantom gesture right after entering, so the face is glimpsed at first sight
        window.__ghostStroke = function () {
            if (reduce || !ready) return;
            var r = hero.getBoundingClientRect(), t0 = performance.now(), D = 2600;
            (function step(now) {
                var k = Math.min(1, (now - t0) / D), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
                // a loose figure-eight over the face
                var x = r.width * (0.5 + Math.sin(e * Math.PI * 2) * 0.11), y = r.height * (0.34 + Math.sin(e * Math.PI * 4) * 0.08);
                stroke(x, y, 1.1);
                if (k < 1) requestAnimationFrame(step); else last = null;
            })(t0);
        };
        (function frame() {
            idle++;
            // the memory fades: slowly at first, then gone
            mctx.globalCompositeOperation = "destination-out";
            mctx.fillStyle = "rgba(0,0,0," + (idle > 90 ? 0.05 : 0.012) + ")";
            mctx.fillRect(0, 0, mask.width, mask.height);
            mctx.globalCompositeOperation = "source-over";
            if (idle === 400) mctx.clearRect(0, 0, mask.width, mask.height);
            if (ready && idle < 420) {
                rctx.clearRect(0, 0, rc.width, rc.height);
                rctx.drawImage(art, 0, 0);
                rctx.globalCompositeOperation = "destination-in";
                rctx.drawImage(mask, 0, 0);
                rctx.globalCompositeOperation = "source-over";
            }
            requestAnimationFrame(frame);
        })();
    })();

    /* ---------- monologue + timecode ---------- */
    var mono = $("#monologue"), monoLines = $$(".mono-line"), tc = $("#tc"), sceneEl = $("#scene");
    var RUNTIME = 236; // seconds: the length of the song. The whole page is one take.
    function pad(n) { return (n < 10 ? "0" : "") + n; }
    function filmTick() {
        if (mono && monoLines.length && !reduce) {
            var r = mono.getBoundingClientRect();
            var p = Math.min(1, Math.max(0, -r.top / (r.height - innerHeight)));
            var seg = 1 / monoLines.length;
            monoLines.forEach(function (el, i) {
                var local = (p - i * seg) / seg; // 0..1 inside its own slot
                var lastLine = i === monoLines.length - 1;
                var a = local < 0 ? 0 : local < 0.3 ? local / 0.3 : (local < 0.75 || lastLine) ? 1 : Math.max(0, 1 - (local - 0.75) / 0.25);
                el.style.opacity = a.toFixed(3);
                el.style.filter = "blur(" + ((1 - a) * 14).toFixed(1) + "px)";
                el.style.transform = "translateY(" + ((1 - a) * (local < 0.5 ? 30 : -30)).toFixed(1) + "px) scale(" + (0.96 + a * 0.04).toFixed(3) + ")";
            });
        }
        var max = document.documentElement.scrollHeight - innerHeight;
        var t = (max > 0 ? scrollY / max : 0) * RUNTIME;
        var f = Math.floor((t % 1) * 24);
        tc.textContent = "00:" + pad(Math.floor(t / 60)) + ":" + pad(Math.floor(t % 60)) + ":" + pad(f);
    }

    /* ---------- scroll: word scrub ---------- */
    function onScroll() {
        if (scrub && scrubWords.length) {
            var r = scrub.getBoundingClientRect();
            var start = innerHeight * 0.85, end = innerHeight * 0.35;
            var k = Math.min(1, Math.max(0, (start - r.top) / (start - end + r.height * 0.6)));
            var n = Math.round(k * scrubWords.length);
            scrubWords.forEach(function (w, i) { w.classList.toggle("lit", i < n); });
        }
        spy();
        filmTick();
    }

    /* ---------- reveal ---------- */
    var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
    }, { threshold: 0 });
    $$(".sec, .facts div, .lens, .work").forEach(function (el) { el.classList.add("rv"); io.observe(el); });
    // cards added by app.js
    $$(".area, .feat").forEach(function (el) { el.classList.add("rv"); io.observe(el); });

    /* ---------- colour journey: paper → dusk → night in the cinema → dawn ---------- */
    var THEMES = {
        paper:   { bg: [236, 235, 230], ink: [14, 14, 16],    dim: [138, 138, 134] },
        amber:   { bg: [234, 196, 158], ink: [52, 28, 16],    dim: [140, 96, 66] },
        dusk:    { bg: [37, 31, 50],    ink: [241, 228, 216], dim: [163, 143, 160] },
        evening: { bg: [239, 231, 220], ink: [28, 22, 20],    dim: [134, 120, 110] },
        night:   { bg: [14, 13, 15],    ink: [236, 232, 225], dim: [132, 128, 138] },
        dawn:    { bg: [243, 239, 230], ink: [14, 14, 16],    dim: [138, 134, 126] }
    };
    function docTop(id) { var e = document.getElementById(id); return e ? e.getBoundingClientRect().top + scrollY : 0; }
    function docBottom(id) { var e = document.getElementById(id); return e ? e.getBoundingClientRect().bottom + scrollY : 0; }
    function themeStops() {
        var vh = innerHeight, m = docTop("monologue"), mh = docBottom("monologue") - m;
        var c = docTop("credits"), ch = docBottom("credits") - c;
        // monologue progress p (0..1) → document y of the focus line
        function mp(p) { return m + p * (mh - vh) + vh * 0.5; }
        return [
            [0, "paper"],
            [mp(0.04), "paper"],
            [mp(0.3), "amber"],
            // night falls only while line 3 fades out, so the last line lands on dark
            [mp(0.685), "amber"],
            [mp(0.75), "dusk"],
            [docTop("about") + vh * 0.15, "dusk"],
            [docTop("about") + vh * 0.75, "evening"],
            [docTop("works") - vh * 0.15, "evening"],
            [docTop("works") + vh * 0.35, "night"],
            [docBottom("scripts"), "night"],
            [c + ch * 0.55, "dawn"],
            [1e9, "dawn"]
        ];
    }
    var lastTheme = "";
    function mix(a, b, t) { return [0, 1, 2].map(function (i) { return Math.round(a[i] + (b[i] - a[i]) * t); }); }
    function themeTick() {
        var s = themeStops(), y = scrollY + innerHeight * 0.5, i = 0;
        while (i < s.length - 2 && y >= s[i + 1][0]) i++;
        var span = s[i + 1][0] - s[i][0], t = span > 0 ? Math.min(1, Math.max(0, (y - s[i][0]) / span)) : 0;
        t = t * t * (3 - 2 * t);
        var A = THEMES[s[i][1]], B = THEMES[s[i + 1][1]];
        // text flips quickly in the middle of a change so it never sinks into a same-tone background
        var tt = Math.min(1, Math.max(0, (t - 0.4) / 0.2));
        var bg = mix(A.bg, B.bg, t), ink = mix(A.ink, B.ink, tt), dim = mix(A.dim, B.dim, tt);
        var key = bg.join() + ink.join();
        if (key === lastTheme) return;
        lastTheme = key;
        var st = document.documentElement.style;
        st.setProperty("--bg", "rgb(" + bg + ")");
        st.setProperty("--bg-rgb", bg.join(", "));
        st.setProperty("--ink", "rgb(" + ink + ")");
        st.setProperty("--dim", "rgb(" + dim + ")");
        st.setProperty("--line", "rgba(" + ink + ", 0.14)");
        // dark scenes get light grain, light scenes dark grain
        document.body.classList.toggle("dark", (bg[0] + bg[1] + bg[2]) / 3 < 110);
    }
    if (!reduce) {
        addEventListener("scroll", themeTick, { passive: true });
        addEventListener("resize", themeTick);
        themeTick();
    }

    /* ---------- tools marquee: clone each row once for a seamless loop ---------- */
    $$(".marquee .skills").forEach(function (row) {
        Array.prototype.slice.call(row.children).forEach(function (li) {
            var c = li.cloneNode(true);
            c.setAttribute("aria-hidden", "true");
            row.appendChild(c);
        });
    });

    /* ---------- works: filters, take numbers, hover previews, player ---------- */
    var cards = $$(".work");
    function numberTakes() {
        var n = 0;
        cards.forEach(function (c) {
            if (c.classList.contains("out")) return;
            n++;
            var t = c.querySelector(".take");
            if (t) t.textContent = "TAKE " + (n < 10 ? "0" : "") + n;
        });
    }
    numberTakes();
    $$(".filter").forEach(function (b) {
        b.addEventListener("click", function () {
            $$(".filter").forEach(function (x) { x.classList.toggle("on", x === b); });
            var f = b.dataset.f;
            cards.forEach(function (c) { c.classList.toggle("out", f !== "all" && c.dataset.cat !== f); });
            numberTakes();
        });
    });
    cards.forEach(function (c) {
        var v = c.querySelector(".poster video");
        if (!v || !fine) return;
        c.addEventListener("pointerenter", function () { v.play().catch(function () {}); });
        c.addEventListener("pointerleave", function () { v.pause(); });
    });

    var lb = $("#lightbox"), lbStage = $("#lb-stage"), lbTitle = $("#lb-title"), lbClose = $("#lb-close");
    var lbReturn = null, bgmWasOn = false;
    function openWork(card) {
        var kind = card.dataset.kind, src = card.dataset.src, el;
        if (kind === "youtube") {
            el = document.createElement("iframe");
            el.src = "https://www.youtube-nocookie.com/embed/" + src + "?autoplay=1&rel=0";
            el.allow = "autoplay; encrypted-media; fullscreen; picture-in-picture";
        } else if (kind === "drive") {
            el = document.createElement("iframe");
            el.src = "https://drive.google.com/file/d/" + src + "/preview";
            el.allow = "autoplay; fullscreen";
        } else if (kind === "frame") {
            el = document.createElement("iframe");
            el.src = src;
            el.allow = "fullscreen";
        } else if (kind === "video") {
            el = document.createElement("video");
            el.src = src; el.controls = true; el.autoplay = true; el.playsInline = true;
        } else if (kind === "script") {
            el = document.createElement("iframe");
            el.src = src;
            var msgs = card.msgs || [];
            if (msgs.length) el.onload = function () { msgs.forEach(function (m) { el.contentWindow.postMessage(m, "*"); }); };
        } else if (kind === "image") {
            el = document.createElement("img");
            el.src = src; el.alt = card.dataset.title;
        } else return;
        if (el.tagName === "IFRAME") { el.title = card.dataset.title; el.setAttribute("allowfullscreen", ""); }
        lbStage.className = "lb-stage kind-" + kind;
        lbStage.replaceChildren(el);
        lbTitle.textContent = card.dataset.title;
        var bgm = document.getElementById("bgm");
        bgmWasOn = !!(bgm && !bgm.paused);
        if (bgmWasOn) bgm.pause();
        lbReturn = document.activeElement;
        lb.hidden = false;
        requestAnimationFrame(function () { lb.classList.add("open"); });
        document.body.classList.add("lb-on");
        lbClose.focus();
    }
    function closeWork() {
        if (lb.hidden) return;
        lb.classList.remove("open");
        document.body.classList.remove("lb-on");
        setTimeout(function () { lb.hidden = true; lbStage.replaceChildren(); }, 350);
        var bgm = document.getElementById("bgm");
        if (bgmWasOn && bgm) bgm.play().catch(function () {});
        if (lbReturn && lbReturn.focus) lbReturn.focus();
    }
    $$(".work button.poster").forEach(function (p) {
        p.addEventListener("click", function () { openWork(p.closest(".work")); });
    });
    lbClose.addEventListener("click", closeWork);
    window.__openWork = openWork; // app.js opens game screens in the same player
    lb.addEventListener("click", function (e) { if (e.target === lb) closeWork(); });
    addEventListener("keydown", function (e) { if (e.key === "Escape") closeWork(); });

    /* ---------- music (local file: ไฟล์เพลง) ---------- */
    var sound = $("#sound"), soundT = $("#sound-t"), vol = $("#vol");
    var audio = $("#bgm");
    audio.volume = Number(vol.value) / 100;
    function paint(on, msg) {
        sound.classList.toggle("on", on);
        sound.setAttribute("aria-pressed", on ? "true" : "false");
        soundT.textContent = msg || (on ? "เสียง · เปิด" : "เสียง · ปิด");
    }
    function play() {
        return audio.play().then(function () { paint(true); });
    }
    vol.addEventListener("input", function () {
        audio.volume = Number(vol.value) / 100;
    });
    audio.addEventListener("error", function () { paint(false, "ไม่พบไฟล์เพลง"); });
    // keep the button honest when something else (the player) pauses or resumes the song
    audio.addEventListener("play", function () { paint(true); });
    audio.addEventListener("pause", function () { paint(false); });
    var userOff = false, gestureBound = false;
    function tryPlay() {
        return audio.play().then(function () { paint(true); unbind(); }).catch(function (err) {
            if (err && err.name === "NotAllowedError") bind(); else paint(false, "ไม่พบไฟล์เพลง");
        });
    }
    var evs = ["pointerdown", "keydown", "touchend"];
    function onGesture(e) { if (!userOff && !(e.target.closest && e.target.closest("#sound"))) tryPlay(); }
    function bind() { if (gestureBound) return; gestureBound = true; evs.forEach(function (n) { addEventListener(n, onGesture, true); }); }
    function unbind() { gestureBound = false; evs.forEach(function (n) { removeEventListener(n, onGesture, true); }); }
    sound.addEventListener("click", function (e) {
        e.stopPropagation();
        if (!audio.paused) { userOff = true; unbind(); audio.pause(); paint(false); return; }
        userOff = false; tryPlay();
    });
    audio.preload = "auto";
    tryPlay();

    /* ---------- entry counter (abacus: free, no account)
       +1 every time someone clicks "คลิกเพื่อรู้สึก". Counting started fresh on 2026-11-27.
       Add ?nocount to the URL to look at the page without adding to the count. ---------- */
    (function () {
        var out = $("#views-n"), box = $("#views");
        if (!out || !window.fetch) return;
        var BASE = "https://abacus.jasoncameron.dev/", NS = "pf-q7m2x9", KEY = "visits";
        var noCount = /[?&]nocount(=|&|$)/.test(location.search);
        function show(n) { out.textContent = n.toLocaleString("th-TH"); }
        function call(op) {
            return fetch(BASE + op + "/" + NS + "/" + KEY).then(function (r) {
                if (op === "get" && r.status === 404) return { value: 0 }; // nobody has entered yet
                return r.ok ? r.json() : Promise.reject(r.status);
            }).then(function (d) {
                if (typeof d.value === "number") show(d.value);
            }).catch(function () { box.hidden = true; });
        }
        call("get");
        window.__countEntry = function () { if (!noCount) call("hit"); };
    })();

    /* ---------- 3D gallery: one model-viewer, swap models from the list ---------- */
    (function () {
        var mv = $("#mv"), hint = $("#hint3d"), load = $("#load3d");
        if (!mv) return;
        if (!fine && hint) hint.textContent = "ลากนิ้วเพื่อหมุน · ถ่างสองนิ้วเพื่อซูม";
        $$(".m3d").forEach(function (b) {
            b.addEventListener("click", function () {
                if (b.classList.contains("on")) return;
                $$(".m3d").forEach(function (x) { x.classList.toggle("on", x === b); });
                mv.setAttribute("alt", b.dataset.alt);
                mv.setAttribute("camera-orbit", b.dataset.orbit || "0deg 75deg auto");
                delete load.dataset.err;
                mv.src = b.dataset.src;
            });
        });
        // models can't load from a double-clicked file (file://); say so instead of showing an empty box
        mv.addEventListener("error", function () {
            load.dataset.err = "1";
            load.textContent = location.protocol === "file:"
                ? "เปิดผ่านเซิร์ฟเวอร์หรือเว็บออนไลน์ โมเดลถึงจะขึ้น"
                : "โหลดโมเดลไม่สำเร็จ ลองรีเฟรช";
        });
        if (location.protocol === "file:") load.textContent = "เปิดผ่านเซิร์ฟเวอร์หรือเว็บออนไลน์ โมเดลถึงจะขึ้น";
        mv.addEventListener("progress", function (e) {
            var p = e.detail.totalProgress;
            if (location.protocol === "file:" || load.dataset.err) return;
            load.textContent = p < 1 ? "กำลังโหลด " + Math.round(p * 100) + "%" : "";
        });
        mv.addEventListener("camera-change", function (e) {
            if (e.detail && e.detail.source === "user-interaction" && hint) hint.classList.add("gone");
        });
    })();

    /* ---------- nav ---------- */
    var items = $$(".nav-i");
    function setOn(key) { items.forEach(function (b) { b.classList.toggle("on", b.dataset.go === key); }); }
    function go(key) {
        var el = key === "home" ? null : document.getElementById(key);
        var y = el ? el.getBoundingClientRect().top + scrollY - 40 : 0;
        scrollTo({ top: y, behavior: calm ? "auto" : "smooth" });
    }
    items.forEach(function (b) { b.addEventListener("click", function () { go(b.dataset.go); }); });

    var secs = ["home", "monologue", "about", "skills", "works", "models", "scripts", "credits", "contact"].map(function (k) { return [k, document.getElementById(k)]; });
    function spy() {
        var cur = "home", line = innerHeight * 0.45;
        secs.forEach(function (s) { if (s[1] && s[1].getBoundingClientRect().top < line) cur = s[0]; });
        if (innerHeight + scrollY >= document.documentElement.scrollHeight - 8) cur = "contact";
        setOn(cur);
        var names = { home: "OPENING", monologue: "MONOLOGUE", about: "SCENE 01", skills: "SCENE 02", works: "SCENE 03", models: "SCENE 04", scripts: "SCENE 05", credits: "CREDITS", contact: "FINAL SCENE" };
        if (sceneEl) sceneEl.textContent = names[cur] || "";
    }
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("viewchange", onScroll);
    onScroll();
})();
