import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { calculateUnifiedImportSimulation } from "../lib/unified-import-simulation.ts";

const result = calculateUnifiedImportSimulation({
  date: "2026-09-10",
  exchange: 5,
  freight: 1000,
  insurance: 100,
  storage: 1000,
  otherBrl: 0,
  transportMode: "maritime_long_course",
  declarationType: "di",
  additions: 2,
  items: [
    {
      itemId: "ITEM-A",
      name: "Produto A",
      ncm: "40112090",
      origin: "México",
      quantity: 100,
      weightKg: 500,
      volumeM3: 1,
      fobUnit: 10,
      icms: 17,
      ttd: "none",
      destination: "commercial_resale",
      // Deliberately ignored extra legacy/manual fields: the unified engine resolves federal rates itself.
      iiRate: 99,
      ipiRate: 99,
    },
    {
      itemId: "ITEM-B",
      name: "Produto B",
      ncm: "40112090",
      origin: "México",
      quantity: 100,
      weightKg: 1000,
      volumeM3: 2,
      fobUnit: 20,
      icms: 17,
      ttd: "none",
      destination: "commercial_resale",
    },
  ],
});

assert.equal(result.engine, "unified-multi-item-v1");
assert.equal(result.items.length, 2);
assert.equal(result.operation.itemCount, 2);
assert.equal(result.calculation.items.length, 2);
assert.ok(Math.abs(result.calculation.totalCustomsValue - 20500) < 0.01, "frete e seguro devem entrar no valor aduaneiro e ser rateados por valor do item");
assert.ok(Math.abs(result.calculation.totalAllocatedExpenses - (5000 + 500 + 1000 + 400 + 192.79)) < 0.01, "despesas compartilhadas devem ser rateadas integralmente entre os itens");
assert.equal(result.operation.importCharges.siscomexBrl, 192.79);
assert.equal(result.items[0].federal.ii.automatic, true);
assert.equal(result.items[0].federal.ipi.automatic, true);
assert.equal(result.items[0].federal.pisImport.automatic, true);
assert.equal(result.items[0].federal.cofinsImport.automatic, true);
assert.notEqual(result.items[0].federal.ii.rate, 99, "alíquota manual legada de II não pode substituir a resolução automática");
assert.notEqual(result.items[0].federal.ipi.rate, 99, "alíquota manual legada de IPI não pode substituir a resolução automática");
assert.equal(result.calculation.totalLandedCostIncludingDefense >= result.calculation.totalLandedCostAfterBenefit, true);

const rootPage = fs.readFileSync(path.join(process.cwd(), "app", "page.tsx"), "utf8");
const operationPage = fs.readFileSync(path.join(process.cwd(), "app", "sc-operation", "page.tsx"), "utf8");
const dashboardPage = fs.readFileSync(path.join(process.cwd(), "app", "dashboard", "page.tsx"), "utf8");
const v2Page = fs.readFileSync(path.join(process.cwd(), "app", "simulacao-v2", "page.tsx"), "utf8");

assert.ok(rootPage.includes('href="/simulacao-v2"'), "a home deve direcionar para a Simulation V2 canônica");
assert.ok(operationPage.includes('redirect("/simulacao-v2?from=sc-operation")'), "a tela técnica legada deve redirecionar para a Simulation V2 canônica");
assert.ok(dashboardPage.includes('href="/simulacao-v2"'), "Nova simulação do dashboard deve abrir a Simulation V2 canônica");
assert.ok(v2Page.includes('fetch("/api/simulation-v2"'), "a Simulation V2 deve usar seu contrato de orquestração canônico");
assert.equal(operationPage.includes("calculateSCMultiItemFinalCost"), false, "a rota legada não deve calcular tributos localmente");
assert.equal(operationPage.includes("resolveSCBenefit"), false, "a rota legada não deve resolver benefício fiscal localmente");
assert.equal(operationPage.includes("iiRate"), false, "a rota legada não deve expor alíquota federal manual");
assert.equal(operationPage.includes("ipiRate"), false, "a rota legada não deve expor alíquota federal manual");
assert.equal(v2Page.includes("iiRate"), false, "a Simulation V2 não deve expor alíquota federal manual");
assert.equal(v2Page.includes("ipiRate"), false, "a Simulation V2 não deve expor alíquota federal manual");

console.log("unified automatic multi-item simulation: OK");
