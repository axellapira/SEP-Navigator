# SEP Navigator

An independent atlas of the Stanford Encyclopedia of Philosophy. The included snapshot covers Winter 2021. All 1,746 titles and 18,916 directed links come from the existing data.json. A link does not mean the authors agree.

## Run locally

Use Node 22.19+ and npm.

```sh
npm ci
npm run dev
```

The cover opens at the site root. Use #atlas, #speedrun or #middle-ground to go straight to a tool. Click SEP Navigator in the app header to return home. The cover uses React Bits Pro Depth Image, Staggered Text and 3D Letter Swap. The reader can move the light with the pointer, touch or arrow keys. Low-core devices and data saver use the still render. Conway’s Game of Life runs at a low tick rate while the cover is visible and starts paused under reduced motion. The live grid clips the sculpture at the hair and shoulder. Focusing or hovering over Open the atlas seeds a glider while the simulation is playing. On pointer exit the navigation buttons run nine local Life generations, then clear. Pause and reduced motion disable the effect. Each of twelve philosophical puzzles brings its illustrated cover to the centre of a five-book fan. The map preview rotates the Atlas UMAP points while visible and stays still with reduced motion. Select the article title beneath a puzzle or a book cover to explore its citation network.

The cover renders a fixed philosopher relief from generated depth and direction maps, with a white material lit by the pointer. Fixed procedural grain perturbs the surface normals and a halftone screen adds print texture. The previous cover used [Plato, Capitoline Museums MC1377](https://commons.wikimedia.org/wiki/File:Plato_Silanion_Musei_Capitolini_MC1377.png), photograph © Marie-Lan Nguyen / Wikimedia Commons, [CC BY 2.5](https://creativecommons.org/licenses/by/2.5/). The photo is encoded as WebP and rendered with an ink screen and a broken edge. The depth and surface normal maps are generated estimates derived from the photo. They control shadowing and directional lighting respectively.

The cover also uses React Bits Magnet. See [the public components’ licence](public/react-bits-license.md). The Pro components are licensed for the application. Do not redistribute them separately. Registry access is only needed to install additional components. Keep REACTBITS_LICENSE_KEY in an ignored .env.local file.

Use Ctrl K or Cmd K to search. Help links to the student guide and the original Classic desktop. The new app uses bundled fonts and libraries. Reading a full article requires access to the Stanford archive. Open the SEP link in a new tab if a browser blocks the embedded reader. Classic retains its original CDN dependencies.

## Static hosting

Run `npm run build` and publish **dist/** to a static host, including for subdirectory deployments. The repository root contains TypeScript source and cannot be served directly as the production app. No server process, accounts, subscriptions, paid model calls, or credentials are required. For zero hosting costs use a local server or stay within your host's free limits. Avoid long-lived caching for index.html and atlas.json. Classic is copied separately and its original 4.5 MB dataset isn't requested by the atlas.

## Data and performance

`npm run prepare:data` validates article paths and link endpoints, encodes links as integer pairs and computes a deterministic D3 starting position for each entry. At runtime a Web Worker owns a live force simulation for the visible nodes and links. It uses the original link distance of 25 and charge of −150. Only isolated nodes receive an additional centering force. Dragging reheats the simulation and transfers motion to neighbours up to two links away. On release every node moves freely. The worker advances one tick per animation frame after a drag and limits recoil at the current zoom level. Rendering acknowledges each frame to bound the worker queue. The renderer batches all links into one stroke during movement and caches the detailed graph once still. The build writes public/atlas.json. It is regenerated automatically for dev, build, tests and Storybook.

Canvas batches strokes and caches the atlas during movement. Detail redraws after 150 ms of inactivity. Resolution is capped at 2x and 3.2 million pixels per layer. The renderer schedules frames on demand. On smaller viewports, labels are thinned and the atlas stacks the panes vertically. Pathfinding and races treat citations as bidirectional. The article inspector and MCP citation tool retain direction.

IndexedDB holds bookmarks, notes, visits, scores, theme and collections. Local storage is the fallback. Classic saves and visits are copied on first use on the same origin. The two versions don't sync afterwards. Old visits have no timestamps and aren't assigned fictional activity dates. Use Export and Import under About and help to move between devices or origins. Activity days follow UTC. Challenge URLs encode the endpoints and filters. Scores are casual and self-reported.

## Research agents

The [setup page](public/students.html) generates a local stdio configuration. Download sep-navigator.cjs and run it with Node 22 or later. The site serves a file, not a remote endpoint. The build bundles the SDK, licenses, public graph and article vectors. From a checkout, run `npm ci` and `npm run prepare:data`, then use `node /absolute/path/to/mcp.mjs` instead.

Use `search_entries` for IDs. `similar_entries` ranks by cosine against the normalized centroid of one or more full article vectors. Filter by direct links or discoveries without a direct link. `citation_thread` follows outgoing links only, while `reading_path` permits either direction. `citations`, `compare_entries`, `bridge_reading_lists`, `plan_study_session` and `audit_reading_list` use the Winter 2021 cross-link graph. Verify interpretations in the sources.

For optional local reading, prepare the private corpus described under Updating article embeddings. With PyArrow installed, run `python3 scripts/export_mcp.py /path/to/corpus`. Use the generated `.embedding-work/mcp-config.json` for this checkout, or append `--texts /absolute/path/to/.embedding-work/mcp-text.json` to the server arguments to enable paginated `read_entry` and literal `search_passages`. This grants the connected agent access to the entire supplied library. Revisions may differ from the archive. Keep the export private. The server makes no network calls. An agent may send retrieved passages to its model provider.

## Verification

- `npm test` checks graph integrity, route restrictions, deterministic races, midpoint scoring and the MCP server over stdio.
- `npm run storybook` opens the component workshop. `npm run build-storybook` generates storybook-static/.
- `npm run build` checks TypeScript and builds the static site. Run `npx vite preview --host 127.0.0.1` to inspect it.
- Run `node tests/cover.mjs` to check relighting, Life feedback, theme switching and menu navigation. Run `node tests/design.mjs` with Chrome and the local preview on port 4173 to check the cover and app layouts at 320, 390, 820 and 1340 pixels.
- With Chrome installed, run `PREVIEW=http://127.0.0.1:4173/ node tests/browser.mjs` against that preview. This exercises two viewport sizes, including emulated touch and 2x pixel density. It logs frame intervals during synthetic zoom with a 4x CPU slowdown and saves screenshots to /tmp. These intervals are a regression signal, not real hardware benchmarks.


## Atlas navigation

Atlas opens in Meaning, a 3D map of full-text similarities. Switch to Connections for a radial tree paired with the citation graph. On phones the tree sits above the graph. Select a discipline and a topic to reveal an alphabetical wheel with one tip per article. Zoom in for denser labels or open Browse to filter the list by title. Both views share the topic and article selection. Selecting an entry from either pane highlights its branch and focuses its neighbours. Following an outside link updates the branch at the same depth. Back to graph dismisses the reader, including after navigating inside the embedded page. Browser Back and Forward step through Atlas selections and reader sessions. Links followed inside the embedded archive may add their own history steps.

Inside an Atlas filter, hollow squares have links exclusively outside the current set. The outside-only menu lists those entries. A focused network includes all direct neighbours and shows counts inside and outside the original filter. Neighbour counts deduplicate reciprocal links. The [discipline review](notes/discipline-review.md) records the archive-wide exceptions.

Run `node tests/maps.mjs` against the local preview to exercise the outside-only menu, synchronized selection, the reader and browser history.

## Map of ideas

The Atlas uses 1,746 article vectors from OpenAI’s `text-embedding-3-large`. The offline importer split the corpus into 30,816 passages and averaged their embeddings by token count. Each article vector has 3,072 dimensions. Similarity can indicate a common subject even when the authors disagree.

- **Meaning** opens in UMAP. Choose UMAP, t-SNE or PCA in the toolbar to switch projections or return from Compare axes. All three use the same normalized article vectors. Select a discipline in the legend to highlight its articles across layouts. Select it again to clear. Drag or press the arrow keys to rotate. Orbit starts a slow automatic rotation. Home resets the camera. The comparison score and rank use the original vectors.
- **Compare axes** searches 100,000 vocabulary entries. Pick a word or phrase in X, Y or Z to rank the visible articles by cosine similarity to that standalone term. Choose All three for the harmonic mean of positive similarities. An Article result with the same name uses the full article vector. A topic uses its normalized centroid. Nearby citations optionally expands a reference for two hops with 60% of each hop's weight passed to neighbours. Percentile ranks spread crowded scores out and preserve ties. Disable the option to see the linear cosine scale. For a custom axis paste 3,072 numbers or combine article vectors by URL slug with signed weights, for example `{"love":1,"justice":-1}`. The legacy editor still accepts title and link features.

**In Atlas** goes to the citation network and radial tree.

### Rebuilding the semantic index

The static build consumes `public/semantic.bin` (little-endian signed int16, 192 or 3,072 components per article, normalized after decoding) and checks the article order against `scripts/sources.json`. No inference API or article bodies are served. The source manifest records each URL path, word count and source edition. The [AiresPucrs dataset](https://huggingface.co/datasets/AiresPucrs/stanford-encyclopedia-philosophy) covers 1,737 paths. Nine gaps use specific [SEP archives](https://plato.stanford.edu/archives/). Revisions can differ from the Winter 2021 reader.

### Exploring principal components

PCA lets you enter any three component numbers from 1 to 1,745. Selecting an occupied component swaps axes. The signed cosine scores compare the same model’s standalone term embeddings with each unit component direction. Each pole shows the nearest word and phrase, with four of each available in the expanded list. These are candidate interpretations limited to the vocabulary, and low-variance components may be noisy. The variance percentages apply to the full archive even when viewing a subset.

The browser loads small pages of 16 components from `public/pca/` on demand. Each contains quantized coordinates, per-component scales, explained variance and ranked matches. The raw term vectors stay in the ignored work folder. Compare axes loads the vocabulary labels on first use and fetches the selected score pages on demand. Each page covers up to 64 terms and stores signed cosine scores rounded to four decimal places in little-endian int16 format, in archive order. Regenerate only when the corpus or model changes. From the project root, run `python scripts/vocabulary.py /path/to/corpus` to select 100,000 distinct titles, topics, words and recurring adjacent word pairs. Run `python scripts/probe_terms.py` to estimate uncached inputs. Adding `--submit` makes paid OpenAI embedding requests and resumes existing chunks. Keep the same vocabulary and optional prior axis-probe caches across retries. Run `python scripts/components.py` to fit full centered PCA and `python scripts/term_scores.py` to regenerate the article score pages offline before rebuilding the website.

Ordinary builds use the precomputed layouts and nearest-neighbour lists in `scripts/projection.json`. The build verifies its index checksum. No API key or Python environment is needed to serve or rebuild the site. To regenerate the 3D coordinates from the existing neural index locally, run `python scripts/project.py public/semantic.bin` with NumPy, SciPy, scikit-learn and the project’s Node dependencies, then `npm run build`.

### Updating article embeddings

Prepare a private local folder with the dataset's training parquet as `sep-corpus.parquet` and the nine archived HTML entries as `sep-SLUG-EDITION.html` following the table in `scripts/corpus.py`. Keep the source text outside public. Use a Python environment with numpy, scikit-learn, pyarrow, tiktoken, python-dotenv and openai. The previous 192-dimensional LSA approach remains available through `scripts/embed.py`, which overwrites the index and falls back to UMAP on build.

- `python scripts/openai_index.py plan FOLDER` counts tokens and checks the size of a single Batch API input locally. The tokenizer may fetch its vocabulary on first use.
- Only with permission for external processing and an approved budget, use `python scripts/openai_index.py submit FOLDER`. This sends the tokenized article bodies to OpenAI. It uses `OPENAI_API_KEY` from the environment or ignored `.env.local`. Use a project key with Files and Batch API access. The script estimates $0.065 per million tokens and stops above $3. Verify pricing and project queue limits first.
- `python scripts/openai_index.py collect` checks the recorded job. On completion it validates every passage and saves a token-weighted normalized candidate under `.embedding-work/`. Input and output files are set to expire after 48 hours. Collect promptly. Check the project dashboard before retrying an interrupted submission to avoid duplicate billing.
- Back up `scripts/projection.json` and run `python scripts/project.py .embedding-work/semantic.bin`. Then `node scripts/check-map.mjs .embedding-work/semantic.bin` compares nearest-neighbour rankings and 3D neighbourhood retention with the existing build. These are diagnostics. Inspect sample titles and read related passages before deciding to replace the current model.
- After accepting a candidate, keep a backup of `public/semantic.bin`, replace it with the candidate, then run `npm run build` to publish the matching coordinates to the local build. If rejecting the candidate, restore the previous projection file. Keep the source manifest, vector rows and projection in the same order.

Run offline importer tests with `PYTHONPATH=scripts python -m unittest discover -s tests -p test_embeddings.py`.

## Reading desk

Click a network node to explore its direct neighbours inside the same pane. The taxonomy remains visible and the graph header shows the selected entry. Read article opens the selected entry. The back arrow restores the previous graph layout, zoom and filters. Select a discipline and then a subgroup in the radial tree, or choose a subgroup directly from the dropdown. The graph and counts reflect links whose endpoints both belong to the selection. The arrow returns one level and the × clears the filters. Drag an article window by its title bar or resize at the bottom right. Pin one article and open another to compare them. Desktop windows cascade. On phones the same articles open in tabs. Switch windows using the taskbar. The minus button minimizes one window. Reading desk hides or restores the entire group. Close all removes all open windows and leaves bookmarks and notes intact. The desk retains up to four open articles for the session. A fifth replaces the oldest unpinned one. Run `node tests/desktop.mjs` against the preview to check multi-window behaviour and Atlas navigation. Notes, links and bookmarks refer to the original opened entry. Links followed inside Stanford's cross-origin iframe cannot update the desk's metadata. Use the Links tab to open a new article with its own notes.

The navigation dock adapts React Bits Dock. The Storybook bookshelf adapts licensed React Bits Showcase 9 with covers generated from the article data. Citation links reflect the Winter 2021 snapshot. Semantic links are derived from the text corpus described above.


## Games

Choose **Games** to open `#games`. Expand Speedrun to see the route or Middle Ground to rotate a worked example. Play starts the selected game.

## Speedrun

Speedrun opens with a random pair of articles. Start the race or shuffle to get another pair. Exclude disciplines to restrict intermediate articles. Shared links preserve these exclusions. Reach the target in as few hops as possible by following citations in either direction. Select a neighbour on the map or in the searchable list. A gold ring marks the target when it’s one hop away. The route preview shows the minimum number of hops. During play, the trail shows recent articles and the meter tracks how much closer you are to the target.

Back undoes a hop while the clock keeps running. Hint highlights a shortest next step. Finish to compare your route with a shortest path, or give up to reveal one. The fastest time on a shortest route without hints is saved locally for each challenge.


## Middle Ground

At #middle-ground, choose which of four articles sits closest to the midpoint of two clues. Each UTC day has five shared rounds. The browser saves daily progress locally. After the fifth reveal, See results shows the score and all five answers. Replay repeats the set without replacing the daily score. Sharing copies the date, score, a spoiler-free result grid and a link to the current daily game.

### 3D midpoint

The game uses 50 reviewed pairs in ten sets. Each set alternates two close pairs (below the 14th percentile of all Atlas distances) with two medium pairs, then ends with a pair beyond the median distance. The three wider pairs must also fall outside the top 10% by full-text similarity. Old links to `#middle-ground-blend` and `#middle-ground-meaning` also open the 3D game. Run `python3 scripts/map_rounds.py` to regenerate `src/map-rounds.json` from `scripts/map-pairs.txt`, the Atlas UMAP layout and the full-text vectors. The script checks the closest article across the entire archive before selecting alternatives. A pair fails review if that article changes, falls outside the top five by semantic midpoint similarity, is weakly or unevenly related to its clues, or is at least 68% of a clue’s distance from the midpoint.

Distances are Euclidean in the saved 3D coordinates. The midpoint is 0% and either clue is 100%. The nearest article earns one point. A pick within 25 percentage points of the winner earns half a point. The full-text embeddings filter puzzles during generation and never change the winner.

The reveal uses the same UMAP coordinates as Atlas. The solid line joins the clues and the dashed lines run from their midpoint to the winner and your pick. Drag or press the arrow keys to rotate. Home resets the view. Reduced motion skips the camera animation.

Each round allows 30 seconds. Toggle the clock for untimed play. Hiding the tab or opening the reader pauses the clock. Running out of time reveals the winner for zero points.
