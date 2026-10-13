'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.env.M3_PLAYWRIGHT_MODULE || 'playwright');
let browser,page;
test.before(async()=>{browser=await chromium.launch({headless:true,executablePath:process.env.M3_CHROME_PATH});page=await browser.newPage();await page.route('**/*',r=>r.abort());const regras=fs.readFileSync(require.resolve('../src/regras.cjs'),'utf8'),nfe=fs.readFileSync(require.resolve('../src/nfe.cjs'),'utf8');await page.evaluate(({regras,nfe})=>{const m={exports:{}};new Function('module',regras)(m);const n={exports:{}};new Function('module','require',nfe)(n,()=>m.exports);window.extrairNFe=n.exports.extrairNFe;window.M3Isolado=m.exports.M3Isolado;},{regras,nfe});});
test.after(async()=>{await browser?.close();});
function chave(){const inicio='35'+'2610'+'12345678000195'+'55'+'001'+'000000010'+'1'+'00000001';let soma=0,peso=2;for(let i=42;i>=0;i--){soma+=Number(inicio[i])*peso;peso=peso===9?2:peso+1;}const r=soma%11;return inicio+(r<2?0:11-r);}
function xml(){return `<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe${chave()}"><ide><nNF>10</nNF><serie>1</serie></ide><emit><CNPJ>12345678000195</CNPJ><xNome>Fornecedor &amp; Cia</xNome></emit><det nItem="1"><prod><cProd>ROC</cProd><xProd>Roçadeira</xProd><uCom>UN</uCom><qCom>4.0000</qCom><vUnCom>2500.0000</vUnCom><vProd>10000.00</vProd></prod><infAdProd>Modelo teste; série a conferir</infAdProd></det></infNFe></NFe></nfeProc>`;}
async function extrair(t){return page.evaluate(t=>window.extrairNFe(t,DOMParser),t);}
test('XML NF-e extrai campos e não inventa série do equipamento',async()=>{const n=await extrair(xml());assert.equal(n.numero,'10');assert.equal(n.fornecedor,'Fornecedor & Cia');assert.equal(n.itens[0].descricao,'Roçadeira');assert.equal(n.itens[0].quantidade,4);assert.equal(n.itens[0].valorTotal,10000);assert.equal(n.itens[0].serie,null);assert.equal(n.assinaturaVerificada,false);});
test('Rejeita XML quebrado',async()=>await assert.rejects(()=>extrair('<NFe><infNFe>')));
test('Rejeita entidades externas e DTD',async()=>await assert.rejects(()=>extrair('<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]>'+xml())));
test('Rejeita chave com dígito incorreto',async()=>await assert.rejects(()=>extrair(xml().replace(chave(),'9'.repeat(44)))));
test('Rejeita documento de outro tipo',async()=>await assert.rejects(()=>extrair(xml().replace('<nfeProc','<outro').replace('</nfeProc>','</outro>'))));
test('Rejeita descrição ausente e campos monetários inválidos',async()=>{await assert.rejects(()=>extrair(xml().replace('<xProd>Roçadeira</xProd>','')));await assert.rejects(()=>extrair(xml().replace('10000.00','NaN')));});
test('Rejeita total do item divergente',async()=>await assert.rejects(()=>extrair(xml().replace('10000.00','9999.00'))));
test('Preço unitário NF-e pode ter precisão maior que centavos',async()=>{const n=await extrair(xml().replace('2500.0000','0.3333').replace('10000.00','1.33'));assert.equal(n.itens[0].valorUnitario,.3333);});
test('Campos repetidos são rejeitados',async()=>await assert.rejects(()=>extrair(xml().replace('<nNF>10</nNF>','<nNF>10</nNF><nNF>11</nNF>'))));
test('XML importado só movimenta depois da conferência física',async()=>{const result=await page.evaluate(t=>{const n=window.extrairNFe(t,DOMParser),m=new window.M3Isolado(),actor={id:'teste',ativo:true,setor:'estoque',projetos:['A']};m.importarNF(actor,n,{id:'OC1',projetoId:'A',aprovada:true});const antes=m.s.movimentacoes.length;m.receberNF(actor,n.chave,{id:'R1',recebedor:'Pessoa teste',comprovante:'doc teste',itens:[{id:'1',quantidade:4}]});return {antes,depois:m.s.movimentacoes.length,status:m.s.nfs[0].status};},xml());assert.deepEqual(result,{antes:0,depois:1,status:'recebida'});});


