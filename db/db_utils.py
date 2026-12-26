import sqlite3
import os

os.chdir(os.path.dirname(os.path.abspath(__file__)))

TEAW_DB_FILE = "../db/teaw.db"
TAPI_DB_FILE = "../db/tapi.db"


def copy_player_uuids_to_played_v4(
    teaw_db_file=TEAW_DB_FILE,
    tapi_db_file=TAPI_DB_FILE
):
    conn = sqlite3.connect(tapi_db_file)

    try:
        conn.execute("ATTACH DATABASE ? AS teaw", (teaw_db_file,))

        with conn:
            cursor = conn.execute("""
                INSERT OR IGNORE INTO played_v4 (uuid)
                SELECT DISTINCT p.uuid
                FROM teaw.players AS p
                WHERE p.uuid IS NOT NULL
                AND NOT EXISTS (
                    SELECT 1
                    FROM played_v4 AS v
                    WHERE v.uuid = p.uuid
                )
            """)

            copied = cursor.rowcount

        print(f"Copied {copied} player UUIDs into played_v4")
        return copied

    finally:
        conn.close()


# DB performance might get slow once we get in the hundreds of thousands range, as we often
# do lookups on the chat table to prevent adding duplicates.
# This will move the chat messages to an archive table, and delete the messages in the chat table.
def archive_chat_table(db_file=TEAW_DB_FILE):
    # Keep the 1000 most recent messages in the chat table, so that they can still be displayed in the frontend
    pass



if __name__ == "__main__":
    copy_player_uuids_to_played_v4()
