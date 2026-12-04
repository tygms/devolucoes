// Tela do Renato (design 03/12). Dados: backend Apps Script (CONTRATO.md). Nada de dado do comprador aqui.
import { abrirCamera } from './camera.js';
import { perguntas, podeEnviar } from './regras.js';

const API = 'https://script.google.com/macros/s/AKfycbxtEOzAMY1nbEFzHWWwwqafz8I38sEYDo7k69J7G4dbZhy1SGYMvHSwgcl8awXonbYz/exec';  // backend Apps Script (Task 4)
const app = document.getElementById('app');
const status = document.getElementById('status');
const CAMPOS = [
  { id: 'foto_etiqueta', texto: '1. Pacote fechado com a etiqueta', modo: 'foto' },
  { id: 'video_abertura', texto: '2. Vídeo da abertura (até 30 s)', modo: 'video' },
  { id: 'foto_mesa', texto: '3. Tudo em cima da mesa', modo: 'foto' },
  { id: 'foto_close', texto: '4. Close do problema / do teste', modo: 'foto' },
];
let senha = guardado('senha', sessionStorage) || '';
let dados = { tickets: [], respondidos: [] };
let filtro = 'todos';

function guardado(k, s = localStorage) { try { return s.getItem(k); } catch (e) { return null; } }
function guardar(k, v, s = localStorage) { try { v == null ? s.removeItem(k) : s.setItem(k, v); } catch (e) {} }
const h = (tag, attrs = {}, ...filhos) => { const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) k.startsWith('on') ? e[k] = v : e.setAttribute(k, v);
  for (const f of filhos.flat()) if (f != null) e.append(f.nodeType ? f : String(f)); return e; };

async function post(acao, corpo = {}) {
  const r = await fetch(API, { method: 'POST', body: JSON.stringify({ acao, senha, ...corpo }) });
  const j = await r.json();
  if (j.erro === 'senha' || j.erro === 'bloqueado') { guardar('senha', null, sessionStorage); senha = ''; throw new Error(j.erro); }
  if (j.erro) throw new Error(j.erro);
  return j;
}

function telaSenha(msg = '') {
  const inp = h('input', { type: 'tel', inputmode: 'numeric', maxlength: '6', placeholder: 'Senha do dia (6 números)' });
  app.replaceChildren(h('div', { class: 'card' }, h('h2', {}, 'Entrar'),
    h('p', { class: 'sub' }, 'A senha do dia está no PDF das 6h.'), inp, msg && h('p', { class: 'erro' }, msg),
    h('button', { class: 'enviar', onclick: async () => { senha = inp.value.trim(); try { await carregar(); guardar('senha', senha, sessionStorage); }
      catch (e) { telaSenha(e.message === 'bloqueado' ? 'Muitas tentativas. Espere 15 minutos.' : 'Senha errada.'); } } }, 'Entrar')));
}

async function carregar() { status.textContent = 'carregando…'; dados = await post('listar'); status.textContent = ''; telaLista(); }

const NOMES = { shopee: 'Shopee', tiktok: 'TikTok', mercadolivre: 'Mercado Livre' };
const TAG = { nao_localizada: 'URGENTE', urgente: 'URGENTE', amanha: 'Para amanhã', semana: 'Esta semana', depois: 'Depois' };

function telaLista() {
  const hoje = new Date().toISOString().slice(0, 10);
  const feitos = new Set(dados.respondidos);
  const chegou = dados.tickets.filter(t => t.chegou_em.slice(0, 10) === hoje || t.chegou_em.slice(0, 10) === ontem());
  const visiveis = dados.tickets.filter(t => filtro === 'todos' || (filtro === 'amanha' ? ['urgente', 'nao_localizada', 'amanha'].includes(t.faixa) : t.faixa !== 'depois'));
  const linha = t => h('div', { class: 'card' + (feitos.has(t.uid) ? '' : ''), onclick: () => telaTicket(t) },
    h('div', {}, h('b', {}, t.pedido), h('div', { class: 'sub' }, `${NOMES[t.plataforma]} · ${t.produto}`)),
    feitos.has(t.uid) ? h('span', { class: 'tag feito' }, '✓ respondida') : h('span', { class: 'tag ' + t.faixa }, `${TAG[t.faixa]} · ${t.contador}`));
  const f = (id, txt) => h('button', { class: filtro === id ? 'on' : 'sec', onclick: () => { filtro = id; telaLista(); } }, txt);
  app.replaceChildren(
    chegou.length ? h('div', { class: 'card chegou' }, h('b', {}, 'Chegou'), ...chegou.map(t => h('div', { class: 'sub' }, `${t.pedido} · ${NOMES[t.plataforma]} · ${t.contador}`))) : null,
    h('div', { class: 'filtros' }, f('todos', 'Todos'), f('amanha', 'Para amanhã'), f('semana', 'Esta semana')),
    h('div', { class: 'lista' }, visiveis.length ? visiveis.map(linha) : h('p', { class: 'sub' }, 'Nada aqui.')),
    h('button', { class: 'sec enviar', onclick: telaNaoIdentificada }, 'Devolução não identificada'));
}
function ontem() { const d = new Date(); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); }

function rascunho(uid) {
  let r = {}; try { r = JSON.parse(guardado('r:' + uid)) || {}; } catch (e) {}
  (r.arquivos || []).forEach(a => { if (a.estado === 'enviando') a.estado = 'erro'; });  // envio interrompido: refazer
  return r;
}

async function subir(r, t, campo, cap) {
  const item = { campo, tipo: cap.tipo, estado: 'enviando' };
  r.arquivos = r.arquivos || []; r.arquivos.push(item);
  const b64 = await new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(fr.result.split(',')[1]); fr.readAsDataURL(cap.blob); });
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    try { const j = await post('arquivo', { plataforma: t.plataforma, pedido: t.pedido, campo, tipo: cap.tipo, base64: b64 });
      Object.assign(item, { estado: 'ok', file_id: j.file_id, nome: j.nome }); return; }
    catch (e) { if (e.message === 'senha' || e.message === 'bloqueado') { item.estado = 'erro'; throw e; } }
  }
  item.estado = 'erro';
}

function telaTicket(t, erro = '') {
  const r = rascunho(t.uid);
  const salvar = () => guardar('r:' + t.uid, JSON.stringify(r));
  const arqs = c => (r.arquivos || []).filter(a => a.campo === c);
  const sn = (obj, chave, redesenhar) => h('div', { class: 'sn' }, ...['sim', 'nao'].map(v =>
    h('button', { class: obj[chave] === v ? 'on' : 'sec', onclick: () => { obj[chave] = v; salvar(); redesenhar(); } }, v === 'sim' ? 'Sim' : 'Não')));
  const de_novo = () => telaTicket(t);
  r.marcacoes = r.marcacoes || {}; r.faltando = r.faltando || [];
  const campoFoto = c => h('div', { class: 'campo' }, h('div', {}, c.texto,
      h('div', { class: 'thumbs' }, arqs(c.id).map(a => h('span', {}, a.estado === 'ok' ? '✓ ' + a.nome : a.estado === 'erro' ? '✗ falhou (toque para refazer)' : '… enviando')))),
    h('button', { onclick: async () => { const cap = await abrirCamera(c.modo); if (!cap) return;
      const p = subir(r, t, c.id, cap); de_novo(); try { await p; } catch (e) { return telaSenha('Senha do dia mudou: digite a nova. O que você preencheu está salvo.'); }
      salvar(); de_novo(); } }, '📷'));
  app.replaceChildren(
    h('button', { class: 'sec', onclick: telaLista }, '← Voltar'),
    t.video_obrigatorio ? h('div', { class: 'faixa' }, '🎥 FILME ANTES DE ABRIR O PACOTE (etiqueta inteira, até 30 s)') : null,
    h('div', { class: 'card' }, h('b', {}, `${t.pedido} · ${NOMES[t.plataforma]}`), h('div', { class: 'sub' }, `${t.produto} ${t.variante || ''}`),
      h('div', { class: 'tag ' + t.faixa, style: 'display:inline-block;margin-top:6px' }, `${TAG[t.faixa]} · ${t.contador}`)),
    h('div', { class: 'card' }, h('b', {}, 'O cliente disse'), h('p', {}, t.relato || '—'),
      t.fotos_cliente ? h('p', { class: 'sub' }, 'Foto do cliente: ' + t.fotos_cliente) : null,
      t.feito ? [h('b', {}, 'O que já fizemos'), h('p', {}, t.feito)] : null,
      h('b', {}, 'O que provar / testar'), h('p', {}, t.testar)),
    h('div', { class: 'card' }, h('b', {}, 'Fotos e vídeo'), h('button', { class: 'sec', style: 'margin:6px 0', onclick: modalModelos }, 'Como tirar as fotos'),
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
    h('button', { class: 'enviar', onclick: async () => {
      const ok = (r.arquivos || []).filter(a => a.estado === 'ok');
      const resumo = { fotos: ok.filter(a => a.tipo.startsWith('image')).length, videos: ok.filter(a => a.tipo.startsWith('video')).length,
        faltando: r.faltando, outro: r.outro, estoque: r.estoque, marcacoes: r.marcacoes,
        pendentes: (r.arquivos || []).filter(a => a.estado === 'enviando').length };
      const v = podeEnviar(t, resumo); if (!v.ok) return telaTicket(t, v.motivo);
      try { await post('responder', { uid: t.uid, plataforma: t.plataforma, pedido: t.pedido, marcacoes: r.marcacoes, faltando: r.faltando,
          outro: r.outro || '', estoque: r.estoque, observacao: r.observacao || '', arquivos: ok.map(a => a.file_id) });
        guardar('r:' + t.uid, null); dados.respondidos.push(t.uid); telaLista(); }
      catch (e) { if (e.message === 'senha' || e.message === 'bloqueado') telaSenha('Senha do dia mudou: digite a nova. O que você preencheu está salvo.');
        else telaTicket(t, 'Não enviou (' + e.message + '). Tente de novo.'); } } }, 'Enviar'));
}

function telaNaoIdentificada(erro = '') {
  const t = { plataforma: 'nao_identificadas', pedido: 'NI' + Date.now() };
  const r = { arquivos: [] };
  const rast = h('input', { type: 'text', placeholder: 'Código de rastreio (se tiver)' });
  const desc = h('textarea', { rows: '3', placeholder: 'Como chegou e qual item é' });
  const lista = h('div', { class: 'thumbs' });
  const foto = txt => h('div', { class: 'campo' }, txt, h('button', { onclick: async () => { const cap = await abrirCamera('foto'); if (!cap) return;
    lista.append(h('span', {}, '… enviando')); await subir(r, t, 'foto', cap).catch(() => {}); lista.replaceChildren(...r.arquivos.map(a => h('span', {}, a.estado === 'ok' ? '✓ ' + a.nome : '✗ falhou'))); } }, '📷'));
  app.replaceChildren(h('button', { class: 'sec', onclick: telaLista }, '← Voltar'),
    h('div', { class: 'card' }, h('b', {}, 'Devolução não identificada'), h('p', { class: 'sub' }, 'Pacote sem pedido nosso reconhecível.'),
      rast, foto('Foto da caixa'), foto('Foto do produto'), lista, desc, erro ? h('p', { class: 'erro' }, erro) : null,
      h('button', { class: 'enviar', onclick: async () => { const ok = r.arquivos.filter(a => a.estado === 'ok');
        if (ok.length < 2 || !desc.value.trim()) return alertaLocal('Precisa das 2 fotos e de uma descrição curta.');
        await post('nao_identificada', { rastreio: rast.value.trim(), descricao: desc.value.trim(), arquivos: ok.map(a => a.file_id) }); telaLista(); } }, 'Enviar')));
  function alertaLocal(m) { desc.insertAdjacentElement('afterend', h('p', { class: 'erro' }, m)); }
}

function modalModelos() {
  const m = h('div', { class: 'modal', onclick: e => { if (e.target === m) m.remove(); } },
    h('div', { class: 'card' }, h('b', {}, 'Como tirar as fotos'),
      ...['1-etiqueta', '2-abertura', '3-mesa', '4-close'].map(n => h('img', { src: `modelos/${n}.jpg`, alt: n, style: 'width:100%;border-radius:8px;margin:6px 0' })),
      h('p', { class: 'sub' }, 'Vídeo curto e direto: até 30 segundos. A câmera desta página já grava em HD.'),
      h('button', { class: 'enviar', onclick: () => m.remove() }, 'Entendi')));
  document.body.append(m);
}

senha ? carregar().catch(() => telaSenha()) : telaSenha();
