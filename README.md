# Scouting Argentina

A noncommercial football analysis project covering Argentina’s seven matches at the 2022 World Cup. The public edition compares scores, shots and expected goals, with a tournament overview, shared filter URLs and fixture-level CSV export.

![Scouting Argentina tournament overview](assets/preview.png)

## Run locally

Open [index.html](index.html) directly in a browser, or serve the folder with Python.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Open `http://127.0.0.1:8765/`. Go to [Compare matches](index.html#compare) to select two of the seven opponents. The playing-time filter also applies to the comparison and CSV.

## Rebuild the summary

Run `python3 build-summary.py` (verified with Python 3.11). It reads seven event files from the pinned StatsBomb Open Data revision over HTTPS and writes `summary.js`. If your Python installation uses its own certificate bundle, configure it with your system’s trusted CA bundle. The optional `--workspace PATH` argument reads the same event files from an existing local Scouting Argentina workspace.

The public edition runs offline after the summary has been generated. It includes fixture-level results. The original workspace’s player profiles, possession and event reviews, and FIFA reference panels use the local source files and generated payloads documented on the data sources page.

## Method

Shots are StatsBomb Shot events. Expected goals (xG) sum the source’s pre-shot probabilities, including in-match penalties. Own goals count toward the credited team’s score without adding a shot or xG. Elapsed minutes sum each eligible period’s final clock, including added time. Regulation covers periods 1 and 2, extra time covers periods 3 and 4, and shootout goals are reported separately. An em dash under extra time means the match had no eligible period. Paired values show Argentina first.

## Data and reuse

![StatsBomb](assets/statsbomb.png)

Data source is StatsBomb Open Data. See [data sources and publication scope](DATA-SOURCES.md) for the upstream revision, attribution, and which files are used by the full local project. Project code has no separate reuse license at present. Third-party assets and source data remain subject to their respective terms.
