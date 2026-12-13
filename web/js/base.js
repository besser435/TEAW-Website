// Highlight the current page in navbar
const currentPath = window.location.pathname;
const pageMappings = {
    '/players': 'players-link',
    '/towns': 'towns-link',
    '/chat': 'chat-link', 
    '/kills': 'kills-link', 
    '/stats': 'stats-link',
    '/map': 'map-link',
    '/showcase': 'showcase-link',
    '/showcase/submit': 'showcase-link'
};

const linkId = pageMappings[currentPath];
if (linkId) {
    document.getElementById(linkId).classList.add('active');
}


// Change favicon based on theme
function updateFavicon() {
    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const favicon = document.getElementById('favicon');

    favicon.href = isDark
        ? '/imgs/teaw_logo.svg'
        : '/imgs/teaw_logo_light.svg';

    // We don't use a media query in the SVG markup directly to change colors as the logo is used in other places 
    // where we don't want it changing colors based on theme.

    // We also don't edit the SVG markup here, as that is janky and its just easier to have two different versions.
}
updateFavicon();

window.matchMedia('(prefers-color-scheme: dark)')
    .addEventListener('change', updateFavicon);


// Trolling
function chooseAlternateImage() {
    const randomNumber = Math.floor(Math.random() * 100);
    if (randomNumber === 1) {
        document.getElementById("nav-img").src = "/imgs/coconut.webp";
    }
}
chooseAlternateImage();


// Status indicator
let failureCount = 0;
let lastSuccessfulUpdate = Date.now();
let lastUpdateMinsAgo;

function updateStatus() {
    fetch("/api/status")
        .then(response => {
            if (!response.ok) {
                throw new Error(`HTTP error: ${response.status}`);
            }
            return response.json();
        })
        .then(data => {
            const onlineCount = document.getElementById("online-count");
            const statusLight = document.getElementById("nav-status-light");
            failureCount = 0;

            if (data.status === "ok") {
                statusLight.dataset.state = "green";
                onlineCount.textContent = `${data.online_players} player${data.online_players === 1 ? '' : 's'} online`;
            } else {
                statusLight.dataset.state = "red";

                // Calculate how long ago the heartbeat was received
                const lastUpdate = Number(data.last_update);

                const ageSeconds = Math.max(0, Math.floor(Date.now() / 1000 - lastUpdate));
                const offlineMinutes = Math.floor(ageSeconds / 60);

                lastUpdateMinsAgo = offlineMinutes;
                onlineCount.textContent = `Last update ${offlineMinutes}m ago`;
            }
        })
        .catch(error => {
            failureCount += 1;

            const statusLight = document.getElementById("nav-status-light");
            // Sometimes the browser puts the tab to sleep or the network is unstable, so we give it a few chances
            if (failureCount > 5) {
                statusLight.dataset.state = "red";
                const onlineCount = document.getElementById("online-count");
                onlineCount.textContent = `Offline`;
            }
        });
}
updateStatus();
setInterval(updateStatus, 2000);

// Add an alert() to the status div (mainly used on mobile when there is no status text)
document.getElementById("nav-online-players").addEventListener("click", () => {
    const statusLight = document.getElementById("nav-status-light");
    
    if (statusLight.dataset.state === "red") {
        let message;
        
        if (failureCount > 5) {
            message = "Could not reach the web server. You are offline.";
        } else {
            message = `The last update was ${lastUpdateMinsAgo} minutes ago. ` +
            `This means the data on the page may be outdated. \n\n` +
            `If this persists for more than 5 minutes, contact besser.`;
        }
        
        alert(message);
    }
});


// Hamburger Nav
function hamburgerNav() {
    const navbar = document.getElementById("navbar");
    navbar.classList.toggle("nav-open");
}
