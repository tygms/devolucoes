// Tela do Renato (design 03/12). Dados: backend Apps Script (CONTRATO.md). Nada de dado do comprador aqui.
import { abrirCamera } from './camera.js?v=202612042128';
import { buscar, campoDoNome, novidade, perguntas, podeEnviar, resumoArquivos, rotuloPrazo, sessaoValida, falta } from './regras.js?v=202612042128';

const API = 'https://script.google.com/macros/s/AKfycbxtEOzAMY1nbEFzHWWwwqafz8I38sEYDo7k69J7G4dbZhy1SGYMvHSwgcl8awXonbYz/exec';  // backend Apps Script (Task 4)
const app = document.getElementById('app');
const status = document.getElementById('status');
// só elementos e textos na tela (03/12: null/[object …] apareciam escritos)
const montar = (...xs) => app.replaceChildren(...xs.flat(2).filter(x => x != null && x !== false && !(x instanceof Event)));
const CAMPOS = [
  { id: 'foto_etiqueta', texto: '1. Pacote fechado com a etiqueta', modo: 'foto' },
  { id: 'video_abertura', texto: '2. Vídeo da abertura (até 30 s)', modo: 'video' },
  { id: 'foto_mesa', texto: '3. Tudo em cima da mesa', modo: 'foto' },
  { id: 'foto_close', texto: '4. Close do problema / do teste', modo: 'foto' },
];
const NOMES_CAMPO = { foto_etiqueta: 'Etiqueta', video_abertura: 'Vídeo da abertura', foto_mesa: 'Mesa', foto_close: 'Close',
  foto_extra: 'Extra', foto_caixa: 'Caixa', foto_produto: 'Produto' };
// senha vale 6 horas no aparelho, renovadas a cada uso (operador 04/12)
let senha = sessaoValida(guardado('senha_em')) ? (guardado('senha') || '') : '';
const DISP = guardado('disp') || (() => { const d = Math.random().toString(36).slice(2) + Date.now().toString(36); guardar('disp', d); return d; })();
let dados = { tickets: [], respondidos: [], respostas: {}, nao_identificadas: [] };
let filtro = 'todos';
let atual = null;       // tela aberta (redesenho só nela)
let saindo = null;      // ticket que acabou de ser respondido: anima indo para Respondidas
const DESTRAVADOS = new Set();  // respondidas que o Renato abriu o cadeado para retificar
const RASCUNHOS = new Map();    // um rascunho por devolução, em memória (revisão 03/12: nada se perde entre redesenhos)
const CAPTURAS = new Map();     // arquivo capturado ainda não enviado (ex.: senha trocou): reenviado ao entrar de novo

function guardado(k, s = localStorage) { try { return s.getItem(k); } catch (e) { return null; } }
function guardar(k, v, s = localStorage) { try { v == null ? s.removeItem(k) : s.setItem(k, v); } catch (e) {} }
const h = (tag, attrs = {}, ...filhos) => { const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k.startsWith('on') ? e[k] = v : e.setAttribute(k, v);
  for (const f of filhos.flat(Infinity)) if (f != null && f !== false && !(f instanceof Event)) e.append(f.nodeType ? f : String(f)); return e; };
const quando = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); };

// Voltar do Android e deslizar o dedo para o lado (operador 03/12): fecha câmera/janela ou volta à lista, sem sair do site.
let porVoltar = false, ignorar = 0;
const empilhar = () => history.pushState({ p: 1 }, '');
const desempilhar = () => { if (history.state && history.state.p) { ignorar++; history.back(); } };
history.replaceState(null, '');
window.addEventListener('popstate', () => {
  if (ignorar) { ignorar--; return; }
  const cam = document.querySelector('.cam-fechar, .cam-erro button');
  if (cam) { porVoltar = true; cam.click(); return; }
  const m = document.querySelector('.modal'); if (m) { m.remove(); return; }
  if (atual) telaLista();
});
let toque = null;
document.addEventListener('touchstart', e => { toque = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
document.addEventListener('touchend', e => {
  if (!toque || document.querySelector('.cam')) return;
  const dx = e.changedTouches[0].clientX - toque[0], dy = e.changedTouches[0].clientY - toque[1]; toque = null;
  if (dx > 90 && Math.abs(dy) < 60 && history.state && history.state.p) history.back();
}, { passive: true });
async function camera(modo) { empilhar(); const cap = await abrirCamera(modo); if (porVoltar) porVoltar = false; else desempilhar(); return cap; }
const abrirTicket = t => { empilhar(); telaTicket(t); };
const voltarLista = () => { desempilhar(); telaLista(); };
function abrirModal(...conteudo) {
  empilhar();
  const fechar = () => { m.remove(); desempilhar(); };
  const m = h('div', { class: 'modal', onclick: e => { if (e.target === m) fechar(); } }, h('div', { class: 'card' }, ...conteudo));
  document.body.append(m);
  return fechar;
}

async function post(acao, corpo = {}) {
  const r = await fetch(API, { method: 'POST', body: JSON.stringify({ acao, senha, dispositivo: DISP, ...corpo }) });
  const j = await r.json();
  if (j.erro === 'senha' || j.erro === 'bloqueado') { guardar('senha', null); guardar('senha_em', null); senha = ''; throw new Error(j.erro); }
  if (j.erro) throw new Error(j.erro);
  guardar('senha', senha); guardar('senha_em', String(Date.now()));
  return j;
}

function telaSenha(msg = '') {
  atual = null; topo(false); status.textContent = '';
  const inp = h('input', { type: 'tel', inputmode: 'numeric', maxlength: '6', placeholder: 'Senha do dia (6 números)' });
  montar(h('img', { src: 'logo.png?v=202612040047', alt: 'Logo', class: 'logo' }), h('div', { class: 'card' }, h('h2', {}, 'Entrar'),
    h('p', { class: 'sub' }, 'A senha do dia está no PDF das 6h.'), inp, msg && h('p', { class: 'erro' }, msg),
    h('button', { class: 'enviar', onclick: async () => { senha = inp.value.trim(); try { await carregar(); reenviarPendentes(); }
      catch (e) { telaSenha(e.message === 'bloqueado' ? 'Este celular foi bloqueado por senha errada. Peça o desbloqueio.' : 'Senha errada.'); } } }, 'Entrar')));
}

async function carregar() {
  status.textContent = 'carregando…';
  const j = await post('listar');
  dados = { respostas: {}, nao_identificadas: [], ...j };
  status.textContent = ''; topo(true); telaLista();
}

const NOMES = { shopee: 'Shopee', tiktok: 'TikTok', mercadolivre: 'Mercado Livre' };
const TAG = { nao_localizada: 'URGENTE', urgente: 'URGENTE', amanha: 'Para amanhã', semana: 'Esta semana', depois: 'Depois', a_caminho: 'A caminho' };
const respondida = t => !!dados.respostas[t.uid];
// Urgente (operador 04/12): o dia de folga do Renato já passou; o prazo que aparece é o da plataforma. Texto do operador,
// para dar urgência à conferência.
const FATAL = 'PRAZO FATAL · já passou o dia e foi pedido adiamento';
const fatal = t => t.faixa === 'urgente' && !respondida(t) ? h('div', { class: 'fatal' }, '⚠ ' + FATAL) : null;
// Etiqueta do prazo com contador ao vivo (operador 04/12): desce até zerar; atualiza a cada 30 s.
// Duas linhas (04/12: em uma só a etiqueta empurrava o card no Android): o dia/urgência em cima, o contador embaixo.
const prefixo = t => ['urgente', 'nao_localizada'].includes(t.faixa) || !t.prazo ? TAG[t.faixa] : rotuloPrazo(t.prazo);
const etiqueta = (t, attrs = {}) => t.faixa === 'a_caminho' ? h('span', { class: 'tag a_caminho', ...attrs }, 'A caminho')
  : h('span', { class: 'tag ' + t.faixa, ...attrs }, h('span', {}, prefixo(t)),
      h('span', { class: 'vivo', 'data-alvo': t.alvo || '' }, t.alvo ? falta(t.alvo) : t.contador));
setInterval(() => document.querySelectorAll('.vivo[data-alvo]').forEach(e => { if (e.dataset.alvo) e.textContent = falta(e.dataset.alvo); }), 30000);
const chegaram = () => dados.tickets.filter(t => novidade(t.chegou_em));
// Não identificada vira "ticket" de histórico: rastreio no lugar do pedido.
const comoTicket = n => ({ uid: 'ni:' + (n.id || n.em), pedido: n.rastreio || 'Sem rastreio', rastreio: n.rastreio, ni: n });

// Sino e lupa no topo (operador 03/12)
function topo(ligado) {
  const sino = document.getElementById('sino'), lupa = document.getElementById('lupa'), caixa = document.getElementById('estoque');
  sino.hidden = lupa.hidden = caixa.hidden = !ligado;
  if (!ligado) return;
  caixa.onclick = abrirEstoque;
  const n = chegaram().length, b = sino.querySelector('.badge');
  b.textContent = n; b.hidden = !n; sino.classList.toggle('tem', !!n);
  sino.onclick = () => { const fechar = abrirModal(h('b', {}, '🔔 Chegaram ontem'),
    chegaram().length ? chegaram().map(t => h('div', { class: 'aviso', onclick: () => { fechar(); abrirTicket(t); } },
      h('span', { class: 'ponto' }), `Pedido ${t.pedido} chegou`, h('div', { class: 'sub' }, `${NOMES[t.plataforma]} · ${t.produto}`)))
      : h('p', { class: 'sub' }, 'Nenhum pacote novo de ontem.')); };
  lupa.onclick = () => {
    const res = h('div', {}), inp = h('input', { type: 'text', placeholder: 'Número do pedido ou rastreio', oninput: () => {
      const todos = [...dados.tickets, ...dados.nao_identificadas.map(comoTicket)];
      res.replaceChildren(...buscar(todos, inp.value).slice(0, 20).map(t => h('div', { class: 'aviso', onclick: () => {
        fechar(); t.ni ? (empilhar(), telaNi(t.ni)) : abrirTicket(t); } },
        h('b', {}, t.pedido), h('div', { class: 'sub' }, t.ni ? 'Devolução não identificada' : `${NOMES[t.plataforma]} · ${respondida(t) ? 'respondida' : TAG[t.faixa]}`))));
    } });
    const fechar = abrirModal(h('b', {}, '🔍 Buscar'), inp, res);
    setTimeout(() => inp.focus(), 50);
  };
}

// Item da Central de Estoque (SKU base, operador 04/12): vem do ticket; quando não dá para saber (ex.: Alaxe
// "aleatória"), o Renato escolhe a variante que voltou.
function itemEscolhido(t, r) {
  const id = r.item_id || t.item_id || '';
  const op = (t.item_opcoes || []).find(o => o.id === id);
  return { item_id: id, item_nome: op ? op.nome : (t.item_nome || '') };
}
function campoItem(t, r, salvar) {
  const ops = t.item_opcoes || [];
  if (!ops.length) return null;
  const sel = h('select', { onchange: e => { r.item_id = e.target.value; salvar(); } }, h('option', { value: '' }, 'Escolha a variante que voltou…'),
    ...ops.map(o => { const op = h('option', { value: o.id }, o.nome); if (o.id === (r.item_id || t.item_id)) op.selected = true; return op; }));
  return h('div', { class: 'campo' }, h('b', {}, 'Item do estoque'), sel);
}

// Caixinha 📦 (operador 04/12): o que o Renato mandou para o estoque e para troca; "Enviei ao fornecedor".
// Vai para a Central de Estoque às 22h. Respostas antigas sem produto ficam como "produto não informado".
function abrirEstoque() {
  // chave = item do estoque (SKU base); resposta antiga sem item usa o texto do anúncio
  const chave = o => o.item_id || `${o.produto || 'produto não informado'}|${o.variante || ''}`;
  const nome = o => o.item_nome || `${o.produto || 'produto não informado'}${o.variante ? ' · ' + o.variante : ''}`;
  const resp = Object.values(dados.respostas || {}).filter(o => !o.nao_recebido);
  const grupos = (lista) => lista.reduce((a, o) => { const k = chave(o); (a[k] ||= { nome: nome(o), qtd: 0, base: o }).qtd += Number(o.quantidade) || 1; return a; }, {});
  const voltou = grupos(resp.filter(o => o.estoque === 'sim'));
  const troca = grupos(resp.filter(o => o.estoque === 'nao'));
  const env = dados.envios || [], pubEm = (dados.estoque || {}).em || '';
  for (const e of env) for (const l of e.linhas || []) if (l.origem !== 'negado' && troca[chave(l)]) troca[chave(l)].qtd -= Number(l.qtd) || 0;
  const negados = ((dados.estoque || {}).negados || []).map(n => ({ ...n, qtd: n.qtd - env.filter(e => e.em > pubEm)
    .flatMap(e => e.linhas || []).filter(l => l.origem === 'negado' && l.item_id === n.item_id).reduce((a, l) => a + (Number(l.qtd) || 0), 0) })).filter(n => n.qtd > 0);
  const pend = Object.entries(troca).filter(([, g]) => g.qtd > 0);
  const lista = (gs) => gs.length ? gs.map(g => h('div', { class: 'campo' }, h('span', {}, g.nome, g.extra ? h('div', { class: 'sub' }, g.extra) : null), h('b', {}, String(g.qtd))))
    : h('p', { class: 'sub' }, 'Nada.');
  const enviar = () => {
    const forn = h('input', { type: 'text', placeholder: 'Nome do fornecedor' });
    const qs = [...pend.map(([k, g]) => ({ nome: g.nome, max: g.qtd, linha: { item_id: g.base.item_id || '', item_nome: g.base.item_nome || '', produto: g.base.produto || '', variante: g.base.variante || '', origem: 'troca' } })),
      ...negados.map(n => ({ nome: `${n.item_nome} (negado: ${(n.tentativas || []).join(', ')})`, max: n.qtd, linha: { item_id: n.item_id, item_nome: n.item_nome, origem: 'negado' } }))]
      .map(x => ({ ...x, inp: h('input', { type: 'tel', inputmode: 'numeric', placeholder: `até ${x.max}`, style: 'width:90px' }) }));
    const msg = h('p', { class: 'erro' });
    const bt = h('button', { class: 'enviar', onclick: async () => {
      const linhas = qs.map(x => ({ ...x.linha, qtd: parseInt(x.inp.value, 10) || 0, max: x.max })).filter(x => x.qtd > 0);
      if (!forn.value.trim()) { msg.textContent = 'Escreva o fornecedor.'; return; }
      if (!linhas.length) { msg.textContent = 'Coloque a quantidade de pelo menos um item.'; return; }
      if (linhas.some(x => x.qtd > x.max)) { msg.textContent = 'Quantidade maior do que tem para troca.'; return; }
      bt.disabled = true; bt.textContent = 'enviando…';
      try {
        const id = 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const env1 = { id, fornecedor: forn.value.trim(), linhas: linhas.map(({ max, ...l }) => l) };
        const r = await post('envio_fornecedor', env1);
        (dados.envios = dados.envios || []).push({ ...env1, codigo: r.codigo, uid: id, em: new Date().toISOString() }); fechar2(); abrirEstoque();
      } catch (e) { msg.textContent = 'Não enviou (' + e.message + '). Tente de novo.'; bt.disabled = false; bt.textContent = 'Salvar envio'; }
    } }, 'Salvar envio');
    fechar(); const fechar2 = abrirModal(h('b', {}, '📦 Enviei ao fornecedor'), h('p', { class: 'sub' }, 'Um lançamento só para tudo o que foi nesta remessa. O código do envio aparece depois de salvar.'),
      forn, ...qs.map(x => h('div', { class: 'campo' }, h('span', {}, x.nome), x.inp)), msg, bt);
  };
  const fechar = abrirModal(h('b', {}, '📦 Estoque das devoluções'),
    h('h2', {}, 'Voltou ao estoque'), lista(Object.values(voltou)),
    h('h2', {}, 'Aguardando troca com fornecedor'), lista(pend.map(([, g]) => g)),
    negados.length ? [h('h2', {}, 'Negados pelo fornecedor (tentar outro)'), lista(negados.map(n => ({ nome: n.item_nome, qtd: n.qtd, extra: 'já tentou: ' + (n.tentativas || []).join(', ') })))] : null,
    pend.length || negados.length ? h('button', { class: 'enviar', onclick: enviar }, 'Enviei ao fornecedor') : null,
    env.length ? [h('h2', {}, 'Enviados ao fornecedor'), ...[...env].reverse().slice(0, 10).map(e =>
      h('div', { class: 'aviso' }, h('b', {}, `${e.codigo || ''} ${e.fornecedor} · ${quando(e.em)}`), h('div', { class: 'sub' }, (e.linhas || []).map(l => `${l.qtd}× ${nome(l)}`).join(' · '))))] : null,
    h('p', { class: 'sub' }, 'Isto passa para a Central de Estoque todo dia às 22h.'));
}

function telaLista() {
  atual = null;
  const pend = dados.tickets.filter(t => !respondida(t) || t.uid === saindo);
  const urgentes = pend.filter(t => ['urgente', 'nao_localizada'].includes(t.faixa) && t.uid !== saindo);
  const conferir = pend.filter(t => t.faixa !== 'a_caminho');
  const caminho = pend.filter(t => t.faixa === 'a_caminho');
  const feitas = [...dados.tickets.filter(t => respondida(t) && t.uid !== saindo).map(t => [dados.respostas[t.uid].em, t]),
    ...dados.nao_identificadas.map(n => [n.em, comoTicket(n)])].sort((a, b) => String(b[0]).localeCompare(String(a[0]))).map(x => x[1]);
  const visiveis = conferir.filter(t => filtro === 'todos' || (filtro === 'amanha' ? ['urgente', 'nao_localizada', 'amanha'].includes(t.faixa) : t.faixa !== 'depois'));
  const linha = t => h('div', { class: 'card' + (t.uid === saindo ? ' sai' : ''), 'data-uid': t.uid,
      onclick: () => t.ni ? (empilhar(), telaNi(t.ni)) : abrirTicket(t) },
    h('div', {}, !t.ni && novidade(t.chegou_em) && !respondida(t) ? h('span', { class: 'ponto', title: 'chegou ontem' }) : null, h('b', {}, t.pedido),
      h('div', { class: 'sub' }, t.ni ? 'Devolução não identificada' : `${NOMES[t.plataforma]} · ${t.produto}`), t.ni ? null : fatal(t)),
    t.ni || respondida(t) ? h('span', { class: 'tag feito' }, t.ni ? '🔒 registrada' : '🔒 respondida')
      : etiqueta(t));
  const f = (id, txt) => h('button', { class: (filtro === id ? 'on' : 'sec') + (id === 'respondidas' && saindo ? ' pulsa' : ''),
    onclick: () => { filtro = id; telaLista(); } }, txt);
  montar(
    urgentes.length ? h('div', { class: 'card urgentes' }, h('b', {}, 'Urgentes: '), urgentes.map(t => t.pedido).join(', ')) : null,
    h('div', { class: 'topo-acoes' }, h('button', { class: 'sec', onclick: () => { empilhar(); telaNaoIdentificada(); } }, 'Devolução não identificada')),
    h('div', { class: 'filtros' }, f('todos', 'Todos'), f('amanha', 'Hoje e amanhã'), f('semana', 'Esta semana'), f('respondidas', `Respondidas (${feitas.length})`)),
    filtro === 'respondidas'
      ? h('div', { class: 'lista' }, feitas.length ? feitas.map(linha) : h('p', { class: 'sub' }, 'Nada respondido ainda.'))
      : [h('div', { class: 'lista' }, visiveis.length ? visiveis.map(linha) : h('p', { class: 'sub' }, 'Nada aqui.')),
         caminho.length ? [h('h2', {}, `A caminho (${caminho.length}) — chegou? toque e confira`), h('div', { class: 'lista' }, caminho.map(linha))] : null]);
  if (saindo) { saindo = null; setTimeout(() => { if (!atual) telaLista(); }, 700); }  // corre para Respondidas
  topo(true);
}

function rascunho(uid) {
  if (!RASCUNHOS.has(uid)) {
    let r = {}; try { r = JSON.parse(guardado('r:' + uid)) || {}; } catch (e) {}
    (r.arquivos || []).forEach(a => { if (a.estado === 'enviando' && !CAPTURAS.has(a.id)) a.estado = 'erro'; });
    RASCUNHOS.set(uid, r);
  }
  return RASCUNHOS.get(uid);
}
const salvarRascunho = uid => guardar('r:' + uid, JSON.stringify(RASCUNHOS.get(uid)));

// Retificar em outro aparelho: monta o rascunho a partir da resposta guardada no servidor.
function rascunhoDaResposta(uid, o) {
  const r = rascunho(uid);
  if (r.enviado_em || (r.arquivos || []).length) return r;
  Object.assign(r, { marcacoes: o.marcacoes || {}, faltando: o.faltando || [], outro: o.outro || '', estoque: o.estoque || '',
    observacao: o.observacao || '', arquivos: (o.arquivos || []).map((id, i) => { const nome = (o.nomes || [])[i] || '';
      return { id: 's' + i, campo: campoDoNome(nome), tipo: /\.(webm|mp4|mov)$/i.test(nome) ? 'video/webm' : 'image/jpeg', estado: 'ok', file_id: id, nome }; }) });
  salvarRascunho(uid);
  return r;
}

// Envia um arquivo do rascunho; o item fica salvo desde o início ('enviando') e é atualizado pelo id.
async function subir(t, campo, cap, uid = t.uid) {
  const r = rascunho(uid);
  const item = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), campo, tipo: cap.tipo, estado: 'enviando' };
  (r.arquivos = r.arquivos || []).push(item); salvarRascunho(uid);
  CAPTURAS.set(item.id, { t, campo, cap, uid });
  await enviarCaptura(item.id);
}

async function enviarCaptura(id) {
  const { t, campo, cap, uid } = CAPTURAS.get(id);
  const item = (rascunho(uid).arquivos || []).find(a => a.id === id);
  const b64 = await new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(fr.result.split(',')[1]); fr.readAsDataURL(cap.blob); });
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    try { const j = await post('arquivo', { plataforma: t.plataforma, pedido: t.pedido, campo, tipo: cap.tipo, base64: b64 });
      Object.assign(item, { estado: 'ok', file_id: j.file_id, nome: j.nome }); CAPTURAS.delete(id); salvarRascunho(uid); return; }
    catch (e) { if (e.message === 'senha' || e.message === 'bloqueado') { salvarRascunho(uid); throw e; } }  // fica 'enviando' + captura guardada
  }
  item.estado = 'erro'; CAPTURAS.delete(id); salvarRascunho(uid);
}

function reenviarPendentes() { for (const id of [...CAPTURAS.keys()]) enviarCaptura(id).catch(() => {}); }

const cabecalho = t => h('div', { class: 'card' }, fatal(t), h('b', {}, `${t.pedido} · ${NOMES[t.plataforma]}`),
  h('div', { class: 'sub' }, `${t.produto} ${t.variante || ''}`),
  h('div', { style: 'margin-top:6px' }, etiqueta(t)));
const listaArquivos = nomes => nomes.length ? h('div', { class: 'thumbs' }, nomes.map(n => h('span', {}, `✓ ${NOMES_CAMPO[campoDoNome(n)] || ''} ${n}`)))
  : h('p', { class: 'sub' }, 'Sem arquivos.');

// Respondida: cadeado; o Renato vê como respondeu e pode retificar (operador 03/12).
function telaTravada(t) {
  atual = t.uid;
  const o = dados.respostas[t.uid] || {}, m = o.marcacoes || {};
  const sn = v => v === 'sim' ? 'Sim' : v === 'nao' ? 'Não' : '—';
  montar(
    h('button', { class: 'sec', onclick: () => voltarLista() }, '← Voltar'),
    cabecalho(t),
    h('div', { class: 'card travada' }, h('div', { class: 'cadeado' }, '🔒'), h('b', {}, `Respondida em ${quando(o.em)}`),
      o.nao_recebido ? h('p', {}, 'Resposta: este pacote NÃO chegou ao galpão.') : [
        h('p', { class: 'sub' }, 'Fotos e vídeo enviados'), (o.nomes || []).length ? listaArquivos(o.nomes) : h('p', {}, `${(o.arquivos || []).length} arquivo(s)`),
        (o.faltando || []).length || o.outro ? h('p', {}, 'Faltou: ' + [...(o.faltando || []), o.outro].filter(Boolean).join(', ')) : h('p', {}, 'Faltou: nada'),
        ...perguntas(t.grupo, t.inspecao).map(p => h('p', {}, `${p.texto} ${sn(m[p.id])}${(m[p.id + '_opc'] || []).length ? ' · ' + m[p.id + '_opc'].join(', ') : ''}${m[p.id + '_obs'] ? ' · ' + m[p.id + '_obs'] : ''}`)),
        h('p', {}, `Destino: ${o.estoque === 'sim' ? 'Volta ao estoque' : o.estoque === 'nao' ? 'Troca com fornecedor' : '—'}`),
        o.item_nome ? h('p', {}, `Item do estoque: ${o.item_nome}`) : null, o.observacao ? h('p', { class: 'sub' }, 'Obs.: ' + o.observacao) : null]),
    h('button', { class: 'sec enviar', onclick: () => { DESTRAVADOS.add(t.uid); if (!o.nao_recebido) rascunhoDaResposta(t.uid, o); telaTicket(t); } },
      '🔓 Retificar (abrir o cadeado)'));
}

function telaTicket(t, erro = '') {
  if (respondida(t) && !DESTRAVADOS.has(t.uid)) return telaTravada(t);
  atual = t.uid;
  const r = rascunho(t.uid);
  const salvar = () => salvarRascunho(t.uid);
  const arqs = c => (r.arquivos || []).filter(a => a.campo === c);
  const sn = (obj, chave, redesenhar) => h('div', { class: 'sn' }, ...['sim', 'nao'].map(v =>
    h('button', { class: obj[chave] === v ? 'on' : 'sec', onclick: () => { obj[chave] = v; salvar(); redesenhar(); } }, v === 'sim' ? 'Sim' : 'Não')));
  const de_novo = () => telaTicket(t);
  const concluir = payload => { dados.respostas[t.uid] = { ...payload, em: new Date().toISOString() };
    if (!dados.respondidos.includes(t.uid)) dados.respondidos.push(t.uid);
    DESTRAVADOS.delete(t.uid); saindo = t.uid; voltarLista(); };
  r.marcacoes = r.marcacoes || {}; r.faltando = r.faltando || [];
  const campoFoto = c => h('div', { class: 'campo' }, h('div', {}, c.texto,
      h('div', { class: 'thumbs' }, arqs(c.id).map(a => h('span', {}, a.estado === 'ok' ? '✓ ' + a.nome : a.estado === 'erro' ? '✗ falhou (toque para refazer)' : '… enviando')))),
    h('button', { onclick: async () => { const cap = await camera(c.modo); if (!cap) return;
      const p = subir(t, c.id, cap); de_novo();
      try { await p; } catch (e) { return telaSenha('Senha do dia mudou: digite a nova. Nada se perdeu: o arquivo é reenviado ao entrar.'); }
      if (atual === t.uid && !document.querySelector('.cam')) de_novo(); } }, '📷'));
  const naoChegou = h('button', { class: 'sec enviar', onclick: async () => {
    naoChegou.disabled = true; naoChegou.textContent = 'enviando…';
    const payload = { uid: t.uid, plataforma: t.plataforma, pedido: t.pedido, nao_recebido: true, marcacoes: {}, faltando: [],
      outro: '', estoque: '', observacao: 'Renato: pacote não chegou ao galpão', arquivos: [], nomes: [] };
    try { await post('responder', payload); concluir(payload); }
    catch (e) { telaTicket(t, 'Não enviou (' + e.message + ').'); } } }, 'Este pacote NÃO chegou');
  const enviar = h('button', { class: 'enviar', onclick: async () => {
    const ok = (r.arquivos || []).filter(a => a.estado === 'ok');
    const resumo = { ...resumoArquivos(r.arquivos || []), faltando: r.faltando, outro: r.outro, estoque: r.estoque, marcacoes: r.marcacoes };
    const v = podeEnviar(t, resumo); if (!v.ok) return telaTicket(t, v.motivo);
    if ((t.item_opcoes || []).length && !itemEscolhido(t, r).item_id) return telaTicket(t, 'Escolha qual variante voltou (item do estoque).');
    enviar.disabled = true; enviar.textContent = 'enviando…';
    const payload = { uid: t.uid, plataforma: t.plataforma, pedido: t.pedido, marcacoes: r.marcacoes, faltando: r.faltando,
      outro: r.outro || '', estoque: r.estoque, observacao: r.observacao || '', arquivos: ok.map(a => a.file_id), nomes: ok.map(a => a.nome),
      produto: t.produto || '', variante: t.variante || '', quantidade: t.quantidade || 1, ...itemEscolhido(t, r) };
    try { await post('responder', payload); r.enviado_em = new Date().toISOString(); salvar(); concluir(payload); }  // rascunho fica: dá para retificar
    catch (e) { if (e.message === 'senha' || e.message === 'bloqueado') telaSenha('Senha do dia mudou: digite a nova. O que você preencheu está salvo.');
      else telaTicket(t, 'Não enviou (' + e.message + '). Tente de novo.'); } } }, respondida(t) ? 'Enviar a correção' : 'Enviar');
  montar(
    h('button', { class: 'sec', onclick: () => voltarLista() }, '← Voltar'),
    t.video_obrigatorio ? h('div', { class: 'faixa' }, '🎥 FILME ANTES DE ABRIR O PACOTE (etiqueta inteira, até 30 s)') : null,
    cabecalho(t),
    h('div', { class: 'card' }, h('b', {}, 'O cliente disse'), h('p', {}, t.relato || '—'),
      t.fotos_cliente ? h('p', { class: 'sub' }, 'Foto do cliente: ' + t.fotos_cliente) : null,
      t.feito ? [h('b', {}, 'O que já fizemos'), h('p', {}, t.feito)] : null,
      h('b', {}, 'O que provar / testar'), h('p', {}, t.testar)),
    h('div', { class: 'card' }, h('b', {}, 'Fotos e vídeo'), h('button', { class: 'sec', style: 'margin:6px 0', onclick: () => modalModelos() }, 'Como tirar as fotos'),
      ...CAMPOS.filter(c => c.modo === 'foto' || t.video_obrigatorio).map(campoFoto),
      campoFoto({ id: 'foto_extra', texto: 'Mais fotos (opcional)', modo: 'foto' })),
    h('div', { class: 'card' }, h('b', {}, 'O que faltou?'), h('p', { class: 'sub' }, 'Marque tudo o que NÃO voltou.'),
      ...(t.kit || []).map(item => h('label', { class: 'chk' },
        h('input', { type: 'checkbox', ...(r.faltando.includes(item) ? { checked: '' } : {}), onchange: e => {
          r.faltando = e.target.checked ? [...r.faltando, item] : r.faltando.filter(x => x !== item); salvar(); } }), item)),
      h('input', { type: 'text', placeholder: (t.kit || []).length ? 'Outro item que faltou' : 'O que voltou na caixa / o que faltou', value: r.outro || '',
        oninput: e => { r.outro = e.target.value; salvar(); } })),
    h('div', { class: 'card' }, ...perguntas(t.grupo, t.inspecao).map(p => h('div', { class: 'campo' }, p.texto, sn(r.marcacoes, p.id, de_novo),
        // inspeção marcada "sim": observação opcional (ex.: porta USB torta), operador 04/12
        p.inspecao && r.marcacoes[p.id] === 'sim' ? h('div', {},
          ...(p.opcoes || []).map(o => h('label', { class: 'chk' }, h('input', { type: 'checkbox', ...((r.marcacoes[p.id + '_opc'] || []).includes(o) ? { checked: '' } : {}),
            onchange: e => { const a = r.marcacoes[p.id + '_opc'] || []; r.marcacoes[p.id + '_opc'] = e.target.checked ? [...a, o] : a.filter(x => x !== o); salvar(); } }), o)),
          h('input', { type: 'text', placeholder: 'Observação (opcional)', value: r.marcacoes[p.id + '_obs'] || '',
            oninput: e => { r.marcacoes[p.id + '_obs'] = e.target.value; salvar(); } })) : null)),
      h('div', { class: 'campo' }, h('b', {}, 'Para onde vai?'), h('div', { class: 'sn' }, ...[['sim', 'Volta ao estoque'], ['nao', 'Troca com fornecedor']].map(([v, txt]) =>
        h('button', { class: r.estoque === v ? 'on' : 'sec', onclick: () => { r.estoque = v; salvar(); de_novo(); } }, txt)))),
      campoItem(t, r, salvar),
      h('textarea', { rows: '2', placeholder: 'Observação (opcional)', oninput: e => { r.observacao = e.target.value; salvar(); } }, r.observacao || '')),
    erro ? h('p', { class: 'erro' }, erro) : null,
    t.faixa !== 'a_caminho' ? naoChegou : null,
    enviar);
}

// Não identificada: foto da caixa e do produto em campos próprios; depois de enviada fica no histórico (Respondidas).
function telaNaoIdentificada() {
  const id = 'NI' + Date.now();
  atual = 'ni';
  const t = { uid: 'ni:' + id, plataforma: 'nao_identificadas', pedido: id };
  const r = rascunho(t.uid); r.arquivos = r.arquivos || [];
  const rast = h('input', { type: 'text', placeholder: 'Código de rastreio (se tiver)' });
  const desc = h('textarea', { rows: '3', placeholder: 'Como chegou e qual item é' });
  const erro = h('p', { class: 'erro', hidden: '' });
  const campo = (c, txt) => {
    const lista = h('div', { class: 'thumbs' });
    const mostrar = () => lista.replaceChildren(...r.arquivos.filter(a => a.campo === c).map(a =>
      h('span', {}, a.estado === 'ok' ? '✓ ' + a.nome : a.estado === 'erro' ? '✗ falhou' : '… enviando')));
    return h('div', { class: 'campo' }, h('div', {}, txt, lista), h('button', { onclick: async () => { const cap = await camera('foto'); if (!cap) return;
      const p = subir(t, c, cap); mostrar(); await p.catch(() => {}); mostrar(); } }, '📷'));
  };
  const enviar = h('button', { class: 'enviar', onclick: async () => {
    const ok = r.arquivos.filter(a => a.estado === 'ok');
    if (!['foto_caixa', 'foto_produto'].every(c => ok.some(a => a.campo === c)) || !desc.value.trim()) {
      erro.textContent = 'Precisa da foto da caixa, da foto do produto e de uma descrição curta.'; erro.hidden = false; return; }
    enviar.disabled = true; enviar.textContent = 'enviando…';
    const n = { id, rastreio: rast.value.trim(), descricao: desc.value.trim(), arquivos: ok.map(a => a.file_id), nomes: ok.map(a => a.nome) };
    try { await post('nao_identificada', n); dados.nao_identificadas.push({ ...n, em: new Date().toISOString() });
      filtro = 'respondidas'; voltarLista(); }
    catch (e) { erro.textContent = 'Não enviou (' + e.message + '). Tente de novo.'; erro.hidden = false; enviar.disabled = false; enviar.textContent = 'Enviar'; } } }, 'Enviar');
  montar(h('button', { class: 'sec', onclick: () => voltarLista() }, '← Voltar'),
    h('div', { class: 'card' }, h('b', {}, 'Devolução não identificada'), h('p', { class: 'sub' }, 'Pacote sem pedido nosso reconhecível.'),
      rast, campo('foto_caixa', 'Foto da caixa'), campo('foto_produto', 'Foto do produto'), desc, erro, enviar));
}

function telaNi(n) {
  atual = 'ni';
  montar(h('button', { class: 'sec', onclick: () => voltarLista() }, '← Voltar'),
    h('div', { class: 'card travada' }, h('div', { class: 'cadeado' }, '🔒'), h('b', {}, n.rastreio || 'Sem rastreio'),
      h('div', { class: 'sub' }, 'Devolução não identificada'), h('p', { class: 'sub' }, `Registrada em ${quando(n.em)}`),
      h('p', {}, n.descricao || '—'), listaArquivos(n.nomes || [])));
}

function modalModelos() {
  const fechar = abrirModal(h('b', {}, 'Como tirar as fotos'),
    ...[['1-etiqueta', 'Pacote fechado, etiqueta inteira e legível'], ['2-abertura', 'Vídeo: abrir o pacote sem cortar, etiqueta aparecendo'],
        ['3-mesa', 'Tudo o que veio, espalhado na mesa'], ['4-close', 'De perto: o problema ou o teste funcionando']].map(([n, txt]) =>
      h('div', {}, h('p', { class: 'sub' }, txt), h('img', { src: `modelos/${n}.jpg`, alt: txt, style: 'width:100%;border-radius:8px;margin:6px 0',
        onerror: e => e.target.remove() }))),
    h('p', { class: 'sub' }, 'Vídeo curto e direto: até 30 segundos. A câmera desta página já grava em HD.'),
    h('button', { class: 'enviar', onclick: () => fechar() }, 'Entendi'));
}

senha ? carregar().catch(() => telaSenha()) : telaSenha();
