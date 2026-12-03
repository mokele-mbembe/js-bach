import { DOMParser, onErrorStopParsing, type Element } from "@xmldom/xmldom";
import { unzipSync } from "fflate";
import { midiPitch, naturalSemitones, type LyricElement, type MeasureIR, type NotationMark, type NoteEvent,
  type ScoreAttributeChange, type ScoreEnding, type ScoreExtend, type ScoreFiguredBass, type ScoreGraceGroup,
  type ScoreInstrument, type ScoreIR, type ScoreLyric, type ScoreNavigation, type ScorePart, type ScoreTranspose,
  type TimeModification, type WrittenPitch } from "./score-ir.js";
import { createSourceFeatureInventory, type SourceFeatureReport } from "./source-features.js";

interface ImportOptions {
  onSourceFeatures?: (report: SourceFeatureReport) => void;
}

type Retain = ReturnType<typeof createSourceFeatureInventory>["retain"];

const decoder = new TextDecoder("utf-8", { fatal: true });

function rootOf(xml: string): Element {
  const document = new DOMParser({ onError: onErrorStopParsing }).parseFromString(xml, "application/xml");
  if (!document.documentElement) throw new Error("Missing XML root element");
  return document.documentElement;
}

function children(element: Element, name?: string): Element[] {
  return Array.from(element.children).filter((child) => name === undefined || child.localName === name);
}

function child(element: Element, name: string): Element | undefined {
  return children(element, name)[0];
}

function content(element: Element, name: string, retain?: Retain): string | undefined {
  const field = child(element, name);
  retain?.(field);
  return field?.textContent?.trim() || undefined;
}

function readZipEntry(archive: Uint8Array, path: string): string {
  const entries = unzipSync(archive, { filter: (entry) => entry.name === path });
  if (!Object.hasOwn(entries, path)) throw new Error(`Missing ${path} in MXL archive`);
  return decoder.decode(entries[path]);
}

export function importMxl(archive: Uint8Array, options?: ImportOptions): ScoreIR {
  return importMusicXml(readMxlMusicXml(archive), options);
}

export function readMxlMusicXml(archive: Uint8Array): string {
  const container = rootOf(readZipEntry(archive, "META-INF/container.xml"));
  const rootfiles = child(container, "rootfiles");
  const path = rootfiles && child(rootfiles, "rootfile")?.getAttribute("full-path");
  if (container.localName !== "container" || !path) {
    throw new Error("MXL container must identify the score in its first rootfile");
  }
  return readZipEntry(archive, path);
}

function integer(value: string | undefined, label: string, minimum?: number): number {
  const result = Number(value);
  if (!value || !/^[+-]?\d+$/.test(value) || !Number.isSafeInteger(result) || (minimum !== undefined && result < minimum)) {
    throw new Error(`Invalid ${label}: ${value ?? "missing"}`);
  }
  return result;
}

function safeTicks(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`Invalid tick position or duration: ${value}`);
  return value;
}

function greatestCommonDivisor(a: number, b: number): number {
  while (b !== 0) [a, b] = [b, a % b];
  return a;
}

function readPitch(pitch: Element, retain?: Retain): WrittenPitch {
  retain?.(pitch);
  const step = content(pitch, "step", retain);
  if (!step || !Object.hasOwn(naturalSemitones, step)) throw new Error(`Invalid pitch step: ${step ?? "missing"}`);
  const result: WrittenPitch = {
    step: step as WrittenPitch["step"],
    alter: integer(content(pitch, "alter", retain) ?? "0", "pitch alteration"),
    octave: integer(content(pitch, "octave", retain), "octave", 0),
  };
  const number = midiPitch(result);
  if (number < 0 || number > 127) throw new Error(`Pitch outside MIDI range: ${number}`);
  return result;
}

function readMark(mark: Element, retain?: Retain): NotationMark {
  const attributes = Object.fromEntries(Array.from(mark.attributes, ({ name, value }) => [name, value]));
  retain?.(mark, Object.keys(attributes));
  return { kind: mark.localName ?? mark.tagName, attributes, text: mark.textContent?.trim() ?? "" };
}

function readNotations(event: Element, retain?: Retain): NotationMark[] {
  return children(event, "notations").flatMap((notations) => {
    const marks = children(notations).flatMap((mark): NotationMark[] => {
      if (mark.localName === "tied") return [];
      if (mark.localName === "technical") {
        const indications = children(mark);
        if (indications.length && indications.every(({ localName }) => localName === "fingering")) return [];
      }
      if (mark.localName === "ornaments") {
        const ornaments = children(mark);
        if (ornaments.length) retain?.(mark);
        return ornaments.map((ornament) => ({ ...readMark(ornament, retain), source: "ornaments" }));
      }
      return [readMark(mark, retain)];
    });
    if (marks.length) retain?.(notations);
    return marks;
  });
}

function optionalInteger(value: string | null | undefined, label: string, minimum?: number): number | undefined {
  return value == null ? undefined : integer(value, label, minimum);
}

function optionalIntegerContent(element: Element, name: string, label: string, retain?: Retain, minimum?: number): number | undefined {
  const field = child(element, name);
  if (!field) return undefined;
  retain?.(field);
  return integer(field.textContent?.trim(), label, minimum);
}

function staffScope(element: Element, retain?: Retain): { staff?: number } {
  const staff = optionalInteger(element.getAttribute("number"), "staff number", 1);
  retain?.(element, ["number"]);
  return staff === undefined ? {} : { staff };
}

function readTransposes(element: Element, retain?: Retain): ScoreTranspose[] {
  const scopes = new Set<number | undefined>();
  return children(element, "transpose").map((transpose) => {
    if (child(transpose, "double")) throw new Error("Doubled instrument transposition is unsupported");
    const fields = children(transpose).map(({ localName }) => localName ?? "");
    if (fields.some((name) => !["chromatic", "diatonic", "octave-change"].includes(name)) || new Set(fields).size !== fields.length) {
      throw new Error("Unsupported or duplicate instrument transposition field");
    }
    const { staff } = staffScope(transpose, retain);
    if (scopes.has(staff)) throw new Error("Duplicate instrument transposition for the same staff scope");
    scopes.add(staff);
    const chromatic = integer(content(transpose, "chromatic", retain), "chromatic transposition");
    const diatonic = optionalIntegerContent(transpose, "diatonic", "diatonic transposition", retain);
    const octaveChange = optionalIntegerContent(transpose, "octave-change", "transpose octave change", retain);
    const octaveSemitones = 12 * (octaveChange ?? 0);
    if (!Number.isSafeInteger(octaveSemitones) || !Number.isSafeInteger(chromatic + octaveSemitones)) {
      throw new Error("Invalid total instrument transposition");
    }
    return { ...(staff !== undefined && { staff }), chromatic, ...(diatonic !== undefined && { diatonic }),
      ...(octaveChange !== undefined && { octaveChange }) };
  });
}

function readAttributeChange(element: Element, offsetTicks: number, partId: string | undefined, retain?: Retain): ScoreAttributeChange | undefined {
  const staves = optionalInteger(content(element, "staves", retain), "staves", 1);
  const keys = children(element, "key").flatMap((key) => {
    // Non-traditional key signatures have their own ordered accidental list.
    if (!child(key, "fifths")) return [];
    const fifths = integer(content(key, "fifths", retain), "key fifths");
    const mode = content(key, "mode", retain);
    return [{ ...staffScope(key, retain), fifths, ...(mode !== undefined && { mode }) }];
  });
  const meters = children(element, "time").map((time): NonNullable<ScoreAttributeChange["meters"]>[number] => {
    const scope = staffScope(time, retain);
    const pairs = children(time).filter(({ localName }) => localName === "beats" || localName === "beat-type");
    const free = children(time, "senza-misura");
    if (free.length > 0) {
      if (free.length !== 1 || pairs.length > 0) throw new Error("Expected a single senza-misura with no beat groups");
      retain?.(free[0]);
      return { ...scope, groups: [], senzaMisura: free[0].textContent?.trim() ?? "" };
    }
    if (pairs.length === 0 || pairs.length % 2 !== 0) throw new Error("Expected paired beats and beat-type");
    const groups = [];
    for (let index = 0; index < pairs.length; index += 2) {
      const [beats, beatType] = pairs.slice(index, index + 2);
      if (beats.localName !== "beats" || beatType.localName !== "beat-type") {
        throw new Error("Expected beats followed by beat-type");
      }
      groups.push({
        beats: (beats.textContent?.trim() ?? "").split("+").map((count) => integer(count.trim(), "beats", 1)),
        beatType: integer(beatType.textContent?.trim(), "beat-type", 1),
      });
      retain?.(beats);
      retain?.(beatType);
    }
    return { ...scope, groups };
  });
  const clefs = children(element, "clef").map((clef) => {
    const sign = content(clef, "sign", retain);
    if (!sign) throw new Error("Missing clef sign");
    const line = optionalInteger(content(clef, "line", retain), "clef line", 1);
    const octaveChange = optionalInteger(content(clef, "clef-octave-change", retain), "clef octave change");
    const additional = clef.getAttribute("additional");
    if (additional !== null && additional !== "yes" && additional !== "no") {
      throw new Error(`Invalid clef additional flag: ${additional}`);
    }
    retain?.(clef, ["additional"]);
    return {
      ...staffScope(clef, retain), sign, ...(line !== undefined && { line }), ...(octaveChange !== undefined && { octaveChange }),
      ...(additional !== null && { additional: additional === "yes" }),
    };
  });
  const transposes = readTransposes(element, retain);
  if (staves === undefined && keys.length === 0 && meters.length === 0 && clefs.length === 0 && transposes.length === 0) return undefined;
  return {
    offsetTicks,
    ...(partId !== undefined && { partId }),
    ...(staves !== undefined && { staves }),
    ...(keys.length > 0 && { keys }),
    ...(meters.length > 0 && { meters }),
    ...(clefs.length > 0 && { clefs }),
    ...(transposes.length > 0 && { transposes }),
  };
}

function readExtend(element: Element, retain?: Retain): ScoreExtend {
  const type = element.getAttribute("type");
  if (type !== null && type !== "start" && type !== "continue" && type !== "stop") {
    throw new Error(`Invalid extension type: ${type}`);
  }
  retain?.(element, ["type"]);
  return type === null ? {} : { type };
}

function readLyrics(note: Element, retain?: Retain): ScoreLyric[] {
  return children(note, "lyric").map((lyric) => {
    const number = lyric.getAttribute("number");
    const name = lyric.getAttribute("name");
    const elements: LyricElement[] = [];
    for (const item of children(lyric)) {
      const kind = item.localName;
      switch (kind) {
        case "syllabic": {
          const text = item.textContent?.trim() ?? "";
          if (text !== "single" && text !== "begin" && text !== "middle" && text !== "end") {
            throw new Error(`Invalid lyric syllabic value: ${text}`);
          }
          retain?.(item);
          elements.push({ kind, text });
          break;
        }
        case "text":
        case "elision":
          retain?.(item);
          elements.push({ kind, text: item.textContent ?? "" });
          break;
        case "extend":
          elements.push({ kind, ...readExtend(item, retain) });
          break;
        case "end-line":
        case "end-paragraph":
        case "laughing":
        case "humming":
          retain?.(item);
          elements.push({ kind });
          break;
      }
    }
    if (elements.length === 0) throw new Error("Expected lyric content");
    retain?.(lyric, ["number", "name"]);
    return { ...(number !== null && { number }), ...(name !== null && { name }), elements };
  });
}

type PendingFigure = Omit<ScoreFiguredBass, "anchorEvent" | "offsetTicks">;

function figuredBassDuration(value: string | undefined, divisions: number | undefined, ticksPerQuarter: number): number {
  if (divisions === undefined) throw new Error("Missing divisions before timed content");
  const decimal = value?.match(/^\+?(?:(\d+)(?:\.(\d*))?|\.(\d+))$/);
  if (!decimal) throw new Error(`Invalid figured-bass duration: ${value ?? "missing"}`);
  // Work in decimal units so rounding cannot turn an off-grid duration into a whole tick.
  const fraction = (decimal[2] ?? decimal[3] ?? "").replace(/0+$/, "");
  const divisor = 10n ** BigInt(fraction.length);
  const scaled = BigInt((decimal[1] ?? "0") + fraction) * BigInt(ticksPerQuarter / divisions);
  if (scaled === 0n) throw new Error(`Invalid figured-bass duration: ${value}`);
  if (scaled % divisor !== 0n) throw new Error(`Figured-bass duration is off the integer tick grid: ${value}`);
  return safeTicks(Number(scaled / divisor));
}

function readFiguredBass(element: Element, divisions: number | undefined, ticksPerQuarter: number,
  partId: string | undefined, retain?: Retain): PendingFigure {
  const figures = children(element, "figure").map((figure) => {
    for (const name of ["prefix", "figure-number", "suffix", "extend"]) {
      if (children(figure, name).length > 1) throw new Error(`Duplicate figured bass ${name}`);
    }
    const prefix = content(figure, "prefix", retain);
    const number = content(figure, "figure-number", retain);
    const suffix = content(figure, "suffix", retain);
    const extend = child(figure, "extend");
    retain?.(figure);
    return {
      ...(prefix !== undefined && { prefix }), ...(number !== undefined && { number }), ...(suffix !== undefined && { suffix }),
      ...(extend && { extend: readExtend(extend, retain) }),
    };
  });
  if (figures.length === 0) throw new Error("Expected at least one figured bass figure");
  const durations = children(element, "duration");
  if (durations.length > 1) throw new Error("Duplicate figured bass duration");
  const durationTicks = durations.length > 0
    ? figuredBassDuration(content(element, "duration", retain), divisions, ticksPerQuarter) : undefined;
  const parentheses = element.getAttribute("parentheses");
  if (parentheses !== null && parentheses !== "yes" && parentheses !== "no") throw new Error("Invalid figured bass parentheses");
  retain?.(element, ["parentheses"]);
  return {
    figures, ...(durationTicks !== undefined && { durationTicks }), ...(partId !== undefined && { partId }),
    ...(parentheses !== null && { parentheses: parentheses === "yes" }),
  };
}

function anchorFiguredBass(measure: MeasureIR, note: Pick<NoteEvent, "offsetTicks" | "durationTicks">, pending: PendingFigure[]): void {
  const anchorEvent = measure.events.length;
  let offsetTicks = note.offsetTicks;
  const figures = measure.figuredBass ??= [];
  for (const [index, figure] of pending.entries()) {
    if (figure.durationTicks === undefined && index + 1 < pending.length) {
      throw new Error("Expected a duration before the next figured bass change on the same note");
    }
    if (offsetTicks >= note.offsetTicks + note.durationTicks) {
      throw new Error("Figured bass change starts outside its anchored note");
    }
    figures.push({ ...figure, offsetTicks, anchorEvent });
    offsetTicks = safeTicks(offsetTicks + (figure.durationTicks ?? 0));
  }
  pending.length = 0;
}

function readGraceChordGroups(measures: readonly MeasureIR[], measureIndex: number): ScoreGraceGroup[] {
  const { events, startTick } = measures[measureIndex];
  const groups: ScoreGraceGroup[] = [];
  let index = 0;
  while (index < events.length) {
    const first = events[index];
    const start = index;
    if (first.kind !== "note" || !first.grace) {
      index++;
      continue;
    }
    const eventIndices: number[] = [];
    let hasChord = false;
    let borrowDirection: "previous" | "following" | undefined;
    while (index < events.length) {
      const leader = events[index];
      if (leader.kind !== "note" || !leader.grace || leader.offsetTicks !== first.offsetTicks ||
        leader.voice !== first.voice || leader.staff !== first.staff) break;
      let end = index + 1;
      let stealsFromPrevious = "steal-time-previous" in leader.grace.attributes;
      let stealsFromFollowing = "steal-time-following" in leader.grace.attributes;
      // Keep each chord intact, including tones on other staves.
      while (end < events.length) {
        const tone = events[end];
        if (tone.kind !== "note" || !tone.grace || !tone.chord) break;
        stealsFromPrevious ||= "steal-time-previous" in tone.grace.attributes;
        stealsFromFollowing ||= "steal-time-following" in tone.grace.attributes;
        end++;
      }
      // A chord specifying both directions retains both flags and links to the following principal.
      const direction = stealsFromFollowing ? "following" : stealsFromPrevious ? "previous" : undefined;
      if (direction && borrowDirection && direction !== borrowDirection) break;
      borrowDirection ??= direction;
      hasChord ||= end > index + 1;
      while (index < end) eventIndices.push(index++);
    }
    // A plain sequence is already encoded by the written zero-duration events.
    if (!hasChord) continue;
    const graceTick = startTick + first.offsetTicks;
    const sameVoice = (item: MeasureIR["events"][number]): item is NoteEvent => item.kind === "note" &&
      !item.grace && !item.chord && item.voice === first.voice && item.staff === first.staff;
    let anchorEvent = -1;
    let anchorMeasureOffset: ScoreGraceGroup["anchorMeasureOffset"];
    if (borrowDirection !== "previous") {
      const next = measures[measureIndex + 1];
      anchorEvent = events.findIndex((item, candidate) =>
        candidate >= index && sameVoice(item) && item.offsetTicks === first.offsetTicks);
      if (anchorEvent < 0 && next?.startTick === graceTick) {
        anchorEvent = next.events.findIndex((item) => sameVoice(item) && item.offsetTicks === 0);
        if (anchorEvent >= 0) anchorMeasureOffset = 1;
      }
    }
    if (anchorEvent < 0 && borrowDirection !== "following") {
      const previous = measures[measureIndex - 1];
      for (let candidate = start - 1; candidate >= 0; candidate--) {
        const item = events[candidate];
        if (!sameVoice(item) || item.offsetTicks + item.durationTicks !== first.offsetTicks) continue;
        anchorEvent = candidate;
        break;
      }
      if (anchorEvent < 0 && previous && first.offsetTicks === 0) {
        for (let candidate = previous.events.length - 1; candidate >= 0; candidate--) {
          const item = previous.events[candidate];
          if (!sameVoice(item) || item.offsetTicks + item.durationTicks !== previous.durationTicks) continue;
          anchorEvent = candidate;
          anchorMeasureOffset = -1;
          break;
        }
      }
    }
    if (anchorEvent < 0) throw new Error("Grace chord group has no principal note at this written position in its voice");
    groups.push({ eventIndices, anchorEvent, ...(anchorMeasureOffset !== undefined && { anchorMeasureOffset }) });
  }
  return groups;
}

function readTimeModification(element: Element, retain?: Retain): TimeModification {
  const actualNotes = integer(content(element, "actual-notes", retain), "actual notes", 1);
  const normalNotes = integer(content(element, "normal-notes", retain), "normal notes", 1);
  const normalType = content(element, "normal-type", retain);
  const normalDots = children(element, "normal-dot");
  if (normalDots.length > 0 && !normalType) throw new Error("Normal dots require a normal note type");
  retain?.(element);
  for (const dot of normalDots) retain?.(dot);
  return {
    actualNotes, normalNotes, ...(normalType !== undefined && { normalType }),
    ...(normalDots.length > 0 && { normalDots: normalDots.length }),
  };
}

function readPartDeclarations(root: Element, partIds: ReadonlySet<string>, retain?: Retain): Map<string, ScorePart> {
  const partList = child(root, "part-list");
  const declarations = new Map<string, ScorePart>();
  if (!partList) {
    if (partIds.size > 1) throw new Error("Multiple parts require a part list");
    return declarations;
  }
  const allInstruments = new Set<string>();
  retain?.(partList);
  for (const part of children(partList, "score-part")) {
    const id = part.getAttribute("id");
    if (!id || declarations.has(id) || !partIds.has(id)) throw new Error(`Invalid, duplicate or unmatched score-part ID: ${id ?? "missing"}`);
    const name = content(part, "part-name");
    if (name !== undefined) retain?.(child(part, "part-name"));
    const instruments = new Map<string, ScoreInstrument>();
    for (const instrument of children(part, "score-instrument")) {
      const instrumentId = instrument.getAttribute("id");
      const instrumentName = content(instrument, "instrument-name", retain);
      if (!instrumentId || /\s/.test(instrumentId) || !instrumentName || allInstruments.has(instrumentId) || partIds.has(instrumentId)) {
        throw new Error(`Invalid or duplicate score-instrument in part ${id}: ${instrumentId ?? "missing ID"}`);
      }
      allInstruments.add(instrumentId);
      retain?.(instrument, ["id"]);
      instruments.set(instrumentId, { id: instrumentId, name: instrumentName });
    }
    const midiIds = new Set<string>();
    for (const midi of children(part, "midi-instrument")) {
      const instrumentId = midi.getAttribute("id");
      const instrument = instrumentId && instruments.get(instrumentId);
      if (!instrument || midiIds.has(instrument.id)) throw new Error(`Invalid or duplicate MIDI instrument in part ${id}: ${instrumentId ?? "missing ID"}`);
      if (child(midi, "midi-unpitched")) throw new Error(`Unpitched MIDI instrument is unsupported in part ${id}`);
      midiIds.add(instrument.id);
      const program = optionalIntegerContent(midi, "midi-program", `MIDI program in part ${id}`, retain, 1);
      if (program === undefined) continue;
      if (program > 128) throw new Error(`Invalid MIDI program in part ${id}: ${program}`);
      instrument.midiProgram = program;
      retain?.(midi, ["id"]);
    }
    retain?.(part, ["id"]);
    declarations.set(id, { id, ...(name !== undefined && { name }), ...(instruments.size > 0 && { instruments: [...instruments.values()] }) });
  }
  if (partIds.size > 1) {
    for (const id of partIds) if (!declarations.has(id)) throw new Error(`Missing score-part declaration for ${id}`);
  }
  return declarations;
}

function readNoteInstrument(note: Element, instruments: readonly ScoreInstrument[], retain?: Retain): string | undefined {
  const declarations = children(note, "instrument");
  if (declarations.length === 0) {
    if (instruments.length > 1) throw new Error("Pitched notes in a multi-instrument part require an instrument ID");
    return undefined;
  }
  if (declarations.length !== 1) throw new Error("Multiple instruments on one note are unsupported");
  const declaration = declarations[0];
  const id = declaration.getAttribute("id");
  if (!id || !instruments.some((instrument) => instrument.id === id)) throw new Error(`Unknown note instrument: ${id ?? "missing ID"}`);
  retain?.(declaration, ["id"]);
  return id;
}

/** Imports aligned, pitched parts from the supported MusicXML subset. */
export function importMusicXml(xml: string, { onSourceFeatures }: ImportOptions = {}): ScoreIR {
  const root = rootOf(xml);
  if (!onSourceFeatures) return readScore(root);
  const inventory = createSourceFeatureInventory(root);
  const score = readScore(root, inventory.retain);
  onSourceFeatures(inventory.report());
  return score;
}

function readScore(root: Element, retain?: Retain): ScoreIR {
  const version = root.getAttribute("version");
  if (root.localName !== "score-partwise" || (version !== "3.1" && version !== "4.0")) {
    throw new Error("Expected a MusicXML 3.1 or 4.0 score-partwise document");
  }

  retain?.(root);
  const defaults = child(root, "defaults");
  if (defaults && child(defaults, "concert-score")) throw new Error("Concert-score notation with separate part attributes is unsupported");
  const ids = new Set<string>();
  const parts = children(root, "part").map((part) => {
    const id = part.getAttribute("id");
    if (!id) throw new Error("Missing part ID");
    if (/\s/.test(id)) throw new Error(`Invalid part ID: ${id}`);
    if (ids.has(id)) throw new Error(`Duplicate part ID: ${id}`);
    ids.add(id);
    const measures = children(part, "measure");
    if (measures.length === 0) throw new Error(`Part ${id} has no measures`);
    retain?.(part, ["id"]);
    return { id, measures };
  });
  if (parts.length === 0) throw new Error("Expected at least one part");
  const multipart = parts.length > 1;
  const declarations = readPartDeclarations(root, ids, multipart ? retain : undefined);
  if (!multipart && (declarations.get(parts[0].id)?.instruments?.length ?? 0) > 1) {
    throw new Error("Multiple instruments in a single-part score are unsupported");
  }

  // Take the least common multiple so changes in divisions never require rounding.
  const divisionsByElement = new Map<Element, number>();
  let ticksPerQuarter = 1;
  for (const { id, measures } of parts) {
    for (const measure of measures) {
      try {
        for (const attributes of children(measure, "attributes")) {
          const divisions = child(attributes, "divisions");
          if (!divisions) continue;
          const value = integer(divisions.textContent?.trim(), "divisions", 1);
          retain?.(divisions);
          divisionsByElement.set(attributes, value);
          ticksPerQuarter = safeTicks((ticksPerQuarter / greatestCommonDivisor(ticksPerQuarter, value)) * value);
        }
      } catch (cause) {
        throw measureError(id, measure.getAttribute("number"), cause);
      }
    }
  }

  const work = child(root, "work");
  const identification = child(root, "identification");
  const composer = identification && children(identification, "creator").find((creator) => creator.getAttribute("type") === "composer");
  const workNumber = work && content(work, "work-number", retain);
  const title = content(root, "movement-title", retain) ?? (work && content(work, "work-title", retain));
  retain?.(composer, ["type"]);
  const timing = { ticksPerQuarter, divisionsByElement };
  const [primary, ...secondary] = parts;
  const first = readPart(primary, declarations.get(primary.id)?.instruments ?? [], timing, multipart, retain);
  for (const part of secondary) {
    const data = readPart(part, declarations.get(part.id)?.instruments ?? [], timing, true, retain);
    mergePart(first, data, part.id);
  }
  return {
    workNumber,
    title,
    composer: composer?.textContent?.trim(),
    partId: primary.id,
    ...(multipart && { parts: parts.map(({ id }) => declarations.get(id)!) }),
    ticksPerQuarter,
    tempoChanges: first.tempoChanges,
    measures: first.measures,
  };
}

type PartData = Pick<ScoreIR, "measures" | "tempoChanges">;

const jumpAttributes = ["segno", "coda", "dacapo", "dalsegno", "tocoda", "fine"] as const;

function readPasses(value: string, context: string): number[] {
  const passes = value.split(",").map((pass) => integer(pass.trim(), `${context} pass`, 1));
  if (new Set(passes).size !== passes.length) throw new Error(`Duplicate ${context} pass`);
  return passes;
}

function readEnding(element: Element, location: string, retain?: Retain): ScoreEnding {
  const type = element.getAttribute("type");
  if ((type === "start" && location !== "left") || ((type === "stop" || type === "discontinue") && location !== "right")) {
    throw new Error("Ending must start at a left barline and close at a right barline");
  }
  if (type !== "start" && type !== "stop" && type !== "discontinue") throw new Error(`Invalid ending type ${type}`);
  const passes = readPasses(element.getAttribute("number") ?? "", "ending");
  const text = element.textContent?.trim();
  retain?.(element, ["number", "type"]);
  return { type, passes, ...(text && { text }) };
}

function navigationLabel(value: string, kind: string): string {
  const label = value.trim().replace(/\s+/gu, " ");
  if (!label) throw new Error(`Expected a ${kind} playback label`);
  return label;
}

function readSoundNavigation(sound: Element): ScoreNavigation[] {
  const timeOnly = sound.getAttribute("time-only")?.trim().replace(/\s+/gu, " ");
  const passes = timeOnly === undefined ? undefined : readPasses(timeOnly, "time-only");
  if (passes && (!/^[1-9]\d*(?:, ?[1-9]\d*)*$/.test(timeOnly!) || passes.some((pass, index) => index > 0 && pass <= passes[index - 1]))) {
    throw new Error("time-only must list positive pass numbers in ascending order");
  }
  return jumpAttributes.flatMap((kind): ScoreNavigation[] => {
    const value = sound.getAttribute(kind);
    if (value === null) return [];
    if (kind === "dacapo" || kind === "fine") {
      if (value !== "yes") throw new Error(`Only ${kind}="yes" is supported`);
      return [{ kind, ...(passes && { passes }) }];
    }
    const label = navigationLabel(value, kind);
    if (kind === "segno" || kind === "coda") {
      if (passes) throw new Error(`A ${kind} target cannot be conditional`);
      return [{ kind, label }];
    }
    return [{ kind, label, ...(passes && { passes }) }];
  });
}

type TimedNavigation = { mark: ScoreNavigation; offset: number | "end" };

function applyBarlineNavigation(measures: MeasureIR[], rows: TimedNavigation[][], partId: string): void {
  for (const [index, row] of rows.entries()) {
    const measure = measures[index];
    for (const { mark, offset } of row) {
      const tick = offset === "end" ? measure.durationTicks : offset;
      const target = mark.kind === "segno" || mark.kind === "coda";
      const owner = tick === 0 ? measures[index - Number(!target)] :
        tick === measure.durationTicks ? measures[index + Number(target)] : undefined;
      if (!owner) throw measureError(partId, measure.number, new Error(`${mark.kind} must be at a playable measure boundary`));
      (owner.navigation ??= []).push(mark);
    }
  }
}

function soundPosition(sound: Element, direction: Element, cursor: number, divisions: number | undefined,
  ticksPerQuarter: number, retain?: Retain): number {
  const offsets = children(sound, "offset");
  const directionOffsets = direction === sound ? [] : children(direction, "offset");
  if (offsets.length > 1 || directionOffsets.length > 1) throw new Error("Multiple playback offsets");
  const [directionOffset] = directionOffsets;
  const affectsSound = directionOffset?.getAttribute("sound");
  if (affectsSound != null && affectsSound !== "yes" && affectsSound !== "no") throw new Error("Invalid direction offset sound flag");
  const active = offsets[0] ?? (affectsSound === "yes" ? directionOffset : undefined);
  if (!active) return cursor;
  if (divisions === undefined) throw new Error("Missing divisions before playback offset");
  retain?.(active, active === directionOffset ? ["sound"] : []);
  return safeTicks(cursor + integer(active.textContent?.trim(), "playback offset") * (ticksPerQuarter / divisions));
}

function mergePart(first: PartData, part: PartData, id: string): void {
  if (part.measures.length !== first.measures.length) throw new Error(`Part ${id} has a different measure count`);
  const repeatsInPart = part.measures.some(({ repeatStart, repeatEnd }) => repeatStart || repeatEnd !== undefined);
  const endingsInPart = part.measures.some(({ endings }) => endings !== undefined);
  const eventOffsets = first.measures.map(({ events }) => events.length);
  for (const [index, measure] of part.measures.entries()) {
    const shared = first.measures[index];
    try {
      if (measure.number !== shared.number) throw new Error(`Expected aligned measure number ${shared.number}`);
      if (measure.durationTicks !== shared.durationTicks) throw new Error(`Expected aligned duration ${shared.durationTicks}, got ${measure.durationTicks}`);
      if (Boolean(measure.implicit) !== Boolean(shared.implicit)) throw new Error("Parts disagree on the implicit measure flag");
      if (repeatsInPart && (measure.repeatStart !== shared.repeatStart || measure.repeatEnd !== shared.repeatEnd ||
        measure.repeatAfterJump !== shared.repeatAfterJump)) {
        throw new Error("Parts disagree on the repeat schedule");
      }
      if (endingsInPart && JSON.stringify(measure.endings?.map(({ type, passes }) => [type, passes])) !==
        JSON.stringify(shared.endings?.map(({ type, passes }) => [type, passes]))) throw new Error("Parts disagree on alternate endings");
      for (const mark of measure.navigation ?? []) {
        if (!shared.navigation?.some((candidate) => JSON.stringify(candidate) === JSON.stringify(mark))) {
          throw new Error("Parts disagree on jump navigation");
        }
      }
    } catch (cause) {
      throw measureError(id, measure.number, cause);
    }
    const eventOffset = eventOffsets[index];
    for (const event of measure.events) shared.events.push(event);
    if (measure.attributeChanges) (shared.attributeChanges ??= []).push(...measure.attributeChanges);
    if (measure.barlineFermatas) (shared.barlineFermatas ??= []).push(...measure.barlineFermatas);
    if (measure.figuredBass) (shared.figuredBass ??= []).push(...measure.figuredBass.map((figure) =>
      ({ ...figure, anchorEvent: figure.anchorEvent + eventOffset })));
    if (measure.graceGroups) (shared.graceGroups ??= []).push(...measure.graceGroups.map((group) => ({
      ...group,
      anchorEvent: group.anchorEvent + eventOffsets[index + (group.anchorMeasureOffset ?? 0)],
      eventIndices: group.eventIndices.map((eventIndex) => eventIndex + eventOffset),
    })));
    shared.attributeChanges?.sort((a, b) => a.offsetTicks - b.offsetTicks);
  }
  const tempos = new Map(first.tempoChanges.map(({ tick, beatsPerMinute }) => [tick, beatsPerMinute]));
  for (const { tick, beatsPerMinute } of part.tempoChanges) {
    if (tempos.get(tick) !== beatsPerMinute) throw new Error(`Part ${id} declares a tempo at tick ${tick} that differs from the first part`);
  }
}

function readPart({ id: partId, measures }: { id: string; measures: readonly Element[] }, instruments: readonly ScoreInstrument[],
  { ticksPerQuarter, divisionsByElement }: { ticksPerQuarter: number; divisionsByElement: ReadonlyMap<Element, number> },
  multipart: boolean, retain?: Retain): PartData {
  const score: PartData = { tempoChanges: [], measures: [] };
  const tempoByTick = multipart ? new Map<number, number>() : undefined;
  const navigation: TimedNavigation[][] = [];

  let measureStart = 0;
  let divisions: number | undefined;
  for (const measure of measures) {
    const number = measure.getAttribute("number");
    try {
      if (!number) throw new Error("Missing measure number");
      const result: MeasureIR = { number, startTick: measureStart, durationTicks: 0, events: [] };
      const implicit = measure.getAttribute("implicit");
      if (implicit !== null) {
        if (implicit !== "yes" && implicit !== "no") throw new Error(`Invalid implicit measure flag: ${implicit}`);
        result.implicit = implicit === "yes";
      }
      const controlling = measure.getAttribute("non-controlling");
      if (controlling !== null && controlling !== "no") throw new Error("Non-controlling measure bars are unsupported");
      retain?.(measure, ["number", "implicit"]);
      let cursor = 0;
      let chordBase: NoteEvent | undefined;
      const pendingFigures: PendingFigure[] = [];
      const timedNavigation: TimedNavigation[] = [];

      for (const element of children(measure)) {
        switch (element.localName) {
          case "attributes": {
            if (child(element, "measure-style")) throw new Error("Measure styles are unsupported");
            if (child(element, "for-part")) throw new Error("Separate concert-score part transposition is unsupported");
            divisions = divisionsByElement.get(element) ?? divisions;
            const change = readAttributeChange(element, cursor, multipart ? partId : undefined, retain);
            if (change) (result.attributeChanges ??= []).push(change);
            if (change || divisionsByElement.has(element)) retain?.(element);
            break;
          }
          case "backup":
          case "forward": {
            const duration = durationOf(element, divisions, ticksPerQuarter, retain);
            retain?.(element);
            cursor = safeTicks(cursor + (element.localName === "forward" ? duration : -duration));
            result.durationTicks = Math.max(result.durationTicks, cursor);
            chordBase = undefined;
            break;
          }
          case "figured-bass":
            pendingFigures.push(readFiguredBass(element, divisions, ticksPerQuarter, multipart ? partId : undefined, retain));
            break;
          case "note": {
            if (child(element, "cue") || element.hasAttribute("attack") || element.hasAttribute("release") || element.hasAttribute("time-only")) {
              throw new Error("Cue and explicitly retimed notes are unsupported");
            }
            if (child(element, "unpitched") || child(element, "listen") || child(element, "play")) {
              throw new Error("Unpitched notes and independent note playback controls are unsupported");
            }
            const grace = child(element, "grace");
            const rest = child(element, "rest");
            const chord = child(element, "chord");
            if (grace && (rest || child(element, "duration"))) throw new Error("Expected a pitched grace note without duration");
            const onset = chord ? chordBase?.offsetTicks : cursor;
            if (onset === undefined || (chord && (rest || Boolean(grace) !== Boolean(chordBase?.grace)))) {
              throw new Error("Chord tone has no preceding pitched note of the same grace status");
            }
            const duration = grace ? 0 : durationOf(element, divisions, ticksPerQuarter, retain);
            const end = safeTicks(onset + duration);
            const noteType = content(element, "type", retain);
            const type = grace ? undefined : noteType;
            const dots = children(element, "dot");
            const noteValue = type !== undefined || dots.length > 0 ? {
              ...(type !== undefined && { type }), ...(dots.length > 0 && { dots: dots.length }),
            } : undefined;
            const modification = child(element, "time-modification");
            const lyrics = readLyrics(element, retain);
            for (const dot of dots) retain?.(dot);
            retain?.(element);
            retain?.(chord);
            const timed = {
              offsetTicks: onset,
              durationTicks: duration,
              voice: content(element, "voice", retain) ?? "1",
              staff: integer(content(element, "staff", retain) ?? "1", "staff", 1),
              ...(multipart && { partId }),
              notations: readNotations(element, retain),
              ...(lyrics.length > 0 && { lyrics }),
              ...(noteValue && { noteValue }),
              ...(modification && { timeModification: readTimeModification(modification, retain) }),
            };
            if (!chord) cursor = end;
            result.durationTicks = Math.max(result.durationTicks, end);
            if (!grace && !chord && pendingFigures.length > 0) anchorFiguredBass(result, timed, pendingFigures);

            if (rest) {
              if (child(element, "instrument")) throw new Error("Instrument assignments on rests are unsupported");
              retain?.(rest);
              result.events.push({ kind: "rest", ...timed });
              chordBase = undefined;
            } else {
              const pitch = child(element, "pitch");
              if (!pitch) throw new Error("Expected a pitched note");
              const instrumentId = readNoteInstrument(element, instruments, multipart ? retain : undefined);
              const ties = children(element, "tie").map((tie) => {
                const type = tie.getAttribute("type");
                if ((type !== "start" && type !== "stop") || tie.hasAttribute("time-only")) {
                  throw new Error("Unsupported playback tie");
                }
                retain?.(tie, ["type"]);
                return type;
              });
              const graceMark = grace && readMark(grace, retain);
              if (grace && chord && timed.voice !== chordBase?.voice) throw new Error("Grace chord tones have different voices");
              const event: NoteEvent = {
                kind: "note", ...timed, pitch: readPitch(pitch, retain),
                tieStart: ties.includes("start"), tieStop: ties.includes("stop"),
                ...(graceMark && { grace: { type: noteType, attributes: graceMark.attributes } }),
                ...(chord && { chord: true }),
                ...(multipart && instrumentId !== undefined && { instrumentId }),
              };
              if (!chord) chordBase = event;
              result.events.push(event);
            }
            break;
          }
          case "direction":
          case "sound": {
            const symbols = children(element, "direction-type").flatMap((direction) => children(direction));
            if (child(element, "listening") || symbols.some(({ localName }) => ["pedal", "damp", "damp-all"].includes(localName ?? ""))) {
              throw new Error("Unsupported playback direction");
            }
            const sounds = element.localName === "sound" ? [element] : children(element, "sound");
            const [sound] = sounds;
            for (const kind of ["segno", "coda"]) {
              if (symbols.some(({ localName }) => localName === kind) && !sound?.hasAttribute(kind)) {
                throw new Error(`Printed ${kind} is missing its sound playback label`);
              }
            }
            if (!sound) break;
            const dynamics = sound.getAttribute("dynamics");
            if (dynamics !== null) {
              if (sounds.length !== 1 || sound.attributes.length !== 1 || children(sound).length > 0 ||
                sound.textContent?.trim() || child(element, "offset")) {
                throw new Error("Unsupported playback direction");
              }
              const value = dynamics.trim();
              if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) || !Number.isFinite(Number(value)) || Number(value) < 0) {
                throw new Error("Invalid sound dynamics");
              }
              break;
            }
            const marks = readSoundNavigation(sound);
            const tempo = sound.getAttribute("tempo");
            const allowed = [...jumpAttributes, "tempo", ...(marks.length ? ["time-only", "id", "divisions"] : [])];
            if (sounds.length !== 1 || Array.from(sound.attributes).some(({ name }) => !allowed.includes(name)) ||
              children(sound).some(({ localName }) => localName !== "offset") || (!marks.length && tempo === null)) {
              throw new Error("Unsupported playback direction");
            }
            if (tempo !== null && sound.hasAttribute("time-only")) throw new Error("Conditional tempo is unsupported");
            const offset = soundPosition(sound, element, cursor, divisions, ticksPerQuarter, retain);
            for (const mark of marks) timedNavigation.push({ mark, offset });
            retain?.(element);
            retain?.(sound, [...jumpAttributes, "tempo", "time-only"]);
            if (tempo === null) break;
            const beatsPerMinute = Number(tempo);
            if (!Number.isFinite(beatsPerMinute) || beatsPerMinute <= 0) throw new Error("Invalid tempo");
            const tick = safeTicks(measureStart + offset);
            const previous = tempoByTick?.get(tick);
            if (previous !== undefined && previous !== beatsPerMinute) throw new Error(`Conflicting tempos at tick ${tick}`);
            if (previous === undefined) {
              tempoByTick?.set(tick, beatsPerMinute);
              score.tempoChanges.push({ tick, beatsPerMinute });
            }
            break;
          }
          case "listening":
            throw new Error("Unsupported playback direction");
          case "barline": {
            const location = element.getAttribute("location") || "right";
            const endings = children(element, "ending");
            if (endings.length > 1) throw new Error("Multiple endings at the same barline are unsupported");
            if (endings.length) {
              (result.endings ??= []).push(readEnding(endings[0], location, retain));
              retain?.(element, ["location"]);
            }
            for (const kind of ["segno", "coda"] as const) {
              const value = element.getAttribute(kind);
              if (value === null && !child(element, kind)) continue;
              if ((location !== "left" && location !== "right") || value === null) {
                throw new Error(`Barline ${kind} requires a playback label at a measure boundary`);
              }
              timedNavigation.push({ mark: { kind, label: navigationLabel(value, kind) }, offset: location === "left" ? 0 : "end" });
              retain?.(element, ["location", kind]);
            }
            for (const fermata of children(element, "fermata")) {
              if (location !== "left" && location !== "middle" && location !== "right") throw new Error("Invalid fermata barline location");
              retain?.(element, ["location"]);
              (result.barlineFermatas ??= []).push({ location, offsetTicks: location === "left" ? 0 : cursor,
                mark: readMark(fermata, retain), ...(multipart && { partId }) });
            }
            const repeats = children(element, "repeat");
            if (repeats.length > 1) throw new Error("Multiple repeats at the same barline are unsupported");
            const [repeat] = repeats;
            if (!repeat) break;
            const direction = repeat.getAttribute("direction");
            const afterJump = repeat.getAttribute("after-jump");
            if (afterJump !== null && (direction !== "backward" || endings.length || (afterJump !== "yes" && afterJump !== "no"))) {
              throw new Error("after-jump must be yes or no on a backward repeat outside an ending");
            }
            if (location === "left" && direction === "forward" && !result.repeatStart && !repeat.hasAttribute("times")) {
              result.repeatStart = true;
            } else if (location === "right" && direction === "backward" && result.repeatEnd === undefined) {
              result.repeatEnd = integer(repeat.getAttribute("times") ?? "2", "repeat times", 1);
              if (afterJump !== null) result.repeatAfterJump = afterJump === "yes";
            } else {
              throw new Error("Unsupported repeat barline");
            }
            retain?.(element, ["location"]);
            retain?.(repeat, ["direction", "times", "after-jump"]);
            break;
          }
        }
      }

      if (pendingFigures.length > 0) throw new Error("Figured bass has no following regular note in the same measure");
      if (result.durationTicks === 0) throw new Error("Measure has no timed content");
      result.attributeChanges?.sort((a, b) => a.offsetTicks - b.offsetTicks);
      for (const fermata of result.barlineFermatas ?? []) {
        if (fermata.location === "right") fermata.offsetTicks = result.durationTicks;
      }
      score.measures.push(result);
      navigation.push(timedNavigation);
      measureStart = safeTicks(measureStart + result.durationTicks);
    } catch (cause) {
      throw measureError(partId, number, cause);
    }
  }

  applyBarlineNavigation(score.measures, navigation, partId);
  for (const [index, measure] of score.measures.entries()) {
    try {
      const graceGroups = readGraceChordGroups(score.measures, index);
      if (graceGroups.length) measure.graceGroups = graceGroups;
    } catch (cause) {
      throw measureError(partId, measure.number, cause);
    }
  }
  score.tempoChanges.sort((a, b) => a.tick - b.tick);
  return score;
}

function durationOf(element: Element, divisions: number | undefined, ticksPerQuarter: number, retain?: Retain): number {
  if (divisions === undefined) throw new Error("Missing divisions before timed content");
  return safeTicks(integer(content(element, "duration", retain), `${element.localName} duration`, 1) * (ticksPerQuarter / divisions));
}

function measureError(partId: string, number: string | null, cause: unknown): Error {
  const detail = cause instanceof Error ? cause.message : String(cause);
  return new Error(`Part ${partId}, measure ${number || "(unknown)"}: ${detail}`, { cause });
}
