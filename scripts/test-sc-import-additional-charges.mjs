import assert from "node:assert/strict";
import { resolveSCImportAdditionalCharges } from "../lib/sc-import-additional-charges.ts";

const longCourse = resolveSCImportAdditionalCharges({ date: "2026-09-22", freightBrl: 6600, transportMode: "maritime_long_course", declarationType: "di", additions: 1 });
assert.equal(longCourse.afrmmRate, 0.08);
assert.equal(longCourse.afrmmBrl, 528);
assert.equal(longCourse.siscomexBrl, 154.23);

const air = resolveSCImportAdditionalCharges({ date: "2026-09-22", freightBrl: 6600, transportMode: "air", declarationType: "di", additions: 1 });
assert.equal(air.afrmmBrl, 0);
assert.equal(air.siscomexBrl, 154.23);

const duimp = resolveSCImportAdditionalCharges({ date: "2026-09-22", freightBrl: 6600, transportMode: "maritime_long_course", declarationType: "duimp", additions: 1 });
assert.equal(duimp.afrmmBrl, 528);
assert.equal(duimp.siscomexBrl, 154.23);

console.log("SC import additional charges: OK");
