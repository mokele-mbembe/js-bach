import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { nodeResolve } from "@rollup/plugin-node-resolve";
import { build as esbuild, version as esbuildVersion } from "esbuild";
import { chromium, type Browser } from "playwright";
import { rollup, VERSION as rollupVersion } from "rollup";
import { build as viteBuild, version as viteVersion } from "vite";
import { readPerformanceHashes } from "./corpus-baseline.js";
import { movements as scoredMovements, performanceForMovement, readMovementScore, works, type CorpusWork, type ScoredMovement } from "./corpus.js";

const packageName = "@mokele-mbembe/js-bach";
const catalogSpecifier = `${packageName}/catalog`;
const openingWork = `${packageName}/works/bwv846`;
const target = `${packageName}/works/bwv846/prelude`;
const secondTarget = `${packageName}/works/bwv847/fugue`;
const wholeWork = `${packageName}/works/bwv848`;
const inventions = works.filter(({ collection }) => collection === "Two-Part Inventions");
const invention = inventions.find(({ workId }) => workId === "bwv772") ??
  assert.fail("BWV 772 is missing from the source catalogue");
assert.equal(invention.defaultMovementId, "invention");
const inventionTarget = `${packageName}/works/${invention.workId}/${invention.defaultMovementId}`;
const sinfonias = works.filter(({ collection }) => collection === "Three-Part Sinfonias");
const sinfonia = sinfonias.find(({ workId }) => workId === "bwv787") ??
  assert.fail("BWV 787 is missing from the source catalogue");
assert.equal(sinfonia.defaultMovementId, "sinfonia");
const sinfoniaTarget = `${packageName}/works/${sinfonia.workId}/${sinfonia.defaultMovementId}`;
const auditedSinfoniaTarget = `${packageName}/works/bwv788/sinfonia`;
const firstPartita = `${packageName}/works/bwv825`;
const firstPartitaOpenings = {
  praeludium: [62, 58, 70], allemande: [77, 77, 46], courante: [70, 70, 58],
  sarabande: [74, 65, 70, 62, 58], menuet: [74, 58, 70], gigue: [77, 62, 70],
};
const secondPartita = `${packageName}/works/bwv826`;
const secondPartitaOpenings = {
  sinfonia: [72, 75, 67, 51, 55, 60, 48], allemande: [80, 79, 77], courante: [72, 72, 63],
  sarabande: [67, 67, 48], rondeau: [84, 72, 74], capriccio: [51, 48, 67],
};
const thirdPartita = `${packageName}/works/bwv827`;
const thirdPartitaOpenings = {
  fantaisie: [57, 69, 71, 45], allemande: [76, 45, 48], courante: [74, 72, 71], sarabande: [69, 68, 69],
  burlesca: [69, 52, 57, 45, 48], scherzo: [76, 52, 57, 45, 48], gigue: [64, 57, 60],
};
const fourthPartita = `${packageName}/works/bwv828`;
const fourthPartitaOpenings = {
  ouverture: [74, 78, 69, 38, 50], allemande: [66, 57, 62, 66, 38], courante: [66, 57, 62, 66, 38],
  aria: [69, 66, 62], sarabande: [78, 69, 62], menuet: [78, 50, 62], gigue: [62, 66, 69],
};
const fifthPartita = `${packageName}/works/bwv829`;
const fifthPartitaOpenings = {
  preambule: [74, 72, 71], allemande: [79, 79, 71, 74, 55], courante: [74, 76, 78], sarabande: [74, 71],
  "tempo-di-minuetto": [62, 62, 55], passepied: [62, 43], gigue: [74, 76],
};
const sixthPartita = `${packageName}/works/bwv830`;
const sixthPartitaOpenings = {
  toccata: [52, 55, 59, 64], allemande: [79, 79, 71, 76, 52], courante: [71, 71, 52],
  air: [64, 55, 59, 52], sarabande: [67, 59, 64, 55, 52], "tempo-di-gavotta": [76, 52], gigue: [64, 66],
};
const celloSuites = works.filter(({ collection }) => collection === "Cello Suites");
const cello = celloSuites.find(({ workId }) => workId === "bwv1007") ?? assert.fail("BWV 1007 is missing from the source catalogue");
assert.deepEqual(cello.movements.map(({ movementId }) => movementId), [
  "prelude", "allemande", "courante", "sarabande", "menuet", "gigue",
], "BWV 1007 must list all six movements in suite order");
assert.equal(cello.defaultMovementId, "prelude");
const celloWork = `${packageName}/works/${cello.workId}`;
const celloMovements = scoredMovements.filter(({ workId }) => workId === cello.workId);
const celloDefault = celloMovements.find(({ movementId }) => movementId === cello.defaultMovementId) ??
  assert.fail("BWV 1007 must have a playable default");
const celloTarget = `${celloWork}/${celloDefault.movementId}`;
const secondSuite = `${packageName}/works/bwv1008`;
const secondSuiteCourante = `${secondSuite}/courante`;
const secondSuiteMovements = scoredMovements.filter(({ workId }) => workId === "bwv1008");
const thirdSuite = `${packageName}/works/bwv1009`;
const couranteTarget = `${packageName}/works/bwv1009/courante`;
const fourthSuite = `${packageName}/works/bwv1010`;
const fourthSuiteMovements = scoredMovements.filter(({ workId }) => workId === "bwv1010");
const gigueTarget = `${fourthSuite}/gigue`;
const fourthSuiteAllemande = `${fourthSuite}/allemande`;
const fifthSuite = celloSuites.find(({ workId }) => workId === "bwv1011") ??
  assert.fail("BWV 1011 is missing from the source catalogue");
const fifthSuiteWork = `${packageName}/works/${fifthSuite.workId}`;
const scordaturaTarget = `${fifthSuiteWork}/sarabande`;
// Sounding pitches in score-voice order, including the retuned top string.
const fifthSuiteOpenings = {
  prelude: [48, 36], allemande: [60, 60, 36, 51, 43], courante: [48, 48, 36],
  sarabande: [55, 51, 47], gavotte: [55, 48, 51, 60], gigue: [55],
};
assert.deepEqual(fifthSuite.movements.map(({ movementId, availability }) => [movementId, availability]),
  Object.keys(fifthSuiteOpenings).map((id) => [id, "playable"]));
assert.equal(fifthSuite.defaultMovementId, "prelude");
const sixthSuite = `${packageName}/works/bwv1012`;
const siciliana = scoredMovements.find(({ id }) => id === "bwv1001-siciliana") ??
  assert.fail("BWV 1001 Siciliana is missing from the source catalogue");
const violinSonata = `${packageName}/works/bwv1001`;
const violinSonataMovements = scoredMovements.filter(({ workId }) => workId === "bwv1001");
const sicilianaTarget = `${violinSonata}/siciliana`;
const violinPartita = `${packageName}/works/bwv1002`;
const violinPartitaMovements = scoredMovements.filter(({ workId }) => workId === "bwv1002");
const aMinorSonata = `${packageName}/works/bwv1003`;
const dMinorPartita = `${packageName}/works/bwv1004`;
const dMinorPartitaMovements = scoredMovements.filter(({ workId }) => workId === "bwv1004");
const cMajorSonata = `${packageName}/works/bwv1005`;
const eMajorPartita = `${packageName}/works/bwv1006`;
const eMajorMovements = scoredMovements.filter(({ workId }) => workId === "bwv1006");
const brandenburgWork = `${packageName}/works/bwv1046`;
const brandenburgMovements = scoredMovements.filter(({ workId }) => workId === "bwv1046");
const thirdConcerto = works.find(({ workId }) => workId === "bwv1048") ??
  assert.fail("BWV 1048 is missing from the source catalogue");
assert.deepEqual(thirdConcerto.movements.map(({ movementId, availability }) => [movementId, availability]), [
  ["allegro", "playable"], ["adagio", "playable"], ["allegro-finale", "playable"],
]);
assert.equal(thirdConcerto.defaultMovementId, "allegro");
const thirdConcertoWork = `${packageName}/works/${thirdConcerto.workId}`;
const thirdConcertoAllegro = `${thirdConcertoWork}/allegro`;
const thirdConcertoAdagio = `${thirdConcertoWork}/adagio`;
const thirdConcertoFinale = `${thirdConcertoWork}/allegro-finale`;
const thirdConcertoOpening = [67, 67, 67, 55, 55, 55, 43, 43, 43, 31, 43];
const cadenceOpening = [69, 64, 64, 69, 60, 48, 48, 48, 48, 36];
// Only Violin 1 and the three violas enter on the first beat of the finale.
const thirdConcertoFinaleOpening = [67, 67, 67, 67];
const fourthConcerto = works.find(({ workId }) => workId === "bwv1049") ??
  assert.fail("BWV 1049 is missing from the source catalogue");
assert.deepEqual(fourthConcerto.movements.map(({ movementId, availability }) => [movementId, availability]), [
  ["allegro", "unavailable"], ["andante", "playable"], ["presto", "playable"],
]);
assert.equal(fourthConcerto.defaultMovementId, "andante");
const fourthConcertoWork = `${packageName}/works/${fourthConcerto.workId}`;
const fourthConcertoAndante = `${fourthConcertoWork}/andante`;
const fourthConcertoPresto = `${fourthConcertoWork}/presto`;
const andanteOpening = [40, 28, 40];
const prestoOpening = [62, 55, 55];
const sixthConcerto = `${packageName}/works/bwv1051`;
const sixthConcertoMovements = scoredMovements.filter(({ workId }) => workId === "bwv1051");
const sixthConcertoFinale = sixthConcertoMovements.find(({ movementId }) => movementId === "allegro-finale") ??
  assert.fail("BWV 1051 finale is missing from the source catalogue");
const orchestralSuite = `${packageName}/works/bwv1066`;
const orchestralSuiteMovements = scoredMovements.filter(({ workId }) => workId === "bwv1066");
const orchestralGavotte = orchestralSuiteMovements.find(({ movementId }) => movementId === "gavotte") ??
  assert.fail("BWV 1066 Gavotte is missing from the source catalogue");
const thirdOrchestralSuite = `${packageName}/works/bwv1068`;
const airOpening = [78, 74, 69, 50];
const artOfFugue = works.find(({ workId }) => workId === "bwv1080") ??
  assert.fail("BWV 1080 is missing from the source catalogue");
const artOfFugueWork = `${packageName}/works/${artOfFugue.workId}`;
const artOfFugueMovements = scoredMovements.filter(({ workId }) => workId === artOfFugue.workId);
const artOfFugueCanon = artOfFugueMovements.find(({ movementId }) => movementId === "canon-per-augmentationem-in-contrario-motu") ??
  assert.fail("BWV 1080 must include the playable augmentation canon");
const musicalOffering = works.find(({ workId }) => workId === "bwv1079") ??
  assert.fail("BWV 1079 is missing from the source catalogue");
const musicalOfferingWork = `${packageName}/works/${musicalOffering.workId}`;
const musicalOfferingMovements = scoredMovements.filter(({ workId }) => workId === musicalOffering.workId);
const ricercar = musicalOfferingMovements.find(({ movementId }) => movementId === "ricercar-a-6") ??
  assert.fail("BWV 1079 must include the playable six-voice Ricercar");
const goldberg = works.find(({ workId }) => workId === "bwv988") ?? assert.fail("BWV 988 is missing from the source catalogue");
const goldbergWork = `${packageName}/works/${goldberg.workId}`;
const goldbergMovements = scoredMovements.filter(({ workId }) => workId === goldberg.workId);
const goldbergDefault = goldbergMovements.find(({ movementId }) => movementId === goldberg.defaultMovementId) ??
  assert.fail("BWV 988 must have a playable default");
const goldbergTarget = `${goldbergWork}/${goldbergDefault.movementId}`;
const originalGoldberg = goldbergMovements.find(({ movementId }) => movementId === "variation-07") ??
  assert.fail("BWV 988 must retain the previously verified Variation 7");
const originalGoldbergTarget = `${goldbergWork}/${originalGoldberg.movementId}`;
const concerto = works.find(({ workId }) => workId === "bwv1043") ??
  assert.fail("BWV 1043 is missing from the source catalogue");
assert.deepEqual(concerto.movements.map(({ movementId, availability }) => [movementId, availability]), [
  ["vivace", "playable"], ["largo-ma-non-tanto", "playable"], ["allegro", "playable"],
], "BWV 1043 must list all three playable movements in concerto order");
assert.equal(concerto.defaultMovementId, "vivace");
const concertoWork = `${packageName}/works/${concerto.workId}`;
const concertoTarget = `${concertoWork}/${concerto.defaultMovementId}`;
const largoTarget = `${concertoWork}/largo-ma-non-tanto`;
const allegroTarget = `${concertoWork}/allegro`;
const recoveryWorks = ["bwv776", "bwv1043", "bwv1008", fourthConcerto.workId, artOfFugue.workId, musicalOffering.workId].map((id) =>
  works.find(({ workId }) => workId === id) ?? assert.fail(`Missing source recovery work ${id}`));
const recoveryWorkSpecs = recoveryWorks.map(({ workId }) => `${packageName}/works/${workId}`);
// The four opening pitches come from the Mutopia MIDI's four parts that enter together.
const concertoOpening = [62, 62, 65, 50];
const largoOpening = [77, 69, 65, 60, 53];
const allegroOpening = [74, 74, 69, 65];
const aMinorConcerto = `${packageName}/works/bwv1041`;
const eMajorConcerto = `${packageName}/works/bwv1042`;
const aMinorConcertoMovements = scoredMovements.filter(({ workId }) => workId === "bwv1041");
const eMajorConcertoMovements = scoredMovements.filter(({ workId }) => workId === "bwv1042");
const mass = works.find(({ workId }) => workId === "bwv232") ?? assert.fail("BWV 232 is missing from the source catalogue");
assert.equal(mass.defaultMovementId, "kyrie-eleison-ii");
const massWork = `${packageName}/works/${mass.workId}`;
const kyrieTarget = `${massWork}/${mass.defaultMovementId}`;
const massCases = {
  "kyrie-eleison-ii": { opening: [54, 54, 54], parts: 13, notes: 3051 },
  "gratias-agimus-tibi": { opening: [50, 50, 50], parts: 16, notes: 2776 },
  "credo-in-unum-deum": { opening: [64], parts: 8, notes: 1186 },
  "et-incarnatus-est": { opening: [47, 66, 66], parts: 8, notes: 1059 },
  crucifixus: { opening: [71, 67, 64, 40], parts: 10, notes: 1226 },
  "confiteor-et-expecto": { opening: [54, 56, 73, 57], parts: 17, notes: 7096 },
};
assert.deepEqual(mass.movements.map(({ movementId }) => movementId), Object.keys(massCases));
function massMovement(id: keyof typeof massCases) {
  return { movements: [`${massWork}/${id}`], pitches: [massCases[id].opening] };
}
const organ = works.find(({ workId }) => workId === "bwv639") ?? assert.fail("BWV 639 is missing from the source catalogue");
const orgelbuechleinWorks = works.filter(({ collection }) => collection === "Orgelbüchlein");
assert.equal(orgelbuechleinWorks.length, 11, "Orgelbüchlein must include BWV 603–612 and BWV 639");
assert.equal(organ.defaultMovementId, "chorale");
const organWork = `${packageName}/works/${organ.workId}`;
const organTarget = `${organWork}/${organ.defaultMovementId}`;
const organOpening = [72, 56, 29];
const christmasPuerTarget = `${packageName}/works/bwv603/chorale`;
const christmasInDulciTarget = `${packageName}/works/bwv608/chorale`;
const graveOpening = [76, 57, 72, 69];
const celloSixthPreludeOpening = [50, 50, 50];
const violinLargoOpening = [69, 65, 70];
const origin = "http://compact-package.test";

function firstPitch(movement: ScoredMovement): number {
  const [first] = performanceForMovement(readMovementScore(movement), movement).notes;
  assert.ok(first, `${movement.id} has no note to audition`);
  return first.midiPitch;
}

const celloMovementSpecs = celloMovements.map(({ movementId }) => `${celloWork}/${movementId}`);
const scenarios = {
  signature: { movements: [], pitches: [[70, 69, 72, 71]] },
  catalog: { movements: [], pitches: [] },
  "source-recovery-metadata": { movements: [], pitches: [] },
  "one-movement": { movements: [target], pitches: [[60]] },
  "two-movements": { movements: [target, secondTarget], pitches: [[60], [72]] },
  "work-all": { movements: [`${wholeWork}/prelude`, `${wholeWork}/fugue`], pitches: [[77], [68]], all: `${wholeWork}/all` },
  // The first note is C4 in the PDMX reference MIDI for BWV 772.
  "invention-movement": { movements: [inventionTarget], pitches: [[60]] },
  // The Mutopia reference MIDI for BWV 787 opens with C3.
  "sinfonia-movement": { movements: [sinfoniaTarget], pitches: [[48]] },
  // Mutopia BWV 788 opens with the middle voice on C5.
  "sinfonia-with-unisons": { movements: [auditedSinfoniaTarget], pitches: [[72]] },
  "keyboard-partita-first-menuet": {
    movements: [`${firstPartita}/menuet`], pitches: [firstPartitaOpenings.menuet],
  },
  "keyboard-partita-first-all": {
    movements: Object.keys(firstPartitaOpenings).map((id) => `${firstPartita}/${id}`),
    pitches: Object.values(firstPartitaOpenings), all: `${firstPartita}/all`,
  },
  "keyboard-partita-second-sinfonia": {
    movements: [`${secondPartita}/sinfonia`], pitches: [secondPartitaOpenings.sinfonia],
  },
  "keyboard-partita-second-all": {
    movements: Object.keys(secondPartitaOpenings).map((id) => `${secondPartita}/${id}`),
    pitches: Object.values(secondPartitaOpenings), all: `${secondPartita}/all`,
  },
  "keyboard-partita-third-fantaisie": {
    movements: [`${thirdPartita}/fantaisie`], pitches: [thirdPartitaOpenings.fantaisie],
  },
  "keyboard-partita-third-all": {
    movements: Object.keys(thirdPartitaOpenings).map((id) => `${thirdPartita}/${id}`),
    pitches: Object.values(thirdPartitaOpenings), all: `${thirdPartita}/all`,
  },
  "keyboard-partita-fourth-ouverture": {
    movements: [`${fourthPartita}/ouverture`], pitches: [fourthPartitaOpenings.ouverture],
  },
  "keyboard-partita-fourth-all": {
    movements: Object.keys(fourthPartitaOpenings).map((id) => `${fourthPartita}/${id}`),
    pitches: Object.values(fourthPartitaOpenings), all: `${fourthPartita}/all`,
  },
  "keyboard-partita-minuetto": {
    movements: [`${fifthPartita}/tempo-di-minuetto`], pitches: [fifthPartitaOpenings["tempo-di-minuetto"]],
  },
  "keyboard-partita-all": {
    movements: Object.keys(fifthPartitaOpenings).map((id) => `${fifthPartita}/${id}`),
    pitches: Object.values(fifthPartitaOpenings), all: `${fifthPartita}/all`,
  },
  "keyboard-partita-sixth-toccata": {
    movements: [`${sixthPartita}/toccata`], pitches: [sixthPartitaOpenings.toccata],
  },
  "keyboard-partita-sixth-all": {
    movements: Object.keys(sixthPartitaOpenings).map((id) => `${sixthPartita}/${id}`),
    pitches: Object.values(sixthPartitaOpenings), all: `${sixthPartita}/all`,
  },
  "cello-movement": { movements: [celloTarget], pitches: [[43, 50, 59, 57]] },
  "cello-all": { movements: celloMovementSpecs, pitches: celloMovements.map((movement) => [firstPitch(movement)]), all: `${celloWork}/all` },
  "cello-courante": { movements: [couranteTarget], pitches: [[60]] },
  "cello-second-suite-courante": { movements: [secondSuiteCourante], pitches: [[62, 62, 57]] },
  "cello-second-suite-all": {
    movements: secondSuiteMovements.map(({ movementId }) => `${secondSuite}/${movementId}`),
    pitches: secondSuiteMovements.map((movement) => [firstPitch(movement)]),
    all: `${secondSuite}/all`,
  },
  "cello-third-suite": {
    movements: ["prelude", "allemande", "courante", "sarabande", "bourree", "gigue"].map((id) => `${thirdSuite}/${id}`),
    pitches: [[60], [55], [60], [60, 36, 52, 43], [52], [55]],
    all: `${thirdSuite}/all`,
  },
  "cello-gigue": { movements: [gigueTarget], pitches: [[51]] },
  "cello-scordatura": { movements: [scordaturaTarget], pitches: [fifthSuiteOpenings.sarabande] },
  "cello-allemande": { movements: [fourthSuiteAllemande], pitches: [[58, 63, 62, 60]] },
  "cello-fourth-suite-courante": { movements: [`${fourthSuite}/courante`], pitches: [[51]] },
  "cello-fourth-suite-sarabande": { movements: [`${fourthSuite}/sarabande`], pitches: [[58, 51, 60, 61]] },
  "cello-fourth-suite-all": {
    movements: fourthSuiteMovements.map(({ movementId }) => `${fourthSuite}/${movementId}`),
    pitches: fourthSuiteMovements.map((movement) => [firstPitch(movement)]), all: `${fourthSuite}/all`,
  },
  "cello-fifth-suite-prelude": { movements: [`${fifthSuiteWork}/prelude`], pitches: [fifthSuiteOpenings.prelude] },
  "cello-fifth-suite-allemande": { movements: [`${fifthSuiteWork}/allemande`], pitches: [fifthSuiteOpenings.allemande] },
  "cello-fifth-suite-courante": { movements: [`${fifthSuiteWork}/courante`], pitches: [fifthSuiteOpenings.courante] },
  "cello-fifth-suite-gavotte": { movements: [`${fifthSuiteWork}/gavotte`], pitches: [fifthSuiteOpenings.gavotte] },
  "cello-fifth-suite-all": {
    movements: Object.keys(fifthSuiteOpenings).map((id) => `${fifthSuiteWork}/${id}`),
    pitches: Object.values(fifthSuiteOpenings), all: `${fifthSuiteWork}/all`,
  },
  "cello-sixth-suite-prelude": { movements: [`${sixthSuite}/prelude`], pitches: [celloSixthPreludeOpening] },
  "cello-sixth-suite-all": {
    movements: [`${sixthSuite}/prelude`, `${sixthSuite}/courante`],
    pitches: [celloSixthPreludeOpening, [62, 62, 50]], all: `${sixthSuite}/all`,
  },
  "solo-violin-movement": { movements: [sicilianaTarget], pitches: [[firstPitch(siciliana)]] },
  "solo-violin-sonata-all": {
    movements: violinSonataMovements.map(({ movementId }) => `${violinSonata}/${movementId}`),
    pitches: violinSonataMovements.map((movement) => [firstPitch(movement)]), all: `${violinSonata}/all`,
  },
  "solo-violin-all": {
    movements: violinPartitaMovements.map(({ movementId }) => `${violinPartita}/${movementId}`),
    pitches: violinPartitaMovements.map((movement) => [firstPitch(movement)]), all: `${violinPartita}/all`,
  },
  "solo-violin-a-minor-grave": { movements: [`${aMinorSonata}/grave`], pitches: [graveOpening] },
  "solo-violin-a-minor-all": {
    movements: [`${aMinorSonata}/grave`, `${aMinorSonata}/allegro`],
    pitches: [graveOpening, [69, 72, 76, 81]], all: `${aMinorSonata}/all`,
  },
  "solo-violin-d-minor-corrente": { movements: [`${dMinorPartita}/corrente`], pitches: [[69]] },
  "solo-violin-d-minor-giga": { movements: [`${dMinorPartita}/giga`], pitches: [[69]] },
  "solo-violin-d-minor-all": {
    movements: dMinorPartitaMovements.map(({ movementId }) => `${dMinorPartita}/${movementId}`),
    pitches: dMinorPartitaMovements.map((movement) => [firstPitch(movement)]), all: `${dMinorPartita}/all`,
  },
  "solo-violin-c-major-largo": { movements: [`${cMajorSonata}/largo`], pitches: [violinLargoOpening] },
  "solo-violin-c-major-allegro": { movements: [`${cMajorSonata}/allegro-assai`], pitches: [[72]] },
  "solo-violin-c-major-all": {
    movements: [`${cMajorSonata}/largo`, `${cMajorSonata}/allegro-assai`],
    pitches: [violinLargoOpening, [72]], all: `${cMajorSonata}/all`,
  },
  // The first attack in the violin score and reference MIDI is E6, after an eighth rest.
  "solo-violin-preludio": { movements: [`${eMajorPartita}/preludio`], pitches: [[88]] },
  "solo-violin-e-major-all": {
    movements: eMajorMovements.map(({ movementId }) => `${eMajorPartita}/${movementId}`),
    pitches: eMajorMovements.map((movement) => [firstPitch(movement)]), all: `${eMajorPartita}/all`,
  },
  "goldberg-movement": { movements: [goldbergTarget], pitches: [[firstPitch(goldbergDefault)]] },
  "goldberg-original-movement": { movements: [originalGoldbergTarget], pitches: [[firstPitch(originalGoldberg)]] },
  "goldberg-variation-08": { movements: [`${goldbergWork}/variation-08`], pitches: [[62, 55]] },
  "goldberg-all": {
    movements: goldbergMovements.map(({ movementId }) => `${goldbergWork}/${movementId}`),
    pitches: goldbergMovements.map((movement) => [firstPitch(movement)]),
    all: `${goldbergWork}/all`,
  },
  "concerto-movement": { movements: [concertoTarget], pitches: [concertoOpening] },
  "concerto-largo": { movements: [largoTarget], pitches: [largoOpening] },
  "concerto-allegro": { movements: [allegroTarget], pitches: [allegroOpening] },
  "concerto-all": { movements: [concertoTarget, largoTarget, allegroTarget],
    pitches: [concertoOpening, largoOpening, allegroOpening], all: `${concertoWork}/all` },
  "violin-concerto-a-minor": { movements: [`${aMinorConcerto}/allegro`], pitches: [[76, 76, 72, 69]] },
  "violin-concerto-a-minor-all": {
    movements: aMinorConcertoMovements.map(({ movementId }) => `${aMinorConcerto}/${movementId}`),
    pitches: aMinorConcertoMovements.map((movement) => [firstPitch(movement)]), all: `${aMinorConcerto}/all`,
  },
  "violin-concerto-e-major-adagio": { movements: [`${eMajorConcerto}/adagio`], pitches: [[68, 64, 61, 61]] },
  "violin-concerto-e-major-all": {
    movements: eMajorConcertoMovements.map(({ movementId }) => `${eMajorConcerto}/${movementId}`),
    pitches: eMajorConcertoMovements.map((movement) => [firstPitch(movement)]), all: `${eMajorConcerto}/all`,
  },
  "brandenburg-third-allegro": { movements: [thirdConcertoAllegro], pitches: [thirdConcertoOpening] },
  "brandenburg-adagio": { movements: [thirdConcertoAdagio], pitches: [cadenceOpening] },
  "brandenburg-third-finale": { movements: [thirdConcertoFinale], pitches: [thirdConcertoFinaleOpening] },
  "brandenburg-third-all": {
    movements: [thirdConcertoAllegro, thirdConcertoAdagio, thirdConcertoFinale],
    pitches: [thirdConcertoOpening, cadenceOpening, thirdConcertoFinaleOpening], all: `${thirdConcertoWork}/all`,
  },
  "brandenburg-menuetto": { movements: [`${brandenburgWork}/menuetto`], pitches: [[53, 72, 69, 65]] },
  "brandenburg-all": {
    movements: brandenburgMovements.map(({ movementId }) => `${brandenburgWork}/${movementId}`),
    pitches: brandenburgMovements.map((movement) => [firstPitch(movement)]), all: `${brandenburgWork}/all`,
  },
  "brandenburg-fourth-andante": { movements: [fourthConcertoAndante], pitches: [andanteOpening] },
  "brandenburg-fourth-presto": { movements: [fourthConcertoPresto], pitches: [prestoOpening] },
  "brandenburg-fourth-all": {
    movements: [fourthConcertoAndante, fourthConcertoPresto],
    pitches: [andanteOpening, prestoOpening], all: `${fourthConcertoWork}/all`,
  },
  "brandenburg-sixth-finale": { movements: [`${sixthConcerto}/allegro-finale`], pitches: [[firstPitch(sixthConcertoFinale)]] },
  "brandenburg-sixth-all": {
    movements: sixthConcertoMovements.map(({ movementId }) => `${sixthConcerto}/${movementId}`),
    pitches: sixthConcertoMovements.map((movement) => [firstPitch(movement)]), all: `${sixthConcerto}/all`,
  },
  "orchestral-suite-gavotte": { movements: [`${orchestralSuite}/gavotte`], pitches: [[firstPitch(orchestralGavotte)]] },
  "orchestral-suite-all": {
    movements: orchestralSuiteMovements.map(({ movementId }) => `${orchestralSuite}/${movementId}`),
    pitches: orchestralSuiteMovements.map((movement) => [firstPitch(movement)]), all: `${orchestralSuite}/all`,
  },
  "orchestral-suite-air": { movements: [`${thirdOrchestralSuite}/air`], pitches: [airOpening] },
  "orchestral-suite-third-all": { movements: [`${thirdOrchestralSuite}/air`], pitches: [airOpening], all: `${thirdOrchestralSuite}/all` },
  "art-of-fugue-movement": {
    movements: [`${artOfFugueWork}/${artOfFugueCanon.movementId}`], pitches: [[62]],
  },
  "art-of-fugue-all": {
    movements: artOfFugueMovements.map(({ movementId }) => `${artOfFugueWork}/${movementId}`),
    pitches: artOfFugueMovements.map((movement) => [firstPitch(movement)]), all: `${artOfFugueWork}/all`,
  },
  "musical-offering-movement": {
    movements: [`${musicalOfferingWork}/${ricercar.movementId}`], pitches: [[60]],
  },
  "musical-offering-all": {
    movements: musicalOfferingMovements.map(({ movementId }) => `${musicalOfferingWork}/${movementId}`),
    pitches: musicalOfferingMovements.map((movement) => [firstPitch(movement)]), all: `${musicalOfferingWork}/all`,
  },
  "mass-movement": massMovement("kyrie-eleison-ii"),
  "mass-gratias": massMovement("gratias-agimus-tibi"),
  "mass-credo": massMovement("credo-in-unum-deum"),
  "mass-incarnatus": massMovement("et-incarnatus-est"),
  "mass-crucifixus": massMovement("crucifixus"),
  "mass-confiteor": massMovement("confiteor-et-expecto"),
  "mass-all": {
    movements: Object.keys(massCases).map(id => `${massWork}/${id}`),
    pitches: Object.values(massCases).map(({ opening }) => opening), all: `${massWork}/all`,
  },
  "organ-movement": { movements: [organTarget], pitches: [organOpening] },
  "organ-all": { movements: [organTarget], pitches: [organOpening], all: `${organWork}/all` },
  "christmas-organ-bwv603": { movements: [christmasPuerTarget], pitches: [[67, 67, 58]] },
  "christmas-organ-bwv608": { movements: [christmasInDulciTarget], pitches: [[69]] },
};
type Scenario = keyof typeof scenarios;
type Files = Map<string, string | Uint8Array>;

interface Bundle {
  files: Files;
  modules: Set<string>;
}

type Output = {
  type: "asset";
  fileName: string;
  source: string | Uint8Array;
} | {
  type: "chunk";
  fileName: string;
  code: string;
  modules: Record<string, { renderedLength: number }>;
};

function html(entry: string): string {
  return `<!doctype html><meta charset="utf-8"><title>Installed compact package check</title><button id="play">Play</button><script type="module" src="${entry}"></script>`;
}

function summarizeWork({ availability, defaultMovementId, movements }: CorpusWork) {
  return {
    availability, defaultMovementId,
    movements: movements.map(({ id, availability, verification }) => [id, availability, verification?.tier ?? null]),
  };
}

const metadataSummary = `({ availability, defaultMovementId, movements }) => ({
  availability, defaultMovementId,
  movements: movements.map(({ id, availability, verificationTier }) => [id, availability, verificationTier ?? null]),
})`;

function fixture(directory: string, scenario: Scenario): void {
  mkdirSync(directory);
  writeFileSync(join(directory, "index.html"), html("./app.js"));
  if (scenario === "source-recovery-metadata") {
    writeFileSync(join(directory, "app.js"), `
      ${recoveryWorkSpecs.map((specifier, index) => `import work${index} from ${JSON.stringify(specifier)};`).join("\n")}
      const summarize = ${metadataSummary};
      const state = window.compactPackageCheck;
      state.recovery = [${recoveryWorkSpecs.map((_, index) => `work${index}`).join(", ")}].map(summarize);
      state.ready = true;
    `);
    return;
  }
  if (scenario === "catalog") {
    writeFileSync(join(directory, "app.js"), `
      import catalog from ${JSON.stringify(catalogSpecifier)};
      import work from ${JSON.stringify(openingWork)};
      import cello from ${JSON.stringify(celloWork)};
      import concerto from ${JSON.stringify(concertoWork)};
      import mass from ${JSON.stringify(massWork)};
      import organ from ${JSON.stringify(organWork)};
      const state = window.compactPackageCheck;
      const summarize = ${metadataSummary};
      state.catalog = {
        workCount: catalog.length,
        movementCount: catalog.flatMap(({ movements }) => movements).length,
        openingMovements: work.movements.map(({ id, verificationTier }) => [id, verificationTier]),
        cello: summarize(cello),
        concerto: summarize(concerto),
        mass: summarize(mass),
        organ: summarize(organ),
      };
      state.ready = true;
    `);
    return;
  }

  const config = scenarios[scenario];
  const assets = "all" in config
    ? `import assets from ${JSON.stringify(config.all)};`
    : `${config.movements.map((name, index) => `import asset${index} from ${JSON.stringify(name)};`).join("\n")}
      const assets = [${config.movements.map((_, index) => `asset${index}`).join(", ")}];`;
  const source = scenario === "signature"
    ? `import { signature } from ${JSON.stringify(packageName)};\nconst start = [() => signature()];`
    : `import { play } from ${JSON.stringify(packageName)};\n${assets}\nconst start = assets.map((asset) => () => play(asset));`;
  writeFileSync(join(directory, "app.js"), `${source}
    const state = window.compactPackageCheck;
    start.forEach((play, index) => {
      const button = index === 0 ? document.querySelector("#play") : document.createElement("button");
      if (index > 0) {
        button.id = "play-" + (index + 1);
        button.textContent = "Play next";
        document.body.append(button);
      }
      button.onclick = async () => {
        try {
          const playback = await play();
          state.stop = () => playback.stop();
        } catch (error) {
          state.error = String(error);
        }
      };
    });
    state.ready = true;
  `);
}

function modulePath(directory: string, id: string): string {
  return resolve(directory, id.split("?", 1)[0]);
}

function fromRollup(directory: string, outputs: readonly Output[]): Bundle {
  const files: Files = new Map();
  const modules = new Set<string>();
  for (const output of outputs) {
    if (output.type === "asset") files.set(output.fileName, output.source);
    else {
      files.set(output.fileName, output.code);
      for (const [id, { renderedLength }] of Object.entries(output.modules)) {
        if (renderedLength > 0) modules.add(modulePath(directory, id));
      }
    }
  }
  return { files, modules };
}

async function buildVite(directory: string): Promise<Bundle> {
  const result = await viteBuild({
    root: directory, configFile: false, logLevel: "error",
    build: { write: false, target: "es2022", minify: false },
  });
  assert.ok("output" in result, "Expected one Vite build output");
  return fromRollup(directory, result.output);
}

async function buildRollup(directory: string): Promise<Bundle> {
  const bundle = await rollup({
    input: join(directory, "app.js"),
    plugins: [nodeResolve({ browser: true })],
    onwarn(warning, warn) {
      if (warning.code === "UNRESOLVED_IMPORT") throw new Error(warning.message);
      warn(warning);
    },
  });
  try {
    const { output } = await bundle.generate({ format: "es", entryFileNames: "app.js" });
    const built = fromRollup(directory, output);
    built.files.set("index.html", html("./app.js"));
    return built;
  } finally {
    await bundle.close();
  }
}

async function buildEsbuild(directory: string): Promise<Bundle> {
  const outdir = join(directory, "esbuild-output");
  const built = await esbuild({
    absWorkingDir: directory, entryPoints: ["app.js"], outdir, write: false, metafile: true,
    bundle: true, format: "esm", platform: "browser", target: "es2022", splitting: true,
  });
  const files: Files = new Map([["index.html", html("./app.js")]]);
  for (const file of built.outputFiles) files.set(relative(outdir, file.path).split(sep).join("/"), file.contents);
  const modules = new Set(Object.values(built.metafile.outputs).flatMap(({ inputs }) =>
    Object.entries(inputs).flatMap(([id, { bytesInOutput }]) => bytesInOutput > 0 ? [modulePath(directory, id)] : [])));
  return { files, modules };
}

const bundlers = [
  { name: "Vite", version: viteVersion, build: buildVite },
  { name: "Rollup", version: rollupVersion, build: buildRollup },
  { name: "esbuild", version: esbuildVersion, build: buildEsbuild },
];

function runNode(directory: string, code: string): string {
  return execFileSync(process.execPath, ["--input-type=module", "-"], { cwd: directory, input: code, encoding: "utf8" });
}

function resolveExports(directory: string) {
  const workSpecifiers = works.map(({ workId }) => `${packageName}/works/${workId}`);
  const movementSpecifiers = works.flatMap(({ workId, movements }) =>
    movements.filter(({ score }) => score).map(({ movementId }) => `${packageName}/works/${workId}/${movementId}`));
  const aggregateSpecifiers = [catalogSpecifier, `${packageName}/library`, ...workSpecifiers.flatMap((work) => [work, `${work}/all`])];
  const specifiers = [...movementSpecifiers, ...aggregateSpecifiers];
  const entries = JSON.parse(runNode(directory, `
    import { fileURLToPath } from "node:url";
    console.log(JSON.stringify(${JSON.stringify(specifiers)}.map((name) => [name, fileURLToPath(import.meta.resolve(name))])));
  `)) as [string, string][];
  const locations = new Map(entries);
  for (const [name, location] of locations) assert.ok(isAbsolute(location) && existsSync(location), `Missing installed export ${name}`);
  return {
    movements: new Map(movementSpecifiers.map((specifier) => [locations.get(specifier)!, specifier])),
    aggregate: new Set(aggregateSpecifiers.map((specifier) => locations.get(specifier)!)),
    locations,
  };
}

function checkGraph(label: string, scenario: Scenario, { modules }: Bundle, installed: string, exports: ReturnType<typeof resolveExports>): string[] {
  const installedModules = [...modules].filter((path) => path.startsWith(installed + sep));
  assert.ok(installedModules.length > 0, `${label} expected contributing modules from the installed archive`);
  const loaded = installedModules.flatMap((path) => exports.movements.get(path) ?? []).sort();
  assert.deepEqual(loaded, [...scenarios[scenario].movements].sort(), `${label} unexpected movement modules in emitted JavaScript`);
  if (scenario === "art-of-fugue-movement" || scenario === "art-of-fugue-all" ||
      scenario === "musical-offering-movement" || scenario === "musical-offering-all") {
    const config = scenarios[scenario];
    const allowed = "all" in config ? exports.locations.get(config.all) : undefined;
    assert.deepEqual(installedModules.filter((path) => exports.aggregate.has(path) && path !== allowed), [],
      `${label} must isolate its score modules from the catalogue and other work metadata`);
  }
  if (scenario === "signature" || scenario === "catalog" || scenario === "source-recovery-metadata") {
    const allowed = new Set(scenario === "catalog"
      ? [catalogSpecifier, openingWork, celloWork, concertoWork, massWork, organWork].map((name) => exports.locations.get(name)!)
      : scenario === "source-recovery-metadata" ? recoveryWorkSpecs.map((name) => exports.locations.get(name)!) : []);
    for (const path of allowed) assert.ok(installedModules.includes(path), `${label} should include metadata at ${path}`);
    const corpusCode = installedModules.filter((path) => (exports.aggregate.has(path) && !allowed.has(path)) ||
      /(?:^|[/\\])(?:compact-(?:score(?:-[\w-]+)?|performance|library)|performance|score-(?:ir|voices|ties|repeats|navigation))\.js$/.test(path));
    assert.deepEqual(corpusCode, [], `${label} included corpus or decoding modules`);
  }
  return loaded;
}

function fileText(contents: string | Uint8Array): string {
  return typeof contents === "string" ? contents : Buffer.from(contents).toString("utf8");
}

const scoreMagic = "SkJJU"; // The first five Base64 digits of the frozen JBIR header.
const scorePrefixLength = 24;

function indexScorePayloads(scores: ReadonlyMap<string, string>) {
  const index = new Map<string, [specifier: string, score: string][]>();
  for (const [specifier, score] of scores) {
    assert.ok(score.length >= scorePrefixLength && score.startsWith(scoreMagic), `${specifier} has no JBIR prefix`);
    const prefix = score.slice(0, scorePrefixLength);
    const candidates = index.get(prefix);
    if (candidates) candidates.push([specifier, score]);
    else index.set(prefix, [[specifier, score]]);
  }
  return index;
}

function checkScorePayloads(label: string, scenario: Scenario, files: Files, indexedScores: ReturnType<typeof indexScorePayloads>): string[] {
  const embedded: string[] = [];
  for (const contents of files.values()) {
    const text = fileText(contents);
    // Scan the output once, including scores embedded inside longer strings, and confirm exact bytes on hits.
    for (let index = text.indexOf(scoreMagic); index !== -1; index = text.indexOf(scoreMagic, index + scoreMagic.length)) {
      const candidates = indexedScores.get(text.slice(index, index + scorePrefixLength));
      if (!candidates) continue;
      for (const [specifier, score] of candidates) {
        if (text.startsWith(score, index)) embedded.push(specifier);
      }
    }
  }
  embedded.sort();
  assert.deepEqual(embedded, [...scenarios[scenario].movements].sort(), `${label} embedded unexpected score payloads`);
  return embedded;
}

function checkPayloadRegression(files: Files, scores: ReadonlyMap<string, string>, indexedScores: ReturnType<typeof indexScorePayloads>): void {
  const fugue = `${packageName}/works/bwv846/fugue`;
  const preludeScore = scores.get(target);
  assert.ok(preludeScore);
  const preludeFile = [...files].find(([name, contents]) => name.endsWith(".js") && fileText(contents).includes(preludeScore));
  assert.ok(preludeFile, "Expected the actual prelude payload in emitted JavaScript");
  const [name, contents] = preludeFile;
  // The contributing module paths stay the same when the existing prelude bundle also embeds another score.
  for (const extra of [fugue, target, inventionTarget, sinfoniaTarget, auditedSinfoniaTarget, celloTarget, couranteTarget,
    secondSuiteCourante, gigueTarget, scordaturaTarget, fourthSuiteAllemande, goldbergTarget, originalGoldbergTarget, concertoTarget, largoTarget,
    allegroTarget, kyrieTarget]) {
    const score = scores.get(extra);
    assert.ok(score);
    const altered = new Map(files);
    altered.set(name, `${fileText(contents)}\nconst extraScore = ${JSON.stringify(`prefix${score}suffix`)};\n`);
    assert.throws(() => checkScorePayloads("Esbuild regression fixture", "one-movement", altered, indexedScores), (error) =>
      error instanceof assert.AssertionError && error.message.includes("embedded unexpected score payloads") &&
      Array.isArray(error.actual) && error.actual.length === 2 && error.actual.includes(extra));
  }
}

function checkInstalledApi(directory: string) {
  const canonical = new URL("./canonical-json.js", import.meta.url).href;
  const verificationCheck = new URL("./check-packaged-verification.js", import.meta.url).href;
  const baseline = readPerformanceHashes();
  const inventory = join(directory, "installed-score-payloads.json");
  const expected = works.map(({ workId, catalogue, aliases, availability, defaultMovementId, movements }) => ({
    workId, catalogue, aliases, availability, defaultMovementId,
    movements: movements.map(({ id, movementId, availability, score, referenceMidi, verification }) =>
      ({ id, movementId, availability, score, referenceMidi, verification })),
  }));
  runNode(directory, `
    import assert from "node:assert/strict";
    import { createHash } from "node:crypto";
    import { writeFileSync } from "node:fs";
    import { canonicalJson } from ${JSON.stringify(canonical)};
    import { assertPackagedVerification } from ${JSON.stringify(verificationCheck)};
    Object.defineProperty(globalThis, "AudioContext", { get() { throw new Error("Touched Web Audio during import or query"); } });

    const packageName = ${JSON.stringify(packageName)};
    const nonWtcIds = new Set(${JSON.stringify([...celloSuites, goldberg, concerto, thirdConcerto, fourthConcerto, mass, ...orgelbuechleinWorks, ...inventions, ...sinfonias]
      .map(({ workId }) => workId))});
    const root = await import(packageName);
    const { default: catalog } = await import(packageName + "/catalog");
    const { default: work } = await import(packageName + "/works/bwv846");
    const { default: all } = await import(packageName + "/works/bwv846/all");
    const { default: prelude } = await import(${JSON.stringify(target)});
    const legacy = await import(packageName + "/library");
    for (const name of ["play", "signature", "stop", "getVoices", "getPerformance"]) {
      assert.equal(typeof root[name], "function", name);
      assert.equal(typeof legacy[name], "function", "library " + name);
    }
    assert.deepEqual(catalog.find((item) => item.workId === "bwv846"), work);
    assert.deepEqual(all.map(({ id }) => id), ["bwv846-prelude", "bwv846-fugue"]);
    assert.strictEqual(all[0], prelude);
    const voices = await legacy.getVoices("bwv846", { movement: "fugue" });
    assert.deepEqual(voices.map(({ id }) => id), ["soprano", "alto", "tenor", "bass"]);
    assert.deepEqual(await root.getVoices(all[1]), voices);
    assert.deepEqual(await legacy.getPerformance("bwv846"), await root.getPerformance(prelude));
    const { default: aria } = await import(packageName + "/works/bwv988/aria");
    const written = await root.getPerformance(aria);
    const ornamented = await root.getPerformance(aria, { ornaments: true });
    assert.equal(ornamented.durationSeconds, written.durationSeconds);
    assert.ok(ornamented.notes.length > written.notes.length);
    assert.deepEqual(await legacy.getPerformance("bwv988", { movement: "aria", ornaments: true }), ornamented);
    assert.deepEqual(await legacy.getPerformance("bwv988", { movement: "aria" }), written);
    const { default: concerto } = await import(${JSON.stringify(concertoTarget)});
    const concertoVoices = await root.getVoices(concerto);
    assert.equal(concertoVoices.length, 6);
    assert.deepEqual(await legacy.getVoices("bwv1043"), concertoVoices);
    assert.deepEqual(await legacy.getVoices("bwv1043", { movement: "vivace" }), concertoVoices);
    const concertoTimeline = await root.getPerformance(concerto);
    const attacksByPart = new Map(concertoVoices.map(({ partId }) => [partId, 0]));
    const voiceByPart = new Map(concertoVoices.map(({ partId, id }) => [partId, id]));
    for (const { partId, voiceId } of concertoTimeline.notes) {
      assert.ok(typeof partId === "string" && attacksByPart.has(partId));
      assert.equal(voiceId, voiceByPart.get(partId));
      attacksByPart.set(partId, attacksByPart.get(partId) + 1);
    }
    assert.deepEqual([...attacksByPart.values()], [860, 850, 384, 439, 401, 557], "Mutopia MIDI attack counts by part");
    const { default: kyrie } = await import(${JSON.stringify(kyrieTarget)});
    assert.deepEqual(await legacy.getVoices("bwv232"), await root.getVoices(kyrie));
    assert.equal(kyrie.metadata.verification.differences.realizedOrnamentAttacks, 46);
    assert.equal((await root.getPerformance(kyrie, { ornaments: true })).notes.length, 3097);
    for (const [movement, expected] of Object.entries(${JSON.stringify(massCases)})) {
      const { default: chorus } = await import(${JSON.stringify(massWork)} + "/" + movement);
      assert.equal(chorus.metadata.verification.tier, 1);
      assert.equal(chorus.metadata.score.license, "CC0 1.0");
      assert.equal(chorus.metadata.referenceMidi.sha256, chorus.metadata.verification.reference.sha256);
      const voices = await root.getVoices(chorus);
      assert.equal(voices.length, expected.parts);
      assert.deepEqual(await legacy.getVoices("bwv232", { movement }), voices);
      const performance = await root.getPerformance(chorus);
      assert.equal(performance.notes.length, expected.notes);
      assert.deepEqual(performance.notes.slice(0, expected.opening.length).map(n => n.midiPitch), expected.opening);
    }
    const { default: organ } = await import(${JSON.stringify(organTarget)});
    const organVoices = await root.getVoices(organ);
    assert.deepEqual(organVoices.map(({ partId, staff, role, scoreVoice }) => [partId, staff, role, scoreVoice]),
      [["P1", 1, "manual", "1"], ["P1", 2, "manual", "5"], ["P1", 3, "pedal", "9"]]);
    assert.deepEqual(await legacy.getVoices("bwv639"), organVoices);
    assert.equal(organ.metadata.verification.tier, 1);

    const calls = [];
    const custom = root.createPlayer({ loadAsset(id, { signal }) {
      assert.ok(signal instanceof AbortSignal && !signal.aborted);
      calls.push(id);
      return prelude;
    } });
    assert.deepEqual(await custom.getPerformance("bwv846-prelude"), await root.getPerformance(prelude));
    assert.deepEqual(calls, ["bwv846-prelude"]);

    const baseline = ${JSON.stringify(baseline)};
    const expected = ${JSON.stringify(expected)};
    const scores = [];
    const hashIds = [];
    assert.deepEqual(catalog.map(({ workId }) => workId), expected.map(({ workId }) => workId));
    for (const [index, { workId, catalogue, aliases, defaultMovementId, availability, movements }] of expected.entries()) {
      const workSpecifier = packageName + "/works/" + workId;
      const { default: detail } = await import(workSpecifier);
      const { default: assets } = await import(workSpecifier + "/all");
      assert.deepEqual(catalog[index], {
        ...detail,
        movements: detail.movements.map(({ metadata: { verification, ...metadata }, ...movement }) => ({ ...movement, metadata })),
      });
      assert.deepEqual(detail.catalogue, catalogue);
      assert.deepEqual(detail.aliases, aliases);
      assert.equal(detail.defaultMovementId, defaultMovementId);
      assert.equal(detail.availability, availability);
      assert.deepEqual(detail.movements.map(({ id, movementId, availability, verificationTier, metadata }) =>
        ({ id, movementId, availability, verificationTier, review: metadata.verification })), movements.map(({ id, movementId, availability, verification }) =>
        ({ id, movementId, availability, verificationTier: verification?.tier,
          review: availability === "unavailable" ? verification : undefined })));
      assert.deepEqual(assets.map(({ id }) => id), movements.filter(({ score }) => score).map(({ id }) => id));
      const assetsById = new Map(assets.map((asset) => [asset.id, asset]));
      for (const source of movements) {
        const { id, movementId } = source;
        const specifier = workSpecifier + "/" + movementId;
        if (!source.score) {
          await assert.rejects(import(specifier), { code: "ERR_MODULE_NOT_FOUND" });
          if (nonWtcIds.has(workId)) {
            await assert.rejects(legacy.getPerformance(workId, { movement: movementId }), /No playback data available/);
          }
          continue;
        }
        const { default: asset } = await import(specifier);
        assert.strictEqual(assetsById.get(id), asset, specifier + " must be exported by /all");
        assert.equal(asset.id, id);
        assert.equal(asset.workId, workId);
        assert.equal(asset.movementId, movementId);
        assert.ok(typeof asset.score === "string" && asset.score.length > 0, specifier);
        assertPackagedVerification(id, asset.metadata.verification, source.verification);
        for (const kind of ["score", "referenceMidi"]) {
          const metadata = asset.metadata[kind];
          if (!source[kind]) {
            assert.equal(metadata, undefined, id + " " + kind);
            continue;
          }
          for (const key of ["sha256", "edition", "attribution", "source", "license", "licenseUrl", "licenseNotes"]) {
            assert.equal(metadata[key], source[kind][key], id + " " + kind + " " + key);
          }
          assert.ok(metadata.changes, id + " " + kind + " missing conversion notes");
        }
        const timeline = await root.getPerformance(asset);
        const { durationSeconds, notes } = timeline;
        assert.ok(notes.length > 0, id);
        if (nonWtcIds.has(workId)) {
          assert.deepEqual(await legacy.getPerformance(workId, { movement: movementId }), timeline);
          if (movementId === defaultMovementId) {
            assert.deepEqual(await legacy.getPerformance(workId), timeline);
            for (const alias of aliases) assert.deepEqual(await legacy.getPerformance(alias), timeline);
          }
        }
        if (Object.hasOwn(baseline, id)) {
          const performance = {
            durationSeconds,
            notes: notes.map(({ scoreVoice, voiceId, ...note }) => ({
              ...note, voice: scoreVoice, ...(voiceId === null ? {} : { voiceId }),
            })),
            ...(notes.some(({ partId }) => partId !== undefined) && { voices: await root.getVoices(asset) }),
          };
          const hash = createHash("sha256").update(canonicalJson(performance)).digest("hex");
          assert.equal(hash, baseline[id], id);
          hashIds.push(id);
        }
        scores.push([specifier, asset.score]);
      }
    }
    assert.deepEqual(hashIds.sort(), Object.keys(baseline).sort());
    writeFileSync(${JSON.stringify(inventory)}, JSON.stringify({ scores, performanceBaselineMovements: hashIds.length }));
  `);
  const { scores, performanceBaselineMovements } = JSON.parse(readFileSync(inventory, "utf8")) as {
    scores: [string, string][]; performanceBaselineMovements: number;
  };
  return { scores: new Map(scores), performanceBaselineMovements };
}

const typeModes = [{ module: "ESNext", moduleResolution: "Bundler" }, { module: "NodeNext", moduleResolution: "NodeNext" }];

function checkTypes(directory: string): void {
  writeFileSync(join(directory, "consumer.ts"), `
    import { createPlayer, getPerformance, getVoices, play, signature, stop,
      type AssetLoader, type AssetPlayer, type CompactMovementAsset, type CompactWorkMetadata, type MixedPlayback,
      type MovementVerification, type PackagedCompactMovementAsset, type PerformanceOptions, type PerformanceTimeline, type Playback,
      type PlayOptions, type Voice } from ${JSON.stringify(packageName)};
    import catalog from ${JSON.stringify(`${packageName}/catalog`)};
    import work from ${JSON.stringify(`${packageName}/works/bwv846`)};
    import prelude from ${JSON.stringify(target)};
    import all from ${JSON.stringify(`${packageName}/works/bwv846/all`)};
    import invention from ${JSON.stringify(inventionTarget)};
    import sinfonia from ${JSON.stringify(sinfoniaTarget)};
    // @ts-expect-error The deferred Sinfonia has no movement payload export.
    import pendingSinfonia from ${JSON.stringify(`${packageName}/works/bwv791/sinfonia`)};
    import celloWork from ${JSON.stringify(celloWork)};
    import cello from ${JSON.stringify(celloTarget)};
    import celloAll from ${JSON.stringify(`${celloWork}/all`)};
    import secondSuiteCourante from ${JSON.stringify(secondSuiteCourante)};
    import secondSuiteAll from ${JSON.stringify(`${secondSuite}/all`)};
    import goldbergWork from ${JSON.stringify(goldbergWork)};
    import goldberg from ${JSON.stringify(goldbergTarget)};
    import originalGoldberg from ${JSON.stringify(originalGoldbergTarget)};
    import goldbergAll from ${JSON.stringify(`${goldbergWork}/all`)};
    import concertoWork from ${JSON.stringify(concertoWork)};
    import vivace from ${JSON.stringify(concertoTarget)};
    import largo from ${JSON.stringify(largoTarget)};
    import allegro from ${JSON.stringify(allegroTarget)};
    import concertoAll from ${JSON.stringify(`${concertoWork}/all`)};
    import massWork from ${JSON.stringify(massWork)};
    import kyrie from ${JSON.stringify(kyrieTarget)};
    import massAll from ${JSON.stringify(`${massWork}/all`)};
    import organWork from ${JSON.stringify(organWork)};
    import chorale from ${JSON.stringify(organTarget)};
    import organAll from ${JSON.stringify(`${organWork}/all`)};
    // @ts-expect-error Unavailable movements have metadata and no payload export.
    import unavailableSarabande from ${JSON.stringify(`${secondSuite}/sarabande`)};
    import * as library from ${JSON.stringify(`${packageName}/library`)};

    const asset: CompactMovementAsset = prelude;
    const workId: string = work.workId;
    const firstId: string = catalog[0].workId;
    const tier: 1 | 2 | 3 = prelude.metadata.verification.tier;
    const pieces: readonly CompactMovementAsset[] = all;
    const inventionPerformance: Promise<PerformanceTimeline> = getPerformance(invention);
    const sinfoniaPerformance: Promise<PerformanceTimeline> = getPerformance(sinfonia);
    const suite: CompactWorkMetadata = celloWork;
    const suiteMovements: readonly PackagedCompactMovementAsset[] = celloAll;
    const secondSuiteMovements: readonly PackagedCompactMovementAsset[] = secondSuiteAll;
    const courantePerformance: Promise<PerformanceTimeline> = getPerformance(secondSuiteCourante);
    const variations: CompactWorkMetadata = goldbergWork;
    const goldbergMovements: readonly PackagedCompactMovementAsset[] = goldbergAll;
    const ornaments: PerformanceOptions = { ornaments: true };
    const goldbergPerformance: Promise<PerformanceTimeline> = getPerformance(goldberg, ornaments);
    const aria: library.PerformanceOptions = { movement: "aria", ...ornaments };
    const libraryPerformance: Promise<PerformanceTimeline> = library.getPerformance("bwv988", aria);
    // @ts-expect-error Ornament playback is an optional boolean.
    getPerformance(goldberg, { ornaments: "false" });
    const originalGoldbergPerformance: Promise<PerformanceTimeline> = getPerformance(originalGoldberg);
    const concerto: CompactWorkMetadata = concertoWork;
    const concertoMovements: readonly PackagedCompactMovementAsset[] = concertoAll;
    const mass: CompactWorkMetadata = massWork;
    const massMovements: readonly PackagedCompactMovementAsset[] = massAll;
    const organ: CompactWorkMetadata = organWork;
    const organMovements: readonly PackagedCompactMovementAsset[] = organAll;
    const organVoices = getVoices(chorale).then((all) => all.map(({ staff, scoreVoice, role }) => {
      const index: number | undefined = staff;
      const originalVoice: string | undefined = scoreVoice;
      const staffRole: "manual" | "pedal" | undefined = role;
      return { index, originalVoice, staffRole };
    }));
    const kyrieReview: MovementVerification = kyrie.metadata.verification;
    const kyrieLicenseNotes: string | undefined = kyrie.metadata.score.licenseNotes;
    const kyriePerformance: Promise<PerformanceTimeline> = getPerformance(kyrie);
    const editionReview: MovementVerification = cello.metadata.verification;
    const options: PlayOptions = { ...ornaments, instrument: "piano", tempoRate: 1.5, onNote(note) {
      const pitch: number = note.midiPitch;
      const partId: string | undefined = note.partId;
      const staff: number | undefined = note.staff;
      // @ts-expect-error Scheduled note timing is readonly.
      note.startSeconds = 0;
    } };
    const loader: AssetLoader = async (id, { signal }) => { signal.throwIfAborted(); return asset; };
    const custom: AssetPlayer = createPlayer({ loadAsset: loader });
    const loadedPerformance: Promise<PerformanceTimeline> = custom.getPerformance(goldberg.id, ornaments);
    const playback: Promise<MixedPlayback> = play(asset, options);
    const loaded: Promise<MixedPlayback> = custom.play("bwv846-prelude", options);
    const motif: Promise<Playback> = signature();
    const voices: Promise<readonly Voice[]> = getVoices(asset);
    const performance: Promise<PerformanceTimeline> = getPerformance(asset);
    const old: Promise<MixedPlayback> = library.play("bwv846", { movement: "fugue" });
    const general: Promise<MixedPlayback> = library.play(celloWork.workId, { movement: cello.movementId });
    const ensemble: Promise<MixedPlayback> = library.play(concertoWork.workId, { movement: vivace.movementId });
    const vivacePerformance: Promise<PerformanceTimeline> = getPerformance(vivace);
    const largoPerformance: Promise<PerformanceTimeline> = getPerformance(largo);
    const allegroPerformance: Promise<PerformanceTimeline> = getPerformance(allegro);
    // @ts-expect-error The root API requires an imported movement asset.
    play("bwv846");
    // @ts-expect-error The exported array is readonly.
    all.push(asset);
    stop();
  `);
  const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");
  for (const mode of typeModes) {
    const config = `tsconfig.${mode.moduleResolution.toLowerCase()}.json`;
    writeFileSync(join(directory, config), JSON.stringify({
      compilerOptions: { ...mode, target: "ES2022", lib: ["ES2022", "DOM"], types: [], noEmit: true, strict: true },
      include: ["consumer.ts"],
    }));
    execFileSync(process.execPath, [tsc, "--project", config], { cwd: directory, stdio: "inherit" });
  }
}

async function checkCli(directory: string, installed: string, entry: string, exports: ReturnType<typeof resolveExports>): Promise<number> {
  const child = spawn(process.execPath, [join(installed, entry)], {
    cwd: directory, env: { ...process.env, PORT: "0" }, stdio: ["ignore", "pipe", "inherit"],
  });
  const output = createInterface({ input: child.stdout });
  const closed = once(child, "close");
  try {
    const [line] = await Promise.race([
      once(output, "line", { signal: AbortSignal.timeout(8_000) }),
      closed.then(([code, signal]) => { throw new Error(`Installed CLI exited before listening (${code ?? signal})`); }),
    ]);
    const address = /^Demo at (http:\/\/127\.0\.0\.1:\d+\/)$/u.exec(line)?.[1];
    assert.ok(address, `Unrecognized installed CLI address: ${line}`);
    const request = (path: string) => fetch(new URL(path, address), { signal: AbortSignal.timeout(5_000) });
    async function checkModule(path: string, file: string) {
      const response = await request(path);
      assert.ok(response.ok, `Installed CLI failed to serve ${path}`);
      assert.match(response.headers.get("content-type") ?? "", /javascript/i, `${path} must be a JavaScript module`);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), readFileSync(file), `${path} did not match the installed module`);
    }
    const [legacyCatalog, legacyMovement] = await Promise.all([
      request("corpus/catalog.json"),
      request("corpus/bwv846/bwv846-prelude.playback.json"),
      checkModule("corpus/catalog.js", exports.locations.get(catalogSpecifier)!),
      ...recoveryWorks.map(({ workId }, index) => checkModule(`corpus/works/${workId}.js`, exports.locations.get(recoveryWorkSpecs[index])!)),
    ]);
    assert.equal(legacyCatalog.status, 404, "The legacy catalog route should be unavailable");
    assert.equal(legacyMovement.status, 404, "The legacy playback route should be unavailable");
    for (const { workId, movements } of recoveryWorks) {
      for (const { movementId } of movements.filter(({ availability }) => availability === "unavailable")) {
        const route = `corpus/works/${workId}/${movementId}.js`;
        assert.equal((await request(route)).status, 404, `${route} should not serve a score`);
      }
    }

    const movements = [...exports.movements];
    const simultaneousRequests = 12;
    for (let index = 0; index < movements.length; index += simultaneousRequests) {
      await Promise.all(movements.slice(index, index + simultaneousRequests).map(([file, specifier]) =>
        checkModule(`corpus/${specifier.slice(packageName.length + 1)}.js`, file)));
    }
    return movements.length;
  } finally {
    output.close();
    child.kill();
    await closed;
  }
}

declare global {
  interface Window {
    compactPackageCheck: {
      contexts: number;
      pitches: number[];
      ready: boolean;
      stop?(): void;
      error?: string;
      catalog?: {
        workCount: number; movementCount: number; openingMovements: [string, number][];
        cello: ReturnType<typeof summarizeWork>;
        concerto: ReturnType<typeof summarizeWork>;
        mass: ReturnType<typeof summarizeWork>;
        organ: ReturnType<typeof summarizeWork>;
      };
      recovery?: ReturnType<typeof summarizeWork>[];
    };
  }
}

async function checkBrowser(browser: Browser, { files }: Bundle, scenario: Scenario) {
  const page = await browser.newPage();
  const requests: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    await page.addInitScript(() => {
      const state = window.compactPackageCheck = { contexts: 0, pitches: [] as number[], ready: false };
      const OriginalContext = AudioContext;
      window.AudioContext = class extends OriginalContext {
        constructor(options?: AudioContextOptions) { super(options); state.contexts++; }
      };
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (when) {
        state.pitches.push(Math.round(69 + 12 * Math.log2(this.frequency.value / 440)));
        return start.call(this, when);
      };
    });
    await page.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const path = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
      if (path === "favicon.ico" && url.origin === origin) return route.fulfill({ status: 404 });
      requests.push(url.origin === origin ? path : url.href);
      const code = url.origin === origin ? files.get(path) : undefined;
      if (code === undefined) return route.abort();
      const contentType = path.endsWith(".html") ? "text/html" : "application/javascript";
      return route.fulfill({ contentType, body: typeof code === "string" ? code : Buffer.from(code) });
    });
    await page.goto(origin);
    await page.waitForFunction(() => window.compactPackageCheck.ready, undefined, { timeout: 5_000 });
    assert.equal(await page.evaluate(() => window.compactPackageCheck.contexts), 0, "Import created an AudioContext");
    const before = requests.length;
    const pitches: number[] = [];
    if (scenario === "catalog") {
      assert.deepEqual(await page.evaluate(() => window.compactPackageCheck.catalog), {
        workCount: works.length,
        movementCount: works.reduce((count, { movements }) => count + movements.length, 0),
        openingMovements: [["bwv846-prelude", 1], ["bwv846-fugue", 1]],
        cello: summarizeWork(cello),
        concerto: summarizeWork(concerto),
        mass: summarizeWork(mass),
        organ: summarizeWork(organ),
      });
    }
    if (scenario === "source-recovery-metadata") {
      assert.deepEqual(await page.evaluate(() => window.compactPackageCheck.recovery), recoveryWorks.map(summarizeWork));
    }
    for (const [index, expected] of scenarios[scenario].pitches.entries()) {
      await page.locator(index === 0 ? "#play" : `#play-${index + 1}`).click();
      await page.waitForFunction((notes) => {
        const { error, pitches, stop } = window.compactPackageCheck;
        return error !== undefined || (stop !== undefined && pitches.length >= notes);
      }, expected.length, { timeout: 5_000 });
      const result = await page.evaluate((notes) => {
        const state = window.compactPackageCheck;
        state.stop?.();
        const sample = { pitches: state.pitches.slice(0, notes), contexts: state.contexts, error: state.error };
        state.stop = undefined;
        state.pitches = [];
        return sample;
      }, expected.length);
      assert.equal(result.error, undefined);
      assert.equal(result.contexts, 1);
      assert.deepEqual(result.pitches, expected);
      pitches.push(...result.pitches);
    }
    assert.deepEqual(errors, []);
    assert.ok(requests.every((file) => files.has(file)), `Requested something outside the bundle: ${requests.join(", ")}`);
    if (scenario === "signature") assert.equal(requests.length, before, "Motif playback requested more files");
    return { requestsBeforePlay: before, requestsAfterPlay: requests.length - before, pitches };
  } finally {
    await page.close();
  }
}

function checkArchive(tarball: string): void {
  const files = execFileSync("tar", ["-tzf", tarball], { encoding: "utf8" }).trimEnd().split("\n")
    .map((path) => path.replace(/^package\//, ""));
  const excluded = files.filter((path) => path === "source" || path.startsWith("source/") ||
    /\.(?:mxl|musicxml|mid|midi|mscz|ly|py|zip|playback\.json)$/i.test(path) || /(?:^|\/)catalog\.json$/.test(path));
  assert.deepEqual(excluded, [], "Compact npm archive contains source scores or legacy JSON assets");
  for (const notice of ["LICENSE", "SCORE-LICENSES.md", "CORRESPONDING-SOURCE.md"]) {
    assert.ok(files.includes(notice), `Missing ${notice} from runtime tarball`);
  }
}

const project = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
const artifactName = `mokele-mbembe-js-bach-${project.version}.tgz`;
const tarball = resolve(process.argv[2] ?? fileURLToPath(new URL(`../npm/${artifactName}`, import.meta.url)));
assert.ok(existsSync(tarball), "Run npm run pack:preview:built before checking compact package consumers");
checkArchive(tarball);
const npm = process.env.npm_execpath;
assert.ok(npm, "Run through npm run test:compact-package");
const directory = realpathSync(mkdtempSync(join(tmpdir(), "js-bach-compact-consumer-")));
try {
  writeFileSync(join(directory, "package.json"), JSON.stringify({ private: true, type: "module" }));
  execFileSync(process.execPath, [npm, "install", "--offline", "--ignore-scripts", "--no-audit", "--no-fund",
    "--cache", join(directory, "npm-cache"), tarball], { cwd: directory, stdio: "inherit" });
  const installed = join(directory, "node_modules", packageName);
  const manifest = JSON.parse(readFileSync(join(installed, "package.json"), "utf8"));
  assert.equal(manifest.name, packageName);
  assert.equal(manifest.version, project.version);
  assert.equal(typeof manifest.bin?.["js-bach"], "string", "The installed archive must declare its js-bach CLI entry");
  const exports = resolveExports(directory);
  const { scores, performanceBaselineMovements } = checkInstalledApi(directory);
  const movements = scores.size;
  assert.equal(movements, exports.movements.size, "Each playable movement should resolve to its own module");
  const indexedScores = indexScorePayloads(scores);
  checkTypes(directory);
  const cliMovements = await checkCli(directory, installed, manifest.bin["js-bach"], exports);
  assert.equal(cliMovements, movements);

  const browser = await chromium.launch({ channel: process.env.JS_BACH_BROWSER_CHANNEL });
  const results = [];
  try {
    for (const scenario of Object.keys(scenarios) as Scenario[]) {
      const app = join(directory, scenario);
      fixture(app, scenario);
      for (const { name, version, build } of bundlers) {
        const label = `${name} ${version} ${scenario}`;
        console.log(`Checking ${label}`);
        const bundle = await build(app);
        const movementModules = checkGraph(label, scenario, bundle, installed, exports);
        const scorePayloads = checkScorePayloads(label, scenario, bundle.files, indexedScores);
        if (scenario === "one-movement" && name === "esbuild") checkPayloadRegression(bundle.files, scores, indexedScores);
        const playback = await checkBrowser(browser, bundle, scenario);
        const scripts = [...bundle.files].filter(([file]) => file.endsWith(".js"));
        const javascriptBytes = scripts.reduce((sum, [, body]) => sum + Buffer.byteLength(body), 0);
        results.push({ bundler: name, version, scenario, movementModules, scorePayloads, javascriptFiles: scripts.length, javascriptBytes, ...playback });
      }
    }
  } finally {
    await browser.close();
  }

  writeFileSync(new URL("../compact-package-consumer-report.json", import.meta.url), `${JSON.stringify({
    packageVersion: manifest.version, movements, performanceBaselineMovements, typeModes,
    cli: { catalog: "compact ESM", movements: cliMovements }, results,
  }, null, 2)}\n`);
  const summary = ["## Installed compact npm package", "",
    `Checked ${movements} installed movement exports, including ${performanceBaselineMovements} frozen performance baseline matches. Bundler and NodeNext resolved the declarations. The installed CLI served the catalog and ${cliMovements} byte-matched movement modules.`, "",
    "| Bundler | Consumer | JavaScript files | JavaScript bytes | Movement modules | Score payloads | Requests after play |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ...results.map(({ bundler, version, scenario, javascriptFiles, javascriptBytes, movementModules, scorePayloads, requestsAfterPlay }) =>
      `| ${bundler} ${version} | ${scenario} | ${javascriptFiles} | ${javascriptBytes} | ${movementModules.length} | ${scorePayloads.length} | ${requestsAfterPlay} |`),
  ].join("\n");
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  console.log(summary);
} finally {
  rmSync(directory, { recursive: true, force: true });
}
