import assert from "node:assert/strict";
import { runImportSimulationV2 } from "../lib/simulation-v2.ts";

for (const date of ["2027-01-01", "2027-12-31", "2033-01-01"]) {
  const result = runImportSimulationV2({
    date, destinationUf: "SC", exchange: 5.5,
    items: [{ itemId: "ITEM-001", name: "Tinta", ncm: "32081010", origin: "Alemanha", quantity: 1000, fobUnit: 10, weightKg: 1000 }]
  });
  assert.equal(result.status, "blocked");
  assert.equal(result.summary, null);
  assert.equal(result.calculation, null);
  assert.equal(result.completion.consolidatedAvailable, false);
  assert.equal(result.completion.completedItems, 0);
  assert.ok(result.issues.some(issue => issue.code === "tax_regime_2027_not_homologated"));
}
console.log("Stage 90: safety gate for unhomologated tax years passed.");
