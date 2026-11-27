const panel = document.getElementById('panel');
const title = document.getElementById('title');
const list = document.getElementById('list');
const hint = document.getElementById('hint');
let flashTimer;

function render(data) {
    title.textContent = data.title || '';
    hint.textContent = data.hint || '';
    list.replaceChildren();
    (data.tricks || []).forEach((label, i) => {
        const li = document.createElement('li');
        const key = document.createElement('kbd');
        key.textContent = String(i + 1);
        li.append(key, document.createTextNode(label));
        list.append(li);
    });
}

function flash(index) {
    const rows = list.children;
    for (const row of rows) row.classList.remove('active');
    const row = rows[index - 1];
    if (!row) return;
    row.classList.add('active');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => row.classList.remove('active'), 400);
}

window.addEventListener('message', (event) => {
    const data = event.data || {};
    if (data.action === 'show') {
        render(data);
        panel.classList.remove('hidden');
    } else if (data.action === 'hide') {
        panel.classList.add('hidden');
    } else if (data.action === 'flash') {
        flash(data.index);
    }
});
