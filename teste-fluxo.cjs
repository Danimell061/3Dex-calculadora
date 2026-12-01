(async function(){
const {chromium}=require(process.env.PLAYWRIGHT_PATH || "playwright");
const {spawn}=require("node:child_process"),assert=require("node:assert/strict");
const {once}=require("node:events");
const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
const temp=fs.mkdtempSync(path.join(os.tmpdir(),"3dex-teste-"));
const server=spawn("python",["-u","-c",`import servidor as s,sys,json;from pathlib import Path
s.DATA=Path(sys.argv[1])
with s.connect() as db:
 db.execute("create table central(rev integer,content text)")
 db.execute("insert into central values(0,?)",(json.dumps({k:[] for k in s.KEYS}),))
with s.ThreadingHTTPServer(("127.0.0.1",0),s.Central) as http:
 s.PORT=http.server_port
 print(s.PORT,flush=True)
 http.serve_forever()`,temp],{windowsHide:true});
let browser;
try{
const [port]=await once(server.stdout,"data");
browser=await chromium.launch({channel:"msedge",headless:true});
const page=await browser.newPage();page.setDefaultTimeout(5000);
await page.goto("http://127.0.0.1:"+port.toString().trim());
async function preencher(id,values){for(const [name,v] of Object.entries(values))await page.locator(`#${id} [name=${name}]`).fill(String(v))}
async function click(text){try{await page.waitForFunction(()=>!ocupado);await page.getByRole("button",{name:text,exact:true}).click();await page.waitForFunction(()=>!ocupado)}catch(e){console.error(await page.locator("body").innerText());throw e}}
await click("Abrir cadastros");
await preencher("materiais",{nome:"PLA teste",preco:100});await click("Cadastrar filamento");
await preencher("maquinas",{nome:"Teste",watts:100,kwh:1,valor:1000,vida:1000});await click("Cadastrar impressora");
await click("Calculadora");await preencher("pecas",{nome:"Exemplo",gramas:681.9,horasImpressao:1,minutosImpressao:0,margem:70});
await preencher("pecas",{gramas:670.9});
await preencher("pecas",{pecasMesa:2,embalagem:1});
assert.match(await page.locator(".resumo-linha").innerText(),/35,10/);
assert.match(await page.locator("#simulacao .row").filter({hasText:"Custo total de 2 peças"}).innerText(),/70,19/);
await preencher("pecas",{gramas:200,suportes:20});
assert.match(await page.locator("#precoCalculado").innerText(),/89,62/);
assert.match(await page.locator("#precoSugerido").innerText(),/53,80/);
assert.match(await page.locator("#simulacao").innerText(),/Margem de 50%, valor por peça R\$\s*26,90/);
assert.match(await page.locator("#simulacao .row").filter({hasText:"Filamento da peça"}).innerText(),/10,00/);
assert.match(await page.locator("#simulacao .row").filter({hasText:"Suportes e purga"}).innerText(),/1,00/);
await preencher("pecas",{gramas:670.9,suportes:0,pecasMesa:1,embalagem:0});
const alturas=await page.locator(".campos-impressao input").evaluateAll(inputs=>inputs.map(input=>input.getBoundingClientRect().bottom));
assert.equal(alturas.length,5);
assert.equal(new Set(alturas).size,1);
await preencher("pecas",{horasImpressao:2,minutosImpressao:30});
assert.match(await page.locator("#simulacao").innerText(),/150 min/);
assert.match(await page.locator("#simulacao .row").filter({hasText:"Uso e manutenção"}).innerText(),/2,50/);
await preencher("pecas",{horasImpressao:1,minutosImpressao:0});
const calculado=page.locator("#precoCalculado"),sugestao=page.locator("#precoSugerido");
const perfil=chave=>page.locator('[data-perfil="'+chave+'"]');
assert.match(await calculado.innerText(),/243,45/);
assert.match(await sugestao.innerText(),/142,90/);
await perfil("pagamento").selectOption("Pix");
assert.match(await calculado.innerText(),/227,30/);
assert.match(await sugestao.innerText(),/136,90/);
await page.locator("#canalResumo").selectOption("Shopee");
assert.match(await calculado.innerText(),/588,69/);
const escenarios=await page.evaluate(()=>{
  const calcular=(canal,total,q=1,perfil={})=>{
    const {taxa,frete}=descontos(referenciaCanal(canal,perfil),total,q);
    return [Number(taxa.toFixed(2)),Number(frete.toFixed(2))];
  };
  return [
    calcular("Venda direta",100),calcular("Venda direta",100,1,{pagamento:"Crédito"}),
    calcular("Venda direta",100,2,{pagamento:"Pix",pix:0.5,entrega:"Loja",envio:15}),
    calcular("Mercado Livre",100),calcular("Mercado Livre",100,1,{anuncio:"Premium",categoria:"Livros e Revistas"}),
    calcular("Mercado Livre",8),calcular("Mercado Livre",200,2),
    calcular("Shopee",79.99),calcular("Shopee",80),calcular("Shopee",100),calcular("Shopee",200),
    calcular("Shopee",200,2,{conta:"CPF acima de 450",campanha:2.5}),
    calcular("TikTok Shop",49.99),calcular("TikTok Shop",50),calcular("TikTok Shop",100),
    calcular("TikTok Shop",2000,2,{vendedor:"Isento (60 dias)",envio:10})
  ];
});
assert.deepEqual(escenarios,[[1.99,0],[2.99,0],[0.5,15],[14,14.95],[15,14.95],[1.12,4],[28,29.9],
  [20.5,0],[27.2,0],[34,0],[54,0],[79,0],[9,3],[9,3],[12,6],[12,110]]);
console.log("OK: modalidades por canal, limites por unidade, frete por pedido e teto de envio.");
assert.deepEqual(await page.evaluate(()=>descontos(referenciaCanal("TikTok Shop"),50,1,10)),{taxa:8.4,frete:3});
await page.locator("#canalResumo").selectOption("Mercado Livre");
await perfil("peso").fill("");
await page.locator("#canalResumo").selectOption("TikTok Shop");
assert.match(await calculado.innerText(),/[0-9],[0-9]{2}/);
await page.locator("#canalResumo").selectOption("Venda direta");
await click("Cadastros");
await preencher("regras",{percentual:10,fixa:2});await click("Salvar regra");
await click("Calculadora");await preencher("pecas",{nome:"Teste de taxas",gramas:100,horasImpressao:1,minutosImpressao:0,embalagem:1,margem:20});
assert.match(await calculado.innerText(),/20,15/);assert.match(await sugestao.innerText(),/35,90/);
await preencher("pecas",{margem:90});assert.match(await page.locator("#simulacao").innerText(),/atingem ou superam 100%/);
assert.match(await sugestao.innerText(),/35,90/);
await click("Calculadora");await preencher("pecas",{nome:"Suporte",gramas:100,horasImpressao:1,minutosImpressao:0,embalagem:1,margem:20});await click("Salvar ficha da peça");
await page.getByText("Ficha da peça salva.").waitFor();
await click("Orçamentos");await preencher("orcamentos",{cliente:"Teste"});await click("Salvar orçamento");await click("Aprovar");await click("Lançar venda");await click("Registrar venda");await page.getByText("Venda registrada.").waitFor();
await click("Resultados");await preencher("despesas",{nome:"Ajuste",valor:1});await click("Registrar despesa");await page.getByText("Cadastro salvo.").waitFor();await page.reload();await click("Resultados");
assert.match(await page.locator(".amount").innerText(),/3,03/);
console.log("OK: venda de R$ 20,15; custo R$ 12,10; taxas R$ 4,02; despesa R$ 1; resultado R$ 3,03.");
await click("Cadastros");
const rolo=page.getByRole("row").filter({hasText:"PLA teste"});
await rolo.getByRole("button",{name:"Editar",exact:true}).click();
await preencher("materiais",{preco:120});
await click("Salvar alterações");
assert.match(await rolo.innerText(),/120,00/);
await rolo.getByRole("button",{name:"Excluir",exact:true}).click();
assert.match(await page.locator("#notice").innerText(),/em uso/);
await click("Peças"); await click("Editar");
assert.equal(await page.locator('[name=horasImpressao]').inputValue(),"1");
assert.equal(await page.locator('[name=minutosImpressao]').inputValue(),"0");
await preencher("pecas",{nome:"Suporte revisado"}); await click("Salvar alterações");
assert.match(await page.getByRole("row").last().innerText(),/14,10/);
await click("Resultados");
assert.match(await page.locator(".amount").innerText(),/3,03/);
await click("Editar"); await preencher("despesas",{valor:2}); await click("Salvar alterações");
assert.match(await page.locator(".amount").innerText(),/2,03/);
page.once("dialog",d=>d.accept());await click("Excluir");
assert.match(await page.locator(".amount").innerText(),/4,03/);
await page.setViewportSize({width:390,height:844});await click("Peças");await click("Reutilizar");
await page.locator("#canalResumo").selectOption("Shopee");
assert.match(await page.locator("#simulacao").innerText(),/Estimativa STL Seller/);
assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
console.log("OK: edição persistida, proteção dos vínculos, custo histórico, exclusão e calculadora móvel.");
await page.locator("#canalResumo").selectOption("Mercado Livre");
await perfil("anuncio").selectOption("Premium");
await perfil("peso").fill("0.5");
await click("Salvar ficha da peça");
await page.getByText("Ficha da peça salva.").waitFor();
await page.reload();await click("Peças");
await page.getByRole("button",{name:"Reutilizar",exact:true}).first().click();
assert.equal(await page.locator("#canalResumo").inputValue(),"Mercado Livre");
assert.equal(await perfil("anuncio").inputValue(),"Premium");
await click("Vendas");
await page.locator("#vendas select[name=canal]").selectOption("Mercado Livre");
await preencher("vendas",{quantidade:2,bruto:200});
assert.equal(await page.locator("#vendas input[name=taxa]").inputValue(),"38.00");
assert.equal(await page.locator("#vendas input[name=frete]").inputValue(),"32.30");
console.log("OK: preferências salvas e tarifas de duas unidades do Mercado Livre na venda.");
}finally{if(browser)await browser.close();server.kill();await once(server,"exit");fs.rmSync(temp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
