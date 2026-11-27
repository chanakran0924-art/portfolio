const menuElement = document.getElementById('menu');
const titleElement = document.getElementById('title');
const optionsElement = document.getElementById('options');
const targetLayer = document.getElementById('target-layer');
const targetLabel = document.getElementById('target-label');
const npcDialogue = document.getElementById('npc-dialogue');
const npcDialogueText = document.getElementById('npc-dialogue-text');
const npcDialogueActions = document.getElementById('npc-dialogue-actions');
const weaponDragSurface = document.getElementById('weapon-drag-surface');
const eyebrowElement = document.getElementById('eyebrow');
const balanceElement = document.getElementById('balance');
const menuFooter = document.getElementById('menu-footer');
const menuCloseButton = document.getElementById('menu-close');

let options = [];
let quantities = [];
let selectedIndex = 0;
let menuBalance;
let menuOpen = false;
let targeting = false;
let lastHoverSentAt = 0;
let mouseX = window.innerWidth / 2;
let mouseY = window.innerHeight / 2;
let weaponDragEnabled = false;
let weaponDragging = false;
let weaponDragLastX = 0;
let weaponDragLastY = 0;

function postNui(endpoint, payload) {
    return fetch(`https://${GetParentResourceName()}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(payload),
    });
}

function sendSelection(id, quantity) {
    const payload = { id };
    if (Number.isFinite(quantity)) {
        payload.quantity = quantity;
    }
    postNui('select', payload).catch((error) => console.error('[b_menu] Failed to send menu selection:', error));
}

function formatPrice(value, currencyLabel) {
    if (!Number.isFinite(value)) {
        return '';
    }
    return `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)}${currencyLabel || '$'}`;
}

function sendDialogueChoice(choice) {
    postNui('npcDialogueSelect', { choice }).catch((error) => {
        console.error('[b_menu] Failed to send NPC dialogue choice:', error);
    });
}

function sendTargetClick() {
    if (!targeting) {
        return;
    }

    postNui('targetClick', {
        x: mouseX,
        y: mouseY,
        width: window.innerWidth,
        height: window.innerHeight,
    }).catch((error) => console.error('[b_menu] Failed to send target click:', error));
}

function sendWeaponDrag(action, x, y, deltaX = 0, deltaY = 0) {
    postNui('weaponPreviewDrag', {
        action,
        x,
        y,
        deltaX,
        deltaY,
        width: window.innerWidth,
        height: window.innerHeight,
    }).catch((error) => console.error('[b_menu] Failed to update weapon preview:', error));
}

function stopWeaponDrag(x = weaponDragLastX, y = weaponDragLastY) {
    if (!weaponDragging) {
        return;
    }

    weaponDragging = false;
    weaponDragSurface.classList.remove('dragging');
    sendWeaponDrag('end', x, y);
}

function sendTargetHover(x, y) {
    if (!targeting) {
        return;
    }

    const now = performance.now();
    if (lastHoverSentAt > 0 && now - lastHoverSentAt < 75) {
        return;
    }
    lastHoverSentAt = now;

    postNui('targetHover', {
        x,
        y,
        width: window.innerWidth,
        height: window.innerHeight,
    }).catch((error) => console.error('[b_menu] Failed to update hovered target:', error));
}

// Options with a stock or maxQuantity cap the quantity; others allow up to 999.
function getMaxQuantity(option) {
    const limits = [999];
    if (Number.isSafeInteger(option.stock)) {
        limits.push(Math.max(option.stock, 0));
    }
    if (Number.isSafeInteger(option.maxQuantity)) {
        limits.push(Math.max(option.maxQuantity, 0));
    }
    return Math.min(...limits);
}

function renderOptions() {
    optionsElement.replaceChildren();

    options.forEach((option, index) => {
        const hasActionButton = typeof option.buttonLabel === 'string'
            && option.buttonLabel.length > 0;
        const hasQuantity = Number.isFinite(option.unitPrice);
        const row = document.createElement(hasActionButton ? 'div' : 'button');
        if (!hasActionButton) {
            row.type = 'button';
        } else {
            row.setAttribute('role', 'group');
        }
        row.className = `option${hasActionButton ? ' option-with-action' : ''}${index === selectedIndex ? ' selected' : ''}`;
        row.setAttribute('aria-selected', index === selectedIndex ? 'true' : 'false');

        const details = document.createElement('span');
        details.className = 'option-details';
        const content = document.createElement('span');
        content.className = 'option-content';
        const label = document.createElement('span');
        label.className = 'option-label';
        label.textContent = option.label;
        content.append(label);

        // ingredient chips (icon + have/need) replace the plain subtitle
        const ingredients = Array.isArray(option.ingredients) ? option.ingredients : [];
        if (ingredients.length > 0) {
            const chips = document.createElement('span');
            chips.className = 'option-ingredients';
            ingredients.forEach((ing) => {
                if (!ing || !Number.isFinite(ing.amount)) return;
                const chip = document.createElement('span');
                const enough = !Number.isFinite(ing.have) || ing.have >= ing.amount;
                chip.className = `ingredient${enough ? ' ok' : ' short'}`;
                if (typeof ing.label === 'string') chip.title = ing.label;
                if (typeof ing.image === 'string' && ing.image.length > 0) {
                    const icon = document.createElement('img');
                    icon.src = ing.image;
                    icon.alt = '';
                    icon.addEventListener('error', () => icon.remove(), { once: true });
                    chip.append(icon);
                }
                if (typeof ing.label === 'string' && ing.label.length > 0) {
                    const name = document.createElement('span');
                    name.className = 'ingredient-name';
                    name.textContent = ing.label;
                    chip.append(name);
                }
                const need = document.createElement('span');
                need.className = 'ingredient-need';
                need.textContent = Number.isFinite(ing.have) && !enough
                    ? `${ing.have}/${ing.amount}`
                    : `x${ing.amount}`;
                chip.append(need);
                chips.append(chip);
            });
            content.append(chips);
        }

        const hasSubtitle = ingredients.length === 0 && typeof option.subtitle === 'string' && option.subtitle.length > 0;
        const hasStock = Number.isSafeInteger(option.stock);
        if (hasQuantity || hasStock) {
            const meta = document.createElement('span');
            meta.className = 'option-meta';
            if (hasSubtitle) {
                const subtitle = document.createElement('span');
                subtitle.className = 'option-subtitle';
                subtitle.textContent = option.subtitle;
                meta.append(subtitle);
            }
            if (hasStock) {
                const stock = document.createElement('span');
                stock.className = `option-stock${option.stock <= 20 ? ' low' : ''}`;
                stock.textContent = option.stock > 0
                    ? (typeof option.stockLabel === 'string' ? option.stockLabel.replace('%d', option.stock) : `เหลือ ${option.stock}`)
                    : (typeof option.stockEmptyLabel === 'string' ? option.stockEmptyLabel : 'หมด');
                meta.append(stock);
            }
            if (hasQuantity) {
                const total = document.createElement('span');
                total.className = 'option-total hidden';
                meta.append(total);
            }
            content.append(meta);
        } else if (hasSubtitle) {
            const subtitle = document.createElement('span');
            subtitle.className = 'option-subtitle';
            subtitle.textContent = option.subtitle;
            content.append(subtitle);
        }
        details.append(content);

        if (typeof option.image === 'string' && option.image.length > 0) {
            const image = document.createElement('img');
            image.className = 'option-image';
            image.src = option.image;
            image.alt = '';
            image.addEventListener('error', () => image.remove(), { once: true });
            row.append(image, details);
        } else {
            row.append(details);
        }

        row.addEventListener('mouseenter', () => {
            selectedIndex = index;
            updateSelection();
        });
        if (hasActionButton) {
            const actions = document.createElement('span');
            actions.className = 'option-actions';
            if (hasQuantity) {
                actions.append(createQuantityControls(row, option, index));
            }
            const addActionButton = (label, actionId, isMain) => {
                if (typeof label !== 'string' || label.length === 0) {
                    return;
                }
                const actionButton = document.createElement('button');
                actionButton.type = 'button';
                actionButton.className = 'option-action';
                if (isMain) {
                    actionButton.dataset.main = 'true';
                }
                actionButton.textContent = label;
                actionButton.addEventListener('click', (event) => {
                    event.stopPropagation();
                    const quantity = hasQuantity ? quantities[index] : undefined;
                    sendSelection(actionId || option.id, quantity);
                });
                actions.append(actionButton);
            };
            addActionButton(option.previewButtonLabel, option.previewButtonId, false);
            addActionButton(option.buttonLabel, option.buttonId, true);
            row.append(actions);
            if (option.previewable !== false) {
                row.addEventListener('click', () => sendSelection(option.id));
            }
        } else {
            row.addEventListener('click', () => sendSelection(option.id));
        }
        optionsElement.append(row);
        updateOptionState(row, option, index);
    });
}

function createQuantityControls(row, option, index) {
    const controls = document.createElement('span');
    controls.className = 'option-quantity-controls';
    controls.addEventListener('click', (event) => event.stopPropagation());

    const decrease = document.createElement('button');
    decrease.type = 'button';
    decrease.className = 'option-step';
    decrease.dataset.step = '-1';
    decrease.textContent = '−';
    decrease.setAttribute('aria-label', 'ลดจำนวน');

    const input = document.createElement('input');
    input.className = 'option-quantity';
    input.type = 'number';
    input.min = '1';
    input.max = String(Math.max(getMaxQuantity(option), 1));
    input.step = '1';
    input.inputMode = 'numeric';
    input.value = String(quantities[index] || 1);
    input.setAttribute('aria-label', `จำนวน ${option.label}`);
    input.addEventListener('input', () => {
        quantities[index] = input.value === '' ? 0 : Number(input.value);
        updateOptionState(row, option, index);
    });

    const increase = document.createElement('button');
    increase.type = 'button';
    increase.className = 'option-step';
    increase.dataset.step = '1';
    increase.textContent = '+';
    increase.setAttribute('aria-label', 'เพิ่มจำนวน');

    for (const button of [decrease, increase]) {
        button.addEventListener('click', () => {
            const current = Number.isSafeInteger(quantities[index]) ? quantities[index] : 1;
            const next = current + Number(button.dataset.step);
            quantities[index] = Math.min(Math.max(next, 1), Math.max(getMaxQuantity(option), 1));
            input.value = String(quantities[index]);
            updateOptionState(row, option, index);
        });
    }

    controls.append(decrease, input, increase);
    return controls;
}

// Refreshes the total, step buttons, and whether the main action can be pressed.
function updateOptionState(row, option, index) {
    if (!Number.isFinite(option.unitPrice)) {
        return;
    }

    const quantity = quantities[index];
    const maxQuantity = getMaxQuantity(option);
    const totalPrice = quantity * option.unitPrice;
    const validQuantity = Number.isSafeInteger(quantity) && quantity >= 1 && quantity <= maxQuantity;
    const validTotal = Number.isFinite(totalPrice) && totalPrice <= Number.MAX_SAFE_INTEGER;

    const total = row.querySelector('.option-total');
    if (total) {
        total.classList.remove('invalid');
        if (!Number.isSafeInteger(quantity) || quantity < 1) {
            total.textContent = 'ใส่จำนวนเต็มมากกว่า 0';
            total.classList.add('invalid');
        } else if (quantity > maxQuantity) {
            // options may word these themselves, e.g. a sell menu
            total.textContent = maxQuantity > 0
                ? (typeof option.maxLabel === 'string' ? option.maxLabel.replace('%d', maxQuantity) : `ซื้อได้สูงสุด ${maxQuantity}`)
                : (typeof option.emptyLabel === 'string' ? option.emptyLabel : 'สินค้าหมด');
            total.classList.add('invalid');
        } else if (!validTotal) {
            total.textContent = 'ยอดรวมเกินขอบเขตที่รองรับ';
            total.classList.add('invalid');
        } else if (typeof option.totalLabel === 'string') {
            // fixed text instead of the price total ('' = hidden), e.g. a free withdraw menu
            total.textContent = option.totalLabel;
        } else {
            total.textContent = `รวม ${formatPrice(totalPrice, option.currencyLabel)}`;
        }
        // an option can pass an empty label to show nothing
        total.classList.toggle('hidden', (validQuantity && validTotal && quantity === 1) || total.textContent === '');
    }

    const [decrease, increase] = row.querySelectorAll('.option-step');
    if (decrease && increase) {
        decrease.disabled = !Number.isSafeInteger(quantity) || quantity <= 1;
        increase.disabled = Number.isSafeInteger(quantity) && quantity >= maxQuantity;
    }

    const mainAction = row.querySelector('.option-action[data-main]');
    if (mainAction) {
        const affordable = !Number.isFinite(menuBalance) || totalPrice <= menuBalance;
        mainAction.disabled = !validQuantity || !validTotal || !affordable;
    }
}

function updateSelection() {
    [...optionsElement.children].forEach((button, index) => {
        const selected = index === selectedIndex;
        button.classList.toggle('selected', selected);
        button.setAttribute('aria-selected', selected ? 'true' : 'false');
    });
    optionsElement.children[selectedIndex]?.scrollIntoView({ block: 'nearest' });
}

// Fills the optional header pieces; menus that do not send them keep a plain title.
function renderHeader(message) {
    titleElement.textContent = message.title || '';
    // wide menus leave room for a second action button per row
    menuElement.classList.toggle('menu-wide', message.wide === true);
    menuElement.classList.toggle('menu-forge', message.theme === 'forge');

    const eyebrow = typeof message.eyebrow === 'string' ? message.eyebrow : '';
    eyebrowElement.textContent = eyebrow;
    eyebrowElement.classList.toggle('hidden', eyebrow === '');

    const balance = message.balance;
    menuBalance = balance && Number.isFinite(balance.amount) ? balance.amount : undefined;
    balanceElement.replaceChildren();
    if (Number.isFinite(menuBalance)) {
        const amount = document.createElement('b');
        amount.textContent = formatPrice(menuBalance, balance.currencyLabel);
        balanceElement.append(
            typeof balance.label === 'string' ? balance.label : 'เงินของคุณ',
            amount
        );
    }
    balanceElement.classList.toggle('hidden', !Number.isFinite(menuBalance));

    // Menus that list their own cancel option do not need the footer close button.
    menuFooter.classList.toggle('hidden', options.some((option) => option.id === 'cancel'));
}

function openMenu(message) {
    stopWeaponDrag();
    targeting = false;
    targetLayer.classList.add('hidden');
    options = Array.isArray(message.options) ? message.options : [];
    quantities = options.map((option) => (
        Number.isSafeInteger(option.quantity) && option.quantity > 0
            ? option.quantity
            : 1
    ));
    selectedIndex = 0;
    renderHeader(message);
    weaponDragEnabled = message.dragSurface === true;
    weaponDragSurface.classList.toggle('hidden', !weaponDragEnabled);
    menuOpen = true;
    menuElement.classList.remove('hidden');
    renderOptions();
}

function updateMenu(message) {
    if (!menuOpen || !Array.isArray(message.options)) {
        return;
    }

    const selectedId = options[selectedIndex]?.id;
    const previousQuantities = new Map(options.map((option, index) => (
        [option.id, quantities[index]]
    )));
    options = message.options;
    quantities = options.map((option) => (
        Number.isSafeInteger(option.quantity) && option.quantity > 0
            ? option.quantity
            : previousQuantities.get(option.id) || 1
    ));
    const updatedSelectedIndex = options.findIndex((option) => option.id === selectedId);
    selectedIndex = updatedSelectedIndex >= 0
        ? updatedSelectedIndex
        : Math.min(selectedIndex, options.length - 1);
    renderHeader(message);
    const dragSurfaceEnabled = message.dragSurface === true;
    if (!dragSurfaceEnabled) {
        stopWeaponDrag();
    }
    weaponDragEnabled = dragSurfaceEnabled;
    weaponDragSurface.classList.toggle('hidden', !weaponDragEnabled);
    renderOptions();
}

function closeMenu() {
    menuOpen = false;
    stopWeaponDrag();
    weaponDragEnabled = false;
    weaponDragSurface.classList.add('hidden');
    menuElement.classList.add('hidden');
}

// Announcements (b_menu:announce): one at a time, the next ones wait in a short queue.
const announceElement = document.getElementById('announce');
const announceTitle = document.getElementById('announce-title');
const announceLabel = document.getElementById('announce-label');
const announceText = document.getElementById('announce-text');
const announceFrom = document.getElementById('announce-from');
const announceBar = document.getElementById('announce-bar');
const announceQueue = [];
const announceQueueLimit = 5;
let announceShowing = false;

function showNextAnnouncement() {
    const next = announceQueue.shift();
    if (!next) {
        announceShowing = false;
        announceElement.classList.add('hidden');
        return;
    }

    announceShowing = true;
    announceTitle.textContent = next.title;
    announceTitle.classList.toggle('hidden', next.title === '');
    announceLabel.textContent = next.label;
    announceLabel.classList.toggle('hidden', next.label === '');
    announceText.textContent = next.text;
    announceFrom.textContent = next.from;
    announceFrom.classList.toggle('hidden', next.from === '');
    announceElement.style.setProperty('--duration', `${next.duration}ms`);
    // restart the enter and progress animations
    announceElement.classList.remove('leaving');
    announceElement.classList.add('hidden');
    void announceElement.offsetWidth;
    announceElement.classList.remove('hidden');
    // a pill for one line, a rounded box when the text wraps
    announceElement.classList.remove('multiline');
    announceElement.classList.toggle('multiline', announceText.parentElement.offsetHeight > 30 || !announceFrom.classList.contains('hidden'));
    announceBar.style.animation = 'none';
    void announceBar.offsetWidth;
    announceBar.style.animation = '';

    window.setTimeout(() => {
        announceElement.classList.add('leaving');
        window.setTimeout(showNextAnnouncement, 220);
    }, next.duration);
}

function queueAnnouncement(message) {
    if (typeof message.text !== 'string' || message.text.trim() === '') {
        return;
    }
    if (announceQueue.length >= announceQueueLimit) {
        announceQueue.shift();
    }
    announceQueue.push({
        text: message.text,
        title: typeof message.title === 'string' ? message.title : '', // empty = no title line
        label: typeof message.label === 'string' ? message.label : 'ประกาศ', // in front of the text, '' = none
        from: typeof message.from === 'string' ? message.from : '',
        duration: Math.max(3000, Math.min(60000, Number(message.duration) || 10000)),
    });
    if (!announceShowing) {
        showNextAnnouncement();
    }
}

window.addEventListener('message', (event) => {
    const message = event.data;
    if (!message || typeof message.action !== 'string') {
        return;
    }

    if (message.action === 'announce') {
        queueAnnouncement(message);
    } else if (message.action === 'open') {
        openMenu(message);
    } else if (message.action === 'update') {
        updateMenu(message);
    } else if (message.action === 'close') {
        closeMenu();
    } else if (message.action === 'targeting') {
        targeting = message.enabled === true;
        targetLayer.classList.toggle('hidden', !targeting);
        targetLabel.classList.add('hidden');
        if (targeting) {
            sendTargetHover(mouseX, mouseY);
        }
    } else if (message.action === 'targetLabel') {
        const visible = targeting && message.visible === true
            && Number.isFinite(message.x) && Number.isFinite(message.y);
        targetLabel.classList.toggle('hidden', !visible);
        if (visible) {
            targetLabel.style.left = `${message.x}px`;
            targetLabel.style.top = `${message.y}px`;
            targetLabel.textContent = typeof message.label === 'string' ? message.label : 'NPC';
        }
    } else if (message.action === 'npcDialogue') {
        const visible = message.visible === true
            && typeof message.text === 'string'
            && Number.isFinite(message.x) && Number.isFinite(message.y);
        npcDialogue.classList.toggle('hidden', !visible);
        npcDialogueActions.classList.toggle(
            'hidden',
            !visible || message.choices !== true
        );
        if (visible) {
            npcDialogueText.textContent = message.text;
            npcDialogue.classList.toggle('npc-dialogue--small', message.size === 'small');
            npcDialogue.style.left = `${message.x * window.innerWidth}px`;
            npcDialogue.style.top = `${message.y * window.innerHeight}px`;
        }
    } else if (message.action === 'npcDialogueChoices') {
        npcDialogueActions.classList.toggle(
            'hidden',
            message.visible !== true || npcDialogue.classList.contains('hidden')
        );
    }
});

menuCloseButton.addEventListener('click', () => sendSelection('cancel'));

npcDialogueActions.addEventListener('click', (event) => {
    const button = event.target.closest('[data-dialogue-choice]');
    if (button) {
        sendDialogueChoice(button.dataset.dialogueChoice);
    }
});

targetLayer.addEventListener('mousedown', (event) => {
    if (event.button !== 0 || !targeting) {
        return;
    }

    event.preventDefault();
    event.stopPropagation();
    mouseX = event.clientX;
    mouseY = event.clientY;
    sendTargetClick();
});

targetLayer.addEventListener('mousemove', (event) => {
    mouseX = event.clientX;
    mouseY = event.clientY;
    sendTargetHover(mouseX, mouseY);
});

weaponDragSurface.addEventListener('pointerdown', (event) => {
    if (!weaponDragEnabled || event.button !== 0) {
        return;
    }

    event.preventDefault();
    weaponDragSurface.setPointerCapture(event.pointerId);
    weaponDragging = true;
    weaponDragLastX = event.clientX;
    weaponDragLastY = event.clientY;
    weaponDragSurface.classList.add('dragging');
    sendWeaponDrag('start', event.clientX, event.clientY);
});

weaponDragSurface.addEventListener('pointermove', (event) => {
    if (!weaponDragging) {
        return;
    }

    const deltaX = event.clientX - weaponDragLastX;
    const deltaY = event.clientY - weaponDragLastY;
    weaponDragLastX = event.clientX;
    weaponDragLastY = event.clientY;
    sendWeaponDrag('move', event.clientX, event.clientY, deltaX, deltaY);
});

weaponDragSurface.addEventListener('pointerup', (event) => {
    if (!weaponDragging || event.button !== 0) {
        return;
    }

    stopWeaponDrag(event.clientX, event.clientY);
});

weaponDragSurface.addEventListener('pointercancel', () => stopWeaponDrag());
window.addEventListener('blur', () => stopWeaponDrag());

window.setInterval(() => {
    if (targeting) {
        sendTargetHover(mouseX, mouseY);
    }
}, 100);

window.addEventListener('keydown', (event) => {
    if (!npcDialogue.classList.contains('hidden')
        && !npcDialogueActions.classList.contains('hidden')
        && event.key === 'Escape') {
        event.preventDefault();
        sendDialogueChoice('no');
        return;
    }

    if (!menuOpen) {
        return;
    }

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        const direction = event.key === 'ArrowUp' ? -1 : 1;
        selectedIndex = (selectedIndex + direction + options.length) % options.length;
        updateSelection();
    } else if (event.key === 'Enter' && options[selectedIndex]) {
        event.preventDefault();
        sendSelection(
            options[selectedIndex].id,
            Number.isFinite(options[selectedIndex].unitPrice)
                ? quantities[selectedIndex]
                : undefined
        );
    } else if (event.key === 'Escape') {
        event.preventDefault();
        sendSelection('cancel');
    }
});

if (typeof GetParentResourceName === 'function') {
    fetch(`https://${GetParentResourceName()}/ready`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify({}),
    }).catch((error) => console.error('[b_menu] Failed to signal NUI readiness:', error));
}
