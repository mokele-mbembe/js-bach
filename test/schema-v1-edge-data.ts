import type { NoteEvent, ScoreIR } from "../src/score-ir.js";

const note: NoteEvent = {
  kind: "note", voice: "1", staff: 1, offsetTicks: 0, durationTicks: 12, notations: [],
  pitch: { step: "C", alter: 0, octave: 4 }, tieStart: false, tieStop: false,
};

const core: ScoreIR = {
  workNumber: undefined, title: "\uFEFFPrélude 𝄞 声", composer: "\uD800",
  partId: "P1", ticksPerQuarter: 12, tempoChanges: [{ tick: 0, beatsPerMinute: 89.125 }, { tick: 4096, beatsPerMinute: 99.00001 }],
  measures: [{
    number: "0", startTick: 0, durationTicks: 16_384, repeatStart: undefined, implicit: false, barlineFermatas: [],
    attributeChanges: [{
      offsetTicks: 0, staves: 3,
      keys: [{ staff: 2, fifths: -0, mode: undefined }, { fifths: -3, mode: "minor" }],
      meters: [{ groups: [{ beats: [3, 2], beatType: 8 }, { beats: [1], beatType: 4 }] }],
      clefs: [{ staff: 3, sign: "F", line: 4, octaveChange: -1, additional: true }, { sign: "G", additional: false }],
    }],
    events: [
      {
        ...note, offsetTicks: 4096, grace: undefined, chord: undefined, tieStart: true,
        pitch: { step: "G", octave: 4, alter: -0 },
        noteValue: { type: "eighth", dots: 1 },
        timeModification: { actualNotes: 3, normalNotes: 2, normalType: undefined, normalDots: 1 },
        notations: [{ kind: "accidental-mark", text: "♭", attributes: { z: "2", a: "1" }, source: "ornaments" }],
      },
      { ...note, pitch: { step: "D", octave: 11, alter: -2 }, noteValue: undefined, timeModification: undefined },
      { kind: "rest", voice: "休符", staff: 2, offsetTicks: 8192, durationTicks: 128, notations: [], noteValue: {} },
      ...Array.from({ length: 24 }, (_, index): NoteEvent => ({
        ...note, voice: `声-${index}`, offsetTicks: index % 2 === 0 ? 2048 : 0,
        pitch: { step: "A", octave: 4, alter: (index % 3) - 1 },
      })),
    ],
  }],
};

const lead = { ...note, partId: "P1", instrumentId: "upper" };
const grace = { ...lead, durationTicks: 0 };
const fermata = { kind: "fermata", text: "square", attributes: { type: "inverted" }, source: undefined };
const vocal: ScoreIR = {
  partId: "P1", ticksPerQuarter: 12, tempoChanges: [],
  parts: [
    { id: "P1", name: "Chœur", instruments: [{ id: "upper", name: "Upper", midiProgram: 128 }, { id: "lower", name: "Lower", midiProgram: undefined }] },
    { id: "P2", name: undefined, instruments: [] },
  ],
  measures: [{
    number: "1", startTick: 0, durationTicks: 12,
    attributeChanges: [{ offsetTicks: 0, partId: "P1", staves: 2,
      transposes: [{ chromatic: -2, diatonic: -1 }, { staff: 2, chromatic: 0, octaveChange: 1, diatonic: undefined }],
      meters: [{ groups: [], senzaMisura: "" }, { staff: 2, groups: [], senzaMisura: undefined }] },
    { offsetTicks: 12, partId: undefined, transposes: [] }],
    barlineFermatas: [{ offsetTicks: 12, partId: "P1", location: "right", mark: fermata }],
    graceGroups: [{ anchorEvent: 2, anchorMeasureOffset: 1, eventIndices: [2, 3] }],
    figuredBass: [{
      offsetTicks: 3, durationTicks: 9, anchorEvent: 1, partId: "P2", parentheses: true,
      figures: [{ prefix: "sharp", number: "6", suffix: "slash", extend: { type: "stop" } }, { extend: undefined }],
    }],
    events: [
      { ...lead, notations: [fermata], lyrics: [{ number: "2", name: "Strophe", elements: [
        { kind: "syllabic", text: "begin" }, { kind: "text", text: "Schön" }, { kind: "elision", text: "‿" },
        { kind: "syllabic", text: "end" }, { kind: "text", text: "Grüße" }, { kind: "extend", type: "start" },
        { kind: "extend", type: "continue" }, { kind: "end-line" }, { kind: "end-paragraph" }, { kind: "laughing" }, { kind: "humming" },
      ] }, { number: "1", name: undefined, elements: [] }] },
      { ...note, partId: "P2", instrumentId: undefined, lyrics: [] },
      { ...grace, offsetTicks: 12, grace: { type: "16th", attributes: { "steal-time-following": "15.5", slash: "yes" } } },
      { ...grace, offsetTicks: 12, chord: true, grace: { attributes: {} } },
    ],
  }, {
    number: "2", startTick: 12, durationTicks: 12,
    graceGroups: [{ anchorEvent: 0, anchorMeasureOffset: -1, eventIndices: [0, 1] }],
    figuredBass: undefined,
    events: [
      { ...grace, grace: { type: undefined, attributes: { "steal-time-previous": "30" } } },
      { ...grace, chord: true, grace: { attributes: {} } },
      { ...lead, lyrics: undefined },
      { kind: "rest", partId: "P2", voice: "1", staff: 1, offsetTicks: 0, durationTicks: 12, notations: [] },
    ],
  }],
};

const navigation: ScoreIR = {
  partId: "Organ", ticksPerQuarter: 12, tempoChanges: [],
  staffRoles: [{ partId: "Organ", staff: 1, role: "manual" }, { partId: "Organ", staff: 3, role: "pedal" }],
  measures: [{
    number: "1", startTick: 0, durationTicks: 12, repeatStart: true,
    navigation: [{ kind: "segno", label: "S" }],
    events: [note, { ...note, staff: 3, pitch: { step: "E", octave: 2, alter: -1 } }],
  }, {
    number: "2", startTick: 12, durationTicks: 12, repeatEnd: 3,
    endings: [{ type: "start", passes: [1, 2], text: "1.–2." }, { type: "stop", passes: [1, 2], text: undefined }],
    events: [note],
  }, {
    number: "3", startTick: 24, durationTicks: 12,
    endings: [{ type: "start", passes: [3] }, { type: "discontinue", passes: [3] }],
    navigation: [{ kind: "fine", passes: undefined }, { kind: "tocoda", label: "T", passes: [2] }],
    events: [note],
  }, {
    number: "4", startTick: 36, durationTicks: 12, repeatStart: true, repeatEnd: 2, repeatAfterJump: false,
    navigation: [{ kind: "dacapo" }, { kind: "dalsegno", label: "S", passes: [1, 3] }],
    events: [note],
  }, {
    number: "5", startTick: 48, durationTicks: 12, repeatStart: true, repeatEnd: 2, repeatAfterJump: true,
    navigation: [{ kind: "coda", label: "T" }],
    events: [note],
  }, {
    number: "6", startTick: 60, durationTicks: 12, repeatAfterJump: undefined,
    endings: [], navigation: undefined, events: [],
  }],
};

export const schemaV1EdgeScores = { core, vocal, navigation };

// The archived writer from PR #47 produced these bytes. Keep them literal so
// the current codec never creates its own reference data.
export const schemaV1EdgePayloads = {
  core: [
    "SkJJUgEBAaoEJyjvu79QcsOpbHVkZSDwnYSeIOWjsBEiXHVkODAwIgRQMQIxDOS8keespgrlo7AtMArlo7AtMQrlo7AtMgrlo7At",
    "Mwrlo7AtNArlo7AtNQrlo7AtNgrlo7AtNwrlo7AtOArlo7AtOQzlo7AtMTAM5aOwLTExDOWjsC0xMgzlo7AtMTMM5aOwLTE0DOWj",
    "sC0xNQzlo7AtMTYM5aOwLTE3DOWjsC0xOAzlo7AtMTkM5aOwLTIwDOWjsC0yMQzlo7AtMjIM5aOwLTIzAjAKbWlub3ICRgJHDGVp",
    "Z2h0aB5hY2NpZGVudGFsLW1hcmsCYQJ6AjIG4pmtAQIjAyQlASIAJgICIwIBAAABAwIBAgEBAgMCDAIAgEAAAAAAAEhWQBJr8SkA",
    "wFhAAR0AgIABGwEAAgACAQACAwICAgIBAQAHIAIBAAICAwIIAQEEAgICAx8CBAIDAgEAIAAAAgACAOMDgQIgAQEBAQEBAQEBAQEB",
    "AQEBAQEBAQEBAQEBgECBQICAAYFggSCAIIEggCCBIIAggSCAIIEggCCBIIAggSCAIIEggCCBIIAggSCAIIEggCCBIAwMgAEMDAwM",
    "DAwMDAwMDAwMDAwMDAwMDAwMDAwDAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwBAQIBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEA",
    "BAQBAAELBWZkZWZkZWZkZWZkZWZkZWZkZWZkZWZkZQAAAQAMAwE=",
  ].join(""),
  vocal: [
    "SkJJUgEHAbICHQRQMQIxAjIOZmVybWF0YQh0eXBlEGludmVydGVkDHNxdWFyZQgxNnRoCnNsYXNoBnllcyhzdGVhbC10aW1lLWZv",
    "bGxvd2luZwgxNS41JnN0ZWFsLXRpbWUtcHJldmlvdXMEMzAMQ2jFk3VyCnVwcGVyClVwcGVyCmxvd2VyCkxvd2VyBFAyDlN0cm9w",
    "aGUKYmVnaW4MU2Now7ZuBuKAvwZlbmQOR3LDvMOfZQpzaGFycAI2AAQBBAUCCAkKCwABDA0BAwAGAQAAAAAAAAwAAgECABgMDAQE",
    "AAAAAgIAAgIAAgIAAAICAAAMAAAAAAIBDAIAAAAAAACBAQERGREZAQAAABgAAAAAAAwMAAAAAAwMAQEBAQEBAQEBAQEBAQEBAVVV",
    "VVVVVVUBAAkBAAIBAwACA0gCAgAQAgIPEAKAARESARMBAgACAAQAAhEAFQEAAhEAAhECAAICAgAFAgMAAgIAAQICAAECAAEAAgAE",
    "AAIRAAIRAAIRABUAAAAFVAIAAgACAgQWCwAVARYCFwAYARkDAgADAgIEBQYHAwEAAAIAAgEDAQIJFQIBAhwdCgICAQAAAAECAQIC",
    "AgICAwEAAgAeAAEAAQIBAQIBAAIDAgABAA==",
  ].join(""),
  navigation: [
    "SkJJUgEZAYcBCgpPcmdhbgIxAjICMwI0AjUCNgJTDjEu4oCTMi4CVAAAAAAAAAAADAAGAQIDBAUGABgYGBgYDAwMDAwMAgEBAQEA",
    "AgAAAAAAAgMAAAAAAAAAAAICAgAAAAICAgAAAAAAAAAAAQEBAQEBAAAAAAAADAwMDAwMAQEBAQEBAQMBAQEBVTNVVVVVB0cGAAAC",
    "AQAHAAACAgACAQIKAQIBAgEAAAACAgABAwACAQMAAgIFAQQJAgECAAAAAgICAAMHAgIBAwIAAAACAQEJAgEAAgABAQkIAgIAAQAA",
    "AwE=",
  ].join(""),
};
