import { prepareChristmasChorale } from "../../scripts/prepare-christmas-studio.mjs";

prepareChristmasChorale(new URL("./", import.meta.url), {
  bwv: 612,
  number: 19789987,
  title: "Wir Christenleut'",
  hashes: {
    originalMscz: "a9987a8c6c4daeecfeac5a3ffc6eb4cdacaa4fd56c74754756c95c9d780c8c26",
    studioMxl: "da1c6db6cbdd65eab074949ac78d06116be9a6b747ae4b74ac7670145a126e30",
    originalMid: "d8ddb8de9c220091d2f32b51e084a5a8ba7e04b3377a4fd67f5b3f2861916a6e",
    revisedMxl: "57a44c22d8cc940edaaa382d6157432473c2b7ecdb502eed089d6567d478d438",
  },
});
