const promptElement = document.getElementById('prompt');
const pigActionToast = document.getElementById('pig-action-toast');
const pigControlPrompt = document.getElementById('pig-control-prompt');
const pigRoamLabel = document.getElementById('pig-roam-label');
const pigFollowLabel = document.getElementById('pig-follow-label');
const pigSaleAction = document.getElementById('pig-sale-action');
const dialogElement = document.getElementById('dialog');
const closeButton = document.getElementById('close-dialog');
const confirmationView = document.getElementById('confirmation-view');
const shopView = document.getElementById('shop-view');
const pigStorageView = document.getElementById('pig-storage-view');
const zoneAdminView = document.getElementById('zone-admin-view');
const choiceButtons = document.querySelectorAll('[data-answer]');
const purchaseButton = document.getElementById('purchase-pig');
const purchaseStatus = document.getElementById('purchase-status');
const pigQuantity = document.getElementById('pig-quantity');
const quantityLabel = document.getElementById('quantity-label');
const paymentDescription = document.getElementById('payment-description');
const shopAnimalName = document.getElementById('shop-animal-name');
const shopIntro = document.getElementById('shop-intro');
const shopAnimalSelected = document.getElementById('shop-animal-selected');
const animalChoices = document.querySelectorAll('[data-animal-choice]');
const storedAnimalCount = document.getElementById('stored-animal-count');
const activeAnimalCount = document.getElementById('active-animal-count');
const zoneName = document.getElementById('zone-name');
const zoneAdminStatus = document.getElementById('zone-admin-status');
const zoneDraftPoints = document.getElementById('zone-draft-points');
const savedPigZones = document.getElementById('saved-pig-zones');
const zoneType = document.getElementById('zone-type');
const savedZoneHeading = document.getElementById('saved-zone-heading');
const pigStorageStatus = document.getElementById('pig-storage-status');
const pigList = document.getElementById('pig-list');
const pigListTotal = document.getElementById('pig-list-total');
const pigListEmpty = document.getElementById('pig-list-empty');
const storageEyebrow = document.getElementById('storage-eyebrow');
const storageTitle = document.getElementById('storage-title');
const storageDescription = document.getElementById('storage-description');
const storageListHeading = document.getElementById('storage-list-heading');
let storageActionPending = false;
let storageResults = { pig: null, cow: null };
const pigStatus = document.getElementById('pig-status');
const pigStatusName = document.getElementById('pig-status-name');
const pigStatusIcon = document.getElementById('pig-status-icon');
const pigCareActions = document.getElementById('pig-care-actions');
const pigTheftAction = document.getElementById('pig-theft-action');
let pigTheftAimAllowed = false;
let pigTheftStatsAllowed = false;
const pigStatusValues = {
    growth: document.getElementById('pig-growth-value'),
    blood: document.getElementById('pig-blood-value'),
    hunger: document.getElementById('pig-hunger-value'),
    happiness: document.getElementById('pig-happiness-value'),
    health: document.getElementById('pig-health-value')
};
const pigStatusBars = {
    growth: document.getElementById('pig-growth-bar'),
    blood: document.getElementById('pig-blood-bar'),
    hunger: document.getElementById('pig-hunger-bar'),
    happiness: document.getElementById('pig-happiness-bar'),
    health: document.getElementById('pig-health-bar')
};
const isPreview = typeof GetParentResourceName !== 'function';
let pigPrice = 2;
let maxPurchaseQuantity = 5;
let activeAnimal = 'pig';
const shopPrices = { pig: 2, cow: 10 };
const shopMaxQuantities = { pig: 5, cow: 5 };
let isAdminViewOpen = false;
let previewZoneAdminData;
let pigActionToastTimeout;

function showPigActionToast(message, duration = 3000) {
    pigActionToast.textContent = String(message || '');
    pigActionToast.classList.add('visible');
    pigActionToast.setAttribute('aria-hidden', 'false');
    clearTimeout(pigActionToastTimeout);
    pigActionToastTimeout = setTimeout(() => {
        pigActionToast.classList.remove('visible');
        pigActionToast.setAttribute('aria-hidden', 'true');
    }, duration);
}

if (isPreview) {
    document.body.classList.add('preview');
    dialogElement.classList.add('visible');
    dialogElement.setAttribute('aria-hidden', 'false');
    showShop();
}

function updatePigStatusValue(stat, value) {
    const amount = Math.max(0, Math.min(100, Number(value) || 0));
    pigStatusBars[stat].style.width = `${amount}%`;
    pigStatusValues[stat].textContent = `${Math.round(amount)}%`;
}

function updatePigStatus(data) {
    if (data.name) {
        pigStatusName.textContent = String(data.name);
    }
    ['growth', 'blood', 'hunger', 'happiness', 'health'].forEach((stat) => {
        if (data[stat] !== undefined && Number.isFinite(Number(data[stat]))) {
            updatePigStatusValue(stat, data[stat]);
        }
    });
}

function closeDialog(answer) {
    if (isPreview) {
        if (answer === 'yes') {
            showShop();
        } else {
            dismissDialog();
        }
        return;
    }

    fetch(`https://${GetParentResourceName()}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify({ answer })
    });
}

function showShop() {
    dialogElement.classList.remove('storage-open');
    confirmationView.hidden = true;
    shopView.hidden = false;
    pigStorageView.hidden = true;
    zoneAdminView.hidden = true;
    isAdminViewOpen = false;
}

function showConfirmation() {
    dialogElement.classList.remove('storage-open');
    shopView.hidden = true;
    confirmationView.hidden = false;
    pigStorageView.hidden = true;
    zoneAdminView.hidden = true;
    isAdminViewOpen = false;
}

function showPigStorage() {
    dialogElement.classList.add('storage-open');
    confirmationView.hidden = true;
    shopView.hidden = true;
    pigStorageView.hidden = false;
    zoneAdminView.hidden = true;
    isAdminViewOpen = false;
}

function setStorageAnimal(animal) {
    activeAnimal = animal === 'cow' ? 'cow' : 'pig';
    storageEyebrow.textContent = 'ฟาร์มของคุณ';
    storageTitle.textContent = 'คลังสัตว์';
    storageDescription.textContent = 'จัดการหมูและวัวในฟาร์มของคุณ';
    storageListHeading.textContent = 'สัตว์ในฟาร์มของคุณ';
}

function resetPurchaseState() {
    pigQuantity.disabled = false;
    purchaseButton.disabled = false;
    purchaseStatus.textContent = '';
    updatePurchasePrice();
}

function formatPrice(amount) {
    return `${amount}$`;
}

function updateShopConfig(data) {
    shopPrices.pig = Math.max(1, Number(data.pigPrice) || shopPrices.pig);
    shopPrices.cow = Math.max(1, Number(data.cowPrice) || shopPrices.cow);
    shopMaxQuantities.pig = Math.max(1, Math.floor(Number(data.maxPigPurchaseQuantity || data.maxPurchaseQuantity) || shopMaxQuantities.pig));
    shopMaxQuantities.cow = Math.max(1, Math.floor(Number(data.maxCowPurchaseQuantity || data.maxPurchaseQuantity) || shopMaxQuantities.cow));
    document.querySelector('[data-animal-price="pig"]').textContent = formatPrice(shopPrices.pig);
    document.querySelector('[data-animal-price="cow"]').textContent = formatPrice(shopPrices.cow);
    selectShopAnimal(data.animal === 'cow' ? 'cow' : 'pig');
}

function selectShopAnimal(animal) {
    activeAnimal = animal === 'cow' ? 'cow' : 'pig';
    pigPrice = shopPrices[activeAnimal];
    maxPurchaseQuantity = shopMaxQuantities[activeAnimal];
    pigQuantity.max = String(maxPurchaseQuantity);
    pigQuantity.value = '1';
    const noun = activeAnimal === 'cow' ? 'วัว' : 'หมู';
    const youngAnimal = activeAnimal === 'cow' ? 'ลูกวัว' : 'ลูกหมู';
    shopAnimalName.textContent = youngAnimal;
    shopIntro.textContent = `ซื้อ${youngAnimal}เพื่อเลี้ยงในฟาร์ม`;
    shopAnimalSelected.textContent = youngAnimal;
    quantityLabel.textContent = `จำนวน${noun}`;
    animalChoices.forEach((choice) => {
        const selected = choice.dataset.animalChoice === activeAnimal;
        choice.classList.toggle('selected', selected);
        choice.setAttribute('aria-pressed', String(selected));
    });
    updatePurchasePrice();
    resetPurchaseState();
}

function getSelectedQuantity() {
    const quantity = Number(pigQuantity.value);
    if (!Number.isInteger(quantity)) {
        return 1;
    }
    return Math.min(maxPurchaseQuantity, Math.max(1, quantity));
}

function updatePurchasePrice() {
    const quantity = getSelectedQuantity();
    const totalPrice = quantity * pigPrice;
    paymentDescription.textContent = `ชำระด้วยเงิน ${formatPrice(totalPrice)}`;
    purchaseButton.textContent = `ซื้อ${activeAnimal === 'cow' ? 'วัว' : 'หมู'} ${quantity} ตัว — ${formatPrice(totalPrice)}`;
}

updatePurchasePrice();

function sendAdminAction(endpoint, body = {}) {
    if (isPreview) {
        zoneAdminStatus.textContent = 'คำสั่งนี้ใช้ได้ในเกมเท่านั้น';
        return;
    }
    fetch(`https://${GetParentResourceName()}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(body)
    })
        .then((response) => response.json())
        .then((result) => {
            if (!result.ok) {
                zoneAdminStatus.textContent = 'ส่งคำสั่งไม่สำเร็จ กรุณาลองใหม่';
            }
        })
        .catch((error) => {
            zoneAdminStatus.textContent = `ทำรายการไม่สำเร็จ: ${error.message}`;
        });
}

function requestStorageAction(endpoint, body = {}) {
    if (storageActionPending) {
        return;
    }
    if (isPreview) {
        if (endpoint === 'animalStorage' || endpoint === 'pigStorage' || endpoint === 'cowStorage') {
            storageResults = {
                pig: {
                    storedCount: 2, activeCount: 1, totalCount: 3, activeLimit: 5, capacity: 10,
                    pigs: [
                        { id: 1, name: 'เจ้าแต้ม', status: 'stored', growth: 42, blood: 100, hunger: 68, happiness: 82, health: 94 },
                        { id: 2, name: 'หมูทอง', status: 'active', growth: 75, blood: 92, hunger: 54, happiness: 68, health: 88 }
                    ]
                },
                cow: {
                    storedCount: 2, activeCount: 1, totalCount: 3, activeLimit: 5, capacity: 10,
                    cows: [
                        { id: 1, name: 'เจ้าทอง', status: 'stored', growth: 42, blood: 100, hunger: 68, happiness: 82, health: 94 }
                    ]
                }
            };
            showPigStorage();
            renderCombinedStorage('ตัวอย่างพรีวิว');
        } else {
            const animal = endpoint.endsWith('Cow') ? 'cow' : 'pig';
            const animalId = animal === 'cow' ? body.cowId : body.pigId;
            const records = storageResults[animal] || {};
            const listKey = animal === 'cow' ? 'cows' : 'pigs';
            let animals = Array.isArray(records[listKey]) ? records[listKey] : [];
            let message = '';
            if (endpoint === 'renamePig' || endpoint === 'renameCow') {
                animals = animals.map((item) => (
                    String(item.id) === String(animalId) ? { ...item, name: body.name } : item
                ));
                message = `เปลี่ยนชื่อ${animal === 'cow' ? 'วัว' : 'หมู'}แล้ว`;
            } else if (endpoint === 'careStoredPig' || endpoint === 'careStoredCow') {
                const careChanges = {
                    feed: ['hunger', 35, 'ให้อาหารสัตว์แล้ว'],
                    heal: ['health', 35, 'ฉีดวัคซีนสัตว์แล้ว'],
                    sponge: ['happiness', 20, 'ใช้ฟองน้ำดูแลสัตว์แล้ว']
                };
                const [stat, amount, resultMessage] = careChanges[body.action] || [];
                if (!stat) {
                    pigStorageStatus.textContent = 'ไม่รู้จักคำสั่งดูแลสัตว์';
                    return;
                }
                animals = animals.map((item) => (
                    String(item.id) === String(animalId)
                        ? { ...item, [stat]: Math.min(100, (Number(item[stat]) || 0) + amount) }
                        : item
                ));
                message = resultMessage;
            } else {
                const recalling = endpoint.startsWith('recall');
                animals = animals.map((item) => (
                    String(item.id) === String(animalId)
                        ? { ...item, status: recalling ? 'active' : 'stored' }
                        : item
                ));
                message = recalling
                    ? `เรียก${animal === 'cow' ? 'วัว' : 'หมู'}ออกคอกแล้ว`
                    : `เก็บ${animal === 'cow' ? 'วัว' : 'หมู'}เข้าคอกแล้ว`;
            }
            storageResults[animal] = { ...records, [listKey]: animals };
            renderCombinedStorage(message);
        }
        return;
    }

    storageActionPending = true;
    setPigStorageActionsDisabled(true);
    fetch(`https://${GetParentResourceName()}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(body)
    })
        .then((response) => response.json())
        .then((result) => {
            if (!result.ok) {
                pigStorageStatus.textContent = 'ส่งคำสั่งไม่สำเร็จ กรุณาลองใหม่';
                storageActionPending = false;
                setPigStorageActionsDisabled(false);
            }
        })
        .catch((error) => {
            pigStorageStatus.textContent = `ทำรายการไม่สำเร็จ: ${error.message}`;
            storageActionPending = false;
            setPigStorageActionsDisabled(false);
        });
}

function setPigStorageActionsDisabled(disabled) {
    pigList.querySelectorAll('.pig-card-actions button, .pig-card-name-row button, .pig-card-name')
        .forEach((control) => {
            control.disabled = disabled;
        });
}

function updatePigStorage(data) {
    const animals = Array.isArray(data.animals) ? data.animals : [];
    const combinedData = data.combined || data.pig || data.cow || {};
    storageActionPending = false;
    const totalCount = Math.max(0, Number(combinedData.totalCount) || 0);
    const activeCount = Math.max(0, Number(combinedData.activeCount) || 0);
    const capacity = Math.max(1, Number(combinedData.capacity) || 10);
    const activeLimit = Math.max(1, Number(combinedData.activeLimit) || 5);
    storedAnimalCount.textContent = `${totalCount} / ${capacity}`;
    activeAnimalCount.textContent = `${activeCount} / ${activeLimit}`;
    pigListTotal.textContent = `${animals.length} ตัว`;
    pigListEmpty.textContent = 'ยังไม่มีสัตว์ในคลัง';
    pigListEmpty.hidden = animals.length > 0;
    pigList.replaceChildren();
    animals.forEach((pig) => {
        const animal = pig.animal === 'cow' ? 'cow' : 'pig';
        const noun = animal === 'cow' ? 'วัว' : 'หมู';
        const animalId = animal === 'cow' ? 'cowId' : 'pigId';
        const endpoints = animal === 'cow'
            ? { rename: 'renameCow', care: 'careStoredCow', recall: 'recallCow', store: 'storeCow' }
            : { rename: 'renamePig', care: 'careStoredPig', recall: 'recallPig', store: 'storePig' };
        const item = document.createElement('li');
        item.className = 'pig-card';

        const icon = document.createElement('span');
        icon.className = 'pig-card-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = animal === 'cow' ? '🐄' : '🐖';

        const details = document.createElement('div');
        details.className = 'pig-card-details';
        const nameRow = document.createElement('div');
        nameRow.className = 'pig-card-name-row';
        const nameInput = document.createElement('input');
        nameInput.className = 'pig-card-name';
        nameInput.type = 'text';
        nameInput.maxLength = 24;
        nameInput.value = String(pig.name || '');
        nameInput.setAttribute('aria-label', `ชื่อ${noun} ${pig.id}`);
        const renameButton = document.createElement('button');
        renameButton.className = 'choice-button';
        renameButton.type = 'button';
        renameButton.textContent = 'บันทึกชื่อ';
        renameButton.addEventListener('click', () => {
            requestStorageAction(endpoints.rename, { [animalId]: pig.id, name: nameInput.value });
        });
        nameRow.append(nameInput, renameButton);

        const state = document.createElement('span');
        state.className = 'pig-card-state';
        if (pig.status !== 'active') {
            state.textContent = 'อยู่ในคลัง';
        } else {
            state.textContent = pig.lost ? 'หายไป' : 'อยู่นอกคอก';
        }

        const statusGrid = document.createElement('div');
        statusGrid.className = 'pig-card-status-grid';
        [
            ['growth', 'เติบโต'],
            ['blood', 'เลือด'],
            ['hunger', 'หิว'],
            ['happiness', 'ความสะอาด'],
            ['health', 'สุขภาพ']
        ].forEach(([key, label]) => {
            const value = Math.max(0, Math.min(100, Number(pig[key]) || 0));
            const row = document.createElement('div');
            row.className = `pig-card-stat pig-card-stat-${key}`;
            const statLabel = document.createElement('span');
            statLabel.textContent = label;
            const track = document.createElement('span');
            track.className = 'pig-card-stat-track';
            track.setAttribute('aria-hidden', 'true');
            const fill = document.createElement('span');
            fill.style.width = `${value}%`;
            track.append(fill);
            const statValue = document.createElement('strong');
            statValue.textContent = `${Math.round(value)}%`;
            row.setAttribute('aria-label', `${label} ${Math.round(value)}%`);
            row.append(statLabel, track, statValue);
            statusGrid.append(row);
        });

        const actions = document.createElement('div');
        actions.className = 'pig-card-actions';
        if (pig.status !== 'active') {
            const careActions = document.createElement('div');
            careActions.className = 'pig-card-care-actions';
            [
                ['feed', 'อาหาร'],
                ['heal', 'วัคซีน'],
                ['sponge', 'ฟองน้ำ']
            ].forEach(([careAction, label]) => {
                const careButton = document.createElement('button');
                careButton.className = 'choice-button';
                careButton.type = 'button';
                careButton.textContent = label;
                careButton.setAttribute('aria-label', `${label}ให้ ${pig.name || noun}`);
                careButton.addEventListener('click', () => {
                    requestStorageAction(endpoints.care, {
                        [animalId]: pig.id,
                        action: careAction
                    });
                });
                careActions.append(careButton);
            });
            actions.append(careActions);
        }
        const actionButton = document.createElement('button');
        actionButton.className = 'choice-button primary';
        actionButton.type = 'button';
        actionButton.textContent = pig.status === 'active' ? 'เก็บเข้าคอก' : 'เรียกออกคอก';
        actionButton.disabled = pig.status !== 'active' && activeCount >= activeLimit;
        if (actionButton.disabled) {
            actionButton.title = `เรียก${noun}ออกคอกได้สูงสุด ${activeLimit} ตัว`;
        }
        actionButton.addEventListener('click', () => {
            requestStorageAction(
                pig.status === 'active' ? endpoints.store : endpoints.recall,
                { [animalId]: pig.id, name: pig.name }
            );
        });
        actions.append(actionButton);

        details.append(nameRow, state, statusGrid, actions);
        item.append(icon, details);
        pigList.append(item);
    });
    if (data.message) {
        pigStorageStatus.textContent = String(data.message);
    }
}

function renderCombinedStorage(message = '', countData = storageResults.pig) {
    if (!storageResults.pig || !storageResults.cow) {
        return;
    }
    const pigs = Array.isArray(storageResults.pig.pigs) ? storageResults.pig.pigs : [];
    const cows = Array.isArray(storageResults.cow.cows) ? storageResults.cow.cows : [];
    updatePigStorage({
        pig: storageResults.pig,
        cow: storageResults.cow,
        combined: countData,
        animals: [
            ...pigs.map((animal) => ({ ...animal, animal: 'pig' })),
            ...cows.map((animal) => ({ ...animal, animal: 'cow' }))
        ],
        message
    });
}

function updateAnimalStorage(data, animal) {
    storageResults[animal] = data;
    renderCombinedStorage(data.message || '', data);
}

function updateZoneAdminState(data) {
    if (data.zoneType === 'spawn' || data.zoneType === 'play') {
        zoneType.value = data.zoneType;
    }
    zoneAdminStatus.textContent = String(data.message || '');
    zoneDraftPoints.replaceChildren();
    (Array.isArray(data.draftPoints) ? data.draftPoints : []).forEach((point, index) => {
        const item = document.createElement('li');
        item.textContent = `มุม ${index + 1}: ${Number(point.x).toFixed(2)}, ${Number(point.y).toFixed(2)}, ${Number(point.z).toFixed(2)}`;
        zoneDraftPoints.append(item);
    });

    savedPigZones.replaceChildren();
    const isPlayZone = zoneType.value === 'play';
    savedZoneHeading.textContent = isPlayZone ? 'โซนเดินเล่นที่บันทึกไว้' : 'โซนสปาวน์ที่บันทึกไว้';
    document.getElementById('save-pig-zone').textContent = isPlayZone ? 'บันทึกโซนเดินเล่น' : 'บันทึกโซนสปาวน์';
    const zonesToRender = isPlayZone ? data.playZones : data.zones;
    (Array.isArray(zonesToRender) ? zonesToRender : []).forEach((zone) => {
        const item = document.createElement('li');
        const label = document.createElement('span');
        label.textContent = `${zone.name} (${zone.points.length} มุม)`;
        const deleteButton = document.createElement('button');
        deleteButton.className = 'choice-button zone-delete-button';
        deleteButton.type = 'button';
        deleteButton.textContent = 'ลบ';
        deleteButton.addEventListener('click', () => {
            sendAdminAction('deletePigZone', { id: zone.id, zoneType: zoneType.value });
        });
        item.append(label, deleteButton);
        savedPigZones.append(item);
    });
}

function dismissDialog() {
    if (isPreview) {
        dialogElement.classList.remove('visible');
        dialogElement.setAttribute('aria-hidden', 'true');
        return;
    }

    fetch(`https://${GetParentResourceName()}/close`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify({})
    });
}

function purchasePig() {
    if (purchaseButton.disabled) {
        return;
    }

    if (isPreview) {
        return;
    }

    purchaseButton.disabled = true;
    pigQuantity.disabled = true;
    purchaseButton.textContent = 'กำลังซื้อ...';
    purchaseStatus.textContent = '';

    fetch(`https://${GetParentResourceName()}/${activeAnimal === 'cow' ? 'purchaseCow' : 'purchase'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify({ animal: activeAnimal, quantity: getSelectedQuantity() })
    })
        .then(async (response) => {
            const responseText = await response.text();
            if (!responseText) {
                throw new Error('ไม่ได้รับคำตอบจาก NUI callback');
            }
            return JSON.parse(responseText);
        })
        .then((result) => {
            if (result.ok) {
                return;
            }

            purchaseButton.disabled = false;
            pigQuantity.disabled = false;
            updatePurchasePrice();
            purchaseStatus.textContent = 'ส่งคำขอซื้อไม่สำเร็จ กรุณาลองใหม่';
        })
        .catch((error) => {
            purchaseButton.disabled = false;
            pigQuantity.disabled = false;
            updatePurchasePrice();
            purchaseStatus.textContent = `ส่งคำขอซื้อไม่สำเร็จ: ${error.message}`;
        });
}

window.addEventListener('message', (event) => {
    const data = event.data;

    if (data.action === 'prompt') {
        promptElement.classList.toggle('visible', Boolean(data.visible));
        promptElement.setAttribute('aria-hidden', String(!data.visible));
    } else if (data.action === 'pigActionToast') {
        showPigActionToast(data.message, Number(data.duration) || 3000);
    } else if (data.action === 'pigControlPrompt') {
        pigControlPrompt.classList.toggle('visible', Boolean(data.visible));
        pigControlPrompt.setAttribute('aria-hidden', String(!data.visible));
        if (data.visible) {
            const noun = data.animal === 'cow' ? 'วัว' : 'หมู';
            pigRoamLabel.textContent = data.roaming ? `เรียก${noun}กลับ` : 'ปล่อยเดินเล่น';
            pigFollowLabel.textContent = data.following ? 'หยุดเดินตาม' : `ให้${noun}เดินตาม`;
            pigSaleAction.hidden = !data.saleReady;
            pigSaleAction.lastChild.textContent = ` ขาย${noun} (โตเต็มวัยในวงขาย)`;
        }
    } else if (data.action === 'open') {
        showConfirmation();
        resetPurchaseState();
        dialogElement.classList.add('visible');
        dialogElement.setAttribute('aria-hidden', 'false');
    } else if (data.action === 'close') {
        dialogElement.classList.remove('visible');
        dialogElement.setAttribute('aria-hidden', 'true');
    } else if (data.action === 'shop') {
        updateShopConfig(data);
        showShop();
    } else if (data.action === 'shopConfig') {
        updateShopConfig(data);
    } else if (data.action === 'animalStorageOpen') {
        storageResults = { pig: null, cow: null };
        setStorageAnimal('pig');
        pigStorageStatus.textContent = 'กำลังโหลดข้อมูลคลัง...';
        showPigStorage();
    } else if (data.action === 'pigStorageOpen' || data.action === 'cowStorageOpen') {
        storageResults = { pig: null, cow: null };
        setStorageAnimal(data.action === 'cowStorageOpen' ? 'cow' : 'pig');
        pigStorageStatus.textContent = 'กำลังโหลดข้อมูลคลัง...';
        showPigStorage();
    } else if (data.action === 'pigStorageProgress') {
        pigStorageStatus.textContent = String(data.message || '');
        storageActionPending = true;
        setPigStorageActionsDisabled(true);
    } else if (data.action === 'pigStorageResult' || data.action === 'cowStorageResult') {
        const animal = data.action === 'cowStorageResult' ? 'cow' : 'pig';
        updateAnimalStorage(data, animal);
    } else if (data.action === 'pigStorageMessage') {
        pigStorageStatus.textContent = String(data.message || '');
    } else if (data.action === 'pigStatsShow') {
        pigStatus.classList.add('visible');
        pigStatus.setAttribute('aria-hidden', 'false');
        const noun = data.animal === 'cow' ? 'วัว' : 'หมู';
        pigStatusIcon.textContent = data.animal === 'cow' ? '🐄' : '🐖';
        document.querySelector('.pig-status-header strong').textContent = noun;
        const isOtherAnimal = Boolean(data.isOtherPig || data.isOtherCow);
        pigCareActions.hidden = isOtherAnimal;
        pigTheftAimAllowed = isOtherAnimal && (data.isOtherCow || Boolean(data.canSteal));
        pigTheftStatsAllowed = Boolean(data.isOtherCow && data.canSteal);
        const canSteal = pigTheftAimAllowed && pigTheftStatsAllowed;
        pigTheftAction.hidden = !canSteal;
        pigTheftAction.classList.toggle('visible', canSteal);
        pigTheftAction.setAttribute('aria-hidden', String(!canSteal));
        updatePigStatus({
            name: data.name || noun,
            growth: 0,
            blood: 100,
            hunger: 25,
            happiness: 25,
            health: 25,
            message: ''
        });
    } else if (data.action === 'pigStatsUpdate') {
        updatePigStatus(data);
        if (data.isOtherPig || data.isOtherCow) {
            pigTheftStatsAllowed = Boolean(data.stealable);
            const canSteal = pigTheftAimAllowed && pigTheftStatsAllowed;
            pigTheftAction.hidden = !canSteal;
            pigTheftAction.classList.toggle('visible', canSteal);
            pigTheftAction.setAttribute('aria-hidden', String(!canSteal));
        }
    } else if (data.action === 'pigTheftAvailability') {
        pigTheftAimAllowed = Boolean(data.visible);
        const canSteal = pigTheftAimAllowed && pigTheftStatsAllowed;
        pigTheftAction.hidden = !canSteal;
        pigTheftAction.classList.toggle('visible', canSteal);
        pigTheftAction.setAttribute('aria-hidden', String(!canSteal));
    } else if (data.action === 'pigBloodUpdate') {
        updatePigStatusValue('blood', data.blood);
    } else if (data.action === 'pigStatsHide') {
        pigStatus.classList.remove('visible');
        pigStatus.setAttribute('aria-hidden', 'true');
        pigCareActions.hidden = false;
        pigTheftAimAllowed = false;
        pigTheftStatsAllowed = false;
        pigTheftAction.hidden = true;
        pigTheftAction.classList.remove('visible');
        pigTheftAction.setAttribute('aria-hidden', 'true');
        pigStatusIcon.textContent = '🐖';
        document.querySelector('.pig-status-header strong').textContent = 'หมู';
    } else if (data.action === 'pigOwnershipView') {
        pigCareActions.hidden = !data.isOwner;
        if (data.isOwner) {
            pigTheftAimAllowed = false;
            pigTheftStatsAllowed = false;
            pigTheftAction.hidden = true;
            pigTheftAction.classList.remove('visible');
            pigTheftAction.setAttribute('aria-hidden', 'true');
        }
    } else if (data.action === 'zoneAdminOpen') {
        isAdminViewOpen = true;
        dialogElement.classList.remove('storage-open');
        confirmationView.hidden = true;
        shopView.hidden = true;
        zoneAdminView.hidden = false;
        zoneAdminStatus.textContent = '';
        dialogElement.classList.add('visible');
        dialogElement.setAttribute('aria-hidden', 'false');
    } else if (data.action === 'zoneAdminState') {
        updateZoneAdminState(data);
    } else if (data.action === 'zoneAdminClose') {
        isAdminViewOpen = false;
        dialogElement.classList.remove('visible');
        dialogElement.setAttribute('aria-hidden', 'true');
    } else if (data.action === 'purchaseProgress') {
        purchaseButton.disabled = true;
        pigQuantity.disabled = true;
        const progressMessage = String(data.message || '');
        if (progressMessage.includes('โหลดโมเดลหมู')) {
            purchaseButton.textContent = 'กำลังโหลดหมู...';
        } else if (progressMessage.includes('หักไอเทม')) {
            purchaseButton.textContent = 'กำลังชำระเงิน...';
        } else {
            purchaseButton.textContent = 'กำลังซื้อ...';
        }
        purchaseStatus.textContent = progressMessage;
    } else if (data.action === 'purchaseResult') {
        if (data.animal === 'cow' || data.animal === 'pig') {
            activeAnimal = data.animal;
            pigPrice = shopPrices[activeAnimal];
            maxPurchaseQuantity = shopMaxQuantities[activeAnimal];
        }
        purchaseButton.disabled = false;
        pigQuantity.disabled = false;
        updatePurchasePrice();
        purchaseStatus.textContent = String(data.message || '');
    }
});

choiceButtons.forEach((button) => {
    button.addEventListener('click', () => closeDialog(button.dataset.answer));
});

closeButton.addEventListener('click', dismissDialog);

document.querySelector('[data-action="back"]').addEventListener('click', showConfirmation);
document.querySelector('[data-action="open-storage"]').addEventListener('click', () => {
    if (isPreview) {
        requestStorageAction('animalStorage');
        return;
    }
    fetch(`https://${GetParentResourceName()}/animalStorage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify({})
    })
        .then((response) => response.json())
        .then((result) => {
            if (!result.ok) {
                pigStorageStatus.textContent = 'เปิดคลังสัตว์ไม่สำเร็จ กรุณาลองใหม่';
            }
        })
        .catch((error) => {
            pigStorageStatus.textContent = `เปิดคลังสัตว์ไม่สำเร็จ: ${error.message}`;
        });
});
animalChoices.forEach((choice) => {
    choice.addEventListener('click', () => selectShopAnimal(choice.dataset.animalChoice));
});
document.querySelector('[data-action="storage-back"]').addEventListener('click', () => {
    showConfirmation();
    if (!isPreview) {
        fetch(`https://${GetParentResourceName()}/storageBack`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=UTF-8' },
            body: JSON.stringify({})
        });
    }
});
purchaseButton.addEventListener('click', purchasePig);
pigQuantity.addEventListener('input', () => {
    const quantity = Number(pigQuantity.value);
    if (Number.isInteger(quantity)) {
        pigQuantity.value = String(Math.min(maxPurchaseQuantity, Math.max(1, quantity)));
    }
    updatePurchasePrice();
});
document.getElementById('add-zone-point').addEventListener('click', () => {
    sendAdminAction('addZonePoint', { zoneType: zoneType.value });
});
document.getElementById('undo-zone-point').addEventListener('click', () => {
    sendAdminAction('undoZonePoint', { zoneType: zoneType.value });
});
document.getElementById('save-pig-zone').addEventListener('click', () => {
    sendAdminAction('savePigZone', { name: zoneName.value, zoneType: zoneType.value });
});
zoneType.addEventListener('change', () => {
    if (isPreview && previewZoneAdminData) {
        updateZoneAdminState({
            ...previewZoneAdminData,
            draftPoints: previewZoneAdminData.drafts[zoneType.value],
            zoneType: zoneType.value
        });
        return;
    }
    updateZoneAdminState({
        zones: [],
        playZones: [],
        draftPoints: [],
        zoneType: zoneType.value
    });
    sendAdminAction('getZoneAdminState', { zoneType: zoneType.value });
});

if (isPreview && new URLSearchParams(window.location.search).get('view') === 'pig-storage') {
    dialogElement.classList.add('visible');
    dialogElement.setAttribute('aria-hidden', 'false');
    requestStorageAction('pigStorage');
}

if (isPreview && new URLSearchParams(window.location.search).get('view') === 'pig-status') {
    dialogElement.classList.remove('visible');
    dialogElement.setAttribute('aria-hidden', 'true');
    pigStatus.classList.add('visible');
    pigStatus.setAttribute('aria-hidden', 'false');
    pigControlPrompt.classList.add('visible');
    pigControlPrompt.setAttribute('aria-hidden', 'false');
    updatePigStatus({
        name: 'เจ้าแต้ม',
        growth: 42,
        blood: 100,
        hunger: 68,
        happiness: 82,
        health: 94
    });
}

if (isPreview && new URLSearchParams(window.location.search).get('view') === 'pig-steal') {
    dialogElement.classList.remove('visible');
    dialogElement.setAttribute('aria-hidden', 'true');
    pigStatus.classList.add('visible');
    pigStatus.setAttribute('aria-hidden', 'false');
    pigCareActions.hidden = true;
    pigTheftAction.hidden = false;
    pigTheftAction.classList.add('visible');
    pigTheftAction.setAttribute('aria-hidden', 'false');
    updatePigStatus({
        name: 'หมูของผู้เล่นอื่น',
        growth: 75,
        blood: 92,
        hunger: 54,
        happiness: 68,
        health: 88
    });
}

if (isPreview && new URLSearchParams(window.location.search).get('view') === 'zone-admin') {
    previewZoneAdminData = {
        zones: [{ id: 1, name: 'ฟาร์มหลัก', points: [{}, {}, {}] }],
        playZones: [{ id: 1, name: 'ทุ่งเดินเล่น', points: [{}, {}, {}, {}] }],
        drafts: { spawn: [], play: [] }
    };
    confirmationView.hidden = true;
    shopView.hidden = true;
    pigStorageView.hidden = true;
    zoneAdminView.hidden = false;
    isAdminViewOpen = true;
    dialogElement.classList.add('visible');
    dialogElement.setAttribute('aria-hidden', 'false');
    updateZoneAdminState({
        ...previewZoneAdminData,
        draftPoints: previewZoneAdminData.drafts[zoneType.value],
        zoneType: zoneType.value,
        message: 'ตัวอย่างหน้าจัดการโซน'
    });
}

document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        event.preventDefault();
        dismissDialog();
    } else if (event.key === 'Enter' && isAdminViewOpen) {
        event.preventDefault();
    } else if (
        event.key === 'Enter'
        && dialogElement.classList.contains('visible')
        && !shopView.hidden
    ) {
        event.preventDefault();
        purchasePig();
    } else if (
        event.key === 'Enter'
        && dialogElement.classList.contains('visible')
        && !confirmationView.hidden
    ) {
        event.preventDefault();
        closeDialog('yes');
    }
});
