import { prepareChristmasChorale } from "../../scripts/prepare-christmas-studio.mjs";

prepareChristmasChorale(new URL("./", import.meta.url), {
  bwv: 608,
  number: 19760464,
  title: "In dulci jubilo",
  hashes: {
    originalMscz: "e9dd97c81b1bf24c835f8694a042ecd863ac7bcce1602ebdacd2e6227ea4b249",
    studioMxl: "184961c16df45a48a46ad518f935afa55893c1d77e2f648c6a90618511eef30f",
    originalMid: "541cced7a3fe30e271f23e7c5b69a59284037991d6333c2e8bb0423d8cb68755",
    revisedMxl: "460c95a505bf8822ef63095745cebac0dae8ced30c6ff8fae25e885f89173fdb",
  },
});
