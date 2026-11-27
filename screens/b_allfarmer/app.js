const harvestPrompt = document.getElementById('harvest-prompt');
const harvestPromptKey = document.getElementById('harvest-prompt-key');
const harvestPromptText = document.getElementById('harvest-prompt-text');
const growthStatus = document.getElementById('growth-status');
const growthCard = document.getElementById('growth-card');
const growthCrop = document.getElementById('growth-crop');
const growthStageName = document.getElementById('growth-stage-name');
const growthRing = document.getElementById('growth-ring');
const growthValue = document.getElementById('growth-value');
const waterFill = document.getElementById('water-fill');
const waterValue = document.getElementById('water-value');
const fertilizerFill = document.getElementById('fertilizer-fill');
const fertilizerValue = document.getElementById('fertilizer-value');
const fertilizerBonus = document.getElementById('fertilizer-bonus');
const growthActionKey = document.getElementById('growth-action-key');
const growthActionText = document.getElementById('growth-action-text');
const growthStageNames =['ต้นอ่อน', 'โตปานกลาง', 'โตเต็มที่'];
const adminZones = document.getElementById('admin-zones');
const adminZoneForm = document.getElementById('admin-zone-form');
const adminZoneError = document.getElementById('admin-zone-error');
const cropOptions = document.getElementById('crop-options');
const zoneList = document.getElementById('zone-list');
const zoneCount = document.getElementById('zone-count');
const zoneRadius = document.getElementById('zone-radius');
const zoneRadiusValue = document.getElementById('zone-radius-value');

function showAdminZoneError(message) {
    adminZoneError.textContent = message;
}

function postNui(endpoint, data = {}) {
    return fetch(`https://${GetParentResourceName()}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(data),
    });
}

function renderCropOptions(crops) {
    cropOptions.replaceChildren();
    crops.forEach((crop) => {
        const label = document.createElement('label');
        label.className = 'crop-option';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.name = 'crop';
        checkbox.value = crop.id;
        const cropLabel = document.createElement('span');
        cropLabel.textContent = crop.label || crop.id;
        label.append(checkbox, cropLabel);
        cropOptions.append(label);
    });
}

function renderAdminZones(zones, crops) {
    const cropLabels = new Map(crops.map((crop) => [crop.id, crop.label || crop.id]));
    zoneList.replaceChildren();
    zoneCount.textContent = String(zones.length);
    if (zones.length === 0) {
        const emptyMessage = document.createElement('p');
        emptyMessage.className = 'empty-zone-list';
        emptyMessage.textContent = 'ยังไม่มีโซนที่สร้างไว้';
        zoneList.append(emptyMessage);
        return;
    }

    zones.forEach((zone) => {
        const card = document.createElement('article');
        card.className = 'zone-card';
        const details = document.createElement('div');
        const title = document.createElement('h3');
        title.textContent = zone.Name;
        const description = document.createElement('p');
        const allowedCrops = zone.Crops
            .map((cropId) => cropLabels.get(cropId) || cropId)
            .join(', ');
        description.textContent = `${allowedCrops} · รัศมี ${zone.Radius} ม. · X ${Number(zone.Center.x).toFixed(1)}, Y ${Number(zone.Center.y).toFixed(1)}`;
        details.append(title, description);

        const removeButton = document.createElement('button');
        removeButton.className = 'delete-zone-button';
        removeButton.type = 'button';
        removeButton.textContent = 'ลบโซน';
        removeButton.dataset.zoneId = zone.Id;
        card.append(details, removeButton);
        zoneList.append(card);
    });
}

function updateZoneRadiusPreview() {
    const radius = Number(zoneRadius.value);
    zoneRadiusValue.value = `${radius} เมตร`;
    zoneRadiusValue.textContent = `${radius} เมตร`;
    postNui('previewPlantZoneRadius', { radius })
        .catch(() => showAdminZoneError('แสดงตัวอย่างรัศมีไม่สำเร็จ'));
}

zoneRadius.addEventListener('input', updateZoneRadiusPreview);

adminZoneForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const selectedCrops = [...cropOptions.querySelectorAll('input[name="crop"]:checked')]
        .map((checkbox) => checkbox.value);
    if (selectedCrops.length === 0) {
        showAdminZoneError('เลือกชนิดผักที่ปลูกได้อย่างน้อย 1 ชนิด');
        return;
    }

    showAdminZoneError('');
    postNui('createPlantZone', {
        name: document.getElementById('zone-name').value,
        radius: Number(document.getElementById('zone-radius').value),
        crops: selectedCrops,
    }).catch(() => showAdminZoneError('ส่งคำขอสร้างโซนไม่สำเร็จ'));
});

zoneList.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-zone-id]');
    if (!button) {
        return;
    }
    showAdminZoneError('');
    postNui('deletePlantZone', { id: button.dataset.zoneId })
        .catch(() => showAdminZoneError('ส่งคำขอลบโซนไม่สำเร็จ'));
});

document.getElementById('admin-zone-close').addEventListener('click', () => {
    postNui('closeAdminZones').catch(() => showAdminZoneError('ปิดเมนูไม่สำเร็จ'));
});

document.getElementById('admin-zone-minimize').addEventListener('click', () => {
    postNui('minimizeAdminZones').catch(() => showAdminZoneError('พับเมนูไม่สำเร็จ'));
});

window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && adminZones.classList.contains('visible')) {
        postNui('closeAdminZones').catch(() => showAdminZoneError('ปิดเมนูไม่สำเร็จ'));
    }
});

window.addEventListener('message', (event) => {
    const data = event.data;
    if (data && data.action === 'openAdminZones') {
        zoneRadius.value = '25';
        updateZoneRadiusPreview();
        renderCropOptions(Array.isArray(data.crops) ? data.crops : []);
        renderAdminZones(
            Array.isArray(data.zones) ? data.zones : [],
            Array.isArray(data.crops) ? data.crops : [],
        );
        showAdminZoneError('');
        adminZones.classList.add('visible');
        adminZones.setAttribute('aria-hidden', 'false');
        return;
    }

    if (data && data.action === 'closeAdminZones') {
        adminZones.classList.remove('visible');
        adminZones.setAttribute('aria-hidden', 'true');
        return;
    }

    if (data && data.action === 'minimizeAdminZones') {
        adminZones.classList.remove('visible');
        adminZones.setAttribute('aria-hidden', 'true');
        return;
    }

    if (data && data.action === 'adminZoneError') {
        showAdminZoneError(typeof data.message === 'string' ? data.message : '');
        return;
    }

    if (data && data.action === 'harvestPrompt') {
        const key = typeof data.key === 'string' ? data.key : '';
        const text = typeof data.text === 'string' ? data.text : '';
        // inCard: ป้ายอยู่ในการ์ดสถานะ, ไม่งั้นแสดงล่างจอ
        const inCard = data.inCard === true;
        const showBottom = data.visible === true && !inCard;

        growthCard.classList.toggle('has-action', inCard);
        growthActionKey.textContent = key;
        growthActionText.textContent = text;
        harvestPromptKey.textContent = key ? `[${key}]` : '';
        harvestPromptText.textContent = text;
        harvestPrompt.classList.toggle('visible', showBottom);
        harvestPrompt.setAttribute('aria-hidden', showBottom ? 'false' : 'true');
        return;
    }

    if (data && data.action === 'growthStatus') {
        const visible = data.visible === true;
        const stage = Math.max(1, Math.min(Number(data.stage) || 1, 3));
        const growthPercent = Math.max(0, Math.min(Number(data.percent) || 0, 100));
        const waterPercent = Math.max(0, Math.min(Number(data.waterPercent) || 0, 100));
        const stageName = typeof data.stageName === 'string' && data.stageName !== ''
            ? data.stageName
            : growthStageNames[stage - 1];
        const cropLabel = typeof data.cropLabel === 'string' ? data.cropLabel : '';

        growthCard.dataset.stage = String(stage);
        growthCard.classList.toggle('not-owner', data.isOwner === false);
        growthCard.classList.toggle('low-water', data.lowWater === true);
        growthCrop.textContent = cropLabel;
        growthStageName.textContent = stageName;
        growthRing.style.strokeDashoffset = String(100 - growthPercent);
        growthValue.textContent = `${growthPercent}%`;
        waterFill.style.width = `${waterPercent}%`;
        waterValue.textContent = `${waterPercent}%`;
        const fertilizerPercent = Math.max(0, Math.min(Number(data.fertilizerPercent) || 0, 100));
        fertilizerFill.style.width = `${fertilizerPercent}%`;
        fertilizerValue.textContent = `${fertilizerPercent}%`;
        fertilizerBonus.textContent = `x${Number(data.bonusMultiplier) || 2}`;
        growthCard.classList.toggle('fertilizer-bonus', data.fertilizerBonus === true);
        growthCard.setAttribute(
            'aria-label',
            `${cropLabel} ${stageName}, โต ${growthPercent}%, น้ำ ${waterPercent}%, ปุ๋ย ${fertilizerPercent}%`,
        );
        if (!visible) {
            growthStatus.classList.remove('visible');
            growthStatus.setAttribute('aria-hidden', 'true');
        }
        return;
    }

    if (data && data.action === 'growthPosition') {
        const visible = data.visible === true
            && Number.isFinite(data.x)
            && Number.isFinite(data.y);
        if (visible) {
            growthStatus.style.left = `${Math.max(0, Math.min(data.x, 1)) * 100}%`;
            growthStatus.style.top = `${Math.max(0, Math.min(data.y, 1)) * 100}%`;
        }
        growthStatus.classList.toggle('visible', visible);
        growthStatus.setAttribute('aria-hidden', visible ? 'false' : 'true');
    }
});

if (window.location.protocol === 'file:') {
    document.body.classList.add('preview');
    window.dispatchEvent(new MessageEvent('message', {
        data: {
            action: 'harvestPrompt',
            key: 'E',
            text: 'เก็บ ข้าวโพด',
            visible: true,
            inCard: true,
        },
    }));
    window.dispatchEvent(new MessageEvent('message', {
        data: {
            action: 'growthStatus',
            visible: true,
            isOwner: true,
            cropLabel: 'ข้าวโพด',
            stage: 1,
            stageName: 'ต้นอ่อน',
            percent: 38,
            waterPercent: 14,
            lowWater: true,
            fertilizerPercent: 100,
            fertilizerBonus: true,
            bonusMultiplier: 2,
        },
    }));
    window.dispatchEvent(new MessageEvent('message', {
        data: {
            action: 'growthPosition',
            visible: true,
            x: 0.5,
            y: 0.5,
        },
    }));
}
