// Regras da tela do Renato (design 03/12). Puro: testado com node --test.
// Riscos que o comprador não citou também viram prova (operador 04/12): carcaça, partes metálicas, borrachas.
const ARRANHOES = { id: 'arranhoes', texto: 'Riscos ou arranhões (carcaça, metal, borrachas gastas)?' };
const PERGUNTAS = {
  defeito: [{ id: 'funciona', texto: 'Liga e funciona?' }, { id: 'mau_uso', texto: 'Sinal de queda ou mau uso?' }, ARRANHOES],
  errado: [{ id: 'nosso', texto: 'É o nosso produto?' }, { id: 'variante', texto: 'É a mesma variante do pedido?' }],
  faltando: [{ id: 'vazio', texto: 'O pacote veio vazio?' }, { id: 'caixa_original', texto: 'Veio na caixa original?' }, ARRANHOES],
  avariado: [{ id: 'caixa_envio', texto: 'Caixa de envio amassada ou rasgada?' }, { id: 'danificado', texto: 'Produto danificado?' }, ARRANHOES],
  mudou_ideia: [{ id: 'intacto', texto: 'Está intacto (sem uso)?' }, { id: 'com_caixa', texto: 'Voltou com a caixa?' }, ARRANHOES],
};
export const TIKTOK_CAIXA = 'A política do TikTok não aceita reclamação só de caixa ou plástico de suporte: aprovar o reembolso ou indicar outro motivo real';

// Produto com inspeção própria (brain/10_PRODUCTS/INSPECAO.md, 04/12): os itens dela no lugar da pergunta geral de arranhões.
export function perguntas(grupo, inspecao = []) {
  const base = PERGUNTAS[grupo] || PERGUNTAS.defeito;
  if (!(inspecao || []).length) return base;
  const cap = x => x.charAt(0).toUpperCase() + x.slice(1);
  // Queda/mau uso por último: o Renato marca depois de olhar cada parte (operador 04/12).
  const fim = base.filter(p => p.id === 'mau_uso');
  return [...base.filter(p => p.id !== 'arranhoes' && p.id !== 'mau_uso'),
    ...inspecao.map(i => ({ id: i.id, texto: `${cap(i.texto)}${i.dica ? ` (${i.dica})` : ''}?`, inspecao: true, nome: i.texto, opcoes: i.opcoes || [] })),
    ...fim];
}

export function podeEnviar(ticket, r) {
  const nao = motivo => ({ ok: false, motivo });
  if (r.pendentes > 0) return nao('aguarde terminar o envio dos arquivos');
  if (ticket.video_obrigatorio && !(r.videos > 0)) return nao('vídeo da abertura obrigatório');
  if ((r.faltamPadrao || []).length) return nao('faltam as fotos: ' + r.faltamPadrao.join(', '));
  if (perguntas(ticket.grupo, ticket.inspecao).some(p => !['sim', 'nao'].includes((r.marcacoes || {})[p.id]))) return nao('responda todas as perguntas');
  const semOpcao = perguntas(ticket.grupo, ticket.inspecao).find(p => (p.opcoes || []).length && (r.marcacoes || {})[p.id] === 'sim'
    && !((r.marcacoes || {})[p.id + '_opc'] || []).length);
  if (semOpcao) return nao('marque as opções de: ' + semOpcao.nome);
  if (!['sim', 'nao'].includes(r.estoque)) return nao('marque para onde vai: volta ao estoque ou troca com fornecedor');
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

// Notificação de "chegou" (operador 03/12): o que chegou ontem (a passada das 22h registra); avisa o dia todo e
// expira no dia seguinte, sem acumular.
export function novidade(chegouEm, agora = new Date()) {
  if (!chegouEm) return false;
  const d = new Date(chegouEm), hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  const ontem = new Date(hoje); ontem.setDate(hoje.getDate() - 1);
  return !isNaN(d) && d >= ontem && d < hoje;
}

// 'foto_etiqueta_2.jpg' → 'foto_etiqueta' (o backend nomeia <campo>_<n>.<ext>)
export function campoDoNome(nome) { return String(nome).replace(/_\d+\.[a-z0-9]+$/i, ''); }

// Lupa: pedido ou rastreio contém o termo.
export function buscar(lista, termo) {
  const q = String(termo || '').trim().toUpperCase();
  if (!q) return [];
  return lista.filter(t => [t.pedido, t.rastreio].some(x => String(x || '').toUpperCase().includes(q)));
}

// Senha digitada vale 6 horas no aparelho, renovadas a cada uso (operador 04/12).
export const SESSAO_MIN = 360;
export function sessaoValida(desde, agora = Date.now()) {
  return Number(desde) > 0 && agora - Number(desde) < SESSAO_MIN * 60000;
}

// Rótulo do prazo do Renato (04/12: "Para amanhã" aparecia para o que vence hoje).
export function rotuloPrazo(prazo, agora = new Date()) {
  if (!prazo) return '';
  const d = new Date(prazo); if (isNaN(d)) return '';
  const dia = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const n = Math.round((dia(d) - dia(agora)) / 864e5), hh = d.toTimeString().slice(0, 5);
  if (n <= 0) return `Hoje até ${hh}`;
  if (n === 1) return `Amanhã até ${hh}`;
  return `Até ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${hh}`;
}

// Contador ao vivo até o alvo do ticket (operador 04/12): desce até zerar.
export function falta(alvo, agora = new Date()) {
  if (!alvo) return '';
  const ms = new Date(alvo) - agora; if (isNaN(ms)) return '';
  if (ms <= 0) return 'vencido';
  const min = Math.floor(ms / 60000), d = Math.floor(min / 1440), hh = Math.floor((min % 1440) / 60), mm = min % 60;
  if (d) return `faltam ${d} dia${d > 1 ? 's' : ''} ${hh}h`;
  return hh ? `faltam ${hh}h ${mm}min` : `faltam ${mm}min`;
}
