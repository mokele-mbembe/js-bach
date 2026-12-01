import { invalid, maxBytes, maxItems, positive, Reader, unsigned, Writer } from "./compact-score-bytes.js";
import { scoreStaffRoles } from "./score-ir.js";
import type {
  LyricElement, MeasureIR, NotationMark, ScoreAttributeChange, ScoreEnding, ScoreFiguredBass, ScoreGraceGroup, ScoreIR, ScoreLyric,
  ScoreNavigation,
  TimeModification, WrittenNoteValue, WrittenPitch,
} from "./score-ir.js";

const magic = [0x4a, 0x42, 0x49, 0x52]; // JBIR
const version = 1;
const coreCapability = 1;
const partCapability = 2;
const semanticCapability = 4;
const navigationCapability = 8;
const staffRoleCapability = 16;
const coreChunk = 1;
const partChunk = 3;
const semanticChunk = 5;
const navigationChunk = 7;
const staffRoleChunk = 9;
const requiredChunks = [
  [coreChunk, coreCapability, "core"], [partChunk, partCapability, "part"], [semanticChunk, semanticCapability, "semantic"],
  [navigationChunk, navigationCapability, "navigation"], [staffRoleChunk, staffRoleCapability, "staff role"],
] as const;
const steps = ["C", "D", "E", "F", "G", "A", "B"] as const;
const barlineLocations = ["left", "middle", "right"] as const;
const base64Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

type Event = MeasureIR["events"][number];
type Clef = NonNullable<ScoreAttributeChange["clefs"]>[number];
type BarlineFermata = NonNullable<MeasureIR["barlineFermatas"]>[number];

function presence(object: object, key: string, value: unknown): number {
  if (!Object.hasOwn(object, key)) return 0;
  return value === undefined ? 1 : 2;
}

function writeOptional<T extends object, K extends keyof T & string>(out: Writer, object: T, key: K, write: (value: Exclude<T[K], undefined>) => void): void {
  const value = object[key];
  const state = presence(object, key, value);
  out.u(state);
  if (state === 2) write(value as Exclude<T[K], undefined>);
}

function optional<K extends string, T>(state: number, key: K, decode: () => T): Partial<Record<K, T>> {
  if (state === 0) return {};
  if (state > 2) invalid(`unknown presence state for ${key}`);
  return { [key]: state === 1 ? undefined : decode() } as Partial<Record<K, T>>;
}

function writeList<T>(out: Writer, list: readonly T[], write: (value: T) => void, budget?: ItemBudget): void {
  out.count(list.length);
  budget?.use(list.length);
  for (const value of list) write(value);
}

function readList<T>(input: Reader, minimumItemSize: number, read: () => T, budget?: ItemBudget): T[] {
  const length = input.count(minimumItemSize);
  budget?.use(length);
  return Array.from({ length }, read);
}

function lookup<T>(list: readonly T[], index: number, name: string): T {
  if (index >= list.length) invalid(`unknown ${name} index`);
  return list[index];
}

function writeBool(out: Writer, value: boolean): void {
  if (typeof value !== "boolean") invalid("expected a boolean");
  out.u(Number(value));
}

function readBool(input: Reader): boolean {
  const value = input.u();
  if (value > 1) invalid("invalid boolean");
  return value === 1;
}

class ItemBudget {
  #remaining = maxItems;

  constructor(private readonly label: string) {}

  use(size: number): void {
    if (size > this.#remaining) invalid(`cumulative ${this.label} count exceeds bounds`);
    this.#remaining -= size;
  }
}

class Table<T> {
  readonly rows: T[] = [];
  readonly #ids = new Map<string, number>();

  add(row: T, key: string): number {
    const prior = this.#ids.get(key);
    if (prior !== undefined) return prior;
    const index = this.rows.length;
    if (index >= maxItems) invalid("table limit exceeded");
    this.#ids.set(key, index);
    this.rows.push(row);
    return index;
  }
}

class WriterTables {
  readonly #strings = new Table<string>();
  readonly #attributes = new Table<number[]>();
  readonly #marks = new Table<number[]>();
  readonly #noteValues = new Table<number[]>();
  readonly #timeModifications = new Table<number[]>();
  readonly #expandedAttributes = new ItemBudget("attribute");

  string(value: string): number {
    if (typeof value !== "string") invalid("expected a string");
    return this.#strings.add(value, value);
  }

  optionalString<K extends string>(object: Partial<Record<K, string>>, key: K): number {
    const value = object[key];
    const state = presence(object, key, value);
    return state === 2 && value !== undefined ? this.string(value) + 2 : state;
  }

  attributes(record: Record<string, string>): number {
    // Sort before interning either the keys or the values, so insertion order
    // cannot affect dictionary IDs or the resulting bytes.
    const entries = Object.entries(record).sort(([a], [b]) => a < b ? -1 : a === b ? 0 : 1);
    this.#expandedAttributes.use(entries.length + 1);
    const row = [entries.length];
    for (const [key, value] of entries) row.push(this.string(key), this.string(value));
    return this.#attributes.add(row, row.join(","));
  }

  mark(mark: NotationMark): number {
    if (mark.source !== undefined && mark.source !== "ornaments") invalid("unknown notation source");
    const row = [this.string(mark.kind), this.attributes(mark.attributes), this.string(mark.text), presence(mark, "source", mark.source)];
    return this.#marks.add(row, row.join(","));
  }

  noteValue(value: WrittenNoteValue): number {
    const row = [this.optionalString(value, "type"), presence(value, "dots", value.dots)];
    if (value.dots !== undefined) row.push(unsigned(value.dots));
    return this.#noteValues.add(row, row.join(","));
  }

  timeModification(value: TimeModification): number {
    const row = [positive(value.actualNotes), positive(value.normalNotes), this.optionalString(value, "normalType"), presence(value, "normalDots", value.normalDots)];
    if (value.normalDots !== undefined) row.push(unsigned(value.normalDots));
    return this.#timeModifications.add(row, row.join(","));
  }

  write(out: Writer): void {
    writeList(out, this.#strings.rows, (value) => out.text(value));
    for (const table of [this.#attributes, this.#marks, this.#noteValues, this.#timeModifications]) {
      writeList(out, table.rows, (row) => { for (const cell of row) out.u(cell); });
    }
  }
}

function optionalString<K extends string>(input: Reader, strings: readonly string[], key: K): Partial<Record<K, string>> {
  const ref = input.u();
  if (ref === 0) return {};
  return { [key]: ref === 1 ? undefined : lookup(strings, ref - 2, "string") } as Partial<Record<K, string>>;
}

function readTables(input: Reader) {
  const strings = readList(input, 1, () => input.text());
  const readString = () => lookup(strings, input.u(), "string");
  const attributeSizes = new WeakMap<Record<string, string>, number>();
  const dictionaryAttributes = new ItemBudget("attribute");
  const attributes = readList(input, 1, () => {
    const length = input.count(2);
    dictionaryAttributes.use(length + 1);
    let previous: string | undefined;
    const entries = Array.from({ length }, (): [string, string] => {
      const key = readString();
      if (previous !== undefined && key <= previous) invalid("attribute keys must be distinct and sorted");
      previous = key;
      return [key, readString()];
    });
    const record = Object.fromEntries(entries);
    attributeSizes.set(record, length + 1);
    return record;
  });
  const marks = readList(input, 4, (): NotationMark => ({
    kind: readString(), attributes: lookup(attributes, input.u(), "attribute set"), text: readString(),
    ...optional(input.u(), "source", () => "ornaments" as const),
  }));
  const noteValues = readList(input, 2, (): WrittenNoteValue => ({
    ...optionalString(input, strings, "type"), ...optional(input.u(), "dots", () => input.u()),
  }));
  const timeModifications = readList(input, 4, (): TimeModification => ({
    actualNotes: positive(input.u()), normalNotes: positive(input.u()),
    ...optionalString(input, strings, "normalType"), ...optional(input.u(), "normalDots", () => input.u()),
  }));
  return { strings, attributes, attributeSizes, expandedAttributes: new ItemBudget("attribute"), marks, noteValues, timeModifications };
}

type ReaderTables = ReturnType<typeof readTables>;

type Indexed<T> = { index: number; value: T };

function selectRows<T>(values: readonly T[], include: (value: T) => boolean): Indexed<T>[] {
  const rows: Indexed<T>[] = [];
  for (const [index, value] of values.entries()) if (include(value)) rows.push({ index, value });
  return rows;
}

function writeIndexed<T>(out: Writer, rows: readonly Indexed<T>[], write: (value: T) => void): void {
  let next = 0;
  writeList(out, rows, ({ index, value }) => {
    out.u(index - next);
    next = index + 1;
    write(value);
  });
}

function readIndexed<T>(
  input: Reader, values: readonly T[], itemSize: number, read: (value: T, index: number) => void, label = "part row",
): number {
  const count = input.count(itemSize + 1);
  if (count > values.length) invalid(`${label} count exceeds target collection`);
  let next = 0;
  for (let row = 0; row < count; row++) {
    const gap = input.u();
    if (gap >= values.length - next) invalid(`${label} index exceeds target collection`);
    const index = next + gap;
    read(values[index], index);
    next = index + 1;
  }
  return count;
}

function midiProgram(value: number): number {
  if (positive(value) > 128) invalid("MIDI program must be between 1 and 128");
  return value;
}

function writePartExtension(tables: WriterTables, score: ScoreIR): Uint8Array | undefined {
  const rows: Indexed<{
    events: Indexed<Event>[];
    changes: Indexed<ScoreAttributeChange>[];
    fermatas: Indexed<BarlineFermata>[];
  }>[] = [];
  for (const [index, measure] of score.measures.entries()) {
    const events = selectRows(measure.events, (event) =>
      Object.hasOwn(event, "partId") || (event.kind === "note" && Object.hasOwn(event, "instrumentId")));
    const changes = selectRows(measure.attributeChanges ?? [], (change) =>
      Object.hasOwn(change, "partId") || Object.hasOwn(change, "transposes"));
    const fermatas = selectRows(measure.barlineFermatas ?? [], (fermata) => Object.hasOwn(fermata, "partId"));
    if (events.length + changes.length + fermatas.length > 0) rows.push({ index, value: { events, changes, fermatas } });
  }
  if (!Object.hasOwn(score, "parts") && rows.length === 0) return undefined;

  const out = new Writer();
  const budget = new ItemBudget("part detail");
  writeOptional(out, score, "parts", (parts) => writeList(out, parts, (part) => {
    out.u(tables.string(part.id));
    out.u(tables.optionalString(part, "name"));
    writeOptional(out, part, "instruments", (instruments) => writeList(out, instruments, (instrument) => {
      out.u(tables.string(instrument.id));
      out.u(tables.string(instrument.name));
      writeOptional(out, instrument, "midiProgram", (program) => out.u(midiProgram(program)));
    }, budget));
  }, budget));
  writeIndexed(out, rows, ({ events, changes, fermatas }) => {
    writeIndexed(out, events, (event) => {
      out.u(tables.optionalString(event, "partId"));
      out.u(event.kind === "note" ? tables.optionalString(event, "instrumentId") : 0);
    });
    writeIndexed(out, changes, (change) => {
      out.u(tables.optionalString(change, "partId"));
      writeOptional(out, change, "transposes", (transposes) => writeList(out, transposes, (transpose) => {
        writeOptional(out, transpose, "staff", (staff) => out.u(positive(staff)));
        out.s(transpose.chromatic);
        writeOptional(out, transpose, "diatonic", (diatonic) => out.s(diatonic));
        writeOptional(out, transpose, "octaveChange", (octave) => out.s(octave));
      }, budget));
    });
    writeIndexed(out, fermatas, (fermata) => out.u(tables.optionalString(fermata, "partId")));
  });
  return out.finish();
}

function readPartExtension(input: Reader, score: ScoreIR, strings: readonly string[]): void {
  const text = () => lookup(strings, input.u(), "part string");
  const budget = new ItemBudget("part detail");
  const parts = optional(input.u(), "parts", () => readList(input, 3, () => ({
    id: text(),
    ...optionalString(input, strings, "name"),
    ...optional(input.u(), "instruments", () => readList(input, 3, () => ({
      id: text(), name: text(), ...optional(input.u(), "midiProgram", () => midiProgram(input.u())),
    }), budget)),
  }), budget));
  const measureRows = readIndexed(input, score.measures, 3, (measure) => {
    const events = readIndexed(input, measure.events, 2, (event) => {
      const part = optionalString(input, strings, "partId");
      const instrument = optionalString(input, strings, "instrumentId");
      if (Object.hasOwn(instrument, "instrumentId") && event.kind !== "note") invalid("instrument on a rest");
      if (!Object.hasOwn(part, "partId") && !Object.hasOwn(instrument, "instrumentId")) invalid("empty event part row");
      Object.assign(event, part, instrument);
    });
    const changes = readIndexed(input, measure.attributeChanges ?? [], 2, (change) => {
      const part = optionalString(input, strings, "partId");
      const transposes = optional(input.u(), "transposes", () => readList(input, 4, () => ({
        ...optional(input.u(), "staff", () => positive(input.u())),
        chromatic: input.s(),
        ...optional(input.u(), "diatonic", () => input.s()),
        ...optional(input.u(), "octaveChange", () => input.s()),
      }), budget));
      if (!Object.hasOwn(part, "partId") && !Object.hasOwn(transposes, "transposes")) invalid("empty attribute part row");
      Object.assign(change, part, transposes);
    });
    const fermatas = readIndexed(input, measure.barlineFermatas ?? [], 1, (fermata) => {
      const part = optionalString(input, strings, "partId");
      if (!Object.hasOwn(part, "partId")) invalid("empty barline fermata part row");
      Object.assign(fermata, part);
    });
    if (events + changes + fermatas === 0) invalid("empty measure part row");
  });
  if (!Object.hasOwn(parts, "parts") && measureRows === 0) invalid("empty required part chunk");
  if (input.remaining !== 0) invalid("extra bytes in part chunk");
  Object.assign(score, parts);
}

function copyAttributes(attributes: Record<string, string>, tables: ReaderTables): Record<string, string> {
  // Independently limit materialized references. A small dictionary must not
  // become an arbitrarily large set of mutable records on decode.
  tables.expandedAttributes.use(tables.attributeSizes.get(attributes)!);
  return { ...attributes };
}

function copyMark(mark: NotationMark, tables: ReaderTables): NotationMark {
  return { ...mark, attributes: copyAttributes(mark.attributes, tables) };
}

const lyricKinds = ["syllabic", "text", "elision", "extend", "end-line", "end-paragraph", "laughing", "humming"] as const;
const extendTypes = ["start", "stop", "continue"] as const;
type Extend = { type?: typeof extendTypes[number] };

function writeExtend(out: Writer, extend: Extend): void {
  writeOptional(out, extend, "type", (type) => out.u(extendTypes.indexOf(type)));
}

function readExtend(input: Reader): Extend {
  return optional(input.u(), "type", () => lookup(extendTypes, input.u(), "extension type"));
}

function writeLyrics(out: Writer, tables: WriterTables, lyrics: ScoreLyric[], budget: ItemBudget): void {
  writeList(out, lyrics, (lyric) => {
    out.u(tables.optionalString(lyric, "number"));
    out.u(tables.optionalString(lyric, "name"));
    writeList(out, lyric.elements, (element) => {
      out.u(lyricKinds.indexOf(element.kind));
      if ("text" in element) out.u(tables.string(element.text));
      else if (element.kind === "extend") writeExtend(out, element);
    }, budget);
  }, budget);
}

function readLyrics(input: Reader, strings: readonly string[], budget: ItemBudget): ScoreLyric[] {
  return readList(input, 3, () => ({
    ...optionalString(input, strings, "number"),
    ...optionalString(input, strings, "name"),
    elements: readList(input, 1, (): LyricElement => {
      const kind = lookup(lyricKinds, input.u(), "lyric element");
      if (kind === "syllabic" || kind === "text" || kind === "elision") {
        return { kind, text: lookup(strings, input.u(), "lyric text") };
      }
      return kind === "extend" ? { kind, ...readExtend(input) } : { kind };
    }, budget),
  }), budget);
}

function validateBassAnchor(
  bass: ScoreFiguredBass, measure: MeasureIR, defaultPart: string, parts: ReadonlySet<string>,
): void {
  if (unsigned(bass.offsetTicks) >= measure.durationTicks) invalid("figured bass starts outside its measure");
  const anchor = measure.events[unsigned(bass.anchorEvent)];
  if (!anchor || (anchor.kind === "note" && (anchor.grace || anchor.chord)) || anchor.offsetTicks > bass.offsetTicks ||
      bass.offsetTicks >= anchor.offsetTicks + anchor.durationTicks ||
      (anchor.partId ?? defaultPart) !== (bass.partId ?? defaultPart)) {
    invalid("figured bass anchor must be a regular timed event in the same part");
  }
  if (bass.durationTicks !== undefined) {
    unsigned(measure.startTick + bass.offsetTicks + positive(bass.durationTicks));
  }
  if (bass.partId !== undefined && !parts.has(bass.partId)) invalid("unknown figured bass part");
}

function writeFiguredBass(out: Writer, tables: WriterTables, bass: ScoreFiguredBass, budget: ItemBudget): void {
  out.u(bass.offsetTicks);
  out.u(bass.anchorEvent);
  writeOptional(out, bass, "durationTicks", (duration) => out.u(positive(duration)));
  out.u(tables.optionalString(bass, "partId"));
  writeOptional(out, bass, "parentheses", (parentheses) => writeBool(out, parentheses));
  writeList(out, bass.figures, (figure) => {
    out.u(tables.optionalString(figure, "prefix"));
    out.u(tables.optionalString(figure, "number"));
    out.u(tables.optionalString(figure, "suffix"));
    writeOptional(out, figure, "extend", (extend) => writeExtend(out, extend));
  }, budget);
}

function readFiguredBass(input: Reader, strings: readonly string[], budget: ItemBudget): ScoreFiguredBass {
  return {
    offsetTicks: input.u(),
    anchorEvent: input.u(),
    ...optional(input.u(), "durationTicks", () => positive(input.u())),
    ...optionalString(input, strings, "partId"),
    ...optional(input.u(), "parentheses", () => readBool(input)),
    figures: readList(input, 4, () => ({
      ...optionalString(input, strings, "prefix"),
      ...optionalString(input, strings, "number"),
      ...optionalString(input, strings, "suffix"),
      ...optional(input.u(), "extend", () => readExtend(input)),
    }), budget),
  };
}

function adjacentMeasure(value: number): -1 | 1 {
  if (value !== -1 && value !== 1) invalid("grace group anchor must be in the same or an adjacent measure");
  return value;
}

function validateGraceGroup(group: ScoreGraceGroup, score: ScoreIR, measureIndex: number, seen: Set<number>): void {
  const relative = group.anchorMeasureOffset === undefined ? 0 : adjacentMeasure(group.anchorMeasureOffset);
  const measure = score.measures[measureIndex];
  const anchorMeasure = score.measures[measureIndex + relative];
  const anchorIndex = unsigned(group.anchorEvent);
  const anchor = anchorMeasure?.events[anchorIndex];
  if (anchor?.kind !== "note" || anchor.grace || anchor.chord) invalid("grace group anchor must be a principal note");
  if (!group.eventIndices.length) invalid("empty grace group");
  const followsAnchor = relative === -1 || (relative === 0 && anchorIndex < group.eventIndices[0]);
  const anchorTick = unsigned(anchorMeasure.startTick + anchor.offsetTicks + (followsAnchor ? anchor.durationTicks : 0));
  const boundaryTick = relative === 1 ? unsigned(measure.startTick + measure.durationTicks) : measure.startTick;
  if (relative !== 0 && anchorTick !== boundaryTick) invalid("grace group anchor does not meet the measure boundary");
  const expectedDirection = followsAnchor ? "previous" : "following";
  let attackDirection: "previous" | "following" | undefined;
  const validateAttackDirection = () => {
    if (attackDirection !== undefined && attackDirection !== expectedDirection) {
      invalid("grace group anchor contradicts the explicit steal-time direction");
    }
  };
  let previous = -1;
  for (const index of group.eventIndices) {
    const event = measure.events[unsigned(index)];
    if (index <= previous || seen.has(index)) invalid("grace group indices must be ordered and distinct");
    if (event?.kind !== "note" || !event.grace || event.durationTicks !== 0 ||
        (event.partId ?? score.partId) !== (anchor.partId ?? score.partId) || event.voice !== anchor.voice) {
      invalid("grace group member must be a grace note in its anchor's part and voice");
    }
    if (measure.startTick + event.offsetTicks !== anchorTick) {
      invalid(relative === 0 ? "grace group anchor does not meet the member's written tick" :
        "grace group member does not meet the measure boundary");
    }
    if (relative === 0 && (anchorIndex < index) !== followsAnchor) {
      invalid("grace group anchor must precede or follow all its members");
    }
    if (!event.chord) {
      validateAttackDirection();
      attackDirection = undefined;
    }
    // A grace chord borrows as a single attack. A following marker takes precedence when both are present.
    const attributes = event.grace.attributes;
    if ("steal-time-following" in attributes) attackDirection = "following";
    else if (attackDirection === undefined && "steal-time-previous" in attributes) attackDirection = "previous";
    seen.add(index);
    previous = index;
  }
  validateAttackDirection();
}

function writeSemanticExtension(tables: WriterTables, score: ScoreIR): Uint8Array | undefined {
  const rows = score.measures.flatMap((measure, index) => {
    const lyrics = selectRows(measure.events, (event) => Object.hasOwn(event, "lyrics"));
    const changes = (measure.attributeChanges ?? []).flatMap(({ meters }, changeIndex) => {
      const freeMeters = selectRows(meters ?? [], (meter) => Object.hasOwn(meter, "senzaMisura"));
      return freeMeters.length ? [{ index: changeIndex, value: freeMeters }] : [];
    });
    const hasDetails = lyrics.length > 0 || changes.length > 0 ||
      Object.hasOwn(measure, "figuredBass") || Object.hasOwn(measure, "graceGroups");
    return hasDetails ? [{ index, value: { measure, measureIndex: index, lyrics, changes } }] : [];
  });
  if (rows.length === 0) return undefined;

  const out = new Writer();
  const parts = new Set(score.parts?.map(({ id }) => id) ?? [score.partId]);
  const budget = new ItemBudget("semantic detail");
  writeIndexed(out, rows, ({ measure, measureIndex, lyrics, changes }) => {
    writeIndexed(out, lyrics, (event) =>
      writeOptional(out, event, "lyrics", (values) => writeLyrics(out, tables, values, budget)));
    writeOptional(out, measure, "figuredBass", (basses) => writeList(out, basses, (bass) => {
      validateBassAnchor(bass, measure, score.partId, parts);
      writeFiguredBass(out, tables, bass, budget);
    }, budget));
    const seen = new Set<number>();
    writeOptional(out, measure, "graceGroups", (groups) => writeList(out, groups, (group) => {
      validateGraceGroup(group, score, measureIndex, seen);
      out.u(group.anchorEvent);
      writeOptional(out, group, "anchorMeasureOffset", (offset) => out.s(adjacentMeasure(offset)));
      writeList(out, group.eventIndices, (index) => out.u(index), budget);
    }, budget));
    writeIndexed(out, changes, (meters) => writeIndexed(out, meters, (meter) => {
      if (meter.senzaMisura !== undefined && meter.groups.length) invalid("free meter cannot specify beat groups");
      out.u(tables.optionalString(meter, "senzaMisura"));
    }));
  });
  return out.finish();
}

function readSemanticExtension(input: Reader, score: ScoreIR, strings: readonly string[]): void {
  const parts = new Set(score.parts?.map(({ id }) => id) ?? [score.partId]);
  const budget = new ItemBudget("semantic detail");
  const measures = readIndexed(input, score.measures, 4, (measure, measureIndex) => {
    const lyrics = readIndexed(input, measure.events, 1, (event) => {
      const entry = optional(input.u(), "lyrics", () => readLyrics(input, strings, budget));
      if (!Object.hasOwn(entry, "lyrics")) invalid("empty lyric row");
      Object.assign(event, entry);
    }, "lyric row");
    const basses = optional(input.u(), "figuredBass", () => readList(input, 6, () => {
      const bass = readFiguredBass(input, strings, budget);
      validateBassAnchor(bass, measure, score.partId, parts);
      return bass;
    }, budget));
    const seen = new Set<number>();
    const graceGroups = optional(input.u(), "graceGroups", () => readList(input, 3, () => {
      const group = {
        anchorEvent: input.u(),
        ...optional(input.u(), "anchorMeasureOffset", () => adjacentMeasure(input.s())),
        eventIndices: readList(input, 1, () => input.u(), budget),
      };
      validateGraceGroup(group, score, measureIndex, seen);
      return group;
    }, budget));
    const changes = readIndexed(input, measure.attributeChanges ?? [], 1, (change) => {
      const meters = readIndexed(input, change.meters ?? [], 1, (meter) => {
        const free = optionalString(input, strings, "senzaMisura");
        if (!Object.hasOwn(free, "senzaMisura")) invalid("empty free meter row");
        if (free.senzaMisura !== undefined && meter.groups.length) invalid("free meter cannot specify beat groups");
        Object.assign(meter, free);
      }, "free meter row");
      if (meters === 0) invalid("empty free meter change");
    }, "free meter change");
    if (lyrics === 0 && changes === 0 && !Object.hasOwn(basses, "figuredBass") && !Object.hasOwn(graceGroups, "graceGroups")) {
      invalid("empty measure semantic row");
    }
    Object.assign(measure, basses, graceGroups);
  }, "measure semantic row");
  if (measures === 0) invalid("empty required semantic chunk");
  if (input.remaining !== 0) invalid("extra bytes in semantic chunk");
}

const endingTypes = ["start", "stop", "discontinue"] as const;
const navigationKinds = ["segno", "coda", "dacapo", "dalsegno", "tocoda", "fine"] as const;
const staffRoles = ["manual", "pedal"] as const;

function checkPasses(passes: readonly number[]): void {
  if (!passes.length || new Set(passes).size !== passes.length) invalid("invalid navigation passes");
}

function writePasses(out: Writer, passes: number[], budget: ItemBudget): void {
  checkPasses(passes);
  writeList(out, passes, (pass) => out.u(positive(pass)), budget);
}

function readPasses(input: Reader, budget: ItemBudget): number[] {
  const passes = readList(input, 1, () => positive(input.u()), budget);
  checkPasses(passes);
  return passes;
}

function writeNavigationExtension(tables: WriterTables, score: ScoreIR): Uint8Array | undefined {
  const keys = ["endings", "navigation", "repeatAfterJump"] as const;
  const rows = selectRows(score.measures, (measure) => keys.some((key) => Object.hasOwn(measure, key)));
  if (!rows.length) return undefined;
  const out = new Writer();
  const budget = new ItemBudget("navigation");
  writeIndexed(out, rows, (measure) => {
    writeOptional(out, measure, "endings", (endings) => writeList(out, endings, (ending) => {
      out.u(endingTypes.indexOf(ending.type));
      writePasses(out, ending.passes, budget);
      out.u(tables.optionalString(ending, "text"));
    }, budget));
    writeOptional(out, measure, "navigation", (navigation) => writeList(out, navigation, (mark) => {
      out.u(navigationKinds.indexOf(mark.kind));
      if (mark.kind !== "dacapo" && mark.kind !== "fine") {
        if (!("label" in mark) || !mark.label?.trim()) invalid("empty navigation label");
        out.u(tables.string(mark.label));
      }
      if (mark.kind !== "segno" && mark.kind !== "coda") writeOptional(out, mark, "passes", (passes) => writePasses(out, passes, budget));
    }, budget));
    writeOptional(out, measure, "repeatAfterJump", (value) => {
      if (measure.repeatEnd === undefined) invalid("after-jump without a backward repeat");
      writeBool(out, value);
    });
  });
  return out.finish();
}

function readNavigationExtension(input: Reader, score: ScoreIR, strings: readonly string[]): void {
  const budget = new ItemBudget("navigation");
  const rows = readIndexed(input, score.measures, 3, (measure) => {
    const endings = optional(input.u(), "endings", () => readList(input, 3, (): ScoreEnding => ({
      type: lookup(endingTypes, input.u(), "ending type"), passes: readPasses(input, budget), ...optionalString(input, strings, "text"),
    }), budget));
    const navigation = optional(input.u(), "navigation", () => readList(input, 2, (): ScoreNavigation => {
      const kind = lookup(navigationKinds, input.u(), "navigation kind");
      if (kind === "dacapo" || kind === "fine") return { kind, ...optional(input.u(), "passes", () => readPasses(input, budget)) };
      const label = lookup(strings, input.u(), "navigation label");
      if (!label.trim()) invalid("empty navigation label");
      if (kind === "segno" || kind === "coda") return { kind, label };
      return { kind, label, ...optional(input.u(), "passes", () => readPasses(input, budget)) };
    }, budget));
    const afterJump = optional(input.u(), "repeatAfterJump", () => {
      if (measure.repeatEnd === undefined) invalid("after-jump without a backward repeat");
      return readBool(input);
    });
    const fields = { ...endings, ...navigation, ...afterJump };
    if (Object.keys(fields).length === 0) invalid("empty navigation measure row");
    Object.assign(measure, fields);
  }, "navigation measure row");
  if (rows === 0) invalid("empty required navigation chunk");
  if (input.remaining !== 0) invalid("extra bytes in navigation chunk");
}

function writeStaffRoleExtension(tables: WriterTables, score: ScoreIR): Uint8Array | undefined {
  if (!Object.hasOwn(score, "staffRoles")) return undefined;
  scoreStaffRoles(score);
  const out = new Writer();
  writeOptional(out, score, "staffRoles", (roles) => writeList(out, roles, ({ partId, staff, role }) => {
    out.u(tables.string(partId));
    out.u(positive(staff));
    out.u(staffRoles.indexOf(role));
  }));
  return out.finish();
}

function readStaffRoleExtension(input: Reader, score: ScoreIR, strings: readonly string[]): void {
  const roles = optional(input.u(), "staffRoles", () => readList(input, 3, () => ({
    partId: lookup(strings, input.u(), "part ID"), staff: positive(input.u()), role: lookup(staffRoles, input.u(), "staff role"),
  })));
  if (!Object.hasOwn(roles, "staffRoles")) invalid("empty required staff role chunk");
  if (input.remaining !== 0) invalid("extra bytes in staff role chunk");
  Object.assign(score, roles);
  scoreStaffRoles(score);
}

function writeAttributeChange(out: Writer, tables: WriterTables, change: ScoreAttributeChange): void {
  out.u(change.offsetTicks);
  writeOptional(out, change, "staves", (staves) => out.u(positive(staves)));
  writeOptional(out, change, "keys", (keys) => writeList(out, keys, (key) => {
    writeOptional(out, key, "staff", (staff) => out.u(positive(staff)));
    out.s(key.fifths);
    out.u(tables.optionalString(key, "mode"));
  }));
  writeOptional(out, change, "meters", (meters) => writeList(out, meters, (meter) => {
    writeOptional(out, meter, "staff", (staff) => out.u(positive(staff)));
    writeList(out, meter.groups, (group) => {
      writeList(out, group.beats, (beats) => out.u(positive(beats)));
      out.u(positive(group.beatType));
    });
  }));
  writeOptional(out, change, "clefs", (clefs) => writeList(out, clefs, (clef) => {
    writeOptional(out, clef, "staff", (staff) => out.u(positive(staff)));
    out.u(tables.string(clef.sign));
    writeOptional(out, clef, "line", (line) => out.u(positive(line)));
    writeOptional(out, clef, "octaveChange", (octave) => out.s(octave));
    writeOptional(out, clef, "additional", (additional) => writeBool(out, additional));
  }));
}

function readAttributeChange(input: Reader, strings: readonly string[]): ScoreAttributeChange {
  const offsetTicks = input.u();
  const staves = optional(input.u(), "staves", () => positive(input.u()));
  const keys = optional(input.u(), "keys", () => readList(input, 3, () => ({
    ...optional(input.u(), "staff", () => positive(input.u())), fifths: input.s(), ...optionalString(input, strings, "mode"),
  })));
  const meters = optional(input.u(), "meters", () => readList(input, 2, () => ({
    ...optional(input.u(), "staff", () => positive(input.u())),
    groups: readList(input, 2, () => ({ beats: readList(input, 1, () => positive(input.u())), beatType: positive(input.u()) })),
  })));
  const clefs = optional(input.u(), "clefs", () => readList(input, 5, (): Clef => ({
    ...optional(input.u(), "staff", () => positive(input.u())), sign: lookup(strings, input.u(), "string"),
    ...optional(input.u(), "line", () => positive(input.u())), ...optional(input.u(), "octaveChange", () => input.s()),
    ...optional(input.u(), "additional", () => readBool(input)),
  })));
  return { offsetTicks, ...staves, ...keys, ...meters, ...clefs };
}

function writeMeasureOptions(out: Writer, tables: WriterTables, measure: MeasureIR): void {
  writeOptional(out, measure, "repeatStart", (repeatStart) => {
    if (repeatStart !== true) invalid("invalid repeat start");
  });
  writeOptional(out, measure, "repeatEnd", (repeatEnd) => out.u(positive(repeatEnd)));
  writeOptional(out, measure, "implicit", (implicit) => writeBool(out, implicit));
  writeOptional(out, measure, "attributeChanges", (changes) => writeList(out, changes, (change) => writeAttributeChange(out, tables, change)));
  writeOptional(out, measure, "barlineFermatas", (fermatas) => writeList(out, fermatas, (fermata) => {
    out.u(fermata.offsetTicks);
    out.u(barlineLocations.indexOf(fermata.location));
    out.u(tables.mark(fermata.mark));
  }));
}

function readMeasureOptions(input: Reader, tables: ReaderTables): Omit<MeasureIR, "number" | "startTick" | "durationTicks" | "events"> {
  const repeatStart = optional(input.u(), "repeatStart", () => true as const);
  const repeatEnd = optional(input.u(), "repeatEnd", () => positive(input.u()));
  const implicit = optional(input.u(), "implicit", () => readBool(input));
  const attributeChanges = optional(input.u(), "attributeChanges", () => readList(input, 5, () => readAttributeChange(input, tables.strings)));
  const barlineFermatas = optional(input.u(), "barlineFermatas", () => readList(input, 3, () => ({
    offsetTicks: input.u(), location: lookup(barlineLocations, input.u(), "barline location"),
    mark: copyMark(lookup(tables.marks, input.u(), "mark"), tables),
  })));
  return { ...repeatStart, ...repeatEnd, ...implicit, ...attributeChanges, ...barlineFermatas };
}

const eventFlag = {
  note: 1, tieStart: 2, tieStop: 4, chord: 8, grace: 16,
  noteValue: 32, timeModification: 64, notations: 128, explicitUndefined: 256,
};

const undefinedFlag = { noteValue: 1, timeModification: 2, chord: 4, grace: 8 };
const noteOnlyFlags = eventFlag.tieStart | eventFlag.tieStop | eventFlag.chord | eventFlag.grace;

function explicitUndefined(event: Event): number {
  let mask = 0;
  if (presence(event, "noteValue", event.noteValue) === 1) mask |= undefinedFlag.noteValue;
  if (presence(event, "timeModification", event.timeModification) === 1) mask |= undefinedFlag.timeModification;
  if (event.kind === "note") {
    if (presence(event, "chord", event.chord) === 1) mask |= undefinedFlag.chord;
    if (presence(event, "grace", event.grace) === 1) mask |= undefinedFlag.grace;
  }
  return mask;
}

function eventFlags(event: Event, undefinedMask: number): number {
  let flags = 0;
  if (event.kind === "note") {
    if (typeof event.tieStart !== "boolean" || typeof event.tieStop !== "boolean") invalid("invalid tie flag");
    if (event.chord !== undefined && event.chord !== true) invalid("invalid chord flag");
    flags |= eventFlag.note;
    if (event.tieStart) flags |= eventFlag.tieStart;
    if (event.tieStop) flags |= eventFlag.tieStop;
    if (event.chord) flags |= eventFlag.chord;
    if (event.grace !== undefined) flags |= eventFlag.grace;
  } else if (event.kind !== "rest") invalid("unknown event kind");
  if (event.noteValue !== undefined) flags |= eventFlag.noteValue;
  if (event.timeModification !== undefined) flags |= eventFlag.timeModification;
  if (event.notations.length > 0) flags |= eventFlag.notations;
  if (undefinedMask !== 0) flags |= eventFlag.explicitUndefined;
  return flags;
}

function readEventFlags(input: Reader): number {
  const flags = input.u();
  if (flags >= 512 || (!(flags & eventFlag.note) && (flags & noteOnlyFlags))) invalid("unknown event flags");
  return flags;
}

function writePitch(out: Writer, pitch: WrittenPitch): void {
  const step = steps.indexOf(pitch.step);
  if (step < 0) invalid("unknown pitch step");
  const octave = unsigned(pitch.octave);
  const alter = pitch.alter;
  if (octave <= 10 && Number.isInteger(alter) && Math.abs(alter) <= 1 && !Object.is(alter, -0)) {
    out.u(1 + (octave * steps.length + step) * 3 + (alter === -1 ? 2 : alter));
  } else {
    out.u(0);
    out.u(step);
    out.u(octave);
    out.s(alter);
  }
}

function readPitch(input: Reader): WrittenPitch {
  const code = input.u();
  if (code === 0) return { step: lookup(steps, input.u(), "pitch step"), octave: input.u(), alter: input.s() };
  const value = code - 1;
  const stepAndOctave = Math.floor(value / 3);
  const octave = Math.floor(stepAndOctave / steps.length);
  if (octave > 10) invalid("unknown packed pitch");
  return { step: steps[stepAndOctave % steps.length], octave, alter: value % 3 === 2 ? -1 : value % 3 };
}

function writeEventOptions(out: Writer, tables: WriterTables, event: Event, undefinedMask: number): void {
  if (event.kind === "note" && event.grace !== undefined) {
    out.u(tables.optionalString(event.grace, "type"));
    out.u(tables.attributes(event.grace.attributes));
  }
  if (event.noteValue !== undefined) out.u(tables.noteValue(event.noteValue));
  if (event.timeModification !== undefined) out.u(tables.timeModification(event.timeModification));
  if (event.notations.length > 0) writeList(out, event.notations, (mark) => out.u(tables.mark(mark)));
  if (undefinedMask !== 0) out.u(undefinedMask);
}

function readEventOptions(input: Reader, tables: ReaderTables, event: Event, flags: number): void {
  if (event.kind === "note" && (flags & eventFlag.grace)) {
    event.grace = {
      ...optionalString(input, tables.strings, "type"),
      attributes: copyAttributes(lookup(tables.attributes, input.u(), "attribute set"), tables),
    };
  }
  if (flags & eventFlag.noteValue) event.noteValue = { ...lookup(tables.noteValues, input.u(), "note value") };
  if (flags & eventFlag.timeModification) event.timeModification = { ...lookup(tables.timeModifications, input.u(), "time modification") };
  if (flags & eventFlag.notations) {
    event.notations = readList(input, 1, () => copyMark(lookup(tables.marks, input.u(), "mark"), tables));
    if (event.notations.length === 0) invalid("empty notation list with a notation flag");
  }
  if (!(flags & eventFlag.explicitUndefined)) return;
  const mask = input.u();
  if (mask === 0 || mask > 15 || (event.kind === "rest" && (mask & (undefinedFlag.chord | undefinedFlag.grace)))) {
    invalid("invalid undefined event fields");
  }
  if (mask & undefinedFlag.noteValue) {
    if (flags & eventFlag.noteValue) invalid("conflicting note value flags");
    event.noteValue = undefined;
  }
  if (mask & undefinedFlag.timeModification) {
    if (flags & eventFlag.timeModification) invalid("conflicting time modification flags");
    event.timeModification = undefined;
  }
  if (event.kind === "note") {
    if (mask & undefinedFlag.chord) {
      if (flags & eventFlag.chord) invalid("conflicting chord flags");
      event.chord = undefined;
    }
    if (mask & undefinedFlag.grace) {
      if (flags & eventFlag.grace) invalid("conflicting grace flags");
      event.grace = undefined;
    }
  }
}

function writeDeltas<T>(out: Writer, list: readonly T[], valueOf: (item: T) => number): void {
  let previous = 0;
  for (const item of list) {
    const value = unsigned(valueOf(item));
    out.s(value - previous);
    previous = value;
  }
}

function readDeltas(input: Reader, count: number): number[] {
  let previous = 0;
  return Array.from({ length: count }, () => previous = unsigned(previous + input.s()));
}

function writeCore(out: Writer, tables: WriterTables, score: ScoreIR): void {
  out.u(tables.optionalString(score, "workNumber"));
  out.u(tables.optionalString(score, "title"));
  out.u(tables.optionalString(score, "composer"));
  out.u(tables.string(score.partId));
  out.u(positive(score.ticksPerQuarter));
  out.count(score.tempoChanges.length);
  writeDeltas(out, score.tempoChanges, ({ tick }) => tick);
  for (const change of score.tempoChanges) out.tempo(change.beatsPerMinute);

  const { measures } = score;
  out.count(measures.length);
  const eventCount = measures.reduce((count, measure) => count + measure.events.length, 0);
  if (eventCount > maxItems) invalid("event count exceeds bounds");
  const events = measures.flatMap(({ events }) => events);
  const undefinedMasks = events.map(explicitUndefined);
  // Intern voices first so frequent event lanes have compact IDs even if the
  // score contains many distinct measure labels.
  for (const event of events) tables.string(event.voice);
  for (const measure of measures) out.u(tables.string(measure.number));
  writeDeltas(out, measures, ({ startTick }) => startTick);
  for (const measure of measures) out.u(measure.durationTicks);
  for (const measure of measures) out.count(measure.events.length);
  for (const measure of measures) writeMeasureOptions(out, tables, measure);

  for (const [index, event] of events.entries()) out.u(eventFlags(event, undefinedMasks[index]));
  for (const measure of measures) writeDeltas(out, measure.events, ({ offsetTicks }) => offsetTicks);
  for (const event of events) out.u(event.durationTicks);
  for (const event of events) out.u(tables.string(event.voice));
  for (const event of events) out.u(positive(event.staff));
  for (const event of events) if (event.kind === "note") writePitch(out, event.pitch);
  for (const [index, event] of events.entries()) writeEventOptions(out, tables, event, undefinedMasks[index]);
}

function readCore(input: Reader): { score: ScoreIR; strings: string[] } {
  const tables = readTables(input);
  const strings = tables.strings;
  const workNumber = optionalString(input, strings, "workNumber");
  const title = optionalString(input, strings, "title");
  const composer = optionalString(input, strings, "composer");
  const partId = lookup(strings, input.u(), "string");
  const ticksPerQuarter = positive(input.u());
  const tempoCount = input.count(9);
  const tempoChanges = readDeltas(input, tempoCount).map((tick) => ({ tick, beatsPerMinute: input.tempo() }));

  const measureCount = input.count(9);
  const numbers = Array.from({ length: measureCount }, () => lookup(strings, input.u(), "string"));
  const starts = readDeltas(input, measureCount);
  const measureDurations = Array.from({ length: measureCount }, () => input.u());
  const measureEventCounts = Array.from({ length: measureCount }, () => input.u());
  const eventCount = measureEventCounts.reduce((count, length) => {
    if (length > maxItems - count) invalid("event count exceeds bounds");
    return count + length;
  }, 0);
  const measureOptions = Array.from({ length: measureCount }, () => readMeasureOptions(input, tables));
  if (eventCount > Math.floor(input.remaining / 5)) invalid("event count exceeds payload bounds");

  const flags = Array.from({ length: eventCount }, () => readEventFlags(input));
  const offsets = measureEventCounts.flatMap((count) => readDeltas(input, count));
  const durations = Array.from({ length: eventCount }, () => input.u());
  const voices = Array.from({ length: eventCount }, () => lookup(strings, input.u(), "string"));
  const staffs = Array.from({ length: eventCount }, () => positive(input.u()));
  const events = flags.map((flag, index): Event => {
    const timed = { offsetTicks: offsets[index], durationTicks: durations[index], voice: voices[index], staff: staffs[index], notations: [] };
    if (!(flag & eventFlag.note)) return { kind: "rest", ...timed };
    return {
      kind: "note", ...timed, pitch: readPitch(input), tieStart: Boolean(flag & eventFlag.tieStart), tieStop: Boolean(flag & eventFlag.tieStop),
      ...(flag & eventFlag.chord ? { chord: true } : {}),
    };
  });
  for (const [index, event] of events.entries()) readEventOptions(input, tables, event, flags[index]);

  let eventIndex = 0;
  const measures = numbers.map((number, index): MeasureIR => {
    const end = eventIndex + measureEventCounts[index];
    const measure: MeasureIR = {
      number, startTick: starts[index], durationTicks: measureDurations[index], ...measureOptions[index], events: events.slice(eventIndex, end),
    };
    eventIndex = end;
    return measure;
  });
  if (input.remaining !== 0) invalid("extra bytes in core chunk");
  return { score: { ...workNumber, ...title, ...composer, partId, ticksPerQuarter, tempoChanges, measures }, strings };
}

/** Encode the written score as a versioned, deterministic sequence of bytes. */
export function encodeScoreIR(score: ScoreIR): Uint8Array {
  const tables = new WriterTables();
  const body = new Writer();
  writeCore(body, tables, score);
  const content = body.finish();
  const partDetails = writePartExtension(tables, score);
  const semantics = writeSemanticExtension(tables, score);
  const navigation = writeNavigationExtension(tables, score);
  const roles = writeStaffRoleExtension(tables, score);
  const metadata = new Writer();
  tables.write(metadata);
  const dictionaries = metadata.finish();

  const out = new Writer();
  for (const byte of magic) out.byte(byte);
  out.byte(version);
  const extensions = [partDetails, semantics, navigation, roles];
  out.u(coreCapability + extensions.reduce((mask, data, index) => mask + (data ? requiredChunks[index + 1][1] : 0), 0));
  out.u(coreChunk);
  out.u(dictionaries.length + content.length);
  out.raw(dictionaries);
  out.raw(content);
  for (const [index, extension] of extensions.entries()) {
    if (!extension) continue;
    out.u(requiredChunks[index + 1][0]);
    out.u(extension.length);
    out.raw(extension);
  }
  return out.finish();
}

/** Decode the score and any advertised required chunks. Unknown even-numbered chunks are optional. */
export function decodeScoreIR(bytes: Uint8Array): ScoreIR {
  const input = new Reader(bytes);
  for (const expected of magic) if (input.byte() !== expected) invalid("wrong magic header");
  if (input.byte() !== version) invalid("unsupported version");
  const capabilities = input.u();
  if (capabilities > coreCapability + partCapability + semanticCapability + navigationCapability + staffRoleCapability ||
    !(capabilities & coreCapability)) {
    invalid("unsupported required capabilities");
  }
  const chunks = new Map<number, Uint8Array>();
  while (input.remaining > 0) {
    const tag = input.u();
    const payload = input.take(input.u());
    const spec = requiredChunks.find(([chunk]) => chunk === tag);
    if (!spec) {
      if (tag === 0 || tag % 2 !== 0) invalid(`unknown required chunk ${tag}`);
      continue;
    }
    const [, capability, name] = spec;
    if (!(capabilities & capability)) invalid(`${name} chunk without its required capability`);
    if (chunks.has(tag)) invalid(`duplicate ${name} chunk`);
    chunks.set(tag, payload);
  }
  for (const [tag, capability, name] of requiredChunks) {
    if ((capabilities & capability) && !chunks.has(tag)) invalid(`missing ${name} chunk${tag === coreChunk ? "" : " for required capability"}`);
  }
  const { score, strings } = readCore(new Reader(chunks.get(coreChunk)!));
  for (const [tag, read] of [[partChunk, readPartExtension], [semanticChunk, readSemanticExtension],
    [navigationChunk, readNavigationExtension], [staffRoleChunk, readStaffRoleExtension]] as const) {
    const payload = chunks.get(tag);
    if (payload) read(new Reader(payload), score, strings);
  }
  return score;
}

export function encodeScoreIRBase64(score: ScoreIR): string {
  const bytes = encodeScoreIR(score);
  const parts: string[] = [];
  // A multiple of three keeps all padding in the last part and avoids
  // passing an unbounded number of arguments to fromCharCode.
  const chunkSize = 24 * 1024;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    parts.push(btoa(String.fromCharCode(...bytes.subarray(offset, offset + chunkSize))));
  }
  return parts.join("");
}

export function decodeScoreIRBase64(text: string): ScoreIR {
  if (text.length > Math.ceil(maxBytes / 3) * 4) invalid("base64 size limit exceeded");
  if (text.length === 0 || text.length % 4 !== 0 || /[^A-Za-z0-9+/=]/.test(text)) invalid("invalid base64");
  const padding = text.endsWith("==") ? 2 : Number(text.endsWith("="));
  const lastDataIndex = text.length - padding - 1;
  const lastDigit = base64Alphabet.indexOf(text[lastDataIndex]);
  if ((text.indexOf("=") !== (padding === 0 ? -1 : lastDataIndex + 1)) || lastDigit < 0 || lastDigit % (4 ** padding) !== 0) {
    invalid("invalid or noncanonical base64 padding");
  }
  if (text.length / 4 * 3 - padding > maxBytes) invalid("base64 size limit exceeded");
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < bytes.length; index++) bytes[index] = binary.charCodeAt(index);
  return decodeScoreIR(bytes);
}
