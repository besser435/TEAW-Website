import sqlite3
import threading
import time
from contextlib import closing
from pathlib import Path
import traceback
import requests

from config import TAPI_DB_FILE, PLAYER_BODY_SKIN_DIR, PLAYER_FACE_SKIN_DIR, log


# --- Config ---
CHECK_INTERVAL = 5      # Check for new players every 5 seconds
SKIN_TTL = 8 * 60 * 60  # Refresh existing skins every 8 hours
RETRY_INTERVAL = 5 * 60 # Retry failed downloads every 5 minutes
REQUEST_TIMEOUT = 20

BODY_SKINS_DIR = Path(PLAYER_BODY_SKIN_DIR).resolve()
FACE_SKINS_DIR = Path(PLAYER_FACE_SKIN_DIR).resolve()

BODY_SKIN_API_URL = (
    # URL made here: https://skins.mcstats.com/docs
    "https://skins.mcstats.com/body/front/{uuid}"
    "?scale=2&fov=50&shadow=false&disableCosmeticType=all"
    "&fallbackTexture=alex&overlay=true&fallbackBehavior=graceful"
    "&cropMeasurement=percent&expandMeasurement=pixels"
    "&cropLeft=3&cropRight=3&cropTop=0&cropBottom=0"
    "&expandLeft=0&expandRight=0&expandTop=0&expandBottom=0"
    "&alwaysSquare=false&grayscale=false"
)

FACE_SKIN_API_URL = "https://mc-heads.net/avatar/{uuid}/8"


# Tracks when each API can be retried after a failure
api_retry_after = {
    "body": 0,
    "face": 0
}

# Prevents multiple updater threads inside the same process
updater_thread = None
updater_lock = threading.Lock()


def update_skin(session, uuid, skin_type, url, directory):
    path = directory / f"{uuid}.png"
    current_time = time.time()

    # Skip requests to an API that is currently in its retry delay
    if current_time < api_retry_after[skin_type]:
        return

    try:
        # Skip existing images that are less than 8 hours old
        if path.exists():
            if current_time - path.stat().st_mtime < SKIN_TTL:
                return

        response = session.get(url, timeout=REQUEST_TIMEOUT)
        response.raise_for_status()

        if not response.content:
            raise ValueError("Received empty image response")

        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(response.content)

        log.info("Updated %s skin for %s", skin_type, uuid)

    except (requests.RequestException, OSError, ValueError) as error:
        # Pause all downloads from this API for a bit
        api_retry_after[skin_type] = time.time() + RETRY_INTERVAL

        log.warning(
            "%s skin API failed: %s. Pausing further requests temporarily",
            skin_type,
            error
        )

def skin_updater_loop():
    log.info("Player skin updater started")

    with requests.Session() as session:
        while True:
            try:
                # Get the current player list
                with closing(sqlite3.connect(TAPI_DB_FILE)) as conn:
                    cursor = conn.cursor()
                    cursor.execute("SELECT uuid FROM players")
                    players = cursor.fetchall()

                for (uuid,) in players:
                    update_skin(
                        session,
                        uuid,
                        "body",
                        BODY_SKIN_API_URL.format(uuid=uuid),
                        BODY_SKINS_DIR
                    )

                    update_skin(
                        session,
                        uuid,
                        "face",
                        FACE_SKIN_API_URL.format(uuid=uuid),
                        FACE_SKINS_DIR
                    )

            except Exception:
                log.exception("Error in player skin updater: " + traceback.format_exc())

            time.sleep(CHECK_INTERVAL)

updater_thread = None
updater_lock = threading.Lock()
def start_skin_updater():
    global updater_thread

    with updater_lock:
        if updater_thread and updater_thread.is_alive():
            return

        updater_thread = threading.Thread(
            target=skin_updater_loop,
            name="PlayerSkinUpdater",
            daemon=True
        )
        updater_thread.start()


if __name__ == "__main__":
    skin_updater_loop()