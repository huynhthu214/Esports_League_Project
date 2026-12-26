"""
FILE: sync_standings.py
MUC DICH: Dong bo du lieu tong hop tu MongoDB -> MS SQL Server
"""

import os
import pymongo
import pyodbc
from dotenv import load_dotenv

load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), '.env'), override=False)

import re


def odbc_value(value):
    return "{" + value.replace("}", "}}") + "}"


def build_player_stats_pipeline(season_id: str) -> list:
    return [
        {"$match": {"season_id": season_id}},
        {"$sort": {"match_date": 1, "match_id": 1}},
        {"$unwind": "$teams"},
        {"$unwind": "$teams.players"},
        {
            "$addFields": {
                "teams.players.kda": {
                    "$divide": [
                        {"$add": ["$teams.players.kills", "$teams.players.assists"]},
                        {"$max": ["$teams.players.deaths", 1]},
                    ]
                },
                "teams.players.gpm": {
                    "$cond": {
                        "if":   {"$gt": ["$duration_minutes", 0]},
                        "then": {"$divide": ["$teams.players.gold", "$duration_minutes"]},
                        "else": 0,
                    }
                },
                "is_win": {
                    "$cond": {"if": {"$eq": ["$teams.result", "WIN"]}, "then": 1, "else": 0}
                },
                "team_id": "$teams.team_id",
            }
        },
        {
            "$group": {
                "_id": {
                    "player_id": "$teams.players.player_id",
                    "season_id": "$season_id",
                },
                "team_id": {"$last": "$team_id"},
                "total_matches":  {"$sum": 1},
                "total_kills":    {"$sum": "$teams.players.kills"},
                "total_deaths":   {"$sum": "$teams.players.deaths"},
                "total_assists":  {"$sum": "$teams.players.assists"},
                "total_gold":     {"$sum": "$teams.players.gold"},
                "avg_kda":        {"$avg": "$teams.players.kda"},
                "avg_gpm":        {"$avg": "$teams.players.gpm"},
                "total_wins":     {"$sum": "$is_win"},
            }
        },
        {
            "$addFields": {
                "win_rate": {
                    "$round": [
                        {"$multiply": [
                            {"$divide": ["$total_wins", {"$max": ["$total_matches", 1]}]},
                            100,
                        ]},
                        2,
                    ]
                },
                "avg_kda": {"$round": ["$avg_kda", 2]},
                "avg_gpm": {"$round": ["$avg_gpm", 2]},
            }
        },
    ]


def sync_player_season_stats(season_id: str):
    name = os.environ["SQL_DATABASE"]
    if not re.fullmatch(r"EsportsV2(?:_[A-Za-z0-9]+)?", name) or not re.fullmatch(r"[A-Za-z0-9_-]{1,10}", season_id):
        raise ValueError("Expected V2 database and season ID")
    server = os.environ["SQL_SERVER"] + "," + os.getenv("SQL_PORT", "1433")
    conn_str = (
        "DRIVER={ODBC Driver 17 for SQL Server};"
        f"SERVER={odbc_value(server)};DATABASE={name};"
        f"UID={odbc_value(os.environ['SQL_USER'])};PWD={odbc_value(os.environ['SQL_PASSWORD'])}"
    )
    mongo_client = pymongo.MongoClient(os.environ["MONGODB_URI"], serverSelectionTimeoutMS=5000)
    connection = None
    try:
        db = mongo_client.get_default_database()
        if db.name != name:
            raise ValueError("Database names must match")
        connection = pyodbc.connect(conn_str, timeout=5)
        cursor = connection.cursor()
        cursor.execute("SET XACT_ABORT ON")
        cursor.execute("SELECT SeasonID FROM Seasons WITH (UPDLOCK,HOLDLOCK) WHERE SeasonID=?", season_id)
        if not cursor.fetchone():
            raise ValueError("Unknown season")
        cursor.execute("SELECT MatchID, Revision FROM Matches WITH(HOLDLOCK) WHERE SeasonID=? AND Revision>0", season_id)
        expected = {row[0]: row[1] for row in cursor.fetchall()}
        docs = list(db.match_stats.find({"season_id": season_id}, {"match_id": 1, "revision": 1}))
        if len(docs) != len(expected) or expected != {d["match_id"]: d["revision"] for d in docs}:
            raise ValueError("Reconcile season before rebuilding")
        player_stats = list(db.match_stats.aggregate(build_player_stats_pipeline(season_id)))
        # Reset the derived cache so revoked results no longer contribute.
        cursor.execute("""UPDATE PlayerSeasonStats SET TotalMatches=0,TotalKills=0,TotalDeaths=0,
            TotalAssists=0,TotalGold=0,AvgKDA=0,AvgGPM=0,WinRate=0,LastSyncedAt=sysutcdatetime()
            WHERE SeasonID=?""", season_id)
        upsert_sql = """
            MERGE PlayerSeasonStats AS target
            USING (VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)) AS source
                (PlayerID, SeasonID, TeamID, TotalMatches,
                 TotalKills, TotalDeaths, TotalAssists, TotalGold,
                 AvgKDA, AvgGPM, WinRate)
            ON target.PlayerID = source.PlayerID
               AND target.SeasonID = source.SeasonID
            WHEN MATCHED THEN
                UPDATE SET
                    TeamID = source.TeamID,
                    TotalMatches  = source.TotalMatches,
                    TotalKills    = source.TotalKills,
                    TotalDeaths   = source.TotalDeaths,
                    TotalAssists  = source.TotalAssists,
                    TotalGold     = source.TotalGold,
                    AvgKDA        = source.AvgKDA,
                    AvgGPM        = source.AvgGPM,
                    WinRate       = source.WinRate,
                    LastSyncedAt  = SYSUTCDATETIME()
            WHEN NOT MATCHED THEN
                INSERT (PlayerID, SeasonID, TeamID, TotalMatches,
                        TotalKills, TotalDeaths, TotalAssists, TotalGold,
                        AvgKDA, AvgGPM, WinRate)
                VALUES (source.PlayerID, source.SeasonID, source.TeamID,
                        source.TotalMatches, source.TotalKills, source.TotalDeaths,
                        source.TotalAssists, source.TotalGold,
                        source.AvgKDA, source.AvgGPM, source.WinRate);
        """

        print(f"[4/4] Dang upsert {len(player_stats)} records vao SQL...")
        success_count = 0
        for rec in player_stats:
            pid     = rec["_id"]["player_id"]
            sid     = rec["_id"]["season_id"]
            tid     = rec["team_id"]
            cursor.execute(upsert_sql, (
                    pid, sid, tid,
                    int(rec.get("total_matches", 0)),
                    int(rec.get("total_kills",   0)),
                    int(rec.get("total_deaths",  0)),
                    int(rec.get("total_assists", 0)),
                    int(rec.get("total_gold",    0)),
                    float(rec.get("avg_kda",  0)),
                    float(rec.get("avg_gpm",  0)),
                    float(rec.get("win_rate", 0)),
                ))
            success_count += 1

        cursor.execute("INSERT AuditLog(Action,Resource) VALUES('batch.rebuild',?)", season_id)
        connection.commit()
        print(f"      OK Upsert thanh cong {success_count}/{len(player_stats)} records.")
        print("\nSync hoan tat! Polyglot Persistence: raw data o MongoDB -> summary o SQL.")

    except Exception:
        print("Sync failed")
        if connection:
            connection.rollback()
        raise
    finally:
        if connection: connection.close()
        mongo_client.close()


if __name__ == "__main__":
    import sys
    if len(sys.argv) != 2:
        raise SystemExit("Supply one season ID")
    season = sys.argv[1]
    sync_player_season_stats(season)