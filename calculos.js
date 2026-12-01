"use strict";
function custear(p, m, i) {
  const quantidade = p.pecasMesa ?? 1;
  const horas = p.minutos / 60 / quantidade;
  const filamento = p.gramas * m.preco / m.peso / quantidade;
  const suportes = p.suportes * m.preco / m.peso / quantidade;
  const material = filamento + suportes;
  const energia = horas * i.watts / 1000 * i.kwh;
  const maquina = horas * (i.valor / i.vida + i.manutencao);
  const perdas = (material + energia + maquina) * p.perda / 100;
  const trabalho = p.trabalho / 60 * p.hora;
  const custo = material + energia + maquina + perdas + trabalho + p.acabamento + p.embalagem;
  return {material, filamento, suportes, energia, maquina, perdas, trabalho, acabamento:p.acabamento, embalagem:p.embalagem, custo};
}
function resultado(v) {
  return v.bruto - v.desconto - v.taxa - v.frete - v.outros - v.custo * v.quantidade;
}

// Referências públicas em 25/11/2026: seller.stlflix.com/pricing-calculator (Brasil)
// e mercadolivre.com.br/ajuda/40538. Faixas de preço por unidade, em reais.
const tabelaFreteML = [
  [0.3, 5.65, 6.85, 8.15, 12.95, 14.95, 16.95, 19.05, 21.65],
  [0.5, 5.95, 6.95, 8.25, 13.85, 16.15, 18.15, 20.45, 23.25],
  [1, 6.05, 7.15, 8.45, 14.45, 16.85, 19.05, 21.35, 24.45],
  [1.5, 6.15, 7.35, 8.65, 14.75, 17.15, 19.45, 21.75, 25.45],
  [2, 6.25, 7.45, 8.75, 15.05, 17.65, 19.85, 22.25, 25.55],
  [3, 6.35, 8.65, 9.15, 16.45, 19.15, 21.65, 24.35, 27.05],
  [4, 6.45, 8.75, 9.75, 17.85, 20.75, 23.35, 26.35, 29.25],
  [5, 6.55, 8.85, 10.25, 19.75, 22.85, 26.05, 29.25, 32.45],
  [6, 6.65, 8.95, 10.35, 25.95, 29.15, 33.35, 36.45, 40.85],
  [7, 6.75, 9.05, 10.45, 27.55, 31.65, 36.75, 40.85, 45.25],
  [8, 6.85, 9.25, 10.55, 29.45, 34.35, 39.25, 44.15, 49.35],
  [9, 6.95, 9.35, 10.65, 30.25, 35.25, 40.35, 45.35, 50.75],
  [10, 7.05, 9.45, 10.85, 38.25, 45.05, 51.95, 58.75, 65.85],
  [11, 7.05, 9.65, 11.05, 41.65, 48.55, 55.45, 62.35, 69.35],
  [13, 7.15, 10.05, 11.45, 42.55, 49.75, 56.85, 63.85, 70.95],
  [15, 7.25, 10.25, 11.65, 45.55, 52.95, 60.55, 68.15, 75.65],
  [17, 7.35, 10.45, 11.85, 48.95, 56.55, 64.05, 71.35, 79.35],
  [20, 7.45, 10.65, 12.05, 55.15, 64.35, 73.55, 82.75, 91.95],
  [25, 7.65, 11.05, 12.25, 64.55, 75.75, 85.45, 96.25, 106.85],
  [30, 7.75, 11.25, 12.45, 66.45, 76.05, 86.25, 97.15, 107.85],
  [40, 7.85, 11.45, 12.65, 68.35, 79.65, 89.75, 100.05, 107.95],
  [50, 7.95, 11.65, 12.85, 70.95, 81.85, 92.85, 103.45, 111.65],
  [60, 8.05, 11.85, 13.05, 75.55, 87.25, 99.05, 110.25, 119.05],
  [70, 8.15, 12.05, 13.25, 80.95, 93.75, 105.95, 118.05, 127.45],
  [80, 8.25, 12.25, 13.45, 84.65, 97.95, 110.75, 123.35, 133.15],
  [90, 8.35, 12.45, 13.65, 94.05, 108.35, 122.95, 136.95, 147.85],
  [100, 8.45, 12.65, 13.85, 107.45, 124.85, 140.45, 156.45, 168.85],
  [125, 8.55, 12.85, 14.05, 120.15, 138.95, 156.95, 174.85, 188.85],
  [150, 8.65, 12.85, 14.25, 127.45, 147.05, 166.55, 185.55, 200.35],
  [Infinity, 8.75, 12.85, 14.45, 167.05, 193.35, 218.45, 243.45, 262.85]
];
const categoriasML = {
  "Casa e Jardim":[14,19], "Brinquedos":[14,19], "Ferramentas":[14,19],
  "Esportes":[14,19], "Beleza":[14,19], "Alimentos":[14,19], "Moda e Vestuário":[16,19],
  "Eletrônicos":[12,17], "Informática":[12,17], "Eletrodomésticos":[12,17],
  "Autopeças":[12,17], "Livros e Revistas":[10,15]
};
function perfilPadrao(){
  return {pagamento:"Débito", pix:0, outra:0, entrega:"Comprador", envio:0,
    categoria:"Casa e Jardim", anuncio:"Clássico", peso:0.3, mlManual:14,
    conta:"CNPJ", campanha:0, cupomModo:"Sem cupom", cupom:0, vendedor:"Padrão"};
}
// Cada linha descreve uma função linear válida a partir do limite indicado.
function referenciaCanal(canal, perfil={}){
  const p={...perfilPadrao(),...perfil};
  const faixa=(de,percentual,porItem=0,envioItem=0,envioPct=0)=>({de,percentual,porItem,envioItem,envioPct});
  let faixas, frete=0;
  if(canal==="Venda direta"){
    const pct={"Débito":1.99,"Crédito":2.99,"Pix":p.pix,"Outra":p.outra}[p.pagamento];
    faixas=[faixa(0,pct)];
    frete=p.entrega==="Loja"?p.envio:0;
  }else if(canal==="Mercado Livre"){
    const pct=categoriasML[p.categoria]?.[p.anuncio==="Premium"?1:0]??p.mlManual;
    const [,primeiro,...demais]=tabelaFreteML.find(([kg])=>p.peso<=kg);
    faixas=[faixa(0,pct,0,0,50),faixa(primeiro*2,pct,0,primeiro),
      ...[19,49,79,100,120,150,200].map((de,i)=>faixa(de,pct,0,demais[i]))];
  }else if(canal==="Shopee"){
    const cpf=p.conta!=="CNPJ", extra=p.conta==="CPF acima de 450"?3:0;
    const pct=Number(p.campanha)+(p.cupomModo==="Percentual"?p.cupom:0);
    const item=extra+(p.cupomModo==="Valor por item"?p.cupom:0);
    const baixa=cpf?[faixa(0,20+pct,6+item),faixa(8.01,20+pct,6.5+item),faixa(12,20+pct,4.5+item)]:
      [faixa(0,70+pct,item),faixa(9,20+pct,4.5+item)];
    faixas=[...baixa,faixa(80,14+pct,16+item),faixa(100,14+pct,20+item),faixa(200,14+pct,26+item)];
  }else if(canal==="TikTok Shop"){
    const novo=p.vendedor==="Isento (60 dias)";
    faixas=[faixa(0,novo?0:10,4,0,6),faixa(50,novo?0:6,6,0,6),faixa(50/0.06,novo?0:6,6,50)];
    frete=p.envio;
  }
  return {canal,faixas,frete,comissaoAposDesconto:canal==="TikTok Shop"};
}
function faixasDaRegra(r){
  return r.faixas??[{de:0,percentual:r.percentual,porItem:0,envioItem:0,envioPct:0}];
}
function descontos(r,total,q=1,desconto=0){
  const f=faixasDaRegra(r).filter(x=>x.de*q<=total+1e-9).at(-1);
  const baseComissao=r.comissaoAposDesconto?Math.max(0,total-desconto):total;
  return {taxa:baseComissao*f.percentual/100+q*f.porItem+(r.fixa??0),
    frete:total*f.envioPct/100+q*f.envioItem+r.frete};
}
function precificar(custo,r,margem,q=1,comercial=false){
  const faixas=faixasDaRegra(r);
  for(let i=0;i<faixas.length;i++){
    const f=faixas[i], divisor=1-(margem+f.percentual+f.envioPct)/100;
    if(divisor<=0)continue;
    const base=q*(custo+f.porItem+f.envioItem)+(r.fixa??0)+r.frete;
    let cents=Math.ceil(Math.max(base/divisor,f.de*q)*100-1e-8);
    if(comercial)cents=Math.ceil((cents-90)/100)*100+90;
    if(cents/100 < (faixas[i+1]?.de??Infinity)*q-1e-9)return cents/100;
  }
  return null;
}
function simularPrecos(custo,r,margem){
  const calculado=precificar(custo,r,margem);
  const sugerido=precificar(custo,r,50,1,true);
  function lucro(preco){
    if(preco==null)return null;
    const {taxa,frete}=descontos(r,preco);
    return preco-taxa-frete-custo;
  }
  return {calculado,sugerido,lucroCalculado:lucro(calculado),lucroSugerido:lucro(sugerido)};
}
