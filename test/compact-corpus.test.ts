import { test } from "node:test";
import { compactMovementCases, validateCompactMovement } from "../scripts/compact-score-report.js";

test("all 96 WTC movements preserve the full Score IR and legacy Performance through the compact codec", () => {
  for (const { movement, expected } of compactMovementCases()) validateCompactMovement(movement, expected);
});
