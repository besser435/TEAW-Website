import logging
import sys
import os

os.chdir(os.path.dirname(os.path.abspath(__file__)))

sys.path.append("../")
from diet_logger import setup_logger

# Config
log_level = logging.INFO

LOG_FILE = "../logs/webserver.log"

if os.environ.get("WERKZEUG_RUN_MAIN") == "true" or __name__ == "__main__":
    TAPI_DB_FILE = "../db/tapi.db"
else:
    TAPI_DB_FILE = "/var/opt/minecraft/crafty/crafty-4/servers/922be342-bbf7-4f98-b2a4-c1523f7d2c31/tapi/tapi.db"

PLAYER_BODY_SKIN_DIR = "../db/player_body_skins/"
PLAYER_FACE_SKIN_DIR = "../db/player_face_skins/"

SHOWCASE_SUBMISSIONS_DIR = "../db/showcase_submissions/"
SHOWCASE_IMAGES_DIR = "../db/showcase_imgs/"


# Setup Logger
log = setup_logger(LOG_FILE, log_level)
