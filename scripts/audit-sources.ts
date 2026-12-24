import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DOMParser, onErrorStopParsing } from "@xmldom/xmldom";
import { importMusicXml, readMxlMusicXml } from "../src/import-mxl.js";
import { isMovementId, isWorkId } from "../src/work-catalog.js";
import { midiRepeatModes, readCollapsedMidiUnisons, type CollapsedMidiUnison } from "./source-attack-anchors.js";
import { compareSourceAttacks, describeMidiDifferences, sharedAttackCountDifferences,
  verifyCollapsedMidiUnisons, type MidiReferenceTiming } from "./source-attacks.js";
import { downloadSource, verifySourceBytes } from "./source-download.js";
import { extractPdmxFile, pdmxMidiUrl, pdmxRelease, pdmxScoreUrl, preparePdmx, type PdmxRow } from "./pdmx-source.js";
import { sliceScore } from "./score-slice.js";

type Range = [number, number];

interface InputFile {
  file?: string;
  source?: string;
  download?: string;
  sha256?: string;
  license?: string;
  licenseUrl?: string;
  pdmxScoreId?: string;
  pdmxMetadata?: string;
  archiveMember?: string;
}

interface CandidateMovement {
  kind: string;
  movementId?: string;
  expected?: { collapsedMidiUnisons?: unknown };
  score: InputFile & { measureRange?: Range };
  referenceMidi: InputFile & MidiReferenceTiming;
}

function pdmxSelector(input: InputFile): string | undefined {
  const metadata = input.pdmxMetadata && /^(?:\.\/)?metadata\/\d+\/(\d+)\.json$/.exec(input.pdmxMetadata);
  if (input.pdmxMetadata) assert.ok(metadata, `Invalid PDMX metadata path ${input.pdmxMetadata}`);
  if (input.pdmxScoreId !== undefined) assert.match(input.pdmxScoreId, /^\d+$/, "Expected a numeric MuseScore ID as a string");
  if (input.pdmxScoreId && metadata) assert.equal(input.pdmxScoreId, metadata[1], "PDMX selectors disagree");
  return input.pdmxScoreId ?? (metadata ? metadata[1] : input.archiveMember?.replace(/^\.\//, ""));
}

async function readCandidate(path: string) {
  const { bwv, workId = typeof bwv === "string" && /^[1-9]\d*$/.test(bwv) ? `bwv${bwv}` : undefined,
    catalogue, movements } = JSON.parse(await readFile(path, "utf8")) as {
    bwv?: string; workId?: string; catalogue?: { label?: string; number?: string }; movements: CandidateMovement[];
  };
  assert.ok(isWorkId(workId), `Invalid work ID in ${path}`);
  assert.ok(Array.isArray(movements) && movements.length > 0, `No movements in ${path}`);
  const label = catalogue?.label ?? (bwv ? `BWV ${bwv}` : workId);
  const candidates = movements.map(({ kind, movementId = kind, score, referenceMidi, expected }) => {
    assert.ok(isMovementId(movementId), `Invalid movement ID in ${path}`);
    const name = `${label} ${movementId}`;
    assert.ok(score && referenceMidi, `MusicXML and MIDI inputs are required for ${name}`);
    assert.ok(pdmxSelector(score) || (score.download && score.download !== pdmxScoreUrl),
      `Specify a direct MusicXML download or a PDMX selector for ${name}`);
    assert.ok(pdmxSelector(referenceMidi) || (referenceMidi.download && referenceMidi.download !== pdmxMidiUrl),
      `Specify a direct MIDI download or a PDMX selector for ${name}`);
    assert.ok(referenceMidi.repeatMode === undefined || midiRepeatModes.includes(referenceMidi.repeatMode),
      `Expected a supported MIDI repeat mode for ${name}`);
    for (const range of [score.measureRange, referenceMidi.tickRange]) {
      if (range === undefined) continue;
      assert.ok(Array.isArray(range) && range.length === 2 && range.every(Number.isSafeInteger) && range[0] >= 0 && range[0] < range[1],
        `Expected a half-open range [start, end] for ${name}`);
    }
    const unisons = expected?.collapsedMidiUnisons === undefined ? undefined : readCollapsedMidiUnisons(expected.collapsedMidiUnisons);
    return { kind, movementId, score, referenceMidi, unisons };
  });
  assert.equal(new Set(candidates.map(({ movementId }) => movementId)).size, candidates.length, `Duplicate movement in ${path}`);
  return { workId, label, bwv: catalogue?.number ?? bwv, movements: candidates };
}

function movementReport(kind: string, scoreBytes: Buffer, midiBytes: Buffer, measureRange: Range | undefined,
  { tickRange, repeatMode = "performed", tickRounding }: MidiReferenceTiming, unisons?: CollapsedMidiUnison[]) {
  const xml = readMxlMusicXml(scoreBytes);
  const combined = importMusicXml(xml);
  const score = measureRange ? sliceScore(combined, measureRange, kind) : combined;
  const comparison = compareSourceAttacks(score, midiBytes, { tickRange, repeatMode, tickRounding });
  const { performedScore, comparisonScore, reference, toMidiTick, attacks, scoreOnly, midiOnly } = comparison;
  if (unisons !== undefined) verifyCollapsedMidiUnisons(comparison, unisons);
  const { graceNotes, differences } = describeMidiDifferences(comparisonScore, toMidiTick, midiOnly);
  const identification = new DOMParser({ onError: onErrorStopParsing }).parseFromString(xml, "application/xml");
  const rights = Array.from(identification.getElementsByTagName("rights"), (field) => field.textContent?.trim()).filter(Boolean);
  const measureAt = (tick: number) => comparisonScore.measures.find((m) => m.startTick <= tick && tick < m.startTick + m.durationTicks)?.number ?? null;
  return {
    kind, title: combined.title, workNumber: combined.workNumber, rights,
    measureRange: measureRange ?? [0, combined.measures.length], measures: score.measures.length,
    performedMeasures: performedScore.measures.length,
    tickRange: tickRange ?? null, midiFileEndTick: reference.end, midiRepeatMode: repeatMode,
    scoreTicksPerQuarter: score.ticksPerQuarter, midiTicksPerQuarter: reference.ticksPerQuarter,
    scoreAttacks: attacks.length, midiAttacks: reference.attacks.size, matchingAttacks: attacks.length - scoreOnly.length,
    graceNotes: graceNotes.length, redundantMidiNoteOffs: reference.redundantNoteOffs,
    singleMidiNoteStream: reference.singleNoteStream,
    verifiedCollapsedMidiUnisons: unisons?.length,
    sharedAttackCountDifferences: [...sharedAttackCountDifferences(comparison).values()].map((gap) =>
      ({ ...gap, measure: measureAt(gap.scoreTick) })),
    scoreOnly: scoreOnly.map(({ tick, midiPitch, scoreTick }) => ({
      scoreTick, midiTick: tick + reference.startTick, midiPitch, measure: measureAt(scoreTick),
      withinMidiHold: reference.holds.get(midiPitch)?.some(({ start, end }) => start < tick && tick < end) ?? false,
    })),
    midiOnly: differences.map(({ attack, ...notationHints }) => ({
      midiTick: attack.tick + reference.startTick, midiPitch: attack.midiPitch,
      measure: measureAt(attack.tick * score.ticksPerQuarter / reference.ticksPerQuarter), notationHints,
    })),
  };
}

type ReportMovement = ReturnType<typeof movementReport>;
interface FileEvidence {
  file: string;
  source?: string;
  download: string;
  sha256: string;
  expectedSha256?: string;
  declaredLicense?: { name: string; url?: string };
  pdmxIndex?: PdmxRow;
}

interface AuditedMovement extends ReportMovement {
  movementId: string;
  score: FileEvidence;
  referenceMidi: FileEvidence;
}

function markdown(label: string, movements: AuditedMovement[]) {
  const lines = [
    `# ${label} source audit`, "",
    "Review the edition and redistribution terms against the linked sources. Notation hints are evidence for reviewing differences.", "",
    "| Movement | Measures | Score attacks | MIDI attacks | Matches | Score only | MIDI only |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...movements.map((m) => `| ${m.movementId} | ${m.measures} | ${m.scoreAttacks} | ${m.midiAttacks} | ${m.matchingAttacks} | ${m.scoreOnly.length} | ${m.midiOnly.length} |`),
  ];
  for (const m of movements) {
    lines.push("", `## ${m.movementId[0].toUpperCase()}${m.movementId.slice(1)}`, "",
      `Score measure indices [${m.measureRange.join(", ")}) and MIDI tick range ${m.tickRange ? `[${m.tickRange.join(", ")})` : "entire file"}. MIDI ticks below are absolute within the reference file.`, "");
    if (m.performedMeasures !== m.measures) lines.push(`The repeat signs expand ${m.measures} written measures to ${m.performedMeasures} performed measures.`, "");
    if (m.midiRepeatMode === "written") lines.push("The MIDI attack comparison follows the written measure order, one pass per section.", "");
    const inputs = [["MusicXML", m.score, m.rights], ["Reference MIDI", m.referenceMidi, []]] as const;
    for (const [label, file, rights] of inputs) {
      const origin = file.source ?? file.download;
      lines.push(`- ${label} \`${file.file}\` — SHA-256 \`${file.sha256}\` (${file.expectedSha256 ? "matched supplied checksum" : "recorded for review"}). [Source](${origin})`);
      const declared = file.declaredLicense;
      if (declared) {
        const license = declared.url ? `[${declared.name}](${declared.url})` : `\`${declared.name}\``;
        lines.push(`  - License declared by the candidate — ${license}.`);
      }
      const row = file.pdmxIndex;
      if (row) {
        lines.push(`  - PDMX lists “${row.title}” at \`${row.metadata}\` with license \`${row.license}\` and conflict flag \`${row.licenseConflict}\`. [Reported license](${row.licenseUrl})`);
      }
      for (const notice of rights) {
        if (notice) lines.push(`  - Embedded MusicXML rights statement\n\n    > ${notice.replace(/\s+/g, " ")}`);
      }
    }
    for (const { tick, midiPitch, track, channel } of m.redundantMidiNoteOffs) {
      lines.push(`- The MIDI repeats a note-off at tick ${tick} for pitch ${midiPitch} (track index ${track}, channel index ${channel}). The attack count is unaffected.`);
    }
    if (m.sharedAttackCountDifferences.length > 0) {
      lines.push("", "Shared onsets with different note counts", "",
        m.singleMidiNoteStream ? "The reference has one MIDI note stream." : "The reference has multiple MIDI note streams.",
        "", "| Measure | Score tick | MIDI tick | MIDI pitch | Score count | MIDI count | Written voices |",
        "| --- | ---: | ---: | ---: | ---: | ---: | --- |",
        ...m.sharedAttackCountDifferences.map(({ measure, scoreTick, midiTick, midiPitch, scoreCount, midiCount, scoreVoices }) =>
          `| ${measure ?? "—"} | ${scoreTick} | ${midiTick} | ${midiPitch} | ${scoreCount} | ${midiCount} | ${scoreVoices.join(", ")} |`));
      if (m.verifiedCollapsedMidiUnisons !== undefined) {
        lines.push("", `Verified ${m.verifiedCollapsedMidiUnisons} individually anchored MIDI unison collapses.`);
      }
    }
    if (m.scoreOnly.length > 0) {
      lines.push("", "| Measure | Score tick | MIDI tick | MIDI pitch | Within MIDI hold |", "| --- | ---: | ---: | ---: | --- |",
        ...m.scoreOnly.map((a) => `| ${a.measure ?? "—"} | ${a.scoreTick} | ${a.midiTick} | ${a.midiPitch} | ${a.withinMidiHold ? "yes" : "no"} |`));
    }
    if (m.midiOnly.length > 0) {
      lines.push("", "| Measure | MIDI tick | MIDI pitch | Possible notation matches |", "| --- | ---: | ---: | --- |",
        ...m.midiOnly.map(({ measure, midiTick, midiPitch, notationHints: hints }) => {
          const matches = hints.ornaments.map(({ kind, measure, voice }) => `${kind} in m. ${measure}, voice ${voice}`);
          if (hints.onBeatGrace) matches.push("grace note at its written tick");
          if (hints.earlyGrace) matches.push("grace note");
          if (hints.staggeredChord) matches.push("arpeggiated chord");
          if (hints.tieContinuation) matches.push("tie continuation");
          return `| ${measure ?? "—"} | ${midiTick} | ${midiPitch} | ${matches.join(", ") || "—"} |`;
        }));
    }
  }
  return [...lines, ""].join("\n");
}

type PdmxInputs = Awaited<ReturnType<typeof preparePdmx>>;

function resolveAsset(input: InputFile, format: "mxl" | "mid", pdmx?: PdmxInputs) {
  const selector = pdmxSelector(input);
  if (!selector) {
    assert.ok(input.download, `Expected a ${format} download URL`);
    return { download: input.download };
  }
  const row = pdmx?.rows.get(selector);
  assert.ok(pdmx && row, `${selector} was not found in PDMX v9`);
  const { download, member } = format === "mxl"
    ? { download: pdmxScoreUrl, member: row.scoreArchiveMember }
    : { download: pdmxMidiUrl, member: row.archiveMember };
  if (input.archiveMember) assert.equal(input.archiveMember.replace(/^\.\//, ""), member);
  if (input.pdmxMetadata) assert.equal(input.pdmxMetadata.replace(/^\.\//, ""), row.metadata);
  if (input.download) assert.equal(input.download, download, "This audit supports PDMX v9");
  return { download, archive: () => pdmx.archive(format), member, row };
}

async function auditCandidate({ workId, label, bwv, movements }: Awaited<ReturnType<typeof readCandidate>>, output: string, pdmx?: PdmxInputs) {
  const directory = await mkdtemp(join(output, `${workId}-`));
  const downloaded = new Map<string, { file: string; bytes: Buffer }>();
  const filenames = new Set<string>();
  async function acquire(input: InputFile, { download, archive, member, row }: ReturnType<typeof resolveAsset>, fallbackName: string) {
    const key = member ? `${download}#${member}` : download;
    let asset = downloaded.get(key);
    if (!asset) {
      const file = input.file ?? fallbackName;
      assert.match(file, /^[a-zA-Z0-9][a-zA-Z0-9_.-]*\.(mxl|mid)$/, `Expected a local filename for ${key}`);
      const normalizedFile = file.toLowerCase();
      assert.ok(!filenames.has(normalizedFile), `Different inputs use the same filename (ignoring case) ${file}`);
      const path = join(directory, file);
      if (archive && member) {
        await writeFile(path, await extractPdmxFile(await archive(), member));
      } else await downloadSource(download, path);
      asset = { file, bytes: await readFile(path) };
      downloaded.set(key, asset);
      filenames.add(normalizedFile);
    }
    const sha256 = verifySourceBytes(asset.bytes, input.sha256, key);
    return { bytes: asset.bytes, evidence: {
      file: asset.file, source: input.source ?? (row ? pdmxRelease : undefined), download, sha256, expectedSha256: input.sha256, pdmxIndex: row,
      declaredLicense: input.license ? { name: input.license, url: input.licenseUrl } : undefined,
    } };
  }

  try {
    const reports: AuditedMovement[] = [];
    const usedWindows = new Map<string, Range | undefined>();
    const checkWindow = (key: string, range: Range | undefined) => {
      if (usedWindows.has(key)) {
        const earlier = usedWindows.get(key);
        assert.ok(earlier && range && (earlier[1] <= range[0] || range[1] <= earlier[0]), `Provide disjoint ranges when reusing ${key}`);
      }
      usedWindows.set(key, range);
    };
    for (const { kind, movementId, score, referenceMidi, unisons } of movements) {
      const scoreAsset = resolveAsset(score, "mxl", pdmx);
      const midiAsset = resolveAsset(referenceMidi, "mid", pdmx);
      checkWindow(`MusicXML ${scoreAsset.member ?? scoreAsset.download}`, score.measureRange);
      checkWindow(`MIDI ${midiAsset.member ?? midiAsset.download}`, referenceMidi.tickRange);
      const mxl = await acquire(score, scoreAsset, `${movementId}.mxl`);
      const midi = await acquire(referenceMidi, midiAsset, `${movementId}.mid`);
      reports.push({
        ...movementReport(kind, mxl.bytes, midi.bytes, score.measureRange, referenceMidi, unisons),
        movementId,
        score: mxl.evidence,
        referenceMidi: midi.evidence,
      });
    }
    await writeFile(join(directory, "attack-diff.json"), `${JSON.stringify({ bwv, workId, editionAndLicense: "manual review required", movements: reports }, null, 2)}\n`);
    await writeFile(join(directory, "attack-diff.md"), markdown(label, reports));
    return { bwv, label, directory, reports };
  } catch (error) {
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}

export async function auditSources(paths: string[], output: string, loadPdmx = preparePdmx) {
  const candidates = await Promise.allSettled(paths.map(async (path) => {
    const candidate = await readCandidate(path);
    const selectors = candidate.movements.flatMap(({ score, referenceMidi }) => [pdmxSelector(score), pdmxSelector(referenceMidi)]);
    return { candidate, selectors: selectors.filter((selector): selector is string => selector !== undefined) };
  }));
  const requested = new Set(candidates.flatMap((entry) => entry.status === "fulfilled" ? entry.value.selectors : []));
  await mkdir(output, { recursive: true });
  const pdmx = requested.size ? loadPdmx(join(output, "cache", "pdmx-v9"), requested) : undefined;
  return Promise.allSettled(candidates.map(async (entry) => {
    if (entry.status === "rejected") throw entry.reason;
    const { candidate, selectors } = entry.value;
    return auditCandidate(candidate, output, selectors.length ? await pdmx : undefined);
  }));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const paths = process.argv.slice(2);
  if (paths.length === 0 || paths.includes("--help")) {
    console.log("Usage: npm run audit:sources -- <candidate.json> [candidate.json ...]");
    process.exit(paths.length === 0 ? 1 : 0);
  }
  const output = fileURLToPath(new URL("../source-audit/", import.meta.url));
  const results = await auditSources(paths, output);
  for (const [index, result] of results.entries()) {
    if (result.status === "rejected") {
      console.error(`${paths[index]} — ${result.reason instanceof Error ? result.reason.message : result.reason}`);
      process.exitCode = 1;
    } else {
      const { label, directory, reports } = result.value;
      for (const m of reports) console.log(`${label} ${m.movementId} — ${m.matchingAttacks} matched, ${m.scoreOnly.length} score only, ${m.midiOnly.length} MIDI only`);
      console.log(join(directory, "attack-diff.md"));
    }
  }
}
