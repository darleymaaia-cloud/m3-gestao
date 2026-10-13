'use strict';

// Isolated integration adapter. It cannot target the production project.
const LAB_URL = 'https://huovujsybpvfttsjylvs.supabase.co';
function criarPatrimonioAPI(client) {
  if (!client || client.supabaseUrl?.replace(/\/$/, '') !== LAB_URL || typeof client.rpc !== 'function') {
    throw new Error('Este adaptador exige o projeto m3-testes-integracoes');
  }
  async function executar(nome, parametros) {
    // Identity, active profile and project permissions are checked by the RPC.
    // A network failure is surfaced; the caller retains the same request key.
    const { data, error } = await client.rpc(nome, parametros);
    if (error) throw Object.assign(new Error(error.message || 'Operação recusada'), { code: error.code });
    if (typeof data !== 'string' || !/^[0-9a-f-]{36}$/i.test(data)) throw new Error('Resposta inválida do servidor');
    return data;
  }
  return Object.freeze({
    propor({ requisicaoId, projetoId, tipo, descricao, valorCentavos }) {
      if (!requisicaoId || !projetoId || !['PAT','FRT'].includes(tipo) || !descricao?.trim()
        || !Number.isSafeInteger(valorCentavos) || valorCentavos < 0) throw new Error('Proposta inválida');
      return executar('m3_lab_propor_ativo_v2', {
        p_requisicao: requisicaoId, p_projeto: projetoId, p_tipo: tipo,
        p_descricao: descricao.trim(), p_valor_centavos: valorCentavos,
      });
    },
    homologar({ propostaId, evidencia }) {
      if (!propostaId || !evidencia?.trim()) throw new Error('Proposta e evidência obrigatórias');
      return executar('m3_lab_homologar_ativo', { p_proposta: propostaId, p_evidencia: evidencia.trim() });
    },
  });
}
module.exports = { criarPatrimonioAPI };

