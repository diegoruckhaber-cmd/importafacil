/** Real Chromium navigation with isolated synthetic auth/billing/storage.
 * The local Next server executes the real calculation endpoint.
 * No production accounts, writes, credentials or payments are used.
 */
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";
const { chromium }=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const base="http://127.0.0.1:3000";
const browser=await chromium.launch({headless:true,args:["--no-sandbox"]});
const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
const page=await context.newPage();
const user={id:"fbca6c25-6e67-4783-a9a1-b4fbca8e4ef1",aud:"authenticated",role:"authenticated",email:"audit@example.invalid",email_confirmed_at:"2026-01-01T00:00:00Z",app_metadata:{provider:"email",providers:["email"]},user_metadata:{full_name:"Audit fixture"},created_at:"2026-01-01T00:00:00Z"};
const exp=Math.floor(Date.now()/1000)+3600;
const part=o=>Buffer.from(JSON.stringify(o)).toString("base64url");
const token=part({alg:"HS256",typ:"JWT"})+"."+part({sub:user.id,role:"authenticated",aud:"authenticated",exp,iat:exp-3600})+".synthetic";
const session={access_token:token,refresh_token:"synthetic-refresh",token_type:"bearer",expires_in:3600,expires_at:exp,user};
let plan="FREE", saved=[], attempts=[], ownerFilters=[], saveKeys=new Map(), simulatedFailure=true, historyFailure=false, latestCalculation=null, authCalls=0, recoverCalls=0, checkoutCalls=0, portalCalls=0, updateCalls=0, logoutCalls=0, profileFailure=false, profileReads=0, simulationReads=0, failedLogin=false, unknownRecovery=false;
const supportTrace="1fcda9c6-d74c-4731-9dd1-2b0ae9c0f114";
const json=(route,data,status=200,extra={})=>route.fulfill({status,contentType:"application/json",headers:{"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET,POST,OPTIONS,PATCH,PUT,DELETE",...extra},body:JSON.stringify(data)});
await context.route("**/*",async route=>{
 const u=new URL(route.request().url()), p=u.pathname,method=route.request().method();
 if(u.hostname==="fixture.invalid"){
  if(method==="OPTIONS")return json(route,{});
  if(p==="/auth/v1/token"){authCalls++;if(failedLogin){failedLogin=false;return json(route,{error_code:"invalid_credentials",code:"invalid_credentials",msg:"Invalid login credentials"},400);}return json(route,session);}
  if(p==="/auth/v1/user"){if(method==="PUT"){updateCalls++;assert.equal(route.request().postDataJSON().password,"RecoveryFixture123!");}return json(route,user);}
  if(p==="/auth/v1/recover"){recoverCalls++;if(unknownRecovery)return json(route,{error_code:"user_not_found",code:"user_not_found",msg:"User not found"},404);return json(route,{});}
  if(p==="/auth/v1/logout"){logoutCalls++;return route.fulfill({status:204,headers:{"access-control-allow-origin":"*"}});}
  if(p==="/rest/v1/profiles"){profileReads++;if(profileFailure)return json(route,{message:"Profile temporarily unavailable"},503);return json(route,{plan});}
  if(p==="/rest/v1/simulations"){
   simulationReads++;
   if(method==="HEAD")return route.fulfill({status:200,headers:{"access-control-allow-origin":"*","access-control-expose-headers":"content-range","content-range":"*/"+saved.filter(s=>s.server_execution!=null).length}});
   if(historyFailure)return json(route,{message:"History temporarily unavailable"},503);
   const id=u.searchParams.get("id");
   if(u.searchParams.has("user_id"))ownerFilters.push(u.searchParams.get("user_id"));
   return json(route,id?saved.find(s=>"eq."+s.id===id)??null:saved);
  }
  return json(route,{},404);
 }
 // Fail closed: no external network request from the browser, including Stripe.
 if(u.origin!==base)return route.abort();
 if(p==="/api/subscription")return json(route,{plan,status:plan==="PRO"?"active":"none",currentPeriodEnd:null});
 if(p==="/api/simulations"&&method==="GET"){
  assert.equal(route.request().headers().authorization,"Bearer "+token);
  simulationReads++;
  if(historyFailure)return json(route,{error:"History temporarily unavailable"},503,{"x-importafacil-trace-id":supportTrace});
  const offset=Number(u.searchParams.get("offset")||0), limit=Number(u.searchParams.get("limit")||50);
  return json(route,{simulations:saved.slice(offset,offset+limit),hasMore:saved.length>offset+limit,nextOffset:offset+limit,officialCount:offset===0?saved.filter(s=>s.server_execution!=null).length:null});
 }
 if(p==="/api/simulations"&&method==="POST"){
  const body=route.request().postDataJSON(); attempts.push(body.requestId);
  assert.equal(route.request().headers().authorization,"Bearer "+token);
  assert.ok(latestCalculation?.summary);
  if(!saveKeys.has(body.requestId)){
   const record={id:saved.length?"3f390e43-a4c1-4a93-9a2d-5d01666bbf39":"b9231fc4-0448-4db7-8d80-87b17f01d92c",name:body.name,input:body.input,result:latestCalculation,created_at:"2026-12-13T00:00:00Z",server_execution:{id:"fixture",source:"official_server"}};
   saved.push(record);saveKeys.set(body.requestId,record);
  }
  if(simulatedFailure){simulatedFailure=false;return route.abort();}
  const record=saveKeys.get(body.requestId);
  return json(route,{id:record.id,persistence:"saved",result:record.result});
 }
 if(p==="/api/checkout"){checkoutCalls++;return json(route,{url:base+"/fixture-checkout"});}
 if(p==="/api/billing-portal"){portalCalls++;return json(route,{url:base+"/fixture-portal"});}
 if(p==="/fixture-checkout"||p==="/fixture-portal")return route.fulfill({contentType:"text/html",body:"<h1>Isolated billing fixture</h1>"});
 if(p==="/api/simulation-v2"&&method==="POST"){
  const response=await route.fetch();latestCalculation=await response.json();return route.fulfill({response});
 }
 if(method!=="GET"&&method!=="HEAD")return json(route,{error:"Mutation disabled in browser audit"},403);
 return route.continue();
});
const visible=async locator=>{await locator.waitFor({state:"visible",timeout:20000});};
const click=async (name)=>page.getByRole("button",{name,exact:true}).click();
try{
 await page.goto(base+"/auth?mode=login");
 await visible(page.getByRole("heading",{name:"Entrar no ImportaFácil"}));
 await click("Esqueci minha senha");
 await page.getByLabel("E-mail",{exact:true}).fill(user.email);
 await click("Enviar link de recuperação");
 await visible(page.getByText(/Se existir uma conta para este e-mail/));
 assert.equal(recoverCalls,1);
 unknownRecovery=true;
 await page.getByLabel("E-mail",{exact:true}).fill("missing@example.invalid");
 await click("Enviar link de recuperação");
 await visible(page.getByText(/Se existir uma conta para este e-mail/));
 assert.equal(recoverCalls,2);unknownRecovery=false;
 await page.goto(base+"/auth?case=expired#error=access_denied&error_code=otp_expired&error_description=Expired%20link");
 await visible(page.getByText(/O link de recuperação é inválido ou expirou/));
 assert.equal(await page.getByRole("button",{name:"Atualizar senha",exact:true}).count(),0);
 await page.goto(base+"/auth?case=invalid#type=recovery");
 await visible(page.getByRole("heading",{name:"Recuperar acesso"}));
 assert.equal(updateCalls,0);
 // Synthetic recovery redirect consumed by the real Supabase client; the fixture server
 // validates all auth requests and never sends email, alters a real password or bills.
 await page.goto(base+"/auth?case=valid#access_token="+encodeURIComponent(token)+"&expires_in=3600&refresh_token=synthetic-refresh&token_type=bearer&type=recovery");
 await visible(page.getByRole("heading",{name:"Criar nova senha"}));
 await page.getByLabel("Nova senha",{exact:true}).fill("RecoveryFixture123!");
 await page.getByLabel("Confirmar nova senha",{exact:true}).fill("DifferentFixture123!");
 await click("Atualizar senha");
 await visible(page.getByText("As senhas digitadas não coincidem.",{exact:true}));
 assert.equal(updateCalls,0);
 await page.getByLabel("Confirmar nova senha",{exact:true}).fill("RecoveryFixture123!");
 await click("Atualizar senha");
 await visible(page.getByText("Senha atualizada com sucesso. Entre novamente com sua nova senha.",{exact:true}));
 assert.equal(updateCalls,1);assert.ok(logoutCalls>=1);
 await page.goto(base+"/auth?mode=login");
 await visible(page.getByRole("heading",{name:"Entrar no ImportaFácil"}));
 await page.getByLabel("E-mail",{exact:true}).fill(user.email);
 await page.getByLabel("Senha",{exact:true}).fill("WrongFixture123!");
 failedLogin=true;
 await click("Entrar");
 await visible(page.getByText("E-mail ou senha incorretos. Confira os dados e tente novamente.",{exact:true}));
 await page.goto(base+"/auth?mode=login");
 await page.getByLabel("E-mail",{exact:true}).fill(user.email);
 await page.getByLabel("Senha",{exact:true}).fill("FixtureOnly123!");
 await click("Entrar");
 await page.waitForURL("**/dashboard",{timeout:20000});
 await visible(page.getByRole("heading",{name:"Painel de simulações"}));
 assert.equal(authCalls,2);
 console.log("BROWSER PASS invalid login, privacy-preserving recovery request, expired/invalid callback, authenticated password update, mismatch and signout (mock auth)");
 await page.goto(base+"/simulacao-v2");
 await visible(page.getByRole("heading",{name:"Nova simulação de importação"}));
 const field=(name,tag)=>page.locator("label").filter({hasText:name}).locator(tag).first();
 await field("Nome do pré-estudo","input").fill("Auditoria E2E sintética");
 await page.locator('input[type="date"]').fill("2026-09-22");
 await field("Regime tributário da empresa","select").selectOption("lucro-real");
 await field("Modal","select").selectOption("air");
 await page.getByPlaceholder("Digite ao menos 2 números").fill("32081020");
 await page.getByPlaceholder("Ex.: China").fill("México");
 await field("Peso líquido kg","input").fill("150");
 await field("Peso líquido kg","input").blur();
 await click("Calcular importação");
 await visible(page.getByRole("button",{name:"Salvar no histórico",exact:true}));
 assert.ok(latestCalculation?.summary?.landedCostBrl>0);
 const downloadPromise=page.waitForEvent("download",{timeout:20000});
 await click("Baixar PDF personalizado");
 const file=await downloadPromise;
 const path=await file.path();
 const bytes=await readFile(path);
 assert.equal(bytes.subarray(0,4).toString(),"%PDF");
 assert.ok(bytes.length>3000);
 await click("Salvar no histórico");
 await visible(page.getByText("Não foi possível salvar esta simulação.",{exact:true}));
 await click("Salvar no histórico");
 await page.waitForURL("**/simulacao/"+saved[0].id,{timeout:20000});
 await visible(page.getByRole("heading",{name:"Auditoria E2E sintética"}));
 assert.equal(attempts.length,2);assert.equal(attempts[0],attempts[1]);assert.equal(saved.length,1);
 await visible(page.getByText("Custo econômico líquido",{exact:true}));
 console.log("BROWSER PASS real calculation, PDF download, retry key, saved detail (mock persistence)");
 const original=structuredClone(saved[0]);
 await page.getByRole("link",{name:"Duplicar e editar",exact:true}).click();
 await visible(page.getByText("Cópia editável carregada",{exact:true}));
 assert.equal(ownerFilters.at(-1),"eq."+user.id);
 assert.equal(await field("Nome do pré-estudo","input").inputValue(),original.name+" - cópia");
 assert.equal(await page.locator('input[type="date"]').inputValue(),original.input.date);
 assert.equal(await field("Regime tributário da empresa","select").inputValue(),original.input.companyTaxRegime);
 assert.equal(await field("Peso líquido kg","input").inputValue(),String(original.input.items[0].weightKg));
 assert.equal(await page.getByRole("button",{name:"Salvar no histórico",exact:true}).count(),0);
 assert.equal(saved.length,1);
 await click("Calcular importação");
 await visible(page.getByRole("button",{name:"Salvar no histórico",exact:true}));
 assert.equal(latestCalculation.summary.landedCostBrl,original.result.summary.landedCostBrl);
 await field("Quantidade","input").fill(String(original.input.items[0].quantity*2));
 await field("Quantidade","input").blur();
 assert.equal(await page.getByRole("button",{name:"Salvar no histórico",exact:true}).count(),0);
 await click("Calcular importação");
 await visible(page.getByRole("button",{name:"Salvar no histórico",exact:true}));
 assert.notEqual(latestCalculation.summary.landedCostBrl,original.result.summary.landedCostBrl);
 await click("Salvar no histórico");
 await page.waitForURL("**/simulacao/3f390e43-a4c1-4a93-9a2d-5d01666bbf39",{timeout:20000});
 assert.equal(saved.length,2);
 assert.notEqual(attempts[2],attempts[0]);
 assert.deepEqual(saved[0],original);
 assert.equal(saved[1].input.items[0].quantity,original.input.items[0].quantity*2);
 const copied=structuredClone(saved[1]);
 await page.goto(base+"/simulacao-v2?from=5d51a5fb-58f4-4d0d-b1dd-670f4c309a1c");
 await visible(page.getByRole("heading",{name:"Não foi possível duplicar a simulação."}));
 assert.equal(await page.getByRole("button",{name:"Salvar no histórico",exact:true}).count(),0);
 saved=saved.filter(record=>record.id===original.id);
 console.log("BROWSER PASS authenticated copy, unchanged recalculation, edited recalculation, new save ID, immutable original and unavailable source (mock persistence)");
 // A real FREE account can have three older snapshots and one official record.
 for(let i=1;i<=3;i++)saved.push({id:"legacy-"+i,name:"Legado "+i,input:{quantity:1},result:{total:100},created_at:"2026-08-09T00:00:00Z",server_execution:null});
 await page.goto(base+"/dashboard");
 await visible(page.getByText("Auditoria E2E sintética",{exact:true}));
 await visible(page.getByText("1/3",{exact:true}));
 await visible(page.getByText("Legado 3",{exact:true}));
 assert.equal(await page.getByText(/Você atingiu o limite de 3 simulações oficiais/).count(),0);
 historyFailure=true;
 await page.goto(base+"/dashboard");
 await visible(page.getByText("Histórico temporariamente indisponível.",{exact:true}));
 await visible(page.getByText(new RegExp(supportTrace)));
 historyFailure=false;
 await click("Tentar novamente");
 await visible(page.getByText("Auditoria E2E sintética",{exact:true}));
 saved.push(...[2,3].map(i=>({...saved[0],id:"official-"+i,name:"Oficial "+i})));
 await page.goto(base+"/dashboard");
 await visible(page.getByText("3/3",{exact:true}));
 await visible(page.getByText(/Você atingiu o limite de 3 simulações oficiais/));
 saved=saved.filter(s=>!s.id.startsWith("official-"));
 console.log("BROWSER PASS real-quota presentation with legacy records and recoverable history error (mock persistence)");
 const beforeFreeReads=simulationReads;
 await page.goto(base+"/comparar");
 await visible(page.getByText("RECURSO PRO",{exact:true}));
 await page.goto(base+"/relatorio?id="+saved[0].id);
 await visible(page.getByText("RECURSO PRO",{exact:true}));
 assert.equal(simulationReads,beforeFreeReads,"FREE screens queried simulations");
 await page.goto(base+"/upgrade");
 await click("Assinar PRO");
 await page.waitForURL("**/fixture-checkout");
 assert.equal(checkoutCalls,1);
 plan="unexpected"; await page.goto(base+"/comparar"); await visible(page.getByText("RECURSO PRO",{exact:true}));
 plan="PRO";
 saved.push(copied,{...copied,id:"no-net",name:"Créditos a validar",result:{...copied.result,summary:{...copied.result.summary,economicNetCostBrl:null,recoverableTaxCreditsBrl:null}}},{...copied,id:"blocked",name:"Bloqueado - não comparar",result:{...copied.result,status:"blocked"}},{...copied,id:"unofficial",name:"Origem não oficial",server_execution:null},...([1,2].map(i=>({...copied,id:"extra-"+i,name:"Cenário adicional "+i}))));
 profileFailure=true;
 await page.goto(base+"/comparar");await visible(page.getByRole("heading",{name:"Comparador indisponível"}));
 profileFailure=false; await click("Tentar novamente");
 await visible(page.getByRole("heading",{name:"Comparar cenários"}));
 assert.equal(ownerFilters.at(-1),"eq."+user.id);
 const compareTable=page.getByRole("table");
 await visible(compareTable);
 await visible(compareTable.getByText("Desembolso bruto",{exact:true}));
 await visible(compareTable.getByText("Custo econômico líquido",{exact:true}));
 await visible(compareTable.getByText("Créditos recuperáveis",{exact:true}));
 assert.equal(await page.getByText("Bloqueado - não comparar",{exact:true}).count(),0);
 assert.equal(await page.getByText("Origem não oficial",{exact:true}).count(),0);
 assert.equal(await page.getByText("Legado 3",{exact:true}).count(),0);
 assert.equal(await page.getByRole("checkbox").count(),5);
 await visible(page.getByText("Menor desembolso bruto: "+original.name,{exact:true}));
 await visible(page.getByText(/Menor custo econômico líquido:/));
 assert.equal(await page.getByRole("button",{name:"Carregar mais cenários",exact:true}).count(),0);
 await page.getByRole("checkbox",{name:/Créditos a validar/}).check();
 await visible(page.getByText(/O menor custo econômico líquido não pode ser determinado/));
 await visible(compareTable.getByRole("row").filter({hasText:"Custo econômico líquido"}).getByText("A validar",{exact:true}));
 await page.getByRole("checkbox",{name:/Cenário adicional 1/}).check();
 assert.equal(!(await page.getByRole("checkbox",{name:/Cenário adicional 2/}).isEnabled()),true);
 await page.getByRole("checkbox",{name:/Créditos a validar/}).uncheck();
 await page.getByRole("checkbox",{name:/Cenário adicional 1/}).uncheck();
 await page.getByRole("checkbox",{name:/cópia/}).uncheck();
 await visible(page.getByText(/Selecione pelo menos dois cenários/));
 assert.equal(await compareTable.count(),0);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+5),true,"comparator mobile layout overflows");
 historyFailure=true;
 await page.goto(base+"/comparar");await visible(page.getByRole("heading",{name:"Comparador indisponível"}));
 historyFailure=false;await click("Tentar novamente");await visible(page.getByRole("heading",{name:"Comparar cenários"}));
 console.log("BROWSER PASS PRO comparison of real server calculations, gross/net, unavailable credits, exclusion of legacy/blocked/unverified records, selection caps, fail-closed plan and retry (mock auth/billing/storage)");
 await page.goto(base+"/upgrade");
 await visible(page.getByRole("heading",{name:"Seu PRO está ativo."}));
 await click("Gerenciar assinatura e cobrança");
 await page.waitForURL("**/fixture-portal");
 assert.equal(portalCalls,1);
 profileFailure=true;await page.goto(base+"/relatorio?id="+saved[0].id);await visible(page.getByRole("heading",{name:"Relatório indisponível"}));profileFailure=false;await click("Tentar novamente");
 await visible(page.getByRole("button",{name:"Baixar PDF personalizado"}));
 console.log("BROWSER PASS FREE/PRO presentation, checkout/portal navigation (mock billing)");
 await page.goto(base+"/simulacao-v2");
 await visible(page.getByRole("heading",{name:"Nova simulação de importação"}));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+5),"mobile layout overflows");
 await page.screenshot({path:"/tmp/importafacil-browser-mobile.png",fullPage:true});
 console.log("BROWSER PASS mobile 390px viewport");
 // Automotive form: missing evidence blocks costs, then the real server calculates.
 await page.locator('input[type="date"]').fill("2026-12-21");
 await field("Regime tributário da empresa","select").selectOption("lucro-presumido");
 await page.getByPlaceholder("Digite ao menos 2 números").fill("87032310");
 await page.getByPlaceholder("Ex.: China").fill("Alemanha");
 await field("Quantidade","input").fill("2");
 await field("Quantidade","input").blur();
 await field("Peso líquido kg","input").fill("3000");
 await field("Peso líquido kg","input").blur();
 const auto=page.locator('[data-treatment-field="ITEM-001-ipi"]');
 await visible(auto.getByText("IPI automotivo · TIPI 2026"));
 await auto.locator("select").first().selectOption("001");
 const selectAuto=(name)=>auto.locator("label").filter({hasText:name}).locator("select");
 await selectAuto("Propulsão").selectOption("gasoline");
 await selectAuto("Eficiência energética").selectOption("neither");
 await auto.getByPlaceholder("kW").fill("120");
 await selectAuto("Segurança veicular").selectOption("no");
 await selectAuto("Reciclabilidade").selectOption("neither");
 await page.locator("#advanced-ITEM-001 summary").click();
 await field("EX do II","input").fill("000");
 const pendingResponse=page.waitForResponse(r=>r.url().endsWith("/api/simulation-v2")&&r.request().method()==="POST");
 await click("Calcular importação");
 const pendingVehicle=await (await pendingResponse).json();
 assert.equal(pendingVehicle.summary,null,"documentation must be explicitly confirmed");
 await selectAuto("Enquadramento documental confirmado?").selectOption("yes");
 const vehicleResponse=page.waitForResponse(r=>r.url().endsWith("/api/simulation-v2")&&r.request().method()==="POST");
 await click("Calcular importação");
 const calculatedVehicle=await (await vehicleResponse).json();
 assert.equal(calculatedVehicle.items[0].federal.ipiRate,17.78);
 assert.equal(calculatedVehicle.items[0].federal.pisImportRate,2.62);
 assert.equal(calculatedVehicle.items[0].federal.cofinsImportRate,12.57);
 assert.ok(calculatedVehicle.summary,JSON.stringify(calculatedVehicle.issues));
 await visible(page.getByRole("button",{name:"Salvar no histórico",exact:true}));
 const mobileWidth=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth,overflow:Array.from(document.querySelectorAll("body *")).filter(el=>!el.closest(".resultTableWrap") && el.getBoundingClientRect().right>innerWidth+5).slice(0,12).map(el=>({tag:el.tagName,cls:el.className,right:el.getBoundingClientRect().right,width:el.getBoundingClientRect().width}))}));
 assert.ok(mobileWidth.document<=mobileWidth.viewport+5,"automotive mobile form overflows: "+JSON.stringify(mobileWidth));
 await auto.getByPlaceholder("kW").fill("130");
 assert.equal(await selectAuto("Enquadramento documental confirmado?").inputValue(),"","technical changes invalidate confirmation");
 console.log("BROWSER PASS automotive IPI form, documented criteria, actual server calculation and reconfirmation");
 // 2027: separate preview is not an official consolidated simulation.
 await page.locator('input[type="date"]').fill("2027-01-15");
 await visible(page.getByRole("heading",{name:"Prévia da reforma tributária 2027"}));
 await page.getByLabel("Data de liberação prevista",{exact:true}).fill("2027-01-18");
 await page.getByLabel("NCM do item",{exact:true}).fill("32081020");
 await click("Calcular prévia CBS e IBS");
 await visible(page.getByText("Prévia não calculada",{exact:true}));
 assert.equal(await page.locator("[data-reform-total]").count(),0);
 const componentValues={"Valor aduaneiro":"100000","Imposto de Importação (II)":"14000","Imposto Seletivo (IS)":"0","Taxa Siscomex":"200","AFRMM":"800","Cide-Combustíveis":"0","Direitos antidumping":"0","Direitos compensatórios":"0","Medidas de salvaguarda":"0","Outros tributos, taxas e direitos incidentes":"0"};
 for(const [label,value] of Object.entries(componentValues)) await page.getByLabel(label,{exact:true}).fill(value);
 await page.getByLabel("Confirmar tributação integral",{exact:true}).check();
 await click("Calcular prévia CBS e IBS");
 await visible(page.locator("[data-reform-total]"));
 assert.equal((await page.locator("[data-reform-total]").innerText()).replace(/\s/g,""),"R$12.075,00");
 assert.equal(await page.getByRole("button",{name:"Calcular importação",exact:true}).count(),0);
 assert.equal(await page.getByRole("button",{name:"Salvar no histórico",exact:true}).count(),0);
 assert.equal(await page.getByRole("button",{name:"Baixar PDF personalizado",exact:true}).count(),0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+5),"2027 preview mobile layout overflows");
 await page.screenshot({path:"/tmp/importafacil-browser-reforma-2027.png",fullPage:true});
 await page.getByLabel("Valor aduaneiro",{exact:true}).fill("120000");
 assert.equal(await page.locator("[data-reform-total]").count(),0,"edited values must clear preview");
 await page.getByLabel("Data prevista de registro DI/Duimp",{exact:true}).fill("2028-01-01");
 await visible(page.getByText(/Este exercício não está contemplado pela prévia/));
 assert.equal(await page.getByRole("button",{name:"Calcular prévia CBS e IBS",exact:true}).count(),0);
 await page.getByLabel("Data prevista de registro DI/Duimp",{exact:true}).fill("2026-12-31");
 await visible(page.getByRole("button",{name:"Calcular importação",exact:true}));
 assert.equal(await page.getByRole("heading",{name:"Prévia da reforma tributária 2027"}).count(),0);
 console.log("BROWSER PASS 2027 preview: explicit inputs, real arithmetic, mobile, no official save/PDF, reset and 2026 return");
 // Stage 112: separate transition mode, no official costs or save actions.
 await click("Analisar transição 2026–2027");
 await visible(page.getByRole("heading",{name:"Transição tributária 2026–2027"}));
 await page.getByLabel("Registro da importação",{exact:true}).fill("2026-12-31");
 await page.getByLabel("Liberação aduaneira",{exact:true}).fill("2027-01-01");
 await page.getByLabel("Faturamento / fornecimento",{exact:true}).selectOption("regular_confirmed");
 await page.getByLabel("Data efetiva do fornecimento",{exact:true}).fill("2027-01-02");
 await page.getByLabel("Data da nota fiscal",{exact:true}).fill("2027-01-02");
 await click("Analisar datas da operação");
 await visible(page.getByText("Prévia não concluída",{exact:true}));
 await page.getByLabel("Confirmar operação ordinária",{exact:true}).check();
 await click("Analisar datas da operação");
 await visible(page.locator('[data-transition-status="cross_year_nonduplication"]'));
 await visible(page.getByRole("heading",{name:"Fornecimento em 2027"}));
 assert.equal(await page.getByRole("button",{name:"Calcular importação",exact:true}).count(),0);
 assert.equal(await page.getByRole("button",{name:"Salvar no histórico",exact:true}).count(),0);
 assert.equal(await page.getByRole("button",{name:"Baixar PDF personalizado",exact:true}).count(),0);
 await click("Créditos anteriores");
 await page.getByLabel("Saldo de crédito PIS (R$)",{exact:true}).fill("100");
 await page.getByLabel("Saldo de crédito Cofins (R$)",{exact:true}).fill("300");
 await page.getByLabel("Confirmar saldos anteriores",{exact:true}).check();
 await click("Conferir saldos anteriores");
 assert.equal((await page.locator("[data-transition-legacy-total]").innerText()).replace(/\s/g,""),"R$400,00");
 await click("Estoque importado");
 await page.getByLabel("Hipótese aplicável",{exact:true}).selectOption("cumulative_resale");
 await page.getByLabel("Data de apropriação prevista",{exact:true}).fill("2027-06-30");
 await page.getByLabel("PIS-Importação pago (R$)",{exact:true}).fill("2100");
 await page.getByLabel("Cofins-Importação paga total (R$)",{exact:true}).fill("10250");
 await page.getByLabel("Adicional de Cofins incluído no total (R$)",{exact:true}).fill("600");
 await page.getByLabel("Confirmar critérios do estoque",{exact:true}).check();
 await click("Estimar crédito de estoque");
 assert.equal((await page.locator("[data-transition-stock-total]").innerText()).replace(/\s/g,""),"R$11.750,00");
 await visible(page.getByText("07/2027",{exact:true}));await visible(page.getByText("06/2028",{exact:true}));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+5),"transition mobile layout overflows");
 await page.screenshot({path:"/tmp/importafacil-browser-transition.png",fullPage:true});
 await page.getByLabel("PIS-Importação pago (R$)",{exact:true}).fill("2000");
 assert.equal(await page.locator("[data-transition-stock-total]").count(),0);
 assert.equal(await page.getByLabel("Confirmar critérios do estoque",{exact:true}).isChecked(),false);
 await click("Voltar à simulação");
 await visible(page.getByRole("button",{name:"Calcular importação",exact:true}));
 console.log("BROWSER PASS transition date classification, independent credits, stock installment preview, invalidation, mobile and safe return");
 // Check the real deployed public health only; no mutation or auth test on production.
 const health=await fetch("https://importafacil-gamma.vercel.app/api/health/database",{signal:AbortSignal.timeout(15000)});
 assert.equal(health.status,200);assert.equal((await health.json()).ok,true);
 console.log("PRODUCTION PASS database readiness");
}catch(error){console.error("AUDIT PAGE",await page.locator("body").innerText().catch(()=> "Unavailable"));throw error;}finally{await browser.close();}


