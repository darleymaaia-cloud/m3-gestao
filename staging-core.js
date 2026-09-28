'use strict';
(function(root){
 const KEY='m3.staging.suprimentos.v1';
 const clone=x=>JSON.parse(JSON.stringify(x));
 const ensure=(condition,message)=>{if(!condition)throw new Error(message);};
 const amount=x=>{const n=Number(x);ensure(Number.isFinite(n)&&n>=0,'Informe uma quantidade válida, maior ou igual a zero.');return n;};
 function seed(){
  const s={version:1,revision:0,sequence:20,items:[{id:'papel',name:'Papel A4 • resma',unit:'resma',stock:24},{id:'luva',name:'Luva de proteção',unit:'par',stock:8},{id:'alcool',name:'Álcool 70%',unit:'litro',stock:0},{id:'saco',name:'Saco de lixo 100 L',unit:'pacote',stock:60}],projects:[{id:'embrapa',name:'EMBRAPA',contract:'CT-013/2026',manager:'Ana Souza',quota:{papel:40,luva:20,alcool:30,saco:50},used:{papel:10,luva:5,alcool:0,saco:8}},{id:'pmb',name:'Prefeitura Municipal',contract:'CT-012/2026',manager:'Carlos Lima',quota:{papel:25,luva:15,alcool:20,saco:80},used:{papel:5,luva:2,alcool:3,saco:20}},{id:'sede',name:'Sede Administrativa',contract:'CT-011/2026',manager:'Marina Alves',quota:{papel:60,luva:10,alcool:15,saco:30},used:{papel:8,luva:0,alcool:2,saco:4}}],requests:[],purchases:[],audit:[]};
  s.requests=[{id:'REQ-001',project:'embrapa',status:'Pendente',date:'2026-09-28',lines:[{item:'papel',qty:12,fulfilled:0,procured:0},{item:'luva',qty:25,fulfilled:0,procured:0},{item:'alcool',qty:10,fulfilled:0,procured:0}]},{id:'REQ-002',project:'pmb',status:'Pendente',date:'2026-09-28',lines:[{item:'saco',qty:15,fulfilled:0,procured:0}]}];
  const statuses=['Aberta','Em cotação','Aguardando aprovação','Aprovada','Enviado ao Financeiro','Finalizada'];
  statuses.forEach((status,i)=>{const p={id:'SC-00'+(i+1),request:null,project:i%2?'pmb':'embrapa',status,lines:[{item:'alcool',qty:5+i},{item:'luva',qty:3+i}],quotes:[],attachments:[],order:null};
   if(i>0)p.quotes=[{item:'alcool',supplier:'Fornecedor Alfa (fictício)',price:12.5,attachment:'Proposta Alfa — simulado'},{item:'alcool',supplier:'Fornecedor Beta (fictício)',price:11.8,attachment:'Proposta Beta — simulado'},{item:'luva',supplier:'Fornecedor Alfa (fictício)',price:8.9,attachment:'Proposta Alfa — simulado'},{item:'luva',supplier:'Fornecedor Beta (fictício)',price:9.2,attachment:'Proposta Beta — simulado'}];
   if(i>1){p.order=makeOrder(p,'OC-00'+(i+1));if(i>2)p.order.approval={name:'Diretor Financeiro (demonstração)',date:'2026-09-28'};}
   if(i>3)p.sentAt='2026-09-28';if(i===5){p.attachments=[{type:'NF',name:'NF-006.pdf (simulado)'},{type:'Boleto',name:'Boleto-006.pdf (simulado)'}];p.finishedAt='2026-09-28';}s.purchases.push(p);
  });return s;
 }
 function winners(p){return p.lines.map(l=>{const offers=p.quotes.filter(q=>q.item===l.item).sort((a,b)=>a.price-b.price||a.supplier.localeCompare(b.supplier));ensure(offers.length,'Inclua ao menos uma cotação para cada item.');return {...l,supplier:offers[0].supplier,price:offers[0].price,total:Math.round(l.qty*offers[0].price*100)/100};});}
 function makeOrder(p,id){const lines=winners(p);return {id,lines,total:Math.round(lines.reduce((a,l)=>a+l.total,0)*100)/100,approval:null};}
 function execute(state,role,action,data={}){
  const s=clone(state);const allow=roles=>ensure(roles.includes(role),'Seu perfil não permite esta ação.');
  const id=prefix=>prefix+'-'+(++s.sequence).toString().padStart(3,'0');
  const purchase=()=>{const p=s.purchases.find(x=>x.id===data.id);ensure(p,'Solicitação de compra não encontrada.');return p;};
  if(action==='request'){
   allow(['gestor']);const project=s.projects.find(p=>p.id===data.project);ensure(project,'Projeto inválido.');
   const lines=s.items.map(i=>({item:i.id,qty:amount(data.quantities?.[i.id]??0),fulfilled:0,procured:0})).filter(l=>l.qty>0);ensure(lines.length,'Selecione ao menos um item com quantidade maior que zero.');
   s.requests.unshift({id:id('REQ'),project:project.id,status:'Pendente',date:new Date().toISOString(),lines});
  }else if(action==='fulfill'||action==='purchase'){
   allow(['estoque']);const r=s.requests.find(x=>x.id===data.id);ensure(r,'Requisição não encontrada.');
   if(action==='fulfill'){let delivered=0;r.lines.forEach(l=>{const item=s.items.find(i=>i.id===l.item);const n=Math.min(item.stock,l.qty-l.fulfilled-l.procured);if(n>0){item.stock-=n;l.fulfilled+=n;s.projects.find(p=>p.id===r.project).used[l.item]+=n;delivered+=n;}});ensure(delivered>0,'Nenhum saldo disponível para atender esta requisição.');}
   else{const lines=r.lines.map(l=>({item:l.item,qty:l.qty-l.fulfilled-l.procured})).filter(l=>l.qty>0);ensure(lines.length,'Não há faltantes para converter.');ensure(lines.every(l=>s.items.find(i=>i.id===l.item).stock===0),'Atenda primeiro os itens disponíveis no estoque.');lines.forEach(l=>{r.lines.find(x=>x.item===l.item).procured+=l.qty;});s.purchases.unshift({id:id('SC'),request:r.id,project:r.project,status:'Aberta',lines,quotes:[],attachments:[],order:null});}
   r.status=r.lines.every(l=>l.fulfilled===l.qty)?'Atendida':r.lines.every(l=>l.fulfilled+l.procured===l.qty)?'Encaminhada a Compras':'Parcial';
  }else if(action==='quote'){
   allow(['compras']);const p=purchase();ensure(['Aberta','Em cotação'].includes(p.status),'Cotações encerradas para esta solicitação.');ensure(p.lines.some(l=>l.item===data.item),'Item inválido.');const price=amount(data.price);ensure(price>0,'O preço deve ser maior que zero.');ensure(typeof data.supplier==='string'&&data.supplier.trim(),'Informe o fornecedor.');
   const q={item:data.item,supplier:data.supplier.trim().slice(0,100),price:Math.round(price*100)/100,attachment:data.attachment?'Proposta de '+data.supplier.trim().slice(0,100)+' (simulada)':null};ensure(q.price>0,'Preço mínimo: R$ 0,01.');const index=p.quotes.findIndex(x=>x.item===q.item&&x.supplier===q.supplier);if(index<0)p.quotes.push(q);else p.quotes[index]=q;p.status='Em cotação';
  }else if(action==='order'){
   allow(['compras']);const p=purchase();ensure(['Aberta','Em cotação'].includes(p.status),'Esta OC já foi gerada.');p.order=makeOrder(p,id('OC'));p.status='Aguardando aprovação';
  }else if(action==='approve'){
   allow(['diretor']);const p=purchase();ensure(p.status==='Aguardando aprovação','Esta OC não aguarda aprovação.');p.order.approval={name:'Diretor Financeiro (demonstração)',date:new Date().toISOString()};p.status='Aprovada';
  }else if(action==='send'){
   allow(['compras']);const p=purchase();ensure(p.status==='Aprovada'&&p.order.approval,'A OC precisa do Dar OK do Diretor Financeiro.');p.status='Enviado ao Financeiro';p.sentAt=new Date().toISOString();
  }else if(action==='attach'){
   allow(['compras']);const p=purchase();ensure(p.status==='Enviado ao Financeiro','Anexe documentos após o envio ao Financeiro.');ensure(['NF','Boleto'].includes(data.type),'Tipo de documento inválido.');ensure(!p.attachments.some(a=>a.type===data.type),'Este documento já foi anexado.');p.attachments.push({type:data.type,name:data.type+'-'+p.id+'.pdf (simulado)'});
  }else if(action==='finish'){
   allow(['compras']);const p=purchase();ensure(p.status==='Enviado ao Financeiro','Envie ao Financeiro antes de finalizar.');ensure(['NF','Boleto'].every(t=>p.attachments.some(a=>a.type===t)),'Anexe NF e Boleto simulados antes de finalizar.');p.status='Finalizada';p.finishedAt=new Date().toISOString();
  }else throw new Error('Ação desconhecida.');
  s.revision++;s.audit.unshift({date:new Date().toISOString(),role,action,reference:data.id||s.requests[0]?.id});return s;
 }
 root.M3Mock={KEY,seed,execute,winners};if(typeof module!=='undefined')module.exports=root.M3Mock;
})(globalThis);
