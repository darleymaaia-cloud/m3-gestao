'use strict';

// Domain rules for isolated development. Not an authorization boundary:
// production must derive actor/access from Auth + RLS, and transact all writes.
function exigir(ok, message) { if (!ok) throw new Error(message); }
function texto(value, label) { exigir(typeof value === 'string' && value.trim(), label + ' obrigatório'); return value.trim(); }
function centavos(value) {
  if (typeof value === 'string') {
    value = value.trim().replace(/^R\$\s*/, '');
    exigir(/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(value), 'Valor monetário inválido');
    value = Number(value.replaceAll('.', '').replace(',', '.'));
  }
  exigir(typeof value === 'number' && Number.isFinite(value) && value >= 0, 'Valor monetário inválido');
  const cents = Math.round(value * 100);
  exigir(Number.isSafeInteger(cents) && Math.abs(value * 100 - cents) < 0.000001, 'Valor deve ter até duas casas decimais');
  return cents;
}
function acesso(actor, setores, projetos = []) {
  exigir(actor && actor.id && actor.ativo === true, 'Usuário inativo ou não autenticado');
  if (actor.papel === 'admin') return;
  exigir(setores.includes(actor.setor), 'Setor sem autorização');
  if (actor.visaoGlobal === true && ['patrimonio','frotas','estoque','financeiro','diretoria'].includes(actor.setor)) return;
  exigir(projetos.every(p => (actor.projetos || []).includes(p)), 'Projeto não autorizado');
}
function quantidade(q) { exigir(Number.isFinite(q) && q > 0, 'Quantidade deve ser positiva'); return q; }
function dataISO(d) { exigir(typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(d + 'T00:00:00Z').toISOString().slice(0,10) === d, 'Data inválida'); return d; }
function alertasManutencao(planos, leitura, hoje) {
  dataISO(hoje);
  return planos.filter(p => {
    exigir(p.limiteData || p.limiteKm != null || p.limiteHoras != null, 'Plano sem limite');
    if (p.limiteData) dataISO(p.limiteData);
    for (const k of ['Km','Horas']) if(p['limite'+k] != null) exigir(Number.isFinite(p['limite'+k]) && p['limite'+k]>=0, 'Limite inválido');
    return (p.limiteData && p.limiteData <= hoje) || (p.limiteKm != null && leitura.km >= p.limiteKm) || (p.limiteHoras != null && leitura.horas >= p.limiteHoras);
  }).map(p => ({id:p.id,descricao:p.descricao,vencido:true}));
}

class M3Isolado {
  constructor() { this.s={nfs:[],recebimentos:[],ativos:[],emprestimos:[],movimentacoes:[],operacoes:[],inventarios:[],baixas:[],eventos:[],seq:{PAT:0,FRT:0}}; }
  evento(actor,tipo,id,detalhe) { this.s.eventos.push({usuario:actor.id,tipo,id,detalhe,em:new Date().toISOString()}); }
  importarNF(actor,nf,oc) {
    acesso(actor,['estoque','compras'],[oc.projetoId]);
    exigir(oc.aprovada === true, 'OC sem aprovação');
    texto(oc.id,'OC'); texto(nf.numero,'Número da NF'); texto(nf.fornecedor,'Fornecedor');
    exigir(/^\d{44}$/.test(nf.chave), 'Chave NF-e deve ter 44 dígitos');
    exigir(Array.isArray(nf.itens) && nf.itens.length, 'NF sem itens');
    exigir(!this.s.nfs.some(n=>n.chave===nf.chave), 'NF já importada');
    const ids=new Set();
    const itens=nf.itens.map(i=>{texto(i.id,'Item'); exigir(!ids.has(i.id),'Item duplicado');ids.add(i.id);texto(i.descricao,'Descrição');quantidade(i.quantidade);exigir(typeof i.valorUnitario==='number'&&Number.isFinite(i.valorUnitario)&&i.valorUnitario>=0,'Valor unitário inválido');const total=centavos(i.valorTotal);exigir(Math.abs(Math.round(i.valorUnitario*100*i.quantidade)-total)<=1,'Total do item divergente');return {...i,totalCentavos:total};});
    const registro={chave:nf.chave,numero:nf.numero,fornecedor:nf.fornecedor,ocId:oc.id,projetoId:oc.projetoId,status:'aguardando_conferencia',itens};
    this.s.nfs.push(registro);this.evento(actor,'nf_importada',nf.chave,'Sem entrada física');return structuredClone(registro);
  }
  receberNF(actor,chave,confirmacao) {
    const nf=this.s.nfs.find(n=>n.chave===chave);exigir(nf,'NF não encontrada');acesso(actor,['estoque'],[nf.projetoId]);
    texto(confirmacao.id,'Identificador do recebimento');texto(confirmacao.comprovante,'Comprovante');texto(confirmacao.recebedor,'Recebedor físico');
    const anterior=this.s.recebimentos.find(r=>r.id===confirmacao.id);
    const pedido={chave,confirmacao:structuredClone(confirmacao)};
    if(anterior){exigir(JSON.stringify(anterior.pedido)===JSON.stringify(pedido),'Identificador reutilizado com dados diferentes');return structuredClone(anterior);}
    exigir(Array.isArray(confirmacao.itens)&&confirmacao.itens.length,'Recebimento sem itens');
    const ids=new Set();
    const linhas=confirmacao.itens.map(i=>{
      exigir(!ids.has(i.id),'Item repetido no recebimento');ids.add(i.id);quantidade(i.quantidade);
      const item=nf.itens.find(t=>t.id===i.id);exigir(item,'Item não pertence à NF');
      const recebido=this.s.recebimentos.filter(r=>r.chave===chave).reduce((v,r)=>v+(r.itens.find(t=>t.id===i.id)?.quantidade||0),0);
      exigir(recebido+i.quantidade<=item.quantidade,'Quantidade recebida excede NF');
      return {id:i.id,quantidade:i.quantidade};
    });
    const registro={id:confirmacao.id,chave,itens:linhas,pedido,recebedor:confirmacao.recebedor,comprovante:confirmacao.comprovante};
    this.s.recebimentos.push(registro);
    for(const item of linhas)this.s.movimentacoes.push({id:registro.id+':'+item.id,tipo:'entrada',local:'CENTRAL',itemId:item.id,quantidade:item.quantidade,chaveNF:chave});
    nf.status=nf.itens.every(i=>this.s.recebimentos.filter(r=>r.chave===chave).reduce((v,r)=>v+(r.itens.find(t=>t.id===i.id)?.quantidade||0),0)===i.quantidade)?'recebida':'recebida_parcial';
    this.evento(actor,'recebimento_confirmado',registro.id,confirmacao.comprovante);return structuredClone(registro);
  }
  proporAtivo(actor,ativo) {
    acesso(actor,['operacional','patrimonio','frotas'],[ativo.origemId]);
    texto(ativo.id,'ID');texto(ativo.descricao,'Descrição');texto(ativo.origemId,'Origem');
    exigir(['PAT','FRT'].includes(ativo.tipo),'Tipo inválido');exigir(!this.s.ativos.some(a=>a.id===ativo.id),'Ativo duplicado');
    const registro={id:ativo.id,descricao:ativo.descricao,tipo:ativo.tipo,origemId:ativo.origemId,localId:ativo.origemId,pagadorId:ativo.origemId,status:'proposto',codigo:null,custoCentavos:centavos(ativo.valor),proponente:actor.id};
    this.s.ativos.push(registro);this.evento(actor,'ativo_proposto',registro.id,'Conferência pendente');return structuredClone(registro);
  }
  homologarAtivo(actor,id,evidencia) {
    const a=this.ativo(id);acesso(actor,a.tipo==='FRT'?['frotas','patrimonio']:['patrimonio'],[a.origemId]);texto(evidencia,'Evidência');
    exigir(a.status==='proposto','Ativo já homologado');
    a.codigo=a.tipo+'-'+String(++this.s.seq[a.tipo]).padStart(6,'0');a.status='disponivel';this.evento(actor,'ativo_homologado',id,evidencia);return structuredClone(a);
  }
  ativo(id){const a=this.s.ativos.find(x=>x.id===id);exigir(a,'Ativo não encontrado');return a;}
  proporEmprestimo(actor,p) {
    const a=this.ativo(p.ativoId);acesso(actor,['operacional','patrimonio','frotas'],[a.localId]);
    texto(p.id,'ID');texto(p.destinoId,'Destino');texto(p.pagadorId,'Projeto pagador');dataISO(p.devolucaoPrevista);
    exigir(a.status==='disponivel','Ativo indisponível');exigir(p.destinoId!==a.localId,'Destino igual à localização atual');
    exigir(!this.s.emprestimos.some(e=>e.id===p.id||e.ativoId===a.id&&['proposto','aceito','liberado'].includes(e.status)),'Empréstimo pendente ou ativo');
    const e={...structuredClone(p),origemId:a.origemId,localAnterior:a.localId,status:'proposto'};this.s.emprestimos.push(e);this.evento(actor,'emprestimo_proposto',e.id,'Aguardando aceite do destino');return structuredClone(e);
  }
  emprestimo(id){const e=this.s.emprestimos.find(x=>x.id===id);exigir(e,'Empréstimo não encontrado');return e;}
  aceitarEmprestimo(actor,id) {const e=this.emprestimo(id);acesso(actor,['operacional'],[e.destinoId]);exigir(e.status==='proposto','Etapa inválida');e.status='aceito';this.evento(actor,'emprestimo_aceito',id,e.destinoId);}
  liberarEmprestimo(actor,id,comprovante,recebedor) {
    const e=this.emprestimo(id),a=this.ativo(e.ativoId);acesso(actor,['estoque'],[a.localId,e.destinoId,e.pagadorId]);texto(comprovante,'Comprovante');texto(recebedor,'Recebedor');
    exigir(e.status==='aceito'&&a.status==='disponivel','Sem aceite ou ativo indisponível');
    a.localId=e.destinoId;a.pagadorId=e.pagadorId;e.status='liberado';e.recebedor=recebedor;this.evento(actor,'emprestimo_liberado',id,comprovante);
  }
  devolverEmprestimo(actor,id,evidencia) {const e=this.emprestimo(id),a=this.ativo(e.ativoId);acesso(actor,['estoque','patrimonio','frotas'],[a.localId,e.localAnterior]);texto(evidencia,'Evidência');exigir(e.status==='liberado','Empréstimo não liberado');exigir(a.status==='disponivel','Ativo bloqueado exige avaliação');a.localId=e.localAnterior;a.pagadorId=e.localAnterior;e.status='devolvido';this.evento(actor,'emprestimo_devolvido',id,evidencia);}
  bloquear(actor,id,evidencia) {const a=this.ativo(id);acesso(actor,['operacional','patrimonio','frotas'],[a.localId]);texto(evidencia,'Ocorrência');exigir(a.status==='disponivel','Ativo indisponível');a.status='bloqueado';this.evento(actor,'ativo_bloqueado',id,evidencia);}
  liberarAtivo(actor,id,evidencia) {const a=this.ativo(id);acesso(actor,['patrimonio','frotas'],[a.localId]);texto(evidencia,'Evidência');exigir(a.status==='bloqueado','Ativo não bloqueado');a.status='disponivel';this.evento(actor,'ativo_liberado',id,evidencia);}
  solicitarBaixa(actor,p) {
    const a=this.ativo(p.ativoId);acesso(actor,['patrimonio','frotas'],[a.origemId,a.localId]);texto(p.id,'Baixa');texto(p.evidencia,'Evidência');
    exigir(a.codigo&&a.status!=='baixado','Ativo inválido');
    exigir(!this.s.emprestimos.some(e=>e.ativoId===a.id&&['proposto','aceito','liberado'].includes(e.status)),'Resolver empréstimo antes da baixa');
    exigir(!this.s.baixas.some(b=>b.id===p.id||b.ativoId===a.id&&b.status==='pendente'),'Baixa duplicada');
    if(p.limiteDiretoriaCentavos!=null)exigir(Number.isSafeInteger(p.limiteDiretoriaCentavos)&&p.limiteDiretoriaCentavos>=0,'Limite inválido');
    // Without an approved monetary threshold, route to Diretoria instead of assuming one.
    const b={id:p.id,ativoId:a.id,evidencia:p.evidencia,exigeDiretoria:p.limiteDiretoriaCentavos==null||p.critico===true||a.custoCentavos>=p.limiteDiretoriaCentavos,status:'pendente',aprovacoes:[]};
    this.s.baixas.push(b);this.evento(actor,'baixa_solicitada',b.id,p.evidencia);return structuredClone(b);
  }
  aprovarBaixa(actor,id,setor,evidencia) {
    const b=this.s.baixas.find(x=>x.id===id);exigir(b,'Baixa não encontrada');const a=this.ativo(b.ativoId);
    exigir(['patrimonio','financeiro','diretoria'].includes(setor),'Etapa inválida');acesso(actor,setor==='patrimonio'?['patrimonio','frotas']:[setor],[a.origemId,a.localId]);texto(evidencia,'Evidência');
    exigir(b.status==='pendente','Baixa já encerrada');exigir(!b.aprovacoes.some(p=>p.setor===setor),'Etapa já aprovada');
    exigir(!b.aprovacoes.some(p=>p.usuario===actor.id),'Aprovações exigem responsáveis distintos');
    exigir(!this.s.emprestimos.some(e=>e.ativoId===a.id&&['proposto','aceito','liberado'].includes(e.status)),'Resolver empréstimo antes da baixa');
    b.aprovacoes.push({setor,usuario:actor.id,evidencia});
    if(['patrimonio','financeiro',...(b.exigeDiretoria?['diretoria']:[])].every(s=>b.aprovacoes.some(p=>p.setor===s))){a.status='baixado';b.status='aprovada';}
    this.evento(actor,'baixa_aprovacao',id,setor+': '+evidencia);return structuredClone(b);
  }
  registrarOperacao(actor,o) {
    acesso(actor,['financeiro'],[o.projetoId]);texto(o.id,'Operação');
    exigir(!this.s.operacoes.some(x=>x.id===o.id),'Operação duplicada');
    const comprometido=centavos(o.comprometido),realizado=centavos(o.realizado),pago=centavos(o.pago);
    exigir(o.natureza==='depreciacao'?comprometido===0&&pago===0:pago<=realizado&&realizado<=comprometido,'Estágios financeiros inconsistentes');
    if(o.ativoId){const a=this.ativo(o.ativoId);exigir(a.codigo&&a.status!=='baixado','Ativo inválido');exigir(o.projetoId===(o.natureza==='depreciacao'?a.origemId:a.pagadorId),'Projeto de custo incorreto');}
    exigir(['operacional','depreciacao'].includes(o.natureza),'Natureza inválida');
    if(o.natureza==='depreciacao')exigir(o.ativoId&&!o.rateio,'Depreciação exige ativo e projeto de origem');
    if(o.rateio){exigir(!o.ativoId,'Use vínculo direto ou rateio');texto(o.rateio.evidencia,'Documento de rateio');exigir(o.rateio.autorizado===true,'Rateio sem autorização');exigir(Array.isArray(o.rateio.linhas)&&o.rateio.linhas.length>1,'Rateio deve ter ao menos dois projetos');const ids=new Set();let soma=0,somaComp=0,somaPago=0;for(const l of o.rateio.linhas){texto(l.projetoId,'Projeto de rateio');exigir(!ids.has(l.projetoId),'Projeto repetido');ids.add(l.projetoId);acesso(actor,['financeiro'],[l.projetoId]);const r=centavos(l.valor),c=centavos(l.comprometido),p=centavos(l.pago);exigir(p<=r&&r<=c,'Estágios do rateio inconsistentes');soma+=r;somaComp+=c;somaPago+=p;}exigir(soma===realizado&&somaComp===comprometido&&somaPago===pago,'Rateio diverge dos estágios da operação');}
    const registro={...structuredClone(o),comprometido,realizado,pago};this.s.operacoes.push(registro);this.evento(actor,'operacao_registrada',o.id,'Estágios ligados à mesma operação');return structuredClone(registro);
  }
  custos(actor,projetoId) {
    acesso(actor,['financeiro','operacional','patrimonio','frotas','diretoria'],[projetoId]);
    const totais={comprometido:0,realizado:0,pago:0,operacional:0,depreciacao:0,completo:0};
    for(const o of this.s.operacoes){
      let realizado=0;
      if(o.rateio){const l=o.rateio.linhas.find(l=>l.projetoId===projetoId);if(l){realizado=centavos(l.valor);totais.comprometido+=centavos(l.comprometido);totais.pago+=centavos(l.pago);}
      }else if(o.projetoId===projetoId){realizado=o.realizado;if(o.natureza==='operacional'){totais.comprometido+=o.comprometido;totais.pago+=o.pago;}}
      if(o.natureza==='operacional')totais.realizado+=realizado;totais[o.natureza]+=realizado;
    }
    totais.completo=totais.operacional+totais.depreciacao;return totais;
  }
  abrirInventario(actor,i) {acesso(actor,['operacional','patrimonio','frotas'],[i.projetoId]);texto(i.id,'Inventário');exigir(!this.s.inventarios.some(x=>x.id===i.id),'Inventário duplicado');this.s.inventarios.push({id:i.id,projetoId:i.projetoId,status:'aberto',divergencias:structuredClone(i.divergencias||[])});this.evento(actor,'inventario_aberto',i.id,'Sem ajustes automáticos');}
  conferirInventario(actor,id) {const i=this.s.inventarios.find(x=>x.id===id);exigir(i,'Inventário não encontrado');acesso(actor,['operacional'],[i.projetoId]);exigir(i.status==='aberto','Etapa inválida');i.status='conferido';this.evento(actor,'inventario_conferido',id,'Gestor concluiu');}
  homologarInventario(actor,id,evidencia) {const i=this.s.inventarios.find(x=>x.id===id);exigir(i,'Inventário não encontrado');acesso(actor,['patrimonio','frotas'],[i.projetoId]);texto(evidencia,'Evidência');exigir(i.status==='conferido','Inventário sem conferência');exigir(i.divergencias.every(d=>d.responsavel&&d.prazo),'Pendência sem responsável/prazo');i.status=i.divergencias.length?'homologado_com_ressalvas':'homologado';this.evento(actor,'inventario_homologado',id,evidencia);return structuredClone(i);}
  encerrarPendencia(actor,inventarioId,pendenciaId,evidencia,autorizacoes) {
    const i=this.s.inventarios.find(x=>x.id===inventarioId);exigir(i,'Inventário não encontrado');acesso(actor,['patrimonio','frotas'],[i.projetoId]);
    exigir(['homologado','homologado_com_ressalvas'].includes(i.status),'Inventário sem homologação');
    const d=i.divergencias.find(x=>x.id===pendenciaId);exigir(d,'Pendência não encontrada');texto(evidencia,'Evidência');exigir(d.status!=='encerrada','Pendência já encerrada');
    for(const setor of d.autorizacoesExigidas||[]){const registro=autorizacoes?.[setor];exigir(registro&&registro.usuario&&registro.evidencia,'Falta autorização de '+setor);}
    // Approvals must be loaded from authenticated records by the server adapter.
    d.status='encerrada';d.evidenciaEncerramento=evidencia;d.autorizacoes=structuredClone(autorizacoes||{});this.evento(actor,'pendencia_encerrada',pendenciaId,evidencia);
  }
}
const exportsM3={M3Isolado,centavos,acesso,alertasManutencao,dataISO};
if(typeof module!=='undefined')module.exports=exportsM3;else globalThis.M3Regras=exportsM3;
