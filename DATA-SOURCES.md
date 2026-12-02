# Data sources and publication scope

Reviewed 2 December 2026 for a noncommercial public GitHub release.

## StatsBomb

The [StatsBomb Public Data User Agreement](https://github.com/hudl/open-data/blob/4b73468fc5b0f1950f9f66fada70ad3a4f9327cb/LICENSE.pdf) permits sharing research and analytical conclusions, restricts providing the underlying data to third parties (§1.2.1), and requires logo attribution (§1.4). It also restricts commercial exploitation of the data and derived analysis (§1.2.2). The [upstream README](https://github.com/hudl/open-data/tree/4b73468fc5b0f1950f9f66fada70ad3a4f9327cb) asks publishers to cite StatsBomb as the source. This release includes original fixture-level aggregation and the [StatsBomb logo from the upstream repository](https://github.com/hudl/open-data/tree/4b73468fc5b0f1950f9f66fada70ad3a4f9327cb/img) for attribution.

The public builder reads events from that pinned revision. The full local project also uses lineups, StatsBomb 360 freeze frames and match metadata for IDs 3857300, 3857289, 3857264, 3869151, 3869321, 3869519 and 3869685. Those upstream inputs and their row-level representations in dashboards, adapters, ledgers and exports stay in the local workspace. The public export contains one aggregate row per fixture.

## FIFA Training Centre

The [FIFA Training Centre terms](https://www.fifatrainingcentre.com/en/terms-of-service.php) cover data and reports as platform content (§5.1–5.3) and distinguish attributed links, prior agreement and conditional noncommercial website display (§6.1–6.4). I found no clear authorization covering a GitHub repository redistributing the report PDFs and extracted tables as reusable files. The public edition links to the [official FIFA Training Centre Match Report Hub](https://www.fifatrainingcentre.com/en/fwc2022/post-match-summaries/post-match-summary-reports.php). PDFs, physical tables, reference CSVs and copies of those tables embedded in the full local site stay in the local workspace.

## Full local workspace

With the original project and its existing inputs, run `python3 build-scouting.py` followed by `python3 build-compare.py` from the full project root. These scripts refresh the local datasets and comparison adapter. The full project also contains maintained HTML pages, the canonical match ledgers, and fixture-specific batch scripts. Serve the full project over local HTTP to open its seven original fixture pages, Compare Matches, and Tournament Overview. The public edition has a separate build and can be tested independently.
