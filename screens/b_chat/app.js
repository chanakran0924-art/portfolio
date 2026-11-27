const messages = document.querySelector('#messages');
const composer = document.querySelector('#composer');
const input = document.querySelector('#message-input');
const commandButtons = document.querySelector('.command-buttons');
const anonymousToggle = document.querySelector('#anonymous-toggle');
const rangeSelector = document.querySelector('.range-selector');
const quickPhraseSlots = document.querySelector('#quick-phrase-slots');
const quickPhraseEditor = document.querySelector('#quick-phrase-editor');
const quickPhraseInput = document.querySelector('#quick-phrase-input');
const quickPhraseError = document.querySelector('#quick-phrase-error');
const composerError = document.querySelector('#composer-error');
const overheadLayer = document.querySelector('#overhead-layer');
const chatElement = document.querySelector('.chat');
const previewMode = window.location.protocol === 'file:';
const overheadElements = new Map();
const allowedDistances = [1, 5, 10, 15, 30];
const phrasePageButtons = document.querySelectorAll('[data-phrase-page]');
let activePhrasePage = 0;
let editingPhraseSlot = null;
let quickPhrases = Array.from({ length: 3 }, () => Array(5).fill(''));
let anonymousMode = false;
let chatPreviewTimeout = null;
const historyMaxAgeMs = 5 * 60 * 1000;
const historyFadeDurationMs = 12 * 1000;
// แถวประวัติสูงสุด (ที่คนเยอะข้อความเข้าถี่ ไม่ให้ DOM บวมจนหน่วง)
const historyMaxRows = 100;
const sentHistory = [];
let historyIndex = null;
let historyDraft = '';
const previewMessages = [
    { author: 'Arthur Morgan', text: 'ยกมือทักทาย', type: 'me', time: '10:42' },
    { author: 'S. Adler', text: 'มีรอยเท้าอยู่บนพื้น', type: 'do', time: '10:43' },
    { author: 'Arthur Morgan', text: 'YES', type: 'roll', time: '10:44' }
];

function addMessage(message) {
    const row = document.createElement('article');
    row.className = 'message';

    const body = document.createElement('div');
    const author = document.createElement('p');
    author.className = 'message__author';
    author.textContent = message.author || 'Unknown';

    const text = document.createElement('p');
    text.className = 'message__text';
    if (message.type) {
        const label = document.createElement('span');
        label.className = `message__label message__label--${message.type}`;
        label.textContent = message.type.toUpperCase();
        text.append(label, document.createTextNode(' '));
    }
    text.append(document.createTextNode(message.text || ''));

    const time = document.createElement('time');
    time.className = 'message__time';
    time.textContent = message.time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    body.append(author, text);
    row.append(body, time);
    row.dataset.expiresAt = String(Date.now() + historyMaxAgeMs);
    messages.append(row);
    while (messages.childElementCount > historyMaxRows) {
        messages.firstElementChild.remove();
    }
    messages.scrollTop = messages.scrollHeight;
    if (!document.body.classList.contains('chat-open')) {
        showChatPreview();
    }
}

function clearPreviewTimer() {
    if (chatPreviewTimeout !== null) {
        clearTimeout(chatPreviewTimeout);
        chatPreviewTimeout = null;
    }
}

function resetHistoryNavigation() {
    historyIndex = null;
    historyDraft = '';
}

function fillInput(text) {
    input.value = text;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
}

function showChatPreview() {
    clearPreviewTimer();

    if (messages.childElementCount === 0) {
        chatElement.classList.remove('chat-preview-visible');
        return;
    }

    chatElement.classList.add('chat-preview-visible');
    chatPreviewTimeout = setTimeout(() => {
        chatElement.classList.remove('chat-preview-visible');
        chatPreviewTimeout = null;
    }, 10_000);
}

// แถวเรียงตามเวลา: ไล่จากอันเก่าสุด เจออันที่ยังไม่หมดอายุก็หยุด
setInterval(() => {
    const now = Date.now();
    for (let row = messages.firstElementChild; row; row = row.nextElementSibling) {
        if (row.classList.contains('message--expiring')) {
            continue;
        }
        if (now < Number(row.dataset.expiresAt)) {
            break;
        }
        row.classList.add('message--expiring');
        setTimeout(() => row.remove(), historyFadeDurationMs);
    }
}, 1000);

function postNui(eventName, payload) {
    if (previewMode) {
        return Promise.resolve();
    }

    return fetch(`https://${GetParentResourceName()}/${eventName}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(payload)
    });
}

function setSelectedDistance(distance) {
    for (const button of rangeSelector.querySelectorAll('button[data-distance]')) {
        button.setAttribute('aria-pressed', String(Number(button.dataset.distance) === distance));
    }
}

function setAnonymousMode(enabled) {
    anonymousMode = Boolean(enabled);
    anonymousToggle.setAttribute('aria-pressed', String(anonymousMode));
    anonymousToggle.textContent = `บุคคลปริศนา: ${anonymousMode ? 'เปิด' : 'ปิด'}`;
}

function saveOverheadDistance(distance) {
    if (!allowedDistances.includes(distance)) {
        return;
    }

    setSelectedDistance(distance);
    if (previewMode) {
        localStorage.setItem('b_chat:overheadDistance', String(distance));
    } else {
        postNui('setOverheadDistance', { distance });
    }
}

function renderQuickPhrases() {
    quickPhraseSlots.replaceChildren();
    quickPhrases[activePhrasePage].forEach((phrase, slotIndex) => {
        const slot = document.createElement('div');
        slot.className = phrase ? 'quick-phrase-slot' : 'quick-phrase-slot quick-phrase-slot--empty';

        const useButton = document.createElement('button');
        useButton.type = 'button';
        useButton.className = 'quick-phrase-slot__use';
        useButton.dataset.usePhrase = String(slotIndex);
        useButton.title = phrase || `Save a phrase in slot ${slotIndex + 1}`;

        const number = document.createElement('strong');
        number.textContent = String(slotIndex + 1);
        useButton.append(number, document.createTextNode(phrase || 'Empty'));

        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.className = 'quick-phrase-slot__edit';
        editButton.dataset.editPhrase = String(slotIndex);
        editButton.setAttribute('aria-label', `Edit phrase ${slotIndex + 1}`);
        editButton.textContent = '+';

        slot.append(useButton, editButton);
        quickPhraseSlots.append(slot);
    });
}

function setQuickPhrases(phrases) {
    if (!Array.isArray(phrases) || phrases.length !== 3
        || phrases.some(page => !Array.isArray(page) || page.length !== 5
            || page.some(phrase => typeof phrase !== 'string'))) {
        return false;
    }
    quickPhrases = phrases.map(page => page.map(phrase => phrase.slice(0, 180)));
    renderQuickPhrases();
    return true;
}

function setPhrasePage(pageIndex) {
    if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= 3) {
        return;
    }
    activePhrasePage = pageIndex;
    phrasePageButtons.forEach((button) => {
        button.setAttribute('aria-pressed', String(Number(button.dataset.phrasePage) === pageIndex));
    });
    renderQuickPhrases();
}

function updateOverheadMessages(items) {
    const visibleIds = new Set();

    for (const item of items) {
        const id = String(item.id);
        visibleIds.add(id);

        // id หนึ่ง = ข้อความเดียว ป้ายกับข้อความตั้งครั้งเดียวตอนสร้าง
        let element = overheadElements.get(id);
        if (!element) {
            element = document.createElement('div');
            element.className = 'overhead-message';
            element.lang = 'th';
            const label = document.createElement('span');
            label.className = `overhead-message__label overhead-message__label--${item.type}`;
            label.textContent = item.type.toUpperCase();
            const text = document.createElement('span');
            text.className = 'overhead-message__text';
            text.textContent = item.text;
            element.append(label, document.createTextNode(' '), text);
            overheadLayer.append(element);
            overheadElements.set(id, element);
        }

        // ขยับด้วย transform อย่างเดียว (ไม่แตะ left/top ไม่ต้องคำนวณ layout ใหม่ทุกเฟรม)
        const x = Math.round(item.x * window.innerWidth);
        const y = Math.round(item.y * window.innerHeight);
        const transform = `translate(${x}px, ${y}px) translate(-50%, calc(-100% - ${item.stackOffset * 1.45}em))`;
        const opacity = item.opacity.toFixed(2);
        if (element.style.transform !== transform) {
            element.style.transform = transform;
        }
        if (element.style.opacity !== opacity) {
            element.style.opacity = opacity;
        }
    }

    for (const [id, element] of overheadElements) {
        if (!visibleIds.has(id)) {
            element.remove();
            overheadElements.delete(id);
        }
    }
}

commandButtons.addEventListener('click', (event) => {
    const anonymousButton = event.target.closest('#anonymous-toggle');
    if (anonymousButton) {
        const enabled = !anonymousMode;
        if (previewMode) {
            setAnonymousMode(enabled);
        } else {
            postNui('setAnonymousMode', { enabled });
        }
        return;
    }

    const button = event.target.closest('button[data-command]');
    if (!button) {
        return;
    }

    fillInput(button.dataset.command);
});

rangeSelector.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-distance]');
    if (button) {
        saveOverheadDistance(Number(button.dataset.distance));
    }
});

document.querySelector('.quick-phrases__pages').addEventListener('click', (event) => {
    const button = event.target.closest('[data-phrase-page]');
    if (button) {
        setPhrasePage(Number(button.dataset.phrasePage));
    }
});

// ช่องว่าง / ปุ่ม + : เปิดหน้าแก้ ใส่ข้อความเดิมของช่อง (ถ้าไม่มี ใช้ที่พิมพ์ค้างไว้)
function openPhraseEditor(slot) {
    editingPhraseSlot = slot;
    quickPhraseInput.value = quickPhrases[activePhrasePage][slot] || input.value.trim();
    quickPhraseError.textContent = '';
    quickPhraseEditor.hidden = false;
    quickPhraseInput.focus();
}

quickPhraseSlots.addEventListener('click', (event) => {
    const useButton = event.target.closest('[data-use-phrase]');
    if (useButton) {
        const slot = Number(useButton.dataset.usePhrase);
        const phrase = quickPhrases[activePhrasePage][slot];
        if (phrase) {
            fillInput(phrase);
        } else {
            openPhraseEditor(slot);
        }
        return;
    }

    const editButton = event.target.closest('[data-edit-phrase]');
    if (editButton) {
        openPhraseEditor(Number(editButton.dataset.editPhrase));
    }
});

function closeQuickPhraseEditor() {
    quickPhraseEditor.hidden = true;
    editingPhraseSlot = null;
}

document.querySelector('#cancel-quick-phrase').addEventListener('click', closeQuickPhraseEditor);

quickPhraseInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
        event.preventDefault();
        document.querySelector('#save-quick-phrase').click();
    }
});

input.addEventListener('input', () => {
    composerError.textContent = '';
});

document.querySelector('#save-quick-phrase').addEventListener('click', async () => {
    if (editingPhraseSlot === null) {
        return;
    }

    const updatedPhrases = quickPhrases.map(page => [...page]);
    updatedPhrases[activePhrasePage][editingPhraseSlot] = quickPhraseInput.value.trim();

    try {
        if (previewMode) {
            localStorage.setItem('b_chat:quickPhrases', JSON.stringify(updatedPhrases));
        } else {
            const response = await postNui('saveQuickPhrases', { phrases: updatedPhrases });
            const result = await response.json();
            if (!result.ok) {
                throw new Error(result.error || 'Could not save quick phrase.');
            }
        }

        setQuickPhrases(updatedPhrases);
        closeQuickPhraseEditor();
        quickPhraseError.textContent = '';
    } catch (error) {
        quickPhraseError.textContent = error.message;
    }
});

composer.addEventListener('submit', (event) => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message) {
        input.focus();
        return;
    }

    if (!message.startsWith('/')) {
        composerError.textContent = 'ขึ้นต้นด้วย /me /do /ooc หรือ /roll';
        input.focus();
        return;
    }
    composerError.textContent = '';

    if (/^\/(?:me|do|ooc|roll)(?:\s|$)/i.test(message)) {
        sentHistory.push(message);
        resetHistoryNavigation();
    }

    if (previewMode) {
        const roleplayMatch = message.match(/^\/(me|do|ooc)\s+(.+)$/i);
        if (roleplayMatch) {
            addMessage({
                author: 'You',
                text: roleplayMatch[2],
                type: roleplayMatch[1].toLowerCase()
            });
        } else if (/^\/roll$/i.test(message)) {
            addMessage({
                author: 'You',
                text: Math.random() < 0.5 ? 'YES' : 'NO',
                type: 'roll'
            });
        }
    } else {
        postNui('sendMessage', { message });
    }

    input.value = '';
    input.blur();
});

input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowUp') {
        if (sentHistory.length === 0) {
            return;
        }

        event.preventDefault();
        if (historyIndex === null) {
            historyDraft = input.value;
            historyIndex = sentHistory.length - 1;
        } else {
            historyIndex = Math.max(0, historyIndex - 1);
        }
        input.value = sentHistory[historyIndex];
    } else if (event.key === 'ArrowDown' && historyIndex !== null) {
        event.preventDefault();
        if (historyIndex < sentHistory.length - 1) {
            historyIndex += 1;
            input.value = sentHistory[historyIndex];
        } else {
            historyIndex = null;
            input.value = historyDraft;
        }
    }
});

window.addEventListener('message', (event) => {
    const data = event.data || {};
    if (data.action === 'nearbyMessage' && data.message) {
        addMessage(data.message);
    } else if (data.action === 'overhead' && Array.isArray(data.messages)) {
        updateOverheadMessages(data.messages);
    } else if (data.action === 'open') {
        clearPreviewTimer();
        chatElement.classList.remove('chat-preview-visible');
        resetHistoryNavigation();
        closeQuickPhraseEditor();
        composerError.textContent = '';
        if (data.quickPhrases) {
            setQuickPhrases(data.quickPhrases);
        }
        setAnonymousMode(data.anonymousMode);
        if (allowedDistances.includes(Number(data.overheadDistance))) {
            setSelectedDistance(Number(data.overheadDistance));
        }
        document.body.classList.add('chat-open');
        input.focus();
    } else if (data.action === 'overheadDistance') {
        setSelectedDistance(Number(data.distance));
    } else if (data.action === 'quickPhrases') {
        setQuickPhrases(data.quickPhrases);
    } else if (data.action === 'anonymousMode') {
        setAnonymousMode(data.enabled);
    } else if (data.action === 'close') {
        resetHistoryNavigation();
        document.body.classList.remove('chat-open');
        input.blur();
        showChatPreview();
    }
});

document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
        event.preventDefault();
        // First ESC only closes the phrase editor.
        if (!quickPhraseEditor.hidden) {
            closeQuickPhraseEditor();
            input.focus();
            return;
        }
        postNui('close', {});
    }
});

if (previewMode) {
    const savedDistance = Number(localStorage.getItem('b_chat:overheadDistance'));
    setSelectedDistance(allowedDistances.includes(savedDistance) ? savedDistance : 15);
    const savedPhrases = localStorage.getItem('b_chat:quickPhrases');
    if (savedPhrases) {
        try {
            if (!setQuickPhrases(JSON.parse(savedPhrases))) {
                throw new Error('Saved quick phrase data is invalid.');
            }
        } catch (error) {
            quickPhraseError.textContent = error.message;
            renderQuickPhrases();
        }
    } else {
        renderQuickPhrases();
    }
    previewMessages.forEach(addMessage);
} else {
    renderQuickPhrases();
    document.body.classList.add('game');
}
