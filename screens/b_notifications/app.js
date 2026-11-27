const container = document.getElementById("notification-container");
const exitDurationMs = 180;
let maximumVisible = 4;

function removeNotification(notification) {
    if (!notification.isConnected || notification.classList.contains("removing")) return;

    notification.classList.remove("visible");
    notification.classList.add("removing");
    window.setTimeout(() => notification.remove(), exitDurationMs);
}

function showNotification(message) {
    if (typeof message.text !== "string" || message.text.length === 0) return;

    while (container.children.length >= maximumVisible) {
        container.firstElementChild.remove();
    }

    const kind = ["info", "success", "warning", "error"].includes(message.kind)
        ? message.kind
        : "info";
    const duration = Math.max(1000, Number(message.duration) || 4000);
    const notification = document.createElement("article");
    notification.className = `notification notification--${kind}`;
    notification.setAttribute("role", kind === "error" ? "alert" : "status");
    notification.style.setProperty("--duration", `${duration}ms`);

    const icon = document.createElement("span");
    icon.className = "notification-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = typeof message.icon === "string" ? message.icon : "i";

    const content = document.createElement("div");
    content.className = "notification-content";

    const title = document.createElement("p");
    title.className = "notification-title";
    title.textContent = typeof message.title === "string" ? message.title : "แจ้งเตือน";

    const text = document.createElement("p");
    text.className = "notification-message";
    text.textContent = message.text;

    const progress = document.createElement("span");
    progress.className = "notification-progress";
    progress.setAttribute("aria-hidden", "true");

    content.append(title, text);
    notification.append(icon, content, progress);
    container.append(notification);

    window.requestAnimationFrame(() => notification.classList.add("visible"));
    window.setTimeout(() => removeNotification(notification), duration);
}

window.addEventListener("message", (event) => {
    if (!event.data) return;

    if (event.data.action === "configure") {
        const allowedPositions = ["top-right", "top-left", "bottom-right", "bottom-left"];
        container.dataset.position = allowedPositions.includes(event.data.position)
            ? event.data.position
            : "top-right";
        maximumVisible = Math.max(1, Math.floor(Number(event.data.maximumVisible) || 4));
    } else if (event.data.action === "showNotification") {
        showNotification(event.data);
    }
});

if (typeof GetParentResourceName === "function") {
    fetch(`https://${GetParentResourceName()}/ready`, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=UTF-8" },
        body: JSON.stringify({})
    }).catch((error) => console.error("Failed to signal notification UI readiness:", error));
}
