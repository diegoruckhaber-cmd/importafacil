import assert from "node:assert/strict";
import fs from "node:fs";
import { savedMoneyLabel, savedRateLabel, savedFiniteNumber, savedGrossLabel } from "../lib/saved-value-format.ts";
for(const value of [undefined,null,""," ",NaN,Infinity,false,{},[],"unknown"]){
 assert.equal(savedFiniteNumber(value),null);
 assert.equal(savedMoneyLabel(value),"A validar");
 assert.equal(savedRateLabel(value),"-");
}
assert.equal(savedFiniteNumber("0"),0);
assert.equal(savedRateLabel(0),"0%");
assert.match(savedMoneyLabel(0),/0,00/);
assert.equal(savedRateLabel(0.035),"0,035%");
assert.equal(savedGrossLabel({grossDisbursementBrl:0,landedCostBrl:1234}),savedMoneyLabel(0));
assert.equal(savedGrossLabel({landedCostBrl:1234}),savedMoneyLabel(1234));
assert.equal(savedGrossLabel({}),"A validar");
const page=fs.readFileSync("app/simulacao/[id]/page.tsx","utf8");
assert.match(page,/\.eq\("user_id",user.id\)/);
assert.match(page,/Promise.race\(\[supabase.auth.getUser\(\),authDeadline\]\)/);
assert.match(page,/abortSignal\(controller.signal\)/);
assert.match(page,/finally\{clearTimeout/);
assert.match(page,/Custo econômico líquido/);
assert.match(page,/Créditos recuperáveis/);
assert.match(page,/Lucro estimado \(snapshot original\)/);
assert.doesNotMatch(page,/br\(Number\(/);
console.log("Stage 100: saved record financial presentation and bounded retrieval contract passed.");
