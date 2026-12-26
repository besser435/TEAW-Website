import subprocess
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

updater_process = None


def when_ready(server):
    global updater_process

    updater_process = subprocess.Popen(
        [sys.executable, str(BASE_DIR / "skin_updater.py")],
        cwd=BASE_DIR
    )

    server.log.info(
        "Started player skin updater (PID: %s)",
        updater_process.pid
    )


def on_exit(server):
    global updater_process

    if updater_process is not None and updater_process.poll() is None:
        server.log.info("Stopping player skin updater...")

        updater_process.terminate()

        try:
            updater_process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            updater_process.kill()
            updater_process.wait()
