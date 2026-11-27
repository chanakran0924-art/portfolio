const radialUI = document.getElementById('radial-ui');
const settingsPanel = document.getElementById('settings-panel');
const hudHandle = document.getElementById('hud-handle');
const scaleControl = document.getElementById('scale-control');
const scaleValue = document.getElementById('scale-value');
const colorList = document.getElementById('color-list');
const saveStatus = document.getElementById('save-status');

// HUD ของ vorp_metabolism เป็นกรอบรูปชิ้นเดียว (ค่าเดียวกับ defaultMetabolismSettings ใน client.lua)
//   hud = จุดกึ่งกลางกรอบ x, y (% ของจอ) และขนาด scale (1 = กว้าง 44vh)
const BASE_WIDTH_VH = 44;
const FRAME_RATIO = 2148 / 494;
const defaultSettings = {
    version: 2,
    hud: { x: 50, y: 94.4, scale: 1 },
    appearance: {
        health: { color: '#CF4A3C', colorEnd: '#CF4A3C', gradient: false },
        stamina: { color: '#E3B04B', colorEnd: '#E3B04B', gradient: false },
        food: { color: '#D77D3C', colorEnd: '#D77D3C', gradient: false },
        water: { color: '#5A95C4', colorEnd: '#5A95C4', gradient: false },
        clean: { color: '#62B38F', colorEnd: '#62B38F', gradient: false },
        playerId: { color: '#F3E6C8', colorEnd: '#F3E6C8', gradient: false },
        gameTime: { color: '#F3E6C8', colorEnd: '#F3E6C8', gradient: false }
    }
};
const ITEMS = ['health', 'stamina', 'food', 'water', 'clean', 'playerId', 'gameTime'];
const itemNames = {
    health: 'เลือด',
    stamina: 'สตามิน่า',
    food: 'อาหาร',
    water: 'น้ำ',
    clean: 'ความสะอาด',
    playerId: 'ไอดี',
    gameTime: 'เวลา'
};
// ชุดสีสำเร็จรูป (ไม่ใส่ = ใช้สีตั้งต้นของช่องนั้น)
const COLOR_THEMES = {
    default: {},
    gold: Object.fromEntries(ITEMS.map((name) => [name, '#E3C27A'])),
    white: Object.fromEntries(ITEMS.map((name) => [name, '#F5F5F5']))
};

function copySettings(source) {
    return {
        version: 2,
        hud: { ...source.hud },
        appearance: Object.fromEntries(Object.entries(source.appearance).map(([name, look]) => [name, { ...look }]))
    };
}

let settings = copySettings(defaultSettings);
let dragOrigin = null;
let pendingPositionFrame = null;
let lastPreviewSync = 0;

// แถวสีของแต่ละช่อง: ชื่อ | สีเริ่ม | ไล่สี | สีปลาย
// ใช้ปุ่มวงสี + ตัวเลือกสีที่ทำเอง เพราะ <input type="color"> เปิดหน้าต่างเลือกสีของ Windows ซึ่ง NUI ในเกมเปิดไม่ได้ (เกมค้าง/แครช)
colorList.innerHTML = ITEMS.map((name) => `
    <div class="color-row" data-item="${name}">
        <span class="color-name">${itemNames[name]}</span>
        <button type="button" class="swatch color-start" data-which="color" aria-label="สี${itemNames[name]}"></button>
        <label class="gradient-check"><input type="checkbox" class="color-gradient"> ไล่สี</label>
        <button type="button" class="swatch color-end" data-which="colorEnd" aria-label="สีปลาย${itemNames[name]}"></button>
    </div>`).join('');

// ---------------------------------------------------------------- ตัวเลือกสี (กล่องเด้งข้างวงสีที่กด)
const PALETTE = [
    '#FFFFFF', '#D4D4D4', '#9E9E9E', '#5E5E5E', '#2B2B2B', '#000000',
    '#CF4A3C', '#E5484D', '#F07167', '#D77D3C', '#E8914A', '#F4A261',
    '#E3B04B', '#F5C542', '#E3C27A', '#62B38F', '#5FD0C0', '#7BC96F',
    '#5A95C4', '#4AA3E8', '#3D5A80', '#9B7EDE', '#C77DFF', '#F3E6C8'
];
const picker = document.createElement('div');
picker.className = 'color-picker';
picker.hidden = true;
picker.innerHTML = `
    <div class="picker-palette">${PALETTE.map((color) => `<button type="button" data-color="${color}" style="background:${color}"></button>`).join('')}</div>
    <label>เฉดสี <input type="range" class="pick-h" min="0" max="360"></label>
    <label>ความสด <input type="range" class="pick-s" min="0" max="100"></label>
    <label>ความสว่าง <input type="range" class="pick-l" min="0" max="100"></label>
    <div class="picker-foot"><span class="picker-preview"></span><input type="text" class="pick-hex" maxlength="7" spellcheck="false"></div>`;
document.querySelector('.settings-card').appendChild(picker);
// ช่องที่กำลังเลือกสี { item, which }
let picking = null;

function hexToHsl(hex) {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
        h *= 60;
    }
    return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToHex(h, s, l) {
    s /= 100;
    l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return '#' + [f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function syncPicker(hex) {
    const { h, s, l } = hexToHsl(hex);
    picker.querySelector('.pick-h').value = h;
    picker.querySelector('.pick-s').value = s;
    picker.querySelector('.pick-l').value = l;
    picker.querySelector('.pick-hex').value = hex;
    picker.querySelector('.picker-preview').style.background = hex;
}

function openPicker(swatch) {
    const row = swatch.closest('.color-row');
    picking = { item: row.dataset.item, which: swatch.dataset.which };
    const look = settings.appearance[picking.item];
    syncPicker(look[picking.which] || look.color);
    picker.hidden = false;
    // วางกล่องใต้แถวที่กด ถ้าล้นขอบล่างของแผงให้ขึ้นไปอยู่เหนือแถวแทน
    const card = picker.parentElement;
    const top = row.offsetTop + row.offsetHeight + 4;
    picker.style.top = `${top + picker.offsetHeight > card.scrollHeight ? row.offsetTop - picker.offsetHeight - 4 : top}px`;
}

function closePicker() {
    if (picking) {
        picking = null;
        picker.hidden = true;
        saveSettings(true);
    }
}

function applyPickedColor(hex) {
    if (!picking) {
        return;
    }
    const look = settings.appearance[picking.item];
    look[picking.which] = hex;
    // ยังไม่ได้ไล่สี ให้สีปลายตามสีเริ่ม จะได้ไม่เพี้ยนตอนติ๊กไล่สีทีหลัง
    if (picking.which === 'color' && !look.gradient) {
        look.colorEnd = hex;
    }
    renderSettings(settings);
    saveSettings(false);
}

picker.addEventListener('input', (event) => {
    if (event.target.classList.contains('pick-hex')) {
        const value = event.target.value.trim().toUpperCase();
        const hex = value.startsWith('#') ? value : `#${value}`;
        if (/^#[0-9A-F]{6}$/.test(hex)) {
            picker.querySelector('.picker-preview').style.background = hex;
            const { h, s, l } = hexToHsl(hex);
            picker.querySelector('.pick-h').value = h;
            picker.querySelector('.pick-s').value = s;
            picker.querySelector('.pick-l').value = l;
            applyPickedColor(hex);
        }
        return;
    }
    const hex = hslToHex(
        Number(picker.querySelector('.pick-h').value),
        Number(picker.querySelector('.pick-s').value),
        Number(picker.querySelector('.pick-l').value)
    );
    picker.querySelector('.pick-hex').value = hex;
    picker.querySelector('.picker-preview').style.background = hex;
    applyPickedColor(hex);
});

picker.addEventListener('click', (event) => {
    const button = event.target.closest('[data-color]');
    if (button) {
        syncPicker(button.dataset.color);
        applyPickedColor(button.dataset.color);
    }
});

// กดนอกกล่อง = ปิดและบันทึก
document.addEventListener('pointerdown', (event) => {
    if (picking && !picker.contains(event.target) && !event.target.closest('.swatch')) {
        closePicker();
    }
});

function postNui(endpoint, payload) {
    if (typeof GetParentResourceName !== 'function') {
        return Promise.resolve(null);
    }

    return fetch(`https://${GetParentResourceName()}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(payload)
    }).then(async (response) => {
        if (!response.ok) {
            const responseText = await response.text();
            throw new Error(`NUI request failed: ${endpoint} (${response.status}) ${responseText}`);
        }
        const result = await response.json();
        if (result.ok === false) {
            throw new Error(`NUI callback ${endpoint} failed: ${result.error || 'Unknown Lua error'}`);
        }
        return result;
    }).catch((error) => {
        saveStatus.textContent = 'บันทึกไม่สำเร็จ';
        console.error(`[b_setting] ${endpoint}:`, error);
        return null;
    });
}

// วางกรอบเส้นประทับตำแหน่ง HUD จริงบนจอ (คำนวณแบบเดียวกับ vorp_metabolism/ui/hud.html)
function placeHandle() {
    const width = window.innerHeight * BASE_WIDTH_VH / 100 * settings.hud.scale;
    hudHandle.style.width = `${width}px`;
    hudHandle.style.height = `${width / FRAME_RATIO}px`;
    hudHandle.style.left = `${settings.hud.x}%`;
    hudHandle.style.top = `${settings.hud.y}%`;
}

function renderSettings(nextSettings) {
    // ค่าแบบเก่า (ไม่มี version 2) ใช้กับกรอบนี้ไม่ได้ Lua แปลงเป็นค่าตั้งต้นให้แล้ว ฝั่งนี้กันไว้อีกชั้น
    const source = nextSettings && nextSettings.version === 2 ? nextSettings : defaultSettings;
    settings = {
        version: 2,
        hud: { ...defaultSettings.hud, ...(source.hud || {}) },
        appearance: Object.fromEntries(Object.entries(defaultSettings.appearance).map(([name, fallback]) => [
            name,
            { ...fallback, ...(source.appearance?.[name] || {}) }
        ]))
    };

    placeHandle();
    scaleControl.value = settings.hud.scale;
    scaleValue.value = `${Math.round(settings.hud.scale * 100)}%`;
    colorList.querySelectorAll('.color-row').forEach((row) => {
        const look = settings.appearance[row.dataset.item];
        row.querySelector('.color-start').style.background = look.color;
        row.querySelector('.color-end').style.background = look.colorEnd || look.color;
        row.querySelectorAll('.swatch').forEach((swatch) => {
            swatch.classList.toggle('active', picking !== null && picking.item === row.dataset.item
                && picking.which === swatch.dataset.which);
        });
        row.querySelector('.color-gradient').checked = look.gradient === true;
        row.classList.toggle('gradient-on', look.gradient === true);
    });
}

function setRadialVisible(visible) {
    if (visible) {
        document.getElementById('radial-label').textContent = 'MENU';
    }
    radialUI.classList.toggle('visible', visible);
    radialUI.setAttribute('aria-hidden', String(!visible));
}

function setSettingsVisible(visible) {
    settingsPanel.classList.toggle('visible', visible);
    settingsPanel.setAttribute('aria-hidden', String(!visible));
}

function sendSettings(persist) {
    return postNui('updateSettings', { ...copySettings(settings), persist });
}

// persist = false ส่งให้ HUD ขยับตามทันที, true = บันทึกถาวร
function saveSettings(persist) {
    saveStatus.textContent = persist ? 'กำลังบันทึก…' : 'บันทึกอัตโนมัติ';
    sendSettings(persist).then((result) => {
        if (result && persist) {
            saveStatus.textContent = 'บันทึกแล้ว';
        }
    });
}

window.addEventListener('message', (event) => {
    const data = event.data;

    if (data.action === 'setVisible') {
        const visible = data.visible === true;
        setRadialVisible(visible);
        setSettingsVisible(false);
        if (data.settings) {
            renderSettings(data.settings);
        }
    } else if (data.action === 'openSettings') {
        setRadialVisible(false);
        setSettingsVisible(true);
        renderSettings(data.settings);
    } else if (data.action === 'showRadial') {
        setSettingsVisible(false);
        setRadialVisible(true);
    } else if (data.action === 'settingsUpdated') {
        renderSettings(data.settings);
    }
});

document.querySelector('.settings-slot').addEventListener('click', () => {
    postNui('openSettings', {});
});

document.querySelector('.skill-slot').addEventListener('click', () => {
    postNui('openSkills', {});
});

document.querySelector('.cart-slot').addEventListener('click', () => {
    postNui('openCartMenu', {});
});

document.querySelector('.report-slot').addEventListener('click', () => {
    postNui('openReport', {});
});

document.querySelector('.clothes-slot').addEventListener('click', () => {
    postNui('openClothWheel', {});
});

document.querySelector('.redeem-slot').addEventListener('click', () => {
    postNui('openRedeem', {});
});

document.querySelector('.mail-slot').addEventListener('click', () => {
    postNui('openMailbox', {});
});

document.querySelector('.daily-slot').addEventListener('click', () => {
    postNui('openDailyLogin', {});
});

document.querySelector('.topup-slot').addEventListener('click', () => {
    postNui('openTopup', {});
});

// ชื่อปุ่มที่เมาส์ชี้ แสดงในวงกลางเมนู
const radialLabel = document.getElementById('radial-label');
const defaultRadialLabel = radialLabel.textContent;
document.querySelectorAll('.slot[data-label]').forEach((slot) => {
    slot.addEventListener('mouseenter', () => { radialLabel.textContent = slot.dataset.label; });
    slot.addEventListener('mouseleave', () => { radialLabel.textContent = defaultRadialLabel; });
});

document.getElementById('close-settings').addEventListener('click', () => {
    postNui('back', {});
});

document.getElementById('done-settings').addEventListener('click', () => {
    postNui('close', {});
});

document.getElementById('reset-settings').addEventListener('click', () => {
    picking = null;
    picker.hidden = true;
    settings = copySettings(defaultSettings);
    renderSettings(settings);
    saveStatus.textContent = 'กำลังรีเซ็ต…';
    sendSettings(true).then((result) => {
        if (result) {
            saveStatus.textContent = 'คืนค่าตั้งต้นแล้ว';
        }
    });
});

window.addEventListener('resize', placeHandle);

// ---------------------------------------------------------------- ขนาด
function setScale(scale) {
    settings.hud.scale = Math.round(Math.max(0.5, Math.min(2, scale)) * 100) / 100;
    renderSettings(settings);
}

scaleControl.addEventListener('input', () => {
    setScale(Number(scaleControl.value));
    saveSettings(false);
});
scaleControl.addEventListener('change', () => saveSettings(true));

document.querySelectorAll('.step').forEach((button) => {
    button.addEventListener('click', () => {
        setScale(settings.hud.scale + Number(button.dataset.step));
        saveSettings(true);
    });
});

// ---------------------------------------------------------------- ตำแหน่งสำเร็จรูป
document.querySelectorAll('#position-presets button').forEach((button) => {
    button.addEventListener('click', () => {
        settings.hud.x = Number(button.dataset.x);
        settings.hud.y = Number(button.dataset.y);
        renderSettings(settings);
        saveSettings(true);
    });
});

// ---------------------------------------------------------------- สี
colorList.addEventListener('click', (event) => {
    const swatch = event.target.closest('.swatch');
    if (!swatch) {
        return;
    }
    const row = swatch.closest('.color-row');
    const same = picking && picking.item === row.dataset.item && picking.which === swatch.dataset.which;
    closePicker();
    if (!same) {
        openPicker(swatch);
    }
    renderSettings(settings);
});

colorList.addEventListener('change', (event) => {
    if (!event.target.classList.contains('color-gradient')) {
        return;
    }
    const row = event.target.closest('.color-row');
    settings.appearance[row.dataset.item].gradient = event.target.checked;
    renderSettings(settings);
    saveSettings(true);
});

document.querySelectorAll('#color-presets button').forEach((button) => {
    button.addEventListener('click', () => {
        closePicker();
        const theme = COLOR_THEMES[button.dataset.theme] || {};
        ITEMS.forEach((name) => {
            const color = theme[name] || defaultSettings.appearance[name].color;
            settings.appearance[name] = { color, colorEnd: color, gradient: false };
        });
        renderSettings(settings);
        saveSettings(true);
    });
});

// ---------------------------------------------------------------- ลาก HUD บนจอ (กด Shift ค้าง = ล็อกแกน)
hudHandle.addEventListener('pointerdown', (event) => {
    dragOrigin = {
        clientX: event.clientX,
        clientY: event.clientY,
        x: settings.hud.x,
        y: settings.hud.y
    };
    hudHandle.classList.add('dragging');
    hudHandle.setPointerCapture(event.pointerId);
    event.preventDefault();
});

hudHandle.addEventListener('pointermove', (event) => {
    if (!dragOrigin) {
        return;
    }

    const deltaX = ((event.clientX - dragOrigin.clientX) / window.innerWidth) * 100;
    const deltaY = ((event.clientY - dragOrigin.clientY) / window.innerHeight) * 100;
    let x = dragOrigin.x + deltaX;
    let y = dragOrigin.y + deltaY;
    if (event.shiftKey) {
        if (Math.abs(deltaX) >= Math.abs(deltaY)) {
            y = dragOrigin.y;
        } else {
            x = dragOrigin.x;
        }
    }
    settings.hud.x = Math.max(0, Math.min(100, x));
    settings.hud.y = Math.max(0, Math.min(100, y));
    placeHandle();

    if (pendingPositionFrame === null) {
        pendingPositionFrame = requestAnimationFrame(() => {
            pendingPositionFrame = null;
            const now = performance.now();
            if (now - lastPreviewSync < 50) {
                return;
            }

            lastPreviewSync = now;
            sendSettings(false);
        });
    }
});

function finishDragging() {
    if (!dragOrigin) {
        return;
    }

    dragOrigin = null;
    hudHandle.classList.remove('dragging');
    saveSettings(true);
}

hudHandle.addEventListener('pointerup', finishDragging);
hudHandle.addEventListener('pointercancel', finishDragging);

document.addEventListener('keydown', (event) => {
    const radialVisible = radialUI.classList.contains('visible');
    const settingsVisible = settingsPanel.classList.contains('visible');
    if ((!radialVisible && !settingsVisible) || (event.key !== 'Escape' && event.key !== 'F5')) {
        return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();
    postNui(event.key === 'Escape' && settingsVisible ? 'back' : 'close', {});
});

if (typeof GetParentResourceName !== 'function') {
    document.body.classList.add('standalone-preview');
    renderSettings(settings);
    setSettingsVisible(true);
}
