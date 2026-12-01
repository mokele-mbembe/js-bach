import type { CompactMovementAsset } from "../src/asset-player.js";
import type { Performance } from "../src/performance.js";
import { describeVoices, performanceTimeline } from "../src/playback-asset.js";
import { getFugueEntrances } from "./fugue-entrances.js";
import { createPianoRoll, createPianoRollPalette } from "./piano-roll.js";
import type { LoopPoints } from "./practice-loop.js";

export { createPracticeLoop } from "./practice-loop.js";

interface MixerControls {
  mute(id: string, muted: boolean): void;
  pan(id: string, position: number): void;
  seek(seconds: number): void;
  markLoopPoint(boundary: "a" | "b"): void;
  toggleLoop(): void;
}

function button(label: string, activate: () => void): HTMLButtonElement {
  const control = document.createElement("button");
  control.type = "button";
  control.textContent = label;
  control.addEventListener("click", activate);
  return control;
}

export function createPolyphony(panel: HTMLElement, controls: MixerControls) {
  const canvas = panel.querySelector("canvas")!;
  const roll = createPianoRoll(canvas, controls.seek);
  const heading = panel.querySelector("#polyphony-title")!;
  const choices = panel.querySelector("#mute-choices")!;
  const entranceList = panel.querySelector<HTMLOListElement>("#fugue-entrances")!;
  const muted = new Set<string>();
  let voiceIds: readonly string[] = [];
  let pan: Readonly<Record<string, number>> | undefined;
  const spread = document.createElement("button");
  spread.type = "button";
  spread.textContent = "Spread voices";
  spread.addEventListener("click", () => {
    pan = pan ? undefined : Object.fromEntries(voiceIds.map((id, index) => [id, 2 * index / (voiceIds.length - 1) - 1]));
    spread.setAttribute("aria-pressed", String(pan !== undefined));
    for (const id of voiceIds) controls.pan(id, pan?.[id] ?? 0);
  });

  const loopPanel = document.createElement("fieldset");
  loopPanel.className = "practice-loop";
  const loopLegend = document.createElement("legend");
  loopLegend.textContent = "A–B loop";
  const loopButtons = document.createElement("div");
  loopButtons.className = "choices";
  const setA = button("Set A", () => controls.markLoopPoint("a"));
  setA.id = "loop-set-a";
  setA.title = "Set A at the current playback position";
  const setB = button("Set B", () => controls.markLoopPoint("b"));
  setB.id = "loop-set-b";
  setB.title = "Set B at a playback position after A";
  const loopToggle = button("Loop A–B", controls.toggleLoop);
  loopToggle.id = "loop-toggle";
  loopToggle.setAttribute("aria-describedby", "loop-range");
  const loopRange = document.createElement("output");
  loopRange.id = "loop-range";
  loopButtons.append(setA, setB, loopToggle, loopRange);
  loopPanel.append(loopLegend, loopButtons);
  panel.append(loopPanel);

  function setLoop({ a, b, enabled }: LoopPoints): void {
    const marker = (seconds: number | undefined) => seconds === undefined ? "—" : `${seconds.toFixed(2)} s`;
    loopRange.value = `A ${marker(a)} · B ${marker(b)}`;
    setB.disabled = a === undefined;
    loopToggle.disabled = a === undefined || b === undefined;
    loopToggle.setAttribute("aria-pressed", String(enabled));
  }
  setLoop({ enabled: false });

  function show(performance: Performance, asset: CompactMovementAsset, workLabel: string, movementLabel: string): void {
    const voices = performance.voices ?? describeVoices(asset.voices).voices;
    voiceIds = voices.map(({ id }) => id);
    const voiceColor = createPianoRollPalette(voiceIds);
    muted.clear();
    pan = undefined;
    spread.disabled = voiceIds.length < 2;
    spread.setAttribute("aria-pressed", "false");
    const timeline = performanceTimeline(performance);
    const notes = timeline.notes.flatMap((note) => note.voiceId === null ? [] : [{ ...note, voiceId: note.voiceId }]);
    const entries = getFugueEntrances(asset.id, notes);
    roll.setMovement({ ...timeline, notes, entries, voiceColor });
    heading.textContent = `${workLabel} ${movementLabel} · piano roll`;
    canvas.setAttribute("aria-label", `Playback position in the ${voices.length}-voice ${movementLabel} piano roll`);

    choices.replaceChildren(...voices.map(({ id, name }) => {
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
      return label;
    }), spread);

    entranceList.hidden = entries.length === 0;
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
    setLoop,
    setVisible: (visible: boolean) => { panel.hidden = !visible; },
    setPosition: roll.setPosition,
    setTranspose: roll.setTranspose,
    get voiceIds() { return voiceIds; },
    get muted(): ReadonlySet<string> { return muted; },
    get pan() { return pan; },
  };
}
