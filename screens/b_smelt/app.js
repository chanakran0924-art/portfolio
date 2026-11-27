const hud = document.getElementById('hud');
const hitsEl = document.getElementById('hits');
const needEl = document.getElementById('need');
const fillEl = document.getElementById('fill');

let hitVolume = 0.18;
let hitBuffer = null;
let ctx = null;

function audioCtx() {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
}

fetch('anvil-hit.wav').then(function (response) {
    return response.arrayBuffer();
}).then(function (bytes) {
    return audioCtx().decodeAudioData(bytes);
}).then(function (buffer) {
    hitBuffer = buffer;
}).catch(function () {});

function playHit() {
    if (!hitBuffer) return null;
    const context = audioCtx();
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = hitVolume;
    source.buffer = hitBuffer;
    source.connect(gain);
    gain.connect(context.destination);
    source.start(0);
    return source;
}

function setHits(hits, need) {
    const n = Number(need) || 100;
    const h = Math.max(0, Number(hits) || 0);
    hitsEl.textContent = String(h);
    needEl.textContent = String(n);
    fillEl.style.width = Math.min(100, (h / n) * 100) + '%';
}

window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || !data.action) return;
    if (data.action === 'open') {
        document.body.classList.add('on');
        hud.classList.remove('hidden');
        setHits(0, data.need);
        if (typeof data.volume === 'number') hitVolume = Math.max(0, Math.min(1, data.volume));
    } else if (data.action === 'hits') {
        setHits(data.hits, data.need);
    } else if (data.action === 'close') {
        document.body.classList.remove('on');
        hud.classList.add('hidden');
    }
});

document.addEventListener('mousedown', (event) => {
    if (!document.body.classList.contains('on') || event.button !== 0) return;
    event.preventDefault();
    const audio = playHit();
    if (typeof GetParentResourceName !== 'function') {
        const need = Number(needEl.textContent) || 100;
        const next = Math.min(need, (Number(hitsEl.textContent) || 0) + 1);
        setHits(next, need);
        return;
    }
    fetch('https://' + GetParentResourceName() + '/click', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            x: event.clientX / window.innerWidth,
            y: event.clientY / window.innerHeight,
        }),
    }).then(function (response) {
        return response.json();
    }).then(function (result) {
        if (result && result.hit) return;
        if (!audio) return;
        try { audio.stop(); } catch (e) {}
    }).catch(function () {
        if (!audio) return;
        try { audio.stop(); } catch (e) {}
    });
});

document.addEventListener('keydown', (event) => {
    if (!document.body.classList.contains('on')) return;
    if (event.key === 'Escape' || event.key === 'Backspace') {
        if (typeof GetParentResourceName !== 'function') {
            document.body.classList.remove('on');
            hud.classList.add('hidden');
            return;
        }
        fetch('https://' + GetParentResourceName() + '/cancel', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: '{}',
        });
    }
});
