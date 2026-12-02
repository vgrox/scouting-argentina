"""Generate match-level analysis from a pinned StatsBomb Open Data revision."""
import argparse
import json
from pathlib import Path
from urllib.request import urlopen

REVISION = "4b73468fc5b0f1950f9f66fada70ad3a4f9327cb"
ROOT = Path(__file__).resolve().parent
FIXTURES = (
    ("3857300", "Saudi Arabia", "Group stage"),
    ("3857289", "Mexico", "Group stage"),
    ("3857264", "Poland", "Group stage"),
    ("3869151", "Australia", "Round of 16"),
    ("3869321", "Netherlands", "Quarter-final"),
    ("3869519", "Croatia", "Semi-final"),
    ("3869685", "France", "Final"),
)


def read_events(match, workspace):
    if workspace:
        return json.loads((workspace / "data" / match / "events.json").read_text())
    url = f"https://raw.githubusercontent.com/hudl/open-data/{REVISION}/data/events/{match}.json"
    with urlopen(url, timeout=30) as response:
        return json.load(response)


def milliseconds(timestamp):
    hours, minutes, seconds = timestamp.split(":")
    seconds, fraction = seconds.split(".")
    return ((int(hours) * 60 + int(minutes)) * 60 + int(seconds)) * 1000 + int(fraction)


def summarize(events, periods, teams):
    duration = {}
    stats = {team: dict(goals=0, shots=0, xg=0.0) for team in teams}
    for event in events:
        period = event["period"]
        if period not in periods:
            continue
        kind = event["type"]["name"]
        row = stats[event["team"]["name"]]
        if kind == "Half End":
            duration[period] = max(duration.get(period, 0), milliseconds(event["timestamp"]))
        elif kind == "Own Goal For":
            row["goals"] += 1
        elif kind == "Shot":
            shot = event["shot"]
            row["shots"] += 1
            row["xg"] += shot["statsbomb_xg"]
            row["goals"] += shot["outcome"]["name"] == "Goal"
    if not duration:
        return None
    if duration.keys() != set(periods):
        raise ValueError(f"Incomplete playing periods for {teams}: {list(duration)}")
    return dict(milliseconds=sum(duration.values()), teams=list(stats.values()))


def analyze(match, opponent, stage, workspace):
    events = read_events(match, workspace)
    teams = ("Argentina", opponent)
    shootout = [
        sum(event["period"] == 5 and event["team"]["name"] == team and
            event.get("shot", {}).get("outcome", {}).get("name") == "Goal" for event in events)
        for team in teams
    ] if any(event["period"] == 5 for event in events) else None
    return dict(opponent=opponent, stage=stage, shootout=shootout,
                regulation=summarize(events, (1, 2), teams),
                extraTime=summarize(events, (3, 4), teams))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workspace", type=Path, help="Read event files from an existing local full project")
    args = parser.parse_args()
    results = [analyze(*fixture, args.workspace) for fixture in FIXTURES]
    (ROOT / "summary.js").write_text(
        "window.scoutingSummary = " + json.dumps(results, indent=2, ensure_ascii=False) + ";\n",
        encoding="utf-8",
    )
