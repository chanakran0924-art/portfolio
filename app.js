const list = document.getElementById("list");
const find = document.getElementById("find");
const detail = document.getElementById("detail");
const frame = document.getElementById("frame");
const view = document.getElementById("view");
const lead = document.getElementById("lead");
const pageTitle = document.getElementById("page-title");
const areas = document.getElementById("areas");

const items = window.CATALOG.flatMap((group) => group.items);
const blurbs = {
    "ช่าง": "เตาหลอม ทั่ง โต๊ะคราฟ กองไฟ และมินิเกมทำงาน",
    "ทำมาหากิน": "ตกปลา ปลูกผัก เลี้ยงหมู วัว และแพะ",
    "เมือง": "ร้าน ธนาคาร จดหมาย เติมเงิน เสื้อผ้า และประกาศ",
    "คน กฎ และสกิล": "ตำรวจ หมอ สกิล กฎ คู่มือ และสถานะในเกม",
    "ระบบหลังบ้าน": "เมนูแอดมินและหน้าตั้งค่าผู้เล่น"
};

function show(item) {
    document.querySelectorAll(".pick, .feat").forEach((button) => {
        button.classList.toggle("on", button.dataset.id === item.id);
    });
    detail.innerHTML = "";
    const title = document.createElement("h2");
    title.textContent = item.name;
    const id = document.createElement("p");
    id.className = "script-id";
    id.textContent = item.folder ? item.folder : item.id;
    const how = document.createElement("p");
    how.textContent = item.how;
    detail.append(title, id, how);
    if (!item.preview) {
        frame.hidden = true;
        view.removeAttribute("src");
        const note = document.createElement("p");
        note.className = "note";
        note.textContent = "ไม่มีหน้าจอให้เปิดในเบราว์เซอร์";
        detail.append(note);
        return;
    }
    frame.hidden = false;
    const messages = item.messages || (item.open ? [item.open] : []);
    view.onload = messages.length
        ? () => messages.forEach((message) => view.contentWindow.postMessage(message, "*"))
        : null;
    view.src = item.preview;
}

function render(query) {
    const q = query.trim().toLowerCase();
    list.innerHTML = "";
    window.CATALOG.forEach((group) => {
        const visible = group.items.filter((item) => {
            const blob = (item.name + " " + item.id + " " + (item.folder || "")).toLowerCase();
            return blob.includes(q);
        });
        if (!visible.length) return;
        const heading = document.createElement("h2");
        heading.textContent = group.group;
        list.append(heading);
        visible.forEach((item) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "pick";
            button.dataset.id = item.id;
            button.textContent = item.name;
            if (item.preview) button.dataset.live = "1";
            button.addEventListener("click", () => show(item));
            list.append(button);
        });
    });
}

function openSection(name, groupName) {
    if (name !== "scripts") return;
    const section = document.getElementById("scripts");
    if (section) section.scrollIntoView({ block: "start" });
    const group = groupName ? window.CATALOG.find((entry) => entry.group === groupName) : null;
    if (group && group.items[0]) show(group.items[0]);
    if (group) {
        const heading = [...list.querySelectorAll("h2")].find((node) => node.textContent === group.group);
        if (heading) heading.scrollIntoView({ block: "nearest" });
    }
}
window.openSection = openSection;

if (areas) {
    window.CATALOG.forEach((group) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "area";
        const name = document.createElement("strong");
        name.textContent = group.group;
        const count = document.createElement("span");
        count.textContent = group.items.length + " เมนู";
        const blurb = document.createElement("p");
        blurb.textContent = blurbs[group.group] || "";
        button.append(name, count, blurb);
        button.addEventListener("click", () => openSection("scripts", group.group));
        areas.append(button);
    });
}

find.addEventListener("input", () => render(find.value));
render("");

// a few highlights up front; the full list stays behind "see all"
const FEATURED = ["b_forge", "b_handcraft", "b_fish", "b_skills", "b_gacha", "b_police"];
const featured = document.getElementById("featured");
const seeAll = document.getElementById("see-all");
const allScripts = document.getElementById("all-scripts");
if (featured) {
    FEATURED.map((id) => items.find((item) => item.id === id)).filter(Boolean).forEach((item, i) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "feat";
        button.dataset.id = item.id;
        const num = document.createElement("span");
        num.className = "feat-n";
        num.textContent = String(i + 1).padStart(2, "0");
        const name = document.createElement("strong");
        name.textContent = item.name;
        const how = document.createElement("span");
        how.className = "feat-how";
        how.textContent = item.how;
        button.append(num, name, how);
        button.addEventListener("click", () => show(item));
        featured.append(button);
    });
}
if (seeAll && allScripts) {
    seeAll.textContent = "ดูทั้งหมด " + items.length + " ชิ้น";
    allScripts.classList.add("collapsed");
    seeAll.addEventListener("click", () => {
        const open = allScripts.classList.toggle("collapsed") === false;
        seeAll.setAttribute("aria-expanded", open ? "true" : "false");
        seeAll.textContent = open ? "ย่อรายการ" : "ดูทั้งหมด " + items.length + " ชิ้น";
    });
}
show(items.find((item) => item.id === "b_handcraft") || items[0]);
pageTitle.textContent = "ชนกานต์ วรชาติรุ่งโรจน์";
lead.textContent = "ผู้เขียนสคริปต์ RedM ของเซิร์ฟเวอร์สนธยา";
