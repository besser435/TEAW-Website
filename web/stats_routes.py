from flask import Blueprint, jsonify, send_from_directory, request
import sqlite3
import traceback

from config import log, TAPI_DB_FILE

stats_routes = Blueprint("stats_blueprint", __name__)


# Helper functions
def count(count):
    return int(count), "quantity"

def ticks_to_hours(ticks):
    return f"{ticks / 20 / 60 / 60:.1f}", "hours"

def seconds_to_hours(seconds):
    return f"{seconds / 3600:.1f}", "hours"

def cm_to_km(cm):
    return f"{cm / 100_000:.3f}", "kilometers"


# General stats
# This lists queryable stats, and what translation to use for the result.
# Note that this is kind of goofy. You will call for a stat key, but the result will be translated into different units.
AVAILABLE_GENERAL_STATS = {
    ("minecraft:custom", "minecraft:deaths"): count,
    ("minecraft:custom", "minecraft:time_since_death"): ticks_to_hours,
    ("minecraft:custom", "minecraft:player_kills"): count,
    ("minecraft:custom", "minecraft:total_world_time"): ticks_to_hours,
    ("tapi:custom", "tapi:longest_session"): seconds_to_hours,
    ("minecraft:custom", "minecraft:pig_one_cm"): cm_to_km,
    ("minecraft:custom", "minecraft:sprint_one_cm"): cm_to_km,
    ("minecraft:custom", "minecraft:animals_bred"): count,
    ("minecraft:custom", "minecraft:cake_slices_eaten"): count,
    ("minecraft:custom", "minecraft:crafting_table_interaction"): count,
    ("minecraft:custom", "minecraft:traded_with_villager"): count,
    ("minecraft:custom", "minecraft:sleep_in_bed"): count,
    ("minecraft:custom", "minecraft:fish_caught"): count,

    ("minecraft:dropped", "minecraft:hopper"): count,
}


@stats_routes.route("/api/get_general_leaderboard/<category>/<path:stat_key>")
def get_stats_leaderboard(category, stat_key):
    try:
        stat_translation = AVAILABLE_GENERAL_STATS.get((category, stat_key))

        if stat_translation is None:
            return {"error": "invalid stat key"}, 400

        with sqlite3.connect(TAPI_DB_FILE) as conn:
            cursor = conn.cursor()

            cursor.execute("""
                SELECT
                    ps.player_uuid,
                    COALESCE(p.name, 'Unknown'),
                    ps.stat_value
                FROM player_statistics ps
                LEFT JOIN players p ON p.uuid = ps.player_uuid
                WHERE ps.category = ? AND ps.stat_key = ?
                ORDER BY ps.stat_value DESC
                LIMIT 250
            """, (category, stat_key))

            leaderboard = []
            units = None

            for player_uuid, player_name, stat_value in cursor.fetchall():
                translated_value, units = stat_translation(stat_value)
                leaderboard.append({
                    "uuid": player_uuid,
                    "name": player_name,
                    "value": translated_value
                })

        return jsonify({"units": units, "leaderboard": leaderboard}), 200

    except Exception:
        log.error(f"Internal error getting general leaderboard: {traceback.format_exc()}")
        return {"error": "internal error"}, 500



# Custom stats
def get_playtime_death_ratio():
    try:
        with sqlite3.connect(TAPI_DB_FILE) as conn:
            cursor = conn.cursor()

            cursor.execute("""
                SELECT
                    ps.player_uuid,
                    p.name,
                    CAST(ps.stat_value AS FLOAT) AS playtime,
                    CAST(COALESCE(ps2.stat_value, 0) AS FLOAT) AS deaths
                FROM player_statistics ps
                LEFT JOIN player_statistics ps2
                    ON ps.player_uuid = ps2.player_uuid
                    AND ps2.category = 'minecraft:custom'
                    AND ps2.stat_key = 'minecraft:deaths'
                LEFT JOIN players p
                    ON ps.player_uuid = p.uuid
                WHERE ps.category = 'minecraft:custom'
                AND ps.stat_key = 'minecraft:total_world_time'
            """)

            player_stats = []

            for player_uuid, player_name, playtime, deaths in cursor.fetchall():
                # Convert ticks to hours
                hours = playtime / 20 / 60 / 60

                # If no deaths, ratio is just their playtime
                ratio = hours if deaths == 0 else hours / deaths

                player_stats.append({
                    "uuid": player_uuid,
                    "name": player_name or "Unknown",
                    "value": f"{ratio:.1f}"
                })

            player_stats.sort(
                key=lambda x: float(x["value"]),
                reverse=True
            )

            return player_stats

    except Exception:
        log.error(f"Error calculating playtime/death ratio: {traceback.format_exc()}")
        return []


def get_colonthree_usages():
    try:
        with sqlite3.connect(TAPI_DB_FILE) as teaw_conn:
            teaw_cursor = teaw_conn.cursor()
            teaw_cursor.execute("""
                SELECT c.sender_uuid,
                       SUM(
                         (LENGTH(c.message) - LENGTH(REPLACE(c.message, ':3', ''))) / 2
                         +
                         (LENGTH(c.message) - LENGTH(REPLACE(c.message, ';3', ''))) / 2
                       ) AS total_usages
                FROM chat c
                WHERE c.type = 'chat'
                GROUP BY c.sender_uuid
                HAVING total_usages > 0
                ORDER BY total_usages DESC
                LIMIT 250
            """)
            
            leaderboard = []
            for player_uuid, count in teaw_cursor.fetchall():
                teaw_cursor.execute("SELECT name FROM players WHERE uuid = ?", (player_uuid,))
                player_name = teaw_cursor.fetchone()
                player_name = player_name[0] if player_name else "Unknown"
                
                leaderboard.append({
                    "uuid": player_uuid,
                    "name": player_name,
                    "value": count
                })
            
            return leaderboard
    except Exception:
        log.error(f"Error calculating :3 usages: {traceback.format_exc()}")
        return []


AVAILABLE_CUSTOM_STATS = {
    "PLAYTIME_DEATH_RATIO": (get_playtime_death_ratio, "avg. hours per death"),
    "COLONTHREE_USAGES": (get_colonthree_usages, "quantity")  # :3 and ;3 usages, counts multiple per message
}

@stats_routes.route("/api/get_custom_stat/<stat>")
def handle_custom_stat(stat):
    try:
        stat = stat.upper()
        if stat not in AVAILABLE_CUSTOM_STATS:
            return {"error": "invalid stat key"}, 400

        stat_function, units = AVAILABLE_CUSTOM_STATS[stat]
        
        leaderboard = stat_function()

        return jsonify({
            "units": units,
            "leaderboard": leaderboard
        }), 200

    except Exception:
        log.error(f"Internal error handling custom_stat for stat '{stat}': {traceback.format_exc()}")
        return {"error": "internal error"}, 500
