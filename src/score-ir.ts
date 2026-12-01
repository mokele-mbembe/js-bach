export const naturalSemitones = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as const;

export interface WrittenPitch {
  step: keyof typeof naturalSemitones;
  alter: number;
  octave: number;
}

export interface ScoreInstrument {
  id: string;
  name: string;
  /** One-based MusicXML program number. */
  midiProgram?: number;
}

export interface ScorePart {
  id: string;
  name?: string;
  instruments?: ScoreInstrument[];
}

export type StaffRole = "manual" | "pedal";

/** Audited roles for organ staves, independent of score voice labels. */
export interface ScoreStaffRole {
  partId: string;
  staff: number;
  role: StaffRole;
}

export interface ScoreTranspose {
  /** The affected staff, or all staves in the part when absent. */
  staff?: number;
  chromatic: number;
  diatonic?: number;
  octaveChange?: number;
}

export interface NotationMark {
  kind: string;
  attributes: Record<string, string>;
  text: string;
  /** Absent for a direct mark. Some marks are relative to an ornament. */
  source?: "ornaments";
}

/** Written attributes at a measure-relative tick. Omitted attributes inherit. */
export interface ScoreAttributeChange {
  offsetTicks: number;
  partId?: string;
  staves?: number;
  keys?: { staff?: number; fifths: number; mode?: string }[];
  meters?: {
    staff?: number;
    groups: { beats: number[]; beatType: number }[];
    /** Free meter. An empty string represents the unlabelled symbol. */
    senzaMisura?: string;
  }[];
  clefs?: { staff?: number; sign: string; line?: number; octaveChange?: number; additional?: boolean }[];
  transposes?: ScoreTranspose[];
}

export interface WrittenNoteValue {
  type?: string;
  dots?: number;
}

/** The written tuplet ratio, independent of the already resolved durationTicks. */
export interface TimeModification {
  actualNotes: number;
  normalNotes: number;
  normalType?: string;
  normalDots?: number;
}

export interface ScoreExtend {
  type?: "start" | "continue" | "stop";
}

export type LyricElement =
  | { kind: "syllabic" | "text" | "elision"; text: string }
  | ({ kind: "extend" } & ScoreExtend)
  | { kind: "end-line" | "end-paragraph" | "laughing" | "humming" };

/** Elements in source order, including separately written parts of a syllable. */
export interface ScoreLyric {
  number?: string;
  name?: string;
  elements: LyricElement[];
}

export interface ScoreFiguredBass {
  /** Index of the regular note or rest in the measure's events. */
  anchorEvent: number;
  /** Start on the written timeline, potentially within the anchored note. */
  offsetTicks: number;
  durationTicks?: number;
  partId?: string;
  parentheses?: boolean;
  /** Figures in printed top-to-bottom order. */
  figures: { prefix?: string; number?: string; suffix?: string; extend?: ScoreExtend }[];
}

/** A grace group needing an explicit principal-note link, in written order. */
export interface ScoreGraceGroup {
  eventIndices: number[];
  anchorEvent: number;
  /** The preceding or following written measure when the principal is across a barline. */
  anchorMeasureOffset?: -1 | 1;
}

interface TimedEvent {
  offsetTicks: number;
  durationTicks: number;
  voice: string;
  partId?: string;
  staff: number;
  notations: NotationMark[];
  lyrics?: ScoreLyric[];
  noteValue?: WrittenNoteValue;
  timeModification?: TimeModification;
}

export interface NoteEvent extends TimedEvent {
  kind: "note";
  pitch: WrittenPitch;
  instrumentId?: string;
  tieStart: boolean;
  tieStop: boolean;
  chord?: true;
  grace?: { type?: string; attributes: Record<string, string> };
}

export interface RestEvent extends TimedEvent {
  kind: "rest";
}

export interface ScoreEnding {
  type: "start" | "stop" | "discontinue";
  passes: number[];
  text?: string;
}

/** Targets are attached to the start of a measure, commands to its end. */
export type ScoreNavigation =
  | { kind: "segno"; label: string }
  | { kind: "coda"; label: string }
  | { kind: "dacapo"; passes?: number[] }
  | { kind: "fine"; passes?: number[] }
  | { kind: "dalsegno"; label: string; passes?: number[] }
  | { kind: "tocoda"; label: string; passes?: number[] };

export interface MeasureIR {
  number: string;
  startTick: number;
  durationTicks: number;
  repeatStart?: true;
  repeatEnd?: number;
  repeatAfterJump?: boolean;
  endings?: ScoreEnding[];
  navigation?: ScoreNavigation[];
  implicit?: boolean;
  attributeChanges?: ScoreAttributeChange[];
  /** Fermatas retain their source position and part without changing the measured timeline. */
  barlineFermatas?: {
    offsetTicks: number;
    partId?: string;
    location: "left" | "middle" | "right";
    mark: NotationMark;
  }[];
  figuredBass?: ScoreFiguredBass[];
  /** Simultaneous grace tones are indicated by the chord flags in each group. */
  graceGroups?: ScoreGraceGroup[];
  events: (NoteEvent | RestEvent)[];
}

export interface ScoreIR {
  workNumber?: string;
  title?: string;
  composer?: string;
  partId: string;
  /** Ordered declarations for a multipart score. Events and attributes carry their part ID. */
  parts?: ScorePart[];
  staffRoles?: ScoreStaffRole[];
  ticksPerQuarter: number;
  tempoChanges: { tick: number; beatsPerMinute: number }[];
  measures: MeasureIR[];
}

export interface Attack {
  tick: number;
  midiPitch: number;
}

export function scoreStaffRoles({ partId, parts, measures, staffRoles }: ScoreIR): Map<string, Map<number, StaffRole>> {
  const byPart = new Map<string, Map<number, StaffRole>>();
  if (staffRoles === undefined) return byPart;
  if (staffRoles.length === 0) throw new RangeError("Empty score staff roles");

  const staves = new Map((parts?.map(({ id }) => id) ?? [partId]).map((id) => [id, 1]));
  for (const { attributeChanges = [], events } of measures) {
    for (const change of attributeChanges) {
      const scope = change.partId ?? partId;
      if (staves.has(scope)) staves.set(scope, Math.max(staves.get(scope)!, change.staves ?? 0));
    }
    for (const event of events) {
      const scope = event.partId ?? partId;
      if (staves.has(scope)) staves.set(scope, Math.max(staves.get(scope)!, event.staff));
    }
  }

  for (const { partId: scope, staff, role } of staffRoles) {
    if (!Number.isSafeInteger(staff) || staff < 1 || staff > (staves.get(scope) ?? 0) ||
      (role !== "manual" && role !== "pedal")) {
      throw new RangeError(`Invalid score staff role ${role} for part ${scope}, staff ${staff}`);
    }
    const roles = byPart.get(scope) ?? new Map<number, StaffRole>();
    if (roles.has(staff)) throw new RangeError(`Duplicate score staff role for part ${scope}, staff ${staff}`);
    roles.set(staff, role);
    byPart.set(scope, roles);
  }
  return byPart;
}

export function midiPitch({ step, alter, octave }: WrittenPitch): number {
  return (octave + 1) * 12 + naturalSemitones[step] + alter;
}

export type Transpositions = Map<string, Map<number, ScoreTranspose>>;

export function applyTranspositions(state: Transpositions, change: ScoreAttributeChange, defaultPart: string): void {
  if (!change.transposes?.length) return;
  const partId = change.partId ?? defaultPart;
  const staves = state.get(partId) ?? new Map<number, ScoreTranspose>();
  const unscoped = change.transposes.find(({ staff }) => staff === undefined);
  if (unscoped) {
    staves.clear();
    staves.set(0, unscoped);
  }
  for (const transpose of change.transposes) {
    if (transpose.staff !== undefined) staves.set(transpose.staff, transpose);
  }
  state.set(partId, staves);
}

export function transpositionChanges(measure: MeasureIR): ScoreAttributeChange[] {
  return (measure.attributeChanges ?? []).filter(({ transposes }) => transposes?.length)
    .sort((a, b) => a.offsetTicks - b.offsetTicks);
}

/** Resolve sounding MIDI pitches in written event order, applying changes by tick within each part. */
export function* soundingNotes(score: ScoreIR): IterableIterator<{ measure: MeasureIR; note: NoteEvent; pitch: number }> {
  const state: Transpositions = new Map();
  function pitchAt(note: NoteEvent): number {
    const staves = state.get(note.partId ?? score.partId);
    const transpose = staves?.get(note.staff) ?? staves?.get(0);
    const pitch = midiPitch(note.pitch) + (transpose?.chromatic ?? 0) + 12 * (transpose?.octaveChange ?? 0);
    if (transpose && (!Number.isSafeInteger(pitch) || pitch < 0 || pitch > 127)) {
      throw new RangeError(`Transposed pitch outside the MIDI range in part ${note.partId ?? score.partId}`);
    }
    return pitch;
  }

  for (const measure of score.measures) {
    const changes = transpositionChanges(measure);
    const notes = measure.events.filter((event): event is NoteEvent => event.kind === "note");
    if (changes.length === 0) {
      for (const note of notes) yield { measure, note, pitch: state.size ? pitchAt(note) : midiPitch(note.pitch) };
      continue;
    }
    let next = 0;
    const pitches = new Map<NoteEvent, number>();
    for (const note of [...notes].sort((a, b) => a.offsetTicks - b.offsetTicks)) {
      while (next < changes.length && changes[next].offsetTicks <= note.offsetTicks) {
        applyTranspositions(state, changes[next++], score.partId);
      }
      pitches.set(note, pitchAt(note));
    }
    while (next < changes.length) applyTranspositions(state, changes[next++], score.partId);
    for (const note of notes) yield { measure, note, pitch: pitches.get(note)! };
  }
}

export function getScoreAttackMultiset(score: ScoreIR): (Attack & { count: number })[] {
  const attacks = new Map<string, Attack & { count: number }>();
  for (const { measure, note, pitch } of soundingNotes(score)) {
    if (note.tieStop || note.grace) continue;
    const tick = measure.startTick + note.offsetTicks;
    const key = `${tick}:${pitch}`;
    const existing = attacks.get(key);
    if (existing) existing.count++;
    else attacks.set(key, { tick, midiPitch: pitch, count: 1 });
  }
  return [...attacks.values()].sort((a, b) => a.tick - b.tick || a.midiPitch - b.midiPitch);
}

/** Projects the score onto distinct sounding pitches and start times for MIDI comparison. */
export function getScoreAttacks(score: ScoreIR): Attack[] {
  return getScoreAttackMultiset(score).map(({ tick, midiPitch }) => ({ tick, midiPitch }));
}
