import { DOMParser, onErrorStopParsing, type Element } from "@xmldom/xmldom";
import { unzipSync } from "fflate";
import { midiPitch, naturalSemitones, type MeasureIR, type NotationMark, type ScoreAttributeChange, type ScoreIR, type TimeModification, type WrittenPitch } from "./score-ir.js";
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

function staffScope(element: Element, retain?: Retain): { staff?: number } {
  const staff = optionalInteger(element.getAttribute("number"), "staff number", 1);
  retain?.(element, ["number"]);
  return staff === undefined ? {} : { staff };
}

function readAttributeChange(element: Element, offsetTicks: number, retain?: Retain): ScoreAttributeChange | undefined {
  const staves = optionalInteger(content(element, "staves", retain), "staves", 1);
  const keys = children(element, "key").flatMap((key) => {
    // Non-traditional key signatures have their own ordered accidental list.
    if (!child(key, "fifths")) return [];
    const fifths = integer(content(key, "fifths", retain), "key fifths");
    const mode = content(key, "mode", retain);
    return [{ ...staffScope(key, retain), fifths, ...(mode !== undefined && { mode }) }];
  });
  const meters = children(element, "time").flatMap((time) => {
    if (child(time, "senza-misura")) return [];
    const pairs = children(time).filter(({ localName }) => localName === "beats" || localName === "beat-type");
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
    return [{ ...staffScope(time, retain), groups }];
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
  if (staves === undefined && keys.length === 0 && meters.length === 0 && clefs.length === 0) return undefined;
  return {
    offsetTicks,
    ...(staves !== undefined && { staves }),
    ...(keys.length > 0 && { keys }),
    ...(meters.length > 0 && { meters }),
    ...(clefs.length > 0 && { clefs }),
  };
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

/** Imports the pitched, single-part MusicXML subset used by the keyboard corpus. */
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

  const parts = children(root, "part");
  if (parts.length !== 1) throw new Error(`Expected one part, found ${parts.length}`);
  const part = parts[0];
  const partId = part.getAttribute("id");
  if (!partId) throw new Error("Missing part ID");
  const measures = children(part, "measure");
  if (measures.length === 0) throw new Error(`Part ${partId} has no measures`);
  retain?.(root);
  retain?.(part, ["id"]);

  // Take the least common multiple so changes in divisions never require rounding.
  const divisionsByElement = new Map<Element, number>();
  let ticksPerQuarter = 1;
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
      throw measureError(partId, measure.getAttribute("number"), cause);
    }
  }

  const work = child(root, "work");
  const identification = child(root, "identification");
  const composer = identification && children(identification, "creator").find((creator) => creator.getAttribute("type") === "composer");
  const workNumber = work && content(work, "work-number", retain);
  const title = content(root, "movement-title", retain) ?? (work && content(work, "work-title", retain));
  retain?.(composer, ["type"]);
  const score: ScoreIR = {
    workNumber,
    title,
    composer: composer?.textContent?.trim(),
    partId,
    ticksPerQuarter,
    tempoChanges: [],
    measures: [],
  };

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
      retain?.(measure, ["number", "implicit"]);
      let cursor = 0;
      let chordOnset: number | undefined;

      for (const element of children(measure)) {
        switch (element.localName) {
          case "attributes": {
            if (child(element, "measure-style")) throw new Error("Measure styles are unsupported");
            divisions = divisionsByElement.get(element) ?? divisions;
            const change = readAttributeChange(element, cursor, retain);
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
            chordOnset = undefined;
            break;
          }
          case "note": {
            if (child(element, "cue") || element.hasAttribute("attack") || element.hasAttribute("release") || element.hasAttribute("time-only")) {
              throw new Error("Cue and explicitly retimed notes are unsupported");
            }
            const grace = child(element, "grace");
            const rest = child(element, "rest");
            const chord = child(element, "chord");
            if (grace && (rest || chord || child(element, "duration"))) throw new Error("Expected a pitched grace note without duration");
            const onset = chord ? chordOnset : cursor;
            if (onset === undefined || (rest && chord)) throw new Error("Chord tone has no preceding pitched note");
            const duration = grace ? 0 : durationOf(element, divisions, ticksPerQuarter, retain);
            const end = safeTicks(onset + duration);
            const noteType = content(element, "type", retain);
            const type = grace ? undefined : noteType;
            const dots = children(element, "dot");
            const noteValue = type !== undefined || dots.length > 0 ? {
              ...(type !== undefined && { type }), ...(dots.length > 0 && { dots: dots.length }),
            } : undefined;
            const modification = child(element, "time-modification");
            for (const dot of dots) retain?.(dot);
            retain?.(element);
            retain?.(chord);
            const timed = {
              offsetTicks: onset,
              durationTicks: duration,
              voice: content(element, "voice", retain) ?? "1",
              staff: integer(content(element, "staff", retain) ?? "1", "staff", 1),
              notations: readNotations(element, retain),
              ...(noteValue && { noteValue }),
              ...(modification && { timeModification: readTimeModification(modification, retain) }),
            };
            if (!chord) cursor = end;
            result.durationTicks = Math.max(result.durationTicks, end);

            if (rest) {
              retain?.(rest);
              result.events.push({ kind: "rest", ...timed });
              chordOnset = undefined;
            } else {
              const pitch = child(element, "pitch");
              if (!pitch) throw new Error("Expected a pitched note");
              const ties = children(element, "tie").map((tie) => {
                const type = tie.getAttribute("type");
                if ((type !== "start" && type !== "stop") || tie.hasAttribute("time-only")) {
                  throw new Error("Unsupported playback tie");
                }
                retain?.(tie, ["type"]);
                return type;
              });
              const graceMark = grace && readMark(grace, retain);
              result.events.push({
                kind: "note", ...timed, pitch: readPitch(pitch, retain),
                tieStart: ties.includes("start"), tieStop: ties.includes("stop"),
                ...(graceMark && { grace: { type: noteType, attributes: graceMark.attributes } }),
                ...(chord && { chord: true }),
              });
              chordOnset = grace ? undefined : onset;
            }
            break;
          }
          case "direction":
          case "sound": {
            const sound = element.localName === "sound" ? element : child(element, "sound");
            if (!sound) break;
            if (Array.from(sound.attributes).some(({ name }) => name !== "tempo") || child(element, "offset") || child(sound, "offset")) {
              throw new Error("Unsupported playback direction");
            }
            const beatsPerMinute = Number(sound.getAttribute("tempo"));
            if (!Number.isFinite(beatsPerMinute) || beatsPerMinute <= 0) throw new Error("Invalid tempo");
            retain?.(element);
            retain?.(sound, ["tempo"]);
            score.tempoChanges.push({ tick: safeTicks(measureStart + cursor), beatsPerMinute });
            break;
          }
          case "barline": {
            if (child(element, "ending")) throw new Error("Alternate endings are unsupported");
            const location = element.getAttribute("location") || "right";
            for (const fermata of children(element, "fermata")) {
              if (location !== "left" && location !== "middle" && location !== "right") throw new Error("Invalid fermata barline location");
              retain?.(element, ["location"]);
              (result.barlineFermatas ??= []).push({ location, offsetTicks: location === "left" ? 0 : cursor, mark: readMark(fermata, retain) });
            }
            const repeat = child(element, "repeat");
            if (!repeat) break;
            const direction = repeat.getAttribute("direction");
            if (repeat.hasAttribute("after-jump")) throw new Error("Conditional repeats are unsupported");
            if (location === "left" && direction === "forward" && !result.repeatStart && !repeat.hasAttribute("times")) {
              result.repeatStart = true;
            } else if (location === "right" && direction === "backward" && result.repeatEnd === undefined) {
              result.repeatEnd = integer(repeat.getAttribute("times") ?? "2", "repeat times", 1);
            } else {
              throw new Error("Unsupported repeat barline");
            }
            retain?.(element, ["location"]);
            retain?.(repeat, ["direction", "times"]);
            break;
          }
        }
      }

      if (result.durationTicks === 0) throw new Error("Measure has no timed content");
      result.attributeChanges?.sort((a, b) => a.offsetTicks - b.offsetTicks);
      for (const fermata of result.barlineFermatas ?? []) {
        if (fermata.location === "right") fermata.offsetTicks = result.durationTicks;
      }
      score.measures.push(result);
      measureStart = safeTicks(measureStart + result.durationTicks);
    } catch (cause) {
      throw measureError(partId, number, cause);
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
