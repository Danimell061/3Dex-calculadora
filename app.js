"use strict";
const $ = id => document.getElementById(id);
const dinheiro = v => v == null ? "Inviável" : v.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const esc = v => String(v ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const hoje = () => new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);
const canais = ["Venda direta","Mercado Livre","Shopee","TikTok Shop"];
let perfis = {};
const secoes = {
  Calculadora:"Calcule o custo de uma unidade e simule o preço de venda por canal.",
  Cadastros:"Configure os insumos, as impressoras e as condições comerciais que você utiliza.",
  Peças:"Consulte as fichas de custo salvas e reutilize uma peça na calculadora.",
  Orçamentos:"Monte propostas a partir das fichas de custo e acompanhe a aprovação.",
  Vendas:"Registre os valores da venda e confira o resultado após as despesas.",
  Resultados:"Acompanhe as vendas do mês, as taxas e as despesas gerais."
};
let canalResumo = canais[0];
let dados, rev, pagina="Calculadora", ocupado=false, modelo={}, origem="", periodo=hoje().slice(0,7), edicao=null;
const nota = s => $("notice").textContent=s;
const group = (...itens)=>`<div class="fields">${itens.join("")}</div>`;
const card = (titulo,conteudo)=>`<section class="card"><h2>${esc(titulo)}</h2>${conteudo}</section>`;
const btn = (titulo)=>`<button class="go" type="submit">${esc(titulo)}</button>`;
const form = (id,html)=>`<form id="${id}">${html}</form>`;
const campo = (nome,rotulo,valor="",tipo="number",min=0,max="")=>`<label>${esc(rotulo)}<input name="${esc(nome)}" type="${tipo}" value="${esc(valor)}" required ${tipo==="number"?`min="${min}" step="any" ${max!==""?`max="${max}"`:""}`:""}></label>`;
const opcao = (v,t,sel)=>`<option value="${esc(v)}" ${v===sel?"selected":""}>${esc(t)}</option>`;
const escolha = (n,label,lista,sel)=>`<label>${esc(label)}<select required name="${n}">${lista.map(([v,t])=>opcao(v,t,sel)).join("")}</select></label>`;
const registros = (n,l,lista,v)=>escolha(n,l,lista.map(x=>[x.id,x.nome]),v);
const tabela = (cols,rows)=>rows.length?`<div class="scroll"><table><thead><tr>${cols.map(c=>`<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(x=>`<td>${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`:'<p class="empty">Nenhum registro.</p>';
const linha = (t,v)=>`<div class="row"><span>${esc(t)}</span><strong>${dinheiro(v)}</strong></div>`;
const acao = (t,fn,id="")=>`<button type="button" class="sub" data-acao="${fn}" data-id="${esc(id)}">${esc(t)}</button>`;
const val = f=>Object.fromEntries([...f.elements].filter(e=>e.name).map(e=>[e.name,e.type==="number"?e.valueAsNumber:e.value.trim()]));
const porId=(lista,id)=>dados[lista].find(x=>x.id===id);
function regraAtual(canal,data){
  return dados.regras.filter(r=>r.canal===canal && r.inicio<=data).sort((a,b)=>b.inicio.localeCompare(a.inicio))[0];
}
function regraDeVenda(canal,data,opcoes={}){
  const v=opcoes?.[canal]??{};
  const manual=regraAtual(canal,data);
  if(manual && v.fonte!=="Referência STL Seller")return manual;
  return referenciaCanal(canal,v);
}
function painelTaxas(){
  const canal=canalResumo, manual=regraAtual(canal,hoje());
  const p={...perfilPadrao(),...perfis[canal]};
  const selecionar=(nome,label,lista,atual=p[nome])=>'<label>'+esc(label)+'<select data-perfil="'+nome+'">'+lista.map(v=>opcao(String(v),String(v),String(atual))).join("")+'</select></label>';
  const numero=(nome,label,max="",min=0)=>'<label>'+esc(label)+'<input data-perfil="'+nome+'" type="number" required step="any" min="'+min+'" '+(max?'max="'+max+'"':'')+' value="'+esc(p[nome])+'"></label>';
  let campos='<label>Canal de venda<select id="canalResumo">'+canais.map(c=>opcao(c,c,canal)).join("")+'</select></label>';
  let detalhe="As condições cadastradas para sua conta têm prioridade.";
  if(manual)campos+=selecionar("fonte","Regra aplicada",["Meu cadastro","Referência STL Seller"],p.fonte??"Meu cadastro");
  if(!manual||p.fonte==="Referência STL Seller"){
    if(canal==="Venda direta"){
      detalhe="Débito de 1,99% e crédito de 2,99%. Para Pix e outras formas de pagamento, informe a taxa da sua conta.";
      campos+=selecionar("pagamento","Forma de pagamento",["Débito","Crédito","Pix","Outra"]);
      if(["Pix","Outra"].includes(p.pagamento))campos+=numero(p.pagamento==="Pix"?"pix":"outra","Taxa de pagamento (%)",99.99);
      campos+=selecionar("entrega","Quem paga o frete?",["Comprador","Loja"]);
      if(p.entrega==="Loja")campos+=numero("envio","Frete da loja por pedido (R$)");
    }else if(canal==="Mercado Livre"){
      detalhe="A comissão depende da categoria e do anúncio. O frete usa o peso embalado e a faixa de preço, com a tabela de referência para reputação verde.";
      campos+=selecionar("anuncio","Tipo de anúncio",["Clássico","Premium"])+selecionar("categoria","Categoria",[...Object.keys(categoriasML),"Outra categoria"]);
      if(p.categoria==="Outra categoria")campos+=numero("mlManual","Comissão da categoria (%)",99.99);
      campos+=numero("peso","Peso embalado por unidade (kg)","",0.001);
    }else if(canal==="Shopee"){
      detalhe="Por unidade, a referência é 20% + R$ 4,50 abaixo de R$ 80. A partir de R$ 80, são 14% + R$ 16. A parcela fixa passa a R$ 20 em R$ 100 e a R$ 26 em R$ 200. Itens de baixo valor têm regras próprias para CPF e CNPJ.";
      campos+=selecionar("conta","Conta e pedidos em 90 dias",["CNPJ","CPF até 450","CPF acima de 450"])+selecionar("campanha","Adicional de campanha (%)",[0,2.5,3.5])+selecionar("cupomModo","Cupom da loja",["Sem cupom","Percentual","Valor por item"]);
      if(p.cupomModo!=="Sem cupom")campos+=numero("cupom",p.cupomModo==="Percentual"?"Cupom (%)":"Cupom por unidade (R$)",p.cupomModo==="Percentual"?99.99:"");
    }else{
      detalhe="Abaixo de R$ 50 por unidade, a taxa é 10% + R$ 4. A partir de R$ 50, é 6% + R$ 6. O programa de envio soma 6% do preço, até R$ 50 por unidade.";
      campos+=selecionar("vendedor","Comissão do vendedor",["Padrão","Isento (60 dias)"])+numero("envio","Frete adicional por pedido (R$)");
    }
  }
  return '<h3>Canal de venda</h3>'+group(campos)+'<small>'+esc(detalhe)+'</small>';
}
async function escrever(alterar,msg,aposSalvar){
  if(ocupado)return;
  ocupado=true;
  try{
    const copia=structuredClone(dados);
    alterar(copia);
    const r=await fetch("/dados",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({data:copia,rev})});
    if(!r.ok)throw Error(r.status===409?"Dados alterados em outra janela. Recarregue antes de salvar.":"Falha ao salvar no banco local.");
    dados=copia;rev++;aposSalvar?.();desenhar();nota(msg);
  }catch(e){nota(e.message)}finally{ocupado=false}
}
const incluir = (colecao,obj,msg)=>escrever(d=>d[colecao].unshift({...obj,id:crypto.randomUUID()}),msg);
const tipos = {materiais:"filamento", maquinas:"impressora", regras:"regra", pecas:"peça", orcamentos:"orçamento", vendas:"venda", despesas:"despesa"};
function acoes(k,x,extra=""){
  return '<div class="acoes">'+acao("Editar","editar-"+k,x.id)+extra+acao("Excluir","excluir-"+k,x.id)+'</div>';
}
function gerenciar(k,titulo,editor,lista){
  const editando=edicao?.k===k;
  return card(titulo,lista+'<details class="editor" '+(editando||!dados[k].length?'open':'')+'><summary>'+esc((editando?"Editar ":"Adicionar ")+tipos[k])+'</summary>'+editor+'</details>');
}
function cadastros(){
  const material=form("materiais",group(campo("nome","Filamento e cor","","text"),campo("peso","Peso líquido do rolo (g)","1000","number",0.01),campo("preco","Preço do rolo (R$)"))+btn("Cadastrar filamento"));
  const maquina=form("maquinas",group(campo("nome","Impressora","","text"),campo("watts","Potência média (W)"),campo("kwh","Energia (R$/kWh)"),campo("valor","Valor da impressora (R$)"),campo("vida","Vida útil (horas)","","number",1),campo("manutencao","Manutenção (R$/h)",0))+btn("Cadastrar impressora"));
  const regra=form("regras",group(escolha("canal","Canal",canais.map(c=>[c,c])),campo("inicio","Válida a partir de",hoje(),"date"),campo("percentual","Comissão (%)","","number",0,99.99),campo("fixa","Tarifa por pedido (R$)",0),campo("frete","Frete da loja por pedido (R$)",0))+'<small>Informe as condições da sua conta. Uma nova vigência preserva as propostas anteriores.</small>'+btn("Salvar regra"));
  return gerenciar("materiais","Filamentos",material,tabela(["Material","Rolo","Preço","Ações"],dados.materiais.map(x=>[esc(x.nome),x.peso+" g",dinheiro(x.preco),acoes("materiais",x)])))+
  gerenciar("maquinas","Impressoras",maquina,tabela(["Nome","Consumo","Custo de máquina/h","Ações"],dados.maquinas.map(x=>[esc(x.nome),x.watts+" W",dinheiro(x.valor/x.vida+x.manutencao),acoes("maquinas",x)])))+
  gerenciar("regras","Taxas por canal",regra,tabela(["Canal","Vigência","Comissão","Tarifa","Frete","Ações"],dados.regras.map(x=>[esc(x.canal),x.inicio,x.percentual+"%",dinheiro(x.fixa),dinheiro(x.frete),acoes("regras",x)])));
}
function calculadora(){
  if(!dados.materiais.length || !dados.maquinas.length){
    const requisitos=[["Filamento","Peso líquido e preço do rolo",dados.materiais.length],["Impressora","Consumo de energia e custo por hora",dados.maquinas.length]];
    return '<div class="setup">'+card("Configure sua primeira impressão",'<p>Com um filamento e uma impressora, você já pode precificar suas peças.</p>'+requisitos.map(([t,d,n])=>'<div class="check"><b aria-hidden="true">'+(n?'✓':'○')+'</b><div><strong>'+t+'</strong><small>'+d+'</small></div><em>'+(n?'Cadastrado':'Pendente')+'</em></div>').join("")+acao("Abrir cadastros","cadastros"))+'</div>';
  }
  const p=modelo;
  const n=(k,t,v=0)=>campo(k,t,p[k]??v);
  const tempo=p.minutos??0;
  const camposImpressao=[
    n("gramas","Peso das peças sem suporte (g)",""),n("suportes","Suportes e purga (g)"),
    '<label>Impressão (horas)<input name="horasImpressao" type="number" min="0" step="1" value="'+Math.floor(tempo/60)+'"></label>',
    '<label>Impressão (minutos)<input name="minutosImpressao" type="number" min="0" step="any" value="'+(tempo%60)+'"></label>',
    n("perda","Provisão para perdas (%)")
  ].join("");
return `<div class="grid">${card("Ficha de impressão",form("pecas",'<div class="fields nome-lote">'+campo("nome","Nome da peça",p.nome??"","text")+'<label>Peças na mesa<input name="pecasMesa" type="number" value="'+esc(p.pecasMesa??1)+'" min="1" step="1" required></label></div>'+'<h3>Impressão e filamento</h3><small>Informe o peso, os suportes e o tempo totais da mesa.</small>'+group(registros("material","Filamento",dados.materiais,p.material),registros("impressora","Impressora",dados.maquinas,p.impressora))+'<div class="fields campos-impressao">'+camposImpressao+'</div>'+'<h3>Acabamento e embalagem por peça</h3>'+group(n("trabalho","Trabalho manual (min)"),n("hora","Mão de obra (R$/h)"),n("acabamento","Insumos de acabamento (R$)"),n("embalagem","Embalagem (R$)"))+'<h3>Preço de venda</h3>'+campo("margem","Margem desejada sobre a venda (%)",p.margem??25,"number",0,99.99)+'<div id="opcoesTaxas">'+painelTaxas()+'</div>'+btn("Salvar ficha da peça")))}<div id="simulacao" aria-live="polite"></div></div>`;
}
function simular(){
  const f=$("pecas");if(!f)return;
  const {horasImpressao,minutosImpressao,...p}=val(f);
  p.minutos=(horasImpressao||0)*60+(minutosImpressao||0);
  if(minutosImpressao>=60){
    $("simulacao").innerHTML=card("Tempo de impressão","Informe os minutos abaixo de 60 e use o campo de horas para o restante.");return;
  }
  if(!Number.isFinite(p.gramas)||!Number.isFinite(p.minutos)||p.gramas<=0||p.minutos<=0||[...f.querySelectorAll('input[type=number]')].some(e=>!e.validity.valid)){
    $("simulacao").innerHTML=card("Custo por peça","Informe a quantidade de peças, o consumo e o tempo da mesa para calcular.");return;
  }
  const custos=custear(p,porId("materiais",p.material),porId("maquinas",p.impressora));
  const composicao=[
    ["Filamento da peça",custos.filamento],["Suportes e purga",custos.suportes],
    ["Energia",custos.energia],["Uso e manutenção da máquina",custos.maquina],
    ["Perdas de impressão",custos.perdas],["Mão de obra",custos.trabalho],
    ["Acabamento",custos.acabamento],["Embalagem",custos.embalagem]
  ];
  const regra = regraDeVenda(canalResumo,hoje(),perfis);
  const precos = simularPrecos(custos.custo, regra, p.margem);
  const encargos = precos.calculado!=null ? descontos(regra,precos.calculado) : null;
  const faixa = encargos ? faixasDaRegra(regra).filter(f=>f.de<=precos.calculado+1e-9).at(-1) : null;
  const condicao = regra.faixas ? "Estimativa STL Seller · Brasil · referência de 25/11/2026" : "Regra cadastrada da sua conta";
  const valor = v => v == null ? "Inviável" : dinheiro(v);
  const resumo = `<section class="card total">
    <h2>Resumo da mesa</h2>
    <strong>${esc(canalResumo)}</strong><p>Tempo de impressão · ${p.minutos.toLocaleString("pt-BR")} min</p>
    <p class="criterio">${condicao}</p>
    <div class="precos">
      <div><small>Preço final calculado da mesa</small><strong id="precoCalculado">${valor(precos.calculado==null?null:precos.calculado*p.pecasMesa)}</strong>
        <small>${p.pecasMesa} × ${valor(precos.calculado)} · Margem de ${p.margem.toLocaleString("pt-BR")}%</small></div>
      <div><small>Sugestão de venda</small><strong id="precoSugerido">${valor(precos.sugerido==null?null:precos.sugerido*p.pecasMesa)}</strong>
        <small>Margem de 50%, valor por peça ${valor(precos.sugerido)}</small></div>
    </div>
    ${precos.calculado!=null ? "" : "<p>A margem e a comissão atingem ou superam 100%. Reduza a margem ou revise a regra do canal.</p>"}
    ${precos.sugerido!=null ? "" : "<p>As taxas deste canal impedem atingir a margem de 50%.</p>"}
    <div class="resumo-linha"><span>Custo final da peça</span><b>${dinheiro(custos.custo)}</b></div>
    ${p.pecasMesa>1 ? linha("Custo total de "+p.pecasMesa+" peças",custos.custo*p.pecasMesa) : ""}
    <h3>Taxas e lucro por peça</h3>
    ${encargos ? linha("Taxas e adicionais ("+faixa.percentual.toLocaleString("pt-BR")+"%"+((faixa.porItem||regra.fixa)?" + "+dinheiro(faixa.porItem||regra.fixa):"")+")",encargos.taxa)+linha("Frete e programa de envio",encargos.frete) : ""}
    ${precos ? linha("Lucro no preço calculado",precos.lucroCalculado)+linha("Lucro na sugestão",precos.lucroSugerido) : ""}
  </section>`;
  const comparacao = canais.map(c => {
    const cond = regraDeVenda(c,hoje(),perfis);
    const valores = simularPrecos(custos.custo,cond,p.margem);
    return [esc(c),dinheiro(precificar(custos.custo,cond,0)),valor(valores?.calculado),valor(valores?.sugerido)];
  });
  $("simulacao").innerHTML=resumo+card("Composição do custo por peça",composicao.map(([nome,custo])=>linha(nome,custo)).join(""))+card("Preço por peça e canal",tabela(["Canal","Mínimo","Calculado","Sugestão"],comparacao));
  return {...p,custos,perfis:structuredClone(perfis),canalPadrao:canalResumo};
}
function pecas(){return card("Fichas salvas",tabela(["Peça","Filamento","Impressão","Custo unitário",""],dados.pecas.map(p=>[esc(p.nome),esc(porId("materiais",p.material).nome),p.minutos+" min",dinheiro(p.custos.custo),acoes("pecas",p,acao("Reutilizar","copiar",p.id))])))+acao("Calcular peça","calculadora")}
function proposta(f){
  const v=val(f),p=porId("pecas",v.peca),r=regraDeVenda(v.canal,v.data,p?.perfis);
  if(edicao?.k==="orcamentos"){
    const anterior=porId("orcamentos",edicao.id);
    if(["canal","data","quantidade","peca"].every(k=>anterior[k]===v[k]))return {...anterior,cliente:v.cliente};
  }
  if(!p||!r||!f.elements.quantidade.validity.valid)return null;
  const total=precificar(p.custos.custo,r,p.margem,v.quantidade);
  if(total==null)return null;
  return {...v,nome:p.nome,custo:p.custos.custo,margem:p.margem,total,regra:{...r},situacao:"Aberto"};
}
function orcamentos(){
  const editor=dados.pecas.length?form("orcamentos",group(campo("cliente","Cliente","","text"),registros("peca","Peça",dados.pecas),campo("quantidade","Unidades",1,"number",1),escolha("canal","Canal",canais.map(c=>[c,c])),campo("data","Data",hoje(),"date"))+'<p id="cotacao"></p>'+btn("Salvar orçamento")):'Calcule e salve uma peça para orçar.';
  return card("Novo orçamento",editor)+card("Histórico",tabela(["Cliente / peça","Canal","Qtd.","Total","Situação",""],dados.orcamentos.map(o=>[esc(o.cliente)+" · "+esc(o.nome),esc(o.canal),o.quantidade,dinheiro(o.total),esc(o.situacao),(o.situacao==="Vendido"?"":acoes("orcamentos",o))+(o.situacao==="Aberto"?acao("Aprovar","aprovar",o.id)+" "+acao("Recusar","recusar",o.id):o.situacao==="Aprovado"?acao("Lançar venda","converter",o.id):"")])));
}
function vendas(){
  const o=porId("orcamentos",origem);
  const editor=dados.pecas.length?form("vendas",group(registros("peca","Peça",dados.pecas,o?.peca),escolha("canal","Canal",canais.map(c=>[c,c]),o?.canal),campo("data","Data da venda",hoje(),"date"),campo("quantidade","Unidades",o?.quantidade??1,"number",1),campo("bruto","Total bruto do pedido (R$)",o?.total??""),campo("desconto","Desconto da loja (R$)",0),campo("taxa","Taxas cobradas (R$)"),campo("frete","Frete pago pela loja (R$)",0),campo("outros","Outras despesas do pedido (R$)",0),campo("custo","Custo real por peça (R$)"))+'<p id="saldo"></p>'+btn("Registrar venda")):"Salve uma ficha de peça para registrar uma venda.";
  return card(o?"Venda do orçamento de "+o.cliente:"Nova venda",editor)+card("Vendas registradas",tabela(["Data","Peça","Canal","Bruto","Previsto¹","Realizado","Ações"],dados.vendas.map(v=>[v.data,esc(v.nome),esc(v.canal),dinheiro(v.bruto),v.previsto==null?"Sem regra":dinheiro(v.previsto),dinheiro(resultado(v)),acoes("vendas",v)])))+'<small>¹ Resultado ao preço bruto lançado, usando o custo da ficha e a regra de taxas prevista.</small>';
}
function resultados(){
  const vs=dados.vendas.filter(v=>v.data.startsWith(periodo)), ds=dados.despesas.filter(d=>d.data.startsWith(periodo));
  const soma=(a,fn)=>a.reduce((s,v)=>s+fn(v),0);
  const despesas=soma(ds,d=>d.valor), contribuicao=soma(vs,resultado);
  return group(campo("mes","Mês de referência",periodo,"month"))+`<div class="grid"><div>`+card("Vendas por canal",tabela(["Canal","Pedidos","Bruto","Taxas","Resultado"],canais.map(c=>{const lst=vs.filter(v=>v.canal===c);return [c,lst.length,dinheiro(soma(lst,v=>v.bruto)),dinheiro(soma(lst,v=>v.taxa)),dinheiro(soma(lst,resultado))]})))+card("Despesas gerais",form("despesas",group(campo("nome","Descrição","","text"),campo("data","Data",periodo===hoje().slice(0,7)?hoje():periodo+"-01","date"),campo("valor","Valor (R$)"))+btn("Registrar despesa"))+tabela(["Data","Descrição","Valor","Ações"],ds.map(d=>[d.data,esc(d.nome),dinheiro(d.valor),acoes("despesas",d)])))+`</div><div><section class="card total"><small>Resultado do mês</small><div class="amount">${dinheiro(contribuicao-despesas)}</div></section>`+card("Composição",linha("Resultado das vendas",contribuicao)+linha("Despesas gerais",despesas))+"</div></div>";
}
function desenhar(){
  if(pagina==="Calculadora"){
    perfis=structuredClone(modelo.perfis??{});
    canalResumo=modelo.canalPadrao??canais[0];
  }
  $("title").textContent=pagina==="Calculadora"?"Calculadora de preços":pagina;$("intro").textContent=secoes[pagina];nota("");
  document.querySelector("nav").innerHTML=Object.keys(secoes).map(n=>`<button type="button" data-pagina="${n}" aria-current="${n===pagina?"page":"false"}" class="${n===pagina?"active":""}">${n}</button>`).join("");
  $("view").innerHTML=({Calculadora:calculadora,Cadastros:cadastros,Peças:pecas,Orçamentos:orcamentos,Vendas:vendas,Resultados:resultados})[pagina]();
  for(const e of document.querySelectorAll("[name=quantidade]"))e.step="1";
  if($("vendas")){
    const f=$("vendas");if(origem){f.elements.peca.disabled=true;f.elements.canal.disabled=true;f.elements.quantidade.readOnly=true;}
    preencherVenda(f);
  }
  if(edicao){
    const f=$(edicao.k),x=porId(edicao.k,edicao.id);
    for(const el of f.elements){
      if(el.name && x[el.name]!=null)el.value=x[el.name];
    }
    f.querySelector('[type=submit]').textContent="Salvar alterações";
    f.insertAdjacentHTML("beforeend"," "+acao("Cancelar edição","cancelar"));
    f.classList.add("editando");
  }
  atualizar();
}
function estimarResultado(v,r,custo){
  const enc=descontos(r,v.bruto,v.quantidade,v.desconto);
  return v.bruto-v.desconto-enc.taxa-enc.frete-custo*v.quantidade;
}
function preencherVenda(f){
  const v=val(f),p=porId("pecas",v.peca),r=porId("orcamentos",origem)?.regra??regraDeVenda(v.canal,v.data,p?.perfis);
  f.elements.custo.value=(porId("orcamentos",origem)?.custo??p.custos.custo).toFixed(4);
  const enc = Number.isFinite(v.bruto)&&v.bruto>=0&&v.quantidade>0 ? descontos(r,v.bruto,v.quantidade,v.desconto||0) : null;
  f.elements.frete.value=enc?enc.frete.toFixed(2):r.frete;
  f.elements.taxa.value=enc?(Math.round(enc.taxa*100+1e-8)/100).toFixed(2):"";
}
function atualizar(){
  simular();if($("cotacao")){const o=proposta($("orcamentos"));$("cotacao").textContent=o?"Total para aprovação · "+dinheiro(o.total):"Verifique a quantidade, a margem e a regra do canal na data escolhida.";}
  if($("saldo")){const v=val($("vendas")),r=resultado(v);$("saldo").textContent=Number.isFinite(r)?"Resultado da venda · "+dinheiro(r):"Confira os valores do extrato para apurar o resultado.";}
}
document.addEventListener("input",e=>{
  if(e.target.id==="canalResumo"||e.target.dataset.perfil){
    const key=e.target.dataset.perfil;
    if(key){
      if(e.target.type==="number"&&!e.target.validity.valid){simular();return;}
      perfis[canalResumo]??={};
      perfis[canalResumo][key]=e.target.type==="number"?e.target.valueAsNumber:e.target.value;
    }else canalResumo=e.target.value;
    if(e.target.tagName==="SELECT"){
      $("opcoesTaxas").innerHTML=painelTaxas();
      (key?document.querySelector('[data-perfil="'+key+'"]'):$("canalResumo"))?.focus({preventScroll:true});
    }
    simular();return;
  }
  if(e.target.name==="mes"&&e.target.value){periodo=e.target.value;desenhar();return}
  if(edicao?.k!=="vendas" && e.target.form?.id==="vendas"&&["peca","canal","data","bruto","quantidade","desconto"].includes(e.target.name))preencherVenda(e.target.form);
  atualizar();
});
document.addEventListener("click",e=>{
  const b=e.target.closest("button");if(!b||ocupado)return;
  if(b.dataset.pagina){edicao=null;modelo={};pagina=b.dataset.pagina;origem="";desenhar();return}
  const a=b.dataset.acao,id=b.dataset.id;
  if(a?.startsWith("editar-")){
    const k=a.slice(7),x=porId(k,id);
    edicao={k,id};origem=k==="vendas"?x.orcamento:"";
    if(k==="pecas"){pagina="Calculadora";modelo=x;}
    desenhar();
    const f=$(k);
    f.scrollIntoView({block:"center"});
    f.querySelector("input:not(:disabled), select:not(:disabled)")?.focus({preventScroll:true});
    return;
  }
  if(a?.startsWith("excluir-")){
    const k=a.slice(8),x=porId(k,id);
    const vinculado=(k==="materiais" && dados.pecas.some(p=>p.material===id)) ||
      (k==="maquinas" && dados.pecas.some(p=>p.impressora===id)) ||
      (k==="pecas" && [...dados.orcamentos,...dados.vendas].some(v=>v.peca===id));
    if(vinculado){nota("Registro em uso. Edite o cadastro para manter os vínculos existentes.");$("notice").scrollIntoView({block:"center"});return;}
    if(!confirm("Excluir "+tipos[k]+" “"+(x.nome||x.cliente||x.canal)+"”?"+(k==="vendas"&&x.orcamento?" O orçamento voltará a Aprovado.":"")))return;
    return escrever(d=>{
      d[k]=d[k].filter(item=>item.id!==id);
      if(k==="vendas"&&x.orcamento){const o=d.orcamentos.find(o=>o.id===x.orcamento);if(o)o.situacao="Aprovado";}
    },"Registro excluído.",()=>{edicao=null;modelo={};origem="";});
  }
  if(a==="cancelar"){if(edicao?.k==="pecas")pagina="Peças";modelo={};origem="";edicao=null;desenhar();return;}
  if(a==="cadastros")pagina="Cadastros";
  else if(a==="calculadora"||a==="copiar"){modelo=id?porId("pecas",id):{};pagina="Calculadora";}
  else if(a==="converter"){origem=id;pagina="Vendas";}
  else if(a==="aprovar"||a==="recusar"){escrever(d=>d.orcamentos.find(o=>o.id===id).situacao=a==="aprovar"?"Aprovado":"Recusado","Situação atualizada.");return}
  else return;
  edicao=null;desenhar();
});
$("view").addEventListener("submit",e=>{
  e.preventDefault();const f=e.target, k=f.id,v=val(f);
  if(v.nome===""||v.cliente==="")return nota("Informe um nome válido.");
  if(edicao?.k===k){
    const x=porId(k,edicao.id);
    if(k==="regras"&&dados.regras.some(r=>r.id!==x.id&&r.canal===v.canal&&r.inicio===v.inicio))return nota("Já existe uma regra deste canal com essa vigência.");
    let novo=v;
    if(k==="pecas")novo=simular();
    if(k==="orcamentos"){
      const mudou=["canal","data","quantidade","peca"].some(key=>x[key]!==v[key]);
      novo=mudou?proposta(f):{...x,cliente:v.cliente};
      if(novo && mudou)novo.situacao="Aberto";
    }
    if(k==="vendas"){
      const p=porId("pecas",v.peca);
      novo.nome=v.peca===x.peca?x.nome:p.nome;
      if(["peca","bruto","data","quantidade","canal","desconto"].some(key=>v[key]!==x[key])){
        const o=porId("orcamentos",x.orcamento),r=o?.regra??regraDeVenda(v.canal,v.data,p?.perfis);
        novo.previsto=estimarResultado(v,r,o?.custo??p.custos.custo);
      }
    }
    if(!novo)return nota("Revise os valores e a regra do canal antes de salvar.");
    return escrever(d=>Object.assign(d[k].find(i=>i.id===x.id),novo),"Alterações salvas.",()=>{
      edicao=null;modelo={};origem="";
      if(k==="pecas")pagina="Peças";
    });
  }
  if(k==="regras"&&dados.regras.some(r=>r.canal===v.canal&&r.inicio===v.inicio)){
    return escrever(d=>Object.assign(d.regras.find(r=>r.canal===v.canal&&r.inicio===v.inicio),v),"Regra atualizada.");
  }
  if(k==="pecas"){const p=simular();if(!p)return nota("Revise os dados de impressão.");return incluir(k,p,"Ficha da peça salva.");}
  if(k==="orcamentos"){const o=proposta(f);if(!o)return nota("Confira a vigência da regra e a margem do canal.");return incluir(k,o,"Orçamento salvo.");}
  if(k==="vendas"){
    const p=porId("pecas",v.peca),o=porId("orcamentos",origem),r=o?.regra??regraDeVenda(v.canal,v.data,p?.perfis);
    const previsto=estimarResultado(v,r,o?.custo??p.custos.custo);
    return escrever(d=>{
      d.vendas.unshift({...v,id:crypto.randomUUID(),nome:p.nome,orcamento:origem,previsto});
      if(o)d.orcamentos.find(x=>x.id===origem).situacao="Vendido";
    },"Venda registrada.").then(()=>{if(o&&porId("orcamentos",o.id).situacao==="Vendido"){origem="";desenhar();nota("Venda registrada.");}});
  }
  incluir(k,v,"Cadastro salvo.");
});
fetch("/dados").then(r=>r.json()).then(s=>{dados=s.data;rev=s.rev;desenhar()}).catch(()=>nota("Não foi possível abrir o banco. Execute iniciar.bat e acesse o endereço indicado."));
