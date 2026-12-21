import assert from "node:assert/strict";
import { describeVoices } from "../src/playback-asset.js";
import { movements, performanceForMovement, readMovementScore, works } from "./corpus.js";
import type { OrchestralScore } from "./orchestral-audio-check.js";

// First written pitches checked against the printed editions, with the source's sounding interval.
const openingPitches: Record<string, Record<string, { written: number; transpose: number }>> = {
  "bwv232-credo-in-unum-deum": {
    P1: { written: 81, transpose: 0 }, P2: { written: 76, transpose: 0 },
    P3: { written: 76, transpose: 0 }, P4: { written: 69, transpose: 0 },
    P5: { written: 69, transpose: 0 }, P6: { written: 64, transpose: 0 },
    P7: { written: 57, transpose: 0 }, P8: { written: 57, transpose: 0 },
  },
  "bwv232-gratias-agimus-tibi": {
    P1: { written: 72, transpose: 2 }, P2: { written: 72, transpose: 2 },
    P3: { written: 67, transpose: 2 }, P4: { written: 43, transpose: 2 },
    P5: { written: 69, transpose: 0 }, P6: { written: 69, transpose: 0 },
    P7: { written: 62, transpose: 0 }, P8: { written: 50, transpose: 0 },
    P9: { written: 69, transpose: 0 }, P10: { written: 62, transpose: 0 },
    P11: { written: 57, transpose: 0 }, P12: { written: 69, transpose: 0 },
    P13: { written: 62, transpose: 0 }, P14: { written: 57, transpose: 0 },
    P15: { written: 50, transpose: 0 }, P16: { written: 50, transpose: 0 },
  },
  "bwv232-et-incarnatus-est": {
    P1: { written: 66, transpose: 0 }, P2: { written: 66, transpose: 0 },
    P3: { written: 79, transpose: 0 }, P4: { written: 74, transpose: 0 },
    P5: { written: 71, transpose: 0 }, P6: { written: 61, transpose: 0 },
    P7: { written: 59, transpose: 0 }, P8: { written: 47, transpose: 0 },
  },
  "bwv232-crucifixus": {
    P1: { written: 79, transpose: 0 }, P2: { written: 71, transpose: 0 },
    P3: { written: 71, transpose: 0 }, P4: { written: 67, transpose: 0 },
    P5: { written: 64, transpose: 0 }, P6: { written: 72, transpose: 0 },
    P7: { written: 65, transpose: 0 }, P8: { written: 57, transpose: 0 },
    P9: { written: 54, transpose: 0 }, P10: { written: 40, transpose: 0 },
  },
  "bwv232-confiteor-et-expecto": {
    P1: { written: 60, transpose: 2 }, P2: { written: 60, transpose: 2 },
    P3: { written: 60, transpose: 2 }, P4: { written: 48, transpose: 2 },
    P5: { written: 62, transpose: 0 }, P6: { written: 62, transpose: 0 },
    P7: { written: 62, transpose: 0 }, P8: { written: 62, transpose: 0 },
    P9: { written: 62, transpose: 0 }, P10: { written: 57, transpose: 0 },
    P11: { written: 54, transpose: 0 }, P12: { written: 73, transpose: 0 },
    P13: { written: 66, transpose: 0 }, P14: { written: 61, transpose: 0 },
    P15: { written: 54, transpose: 0 }, P16: { written: 49, transpose: 0 },
    P17: { written: 54, transpose: 0 },
  },
  "bwv825-praeludium": { upper: { written: 62, transpose: 0 }, lower: { written: 58, transpose: 0 } },
  "bwv825-allemande": { upper: { written: 77, transpose: 0 }, lower: { written: 46, transpose: 0 } },
  "bwv825-courante": { upper: { written: 70, transpose: 0 }, lower: { written: 58, transpose: 0 } },
  "bwv825-sarabande": { upper: { written: 74, transpose: 0 }, lower: { written: 62, transpose: 0 } },
  "bwv825-menuet": { upper: { written: 74, transpose: 0 }, lower: { written: 58, transpose: 0 } },
  "bwv825-gigue": { upper: { written: 77, transpose: 0 }, lower: { written: 62, transpose: 0 } },
  "bwv826-sinfonia": { upper: { written: 72, transpose: 0 }, lower: { written: 51, transpose: 0 } },
  "bwv826-allemande": { upper: { written: 80, transpose: 0 }, lower: { written: 48, transpose: 0 } },
  "bwv826-courante": { upper: { written: 72, transpose: 0 }, lower: { written: 60, transpose: 0 } },
  "bwv826-sarabande": { upper: { written: 67, transpose: 0 }, lower: { written: 48, transpose: 0 } },
  "bwv826-rondeau": { upper: { written: 84, transpose: 0 }, lower: { written: 72, transpose: 0 } },
  "bwv826-capriccio": { upper: { written: 67, transpose: 0 }, lower: { written: 51, transpose: 0 } },
  "bwv827-fantaisie": { upper: { written: 69, transpose: 0 }, lower: { written: 57, transpose: 0 } },
  "bwv827-allemande": { upper: { written: 76, transpose: 0 }, lower: { written: 45, transpose: 0 } },
  "bwv827-courante": { upper: { written: 74, transpose: 0 }, lower: { written: 45, transpose: 0 } },
  "bwv827-sarabande": { upper: { written: 69, transpose: 0 }, lower: { written: 57, transpose: 0 } },
  "bwv827-burlesca": { upper: { written: 69, transpose: 0 }, lower: { written: 52, transpose: 0 } },
  "bwv827-scherzo": { upper: { written: 76, transpose: 0 }, lower: { written: 52, transpose: 0 } },
  "bwv827-gigue": { upper: { written: 64, transpose: 0 }, lower: { written: 57, transpose: 0 } },
  "bwv828-ouverture": { upper: { written: 74, transpose: 0 }, lower: { written: 38, transpose: 0 } },
  "bwv828-allemande": { upper: { written: 66, transpose: 0 }, lower: { written: 38, transpose: 0 } },
  "bwv828-courante": { upper: { written: 66, transpose: 0 }, lower: { written: 38, transpose: 0 } },
  "bwv828-aria": { upper: { written: 69, transpose: 0 }, lower: { written: 62, transpose: 0 } },
  "bwv828-sarabande": { upper: { written: 78, transpose: 0 }, lower: { written: 62, transpose: 0 } },
  "bwv828-menuet": { upper: { written: 78, transpose: 0 }, lower: { written: 50, transpose: 0 } },
  "bwv828-gigue": { upper: { written: 62, transpose: 0 }, lower: { written: 57, transpose: 0 } },
  "bwv829-preambule": { upper: { written: 74, transpose: 0 }, lower: { written: 55, transpose: 0 } },
  "bwv829-allemande": { upper: { written: 79, transpose: 0 }, lower: { written: 55, transpose: 0 } },
  "bwv829-courante": { upper: { written: 74, transpose: 0 }, lower: { written: 55, transpose: 0 } },
  "bwv829-sarabande": { upper: { written: 74, transpose: 0 }, lower: { written: 55, transpose: 0 } },
  "bwv829-tempo-di-minuetto": { upper: { written: 62, transpose: 0 }, lower: { written: 62, transpose: 0 } },
  "bwv829-passepied": { upper: { written: 62, transpose: 0 }, lower: { written: 43, transpose: 0 } },
  "bwv829-gigue": { upper: { written: 74, transpose: 0 }, lower: { written: 62, transpose: 0 } },
  "bwv830-toccata": { upper: { written: 52, transpose: 0 }, lower: { written: 57, transpose: 0 } },
  "bwv830-allemande": { upper: { written: 79, transpose: 0 }, lower: { written: 52, transpose: 0 } },
  "bwv830-courante": { upper: { written: 71, transpose: 0 }, lower: { written: 52, transpose: 0 } },
  "bwv830-air": { upper: { written: 64, transpose: 0 }, lower: { written: 55, transpose: 0 } },
  "bwv830-sarabande": { upper: { written: 67, transpose: 0 }, lower: { written: 55, transpose: 0 } },
  "bwv830-tempo-di-gavotta": { upper: { written: 76, transpose: 0 }, lower: { written: 52, transpose: 0 } },
  "bwv830-gigue": { upper: { written: 64, transpose: 0 }, lower: { written: 52, transpose: 0 } },
  "bwv988-variation-08": { P1: { written: 62, transpose: 0 }, P2: { written: 55, transpose: 0 } },
  "bwv988-variation-10": { P1: { written: 55, transpose: 0 }, P2: { written: 55, transpose: 0 } },
  "bwv988-variation-11": { P1: { written: 71, transpose: 0 }, P2: { written: 55, transpose: 0 } },
  "bwv988-variation-13": { P1: { written: 71, transpose: 0 }, P2: { written: 55, transpose: 0 } },
  "bwv988-variation-17": { P1: { written: 71, transpose: 0 }, P2: { written: 43, transpose: 0 } },
  "bwv988-variation-26": { P1: { written: 55, transpose: 0 }, P2: { written: 71, transpose: 0 } },
  "bwv1041-allegro": { P1: { written: 76, transpose: 0 }, P2: { written: 76, transpose: 0 },
    P3: { written: 72, transpose: 0 }, P4: { written: 69, transpose: 0 }, P5: { written: 45, transpose: 0 },
    P6: { written: 33, transpose: 0 } },
  "bwv1042-allegro": { P1: { written: 64, transpose: 0 }, P2: { written: 64, transpose: 0 },
    P3: { written: 59, transpose: 0 }, P4: { written: 56, transpose: 0 }, P5: { written: 52, transpose: 0 } },
  "bwv1042-adagio": { P1: { written: 80, transpose: 0 }, P2: { written: 68, transpose: 0 },
    P3: { written: 64, transpose: 0 }, P4: { written: 61, transpose: 0 }, P5: { written: 61, transpose: 0 } },
  "bwv1042-allegro-assai": { P1: { written: 64, transpose: 0 }, P2: { written: 64, transpose: 0 },
    P3: { written: 68, transpose: 0 }, P4: { written: 59, transpose: 0 }, P5: { written: 52, transpose: 0 } },
  "bwv1046-allegro": { P1: { written: 67, transpose: -7 }, P2: { written: 60, transpose: -7 },
    P7: { written: 62, transpose: 3 } },
  "bwv1046-adagio": { P7: { written: 70, transpose: 3 } },
  "bwv1046-menuetto": { P1: { written: 60, transpose: -7 }, P2: { written: 60, transpose: -7 },
    P3: { written: 72, transpose: 0 }, P4: { written: 69, transpose: 0 }, P5: { written: 65, transpose: 0 },
    P6: { written: 57, transpose: 0 }, P7: { written: 69, transpose: 3 }, P8: { written: 72, transpose: 0 },
    P9: { written: 69, transpose: 0 }, P10: { written: 65, transpose: 0 }, P11: { written: 57, transpose: 0 },
    P12: { written: 45, transpose: 0 } },
  // The outer movements encode the violone at sounding pitch and the harpsichord an octave above it.
  "bwv1048-allegro": { P1: { written: 67, transpose: 0 }, P2: { written: 67, transpose: 0 },
    P3: { written: 67, transpose: 0 }, P4: { written: 55, transpose: 0 }, P5: { written: 55, transpose: 0 },
    P6: { written: 55, transpose: 0 }, P7: { written: 43, transpose: 0 }, P8: { written: 43, transpose: 0 },
    P9: { written: 43, transpose: 0 }, P10: { written: 31, transpose: 0 }, P11: { written: 43, transpose: 0 } },
  "bwv1048-adagio": { P1: { written: 69, transpose: 0 }, P2: { written: 64, transpose: 0 },
    P3: { written: 64, transpose: 0 }, P4: { written: 69, transpose: 0 }, P5: { written: 60, transpose: 0 },
    P6: { written: 48, transpose: 0 }, P7: { written: 48, transpose: 0 }, P8: { written: 48, transpose: 0 },
    P9: { written: 48, transpose: 0 }, P10: { written: 48, transpose: -12 } },
  "bwv1048-allegro-finale": { P1: { written: 67, transpose: 0 }, P2: { written: 67, transpose: 0 },
    P3: { written: 67, transpose: 0 }, P4: { written: 67, transpose: 0 }, P5: { written: 67, transpose: 0 },
    P6: { written: 67, transpose: 0 }, P7: { written: 55, transpose: 0 }, P8: { written: 55, transpose: 0 },
    P9: { written: 55, transpose: 0 }, P10: { written: 43, transpose: 0 }, P11: { written: 55, transpose: 0 } },
  "bwv1049-andante": { P1: { written: 83, transpose: 0 }, P2: { written: 83, transpose: 0 },
    P3: { written: 83, transpose: 0 }, P4: { written: 83, transpose: 0 }, P5: { written: 79, transpose: 0 },
    P6: { written: 64, transpose: 0 }, P7: { written: 40, transpose: 0 }, P8: { written: 40, transpose: -12 },
    P9: { written: 40, transpose: 0 } },
  "bwv1049-presto": { P1: { written: 74, transpose: 0 }, P2: { written: 79, transpose: 0 },
    P3: { written: 79, transpose: 0 }, P4: { written: 74, transpose: 0 }, P5: { written: 67, transpose: 0 },
    P6: { written: 62, transpose: 0 }, P7: { written: 55, transpose: 0 }, P8: { written: 55, transpose: -12 },
    P9: { written: 55, transpose: 0 } },
  "bwv1066-ouverture": { P1: { written: 76, transpose: 0 }, P3: { written: 36, transpose: 0 },
    P7: { written: 36, transpose: 0 } },
  "bwv1066-gavotte": { P1: { written: 76, transpose: 0 } },
  "bwv1068-air": { P1: { written: 78, transpose: 0 }, P2: { written: 74, transpose: 0 },
    P3: { written: 69, transpose: 0 }, P4: { written: 50, transpose: 0 } },
  "bwv1079-ricercar-a-6": { P1: { written: 43, transpose: 0 }, P2: { written: 48, transpose: 0 },
    P3: { written: 55, transpose: 0 }, P4: { written: 60, transpose: 0 }, P5: { written: 67, transpose: 0 },
    P6: { written: 72, transpose: 0 } },
  "bwv1080-contrapunctus-1": { P1: { written: 69, transpose: 0 }, P2: { written: 62, transpose: 0 },
    P3: { written: 57, transpose: 0 }, P4: { written: 50, transpose: 0 } },
  "bwv1080-contrapunctus-12-inversus": { P1: { written: 69, transpose: 0 } },
  "bwv1080-canon-alla-duodecima": { P1: { written: 69, transpose: 0 }, P2: { written: 50, transpose: 0 } },
  "bwv1080-fuga-a-2-clav-inversus": { P1: { written: 74, transpose: 0 }, P2: { written: 50, transpose: 0 },
    P3: { written: 69, transpose: 0 }, P4: { written: 57, transpose: 0 } },
};

const artOfFugueAudioCases = new Set([
  "contrapunctus-1", "contrapunctus-5", "contrapunctus-6", "contrapunctus-7", "contrapunctus-11",
  "contrapunctus-12-inversus", "canon-per-augmentationem-in-contrario-motu", "canon-alla-duodecima",
  "fuga-a-2-clav-inversus", "contrapunctus-14",
]);
const goldbergAudioCases = new Set(["variation-08", "variation-10", "variation-11", "variation-13", "variation-17", "variation-26"]);
const soloStringAudioCases = new Set([
  "bwv1001-adagio", "bwv1004-corrente",
  "bwv1003-grave", "bwv1003-allegro", "bwv1005-largo",
  "bwv1010-sarabande", "bwv1011-allemande", "bwv1011-courante", "bwv1011-gavotte",
  "bwv1012-prelude", "bwv1012-courante",
]);

export function catalogueAudioCases(): OrchestralScore[] {
  const collections = new Set(["Brandenburg Concertos", "Orchestral Suites", "Violin Concertos"]);
  const partitas = new Set(works.filter(({ collection }) => collection === "Keyboard Partitas").map(({ workId }) => workId));
  // BWV 1043 has separate hard-coded PCM and mix checks for all three movements.
  const orchestralWorks = new Set(works.filter(({ workId, collection }) =>
    workId !== "bwv1043" && collections.has(collection)).map(({ workId }) => workId));
  return movements.filter(({ id, workId, movementId }) => orchestralWorks.has(workId) ||
    (workId === "bwv988" && goldbergAudioCases.has(movementId)) || soloStringAudioCases.has(id) ||
    partitas.has(workId) || (workId === "bwv232" && movementId !== "kyrie-eleison-ii") || workId === "bwv1079" ||
    (workId === "bwv1080" && artOfFugueAudioCases.has(movementId))).map((movement) => {
    const score = readMovementScore(movement);
    const performance = performanceForMovement(score, movement);
    const selection = {
      workId: movement.workId, movementId: movement.movementId,
      label: `${movement.catalogue.label} ${movement.title}${movement.movementId === "allegro-finale" ? " (finale)" : ""}`,
      durationSeconds: performance.durationSeconds,
    };
    if (soloStringAudioCases.has(movement.id)) {
      assert.ok(!score.parts && !performance.voices, movement.id);
      return { ...selection, parts: [], soloNotes: performance.notes.length, usesCompressor: false };
    }
    const manualVoices = partitas.has(movement.workId);
    const voices = manualVoices ? describeVoices(movement.voices).voices : performance.voices;
    assert.ok(voices && (manualVoices ? !score.parts : score.parts), movement.id);
    const partPitches = openingPitches[movement.id];
    if (manualVoices || movement.workId === "bwv232" || movement.workId === "bwv1048" || movement.workId === "bwv1049") {
      assert.ok(partPitches, movement.id);
      assert.deepEqual(voices.map(({ id }) => id), Object.keys(partPitches), movement.id);
    }
    const counts = new Map<string, number>();
    for (const { voiceId } of performance.notes) {
      assert.ok(voiceId, movement.id);
      counts.set(voiceId, (counts.get(voiceId) ?? 0) + 1);
    }
    return {
      ...selection,
      manualVoices,
      ...((manualVoices || movement.id === "bwv1068-air" || movement.workId === "bwv1042" || movement.workId === "bwv1080" ||
        movement.workId === "bwv988" || movement.id === "bwv1079-canon-per-tonos") &&
        { usesCompressor: false }),
      parts: voices.map(({ id, name, partId }) => ({ id, name, ...(partId && { partId }), notes: counts.get(id) ?? 0,
        ...(partPitches?.[id] && { firstPitch: partPitches[id] }),
      })),
    };
  });
}
