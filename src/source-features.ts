import type { Element } from "@xmldom/xmldom";

export type SourceFeatureDisposition = "retained" | "layout-drop" | "deferred" | "unreviewed";

export interface SourceFeatureEntry {
  path: string;
  disposition: SourceFeatureDisposition;
  count: number;
  reason?: string;
  example: { partId?: string; measureNumber?: string };
}

export interface SourceFeatureReport {
  features: SourceFeatureEntry[];
}

const score = "/score-partwise";
const measure = `${score}/part/measure`;
const attributes = `${measure}/attributes`;
const barline = `${measure}/barline`;
const note = `${measure}/note`;
const notation = `${note}/notations`;
const direction = `${measure}/direction`;
const partList = `${score}/part-list`;
const defaults = `${score}/defaults`;
const print = `${measure}/print`;

function paths(parent: string, fields: readonly string[]): string[] {
  return fields.map((field) => `${parent}/${field}`);
}

// Keep the layout review to named fields. A new descendant of a print or
// notation container still needs its own review or reader evidence.
const layoutPaths = new Set([
  ...paths(score, ["credit/@page", "credit/credit-words/@underline", "defaults"]),
  `${partList}/score-part/part-abbreviation`,
  `${partList}/score-part/part-abbreviation/@print-object`,
  `${notation}/@print-object`,
  ...paths(`${partList}/part-group`, ["group-name", "group-abbreviation", "group-symbol", "group-barline"]),
  ...paths(partList, ["part-group", "part-group/@type", "part-group/@number"]),
  ...paths(defaults, ["lyric-font", "word-font", "music-font", "page-layout", "scaling", "appearance"]),
  ...paths(`${defaults}/appearance`, ["line-width", "line-width/@type", "note-size", "note-size/@type"]),
  ...paths(`${defaults}/page-layout`, ["page-width", "page-height", "page-margins"]),
  ...paths(`${defaults}/page-layout/page-margins`, ["@type", "bottom-margin", "left-margin", "right-margin", "top-margin"]),
  ...paths(`${defaults}/scaling`, ["millimeters", "tenths"]),
  ...paths(measure, ["@width", "print"]),
  ...paths(print, ["@new-page", "@new-system", "@page-number", "staff-layout", "system-layout"]),
  ...paths(print, ["measure-layout", "measure-layout/measure-distance"]),
  ...paths(`${print}/staff-layout`, ["@number", "staff-distance"]),
  ...paths(`${print}/system-layout`, ["system-distance", "system-margins", "top-system-distance"]),
  ...paths(`${print}/system-layout/system-margins`, ["left-margin", "right-margin"]),
  `${attributes}/clef/@after-barline`,
  `${note}/type/@size`,
  `${note}/notehead/@filled`,
  `${note}/accidental/@bracket`,
  `${direction}/direction-type/wedge/@spread`,
  `${notation}/tied/@orientation`,
  `${notation}/articulations/strong-accent/@type`,
  ...paths(`${barline}/ending`, ["@color", "@end-length", "@print-object", "@system", "@text-x", "@text-y"]),
  `${barline}/repeat/@winged`, `${barline}/segno`, `${barline}/coda`, `${direction}/direction-type/segno`, `${direction}/direction-type/coda`,
]);

const layoutAttributes = new Set([
  "default-x", "default-y", "relative-x", "relative-y", "font-family", "font-size", "font-style", "font-weight",
  "justify", "valign", "placement",
]);

const deferredGroups: [string[], string][] = [
  [paths(score, ["@version"]), "The importer validates the format version. Score IR represents the parsed score independently of the XML version."],
  [paths(score, [
    "credit", "credit/credit-type", "credit/credit-words",
    "identification", "identification/creator", "identification/creator/@type", "identification/rights",
    "identification/rights/@type", "identification/source", "identification/encoding", "identification/encoding/encoding-date",
    "identification/encoding/software", "identification/encoding/supports", "identification/encoding/supports/@attribute",
    "identification/encoding/supports/@element", "identification/encoding/supports/@type", "identification/encoding/supports/@value",
    "identification/miscellaneous", "identification/miscellaneous/miscellaneous-field",
    "identification/miscellaneous/miscellaneous-field/@name",
    "work", "work/work-number", "work/work-title", "movement-title", "movement-number",
  ]), "Embedded credits and bibliographic metadata are only partially represented. Corpus provenance comes from the source manifest."],
  [[partList, ...paths(partList, [
    "score-part", "score-part/@id", "score-part/part-name", "score-part/score-instrument", "score-part/score-instrument/@id",
    "score-part/score-instrument/instrument-name", "score-part/midi-device", "score-part/midi-device/@id",
    "score-part/midi-device/@port", "score-part/midi-instrument", "score-part/midi-instrument/@id", "score-part/midi-instrument/midi-channel",
    "score-part/midi-instrument/midi-program", "score-part/midi-instrument/pan", "score-part/midi-instrument/volume", "score-part/part-name/@print-object",
  ])], "Part names and instrument declarations are retained for multipart scores. Single-part metadata and MIDI routing or mixing settings are outside the score model."],
  [paths(`${partList}/score-part/score-instrument`, ["instrument-sound"]),
    "The instrument taxonomy ID is preserved in the source. The player routes by declared part and instrument ID."],
  [paths(attributes, ["time/@symbol"]), "Meter beat pairs are retained. Their source engraving symbol is not stored."],
  [paths(attributes, ["transpose/@id"]), "XML element identifiers are not needed to apply instrument transposition."],
  [paths(attributes, ["measure-style"]), "Measure styles require explicit alternate shorthand expansion."],
  [paths(measure, ["@non-controlling"]), "The importer requires aligned measure bars."],
  [paths(`${measure}/forward`, ["staff", "voice"]), "Forward duration updates the score cursor. Its optional staff and voice are not represented."],
  [[direction, ...paths(direction, ["@system", "staff", "direction-type", "direction-type/words", "direction-type/bracket", "direction-type/bracket/@line-end",
    "direction-type/bracket/@line-type", "direction-type/bracket/@number", "direction-type/bracket/@type", "direction-type/metronome",
    "direction-type/metronome/@parentheses", "direction-type/metronome/beat-unit", "direction-type/metronome/beat-unit-dot",
    "direction-type/metronome/per-minute"])],
    "Printed directions, their scope, and metronome text have no independent playback projection. Explicit sound tempo is handled separately."],
  [paths(direction, ["offset", "offset/@sound"]), "Visual offsets and direction offsets overridden by a sound offset do not affect playback."],
  [[...paths(`${direction}/sound`, ["@id", "@divisions"]), ...paths(`${measure}/sound`, ["@id", "@divisions"]),
    ...paths(barline, ["@id", "@divisions"])], "Navigation uses labeled targets on the score tick grid. XML identities and division hints are not needed."],
  [paths(direction, ["direction-type/dynamics", "direction-type/wedge", "direction-type/wedge/@type",
    "direction-type/wedge/@number", ...["p", "pp", "mp", "mf", "f", "ff", "fp", "fz", "sf"].map((mark) => `direction-type/dynamics/${mark}`)]),
    "Printed dynamic marks are preserved in the source. Score IR has no scoped dynamics or gain policy yet."],
  [paths(`${direction}/direction-type`, ["dashes", "dashes/@type", "dashes/@number"]),
    "Printed continuation lines carry no independent playback timing. Explicit sound directions are checked separately."],
  [[barline, ...paths(barline, ["@location", "bar-style"])], "Plain barline engraving is not represented. Repeats and barline fermatas have dedicated fields."],
  [[`${note}/@dynamics`, `${measure}/sound`, `${measure}/sound/@dynamics`, `${direction}/sound`, `${direction}/sound/@dynamics`],
    "Source dynamics have no corresponding velocity or gain in the current playback model."],
  [paths(note, ["rest/@measure", "rest/display-step", "rest/display-octave"]),
    "Rests retain timed duration. Their written placement and whole-measure flag are not stored."],
  [paths(note, ["accidental", "accidental/@cautionary", "accidental/@parentheses", "accidental/@editorial"]),
    "Written pitch retains the pitch and alteration. The displayed accidental can add editorial spelling and cautionary information."],
  [paths(note, ["beam", "beam/@number", "stem", "notehead", "notehead/@parentheses", "@print-object"]),
    "Beaming, stem grouping, notehead conventions and explicit note visibility are not represented by playback events."],
  [paths(note, ["cue", "@attack", "@release", "@time-only", "tie/@time-only"]), "Cue notes, per-visit ties and explicitly retimed notes require a playback policy."],
  [paths(note, ["instrument", "instrument/@id"]), "Explicit instrument assignments are retained for multipart scores. A single defined instrument does not require per-note routing."],
  [paths(measure, ["harmony"]), "Chord symbols have their own grouping and offset semantics."],
  [[notation], "A notation container without any represented marks has no corresponding event annotation."],
  [paths(notation, ["technical", "technical/fingering", "technical/fingering/@alternate", "technical/fingering/@substitution"]),
    "Written fingering and substitutions are performance guidance retained in the source edition."],
  [paths(notation, ["tied", "tied/@type"]), "Playback tie elements preserve sounded continuity. Engraved tie marks can carry additional notation variants."],
  [paths(notation, ["articulations/staccato"]),
    "The source staccato mark is preserved. The current performance uses written note durations without articulation shortening."],
  [paths(notation, ["articulations/tenuto"]),
    "Tenuto is retained in the edition. Playback holds the written duration without additional emphasis."],
  [paths(notation, ["articulations/accent", "articulations/strong-accent"]),
    "Printed accents remain in the source. The player does not derive per-note gain from them."],
  [paths(notation, ["articulations/breath-mark"]),
    "A printed breath mark gives phrasing guidance. It has no fixed duration in the score, and the current player uses the written note timing."],
  [paths(notation, ["ornaments", "articulations/staccatissimo", "tuplet/tuplet-actual", "tuplet/tuplet-actual/tuplet-number", "tuplet/tuplet-actual/tuplet-type",
    "tuplet/tuplet-normal", "tuplet/tuplet-normal/tuplet-number", "tuplet/tuplet-normal/tuplet-type"]),
    "Legacy notation summaries flatten nested articulation and tuplet details."],
];

const deferredReasons = new Map(deferredGroups.flatMap(([fields, reason]) => fields.map((field) => [field, reason] as const)));

/** Records specific reads while independently enumerating the source document. */
export function createSourceFeatureInventory(root: Element) {
  const retained = new WeakSet<Element>();
  const retainedAttributes = new WeakMap<Element, Set<string>>();

  function retain(element: Element | undefined, attributeNames: readonly string[] = []): void {
    if (!element) return;
    retained.add(element);
    if (attributeNames.length === 0) return;
    const names = retainedAttributes.get(element) ?? new Set<string>();
    for (const name of attributeNames) names.add(name);
    retainedAttributes.set(element, names);
  }

  function report(): SourceFeatureReport {
    const counts = new Map<string, SourceFeatureEntry>();

    function include(path: string, observed: boolean, example: SourceFeatureEntry["example"], attribute?: string,
      dynamicText?: string): void {
      const printedParenthesis = dynamicText === "(" || dynamicText === ")";
      const deferred = dynamicText === "più" ? deferredReasons.get(`${direction}/direction-type/dynamics`) : deferredReasons.get(path);
      let disposition: SourceFeatureDisposition = "unreviewed";
      let reason: string | undefined;
      if (observed) disposition = "retained";
      else if (deferred !== undefined) {
        disposition = "deferred";
        reason = deferred;
      } else if (printedParenthesis || layoutPaths.has(path) || (attribute !== undefined && layoutAttributes.has(attribute))) {
        disposition = "layout-drop";
        reason = "Engraving and presentation are outside the playback score model.";
      }

      const key = `${path}\0${disposition}`;
      const existing = counts.get(key);
      if (existing) existing.count++;
      else counts.set(key, { path, disposition, count: 1, ...(reason && { reason }), example });
    }

    function visit(element: Element, parentPath: string, context: SourceFeatureEntry["example"]): void {
      const path = `${parentPath}/${element.tagName}`;
      if (path === `${score}/part`) context = { partId: element.getAttribute("id") ?? undefined };
      if (path === measure) context = { ...context, measureNumber: element.getAttribute("number") ?? undefined };
      // Review free-form dynamics individually, including Studio's separate parentheses.
      const dynamicText = path === `${direction}/direction-type/dynamics/other-dynamics` ? element.textContent?.trim() : undefined;
      include(path, retained.has(element), context, undefined, dynamicText);

      const attributeNames = retainedAttributes.get(element);
      for (const { name } of Array.from(element.attributes)) {
        include(`${path}/@${name}`, attributeNames?.has(name) ?? false, context, name);
      }
      for (const child of Array.from(element.children)) visit(child, path, context);
    }

    visit(root, "", {});
    return { features: Array.from(counts.keys()).sort().map((key) => counts.get(key)!) };
  }

  return { retain, report };
}
