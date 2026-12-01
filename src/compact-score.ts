import { invalid, maxBytes, maxItems, positive, Reader, unsigned, Writer } from "./compact-score-bytes.js";
import type { MeasureIR, NotationMark, ScoreAttributeChange, ScoreIR, TimeModification, WrittenNoteValue, WrittenPitch } from "./score-ir.js";

const magic = [0x4a, 0x42, 0x49, 0x52]; // JBIR
const version = 1;
const requiredCapabilities = 1;
const coreChunk = 1;
const steps = ["C", "D", "E", "F", "G", "A", "B"] as const;
const barlineLocations = ["left", "middle", "right"] as const;
const base64Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

type Event = MeasureIR["events"][number];
type Clef = NonNullable<ScoreAttributeChange["clefs"]>[number];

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

function writeList<T>(out: Writer, list: readonly T[], write: (value: T) => void): void {
  out.count(list.length);
  for (const value of list) write(value);
}

function readList<T>(input: Reader, minimumItemSize: number, read: () => T): T[] {
  return Array.from({ length: input.count(minimumItemSize) }, read);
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

class AttributeBudget {
  #remaining = maxItems;

  use(size: number): void {
    if (size > this.#remaining) invalid("cumulative attribute count exceeds bounds");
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
  readonly #expandedAttributes = new AttributeBudget();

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
  const dictionaryAttributes = new AttributeBudget();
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
  return { strings, attributes, attributeSizes, expandedAttributes: new AttributeBudget(), marks, noteValues, timeModifications };
}

type ReaderTables = ReturnType<typeof readTables>;

function copyAttributes(attributes: Record<string, string>, tables: ReaderTables): Record<string, string> {
  // Independently limit materialized references. A small dictionary must not
  // become an arbitrarily large set of mutable records on decode.
  tables.expandedAttributes.use(tables.attributeSizes.get(attributes)!);
  return { ...attributes };
}

function copyMark(mark: NotationMark, tables: ReaderTables): NotationMark {
  return { ...mark, attributes: copyAttributes(mark.attributes, tables) };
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

function readCore(input: Reader): ScoreIR {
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
  return { ...workNumber, ...title, ...composer, partId, ticksPerQuarter, tempoChanges, measures };
}

/** Encode the written score as a versioned, deterministic sequence of bytes. */
export function encodeScoreIR(score: ScoreIR): Uint8Array {
  const tables = new WriterTables();
  const body = new Writer();
  writeCore(body, tables, score);
  const content = body.finish();
  const metadata = new Writer();
  tables.write(metadata);
  const dictionaries = metadata.finish();

  const out = new Writer();
  for (const byte of magic) out.byte(byte);
  out.byte(version);
  out.u(requiredCapabilities);
  out.u(coreChunk);
  out.u(dictionaries.length + content.length);
  out.raw(dictionaries);
  out.raw(content);
  return out.finish();
}

/** Decode the core chunk. Unknown even-numbered chunks are optional. */
export function decodeScoreIR(bytes: Uint8Array): ScoreIR {
  const input = new Reader(bytes);
  for (const expected of magic) if (input.byte() !== expected) invalid("wrong magic header");
  if (input.byte() !== version) invalid("unsupported version");
  if (input.u() !== requiredCapabilities) invalid("unsupported required capabilities");
  let core: Uint8Array | undefined;
  while (input.remaining > 0) {
    const tag = input.u();
    const payload = input.take(input.u());
    if (tag === coreChunk) {
      if (core !== undefined) invalid("duplicate core chunk");
      core = payload;
    } else if (tag === 0 || tag % 2 !== 0) invalid(`unknown required chunk ${tag}`);
  }
  if (core === undefined) invalid("missing core chunk");
  return readCore(new Reader(core));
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
