import assert from "node:assert/strict";

// Gigue, second reprise. Transcribed from Clavier-Übung I (1731), p. 46,
// checked against Bach-Gesellschaft III, pp. 100–101 and Peters, pp. 75–76.
// Each line is one 9/16 measure. | separates staves, / separates voices.
// Pitches are in D major with scientific octaves. n and s mean natural and
// sharp. A bare note or rest lasts one sixteenth, : two, . three and - six.
// + joins chord tones. ~ ties a pitch to its next occurrence in that voice.
const reprise = `
49 r- r. | c4 d4 e4 f3 e4 d4 c4 d4 e4
50 r- r. | g3 e4 d4 c4 d4 e4 a3 b3 c4
51 r- r. | d4 f4 a4 gs4 f4 e4 d4 c4 b3
52 r- r. | c4 e4 g4 f4 e4 d4 c4 b3 a3
53 r- r. | b3 c4 d4 c4 b3 a3 b3 a3 gs3
54 r- r. | a3 e4 d4 c4 b3 a3 g3 f3 e3
55 f4 g4 a4 b3 a4 g4 f4 g4 a4 | d3.~ d3 f3 a3 d4 a3 f3
56 cn4 a4 g4 f4 g4 a4 d4 e4 f4 | d3 f3 a3 cn4. r.
57 g4 b4 d5 c5 b4 a4 g4 f4 e4 | b3 a3 b3 e3.~ e3 f3 g3
58 f4 a4 cn5 b4 a4 g4 f4 e4 d4 | a3 g3 a3 d3.~ d3 e3 f3
59 e4 f4 g4 f4 e4 d4 e4 d4 c4 | g3 e3 c3 a2 c3 e3 g3 f3 e3
60 d4 a4 g4 f4 e4 d4 cn4 b3 a3 | f3. a3. d3.
61 b3. ds4. a4.~ | g3 d4 cn4 b3 a3 g3 f3 e3 ds3
62 a4 b4 a4 gs4 f4 e4 d4 c4 b3 | e3. b2. gs3.
63 c4. es4. r. / r. r. b4.~ | a3 e4 d4 c4 b3 a3 gs3 f3 es3
64 c5 d5 e5 f4 e5 d5 c5 d5 e5 / b4. as4. f4. | f3. r. as3.
65 gs4 e5 d5 c5 d5 e5 as4 b4 c5 / d4. e4. r. | b3. e3. c4. / r. r. f3.
66 d5 f5 a5 gs5 f5 e5 d5 c5 b4 / r. r c4 d4 e4 f4 gs4 | b3.~ b3 r: r. / b2. e3. r.
67 c5 e5 g5 f5 e5 d5 cn5 b4 a4 / a4.~ a4 b3 cn4 d4 e4 f4 | a2. d3. r.
68 b4 cn5 d5 cn5 b4 a4 b4 a4 g4 / g4. r. r. | r. g3-~ / g2. e3. d3.
69 a4 b4 cn5 b4 a4 g4 a4 g4 f4 | g3. f3. ds3. / c3. ds3. b2.
70 g4 b5 a5 g5 f5 e5 d5 c5 b4 / r. r. e4. | e3. b3. r. / e2. r. g3.~
71 c5 d5 e5 d5 e5 f5 e5 f5 g5 | a3-~ a3.~ / g3. f3. c3.
72 f5 a5 g5 f5 e5 d5 cn5 b4 as4 / r. r. f4.~ | a3. r. r. / d3. a3. d4.
73 b4 c5 d5 c5 d5 e5 d5 e5 f5 / f4. e4. b4.~ | g3- r.
74 e5. c5. g5. / b4. as4. e5. | c3 d3 e3 f2 e3 d3 c3 d3 e3
75 f5. e5- / d5- c5. | gs2 e3 d3 c3 d3 e3 as2 b2 c3
76 f5. b5-~ / b4- gs5. | d3 f3 a3 gs3 f3 e3 d3 c3 b2
77 b5. a5. g5. / e5. r. e5.~ | c3 e3 g3 f3 e3 d3 c3 b2 a2
78 f5-~ f5.~ / e5 f4 g4 a4 b4 c5 d5 e5 f5 | d3. d4. b3.
79 f5.~ f5 f5 e5 d5 c5 b4 / b4 c5 d5 gs4-~ | gs3 a3 b3~ b3 a3 gs3 f3 e3 d3
80 e5-~ e5.~ / gs4 e4 f4 gs4 a4 b4 c5 d5 e5 | c3. c4. a3.
81 e5.~ e5 e5 d5 c5 b4 a4 / a4 b4 c5 f4-~ | f3 gs3 a3~ a3 gs3 f3 e3 d3 c3
82 d5-~ d5.~ / f4 d4 e4 f4 gs4 a4 b4 c5 d5 | b2. b3. gs3.
83 d5.~ d5 d5 c5 b4 a4 gs4 / gs4 a4 b4 e4-~ | e3 f3 gs3~ gs3 f3 e3 d3 c3 b2
84 c5 b4 a4 d5- / e4. r c5 b4 a4 b4 g4~ | a2 b2 c3 b2 a3 g3 f3 g3 a3
85 e5 f5 e5 d5 b4 cn5~ cn5: cn6 / g4- f4: r | c3 a3 g3 f3 g3 a3 d3 e3 f3
86 b5 a5 b5 e5.~ e5 f5 g5 | g3 b3 d4 c4 b3 a3 g3 f3 e3
87 a5 g5 a5 d5.~ d5 e5 f5 | f3 a3 cn4 b3 a3 g3 f3 e3 d3
88 g5 e5 c5 a4 c5 e5 g5 f5 e5 | e3 f3 g3 f3 e3 d3 e3 d3 c3
89 f5.~ f5. r. / f5 c5 d5~ a4+d5. r. | d3.~ d3 f3 a3 d4 a3 f3
90 f5.~ f5. r. / f5 c5 d5~ a4+d5. r. | c3.~ c3 f3 a3 d4 a3 f3
91 fn5.~ fn5. r. / fn5 c5 d5~ gs4+d5. r. | b2.~ b2 d3 e3 fn3 e3 d3
92 fn5.~ fn5. r. / fn5 c5 d5~ a4+d5. r. | a2.~ a2 d3 e3 fn3 e3 d3
93 r b4 c5 d5 e5 fn5~ fn5 e5 d5 | gs2. gs3. gs2.
94 c5 d5 e5 a4 c5 e5 a5.~ / r. a4.~ a4. / r. r c5:~ c5. / r. r: e5~ e5. | g2.~ g2 a2 b2 c3 d3 e3
95 a5 g5 f5 e5 f5 d5 a4 d5 c5 | f2. g2. a2.
96 d5 a4 f4 d4 a3 f3 d3. | d2- d3.
`.trim().split("\n");

const lengths = { "": 1, ":": 2, ".": 3, "-": 6 };
const types = { 1: "16th", 2: "eighth", 3: "eighth", 6: "quarter" };
const fractions = ["0/1", "1/16", "1/8", "3/16", "1/4", "5/16", "3/8", "7/16", "1/2"];

function pitch(name) {
  const [, step, sign, octave] = /^([a-g])([ns]?)([2-6])$/.exec(name);
  const alteration = sign ? Number(sign === "s") : Number("cf".includes(step));
  const midi = (Number(octave) + 1) * 12 + "c d ef g a b".indexOf(step) + alteration;
  const tpc = 13 + "fcgdaeb".indexOf(step) + 7 * alteration;
  return { midi, tpc };
}

export function completeGigue(staves, doc, tie) {
  function add(parent, tag, value) {
    const child = parent.appendChild(doc.createElement(tag));
    if (value !== undefined) child.textContent = String(value);
    return child;
  }
  const ties = new Map();
  assert.equal(reprise.length, 48);
  for (const [index, row] of reprise.entries()) {
    const bar = 49 + index;
    assert.equal(Number(row.slice(0, 2)), bar);
    const parts = row.slice(3).split(" | ");
    assert.equal(parts.length, 2);
    for (const [staff, part] of parts.entries()) {
      const measure = add(staves[staff], "Measure");
      if (!staff && bar === 49) add(measure, "startRepeat");
      if (!staff && bar === 96) add(measure, "endRepeat", 2);
      for (const [line, music] of part.split(" / ").entries()) {
        const voice = add(measure, "voice");
        const id = 4 * staff + line + 1;
        let offset = 0;
        for (const token of music.split(" ")) {
          const [, names, length, sustain] = /^([a-z0-9+]+)([:.\-]?)(~?)$/.exec(token);
          const duration = lengths[length];
          const event = add(voice, names === "r" ? "Rest" : "Chord");
          if (duration % 3 === 0) add(event, "dots", 1);
          add(event, "durationType", types[duration]);
          if (names !== "r") {
            for (const name of names.split("+")) {
              const { midi, tpc } = pitch(name);
              const note = add(event, "Note");
              add(note, "pitch", midi);
              add(note, "tpc", tpc);
              const key = id + "/" + midi;
              const head = ties.get(key);
              if (head) {
                assert.equal(head.offset + head.duration, (bar - head.bar) * 9 + offset);
                tie(head.note, note, bar - head.bar, fractions[Math.abs(offset - head.offset)]);
                ties.delete(key);
              }
              if (sustain) ties.set(key, { note, bar, offset, duration });
            }
          }
          offset += duration;
        }
        assert.equal(offset, 9, "Gigue m. " + bar + ", voice " + id);
      }
    }
  }
  assert.equal(ties.size, 0);
}
