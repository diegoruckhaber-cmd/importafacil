import assert from "node:assert/strict";
import fs from "node:fs";
import { assessImportTaxDate, requireSupportedImportTaxDate, currentBrazilCalendarDate } from "../lib/import-tax-period.ts";
import { executeOfficialSimulationV2 } from "../lib/server-simulation-v2.ts";
import { calculateUnifiedImportSimulation } from "../lib/unified-import-simulation.ts";
import { getOperationalReadiness } from "../lib/operational-readiness.ts";

for (const date of [null, undefined, "", "2026-02-29", "2026-04-31", "2026-13-01", "2026-00-01", "2027-02-30", "2026-12-31T00:00:00Z", "31/12/2026"]) {
  assert.equal(assessImportTaxDate(date), "invalid_date");
  assert.throws(() => requireSupportedImportTaxDate(date), /data de importação válida/);
}
for (const date of ["2027-01-01","2027-12-31","2033-01-01"]) {
  assert.equal(assessImportTaxDate(date), "tax_regime_2027_not_homologated");
  assert.throws(() => calculateUnifiedImportSimulation({date}), /não estão homologadas/);
}
assert.equal(assessImportTaxDate("2026-12-31"),"supported");
assert.equal(assessImportTaxDate("2024-02-29"),"supported");
assert.equal(currentBrazilCalendarDate(new Date("2027-01-01T02:59:59Z")),"2026-12-31");
assert.equal(currentBrazilCalendarDate(new Date("2027-01-01T03:00:00Z")),"2027-01-01");
const input={date:"2026-02-30",destinationUf:"SC",exchange:5.5,items:[{itemId:"I1",ncm:"32081020",origin:"México",quantity:1,fobUnit:1,weightKg:1,icms:17}]};
const blocked=executeOfficialSimulationV2(input);
assert.equal(blocked.status,"blocked");
assert.equal(blocked.summary,null);
assert.equal(blocked.calculation,null);
assert.ok(blocked.issues.some(issue=>issue.code==="invalid_date"));
const persistence=fs.readFileSync("app/api/simulations/route.ts","utf8");
assert.match(persistence,/assessImportTaxDate\(operationDate\)/);
assert.ok(persistence.indexOf('if (dateStatus !== "supported")') < persistence.indexOf('const requestId = body.requestId;'));
assert.match(persistence,/currentBrazilCalendarDate\(\)/);
const preflight=fs.readFileSync("app/api/item-preflight/route.ts","utf8");
assert.ok(preflight.indexOf('if (taxDateStatus !== "supported")') < preflight.indexOf('const federal = resolveFederalTaxes'));
const original=globalThis.fetch;
try {
 globalThis.fetch=async()=>{throw new Error("fixture offline")};
 const readiness=await getOperationalReadiness();
 assert.equal(readiness.commercialLaunch.status,"blocked");
 assert.ok(readiness.commercialLaunch.blockers.includes("tax_regime_2027_not_homologated"));
 assert.ok(readiness.commercialLaunch.blockers.includes("federal_december_review_partial"));
} finally { globalThis.fetch=original; }
console.log("Stage 97: real calendar, cross-route fiscal boundary and commercial release gate passed.");
