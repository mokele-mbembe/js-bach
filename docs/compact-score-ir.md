# Experimental compact Score IR

The compact format represents the written [Score IR](semantic-ir.md), including
measure context, note and rest values, tuplet ratios, ties, ornament origins, and
fermatas. Corpus builds apply source slicing and anchored errata before encoding.
The browser decodes the written score, then uses the same repeat, tempo, tie, and
audited voice compiler as the corpus build. Voice mappings are supplied
separately from the written score. The format remains experimental until the
cross-genre samples scheduled for 0.6.x have passed validation.

The `src/compact-score.ts` module provides `encodeScoreIR`, `decodeScoreIR`,
`encodeScoreIRBase64`, and `decodeScoreIRBase64`. Binary inputs and outputs are
`Uint8Array`. The text carrier uses standard padded Base64. Both paths use
standard browser and Node 22 APIs. In this phase the preview package and demo
continue to play the existing JSON assets.

## Envelope

| Field | Encoding |
| --- | --- |
| Magic | Four ASCII bytes `JBIR` |
| Experimental version | One byte, currently `1` |
| Required capabilities | Unsigned varint bit set. Bit zero identifies the written score core. Unrecognized required capabilities cause an error. |
| Chunks | Repeated unsigned varint tag, unsigned varint byte length, then payload. Tag 1 is the required score core and appears once. Tag zero is reserved. Other odd tags are required and must be recognized. Unknown even tags are skippable. |

The core begins with local dictionaries for strings, attributes, notation
marks, note values, and time modifications. It then stores score metadata,
tempo columns, measure columns, and event columns. The measure columns hold
labels, starts, durations, and event counts, followed by optional measure
data. The event columns hold flags, offsets, durations, voices, staves, and
written pitches, followed by sparse event details. Signed deltas in tick
columns preserve score order even when a later voice returns to an earlier
tick. Integer fields use variable-length encoding and tempos use
little-endian Float64. Optional fields distinguish omission, explicit
`undefined`, and a value, including empty arrays.

Later schemas can add bounded chunks for part and transposition data or lyrics
and figured bass. New required capability bits and odd chunk tags are
available for information that affects sound or time. Even chunk tags can
carry optional data. The decoder checks chunk lengths before reading the core,
then checks counts and dictionary references within that core.

## Verify and measure

```sh
npm test
npm run build:corpus
npm run report:compact
npm run test:compact-browser
```

The corpus tests check all 96 written scores against the round-trip result and
their compiled performance hashes against the checked-in WTC baseline. The
browser check imports the decoder and compiler as native modules in Chromium
and checks the same performance hashes. The existing preview checks continue
to verify the installed package and its local CLI.

The compact report compares the written JSON, binary, Base64, and existing
playback JSON over the same movements. Size totals sum independently measured
movements, including those compressed with gzip level 9 and Brotli quality 11.
The Base64 ESM estimate includes a standalone literal export. It measures
movement data, excluding shared runtime code and package metadata. Playback
JSON retains its published attribution and analysis fields.

The Node report records the toolchain and per-movement measurements.
Chromium writes `dist/compact-browser-report.json` with the Base64
decode-and-compile latency for each movement. Timing starts from in-memory
data with warmup, so network latency and audio scheduling are outside the
measurement.
