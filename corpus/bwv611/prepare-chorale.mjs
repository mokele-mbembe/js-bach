import { prepareChristmasChorale } from "../../scripts/prepare-christmas-studio.mjs";

prepareChristmasChorale(new URL("./", import.meta.url), {
  bwv: 611,
  number: 19789660,
  title: "Christum wir sollen loben schon",
  mordents: 3,
  hashes: {
    originalMscz: "84ccc82e5fcd206d044ba033e647d72db9b677d8d3ea4b221a7e2dab6b0842c2",
    studioMxl: "2939cf2cd920e8bad7488032fc14cccc6313189512b6268e774a758d935edb0a",
    originalMid: "5a1ef3cbac0cf7e7f924f3ff5009a7eeeac3852a9653fe3b413e5cc8fdb8382b",
    revisedMxl: "94b6069ca8deedbe2d2a29feb0e005b164e4d1ad629f580ae20cf1040cb52005",
  },
});
