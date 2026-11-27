// Behind the scenes: game UI screens from catalog.js.
// Six highlights as screenshot cards, plus a searchable index of everything.
// Clicking any of them opens the live screen full-screen in the player from fx.js.

const items = window.CATALOG.flatMap((group) => group.items);
const FEATURED = ["b_skills", "b_tamin", "b_wound", "b_lockpick", "b_gacha", "b_handcraft"];
const thumb = (item) => "screens/_thumbs/" + item.id + ".jpg";

function openScript(item) {
    if (!item.preview || !window.__openWork) return;
    window.__openWork({
        dataset: { kind: "script", src: item.preview, title: item.name },
        msgs: item.messages || (item.open ? [item.open] : [])
    });
}

function card(item, className, number) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.dataset.id = item.id;
    const pic = document.createElement("span");
    pic.className = "shot";
    const img = document.createElement("img");
    img.loading = "lazy";
    img.alt = "";
    img.src = thumb(item);
    pic.append(img);
    const meta = document.createElement("span");
    meta.className = "feat-n";
    meta.textContent = number;
    const name = document.createElement("strong");
    name.textContent = item.name;
    button.append(pic, meta, name);
    if (className === "feat") {
        const how = document.createElement("span");
        how.className = "feat-how";
        how.textContent = item.how;
        button.append(how);
    }
    button.addEventListener("click", () => openScript(item));
    return button;
}

const featured = document.getElementById("featured");
if (featured) {
    FEATURED.map((id) => items.find((item) => item.id === id)).filter(Boolean).forEach((item, i) => {
        featured.append(card(item, "feat", "SCRIPT " + String(i + 1).padStart(2, "0")));
    });
}

const list = document.getElementById("list");
const find = document.getElementById("find");
function render(query) {
    const q = query.trim().toLowerCase();
    list.innerHTML = "";
    window.CATALOG.forEach((group) => {
        const visible = group.items.filter((item) => (item.name + " " + item.id + " " + (item.folder || "")).toLowerCase().includes(q));
        if (!visible.length) return;
        const block = document.createElement("section");
        block.className = "index-group";
        const heading = document.createElement("h3");
        heading.textContent = group.group;
        const grid = document.createElement("div");
        grid.className = "index-grid";
        visible.forEach((item) => grid.append(card(item, "pick", item.id)));
        block.append(heading, grid);
        list.append(block);
    });
}
if (list && find) {
    render("");
    find.addEventListener("input", () => render(find.value));
}

const seeAll = document.getElementById("see-all");
const index = document.getElementById("all-scripts");
if (seeAll && index) {
    const closedLabel = "ดูทั้งหมด " + items.length + " ชิ้น";
    seeAll.textContent = closedLabel;
    seeAll.addEventListener("click", () => {
        index.hidden = !index.hidden;
        seeAll.setAttribute("aria-expanded", index.hidden ? "false" : "true");
        seeAll.textContent = index.hidden ? closedLabel : "ย่อรายการ";
    });
}

// kept for the nav: scroll to the section
window.openSection = function (name) {
    const section = document.getElementById(name === "scripts" ? "scripts" : "home");
    if (section) section.scrollIntoView({ block: "start" });
};
