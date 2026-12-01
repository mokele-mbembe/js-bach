import type { CompactMovementAsset } from "../src/asset-player.js";
import type { Performance } from "../src/performance.js";
import { describeVoices, performanceTimeline } from "../src/playback-asset.js";
import type { getFugueEntrances } from "./fugue-entrances.js";
import { createPianoRoll, createPianoRollPalette } from "./piano-roll.js";

interface MixerControls {
  mute(id: string, muted: boolean): void;
  pan(id: string, position: number): void;
  seek(seconds: number): void;
}

function button(label: string, activate: () => void): HTMLButtonElement {
  const control = document.createElement("button");
  control.type = "button";
  control.textContent = label;
  control.addEventListener("click", activate);
  return control;
}

function groupControls(channels: HTMLElement[]): HTMLElement[] {
  if (channels.length < 9) return channels;
  const groups: HTMLDetailsElement[] = [];
  for (let start = 0; start < channels.length; start += 5) {
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    const end = Math.min(start + 5, channels.length);
    summary.textContent = end === start + 1 ? `Channel ${end}` : `Channels ${start + 1}–${end}`;
    const group = document.createElement("div");
    group.className = "choices";
    group.append(...channels.slice(start, end));
    details.append(summary, group);
    groups.push(details);
  }
  return groups;
}

export async function loadEntranceAnnotations(id: string): Promise<typeof getFugueEntrances | undefined> {
  if (!/^bwv84[6-8]-fugue$/.test(id)) return undefined;
  return import("./fugue-entrances.js").then((module) => module.getFugueEntrances).catch(() => undefined);
}

export function createPolyphony(panel: HTMLElement, controls: MixerControls) {
  const canvas = panel.querySelector("canvas")!;
  const roll = createPianoRoll(canvas, controls.seek);
  const visuals = panel.querySelector<HTMLElement>("#score-visuals")!;
  const heading = panel.querySelector<HTMLElement>("#polyphony-title")!;
  const choices = panel.querySelector("#mute-choices")!;
  const entranceList = panel.querySelector<HTMLOListElement>("#fugue-entrances")!;
  const spread = panel.querySelector<HTMLButtonElement>("#spread-voices")!;
  const reset = panel.querySelector<HTMLButtonElement>("#reset-mixer")!;
  const muted = new Set<string>();
  const mutes = new Map<string, HTMLInputElement>();
  const panners = new Map<string, HTMLInputElement>();
  const pan = new Map<string, number>();
  let voiceIds: readonly string[] = [];
  let title = "";

  function setPan(id: string, position: number): void {
    if (position === 0) pan.delete(id);
    else pan.set(id, position);
    panners.get(id)!.value = String(position);
    controls.pan(id, position);
  }

  spread.addEventListener("click", () => {
    const enabled = spread.getAttribute("aria-pressed") !== "true";
    spread.setAttribute("aria-pressed", String(enabled));
    for (const [index, id] of voiceIds.entries()) setPan(id, enabled ? 2 * index / (voiceIds.length - 1) - 1 : 0);
  });

  reset.addEventListener("click", () => {
    for (const id of muted) {
      mutes.get(id)!.checked = false;
      controls.mute(id, false);
    }
    muted.clear();
    for (const id of pan.keys()) setPan(id, 0);
    spread.setAttribute("aria-pressed", "false");
    roll.setMutedVoices(muted);
  });

  function show(performance: Performance, asset: CompactMovementAsset, workLabel: string, movementLabel: string,
    entranceAnnotations?: typeof getFugueEntrances): void {
    const voices = performance.voices ?? describeVoices(asset.voices).voices;
    voiceIds = voices.map(({ id }) => id);
    const voiceColor = createPianoRollPalette(voiceIds);
    muted.clear();
    mutes.clear();
    panners.clear();
    pan.clear();
    spread.disabled = voiceIds.length < 2;
    spread.setAttribute("aria-pressed", "false");
    const timeline = performanceTimeline(performance);
    const notes = timeline.notes.flatMap((note) => note.voiceId === null ? [] : [{ ...note, voiceId: note.voiceId }]);
    const entries = entranceAnnotations?.(asset.id, notes) ?? [];
    roll.setMovement({ ...timeline, notes, entries, voiceColor });
    title = `${workLabel} ${movementLabel} · piano roll`;
    canvas.setAttribute("aria-label", `Playback position in the ${movementLabel} piano roll`);

    choices.replaceChildren(...groupControls(voices.map(({ id, name }) => {
      const channel = document.createElement("div");
      channel.className = "mixer-channel";
      const label = document.createElement("label");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = id;
      input.addEventListener("change", () => {
        if (input.checked) muted.add(id);
        else muted.delete(id);
        controls.mute(id, input.checked);
        roll.setMutedVoices(muted);
      });
      label.style.setProperty("--voice-color", voiceColor(id));
      const text = document.createElement("span");
      text.textContent = `Mute ${name}`;
      label.append(input, text);
      mutes.set(id, input);
      const panner = document.createElement("input");
      panner.type = "range";
      panner.min = "-1";
      panner.max = "1";
      panner.step = "any";
      panner.value = "0";
      panner.setAttribute("aria-label", `Stereo pan for ${name}`);
      panner.addEventListener("input", () => {
        spread.setAttribute("aria-pressed", "false");
        setPan(id, panner.valueAsNumber);
      });
      panners.set(id, panner);
      channel.append(label, panner);
      return channel;
    })));

    entranceList.hidden = entries.length === 0;
    if (entries.length) canvas.setAttribute("aria-describedby", entranceList.id);
    else canvas.removeAttribute("aria-describedby");
    entranceList.replaceChildren(...entries.map(({ kind, measure, voiceId, startSeconds }) => {
      const { name } = voices.find(({ id }) => id === voiceId)!;
      const item = document.createElement("li");
      item.style.setProperty("--voice-color", voiceColor(voiceId));
      const label = `${kind === "subject" ? "S" : "A"} · ${name} ${kind} · m. ${measure} · ${startSeconds.toFixed(2)} s`;
      item.append(button(label, () => controls.seek(startSeconds)));
      return item;
    }));
  }

  return {
    show,
    groupControls,
    setVisible(visible: boolean) {
      visuals.hidden = !visible;
      heading.textContent = visible ? title : "Practice";
    },
    setPosition: roll.setPosition,
    setTranspose: roll.setTranspose,
    get muted(): ReadonlySet<string> { return muted; },
    get pan() { return pan.size ? Object.fromEntries(pan) : undefined; },
  };
}
