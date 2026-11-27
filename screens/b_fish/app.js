const panel = document.getElementById('tension');
const label = document.getElementById('tension-label');
const statusText = document.getElementById('tension-status');
const fill = document.getElementById('tension-fill');
const percent = document.getElementById('tension-percent');
const arrowLeft = document.getElementById('arrow-left');
const arrowRight = document.getElementById('arrow-right');

// 0 = เขียว, 100 = แดง (ผ่านสีทองตรงกลาง)
function tensionColor(value) {
    const hue = 95 - (95 - 8) * (value / 100);
    return `hsl(${hue}, 48%, 50%)`;
}

window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || data.action !== 'tension') {
        return;
    }

    if (!data.show) {
        panel.classList.remove('visible', 'critical');
        return;
    }

    const value = Math.max(0, Math.min(100, data.value));
    label.textContent = data.label || '';
    statusText.textContent = data.status || '';
    percent.textContent = `${value}%`;
    fill.style.width = `${value}%`;
    fill.style.setProperty('--fill', tensionColor(value));

    panel.classList.toggle('pull', data.side !== 0);
    panel.classList.toggle('rest', data.side === 0);
    panel.classList.toggle('critical', value >= 85);
    // side = ทางที่ปลาดิ้นไป ผู้เล่นต้องกดฝั่งตรงข้าม จึงไฮไลต์ลูกศรฝั่งนั้น
    arrowLeft.classList.toggle('active', data.side > 0);
    arrowRight.classList.toggle('active', data.side < 0);
    panel.classList.add('visible');
});
