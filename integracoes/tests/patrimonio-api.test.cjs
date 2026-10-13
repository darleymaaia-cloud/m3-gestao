const { test } = require('node:test');
const assert = require('node:assert/strict');
const { criarPatrimonioAPI } = require('../src/patrimonio-api.cjs');
const id = '10000000-0000-4000-8000-000000000001';
const proposta = { requisicaoId: id, projetoId: id, tipo: 'PAT', descricao: ' Equipamento ', valorCentavos: 1200 };
const cliente = rpc => ({ supabaseUrl: 'https://huovujsybpvfttsjylvs.supabase.co', rpc });
test('adaptador recusa produção e destinos desconhecidos', () => {
  for (const host of ['https://ugbmbvqcvthgboucqtcz.supabase.co', 'https://outro.example'])
    assert.throws(() => criarPatrimonioAPI({ supabaseUrl: host, rpc() {} }));
});
test('RPC envia chave persistente e não aceita autoria fornecida pelo navegador', async () => {
  const calls = [];
  const api = criarPatrimonioAPI(cliente(async (...args) => { calls.push(args); return { data: id }; }));
  assert.equal(await api.propor({ ...proposta, usuarioId: 'admin', setor: 'admin' }), id);
  assert.deepEqual(calls, [['m3_lab_propor_ativo_v2', { p_requisicao: id, p_projeto: id, p_tipo: 'PAT', p_descricao: 'Equipamento', p_valor_centavos: 1200 }]]);
});
test('falha de rede não dispara gravação extra; repetição conserva a chave', async () => {
  const calls = []; let fail = true;
  const api = criarPatrimonioAPI(cliente(async (...args) => { calls.push(args); if (fail) throw new Error('Rede'); return { data: id }; }));
  await assert.rejects(api.propor(proposta), /Rede/);
  assert.equal(calls.length, 1);
  fail = false; assert.equal(await api.propor(proposta), id);
  assert.deepEqual(calls[0], calls[1]);
});
test('negativa de permissão e conflito de chave são propagados', async () => {
  for (const code of ['42501', '23514']) {
    const api = criarPatrimonioAPI(cliente(async () => ({ error: { code, message: 'Recusado' } })));
    await assert.rejects(api.propor(proposta), error => error.code === code);
  }
});
test('valores inválidos e evidência vazia não chegam à rede', () => {
  const api = criarPatrimonioAPI(cliente(() => assert.fail('Não chamar a rede')));
  for (const valorCentavos of [-1, 1.1, NaN]) assert.throws(() => api.propor({ ...proposta, valorCentavos }));
  assert.throws(() => api.homologar({ propostaId: id, evidencia: ' ' }));
});

