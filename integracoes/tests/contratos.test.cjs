const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.M3_PLAYWRIGHT_MODULE||'playwright');
test('contrato XLSX real e filtros aprovados no importador candidato',async()=>{
 assert(process.env.M3_CONTRACT_XLSX,'M3_CONTRACT_XLSX deve indicar a planilha autorizada');
 assert(process.env.M3_LEGACY_HTML,'M3_LEGACY_HTML deve indicar o HTML candidato extraído');
 const browser=await chromium.launch({headless:true,...(process.env.M3_CHROME_PATH?{executablePath:process.env.M3_CHROME_PATH}:{})});
 try {
 const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
 await page.goto('file:///'+path.resolve(process.env.M3_LEGACY_HTML).replaceAll('\\','/'));
 const result=await page.evaluate(async bytes=>{
  const checks=[];const check=(ok,name)=>{if(!ok)throw new Error(name);checks.push(name);};
  const sheets=await lerPlanilha(new File([Uint8Array.from(bytes)],'contrato.xlsx'));
  const bySheet=sheets.map(sh=>({aba:sh.name,itens:linhasParaItens(sh.rows,sh.name)}));
  const all=bySheet.flatMap(s=>s.itens),unique=deduplicarImportacao(all);
  check(sheets.length===20,'XLSX real: 20 abas lidas');
  check(bySheet.find(s=>s.aba==='EQUIPAMENTOS').itens.length===20,'20 equipamentos preservados');
  check(bySheet.find(s=>s.aba==='MATERIAIS - INSUMOS').itens.length===26,'26 materiais preservados');
  check(bySheet.find(s=>s.aba==='UNIFORME E EPIS').itens.length===40,'40 itens de uniforme/EPI após excluir três meias');
  check(all.length===86,'86 linhas contratuais reconhecidas');
  check(all.every(i=>! /\b(calcas?|camisas?|meias?)\b/.test(normalizarCabecalho(i.nome))),'peças excluídas ausentes');
  check(all.every(i=>i.quantidade===i.cota),'cota corresponde à quantidade contratual');
  check(all.every(i=>i.preco>=0 && i.depreciacaoValor>=0),'valores ausentes como zero');
  check(all.every(i=>i.importacaoDados.linha>0 && i.importacaoDados.campos.length>0),'rastreabilidade da linha e campos');
  const rows=[['Descrição','Quantidade','Preço licitado','Depreciação'],['Material permitido',3,'',''],['CALÇA',1,10,2],['CAMISA',1,10,2],['MEIA',1,10,2]];
  const plain=linhasParaItens(rows,'Materiais');
  check(plain.length===1,'exclusão de roupas em qualquer aba');
  check(plain[0].preco===0&&plain[0].depreciacaoValor===0,'preço e depreciação ausentes zerados');
  check(linhasParaItens(rows,'CARGOS').length===0,'aba de cargos ignorada');
  check(linhasParaItens(rows,'MÃO DE OBRA').length===0,'aba de mão de obra ignorada');
  // Exercise the real confirmation function with local stubs only; network is blocked.
  podeNoModulo=()=>true;persist=()=>true;render=()=>{};toast=()=>{};
  filaNuvem=Promise.resolve();nuvemPronta=true;carregarEstadoDaNuvem=async()=>{};
  state={projetos:[{id:'teste',itens:[{itemId:999,nome:'Existente movimentado',quantidade:10,cota:10,saldo:4}]}],nextItemId:1000,movimentacoes:[]};
  importacaoContratoPendente={projetoId:'teste',fileName:'contrato.xlsx',itens:unique};
  await confirmarImportacaoContrato();
  const inserted=state.projetos[0].itens.filter(i=>i.itemId!==999);
  check(inserted.length===unique.length,'confirmação insere os novos itens reconhecidos');
  check(inserted.every(i=>i.saldo===i.quantidade&&i.cota===i.quantidade),'saldo inicial e cota contratuais iguais');
  check(state.projetos[0].itens[0].saldo===4,'saldo movimentado existente preservado');
  check(state.movimentacoes.length===0,'importação contratual sem movimento físico');
  return {checks,abas:sheets.length,linhas:all.length,itensUnicos:unique.length};
 },[...fs.readFileSync(process.env.M3_CONTRACT_XLSX)]);
 assert.equal(errors.length,0,errors.join('\n'));
 if(process.env.M3_CONTRACT_REPORT)fs.writeFileSync(process.env.M3_CONTRACT_REPORT,JSON.stringify({...result,pageErrors:errors,scope:'Leitura XLSX real e confirmação local com persistência simulada. Não valida gravação Supabase nem concorrência.'},null,2));
 } finally {await browser.close()}
});
