import { prepareChristmasChorale } from "../../scripts/prepare-christmas-studio.mjs";

prepareChristmasChorale(new URL("./", import.meta.url), {
  bwv: 607,
  number: 19759990,
  title: "Vom Himmel kam der Engel Schaar",
  hashes: {
    originalMscz: "94d363ab10f9ce7e360d036977e4a837c60d292dc5dee4958c0d38c3a8a4e44f",
    studioMxl: "79a5613c364eb4261dbf41e51a61f8f386f7da780ba0d939878d30cb18f6f80f",
    originalMid: "9645768192354c9ea7ba0713d4fd3a7aa4374a2bbac37d60cbd7a91e40c0ff63",
    revisedMxl: "068cfc8978ebe3c06927cbb129ab83e43bca5cc935aa4615640c0c9bd50d8adf",
  },
});
