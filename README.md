# Scouting Argentina

[Open the live demo](https://vgrox.github.io/scouting-argentina/)

A noncommercial scouting project on Argentina’s seven matches at the 2022 World Cup. The match dashboards include tactical analysis, player profiles, and detailed event and possession review.

| Stage | Match dashboard |
| --- | --- |
| Group stage | [Saudi Arabia](https://vgrox.github.io/scouting-argentina/saudi.html) |
| Group stage | [Mexico](https://vgrox.github.io/scouting-argentina/index.html) |
| Group stage | [Poland](https://vgrox.github.io/scouting-argentina/poland.html) |
| Round of 16 | [Australia](https://vgrox.github.io/scouting-argentina/australia.html) |
| Quarter-final | [Netherlands](https://vgrox.github.io/scouting-argentina/netherlands.html) |
| Semi-final | [Croatia](https://vgrox.github.io/scouting-argentina/croatia.html) |
| Final | [France](https://vgrox.github.io/scouting-argentina/france.html) |

[Compare Matches](https://vgrox.github.io/scouting-argentina/compare.html) · [Tournament Overview](https://vgrox.github.io/scouting-argentina/tournament.html)

## Run locally

From the repository root, run `python3 -m http.server 8765 --bind 127.0.0.1` and open `http://127.0.0.1:8765/`. The entry page is the Mexico match. GitHub Pages serves the dashboard files and data directly.

## Data sources

![StatsBomb](assets/statsbomb.png)

Event and 360 data are from StatsBomb. FIFA-reported figures are identified separately in the dashboards. See [data sources](DATA-SOURCES.md) for details.
