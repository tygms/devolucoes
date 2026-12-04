// Tela do Renato (design 03/12). Dados: backend Apps Script (CONTRATO.md). Nada de dado do comprador aqui.
import { abrirCamera } from './camera.js';
import { novidade, perguntas, podeEnviar, resumoArquivos, sessaoValida } from './regras.js';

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
// senha vale 1 hora no aparelho, renovada a cada uso (operador 03/12)
let senha = sessaoValida(guardado('senha_em')) ? (guardado('senha') || '') : '';
const DISP = guardado('disp') || (() => { const d = Math.random().toString(36).slice(2) + Date.now().toString(36); guardar('disp', d); return d; })();
let dados = { tickets: [], respondidos: [] };
let filtro = 'todos';
let atual = null;  // devolução aberta na tela (redesenho só nela)
const RASCUNHOS = new Map();   // um rascunho por devolução, em memória (revisão 03/12: nada se perde entre redesenhos)
const CAPTURAS = new Map();    // arquivo capturado ainda não enviado (ex.: senha trocou): reenviado ao entrar de novo

function guardado(k, s = localStorage) { try { return s.getItem(k); } catch (e) { return null; } }
function guardar(k, v, s = localStorage) { try { v == null ? s.removeItem(k) : s.setItem(k, v); } catch (e) {} }
const h = (tag, attrs = {}, ...filhos) => { const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k.startsWith('on') ? e[k] = v : e.setAttribute(k, v);
  for (const f of filhos.flat()) if (f != null && f !== false && !(f instanceof Event)) e.append(f.nodeType ? f : String(f)); return e; };

// Voltar do Android (operador 03/12): fecha câmera/janela ou volta à lista, sem sair do site.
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
async function camera(modo) { empilhar(); const cap = await abrirCamera(modo); if (porVoltar) porVoltar = false; else desempilhar(); return cap; }
const abrirTicket = t => { empilhar(); telaTicket(t); };
const voltarLista = () => { desempilhar(); telaLista(); };

async function post(acao, corpo = {}) {
  const r = await fetch(API, { method: 'POST', body: JSON.stringify({ acao, senha, dispositivo: DISP, ...corpo }) });
  const j = await r.json();
  if (j.erro === 'senha' || j.erro === 'bloqueado') { guardar('senha', null); guardar('senha_em', null); senha = ''; throw new Error(j.erro); }
  if (j.erro) throw new Error(j.erro);
  guardar('senha', senha); guardar('senha_em', String(Date.now()));
  return j;
}

function telaSenha(msg = '') {
  const inp = h('input', { type: 'tel', inputmode: 'numeric', maxlength: '6', placeholder: 'Senha do dia (6 números)' });
  montar(h('div', { class: 'card' }, h('h2', {}, 'Entrar'),
    h('p', { class: 'sub' }, 'A senha do dia está no PDF das 6h.'), inp, msg && h('p', { class: 'erro' }, msg),
    h('button', { class: 'enviar', onclick: async () => { senha = inp.value.trim(); try { await carregar(); reenviarPendentes(); }
      catch (e) { telaSenha(e.message === 'bloqueado' ? 'Este celular foi bloqueado por senha errada. Peça o desbloqueio.' : 'Senha errada.'); } } }, 'Entrar')));
}

async function carregar() { status.textContent = 'carregando…'; dados = await post('listar'); status.textContent = ''; telaLista(); }

const NOMES = { shopee: 'Shopee', tiktok: 'TikTok', mercadolivre: 'Mercado Livre' };
const TAG = { nao_localizada: 'URGENTE', urgente: 'URGENTE', amanha: 'Para amanhã', semana: 'Esta semana', depois: 'Depois', a_caminho: 'A caminho' };

function telaLista() {
  atual = null;
  const feitos = new Set(dados.respondidos);
  const urgentes = dados.tickets.filter(t => ['urgente', 'nao_localizada'].includes(t.faixa) && !feitos.has(t.uid));
  const conferir = dados.tickets.filter(t => t.faixa !== 'a_caminho');
  const caminho = dados.tickets.filter(t => t.faixa === 'a_caminho');
  const visiveis = conferir.filter(t => filtro === 'todos' || (filtro === 'amanha' ? ['urgente', 'nao_localizada', 'amanha'].includes(t.faixa) : t.faixa !== 'depois'));
  const linha = t => h('div', { class: 'card', onclick: () => abrirTicket(t) },
    h('div', {}, novidade(t.chegou_em) && !feitos.has(t.uid) ? h('span', { class: 'ponto', title: 'chegou' }) : null, h('b', {}, t.pedido),
      h('div', { class: 'sub' }, `Rastreio: ${t.rastreio || '—'}`), h('div', { class: 'sub' }, `${NOMES[t.plataforma]} · ${t.produto}`)),
    feitos.has(t.uid) ? h('span', { class: 'tag feito' }, '✓ respondida') : h('span', { class: 'tag ' + t.faixa }, `${TAG[t.faixa]} · ${t.contador}`));
  const f = (id, txt) => h('button', { class: filtro === id ? 'on' : 'sec', onclick: () => { filtro = id; telaLista(); } }, txt);
  montar(
    urgentes.length ? h('div', { class: 'card urgentes' }, h('b', {}, 'Urgentes: '), urgentes.map(t => t.pedido).join(', ')) : null,
    h('div', { class: 'topo-acoes' }, h('button', { class: 'sec', onclick: () => { empilhar(); telaNaoIdentificada(); } }, 'Devolução não identificada')),
    h('div', { class: 'filtros' }, f('todos', 'Todos'), f('amanha', 'Para amanhã'), f('semana', 'Esta semana')),
    h('div', { class: 'lista' }, visiveis.length ? visiveis.map(linha) : h('p', { class: 'sub' }, 'Nada aqui.')),
    caminho.length ? [h('h2', {}, `A caminho (${caminho.length}) — chegou? toque e confira`), h('div', { class: 'lista' }, caminho.map(linha))] : null);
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

function telaTicket(t, erro = '') {
  atual = t.uid;
  const r = rascunho(t.uid);
  const salvar = () => salvarRascunho(t.uid);
  const arqs = c => (r.arquivos || []).filter(a => a.campo === c);
  const sn = (obj, chave, redesenhar) => h('div', { class: 'sn' }, ...['sim', 'nao'].map(v =>
    h('button', { class: obj[chave] === v ? 'on' : 'sec', onclick: () => { obj[chave] = v; salvar(); redesenhar(); } }, v === 'sim' ? 'Sim' : 'Não')));
  const de_novo = () => telaTicket(t);
  r.marcacoes = r.marcacoes || {}; r.faltando = r.faltando || [];
  const campoFoto = c => h('div', { class: 'campo' }, h('div', {}, c.texto,
      h('div', { class: 'thumbs' }, arqs(c.id).map(a => h('span', {}, a.estado === 'ok' ? '✓ ' + a.nome : a.estado === 'erro' ? '✗ falhou (toque para refazer)' : '… enviando')))),
    h('button', { onclick: async () => { const cap = await camera(c.modo); if (!cap) return;
      const p = subir(t, c.id, cap); de_novo();
      try { await p; } catch (e) { return telaSenha('Senha do dia mudou: digite a nova. Nada se perdeu: o arquivo é reenviado ao entrar.'); }
      if (atual === t.uid && !document.querySelector('.cam')) de_novo(); } }, '📷'));
  montar(
    h('button', { class: 'sec', onclick: () => voltarLista() }, '← Voltar'),
    t.video_obrigatorio ? h('div', { class: 'faixa' }, '🎥 FILME ANTES DE ABRIR O PACOTE (etiqueta inteira, até 30 s)') : null,
    h('div', { class: 'card' }, h('b', {}, `${t.pedido} · ${NOMES[t.plataforma]}`), h('div', { class: 'sub' }, `Rastreio: ${t.rastreio || '—'}`),
      h('div', { class: 'sub' }, `${t.produto} ${t.variante || ''}`),
      h('div', { class: 'tag ' + t.faixa, style: 'display:inline-block;margin-top:6px' }, `${TAG[t.faixa]} · ${t.contador}`)),
    h('div', { class: 'card' }, h('b', {}, 'O cliente disse'), h('p', {}, t.relato || '—'),
      t.fotos_cliente ? h('p', { class: 'sub' }, 'Foto do cliente: ' + t.fotos_cliente) : null,
      t.feito ? [h('b', {}, 'O que já fizemos'), h('p', {}, t.feito)] : null,
      h('b', {}, 'O que provar / testar'), h('p', {}, t.testar)),
    h('div', { class: 'card' }, h('b', {}, 'Fotos e vídeo'), h('button', { class: 'sec', style: 'margin:6px 0', onclick: () => modalModelos() }, 'Como tirar as fotos'),
      ...CAMPOS.filter(c => c.modo === 'foto' || t.video_obrigatorio).map(campoFoto),
      campoFoto({ id: 'foto_extra', texto: 'Mais fotos (opcional)', modo: 'foto' })),
    h('div', { class: 'card' }, h('b', {}, 'O que faltou?'), h('p', { class: 'sub' }, 'Marque tudo o que NÃO voltou.'),
      ...(t.kit.length ? t.kit : []).map(item => h('label', { class: 'chk' },
        h('input', { type: 'checkbox', ...(r.faltando.includes(item) ? { checked: '' } : {}), onchange: e => {
          r.faltando = e.target.checked ? [...r.faltando, item] : r.faltando.filter(x => x !== item); salvar(); } }), item)),
      h('input', { type: 'text', placeholder: t.kit.length ? 'Outro item que faltou' : 'O que voltou na caixa / o que faltou', value: r.outro || '',
        oninput: e => { r.outro = e.target.value; salvar(); } })),
    h('div', { class: 'card' }, ...perguntas(t.grupo).map(p => h('div', { class: 'campo' }, p.texto, sn(r.marcacoes, p.id, de_novo))),
      h('div', { class: 'campo' }, h('b', {}, 'Volta ao estoque?'), sn(r, 'estoque', de_novo)),
      h('textarea', { rows: '2', placeholder: 'Observação (opcional)', oninput: e => { r.observacao = e.target.value; salvar(); } }, r.observacao || '')),
    erro ? h('p', { class: 'erro' }, erro) : null,
    t.faixa !== 'a_caminho' ? h('button', { class: 'sec enviar', onclick: async () => {
      try { await post('responder', { uid: t.uid, plataforma: t.plataforma, pedido: t.pedido, nao_recebido: true, marcacoes: {}, faltando: [],
          outro: '', estoque: '', observacao: 'Renato: pacote não chegou ao galpão', arquivos: [] });
        dados.respondidos.push(t.uid); voltarLista(); }
      catch (e) { telaTicket(t, 'Não enviou (' + e.message + ').'); } } }, 'Este pacote NÃO chegou') : null,
    h('button', { class: 'enviar', onclick: async () => {
      const ok = (r.arquivos || []).filter(a => a.estado === 'ok');
      const resumo = { ...resumoArquivos(r.arquivos || []), faltando: r.faltando, outro: r.outro, estoque: r.estoque, marcacoes: r.marcacoes };
      const v = podeEnviar(t, resumo); if (!v.ok) return telaTicket(t, v.motivo);
      try { await post('responder', { uid: t.uid, plataforma: t.plataforma, pedido: t.pedido, marcacoes: r.marcacoes, faltando: r.faltando,
          outro: r.outro || '', estoque: r.estoque, observacao: r.observacao || '', arquivos: ok.map(a => a.file_id) });
        r.enviado_em = new Date().toISOString(); salvar(); dados.respondidos.push(t.uid); voltarLista(); }  // rascunho fica: dá para corrigir
      catch (e) { if (e.message === 'senha' || e.message === 'bloqueado') telaSenha('Senha do dia mudou: digite a nova. O que você preencheu está salvo.');
        else telaTicket(t, 'Não enviou (' + e.message + '). Tente de novo.'); } } }, 'Enviar'));
}

function telaNaoIdentificada() {
  atual = 'ni';
  const t = { uid: 'ni:' + Date.now(), plataforma: 'nao_identificadas', pedido: 'NI' + Date.now() };
  const r = rascunho(t.uid); r.arquivos = r.arquivos || [];
  const rast = h('input', { type: 'text', placeholder: 'Código de rastreio (se tiver)' });
  const desc = h('textarea', { rows: '3', placeholder: 'Como chegou e qual item é' });
  const lista = h('div', { class: 'thumbs' });
  const foto = txt => h('div', { class: 'campo' }, txt, h('button', { onclick: async () => { const cap = await camera('foto'); if (!cap) return;
    lista.append(h('span', {}, '… enviando')); await subir(t, 'foto', cap).catch(() => {}); lista.replaceChildren(...r.arquivos.map(a => h('span', {}, a.estado === 'ok' ? '✓ ' + a.nome : '✗ falhou'))); } }, '📷'));
  montar(h('button', { class: 'sec', onclick: () => voltarLista() }, '← Voltar'),
    h('div', { class: 'card' }, h('b', {}, 'Devolução não identificada'), h('p', { class: 'sub' }, 'Pacote sem pedido nosso reconhecível.'),
      rast, foto('Foto da caixa'), foto('Foto do produto'), lista, desc,
      h('button', { class: 'enviar', onclick: async () => { const ok = r.arquivos.filter(a => a.estado === 'ok');
        if (ok.length < 2 || !desc.value.trim()) return alertaLocal('Precisa das 2 fotos e de uma descrição curta.');
        try { await post('nao_identificada', { rastreio: rast.value.trim(), descricao: desc.value.trim(), arquivos: ok.map(a => a.file_id) }); voltarLista(); }
        catch (e) { alertaLocal('Não enviou (' + e.message + '). Tente de novo.'); } } }, 'Enviar')));
  function alertaLocal(m) { desc.insertAdjacentElement('afterend', h('p', { class: 'erro' }, m)); }
}

function modalModelos() {
  empilhar();
  const fechar = () => { m.remove(); desempilhar(); };
  const m = h('div', { class: 'modal', onclick: e => { if (e.target === m) fechar(); } },
    h('div', { class: 'card' }, h('b', {}, 'Como tirar as fotos'),
      ...[['1-etiqueta', 'Pacote fechado, etiqueta inteira e legível'], ['2-abertura', 'Vídeo: abrir o pacote sem cortar, etiqueta aparecendo'],
          ['3-mesa', 'Tudo o que veio, espalhado na mesa'], ['4-close', 'De perto: o problema ou o teste funcionando']].map(([n, txt]) =>
        h('div', {}, h('p', { class: 'sub' }, txt), h('img', { src: `modelos/${n}.jpg`, alt: txt, style: 'width:100%;border-radius:8px;margin:6px 0',
          onerror: e => e.target.remove() }))),
      h('p', { class: 'sub' }, 'Vídeo curto e direto: até 30 segundos. A câmera desta página já grava em HD.'),
      h('button', { class: 'enviar', onclick: fechar }, 'Entendi')));
  document.body.append(m);
}

senha ? carregar().catch(() => telaSenha()) : telaSenha();
