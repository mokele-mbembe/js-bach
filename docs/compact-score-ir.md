# Compact Score IR Schema v1

Schema v1 is the frozen binary representation of the written [Score IR](semantic-ir.md). Its inputs are the written measures and events after any corpus slicing and documented note errata. It preserves written pitches and time before repeat expansion. Playback compiles that score separately, using the same tempo, navigation, tie, and voice rules as corpus verification. Asset provenance, verification metadata, and audited voice mappings live in the enclosing movement asset.

`encodeScoreIR` and `decodeScoreIR` operate on `Uint8Array`. `encodeScoreIRBase64` and `decodeScoreIRBase64` carry the same bytes in standard padded Base64. The text form has no whitespace or URL-safe alphabet, and unused bits in the final Base64 digit must be zero. Browser and Node 22 decoders use the same standard APIs. [Codec source](../src/compact-score.ts) · [Primitive codec](../src/compact-score-bytes.ts)

## Envelope and compatibility

| Order | Field | Encoding |
| --- | --- | --- |
| 1 | Magic | `4a 42 49 52` in hex (`JBIR` in ASCII) |
| 2 | Wire version | `01` as a single byte |
| 3 | Required capabilities | Unsigned varint bit mask |
| 4 | Chunks through end of input | Unsigned tag, unsigned payload byte length, then exactly that many bytes |

| Capability bit | Mask | Chunk tag | Payload |
| --- | ---: | ---: | --- |
| 0 | `1` | `1` | Core, present in every file |
| 1 | `2` | `3` | Part inventory, event scope, transposition, and scoped barline fermatas |
| 2 | `4` | `5` | Lyrics, figured bass, free meter, and grace anchors |
| 3 | `8` | `7` | Alternate endings, marked jumps, and conditional repeats |
| 4 | `16` | `9` | Staff roles |

An advertised required chunk must appear exactly once. Readers reject an unadvertised known required chunk, an unknown required capability, an unknown odd chunk tag, and tag `0`. Unknown positive even tags are optional. Readers skip their declared bytes and may discard them on re-encoding, so even tags are reserved for information that can be ignored without changing the written score or its playback. An extension needed to interpret music must advertise a required capability and use an odd tag. Changes to the meaning, order, or encoding of existing fields require a new wire version. Readers that support newer versions must continue to accept v1.

The canonical writer emits chunks in increasing tag order. A reader may encounter them in any order. It applies the core first, then parts, semantics, navigation, and staff roles. For a canonical v1 score carrying only the defined chunks, decoding and re-encoding reproduces the original bytes. The v1 version does not track the npm version.

## Primitives and field rules

| Notation | Encoding |
| --- | --- |
| `u` | Unsigned integer from `0` to `2^53−1` in base-128 little-endian groups. The low seven bits of a byte carry a digit and bit 7 signals another byte. Use the shortest form. |
| `s` | Signed safe integer. The first byte has the sign in bit 0, six low magnitude bits in bits 1–6, and a continuation flag in bit 7. With continuation, a nonzero `u` carries the remaining magnitude bits. A zero magnitude with the sign bit set preserves `−0`. |
| `f64` | IEEE 754 binary64, little-endian. Only finite positive values are valid for tempo. |
| `bool` | `u` with value `0` or `1`. |
| `str` | `u` index in the core string dictionary. All dictionary and array indices are zero-based. |
| `str?` | `0` for omitted, `1` for explicitly undefined, or `2 + str` for a value. |
| `optional(X)` | `u` state `0` for omitted, `1` for explicitly undefined, or `2` followed by `X`. An empty array is a value. |
| `list(X)` | `u` count followed by that many `X` records. |
| `indexed(X)` | `u` count, then a gap `u` and an `X` payload per row. The first gap is the array index. Each subsequent gap is the index minus the preceding index minus one. Rows target distinct indices in increasing order. |
| `deltas` | Consecutive `s` differences from the previous item, starting with the previous value set to zero. Every reconstructed value is `u`-range. A negative delta preserves written order when a voice starts before the preceding event. |

A positive integer field is a `u` greater than zero. Enumerations use their listed zero-based indices encoded as `u`. The binary size limit is 32 MiB. Lists, materialized events, and cumulative budgets for repeating nested records are bounded by 1,000,000 entries. Readers check indices, counts relative to the available bytes, exact payload consumption, and structural relationships before using a payload. The playback compiler separately validates authored timelines, navigation, transposition, and ties and bounds expansion to 100,000 measure visits, 1,000,000 events, and safe integer ticks.

## Core chunk (`1`)

### Dictionaries

The chunk starts with five counted dictionaries in order. Each dictionary starts with a `u` count.

1. Strings. Each entry starts with `u = byteLength × 2 + escaped`, followed by `byteLength` UTF-8 bytes. `escaped=0` carries the string directly, including any leading U+FEFF. `escaped=1` carries the canonical `JSON.stringify` representation of the string, used when direct UTF-8 would lose a lone UTF-16 surrogate.
2. Attribute sets. Each entry is `list((key:str, value:str))`. Keys are unique and sorted lexicographically by UTF-16 code units.
3. Marks. Each entry is `kind:str`, attribute set index `u`, `text:str`, `optional(source)`. The only defined source is `ornaments`, represented by state `2` with no further bytes.
4. Note values. Each entry is `type:str?`, `optional(dots:u)`.
5. Time modifications. Each entry is `actualNotes:u`, `normalNotes:u`, `normalType:str?`, `optional(normalDots:u)`. The two counts are positive.

The canonical writer interns equal entries at their first occurrence as fields are serialized. It interns score metadata strings first, then event voice strings in written order before the measure labels, followed by all remaining references in payload order across chunks `1`, `3`, `5`, `7`, and `9`. It interns attribute keys and values in their sorted key order. It accumulates the dictionaries in memory before placing them ahead of the core data.

### Metadata, tempos, and measures

After the dictionaries, write `workNumber:str?`, `title:str?`, `composer:str?`, `partId:str`, and positive `ticksPerQuarter:u`.

The next sections are columnar. Each column is written in full before the next one.

1. `tempoCount:u`, then the tempo tick deltas, then each tempo's `beatsPerMinute:f64`.
2. `measureCount:u`, then the measure number strings, measure start tick deltas, durations `u`, and event counts `u` in four successive columns.
3. For every measure, in its written order, the measure option record below.
4. The event columns described next. There is no separate event count. The measure event counts determine the total and reconstruct measure boundaries.

Each measure option record consists of these fields in order.

| Field | Encoding |
| --- | --- |
| `repeatStart` | `optional(true)`, with no additional bytes for state `2` |
| `repeatEnd` | `optional(positive u)` |
| `implicit` | `optional(bool)` |
| `attributeChanges` | `optional(list(change))` |
| `barlineFermatas` | `optional(list((offsetTicks:u, location:u, markIndex:u)))`. Locations in order are `left`, `middle`, `right`. |

A change record consists of `offsetTicks:u`, `optional(staves:positive u)`, `optional(list(key))`, `optional(list(meter))`, and `optional(list(clef))`. The variants have these fields in order.

| Record | Fields |
| --- | --- |
| Key | `optional(staff:positive u)`, `fifths:s`, `mode:str?` |
| Meter | `optional(staff:positive u)`, `list((list(positive beats:u), beatType:positive u))` |
| Clef | `optional(staff:positive u)`, `sign:str`, `optional(line:positive u)`, `optional(octaveChange:s)`, `optional(additional:bool)` |

### Events

The event columns are flags (`u`), offset tick deltas (reset the previous value to zero at each measure), duration ticks (`u`), voice (`str`), staff (positive `u`), and pitch for notes only. After the columns, event detail records are written event by event. Within each measure the array stays in its written source order.

| Flag value | Meaning |
| ---: | --- |
| `1` | Event is a note. Without this bit it is a rest. |
| `2`, `4` | Starts or stops a tie, respectively |
| `8` | Written chord member |
| `16` | Defined grace detail follows |
| `32`, `64` | Defined note value or time modification dictionary index follows |
| `128` | Nonempty list of mark dictionary indices follows |
| `256` | Nonzero explicit-undefined mask follows |

Ties, chord membership, and grace details only apply to notes. Read flagged detail fields in order from grace `(type:str?, attributeSetIndex:u)` through note value `u`, time modification `u`, `list(markIndex:u)`, and explicit-undefined mask `u`. The mask uses `1`, `2`, `4`, and `8` for note value, time modification, chord, and grace. A mask field must not also have its corresponding value flag. Unknown bits fail. Without a marks flag, `notations` is an empty array.

For pitch, step indices `0–6` denote `C D E F G A B`. The packed code is `1 + (octave × 7 + step) × 3 + alterationIndex`, where `0–2` denote natural, sharp, and flat. The writer uses this for octaves `0–10` and alterations `0`, `1`, or `−1`, with positive zero in the natural slot. Otherwise it writes `0`, then `step:u`, `octave:u`, `alter:s`. Pitches remain written for transposing instruments.

## Part chunk (`3`)

The chunk contains `optional(list(part))`, then `indexed(part details per measure)`. A part consists of `id:str`, `name:str?`, and `optional(list((id:str, name:str, optional(midiProgram:positive u))))`. MIDI program values are `1–128`.

Each selected measure has three indexed lists, in order.

1. Event scopes targeting its events, with `partId:str?`, then `instrumentId:str?`. A rest cannot have an instrument field.
2. Attribute scopes targeting its changes, with `partId:str?`, then `optional(list(transpose))`. Each transposition is `optional(staff:positive u)`, `chromatic:s`, `optional(diatonic:s)`, `optional(octaveChange:s)`. An unscoped transposition applies to all staves in that part.
3. Barline fermata scopes targeting its fermatas, with `partId:str?`.

The writer includes rows only for owners with at least one of these properties, including explicitly undefined ones. With no part property or rows, the whole chunk and its capability are absent.

## Semantic chunk (`5`)

The payload is `indexed(semantic details per measure)`. Every included measure has the following four fields in order.

1. `indexed(optional(list(lyric)))` targeting events that own `lyrics`.
2. `optional(list(bass))` for `figuredBass`.
3. `optional(list(group))` for `graceGroups`.
4. `indexed(indexed(senzaMisura:str?))` targeting attribute changes, then meters within each change. Free meter has empty beat groups.

A lyric is `number:str?`, `name:str?`, `list(element)`. Element kind codes `0–7` correspond to `syllabic`, `text`, `elision`, `extend`, `end-line`, `end-paragraph`, `laughing`, and `humming`. Kinds `0–2` have a following `str`. Kind `3` has `optional(extendKind:u)`. Kinds `4–7` have no additional value. Extension kind codes `0–2` denote `start`, `stop`, and `continue`.

A bass is `offsetTicks:u`, `anchorEvent:u`, `optional(durationTicks:positive u)`, `partId:str?`, `optional(parentheses:bool)`, then `list(figure)`. A figure is `prefix:str?`, `number:str?`, `suffix:str?`, and `optional(extend)`, where `extend` contains `optional(extendKind:u)`. A bass anchor is a regular timed note or rest in the same part whose span contains the starting tick. Bass figures stay on the written timeline during playback.

A grace group is `anchorEvent:u`, `optional(anchorMeasureOffset:s)`, `list(eventIndex:u)`. The measure offset, if defined, is `−1` or `1`. Otherwise the principal is in the same measure. Its members are distinct grace events in increasing written order, in the same part and voice as the principal. The group tick meets the principal onset for following borrow or release for previous borrow. Its anchor meets the barline when the principal is in an adjacent measure. Borrowing attributes and chord flags are in the original event records.

## Navigation chunk (`7`)

The payload is `indexed(navigation details per measure)`. Each detail is `optional(list(ending))`, `optional(list(mark))`, then `optional(repeatAfterJump:bool)`. The conditional repeat flag, when defined, requires a backward repeat in the core measure record.

An ending is `type:u` with values `start`, `stop`, `discontinue`, then `list(positive pass:u)`, then `text:str?`. A mark starts with its `kind:u`, followed by the fields below.

| Code | Kind | Following fields |
| ---: | --- | --- |
| 0 | `segno` | Nonblank `label:str` |
| 1 | `coda` | Nonblank `label:str` |
| 2 | `dacapo` | `optional(list(positive pass:u))` |
| 3 | `dalsegno` | Nonblank `label:str`, `optional(list(positive pass:u))` |
| 4 | `tocoda` | Nonblank `label:str`, `optional(list(positive pass:u))` |
| 5 | `fine` | `optional(list(positive pass:u))` |

Pass lists, when present as values, must be nonempty and distinct. Marks for Segno and Coda address the start of the owning measure. Commands address its end. See [navigation implementation](../src/score-navigation.ts) for performed measure visits and state restoration.

## Staff-role chunk (`9`)

The chunk contains one `optional(list((partId:str, staff:positive u, role:u)))` field owned by the score. The field cannot be omitted within an advertised chunk. A defined list is nonempty, with at most one role per declared part and staff. Role values `0` and `1` denote `manual` and `pedal`. The staff number, part ID, and written event voice remain separate.

## Golden verification

The compatibility suite freezes raw binary SHA-256 values for all 105 movements from the five Stage 1 samples. It also reads independently stored pre-freeze bytes for BWV 848 Fugue, BWV 1007 Gigue, BWV 1043 Vivace, BWV 232 Kyrie eleison II, and BWV 639. The stored byte copies test the reader even if the source pipeline changes. The byte hashes guard new writes against drift.

For BWV 232, [the original Kyrie II control](../corpus/bwv232/Bach_BWV.232_03.mxl) still reproduces the frozen payload. The [revised Tier 1 score](../corpus/bwv232/kyrie-ii.mxl) uses the same Schema v1 format. It has its own performance baseline and [interval checks](../test/bwv232-kyrie-intervals.test.ts). The [source review](bwv232-sources.md) explains the musical changes.

The synthetic goldens cover wire-level edge cases including optional presence states, mixed Unicode, large and backwards tick deltas, fractional tempo, transposition, sparse semantics and navigation, and both staff roles. The tests also check skipped optional chunks and rejected required or malformed chunks. [Golden tests](../test/schema-v1-golden.test.ts) · [Real-work payloads and hashes](../test/schema-v1-golden-data.ts) · [Synthetic fixtures](../test/schema-v1-edge-data.ts)

Run `npm run verify` to check the goldens and rebuild the corpus. `npm run test:compact-browser` compiles the generated payloads in Chromium and verifies the performance hashes. The installed-package checks cover the same corpus alongside browser packaging, type resolution, and offline playback.
