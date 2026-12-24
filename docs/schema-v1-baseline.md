# Compact Score IR Schema v1 benchmark

The Stage 1 benchmark covered 105 playable movements across five score families. All 105 written payload hashes and all 105 performance hashes matched the frozen baselines. Five representative movements and three synthetic boundary cases are also stored as independent byte fixtures. [Format specification](compact-score-ir.md) · [Golden tests](../test/schema-v1-golden.test.ts)

The Kyrie II measurements below refer to the Stage 1 edition. The [score-only control](../corpus/bwv232/Bach_BWV.232_03.mxl) reproduces those frozen bytes. Current builds use the [revised Tier 1 edition](../corpus/bwv232/kyrie-ii.mxl) with a separate performance baseline. [Kyrie II source review](bwv232-sources.md)

## Compact binary and browser decoding

Sizes are raw binary and the sum of independently compressed movement binaries at gzip-9 and Brotli-11 (generic mode). They exclude Base64, ESM wrappers, the catalogue, and the playback runtime. Chromium 158.0.8127.37 on Apple M6, arm64 macOS, decoded each Base64 payload and compiled its `Performance` nine times after three warm-ups. The last column gives the range and midpoint of the per-movement elapsed-time medians. It excludes downloading, import, audio scheduling and hash verification. The report retains separate decode and compile medians for each movement.

| Score family | Movements | Raw (B) | gzip-9 (B) | Brotli-11 (B) | Decode + compile minimum / median / maximum (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Well-Tempered Clavier | 96 | 937,573 | 225,100 | 195,054 | 0.2 / 0.4 / 1.4 |
| BWV 1007, Cello Suite No. 1 | 6 | 33,824 | 5,226 | 4,194 | 0.1 / 0.2 / 0.3 |
| BWV 1043, Vivace | 1 | 43,760 | 5,409 | 4,624 | 1.8 / 1.8 / 1.8 |
| BWV 232, Kyrie eleison II | 1 | 58,669 | 12,514 | 9,889 | 2.4 / 2.4 / 2.4 |
| BWV 639, Ich ruf zu dir | 1 | 3,880 | 1,207 | 1,087 | 0.4 / 0.4 / 0.4 |
| **All movements** | **105** | **1,077,706** | **249,456** | **214,848** | **0.1 / 0.4 / 2.4** |

## Cold first play from the npm tarball

Each row uses a fresh Chromium page against the installed CLI. Measurement starts at navigation and ends when the first oscillator is scheduled. The totals include the HTTP response bodies and headers observed by Playwright. Only the catalogue and the selected movement are requested from the corpus in each case.

| Movement | Requests | Body (B) | With headers (B) |
| --- | ---: | ---: | ---: |
| BWV 846, Prelude (default) | 16 | 47,417 | 51,290 |
| BWV 1007, Prelude | 16 | 47,375 | 51,248 |
| BWV 1043, Vivace | 18 | 59,425 | 63,784 |
| BWV 232, Kyrie eleison II | 18 | 67,905 | 72,265 |
| BWV 639, Ich ruf zu dir | 18 | 52,847 | 57,206 |

The default remains at 16 requests and adds 377 B over the 50,913 B baseline at the end of PR 10. The catalogue and prelude together still transfer 5,799 B. The UI adds 2,638 B of gzipped JavaScript and 461 B of gzipped CSS. Gzip brings the HTML response body from the previous 4,969 B to 2,200 B, offsetting 2,769 B after the markup changes. The extra headers account for 47 B. The default stays within the 52,000 B CI budget.

The solo pages defer the optional roll and mixer. The three ensemble pages load those modules for their visible channels. The dedicated loop module loads on the first loop marker, and subject entrance data loads only for the three annotated fugues. Research sidecars are requested only for movements listed by an analysis build. The five cold traces contain zero requests for loop logic, entrance data or research sidecars.

The tarball is 446,764 B and the unpacked files total 2,092,187 B. The 105 movement modules match the preceding tarball byte for byte.

## Run the same benchmark on the current corpus

In a clean checkout with Node.js 22, use the explicit benchmark mode for timing and compression measurements. Verify corpus checks each built movement with a single decode, compile, and performance hash.

```sh
npm ci
npm run verify
npm exec -- playwright install --only-shell chromium
node dist/scripts/compact-browser-check.js --benchmark
npm run pack:preview:built
npm pack --dry-run --ignore-scripts --json ./dist/npm/*.tgz > dist/npm/pack.json
npm run report:corpus -- --pack-report dist/npm/pack.json
npm run report:preview
```

The workflow archives `dist/compact-browser-report.json`, and `dist/npm/` contains `size-report.md` and `cold-playback.json` with per-resource transfer sizes. The corpus report also appears in the job summary and as Markdown and JSON artifacts. It counts strict completion by playable movement and compares exact compact and package sizes with published 0.6.0. The report verifies the files in the npm tarball against the current compact corpus manifest and sums the archived files' byte sizes. Pass `--baseline path/to/previous-corpus-report.json` to compare against a previous build. [Verification workflow](../.github/workflows/verify.yml)
