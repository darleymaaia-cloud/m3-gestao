/* M3 STAGING — Requisição de Material, Estoque e Compras
   Branch isolada. Os dados abaixo são fictícios e persistem somente em localStorage. */
(function(){
'use strict';

const STAGE_KEY='m3_staging_requisicao_compras_v1';
const STAGE_TABS=new Set(['requisicoes','estoque_req','compras']);
const STAGE_CORE={
  render,
  renderNav,
  moduloDaAba,
  podeAcessarAba,
  primeiraAbaPermitida,
  persist,
  atualizarCabecalhoSessao
};

function stageSeed(){
  return {
    versao:1,
    perfil:'gestor',
    projetoReqId:'A',
    abaCompras:'abertas',
    seqReq:4,
    seqCompra:5,
    seqCotacao:7,
    projetos:[
      {id:'A',nome:'EMBRAPA',contrato:'CT-013/2026',gestor:'Gestor EMBRAPA',itens:[
        {id:'luva-raspa',nome:'Luva de Raspa',unidade:'par',cota:20,saldoContrato:8},
        {id:'protetor-solar',nome:'Protetor Solar',unidade:'un',cota:6,saldoContrato:2},
        {id:'mascara',nome:'Máscara Respiratória',unidade:'un',cota:10,saldoContrato:7},
        {id:'oculos',nome:'Óculos de Proteção',unidade:'un',cota:12,saldoContrato:12}
      ]},
      {id:'MOCK-ADM',nome:'Administrativo Piloto',contrato:'CT-MOCK-001/2026',gestor:'Gestor Administrativo',itens:[
        {id:'papel-a4',nome:'Papel Chamex A4',unidade:'resma',cota:30,saldoContrato:18},
        {id:'caneta-azul',nome:'Caneta Azul',unidade:'un',cota:50,saldoContrato:22},
        {id:'cafe',nome:'Café',unidade:'pct',cota:12,saldoContrato:5},
        {id:'papel-toalha',nome:'Papel Toalha',unidade:'pct',cota:24,saldoContrato:10}
      ]},
      {id:'MOCK-JARD',nome:'Jardinagem Piloto',contrato:'CT-MOCK-002/2026',gestor:'Gestor Jardinagem',itens:[
        {id:'saco-100l',nome:'Saco de Lixo 100L',unidade:'pct',cota:18,saldoContrato:6},
        {id:'mangueira',nome:'Mangueira Santeno',unidade:'un',cota:4,saldoContrato:2},
        {id:'luva-vaqueta',nome:'Luva de Vaqueta',unidade:'par',cota:10,saldoContrato:5}
      ]}
    ],
    estoque:{
      'luva-raspa':4,'protetor-solar':0,'mascara':3,'oculos':8,
      'papel-a4':18,'caneta-azul':2,'cafe':1,'papel-toalha':7,
      'saco-100l':0,'mangueira':1,'luva-vaqueta':2
    },
    requisicoes:[
      {id:'REQ-001',projetoId:'A',solicitante:'Gestor EMBRAPA',criadaEm:'28/09/2026 07:10',status:'pendente_estoque',itens:[
        {itemId:'luva-raspa',nome:'Luva de Raspa',unidade:'par',quantidade:6,limiteMomento:8,alerta:false,atendida:0,enviadaCompra:0},
        {itemId:'protetor-solar',nome:'Protetor Solar',unidade:'un',quantidade:4,limiteMomento:2,alerta:true,atendida:0,enviadaCompra:0}
      ]},
      {id:'REQ-002',projetoId:'MOCK-ADM',solicitante:'Gestor Administrativo',criadaEm:'28/09/2026 07:15',status:'pendente_estoque',itens:[
        {itemId:'papel-a4',nome:'Papel Chamex A4',unidade:'resma',quantidade:10,limiteMomento:18,alerta:false,atendida:0,enviadaCompra:0},
        {itemId:'caneta-azul',nome:'Caneta Azul',unidade:'un',quantidade:4,limiteMomento:22,alerta:false,atendida:0,enviadaCompra:0}
      ]},
      {id:'REQ-003',projetoId:'MOCK-JARD',solicitante:'Gestor Jardinagem',criadaEm:'27/09/2026 16:30',status:'encaminhada_compras',itens:[
        {itemId:'saco-100l',nome:'Saco de Lixo 100L',unidade:'pct',quantidade:5,limiteMomento:6,alerta:false,atendida:0,enviadaCompra:5},
        {itemId:'mangueira',nome:'Mangueira Santeno',unidade:'un',quantidade:2,limiteMomento:2,alerta:false,atendida:1,enviadaCompra:1}
      ]}
    ],
    compras:[
      {id:'SC-001',requisicaoId:'REQ-003',projetoId:'MOCK-JARD',criadaEm:'27/09/2026 16:45',status:'aberta',itens:[
        {itemId:'saco-100l',nome:'Saco de Lixo 100L',unidade:'pct',quantidade:5},
        {itemId:'mangueira',nome:'Mangueira Santeno',unidade:'un',quantidade:1}
      ],cotacoes:[],docsFinanceiros:{nf:[],boleto:[]}},
      {id:'SC-002',requisicaoId:'REQ-MOCK-COT',projetoId:'MOCK-ADM',criadaEm:'27/09/2026 14:20',status:'cotacao',itens:[
        {itemId:'cafe',nome:'Café',unidade:'pct',quantidade:8},
        {itemId:'papel-toalha',nome:'Papel Toalha',unidade:'pct',quantidade:12}
      ],cotacoes:[
        {id:'COT-001',fornecedor:'Fornecedor Alfa',data:'27/09/2026',precos:{'cafe':24.9,'papel-toalha':18.5},anexos:[{nome:'cotacao_alfa.pdf',tipo:'application/pdf',tamanho:'148 KB'}]},
        {id:'COT-002',fornecedor:'Fornecedor Beta',data:'27/09/2026',precos:{'cafe':22.4,'papel-toalha':20.1},anexos:[{nome:'proposta_beta.pdf',tipo:'application/pdf',tamanho:'132 KB'}]}
      ],docsFinanceiros:{nf:[],boleto:[]}},
      {id:'SC-003',requisicaoId:'REQ-MOCK-APR',projetoId:'A',criadaEm:'27/09/2026 11:00',status:'aprovacao',itens:[
        {itemId:'mascara',nome:'Máscara Respiratória',unidade:'un',quantidade:5},
        {itemId:'oculos',nome:'Óculos de Proteção',unidade:'un',quantidade:4}
      ],cotacoes:[
        {id:'COT-003',fornecedor:'Segurança Brasil',data:'27/09/2026',precos:{'mascara':7.8,'oculos':11.4},anexos:[{nome:'seguranca_brasil.pdf',tipo:'application/pdf',tamanho:'96 KB'}]},
        {id:'COT-004',fornecedor:'EPI Centro-Oeste',data:'27/09/2026',precos:{'mascara':7.3,'oculos':12.2},anexos:[{nome:'epi_centro_oeste.pdf',tipo:'application/pdf',tamanho:'104 KB'}]}
      ],docsFinanceiros:{nf:[],boleto:[]}},
      {id:'SC-004',requisicaoId:'REQ-MOCK-FIM',projetoId:'MOCK-ADM',criadaEm:'25/09/2026 10:15',status:'concluida',itens:[
        {itemId:'caneta-azul',nome:'Caneta Azul',unidade:'un',quantidade:20}
      ],cotacoes:[
        {id:'COT-005',fornecedor:'Papelaria Modelo',data:'25/09/2026',precos:{'caneta-azul':1.85},anexos:[{nome:'cotacao_modelo.pdf',tipo:'application/pdf',tamanho:'58 KB'}]},
        {id:'COT-006',fornecedor:'Office Teste',data:'25/09/2026',precos:{'caneta-azul':1.72},anexos:[{nome:'office_teste.pdf',tipo:'application/pdf',tamanho:'62 KB'}]}
      ],aprovacao:{por:'Diretor Financeiro (teste)',em:'25/09/2026 13:20'},enviadoFinanceiroEm:'25/09/2026 14:00',concluidaEm:'25/09/2026 15:10',docsFinanceiros:{
        nf:[{nome:'NF_000123_demo.pdf',tipo:'application/pdf',tamanho:'88 KB'}],
        boleto:[{nome:'boleto_demo.pdf',tipo:'application/pdf',tamanho:'74 KB'}]
      }}
    ]
  };
}

function stageCarregar(){
  try{
    const raw=localStorage.getItem(STAGE_KEY);
    if(raw){
      const parsed=JSON.parse(raw);
      if(parsed&&parsed.versao===1)return parsed;
    }
  }catch(_){}
  const inicial=stageSeed();
  try{localStorage.setItem(STAGE_KEY,JSON.stringify(inicial));}catch(_){}
  return inicial;
}
let stageState=stageCarregar();
let stageCompraEditId='';

function stageSalvar(msg){
  try{localStorage.setItem(STAGE_KEY,JSON.stringify(stageState));}
  catch(e){toast('O navegador não conseguiu salvar o cenário de teste.');return false;}
  if(msg)toast(msg);
  return true;
}
function stageResetar(){
  if(!confirm('Restaurar toda a massa fictícia dos módulos de teste?'))return;
  stageState=stageSeed();
  stageCompraEditId='';
  stageSalvar('Massa de teste restaurada.');
  render();
}
function stageAgora(){
  return new Date().toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'});
}
function stageProjeto(id){return stageState.projetos.find(p=>String(p.id)===String(id));}
function stageProjetoItem(projetoId,itemId){return stageProjeto(projetoId)?.itens.find(i=>i.id===itemId)||null;}
function stageEstoque(itemId){return Number(stageState.estoque[itemId]||0);}
function stagePerfilNome(p){
  return p==='gestor'?'Gestor de Projeto':p==='estoque'?'Operador de Estoque':p==='compras'?'Setor de Compras':p==='diretor'?'Diretor Financeiro':p;
}
function stagePode(perfil){return stageState.perfil===perfil;}
function stageSetPerfil(valor){
  if(!['gestor','estoque','compras','diretor'].includes(valor))return;
  stageState.perfil=valor;stageSalvar();render();
}
function stageSetProjetoReq(id){stageState.projetoReqId=id;stageSalvar();render();}
function stageStatusReq(status){
  const map={
    pendente_estoque:['Pendente no estoque','pendente'],
    parcial_estoque:['Atendimento parcial','parcial'],
    encaminhada_compras:['Faltantes em Compras','compra'],
    atendida:['Atendida','aprovada']
  };
  const v=map[status]||[status,''];
  return '<span class="flow-badge '+v[1]+'">'+escapeHtml(v[0])+'</span>';
}
function stageStatusCompra(status){
  const map={
    aberta:['Solicitação aberta','pendente'],
    cotacao:['Em cotação','compra'],
    aprovacao:['Aguardando aprovação','aprovacao'],
    aprovada:['Aprovada','aprovada'],
    financeiro:['Enviado ao Financeiro','financeiro'],
    concluida:['Concluída','concluida']
  };
  const v=map[status]||[status,''];
  return '<span class="flow-badge '+v[1]+'">'+escapeHtml(v[0])+'</span>';
}
function stageNumero(n){return Number(n||0).toLocaleString('pt-BR',{maximumFractionDigits:3});}
function stageMoney(n){return fmt(Number(n||0));}
function stageBanner(){
  return '<div class="m3-stage-banner"><div><strong>STAGING · dados fictícios</strong><span>Esta implementação usa localStorage e não grava os novos fluxos no Supabase. A branch principal permanece separada.</span></div><div class="m3-stage-actions"><button class="icon" onclick="stageResetar()">Restaurar massa de teste</button></div></div>';
}
function stageToolbar(titulo,subtitulo){
  return '<div class="flow-hero"><div class="flow-toolbar"><div><h2>'+escapeHtml(titulo)+'</h2><p>'+escapeHtml(subtitulo)+'</p></div><div class="flow-role"><label>Visão de teste</label><select onchange="stageSetPerfil(this.value)">'+
    ['gestor','estoque','compras','diretor'].map(p=>'<option value="'+p+'" '+(stageState.perfil===p?'selected':'')+'>'+stagePerfilNome(p)+'</option>').join('')+
    '</select></div></div></div>';
}
function stageLock(perfil){
  if(stagePode(perfil))return '';
  return '<div class="flow-note warn flow-lockmsg"><b>Permissão simulada:</b> altere “Visão de teste” para <b>'+escapeHtml(stagePerfilNome(perfil))+'</b> para executar as ações desta etapa.</div>';
}
function stageKpis(){
  const pend=stageState.requisicoes.filter(r=>['pendente_estoque','parcial_estoque'].includes(r.status)).length;
  const abertas=stageState.compras.filter(c=>c.status==='aberta').length;
  const cot=stageState.compras.filter(c=>c.status==='cotacao').length;
  const apr=stageState.compras.filter(c=>c.status==='aprovacao').length;
  return '<div class="flow-kpis">'+
    '<div class="flow-kpi"><strong>'+pend+'</strong><span>requisições aguardando estoque</span></div>'+
    '<div class="flow-kpi"><strong>'+abertas+'</strong><span>solicitações de compra abertas</span></div>'+
    '<div class="flow-kpi"><strong>'+cot+'</strong><span>compras em cotação</span></div>'+
    '<div class="flow-kpi"><strong>'+apr+'</strong><span>ordens aguardando diretoria</span></div>'+
  '</div>';
}
function stageProjetoLabel(id){
  const p=stageProjeto(id);
  return p?escapeHtml(p.nome)+' · '+escapeHtml(p.contrato):escapeHtml(id||'—');
}
function stageReqRestante(item){
  return Math.max(0,Number(item.quantidade)-Number(item.atendida||0)-Number(item.enviadaCompra||0));
}
function stageRecalcularStatusReq(req){
  const restante=req.itens.reduce((s,i)=>s+stageReqRestante(i),0);
  const atendida=req.itens.reduce((s,i)=>s+Number(i.atendida||0),0);
  const compra=req.itens.reduce((s,i)=>s+Number(i.enviadaCompra||0),0);
  if(restante>0)req.status=atendida>0||compra>0?'parcial_estoque':'pendente_estoque';
  else req.status=compra>0?'encaminhada_compras':'atendida';
}
function stageAtualizarAlertaReq(itemId){
  const p=stageProjeto(stageState.projetoReqId);
  const item=p?.itens.find(i=>i.id===itemId);
  const input=document.querySelector('[data-stage-req-item="'+CSS.escape(itemId)+'"]');
  const alvo=document.querySelector('[data-stage-alerta="'+CSS.escape(itemId)+'"]');
  if(!input||!alvo||!item)return;
  const q=Number(input.value||0);
  alvo.innerHTML=q>Number(item.saldoContrato)?'<span class="flow-alerta" title="Quantidade acima do saldo contratual">!</span>':'<span class="flow-ok-dot" title="Dentro do saldo contratual"></span>';
}
function renderRequisicoesTeste(){
  const p=stageProjeto(stageState.projetoReqId)||stageState.projetos[0];
  const historico=stageState.requisicoes.slice().reverse();
  const linhas=(p?.itens||[]).map(item=>{
    return '<tr><td><b>'+escapeHtml(item.nome)+'</b><div class="flow-mini">'+escapeHtml(item.unidade)+'</div></td>'+
      '<td>'+stageNumero(item.cota)+'</td>'+
      '<td class="'+(Number(item.saldoContrato)<0?'flow-contract-negative':'flow-contract-ok')+'">'+stageNumero(item.saldoContrato)+'</td>'+
      '<td>'+stageNumero(stageEstoque(item.id))+'</td>'+
      '<td><input class="flow-qty" type="number" min="0" step="0.01" value="0" data-stage-req-item="'+escapeHtml(item.id)+'" oninput="stageAtualizarAlertaReq('+arg(item.id)+')"></td>'+
      '<td data-stage-alerta="'+escapeHtml(item.id)+'"><span class="flow-ok-dot"></span></td></tr>';
  }).join('');
  const hist=historico.map(req=>{
    const alertas=req.itens.filter(i=>i.alerta).length;
    const itens=req.itens.map(i=>escapeHtml(i.nome)+' ('+stageNumero(i.quantidade)+' '+escapeHtml(i.unidade)+')').join(', ');
    return '<div class="flow-request"><div class="flow-request-top"><div><b>'+escapeHtml(req.id)+'</b><div class="flow-request-meta"><span>'+stageProjetoLabel(req.projetoId)+'</span><span>'+escapeHtml(req.criadaEm)+'</span></div></div>'+stageStatusReq(req.status)+'</div>'+
      '<div class="flow-request-body"><div class="flow-mini">'+itens+'</div>'+(alertas?'<div class="flow-note danger" style="margin-top:.55rem"><span class="flow-alerta">!</span> '+alertas+' item(ns) acima do saldo contratual no momento da solicitação.</div>':'')+'</div></div>';
  }).join('');
  return '<div class="flow-shell">'+stageBanner()+stageToolbar('Solicitação / Requisição de Material','Fluxo do gestor para solicitar materiais do projeto com validação do saldo contratual.')+stageKpis()+
    '<div class="flow-grid-2"><section class="flow-card"><div class="flow-card-head"><div><h3>Nova requisição</h3><p>Somente quantidades maiores que zero serão incluídas.</p></div></div><div class="flow-card-body">'+stageLock('gestor')+
      '<div class="flow-toolbar" style="margin-bottom:.8rem"><div class="flow-toolbar-left"><label class="flow-mini"><b>Projeto</b></label><select class="flow-select-project" onchange="stageSetProjetoReq(this.value)">'+
        stageState.projetos.map(x=>'<option value="'+escapeHtml(x.id)+'" '+(x.id===p.id?'selected':'')+'>'+escapeHtml(x.nome)+' · '+escapeHtml(x.contrato)+'</option>').join('')+
      '</select></div><div class="flow-mini">Gestor: '+escapeHtml(p?.gestor||'—')+'</div></div>'+
      '<div class="flow-table"><table><thead><tr><th>Item</th><th>Prev. Contrato</th><th>Saldo contratual</th><th>Estoque atual</th><th>Solicitar</th><th>Alerta</th></tr></thead><tbody>'+linhas+'</tbody></table></div>'+
      '<div class="flow-note" style="margin-top:.75rem">O triângulo vermelho com <b>!</b> aparece quando a quantidade solicitada ultrapassa o saldo contratual disponível. Nesta homologação o alerta não bloqueia o envio.</div>'+
      '<div class="flow-actions '+(!stagePode('gestor')?'flow-locked':'')+'"><button class="action" onclick="stageConfirmarRequisicao()">Confirmar e enviar ao Estoque</button></div>'+
    '</div></section>'+
    '<section class="flow-card"><div class="flow-card-head"><div><h3>Histórico das requisições</h3><p>Acompanhamento do encaminhamento entre projeto, estoque e compras.</p></div></div><div class="flow-card-body"><div class="flow-list">'+(hist||'<div class="flow-empty">Nenhuma requisição.</div>')+'</div></div></section></div></div>';
}
function stageConfirmarRequisicao(){
  if(!stagePode('gestor')){toast('Troque a visão de teste para Gestor de Projeto.');return;}
  const p=stageProjeto(stageState.projetoReqId);if(!p)return;
  const itens=[];
  for(const item of p.itens){
    const el=document.querySelector('[data-stage-req-item="'+CSS.escape(item.id)+'"]');
    const q=Number(el?.value||0);
    if(!Number.isFinite(q)||q<0){toast('Informe quantidades válidas.');return;}
    if(q>0)itens.push({itemId:item.id,nome:item.nome,unidade:item.unidade,quantidade:q,limiteMomento:Number(item.saldoContrato),alerta:q>Number(item.saldoContrato),atendida:0,enviadaCompra:0});
  }
  if(!itens.length){toast('Informe quantidade maior que zero em pelo menos um item.');return;}
  const id='REQ-'+String(stageState.seqReq++).padStart(3,'0');
  stageState.requisicoes.push({id,projetoId:p.id,solicitante:p.gestor,criadaEm:stageAgora(),status:'pendente_estoque',itens});
  stageSalvar(id+' enviada para a fila do Estoque.');
  render();
}

function renderEstoqueTeste(){
  const fila=stageState.requisicoes.filter(r=>['pendente_estoque','parcial_estoque'].includes(r.status));
  const cards=fila.map(req=>{
    const rows=req.itens.map(i=>{
      const rest=stageReqRestante(i),estoque=stageEstoque(i.itemId);
      return '<tr><td><b>'+escapeHtml(i.nome)+'</b><div class="flow-mini">'+escapeHtml(i.unidade)+'</div></td><td>'+stageNumero(i.quantidade)+'</td><td>'+stageNumero(i.atendida||0)+'</td><td>'+stageNumero(i.enviadaCompra||0)+'</td><td>'+stageNumero(rest)+'</td><td>'+stageNumero(estoque)+'</td><td>'+(rest>estoque?'<span class="flow-badge parcial">Falta '+stageNumero(rest-estoque)+'</span>':'<span class="flow-badge aprovada">Disponível</span>')+'</td></tr>';
    }).join('');
    const faltante=req.itens.reduce((s,i)=>s+Math.max(0,stageReqRestante(i)-stageEstoque(i.itemId)),0);
    return '<div class="flow-request"><div class="flow-request-top"><div><b>'+escapeHtml(req.id)+'</b><div class="flow-request-meta"><span>'+stageProjetoLabel(req.projetoId)+'</span><span>'+escapeHtml(req.solicitante)+'</span><span>'+escapeHtml(req.criadaEm)+'</span></div></div>'+stageStatusReq(req.status)+'</div><div class="flow-request-body">'+
      '<div class="flow-table"><table><thead><tr><th>Item</th><th>Solicitado</th><th>Atendido</th><th>Em Compras</th><th>Pendente</th><th>Estoque</th><th>Situação</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
      '<div class="flow-actions '+(!stagePode('estoque')?'flow-locked':'')+'"><button class="action" onclick="stageAtenderEstoque('+arg(req.id)+')">Atender estoque disponível</button><button class="icon" '+(faltante<=0?'disabled':'')+' onclick="stageEnviarFaltantesCompras('+arg(req.id)+')">Converter faltantes em Solicitação de Compra</button></div>'+
    '</div></div>';
  }).join('');
  const estoqueRows=Object.keys(stageState.estoque).map(itemId=>{
    let nome=itemId,unidade='';
    for(const p of stageState.projetos){const it=p.itens.find(i=>i.id===itemId);if(it){nome=it.nome;unidade=it.unidade;break;}}
    return '<tr><td>'+escapeHtml(nome)+'</td><td>'+escapeHtml(unidade)+'</td><td><b>'+stageNumero(stageEstoque(itemId))+'</b></td></tr>';
  }).join('');
  return '<div class="flow-shell">'+stageBanner()+stageToolbar('Gestão de Estoque · Requisição de Material','Atenda o que estiver disponível e encaminhe somente a falta para Compras.')+stageKpis()+stageLock('estoque')+
    '<div class="flow-grid-2"><section class="flow-card"><div class="flow-card-head"><div><h3>Fila de solicitações pendentes</h3><p>Atendimento automático limitado ao saldo físico disponível.</p></div><span class="flow-badge pendente">'+fila.length+' pendente(s)</span></div><div class="flow-card-body"><div class="flow-list">'+(cards||'<div class="flow-empty">Nenhuma requisição aguardando estoque.</div>')+'</div></div></section>'+
    '<section class="flow-card"><div class="flow-card-head"><div><h3>Estoque fictício disponível</h3><p>Saldo usado somente nesta homologação.</p></div></div><div class="flow-card-body"><div class="flow-table"><table><thead><tr><th>Item</th><th>Unidade</th><th>Saldo</th></tr></thead><tbody>'+estoqueRows+'</tbody></table></div><div class="flow-note" style="margin-top:.75rem">Ao atender, o M3 reduz simultaneamente o estoque fictício e o <b>saldo contratual do projeto</b> correspondente.</div></div></section></div></div>';
}
function stageAtenderEstoque(reqId){
  if(!stagePode('estoque')){toast('Troque a visão de teste para Operador de Estoque.');return;}
  const req=stageState.requisicoes.find(r=>r.id===reqId);if(!req)return;
  let total=0;
  for(const item of req.itens){
    const restante=stageReqRestante(item);
    const disponivel=stageEstoque(item.itemId);
    const atender=Math.max(0,Math.min(restante,disponivel));
    if(atender<=0)continue;
    stageState.estoque[item.itemId]=Number((disponivel-atender).toFixed(6));
    item.atendida=Number((Number(item.atendida||0)+atender).toFixed(6));
    const contratoItem=stageProjetoItem(req.projetoId,item.itemId);
    if(contratoItem)contratoItem.saldoContrato=Number((Number(contratoItem.saldoContrato)-atender).toFixed(6));
    total+=atender;
  }
  stageRecalcularStatusReq(req);
  if(total<=0){toast('Nenhum dos itens pendentes possui saldo disponível no estoque.');return;}
  stageSalvar('Atendimento registrado. Estoque e saldo contratual foram atualizados no cenário de teste.');
  render();
}
function stageEnviarFaltantesCompras(reqId){
  if(!stagePode('estoque')){toast('Troque a visão de teste para Operador de Estoque.');return;}
  const req=stageState.requisicoes.find(r=>r.id===reqId);if(!req)return;
  const itens=[];
  for(const item of req.itens){
    const restante=stageReqRestante(item);
    const falta=Math.max(0,restante-stageEstoque(item.itemId));
    if(falta>0){
      itens.push({itemId:item.itemId,nome:item.nome,unidade:item.unidade,quantidade:falta});
      item.enviadaCompra=Number((Number(item.enviadaCompra||0)+falta).toFixed(6));
    }
  }
  if(!itens.length){toast('Não há falta de estoque para converter em compra.');return;}
  const id='SC-'+String(stageState.seqCompra++).padStart(3,'0');
  stageState.compras.push({id,requisicaoId:req.id,projetoId:req.projetoId,criadaEm:stageAgora(),status:'aberta',itens,cotacoes:[],docsFinanceiros:{nf:[],boleto:[]}});
  stageRecalcularStatusReq(req);
  stageSalvar(id+' criada e enviada ao Setor de Compras.');
  render();
}

function stageSetComprasAba(aba){
  if(!['abertas','cotacoes','aprovacao','finalizacao'].includes(aba))return;
  stageState.abaCompras=aba;stageSalvar();render();
}
function stageOC(compra){
  const linhas=compra.itens.map(item=>{
    const opcoes=(compra.cotacoes||[]).map(c=>({cotacao:c,preco:Number(c.precos?.[item.itemId])})).filter(x=>Number.isFinite(x.preco)&&x.preco>0).sort((a,b)=>a.preco-b.preco);
    const melhor=opcoes[0]||null;
    return {
      itemId:item.itemId,nome:item.nome,unidade:item.unidade,quantidade:Number(item.quantidade),
      fornecedor:melhor?.cotacao?.fornecedor||'',precoUnitario:melhor?.preco||0,total:melhor?Number((melhor.preco*Number(item.quantidade)).toFixed(2)):0,cotacaoId:melhor?.cotacao?.id||''
    };
  });
  return {linhas,total:Number(linhas.reduce((s,l)=>s+l.total,0).toFixed(2)),completa:linhas.length>0&&linhas.every(l=>l.fornecedor&&l.precoUnitario>0)};
}
function stageAnexosCotacoes(compra){
  return (compra.cotacoes||[]).flatMap(c=>(c.anexos||[]).map(a=>({...a,fornecedor:c.fornecedor})));
}
function stageRenderOC(compra){
  const oc=stageOC(compra);
  const rows=oc.linhas.map(l=>'<tr><td>'+escapeHtml(l.nome)+'</td><td>'+stageNumero(l.quantidade)+' '+escapeHtml(l.unidade)+'</td><td>'+escapeHtml(l.fornecedor||'Sem cotação')+'</td><td class="'+(l.fornecedor?'flow-price-best':'')+'">'+(l.fornecedor?stageMoney(l.precoUnitario):'—')+'</td><td>'+stageMoney(l.total)+'</td></tr>').join('');
  return '<div class="flow-oc"><div class="flow-oc-head"><div><b>Ordem de Compra consolidada</b><div class="flow-mini">Menor preço selecionado automaticamente por item.</div></div><div class="flow-oc-total">'+stageMoney(oc.total)+'</div></div><div class="flow-oc-body"><div class="flow-table"><table><thead><tr><th>Item</th><th>Qtd.</th><th>Fornecedor escolhido</th><th>Unitário</th><th>Total</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+(oc.completa?'':'<div class="flow-note warn" style="margin-top:.65rem">Inclua preço válido para todos os itens antes de enviar a OC para aprovação.</div>')+'</div></div>';
}
function stageAbrirCotacao(compraId){stageCompraEditId=stageCompraEditId===compraId?'':compraId;render();}
function stageArquivosMeta(input){
  return Array.from(input?.files||[]).map(f=>({nome:f.name,tipo:f.type||'arquivo',tamanho:(f.size/1024).toLocaleString('pt-BR',{maximumFractionDigits:1})+' KB'}));
}
function stageAdicionarCotacao(compraId){
  if(!stagePode('compras')){toast('Troque a visão de teste para Setor de Compras.');return;}
  const compra=stageState.compras.find(c=>c.id===compraId);if(!compra||compra.status!=='cotacao')return;
  const fornecedor=document.getElementById('stage-fornecedor-'+compraId)?.value.trim();
  if(!fornecedor){toast('Informe o fornecedor.');return;}
  const precos={};
  for(const item of compra.itens){
    const valor=Number(document.getElementById('stage-preco-'+compraId+'-'+item.itemId)?.value);
    if(!Number.isFinite(valor)||valor<=0){toast('Informe preço unitário positivo para todos os itens.');return;}
    precos[item.itemId]=valor;
  }
  const anexos=stageArquivosMeta(document.getElementById('stage-anexo-'+compraId));
  const id='COT-'+String(stageState.seqCotacao++).padStart(3,'0');
  compra.cotacoes.push({id,fornecedor,data:new Date().toLocaleDateString('pt-BR'),precos,anexos});
  stageCompraEditId='';
  stageSalvar('Cotação '+id+' adicionada. A OC foi recalculada automaticamente.');
  render();
}
function stageIniciarCotacao(compraId){
  if(!stagePode('compras')){toast('Troque a visão de teste para Setor de Compras.');return;}
  const compra=stageState.compras.find(c=>c.id===compraId);if(!compra||compra.status!=='aberta')return;
  compra.status='cotacao';stageState.abaCompras='cotacoes';stageCompraEditId=compraId;
  stageSalvar('Solicitação movida para cotações.');render();
}
function stageEnviarAprovacao(compraId){
  if(!stagePode('compras')){toast('Troque a visão de teste para Setor de Compras.');return;}
  const compra=stageState.compras.find(c=>c.id===compraId);if(!compra)return;
  const oc=stageOC(compra);
  if(!oc.completa){toast('A OC ainda possui item sem cotação válida.');return;}
  compra.status='aprovacao';compra.ocGerada={linhas:oc.linhas,total:oc.total,geradaEm:stageAgora()};
  stageState.abaCompras='aprovacao';stageCompraEditId='';
  stageSalvar('OC consolidada enviada para aprovação da Diretoria.');render();
}
function stageAprovarCompra(compraId){
  if(!stagePode('diretor')){toast('Troque a visão de teste para Diretor Financeiro.');return;}
  const compra=stageState.compras.find(c=>c.id===compraId);if(!compra||compra.status!=='aprovacao')return;
  compra.status='aprovada';compra.aprovacao={por:'Diretor Financeiro (teste)',em:stageAgora()};
  stageState.abaCompras='finalizacao';
  stageSalvar('Aprovação registrada com “Dar OK”.');render();
}
function stageEnviarFinanceiro(compraId){
  if(!stagePode('compras')){toast('Troque a visão de teste para Setor de Compras.');return;}
  const compra=stageState.compras.find(c=>c.id===compraId);if(!compra||compra.status!=='aprovada')return;
  compra.status='financeiro';compra.enviadoFinanceiroEm=stageAgora();
  stageSalvar('Status alterado para Enviado ao Financeiro.');render();
}
function stageAnexarFinal(compraId,tipo){
  if(!stagePode('compras')){toast('Troque a visão de teste para Setor de Compras.');return;}
  const compra=stageState.compras.find(c=>c.id===compraId);if(!compra)return;
  const input=document.getElementById('stage-'+tipo+'-'+compraId);
  const arquivos=stageArquivosMeta(input);
  if(!arquivos.length){toast('Selecione ao menos um arquivo.');return;}
  compra.docsFinanceiros=compra.docsFinanceiros||{nf:[],boleto:[]};
  compra.docsFinanceiros[tipo]=(compra.docsFinanceiros[tipo]||[]).concat(arquivos);
  stageSalvar((tipo==='nf'?'Nota Fiscal':'Boleto')+' anexado(s) no cenário local.');
  render();
}
function stageConcluirCompra(compraId){
  if(!stagePode('compras')){toast('Troque a visão de teste para Setor de Compras.');return;}
  const compra=stageState.compras.find(c=>c.id===compraId);if(!compra||compra.status!=='financeiro')return;
  const docs=(compra.docsFinanceiros?.nf?.length||0)+(compra.docsFinanceiros?.boleto?.length||0);
  if(!docs){toast('Anexe NF e/ou boleto antes de concluir.');return;}
  compra.status='concluida';compra.concluidaEm=stageAgora();
  stageSalvar('Compra concluída no fluxo de homologação.');render();
}
function stageRenderCotacoes(compra){
  const quotes=(compra.cotacoes||[]).map(c=>{
    const precos=compra.itens.map(i=>escapeHtml(i.nome)+': '+stageMoney(c.precos?.[i.itemId]||0)).join(' · ');
    const anexos=(c.anexos||[]).map(a=>'<span class="flow-attach">📎 '+escapeHtml(a.nome)+'</span>').join(' ');
    return '<div class="flow-quote"><strong>'+escapeHtml(c.fornecedor)+'</strong><span>'+escapeHtml(c.id)+' · '+escapeHtml(c.data)+'</span><span>'+precos+'</span><div style="margin-top:.4rem">'+(anexos||'<span class="flow-mini">Sem anexo</span>')+'</div></div>';
  }).join('');
  return '<div class="flow-quote-grid">'+(quotes||'<div class="flow-empty">Nenhuma cotação inserida.</div>')+'</div>';
}
function stageFormCotacao(compra){
  if(stageCompraEditId!==compra.id)return '';
  const fields=compra.itens.map(i=>'<label><span class="flow-mini">'+escapeHtml(i.nome)+' · preço unitário</span><input id="stage-preco-'+compra.id+'-'+escapeHtml(i.itemId)+'" type="number" min="0.01" step="0.01" placeholder="0,00"></label>').join('');
  return '<div class="flow-card" style="margin-top:.75rem"><div class="flow-card-head"><div><h3>Nova cotação</h3><p>Preencha o preço de todos os itens e anexe a proposta recebida.</p></div></div><div class="flow-card-body"><div class="flow-quote-grid"><label><span class="flow-mini">Fornecedor</span><input id="stage-fornecedor-'+compra.id+'" placeholder="Nome do fornecedor"></label>'+fields+'</div><div class="flow-file-row" style="margin-top:.7rem"><label><span class="flow-mini">Anexos da cotação</span><input id="stage-anexo-'+compra.id+'" type="file" multiple accept=".pdf,image/*"></label><button class="action" onclick="stageAdicionarCotacao('+arg(compra.id)+')">Salvar cotação</button></div></div></div>';
}
function stageComprasAbertas(){
  const lista=stageState.compras.filter(c=>c.status==='aberta');
  return '<div class="flow-list">'+(lista.map(c=>'<div class="flow-request"><div class="flow-request-top"><div><b>'+escapeHtml(c.id)+'</b><div class="flow-request-meta"><span>'+stageProjetoLabel(c.projetoId)+'</span><span>Origem: '+escapeHtml(c.requisicaoId)+'</span><span>'+escapeHtml(c.criadaEm)+'</span></div></div>'+stageStatusCompra(c.status)+'</div><div class="flow-request-body"><div class="flow-mini">'+c.itens.map(i=>escapeHtml(i.nome)+' · '+stageNumero(i.quantidade)+' '+escapeHtml(i.unidade)).join('<br>')+'</div><div class="flow-actions '+(!stagePode('compras')?'flow-locked':'')+'"><button class="action" onclick="stageIniciarCotacao('+arg(c.id)+')">Iniciar cotação</button></div></div></div>').join('')||'<div class="flow-empty">Nenhuma solicitação de compra aberta.</div>')+'</div>';
}
function stageComprasCotacoes(){
  const lista=stageState.compras.filter(c=>c.status==='cotacao');
  return '<div class="flow-list">'+(lista.map(c=>{
    const oc=stageOC(c);
    return '<div class="flow-request"><div class="flow-request-top"><div><b>'+escapeHtml(c.id)+'</b><div class="flow-request-meta"><span>'+stageProjetoLabel(c.projetoId)+'</span><span>'+c.cotacoes.length+' cotação(ões)</span></div></div>'+stageStatusCompra(c.status)+'</div><div class="flow-request-body">'+stageRenderCotacoes(c)+'<div style="margin-top:.75rem">'+stageRenderOC(c)+'</div><div class="flow-actions '+(!stagePode('compras')?'flow-locked':'')+'"><button class="icon" onclick="stageAbrirCotacao('+arg(c.id)+')">'+(stageCompraEditId===c.id?'Fechar formulário':'+ Adicionar cotação')+'</button><button class="action" '+(!oc.completa?'disabled':'')+' onclick="stageEnviarAprovacao('+arg(c.id)+')">Gerar OC e enviar para aprovação</button></div>'+stageFormCotacao(c)+'</div></div>';
  }).join('')||'<div class="flow-empty">Nenhuma compra em cotação.</div>')+'</div>';
}
function stageComprasAprovacao(){
  const lista=stageState.compras.filter(c=>c.status==='aprovacao');
  return '<div class="flow-list">'+(lista.map(c=>{
    const anexos=stageAnexosCotacoes(c).map(a=>'<span class="flow-attach">📎 '+escapeHtml(a.nome)+' · '+escapeHtml(a.fornecedor)+'</span>').join(' ');
    return '<div class="flow-request"><div class="flow-request-top"><div><b>'+escapeHtml(c.id)+'</b><div class="flow-request-meta"><span>'+stageProjetoLabel(c.projetoId)+'</span><span>Origem: '+escapeHtml(c.requisicaoId)+'</span></div></div>'+stageStatusCompra(c.status)+'</div><div class="flow-request-body">'+stageRenderOC(c)+'<div style="margin-top:.7rem"><b class="flow-mini">Anexos das cotações</b><div class="flow-actions">'+(anexos||'<span class="flow-mini">Sem anexos.</span>')+'</div></div><div class="flow-actions '+(!stagePode('diretor')?'flow-locked':'')+'"><button class="action" onclick="stageAprovarCompra('+arg(c.id)+')">Dar OK</button></div></div></div>';
  }).join('')||'<div class="flow-empty">Nenhuma OC aguardando aprovação.</div>')+'</div>';
}
function stageDocsFinanceiros(c){
  const nf=(c.docsFinanceiros?.nf||[]).map(a=>'<span class="flow-attach">NF · '+escapeHtml(a.nome)+'</span>').join(' ');
  const bol=(c.docsFinanceiros?.boleto||[]).map(a=>'<span class="flow-attach">Boleto · '+escapeHtml(a.nome)+'</span>').join(' ');
  return nf+bol||'<span class="flow-mini">Nenhum comprovante anexado.</span>';
}
function stageComprasFinalizacao(){
  const lista=stageState.compras.filter(c=>['aprovada','financeiro','concluida'].includes(c.status)).slice().sort((a,b)=>a.status==='concluida'?1:-1);
  return '<div class="flow-list">'+(lista.map(c=>{
    const oc=stageOC(c),concluida=c.status==='concluida';
    return '<div class="flow-request"><div class="flow-request-top"><div><b>'+escapeHtml(c.id)+'</b><div class="flow-request-meta"><span>'+stageProjetoLabel(c.projetoId)+'</span>'+(c.aprovacao?'<span>OK: '+escapeHtml(c.aprovacao.em)+'</span>':'')+(c.concluidaEm?'<span>Concluída: '+escapeHtml(c.concluidaEm)+'</span>':'')+'</div></div>'+stageStatusCompra(c.status)+'</div><div class="flow-request-body">'+stageRenderOC(c)+'<div style="margin-top:.7rem"><b class="flow-mini">Documentos fiscais / financeiros</b><div class="flow-actions">'+stageDocsFinanceiros(c)+'</div></div>'+
      (concluida?'<div class="flow-note" style="margin-top:.7rem">Compra finalizada. Total consolidado: <b>'+stageMoney(oc.total)+'</b>.</div>':
      '<div class="'+(!stagePode('compras')?'flow-locked':'')+'"><div class="flow-actions">'+(c.status==='aprovada'?'<button class="action" onclick="stageEnviarFinanceiro('+arg(c.id)+')">Marcar como Enviado ao Financeiro</button>':'')+'</div><div class="flow-quote-grid" style="margin-top:.7rem"><div class="flow-file-row"><label><span class="flow-mini">Nota Fiscal</span><input id="stage-nf-'+c.id+'" type="file" multiple accept=".pdf,image/*"></label><button class="icon" onclick="stageAnexarFinal('+arg(c.id)+','+arg('nf')+')">Anexar NF</button></div><div class="flow-file-row"><label><span class="flow-mini">Boleto bancário</span><input id="stage-boleto-'+c.id+'" type="file" multiple accept=".pdf,image/*"></label><button class="icon" onclick="stageAnexarFinal('+arg(c.id)+','+arg('boleto')+')">Anexar boleto</button></div></div>'+(c.status==='financeiro'?'<div class="flow-actions"><button class="action" onclick="stageConcluirCompra('+arg(c.id)+')">Concluir / Finalizar Compra</button></div>':'')+'</div>')+
    '</div></div>';
  }).join('')||'<div class="flow-empty">Nenhuma compra nesta etapa.</div>')+'</div>';
}
function renderComprasTeste(){
  const counts={
    abertas:stageState.compras.filter(c=>c.status==='aberta').length,
    cotacoes:stageState.compras.filter(c=>c.status==='cotacao').length,
    aprovacao:stageState.compras.filter(c=>c.status==='aprovacao').length,
    finalizacao:stageState.compras.filter(c=>['aprovada','financeiro','concluida'].includes(c.status)).length
  };
  const aba=stageState.abaCompras;
  const perfilNec=aba==='aprovacao'?'diretor':'compras';
  let conteudo=aba==='abertas'?stageComprasAbertas():aba==='cotacoes'?stageComprasCotacoes():aba==='aprovacao'?stageComprasAprovacao():stageComprasFinalizacao();
  return '<div class="flow-shell">'+stageBanner()+stageToolbar('Setor de Compras','Da solicitação em aberto à cotação, OC automática, aprovação e finalização financeira.')+stageKpis()+stageLock(perfilNec)+
    '<section class="flow-card"><div class="flow-card-body"><div class="flow-subtabs">'+
      '<button class="'+(aba==='abertas'?'active':'')+'" onclick="stageSetComprasAba('+arg('abertas')+')">Solicitações em Aberto · '+counts.abertas+'</button>'+
      '<button class="'+(aba==='cotacoes'?'active':'')+'" onclick="stageSetComprasAba('+arg('cotacoes')+')">Em Andamento / Cotações · '+counts.cotacoes+'</button>'+
      '<button class="'+(aba==='aprovacao'?'active':'')+'" onclick="stageSetComprasAba('+arg('aprovacao')+')">Aprovação Financeira · '+counts.aprovacao+'</button>'+
      '<button class="'+(aba==='finalizacao'?'active':'')+'" onclick="stageSetComprasAba('+arg('finalizacao')+')">Envio e Finalização · '+counts.finalizacao+'</button>'+
    '</div><div style="margin-top:.85rem">'+conteudo+'</div></div></section></div>';
}

/* Proteção adicional: na branch de staging, as alterações do sistema legado também ficam somente no cache local. */
persist=function(novoEstado=state){
  const base=clonar(estadoEnfileirado);
  if(!alteracaoPermitida(base,novoEstado)){
    toast(papelAtual()==='consulta'?'Seu perfil é somente consulta.':'Esta ação não está liberada nas permissões deste operador.');
    return false;
  }
  const destino=clonar(novoEstado);
  cacheLocal(destino);
  estadoEnfileirado=clonar(destino);
  toast('STAGING: alteração salva somente neste navegador.');
  return true;
};

moduloDaAba=function(id){
  if(id==='requisicoes')return 'centro_custo';
  if(id==='estoque_req')return 'inventario';
  if(id==='compras')return 'compras';
  return STAGE_CORE.moduloDaAba(id);
};
podeAcessarAba=function(id){
  if(id==='administracao')return false;
  if(id==='requisicoes')return podeAdministrar()||podeAcao('centro_custo','visualizar');
  if(id==='estoque_req')return podeAdministrar()||podeAcao('inventario','visualizar');
  if(id==='compras')return podeAdministrar()||papelAtual()==='operador';
  return STAGE_CORE.podeAcessarAba(id);
};
primeiraAbaPermitida=function(){
  const base=STAGE_CORE.primeiraAbaPermitida();
  if(base)return base;
  for(const id of ['requisicoes','estoque_req','compras'])if(podeAcessarAba(id))return id;
  return null;
};
renderNav=function(){
  STAGE_CORE.renderNav();
  const nav=document.getElementById('nav');if(!nav)return;
  [...nav.querySelectorAll('button')].filter(b=>b.textContent.trim()==='Usuários e Acessos').forEach(b=>b.remove());
  const extras=[['requisicoes','Requisições'],['estoque_req','Estoque'],['compras','Compras']].filter(([id])=>podeAcessarAba(id));
  for(const [id,label] of extras){
    const b=document.createElement('button');
    b.textContent=label;
    b.className=activeTab===id?'active':'';
    b.onclick=()=>setTab(id);
    nav.appendChild(b);
  }
};
render=function(){
  if(!STAGE_TABS.has(activeTab)){STAGE_CORE.render();return;}
  if(!podeAcessarAba(activeTab))activeTab=primeiraAbaPermitida();
  renderNav();
  const main=document.getElementById('main');
  if(activeTab==='requisicoes')main.innerHTML=renderRequisicoesTeste();
  else if(activeTab==='estoque_req')main.innerHTML=renderEstoqueTeste();
  else if(activeTab==='compras')main.innerHTML=renderComprasTeste();
  queueMicrotask(aplicarPermissoesInterface);
};
atualizarCabecalhoSessao=function(){
  STAGE_CORE.atualizarCabecalhoSessao();
  const el=document.getElementById('sessao-info');
  if(el&&!document.getElementById('stage-chip')){
    const chip=document.createElement('span');
    chip.id='stage-chip';chip.className='papel-chip';chip.textContent='STAGING LOCAL';chip.title='Novos módulos em homologação localStorage';
    el.insertBefore(chip,el.querySelector('.m3-acoes-sessao'));
  }
};

Object.assign(globalThis,{
  stageResetar,stageSetPerfil,stageSetProjetoReq,stageAtualizarAlertaReq,stageConfirmarRequisicao,
  stageAtenderEstoque,stageEnviarFaltantesCompras,stageSetComprasAba,stageAbrirCotacao,stageAdicionarCotacao,
  stageIniciarCotacao,stageEnviarAprovacao,stageAprovarCompra,stageEnviarFinanceiro,stageAnexarFinal,stageConcluirCompra,
  renderRequisicoesTeste,renderEstoqueTeste,renderComprasTeste
});

setTimeout(()=>{
  document.body.classList.add('m3-staging');
  if(document.body.classList.contains('autenticado')){atualizarCabecalhoSessao();render();}
},0);
})();