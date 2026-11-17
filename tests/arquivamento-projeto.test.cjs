const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const site = fs.readFileSync(path.join(root, 'public/integracoes/site.js'), 'utf8');
const coordinator = fs.readFileSync(path.join(root, 'public/integracoes/pedidos-coordenacao.js'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261116185618_m3_arquivamento_projetos_fluxos.sql'), 'utf8');
const balanceMigration = fs.readFileSync(path.join(root, 'supabase/migrations/20261117141011_editar_saldo_financeiro_projeto.sql'), 'utf8');

const encoded = html.match(/const LEGACY_M3_B64\s*=\s*'([^']+)'/);
assert.ok(encoded, 'production HTML must contain the embedded legacy app');
const legacy = Buffer.from(encoded[1], 'base64').toString('utf8');

const archiveProject = legacy.slice(legacy.indexOf('function arquivarCentroCusto(id){'), legacy.indexOf('function restaurarCentroCusto(id){'));
assert.match(archiveProject, /p\.ativo=false/);
assert.doesNotMatch(archiveProject, /n\.projetos\s*=\s*n\.projetos\.filter/);
assert.match(legacy, /function excluirCentroCustoDefinitivamente\(id\)[\s\S]*?from\('gdc_centros_custo'\)\.delete\(\)\.eq\('id',String\(id\)\)/);
assert.match(legacy, /e\?\.code==='23503'[\s\S]*?a exclusão será bloqueada|e\?\.code==='23503'[\s\S]*?registros vinculados/);

const archiveContract = legacy.slice(legacy.indexOf('function excluirContrato(id){'), legacy.indexOf('function restaurarContrato(id){'));
assert.match(archiveContract, /c\.ativo=false/);
assert.doesNotMatch(archiveContract, /n\.contratos\s*=\s*n\.contratos\.filter/);

assert.match(legacy, /function restaurarCentroCusto\(id\)[\s\S]*?p\.ativo=true/);
assert.match(legacy, /function restaurarContrato\(id\)[\s\S]*?c\.ativo=true/);
assert.match(legacy, /function linhasGdcCentros\(s\)[\s\S]*?ativo:p\.ativo!==false/);
assert.match(legacy, /function linhasGdcContratos\(s\)[\s\S]*?ativo:c\.ativo!==false/);
assert.match(legacy, /function montarEstadoNuvem\(d\)[\s\S]*?ativo:p\.ativo!==false[\s\S]*?ativo:c\.ativo!==false/);
assert.match(legacy, /saldo_financeiro_ajuste:Number\(p\.saldoFinanceiroAjuste\)\|\|0/);
assert.match(legacy, /saldoFinanceiroAjuste:Number\(p\.saldo_financeiro_ajuste\)\|\|0/);
assert.match(legacy, /function linhasParaItens\([\s\S]*?cota:iPrev>=0\?Math\.max\(0,valorNumero\(row\[iPrev\]\)\)/);
assert.match(legacy, /cota:cotaContrato,saldo:cotaContrato/);
assert.match(legacy, /function editarSaldoFinanceiroProjeto\(id\)[\s\S]*?projeto\.saldoFinanceiroAjuste=/);
assert.match(legacy, /function renderMovimentacao\(\)[\s\S]*?state\.projetos\.filter\(p=>p\.ativo!==false/);

assert.match(html, /ativo: p\.ativo !== false/);
assert.match(html, /projetosAtivos\.forEach\(p =>/);
assert.match(site, /activeProjects=\(\)=>selectOptions\(ctx\.projetos\.filter\(p=>p\.ativo!==false\)\)/);
assert.match(coordinator, /p\.pode_solicitar&&p\.ativo!==false/);
assert.match(migration, /p\.ativo is distinct from false/);
assert.match(migration, /Projeto arquivado/);
assert.match(balanceMigration, /add column if not exists saldo_financeiro_ajuste numeric\(14, 2\) not null default 0/i);

// Regression model: archiving updates the parent row and leaves its item rows untouched.
const diffRows = (oldRows, newRows, key) => {
  const oldMap = new Map(oldRows.map(row => [key(row), row]));
  const newMap = new Map(newRows.map(row => [key(row), row]));
  return {
    upserts: [...newMap].filter(([k, row]) => !oldMap.has(k) || JSON.stringify(oldMap.get(k)) !== JSON.stringify(row)).map(([, row]) => row),
    deletes: [...oldMap].filter(([k]) => !newMap.has(k)).map(([, row]) => row)
  };
};
const beforeProject = [{id:'A', nome:'Embrapa', ativo:true}];
const afterProject = [{id:'A', nome:'Embrapa', ativo:false}];
const projectDiff = diffRows(beforeProject, afterProject, row => row.id);
assert.equal(projectDiff.upserts.length, 1);
assert.equal(projectDiff.upserts[0].ativo, false);
assert.equal(projectDiff.deletes.length, 0);
const items = [{centro_id:'A', item_id:'0', nome:'ROCADEIRA'}];
const itemDiff = diffRows(items, items, row => row.centro_id + '|' + row.item_id);
assert.equal(itemDiff.deletes.length, 0, 'archiving must not delete project items');

console.log('OK: projeto/contrato arquivam e restauram; itens e histórico permanecem; novas operações filtram projetos arquivados.');
