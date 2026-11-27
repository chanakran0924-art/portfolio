const resourceName = typeof GetParentResourceName === 'function' ? GetParentResourceName() : null;

const bodyEl = document.getElementById('terms-body');
const agreeBox = document.getElementById('agree');
const agreeRow = document.getElementById('agree-row');
const acceptBtn = document.getElementById('accept');
const declineBtn = document.getElementById('decline');
const closeBtn = document.getElementById('close');
const scrollHint = document.getElementById('scroll-hint');
const errorEl = document.getElementById('error');
const footerAccept = document.getElementById('footer-accept');
const footerReadonly = document.getElementById('footer-readonly');

let required = false;
let declineArmed = false;
let declineTimer;

function postNui(endpoint, payload = {}) {
    if (!resourceName) return Promise.resolve(null);
    return fetch(`https://${resourceName}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(payload)
    }).then((response) => response.json());
}

function addText(parent, tag, text, className) {
    const el = document.createElement(tag);
    el.textContent = text;
    if (className) el.className = className;
    parent.appendChild(el);
    return el;
}

function renderTerms(version) {
    const data = window.TermsData || { sections: [] };
    document.getElementById('terms-title').textContent = data.title || 'ข้อตกลงการใช้บริการ';
    document.getElementById('terms-server').textContent = data.server || '';
    document.getElementById('terms-version').textContent =
        `ฉบับที่ ${version}${data.effective ? ` · มีผล ${data.effective}` : ''}`;

    bodyEl.replaceChildren();
    const intro = document.createElement('div');
    intro.className = 'intro';
    (data.intro || []).forEach((line) => addText(intro, 'p', line));
    bodyEl.appendChild(intro);

    data.sections.forEach((section, sectionIndex) => {
        const number = sectionIndex + 1;
        const block = document.createElement('section');
        block.className = 'section';

        const heading = document.createElement('h2');
        addText(heading, 'span', String(number), 'section-number');
        heading.appendChild(document.createTextNode(section.title));
        block.appendChild(heading);

        const list = document.createElement('ol');
        list.className = 'clauses';
        (section.clauses || []).forEach((clause, clauseIndex) => {
            const item = document.createElement('li');
            addText(item, 'span', `${number}.${clauseIndex + 1}`, 'clause-number');
            item.appendChild(document.createTextNode(clause));
            list.appendChild(item);
        });
        block.appendChild(list);
        bodyEl.appendChild(block);
    });

    addText(bodyEl, 'p', '— จบข้อตกลง —', 'end-mark');
}

function setAgreeUnlocked(unlocked) {
    agreeBox.disabled = !unlocked;
    agreeRow.classList.toggle('locked', !unlocked);
    scrollHint.hidden = unlocked;
}

function checkScrolledToEnd() {
    if (!agreeBox.disabled) return;
    if (bodyEl.scrollTop + bodyEl.clientHeight >= bodyEl.scrollHeight - 24) {
        setAgreeUnlocked(true);
    }
}

function resetDecline() {
    declineArmed = false;
    window.clearTimeout(declineTimer);
    declineBtn.classList.remove('confirming');
    declineBtn.textContent = 'ไม่ยอมรับ';
}

function open(data) {
    required = data.required === true;
    renderTerms(data.version || 1);
    footerAccept.hidden = !required;
    footerReadonly.hidden = required;

    agreeBox.checked = false;
    acceptBtn.disabled = true;
    acceptBtn.textContent = 'ยืนยัน';
    errorEl.hidden = true;
    resetDecline();
    setAgreeUnlocked(false);

    document.body.classList.add('visible');
    bodyEl.scrollTop = 0;
    bodyEl.focus();
    // Short terms that fit without scrolling unlock immediately.
    window.requestAnimationFrame(checkScrolledToEnd);
}

function close() {
    document.body.classList.remove('visible');
}

bodyEl.addEventListener('scroll', checkScrolledToEnd);

agreeBox.addEventListener('change', () => {
    acceptBtn.disabled = !agreeBox.checked;
});

acceptBtn.addEventListener('click', () => {
    if (!agreeBox.checked) return;
    acceptBtn.disabled = true;
    acceptBtn.textContent = 'กำลังบันทึก...';
    errorEl.hidden = true;
    postNui('accept').catch(() => {
        acceptBtn.disabled = false;
        acceptBtn.textContent = 'ยืนยัน';
    });
    if (!resourceName) close();
});

// Declining kicks the player, so it needs a second click within 4 seconds.
declineBtn.addEventListener('click', () => {
    if (!declineArmed) {
        declineArmed = true;
        declineBtn.classList.add('confirming');
        declineBtn.textContent = 'กดอีกครั้งเพื่อออก';
        declineTimer = window.setTimeout(resetDecline, 4000);
        return;
    }
    resetDecline();
    postNui('decline');
});

closeBtn.addEventListener('click', () => {
    postNui('close');
    close();
});

document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !required && document.body.classList.contains('visible')) {
        postNui('close');
        close();
    }
});

window.addEventListener('message', (event) => {
    const data = event.data || {};
    if (data.action === 'open') open(data);
    if (data.action === 'close') close();
    if (data.action === 'saveFailed') {
        errorEl.textContent = data.message || 'บันทึกไม่สำเร็จ';
        errorEl.hidden = false;
        acceptBtn.disabled = !agreeBox.checked;
        acceptBtn.textContent = 'ยืนยัน';
    }
});

// Browser preview: open web/index.html directly.
if (!resourceName) {
    open({ required: true, version: 1 });
}
