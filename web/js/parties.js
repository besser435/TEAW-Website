// --- Config ---
const updateRate = 30_000;

let currentSortMethod = "a-z";
let currentSearchTerm = "";

const parties = new Map();

const partyGrid = document.querySelector(".container-grid");
const noPartiesFound = document.getElementById("no-parties-found");

const NAME_SCALES_DESKTOP = [
    { max: 16, scale: 1.0 },        // 16 is the max char count for MC usernames (same scale as players page)
    { max: 24, scale: 0.9 },
    { max: 33, scale: 0.65 },
    { max: Infinity, scale: 0.6 }
];

const NAME_SCALES_MOBILE = [
    { max: 16, scale: 1.0 },
    { max: 24, scale: 0.9 },
    { max: 33, scale: 0.65 },
    { max: Infinity, scale: 0.6 }
];

// Below is the old scaling values from the old Towns page. It had different starting values (our mobile is 0.1 larger), which were:
// const BASE_FONT_SIZE_DESKTOP_EM = 1.5;
// const BASE_FONT_SIZE_MOBILE_EM = 1.2;
// const NAME_SCALES_DESKTOP = [   
//     { max: 16, scale: 1.0 },    // 16 is the max char count for MC usernames (same scale as players page)
//     { max: 20, scale: 0.9 },
//     { max: 30, scale: 0.68 },   // Max name size in Towny config
//     { max: Infinity, scale: 0.6 }
// ];

// const NAME_SCALES_MOBILE = [
//     { max: 16, scale: 1.0 },
//     { max: 20, scale: 0.95 },
//     { max: 30, scale: 0.8 },
//     { max: Infinity, scale: 0.65 }
// ];


// --- Party Class ---
class Party {
    constructor(data) {
        this.uuid = data.uuid;

        this.createCard();

        this.updateData(data);
    }

    createCard() {
        const template = document.getElementById("party-card-template");

        this.card = template.content.firstElementChild.cloneNode(true);

        this.colorPill = this.card.querySelector(".color-pill");

        this.nameElement = this.card.querySelector(".party-name");

        this.ownerElement = this.card.querySelector(".party-owner span");
        this.foundedElement = this.card.querySelector(".party-founded span");
        this.claimsElement = this.card.querySelector(".party-claims span");

        // --- BlueMap Link ---
        this.card.addEventListener("click", () => {
            if (!this.anchor_claims_json?.trim()) return;

            const anchors = JSON.parse(this.anchor_claims_json);
            if (!anchors.length) return;

            const anchor = anchors[0];

            const x = anchor.x;
            const z = anchor.z;
            const y = 100;

            const distance = 200;
            window.open(
                `https://map.toendallwars.org/#teaw_5:${x}:${y}:${z}:${distance}:0:0:0:0:perspective`,
                "_blank"
            );
        });
    }

    // --- Main Data Update ---
    updateData(data) {
        this.name = data.name || "Unnamed party";
        this.owner_name = data.owner_name || "Unknown";
        this.first_observed = Number(data.first_observed) || 0;
        this.claim_count = Number(data.claim_count) || 0;
        this.color = data.color;
        this.anchor_claims_json = data.anchor_claims_json;

        this.paintCard();

        this.applySearch();
    }

    // --- Update Card ---
    paintCard() {
        // Party name and Owner
        this.nameElement.textContent = this.name;
        this.ownerElement.textContent = this.owner_name;
        this.applyNameScale();

        // Founding date
        const foundedDate = new Date(this.first_observed * 1000);

        this.foundedElement.textContent = foundedDate.toLocaleDateString();
        this.foundedElement.title = foundedDate.toLocaleString();


        // Claims
        this.claimsElement.textContent = this.claim_count.toLocaleString();

        // Party color
        this.colorPill.style.backgroundColor = formatPartyColor(this.color);
        this.colorPill.style.border = "none";
    }


    // --- Search ---
    applySearch() {
        this.matchesSearch = this.name
            .toLowerCase()
            .includes(currentSearchTerm);

        this.card.style.display = this.matchesSearch ? "flex" : "none";
    }

    // --- Name scaling for large party names (45 chars is the max) ---
    applyNameScale() {
        const isSmallScreen = window.matchMedia("(max-width: 950px)").matches;

        const baseFontSize = isSmallScreen ? 1.3 : 1.5;
        const scales = isSmallScreen ? NAME_SCALES_MOBILE : NAME_SCALES_DESKTOP;

        const rule = scales.find(r => this.name.length <= r.max);

        this.nameElement.style.fontSize = `${baseFontSize * rule.scale}em`;
    }
}


// --- Data Fetching ---
async function getParties() {
    try {
        const response = await fetch("/api/parties");

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        return await response.json();

    } catch (error) {
        console.error("Failed to fetch parties:", error);
        return null;
    }
}

async function updateParties() {
    const data = await getParties();

    // Failed request, don't modify the existing collection
    if (data === null || !Array.isArray(data)) {
        return;
    }

    removeSkeletonCards();

    const seenParties = new Set();

    data.forEach(partyData => {
        const uuid = partyData.uuid;

        seenParties.add(uuid);

        let party = parties.get(uuid);

        if (party) {
            // Existing party
            party.updateData(partyData);

        } else {
            // New party
            party = new Party(partyData);

            parties.set(uuid, party);
            partyGrid.appendChild(party.card);
        }
    });

    // Remove parties no longer returned by the API
    for (const [uuid, party] of parties) {
        if (!seenParties.has(uuid)) {
            party.card.remove();
            parties.delete(uuid);
        }
    }

    // Update search and ordering
    renderPartyOrder();
    updateSearchMessage();
    updateSearchHighlights();
}


// --- Info Bubbles ---
async function updateInfoBubbles() {
    const totalCountBubble = document.getElementById("total-parties");
    //const activeCountBubble = document.getElementById("active-parties");  // Not implemented

    try {
        const response = await fetch("/api/parties_misc");

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();

        //activeCountBubble.textContent = data.active_parties.toLocaleString(); // Not implemented
        totalCountBubble.textContent = data.total_parties.toLocaleString();
    } catch (error) {
        console.error("Failed to fetch party statistics:", error);
    }
}
updateInfoBubbles();
setInterval(updateInfoBubbles, updateRate);


// --- Search ---
function updateSearchHighlights() {
    if (!CSS.highlights || typeof Highlight === "undefined") {
        return;
    }

    if (!currentSearchTerm) {
        CSS.highlights.delete("search-highlight");
        return;
    }

    const ranges = [];

    parties.forEach(party => {
        if (!party.matchesSearch) return;

        const textNode = party.nameElement.firstChild;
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
    const hasVisibleParties = [...parties.values()]
        .some(party => party.matchesSearch);

    noPartiesFound.style.display = hasVisibleParties ? "none" : "block";
}

function setupSearch() {
    const searchInput = document.getElementById("party-search");

    searchInput.addEventListener("input", () => {
        currentSearchTerm = searchInput.value.toLowerCase().trim();

        parties.forEach(party => {
            party.applySearch();
        });

        updateSearchHighlights();
        updateSearchMessage();
    });
}


// --- Sort ---
function renderPartyOrder() {
    const sortedParties = [...parties.values()];

    switch (currentSortMethod) {
        case "a-z":
            sortedParties.sort((a, b) =>
                a.name.localeCompare(b.name)
            );
            break;

        case "old-new":
            sortedParties.sort((a, b) =>
                a.first_observed - b.first_observed
            );
            break;

        case "new-old":
            sortedParties.sort((a, b) =>
                b.first_observed - a.first_observed
            );
            break;

        case "most-claims":
            sortedParties.sort((a, b) =>
                b.claim_count - a.claim_count
                || a.name.localeCompare(b.name)
            );
            break;
    }

    const fragment = document.createDocumentFragment();

    sortedParties.forEach(party => {
        fragment.appendChild(party.card);
    });

    partyGrid.appendChild(fragment);
}

function setupSort() {
    const sortSelect = document.getElementById("sort-select");

    sortSelect.addEventListener("change", event => {
        currentSortMethod = event.target.value;

        renderPartyOrder();
    });
}


// --- Initial Load Stuff ---
document.addEventListener("DOMContentLoaded", () => {
    setupSearch();
    setupSort();

    updateParties();
    setInterval(updateParties, updateRate);
});

function createSkeletonCards(count = 50) {
    const fragment = document.createDocumentFragment();

    const fakeCard = document.createElement("div");
    fakeCard.className = "card-container skeleton-card";

    const colorPill = document.createElement("div");
    colorPill.className = "color-pill";

    fakeCard.appendChild(colorPill);

    for (let i = 0; i < count; i++) {
        fragment.appendChild(fakeCard.cloneNode(true));
    }

    partyGrid.appendChild(fragment);
}
createSkeletonCards();


// --- Helpers ---
function formatPartyColor(color) {
    if (!color) {
        return "rgb(69, 69, 69)";   // Same as players offline status color
    }

    const value = String(color).trim();

    // Support hexadecimal colors with or without #
    return value.startsWith("#") ? value : `#${value}`;

    // Could support other color formats. Maybe in the future we could do <named-color> instead of hex codes.
    // return CSS.supports("color", value)
    //     ? value
    //     : "rgb(69, 69, 69)";
}

function removeSkeletonCards() {
    partyGrid.querySelectorAll(".skeleton-card").forEach(card => {
        card.remove();
    });
}

function updateNameScales() {
    parties.forEach(party => {
        party.applyNameScale();
    });
}
updateNameScales();
window.addEventListener("resize", updateNameScales);

