const sectionList = document.getElementById('section-list');
const pageContent = document.getElementById('page-content');
const pageNumber = document.getElementById('page-number');
const bookTitle = document.getElementById('book-title');
const coverTitle = document.getElementById('cover-title');
const book = document.getElementById('book');
const closeButton = document.getElementById('close');
const resourceName = typeof GetParentResourceName === 'function' ? GetParentResourceName() : null;

// Same image source b_shop uses for its product pictures.
const ITEM_IMAGE_PATH = 'https://cfx-nui-vorp_inventory/html/img/items/';

// Line icons (24x24, stroked). Referenced by name from book-data.js `icon` fields.
const ICONS = {
    book: '<path d="M4 5c3-1 6-1 8 1v14c-2-2-5-2-8-1z"/><path d="M20 5c-3-1-6-1-8 1v14c2-2 5-2 8-1z"/>',
    compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5h6v2M3 12.5h18"/>',
    scale: '<path d="M12 4v16M7 20h10M5 7h14"/><path d="M5 7l-3 6c1.5 1.5 4.5 1.5 6 0zM19 7l-3 6c1.5 1.5 4.5 1.5 6 0z"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .9-1 1.7"/><path d="M12 17h.01"/>',
    fish: '<path d="M3 12c2.5-4 6.5-5.5 10-5.5 2.5 0 4.2 1.6 5 3.5l3-2.5v9l-3-2.5c-.8 1.9-2.5 3.5-5 3.5-3.5 0-7.5-1.5-10-5.5z"/><path d="M8 11.5h.01"/>',
    axe: '<path d="M4 20L15 9"/><path d="M12.5 6.5l3-3 5 5-3 3c-2.4 0-5-2.6-5-5z"/>',
    pickaxe: '<path d="M13.5 10.5L5 19"/><path d="M4 9.5C8.6 4.8 15 4 20 6.8l-2.2 2.1C14 7 9.5 7.6 6.2 11.2z"/>',
    barn: '<path d="M3 10l9-6 9 6v10H3z"/><path d="M9 20v-6h6v6M9 14l6 6M15 14l-6 6"/>',
    sprout: '<path d="M12 20v-8"/><path d="M12 12c0-4-3-6-7-6 0 4 3 6 7 6z"/><path d="M12 14c0-3 2.5-5 6-5 0 3-2.5 5-6 5z"/>',
    apple: '<path d="M12 7.5c-2-1.5-6-1.5-7.5 2-1.5 3.5 0 9 3 10.5 1.5.7 3 .2 4.5-.5 1.5.7 3 1.2 4.5.5 3-1.5 4.5-7 3-10.5-1.5-3.5-5.5-3.5-7.5-2z"/><path d="M12 7.5c0-2 1-3.5 3-4.5"/>',
    mask: '<path d="M3 9.5c3-2.5 15-2.5 18 0v1.5c-1 5-4.5 8-9 8s-8-3-9-8z"/><path d="M7.5 12h3M13.5 12h3"/>',
    train: '<rect x="5" y="3" width="14" height="13" rx="3"/><path d="M5 10h14M8.5 13h.01M15.5 13h.01M8 16l-2 4M16 16l2 4"/>',
    bank: '<path d="M3 9l9-5 9 5z"/><path d="M5 9v9M9.5 9v9M14.5 9v9M19 9v9M3 20.5h18"/>',
    paw: '<circle cx="6" cy="10" r="1.8"/><circle cx="10" cy="6" r="1.8"/><circle cx="14" cy="6" r="1.8"/><circle cx="18" cy="10" r="1.8"/><path d="M12 11c-3 0-5.5 4-5.5 6.5 0 1.7 1.4 2.5 3 2.5 1 0 1.6-.5 2.5-.5s1.5.5 2.5.5c1.6 0 3-.8 3-2.5C17.5 15 15 11 12 11z"/>',
    nodes: '<circle cx="12" cy="18" r="2.5"/><circle cx="5.5" cy="7" r="2.5"/><circle cx="12" cy="5" r="2.5"/><circle cx="18.5" cy="7" r="2.5"/><path d="M12 15.5V7.5M10.6 16 6.8 9.2M13.4 16l3.8-6.8"/>',
    fire: '<path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5 .3 1.6 1 2.6 2 3 0-3 .5-5.5.5-8z"/><path d="M5 21h14"/>',
    flask: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/><path d="M7.5 15h9"/>',
    doc: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
    cursor: '<path d="M5 3l14 7.5-6.2 1.7L10 19z"/><path d="M12.8 12.2L18 18"/>',
    pin: '<path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>',
    box: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>',
    horse: '<path d="M8 21v-4.5C5.5 15 4.5 12.5 5 10c.5-3 3-5.5 6.5-6l1-2 1.5 2.2c3 1 5 3.6 5.5 6.8l1.5 3.5-2.2 1-2.3-2.5H15l-1.5 3v5"/><path d="M13.5 7.5h.01"/>',
    wagon: '<path d="M3 8h14v6H3z"/><path d="M17 11h4M6 8V5M14 8V5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="13.5" cy="17.5" r="2.5"/>'
};

let sections = [];
let locations = {};
let pickerCounter = 0;
let openTimer;
let closeTimer;

function postNui(endpoint, payload = {}) {
    if (!resourceName) return Promise.resolve(null);
    return fetch(`https://${resourceName}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify(payload)
    }).then((response) => {
        if (!response.ok) throw new Error(`NUI request failed: ${endpoint} (${response.status})`);
        return response.json();
    });
}

// Returns an icon element, or a text glyph when the name is not a known icon.
function createIcon(name, className = '') {
    const span = document.createElement('span');
    span.className = `icon ${className}`.trim();
    span.setAttribute('aria-hidden', 'true');
    if (ICONS[name]) {
        span.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[name]}</svg>`;
    } else {
        span.textContent = name || '•';
    }
    return span;
}

// Screenshot with an optional highlight box: { src, caption, highlight: { x, y, w, h } } (percent of the image).
// If the image file is missing, the whole figure is removed so players never see a broken picture.
function addFigure(parent, figure) {
    if (!figure || !figure.src) return;

    const wrap = document.createElement('figure');
    wrap.className = 'shot';
    const frame = document.createElement('div');
    frame.className = 'shot-frame';

    const img = document.createElement('img');
    img.alt = figure.caption || '';
    img.src = figure.src;
    img.addEventListener('error', () => wrap.remove(), { once: true });
    frame.appendChild(img);

    const box = figure.highlight;
    if (box && [box.x, box.y, box.w, box.h].every((v) => typeof v === 'number')) {
        const mark = document.createElement('span');
        mark.className = box.round ? 'shot-highlight round' : 'shot-highlight';
        mark.style.left = `${box.x}%`;
        mark.style.top = `${box.y}%`;
        mark.style.width = `${box.w}%`;
        mark.style.height = `${box.h}%`;
        if (box.label) addText(mark, 'span', box.label).className = 'shot-label';
        frame.appendChild(mark);
    }

    wrap.appendChild(frame);
    if (figure.caption) addText(wrap, 'figcaption', figure.caption);
    parent.appendChild(wrap);
}

function addItemCards(parent, items) {
    if (!Array.isArray(items) || items.length === 0) return;

    const grid = document.createElement('div');
    grid.className = 'item-grid';
    items.forEach((entry) => {
        const card = document.createElement('div');
        card.className = 'item-card';

        const thumb = document.createElement('div');
        thumb.className = 'item-thumb';
        const showFallback = () => thumb.replaceChildren(createIcon('box'));
        if (entry.item && resourceName) {
            const img = document.createElement('img');
            img.alt = '';
            img.src = `${ITEM_IMAGE_PATH}${encodeURIComponent(entry.item)}.png`;
            img.addEventListener('error', showFallback, { once: true });
            thumb.appendChild(img);
        } else {
            showFallback();
        }
        card.appendChild(thumb);

        addText(card, 'span', entry.label || entry.item || '').className = 'item-name';
        if (entry.note) addText(card, 'span', entry.note).className = 'item-note';
        grid.appendChild(card);
    });
    parent.appendChild(grid);
}

function addText(parent, tagName, text) {
    const element = document.createElement(tagName);
    element.textContent = text;
    parent.appendChild(element);
    return element;
}

function hasCoords(location) {
    const coords = location && location.coords;
    return Boolean(coords && Number.isFinite(coords.x) && Number.isFinite(coords.y));
}

function createStatus() {
    const status = document.createElement('p');
    status.className = 'store-waypoint-status';
    status.setAttribute('aria-live', 'polite');
    status.hidden = true;
    return status;
}

function closeAllPickers() {
    pageContent.querySelectorAll('.store-picker').forEach((menu) => {
        menu.hidden = true;
    });
    pageContent.querySelectorAll('.inline-action[aria-haspopup]').forEach((action) => {
        action.setAttribute('aria-expanded', 'false');
    });
}

function requestWaypoint(locationType, location, showStatus, onSuccess) {
    if (!hasCoords(location)) {
        showStatus(`ยังไม่ได้ตั้งพิกัดของ ${location.label}`);
        return;
    }
    if (!resourceName) {
        showStatus('การปักหมุดใช้ได้ในเกมเท่านั้น');
        return;
    }

    showStatus(`กำลังปักหมุดไปที่ ${location.label}...`);
    postNui('setWaypoint', { locationType, locationId: location.id })
        .then((result) => {
            const ok = Boolean(result && result.ok);
            showStatus(ok
                ? `ปักหมุดไปที่ ${location.label} แล้ว`
                : 'ปักหมุดไม่สำเร็จ กรุณาลองอีกครั้ง');
            if (ok && onSuccess) onSuccess();
        })
        .catch((error) => {
            console.error('[b_gitbook] Failed to set waypoint:', error);
            showStatus('ส่งคำขอปักหมุดไม่สำเร็จ กรุณาลองอีกครั้ง');
        });
}

function stripLabelPrefix(label, prefix) {
    if (prefix && label.startsWith(prefix)) return label.slice(prefix.length).trim();
    return label;
}

// Builds the clickable word plus its popup/status elements for one location type.
// One location: click pins it directly. Several: click opens a picker.
function createWaypointLink(linkText, locationType) {
    const group = locations[locationType] || {};
    const items = Array.isArray(group.items) ? group.items : [];
    const pickerTitle = group.pickerTitle || 'เลือกจุดหมาย';
    const extras = [];

    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'inline-action';
    link.textContent = linkText;
    link.appendChild(createIcon('pin'));
    link.title = items.length > 1 ? pickerTitle : `ปักหมุด ${linkText}`;

    const status = createStatus();
    const showStatus = (message) => {
        status.textContent = message;
        status.hidden = false;
    };

    if (items.length > 1) {
        pickerCounter += 1;
        const picker = document.createElement('div');
        picker.className = 'store-picker';
        picker.id = `waypoint-choices-${pickerCounter}`;
        picker.setAttribute('role', 'group');
        picker.setAttribute('aria-label', pickerTitle);
        picker.hidden = true;
        link.setAttribute('aria-expanded', 'false');
        link.setAttribute('aria-haspopup', 'true');
        link.setAttribute('aria-controls', picker.id);
        addText(picker, 'div', pickerTitle).className = 'store-picker-title';

        const options = document.createElement('div');
        options.className = 'store-picker-options';
        items.forEach((location) => {
            const option = document.createElement('button');
            option.type = 'button';
            option.className = 'store-picker-option';
            option.textContent = stripLabelPrefix(location.label, group.stripPrefix);
            if (!hasCoords(location)) option.classList.add('no-coords');
            option.addEventListener('click', () => {
                requestWaypoint(locationType, location, showStatus, () => {
                    picker.hidden = true;
                    link.setAttribute('aria-expanded', 'false');
                });
            });
            options.appendChild(option);
        });
        picker.appendChild(options);

        link.addEventListener('click', () => {
            const shouldOpen = picker.hidden;
            closeAllPickers();
            picker.hidden = !shouldOpen;
            link.setAttribute('aria-expanded', String(!picker.hidden));
            status.hidden = true;
        });
        extras.push(picker);
    } else {
        link.addEventListener('click', () => {
            if (items.length === 0) {
                showStatus(`ยังไม่มีข้อมูลพิกัดของ ${linkText}`);
                return;
            }
            requestWaypoint(locationType, items[0], showStatus);
        });
    }

    extras.push(status);
    return { link, extras };
}

// Renders text and turns every occurrence of a waypoint word into a clickable link.
function addRichText(parent, tagName, text, waypoints) {
    const element = document.createElement(tagName);
    const extras = [];
    const links = (Array.isArray(waypoints) ? waypoints : []).filter((wp) => wp && wp.text && wp.type);
    let rest = String(text);

    while (rest) {
        let best = null;
        links.forEach((wp) => {
            const index = rest.indexOf(wp.text);
            if (index < 0) return;
            if (!best || index < best.index || (index === best.index && wp.text.length > best.wp.text.length)) {
                best = { index, wp };
            }
        });

        if (!best) {
            element.appendChild(document.createTextNode(rest));
            break;
        }

        element.appendChild(document.createTextNode(rest.slice(0, best.index)));
        const created = createWaypointLink(best.wp.text, best.wp.type);
        element.appendChild(created.link);
        extras.push(...created.extras);
        rest = rest.slice(best.index + best.wp.text.length);
    }

    parent.appendChild(element);
    const host = tagName === 'li' ? element : parent;
    extras.forEach((extra) => host.appendChild(extra));
    return element;
}

function addList(parent, title, items, waypoints, ordered = false) {
    if (!Array.isArray(items) || items.length === 0) return;

    if (title) addText(parent, 'h3', title);
    const list = document.createElement(ordered ? 'ol' : 'ul');
    items.forEach((item) => addRichText(list, 'li', item, waypoints));
    parent.appendChild(list);
}

function renderSectionBody(parent, section, showHero = false) {
    const waypoints = section.waypoints;
    if (showHero && section.icon) {
        const hero = document.createElement('div');
        hero.className = 'sub-hero';
        const tile = document.createElement('div');
        tile.className = 'sub-hero-icon';
        tile.appendChild(createIcon(section.icon));
        hero.appendChild(tile);
        addText(hero, 'h3', section.title || '');
        parent.appendChild(hero);
    }
    (section.paragraphs || []).forEach((paragraph) => addRichText(parent, 'p', paragraph, waypoints));

    if (Array.isArray(section.groups) && section.groups.length > 0) {
        section.groups.forEach((group) => {
            if (group.title) addText(parent, 'h3', group.title);
            (group.paragraphs || []).forEach((paragraph) => addRichText(parent, 'p', paragraph, waypoints));
            addFigure(parent, group.figure);
            addItemCards(parent, group.items);
            addList(parent, null, group.steps, waypoints, true);
            addList(parent, group.listTitle, group.tips, waypoints);
            (group.paragraphsAfter || []).forEach((paragraph) => addRichText(parent, 'p', paragraph, waypoints));
        });
    } else {
        addList(parent, null, section.steps, waypoints, true);
        addList(parent, section.listTitle || 'รายละเอียด', section.tips, waypoints);
    }
}

function showSection(index) {
    const section = sections[index];
    if (!section) return;

    sectionList.querySelectorAll('.section-button').forEach((button, buttonIndex) => {
        const active = buttonIndex === index;
        button.classList.toggle('active', active);
        button.setAttribute('aria-current', active ? 'page' : 'false');
    });

    pageContent.replaceChildren();
    const heading = document.createElement('div');
    heading.className = 'page-title';
    if (section.icon) heading.appendChild(createIcon(section.icon));
    addText(heading, 'h2', section.title);
    pageContent.appendChild(heading);
    pageNumber.textContent = `${String(index + 1).padStart(2, '0')} / ${String(sections.length).padStart(2, '0')}`;

    if (Array.isArray(section.subsections) && section.subsections.length > 0) {
        (section.paragraphs || []).forEach((paragraph) => addRichText(pageContent, 'p', paragraph, section.waypoints));
        const nav = document.createElement('nav');
        nav.className = 'subsection-nav';
        nav.setAttribute('aria-label', 'หมวดย่อย');
        const content = document.createElement('div');
        content.className = 'subsection-content';

        section.subsections.forEach((subsection, subsectionIndex) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'subsection-button';
            if (subsection.icon) button.appendChild(createIcon(subsection.icon));
            button.appendChild(document.createTextNode(subsection.title || `หมวดย่อย ${subsectionIndex + 1}`));
            button.addEventListener('click', () => {
                nav.querySelectorAll('.subsection-button').forEach((tab, tabIndex) => {
                    const active = tabIndex === subsectionIndex;
                    tab.classList.toggle('active', active);
                    tab.setAttribute('aria-current', active ? 'page' : 'false');
                });
                content.replaceChildren();
                renderSectionBody(content, subsection, true);
                pageContent.scrollTop = 0;
            });
            nav.appendChild(button);
        });

        pageContent.appendChild(nav);
        pageContent.appendChild(content);
        nav.querySelector('.subsection-button').click();
        return;
    }

    renderSectionBody(pageContent, section);
}

function openBook(data) {
    window.clearTimeout(openTimer);
    window.clearTimeout(closeTimer);
    sections = Array.isArray(data.sections) ? data.sections : [];
    locations = data.locations && typeof data.locations === 'object' ? data.locations : {};
    bookTitle.textContent = data.title || 'คู่มือประจำเมือง';
    coverTitle.textContent = data.title || 'คู่มือประจำเมือง';
    sectionList.replaceChildren();

    sections.forEach((section, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'section-button';
        button.addEventListener('click', () => showSection(index));

        button.appendChild(createIcon(section.icon, 'section-icon'));
        const name = addText(button, 'span', section.title || `หัวข้อ ${index + 1}`);
        name.className = 'section-name';
        sectionList.appendChild(button);
    });

    showSection(0);
    setStaggerIndexes();

    document.body.classList.remove('leaving');
    document.body.classList.add('visible');
    book.className = 'book';
    void book.offsetWidth;
    book.classList.add('shown');
    // Let the closed book finish rising before the cover flips.
    openTimer = window.setTimeout(() => {
        book.classList.add('open', 'intro');
        openTimer = window.setTimeout(() => {
            book.classList.remove('intro');
            openTimer = undefined;
        }, 2200);
    }, 460);
}

// Order in which sidebar items and page blocks fade in during the opening.
function setStaggerIndexes() {
    let i = 0;
    book.querySelectorAll('.sidebar > :not(#section-list), #section-list > .section-button').forEach((el) => {
        el.style.setProperty('--i', String(i++));
    });
    i = 0;
    book.querySelectorAll('.page-header, .page-content > *').forEach((el) => {
        el.style.setProperty('--i', String(i++));
    });
}

function closeBook() {
    if (!document.body.classList.contains('visible') || book.classList.contains('closing')) return;
    window.clearTimeout(openTimer);
    book.classList.remove('shown', 'open', 'intro');
    book.classList.add('closing');
    document.body.classList.add('leaving');
    postNui('close').catch((error) => console.error('[b_gitbook] Failed to close book:', error));
    closeTimer = window.setTimeout(() => {
        document.body.classList.remove('visible', 'leaving');
        book.className = 'book';
        closeTimer = undefined;
    }, 820);
}

// Any click during the opening ends the stagger so newly shown pages are not delayed.
book.addEventListener('click', () => book.classList.remove('intro'), true);

window.addEventListener('message', (event) => {
    if (event.data && event.data.action === 'open') {
        openBook(event.data);
    }
});

closeButton.addEventListener('click', closeBook);

document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && document.body.classList.contains('visible')) {
        closeBook();
    }
});

if (resourceName) {
    postNui('ready').catch((error) => console.error('[b_gitbook] NUI ready callback failed:', error));
} else {
    openBook(window.GitbookData);
}
