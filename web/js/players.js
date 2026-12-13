
// --- Config ---
const updateRate = 10_000;

let currentSortMethod = "last_online";
let currentSearchTerm = "";

const players = new Map();

const playerGrid = document.querySelector(".container-grid");
const noPlayersFound = document.getElementById("no-players-found");


// --- Player Class ---
class Player {
    constructor(data) {
        this.uuid = data.uuid;

        this.createCard();

        this.updateData(data);
    }

    createCard() {
        // Google HTML template if you forget what this is. The card HTML is now actually in the HTML file
        const template = document.getElementById("player-card-template");

        this.card = template.content.firstElementChild.cloneNode(true);

        this.skin = this.card.querySelector(".player-skin");
        this.skin.src = `/api/player_skin/${this.uuid}`;

        this.nameElement = this.card.querySelector(".player-name");
        this.statusElement = this.card.querySelector(".player-status");

        this.nationElement = this.card.querySelector(".nation-name");
        this.nationText = this.nationElement.querySelector("span");

        this.townElement = this.card.querySelector(".town-name");
        this.townText = this.townElement.querySelector("span");

        this.statusLight = this.card.querySelector(".status-light");
    }

    // --- Main Data Update ---
    updateData(data) {
        this.name = data.name;
        this.online_duration = Number(data.online_duration) || 0;
        this.afk_duration = Number(data.afk_duration) || 0;
        this.town_name = normalizeName(data.town_name);
        this.nation_name = normalizeName(data.nation_name);
        this.last_online = Number(data.last_online) || 0;
        this.status = data.status;

        this.paintCard();

        this.applySearch();
    }

    // --- Draw le Update ---
    paintCard() {
        // Name and status
        this.nameElement.textContent = this.name;

        this.statusElement.textContent = getStatusText(this);
        this.statusElement.title = new Date(this.last_online).toLocaleString();
        this.statusLight.dataset.state = getStatusColor(this);

        // Town and nation
        this.nationText.textContent = this.nation_name || "";
        this.nationElement.style.display = this.nation_name ? "" : "none";

        this.townText.textContent = this.town_name || "";
        this.townElement.style.display = this.town_name ? "" : "none";
    }


    // --- Search ---
    applySearch() {
        this.matchesSearch = this.name
            .toLowerCase()
            .includes(currentSearchTerm);

        this.card.style.display = this.matchesSearch ? "flex" : "none";
    }
}


// --- Data Fetching ---
async function getPlayers() {
    try {
        const response = await fetch("/api/players");

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        return await response.json();

    } catch (error) {
        console.error("Failed to fetch players:", error);
        return null;
    }
}

async function updatePlayers() {
    const data = await getPlayers();

    // Failed request, don't modify the existing collection
    if (data === null || !Array.isArray(data)) {
        return;
    }

    removeSkeletonCards();

    const seenPlayers = new Set();

    data.forEach(playerData => {
        const uuid = playerData.uuid;

        seenPlayers.add(uuid);

        let player = players.get(uuid);

        if (player) {   // Existing player
            player.updateData(playerData);

        } else {    // New player
            player = new Player(playerData);

            players.set(uuid, player);
            playerGrid.appendChild(player.card);
        }
    });

    // Remove players no longer returned by the API (shouldn't happen, but just in case)
    for (const [uuid, player] of players) {
        if (!seenPlayers.has(uuid)) {
            player.card.remove();
            players.delete(uuid);
        }
    }

    // Update search highlights and order
    renderPlayerOrder();
    updateSearchMessage();
    updateSearchHighlights();
}


// --- Search ---
function updateSearchHighlights() {
    if (!CSS.highlights || typeof Highlight === "undefined") {  // Browser support check, shouldn't really be needed
        return;
    }

    if (!currentSearchTerm) {
        CSS.highlights.delete("search-highlight");
        return;
    }

    const ranges = [];

    players.forEach(player => {
        if (!player.matchesSearch) return;

        const textNode = player.nameElement.firstChild;
        if (!textNode) return;

        const name = textNode.textContent.toLowerCase();
        let startIndex = 0;

        // Find every occurrence of the search term
        while (true) {
            const index = name.indexOf(currentSearchTerm, startIndex);

            if (index === -1) break;

            const range = document.createRange();
            range.setStart(textNode, index);
            range.setEnd(textNode, index + currentSearchTerm.length);

            ranges.push(range);

            startIndex = index + currentSearchTerm.length;
        }
    });

    if (ranges.length > 0) {
        CSS.highlights.set(
            "search-highlight",
            new Highlight(...ranges)
        );
    } else {
        CSS.highlights.delete("search-highlight");
    }
}

function updateSearchMessage() {
    const hasVisiblePlayers = [...players.values()]
        .some(player => player.matchesSearch);

    noPlayersFound.style.display = hasVisiblePlayers ? "none" : "block";
}

function setupSearch() {
    const searchInput = document.getElementById("player-search");

    searchInput.addEventListener("input", () => {
        currentSearchTerm = searchInput.value.toLowerCase().trim();

        players.forEach(player => {
            player.applySearch();
        });

        updateSearchHighlights();
        updateSearchMessage();
    });
}


// --- Sort ---
function renderPlayerOrder() {
    const sortedPlayers = [...players.values()];

    if (currentSortMethod === "username") {
        sortedPlayers.sort((a, b) =>
            a.name.localeCompare(b.name)
        );
    } else {
        sortedPlayers.sort((a, b) => {
            if (a.status === "online" && b.status !== "online") return -1;
            if (a.status !== "online" && b.status === "online") return 1;

            return b.last_online - a.last_online;
        });
    }

    const fragment = document.createDocumentFragment();

    sortedPlayers.forEach(player => {
        fragment.appendChild(player.card);
    });

    playerGrid.appendChild(fragment);
}

function setupSort() {
    const sortSelect = document.getElementById("sort-select");

    sortSelect.addEventListener("change", event => {
        currentSortMethod = event.target.value;

        renderPlayerOrder();
    });
}


// --- Initial Load Stuff ---
document.addEventListener("DOMContentLoaded", () => {
    setupSearch();
    setupSort();

    updatePlayers();
    setInterval(updatePlayers, updateRate);
});

function createSkeletonCards(count = 50) {
    const fragment = document.createDocumentFragment();

    const fakeCard = document.createElement("div");
    fakeCard.className = "card-container skeleton-card";

    const statusLight = document.createElement("div");
    statusLight.className = "status-light";
    statusLight.setAttribute("data-state", "off");

    fakeCard.appendChild(statusLight);

    for (let i = 0; i < count; i++) {
        fragment.appendChild(fakeCard.cloneNode(true));
    }

    playerGrid.appendChild(fragment);
}
createSkeletonCards();


// --- Info Bubbles ---
async function updateInfoBubbles() {
    const activeCountBubble = document.getElementById("active-count");
    const totalPlayersBubble = document.getElementById("total-count");
    const totalMoneyBubble = document.getElementById("total-money");

    try {
        const response = await fetch("/api/players_misc");

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();

        activeCountBubble.textContent = data.active_players.toLocaleString();
        totalPlayersBubble.textContent = data.total_players.toLocaleString();
        totalMoneyBubble.textContent = `$${data.total_money.toLocaleString()}`;

    } catch (error) {
        console.error("Failed to fetch player statistics:", error);
    }
}
updateInfoBubbles();
setInterval(updateInfoBubbles, updateRate);


// --- Helpers ---
function formatDuration(ms) {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) {
        return `${days} day${days > 1 ? "s" : ""}`;
    } else if (hours > 0) {
        return `${hours} hour${hours > 1 ? "s" : ""}`;
    } else if (minutes > 0) {
        return `${minutes} minute${minutes > 1 ? "s" : ""}`;
    }

    return "0 minutes";
}

function getStatusText(player) {
    switch (player.status) {
        case "online":
            return `Online for ${formatDuration(player.online_duration)}`;

        case "afk":
            return `AFK for ${formatDuration(player.afk_duration)}`;

        case "offline":
            return `Last online ${formatDuration(Date.now() - player.last_online)} ago`;

        default:
            return "Unknown status";
    }
}

function getStatusColor(player) {
    switch (player.status) {
        case "online": return "green";
        case "afk": return "yellow";
        default: return "off";
    }
}

function normalizeName(name) {
    return name ? name.replace(/_/g, " ") : null;
}

function removeSkeletonCards() {
    playerGrid.querySelectorAll(".skeleton-card").forEach(card => {
        card.remove();
    });
}
