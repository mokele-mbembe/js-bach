import assert from "node:assert/strict";

const quarter = 480;
const durationTicks = {
  whole: 1920, half: 960, quarter, eighth: 240, "16th": 120, "32nd": 60, "64th": 30,
};
const pitchClass = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

const children = (node, name) => [...node.children].filter((child) => child.localName === name);
const child = (node, name) => children(node, name)[0];
const value = (node, name) => child(node, name)?.textContent;
const compareNotes = (a, b) => a.tick - b.tick || a.pitch - b.pitch || a.duration - b.duration || a.staff - b.staff;

function ticks(fraction) {
  const [numerator, denominator = 1] = fraction.split("/").map(Number);
  return 4 * quarter * numerator / denominator;
}

function integerTick(value) {
  const rounded = Math.round(value);
  assert.ok(Number.isSafeInteger(rounded) && Math.abs(value - rounded) < 1e-8, `Invalid 480-PPQ tick ${value}`);
  return rounded;
}

function nativeStaffNotes(measure, staff) {
  const notes = [];
  for (const [index, voice] of children(measure, "voice").entries()) {
    let tick = 0;
    let timeScale = 1;
    const tuplets = [];
    const voiceNumber = index + 1 + 4 * (staff - 1);
    for (const item of voice.children) {
      switch (item.localName) {
        case "Tuplet": {
          const ratio = Number(value(item, "normalNotes")) / Number(value(item, "actualNotes"));
          assert.ok(Number.isFinite(ratio) && ratio > 0, "Invalid MuseScore tuplet");
          tuplets.push(timeScale);
          timeScale *= ratio;
          break;
        }
        case "endTuplet":
          assert.ok(tuplets.length, "Unmatched MuseScore tuplet end");
          timeScale = tuplets.pop();
          break;
        case "location":
          tick += ticks(value(item, "fractions"));
          break;
        case "Chord":
        case "Rest": {
          const type = value(item, "durationType");
          const dots = Number(value(item, "dots") ?? 0);
          const base = type === "measure" ? ticks(value(item, "duration")) : durationTicks[type];
          const grace = ["appoggiatura", "grace16", "grace32"].some((mark) => child(item, mark));
          const duration = grace ? 0 : base * (2 - 2 ** -dots) * timeScale;
          assert.ok(Number.isFinite(duration) && (grace || duration > 0), `Invalid MuseScore duration ${type}`);
          for (const note of children(item, "Note")) {
            const pitch = Number(value(note, "pitch"));
            const play = value(note, "play") ?? "1";
            assert.ok(play === "0" || play === "1", `Invalid MuseScore play flag ${play}`);
            notes.push({ tick: integerTick(tick), pitch, duration: integerTick(duration),
              staff: staff + Number(value(item, "staffMove") ?? 0), voice: voiceNumber, muted: play === "0" });
          }
          tick += duration;
          break;
        }
      }
    }
    assert.equal(tuplets.length, 0, "Unclosed MuseScore tuplet");
  }
  return notes;
}

function musicXmlNotes(measure, unit) {
  let tick = 0;
  let onset = 0;
  const notes = [];
  const chords = [];
  for (const item of measure.children) {
    const duration = integerTick(Number(value(item, "duration") ?? 0) * unit);
    if (item.localName === "backup") tick -= duration;
    if (item.localName === "forward") tick += duration;
    if (item.localName !== "note") continue;

    if (!child(item, "chord")) {
      onset = tick;
      tick += duration;
      chords.push([]);
    }
    assert.ok(chords.length, "MusicXML chord member has no leading note");
    chords.at(-1).push(item);
    const written = child(item, "pitch");
    if (!written) continue;
    const pitch = 12 * (1 + Number(value(written, "octave"))) + pitchClass[value(written, "step")] +
      Number(value(written, "alter") ?? 0);
    notes.push({ tick: onset, pitch, duration, staff: Number(value(item, "staff") ?? 1),
      voice: Number(value(item, "voice") ?? 1), element: item });
  }
  return { notes, chords };
}

function removeMutedHeads(chords, muted) {
  for (const chord of chords) {
    if (!chord.some((element) => muted.has(element))) continue;
    const retained = chord.filter((element) => !muted.has(element));
    const [head] = chord;
    if (retained.length) {
      const [lead] = retained;
      const member = child(lead, "chord");
      if (member) lead.removeChild(member);
    } else if (!child(head, "grace")) {
      const rest = head.ownerDocument.createElement("note");
      rest.appendChild(head.ownerDocument.createElement("rest"));
      for (const entry of head.children) {
        if (["duration", "voice", "type", "dot", "time-modification", "staff"].includes(entry.localName)) {
          rest.appendChild(entry.cloneNode(true));
        }
      }
      head.parentNode.insertBefore(rest, head);
    }
    for (const element of chord) if (muted.has(element)) element.parentNode.removeChild(element);
  }
}

function groupsByVoice(notes) {
  const groups = new Map();
  for (const note of notes) {
    const voice = groups.get(note.voice) ?? [];
    voice.push(note);
    groups.set(note.voice, voice);
  }
  return groups;
}

function soundKey({ tick, pitch, duration }) {
  return `${tick}:${pitch}:${duration}`;
}

// MuseScore omits Note/play=0 from MusicXML. Transfer it only after a whole-measure
// match on the written onset, duration, pitch, rendered staff and source voice.
export function muteDisabledNotes(musicXml, museScore, [start, end]) {
  const parts = children(musicXml.documentElement, "part");
  const staves = children(child(museScore.documentElement, "Score"), "Staff");
  assert.deepEqual(parts.map((part) => part.getAttribute("id")), ["P1", "P2"]);
  assert.deepEqual(staves.map((staff) => staff.getAttribute("id")), ["1", "2", "3", "4"]);
  const xmlMeasures = parts.map((part) => children(part, "measure"));
  const nativeMeasures = staves.map((staff) => children(staff, "Measure"));
  for (const measureList of [...xmlMeasures, ...nativeMeasures]) assert.equal(measureList.length, 991);
  assert.ok(Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end > start && end <= 991);

  let count = 0;
  const nonDuplicatedMutes = [];
  const ticksPerUnit = xmlMeasures.map(() => 1);
  for (let index = 0; index < end; index++) {
    const active = new Set();
    const disabled = [];
    const chords = [];
    for (const [partIndex, measures] of xmlMeasures.entries()) {
      const measure = measures[index];
      for (const attributes of children(measure, "attributes")) {
        const divisions = value(attributes, "divisions");
        if (divisions !== undefined) ticksPerUnit[partIndex] = quarter / Number(divisions);
      }
      if (index < start) continue;

      const exported = musicXmlNotes(measure, ticksPerUnit[partIndex]);
      const source = [
        ...nativeStaffNotes(nativeMeasures[partIndex * 2][index], 1),
        ...nativeStaffNotes(nativeMeasures[partIndex * 2 + 1][index], 2),
      ];
      const nativeVoices = groupsByVoice(source);
      const exportedVoices = groupsByVoice(exported.notes);
      const label = `MuseScore/MusicXML measure ${index} part ${partIndex + 1}`;
      assert.deepEqual([...exportedVoices.keys()].sort(), [...nativeVoices.keys()].sort(), label);
      for (const [id, notes] of nativeVoices) {
        const native = notes.sort(compareNotes);
        const actual = exportedVoices.get(id).sort(compareNotes);
        assert.equal(actual.length, native.length, `${label} voice ${id} note count`);
        for (const [ordinal, note] of native.entries()) {
          const counterpart = actual[ordinal];
          assert.equal(compareNotes(note, counterpart), 0, `${label} voice ${id} note ${ordinal}`);
          const previous = native[ordinal - 1];
          assert.ok(!previous || compareNotes(previous, note) !== 0 || previous.muted === note.muted,
            `${label} ambiguous mute on a shared note anchor`);
          if (note.muted) disabled.push({ index, part: partIndex + 1, ...counterpart });
          else active.add(soundKey(note));
        }
      }
      chords.push(...exported.chords);
    }
    for (const { element: _element, ...note } of disabled) {
      if (!active.has(soundKey(note))) nonDuplicatedMutes.push(note);
    }
    removeMutedHeads(chords, new Set(disabled.map(({ element }) => element)));
    count += disabled.length;
  }
  return { count, nonDuplicatedMutes };
}
