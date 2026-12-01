import type { CompactMovementAsset } from "../src/asset-player.js";
import type { PlaybackAsset } from "../src/playback-asset.js";

export type DemoAnalysis = Pick<PlaybackAsset, "analysis" | "sizes">;

const encodingPanel = document.querySelector<HTMLElement>("#encoding")!;

function element<T extends HTMLElement>(selector: string): T {
  const match = encodingPanel.querySelector<T>(selector);
  if (!match) throw new Error(`Missing ${selector}`);
  return match;
}

const measureMap = element("#measure-map");
const fragmentMap = element("#fragment-map");
const rhythmSummary = element("#rhythm-summary");
const fragmentSummary = element("#fragment-summary");
const eventBytes = element("#event-bytes");
const templateBytes = element("#template-bytes");
const fragmentBytes = element("#fragment-bytes");

function showRhythmTemplates({ templateCount, measures }: PlaybackAsset["analysis"]["rhythm"]): void {
  const reusedMeasures = measures.filter(([, templateId]) => templateId !== undefined).length;
  const measureCount = measures.length;
  rhythmSummary.textContent = templateCount > 0
    ? `${reusedMeasures} of ${measureCount} measures use shared rhythm templates.`
    : `All ${measureCount} measures are stored as individual events.`;

  measureMap.hidden = templateCount === 0;
  measureMap.replaceChildren(...(templateCount === 0 ? [] : measures.map(([measureNumber, templateId]) => {
    const item = document.createElement("li");
    const number = document.createElement("span");
    const label = document.createElement("small");
    number.textContent = measureNumber;
    if (templateId !== undefined) {
      const templateNumber = templateId + 1;
      item.dataset.template = String(templateNumber);
      item.setAttribute("aria-label", `Measure ${measureNumber}, template ${templateNumber}`);
      label.textContent = `T${templateNumber}`;
    } else {
      item.setAttribute("aria-label", `Measure ${measureNumber}, individual events`);
      label.textContent = "Events";
    }
    item.append(number, label);
    return item;
  })));
}

function showTransposedFragments(
  { ticksPerQuarter, measures, fragments }: PlaybackAsset["analysis"]["transposed"],
  { voices: groups, voiceOverrides = [], noteOverrides = [] }: CompactMovementAsset,
): void {
  const count = fragments.reduce((sum, [, , occurrences]) => sum + occurrences.length, 0);
  const voiceNames = new Map(groups?.flatMap(({ name, ids }) => ids.map((id) => [id, name] as const)));
  for (const { scoreVoice } of [...voiceOverrides, ...noteOverrides]) voiceNames.delete(scoreVoice);
  fragmentSummary.textContent = count > 0
    ? `${count} occurrences of ${fragments.length} shared fragments. Shifts are measured from the first occurrence shown for each fragment.`
    : "The fragment search kept the ordinary event stream.";
  fragmentMap.hidden = count === 0;

  const containingMeasure = (tick: number) => measures.find(([, start, duration]) =>
    tick >= start && tick < start + duration,
  );

  fragmentMap.replaceChildren(...fragments.map(([noteCount, length, occurrences], index) => {
    const item = document.createElement("li");
    item.className = "fragment-group";
    const title = document.createElement("h3");
    title.textContent = `Fragment ${index + 1} · ${noteCount} notes`;
    const locations = document.createElement("ul");
    locations.className = "fragment-locations";
    const originPitch = occurrences[0][2];

    for (const [voice, start, pitch] of occurrences) {
      const first = containingMeasure(start);
      const last = containingMeasure(start + length - 1);
      if (!first || !last) throw new Error(`Missing measure for fragment at tick ${start}`);
      const location = first === last ? `m. ${first[0]}` : `mm. ${first[0]}–${last[0]}`;
      const part = voiceNames.get(voice) ?? `Score voice ${voice}`;
      const beat = 1 + (start - first[1]) / ticksPerQuarter;
      const shift = pitch - originPitch;
      const marker = document.createElement("li");
      marker.title = `${part}, ${location}, starts on beat ${beat}, ${shift} semitones`;
      const interval = document.createElement("span");
      interval.textContent = `${shift > 0 ? "+" : ""}${shift} st`;
      marker.append(`${part} · ${location}`, interval);
      locations.append(marker);
    }

    item.append(title, locations);
    return item;
  }));
}

export function showEncoding({ analysis, sizes }: DemoAnalysis, asset: CompactMovementAsset): void {
  showRhythmTemplates(analysis.rhythm);
  showTransposedFragments(analysis.transposed, asset);
  eventBytes.textContent = `${sizes.eventStream.brotliBytes.toLocaleString("en-US")} B`;
  templateBytes.textContent = `${sizes.rhythmEncoding.brotliBytes.toLocaleString("en-US")} B`;
  fragmentBytes.textContent = `${sizes.transposedEncoding.brotliBytes.toLocaleString("en-US")} B`;
  encodingPanel.hidden = false;
}
