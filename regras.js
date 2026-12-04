// Regras da tela do Renato (design 03/12). Puro: testado com node --test.
const PERGUNTAS = {
  defeito: [{ id: 'funciona', texto: 'Liga e funciona?' }, { id: 'mau_uso', texto: 'Sinal de queda ou mau uso?' }],
  errado: [{ id: 'nosso', texto: 'É o nosso produto?' }, { id: 'variante', texto: 'É a mesma variante do pedido?' }],
  faltando: [{ id: 'vazio', texto: 'O pacote veio vazio?' }, { id: 'caixa_original', texto: 'Veio na caixa original?' }],
  avariado: [{ id: 'caixa_envio', texto: 'Caixa de envio amassada ou rasgada?' }, { id: 'danificado', texto: 'Produto danificado?' }],
  mudou_ideia: [{ id: 'intacto', texto: 'Está intacto (sem uso)?' }, { id: 'com_caixa', texto: 'Voltou com a caixa?' }],
};
export const TIKTOK_CAIXA = 'A política do TikTok não aceita reclamação só de caixa ou plástico de suporte: aprovar o reembolso ou indicar outro motivo real';

export function perguntas(grupo) { return PERGUNTAS[grupo] || PERGUNTAS.defeito; }

export function podeEnviar(ticket, r) {
  const nao = motivo => ({ ok: false, motivo });
  if (r.pendentes > 0) return nao('aguarde terminar o envio dos arquivos');
  if (ticket.video_obrigatorio && !(r.videos > 0)) return nao('vídeo da abertura obrigatório');
  if ((r.faltamPadrao || []).length) return nao('faltam as fotos: ' + r.faltamPadrao.join(', '));
  if (perguntas(ticket.grupo).some(p => !['sim', 'nao'].includes((r.marcacoes || {})[p.id]))) return nao('responda todas as perguntas');
  if (!['sim', 'nao'].includes(r.estoque)) return nao('marque se volta ao estoque');
  const falta = (r.faltando || []).map(x => x.toLowerCase());
  // caixa e plástico interno andam juntos (operador 03/12): faltar só isso no TikTok não vale reclamação
  const resto = falta.filter(x => !['caixa', 'plástico interno', 'plastico interno'].includes(x));
  if (ticket.plataforma === 'tiktok' && falta.length && !resto.length && !(r.outro || '').trim()) return nao(TIKTOK_CAIXA);
  return { ok: true };
}

const PADRAO = [['foto_etiqueta', 'etiqueta'], ['foto_mesa', 'mesa'], ['foto_close', 'close']];

// Arquivos do rascunho → contagem para podeEnviar (só 'ok' conta; 'enviando' bloqueia).
export function resumoArquivos(arquivos) {
  const ok = arquivos.filter(a => a.estado === 'ok');
  return { fotos: ok.filter(a => a.tipo.startsWith('image')).length, videos: ok.filter(a => a.tipo.startsWith('video')).length,
    pendentes: arquivos.filter(a => a.estado === 'enviando').length,
    faltamPadrao: PADRAO.filter(([c]) => !ok.some(a => a.campo === c)).map(([, n]) => n) };
}

// Bolinha de "chegou" (operador 03/12): pacote que chegou ontem ou hoje (hora local do celular); no dia seguinte expira.
export function novidade(chegouEm, agora = new Date()) {
  if (!chegouEm) return false;
  const d = new Date(chegouEm), ontem = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() - 1);
  return !isNaN(d) && d >= ontem && d <= agora;
}

// Senha digitada vale 1 hora no aparelho (operador 03/12: não pedir a cada volta à página).
export const SESSAO_MIN = 60;
export function sessaoValida(desde, agora = Date.now()) {
  return Number(desde) > 0 && agora - Number(desde) < SESSAO_MIN * 60000;
}
