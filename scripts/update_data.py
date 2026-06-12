#!/usr/bin/env python3
"""Regenerate the static pool data from the shared Google Sheet."""

from __future__ import annotations

import csv
import io
import json
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import urlopen


SHEET_ID = "1ghV-XhNGUIzF_hylqhvRn4n9wyWycN0UxUijcKYyeu4"
GID = "366233638"
SOURCE_URL = f"https://docs.google.com/spreadsheets/d/{SHEET_ID}/edit?usp=sharing"
CSV_URL = f"https://docs.google.com/spreadsheets/d/{SHEET_ID}/export?format=csv&gid={GID}"
ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "data" / "pool-data.json"


def fetch_csv() -> str:
    with urlopen(CSV_URL, timeout=30) as response:
        return response.read().decode("utf-8-sig")


def to_int(value: str) -> int:
    return int(str(value).strip())


def build_payload(csv_text: str) -> dict:
    rows = list(csv.DictReader(io.StringIO(csv_text)))
    clean_rows = [row for row in rows if row.get("MatchID", "").isdigit()]

    matches_by_id = {}
    predictions = []
    for row in clean_rows:
        match_id = to_int(row["MatchID"])
        match = {
            "id": match_id,
            "group": row["Group"].strip(),
            "homeTeam": row["HomeTeam"].strip(),
            "awayTeam": row["AwayTeam"].strip(),
            "dateCapeTown": row["Date (Cape Town)"].strip(),
            "kickoffCapeTown": row["KickoffTime (Cape Town)"].strip(),
        }
        existing = matches_by_id.get(match_id)
        if existing and existing != match:
            raise ValueError(f"Match metadata mismatch for match {match_id}: {existing} != {match}")

        matches_by_id[match_id] = match
        predictions.append(
            {
                "person": row["Person"].strip(),
                "matchId": match_id,
                "homeGoals": to_int(row["HomeGoals"]),
                "awayGoals": to_int(row["AwayGoals"]),
            }
        )

    participants = sorted({prediction["person"] for prediction in predictions}, key=str.lower)
    matches = [matches_by_id[key] for key in sorted(matches_by_id)]
    expected_predictions = len(participants) * len(matches)
    if len(predictions) != expected_predictions:
        raise ValueError(f"Expected {expected_predictions} predictions, found {len(predictions)}")

    return {
        "source": {
            "title": "__MASTERSHEET_predictions",
            "url": SOURCE_URL,
            "sheetId": SHEET_ID,
            "gid": GID,
            "exportedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z"),
            "ignoredRows": len(rows) - len(clean_rows),
        },
        "participants": participants,
        "matches": matches,
        "predictions": sorted(predictions, key=lambda item: (item["person"].lower(), item["matchId"])),
    }


def main() -> None:
    payload = build_payload(fetch_csv())
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(
        f"Wrote {OUTPUT.relative_to(ROOT)} with "
        f"{len(payload['participants'])} participants, "
        f"{len(payload['matches'])} matches, "
        f"{len(payload['predictions'])} predictions"
    )


if __name__ == "__main__":
    main()
