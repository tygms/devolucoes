// Câmera em tela cheia (operador 03/12): Foto/Vídeo, botão vermelho com contador até 30 s, ✓ Usar / ✗ Refazer.
const MAX_S = 30;

export function abrirCamera(modoInicial = 'foto') {
  return new Promise(async resolve => {
    let modo = modoInicial, stream, rec, partes = [], blob = null, timer, t0;
    const el = document.createElement('div');
    el.className = 'cam';
    el.innerHTML = `<video playsinline muted autoplay></video><img hidden><video class="rev" playsinline controls hidden></video>
      <div class="cam-topo"><span class="cam-tempo" hidden>00:00 / 00:30</span><button class="cam-fechar" aria-label="Fechar">✕</button></div>
      <div class="cam-base"><button data-m="foto">FOTO</button><button class="cam-bt" aria-label="Capturar"></button><button data-m="video">VÍDEO</button></div>
      <div class="cam-fim" hidden><button class="cam-refazer">✗ Refazer</button><button class="cam-usar">✓ Usar</button></div>`;
    document.body.appendChild(el);
    const [ao, img, rev] = [el.querySelector('video'), el.querySelector('img'), el.querySelector('.rev')];
    const tempo = el.querySelector('.cam-tempo'), bt = el.querySelector('.cam-bt');
    const fim = el.querySelector('.cam-fim'), base = el.querySelector('.cam-base');
    const sair = v => { clearInterval(timer); stream && stream.getTracks().forEach(t => t.stop()); el.remove(); resolve(v); };
    const marcar = () => { el.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === modo)); bt.classList.toggle('video', modo === 'video'); };
    const fmt = s => `00:${String(s).padStart(2, '0')} / 00:${MAX_S}`;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true });
      ao.srcObject = stream;
    } catch (e) { alertaCamera(el, e, resolve); return; }
    marcar();
    el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { if (!rec || rec.state !== 'recording') { modo = b.dataset.m; marcar(); } });
    el.querySelector('.cam-fechar').onclick = () => sair(null);
    const mostrarFim = url => { ao.hidden = true; base.hidden = true; fim.hidden = false;
      if (modo === 'foto') { img.src = url; img.hidden = false; } else { rev.src = url; rev.hidden = false; } };
    bt.onclick = () => {
      if (modo === 'foto') {
        if (!ao.videoWidth) return;  // câmera ainda abrindo
        const c = document.createElement('canvas'); c.width = ao.videoWidth; c.height = ao.videoHeight;
        c.getContext('2d').drawImage(ao, 0, 0);
        c.toBlob(b => { if (!b) return; blob = b; mostrarFim(URL.createObjectURL(b)); }, 'image/jpeg', 0.85);
        return;
      }
      if (rec && rec.state === 'recording') { rec.stop(); return; }
      partes = []; rec = new MediaRecorder(stream, { videoBitsPerSecond: 2500000 });
      rec.ondataavailable = e => partes.push(e.data);
      rec.onstop = () => { clearInterval(timer); bt.classList.remove('gravando'); tempo.hidden = true;
        blob = new Blob(partes, { type: rec.mimeType.split(';')[0] }); mostrarFim(URL.createObjectURL(blob)); };
      rec.start(); t0 = Date.now(); bt.classList.add('gravando'); tempo.hidden = false; tempo.textContent = fmt(0);
      timer = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); tempo.textContent = fmt(Math.min(s, MAX_S));
        if (s >= MAX_S && rec.state === 'recording') rec.stop(); }, 250);
    };
    el.querySelector('.cam-refazer').onclick = () => { blob = null; img.hidden = rev.hidden = true; fim.hidden = true; ao.hidden = false; base.hidden = false; };
    el.querySelector('.cam-usar').onclick = () => sair(blob && { blob, tipo: blob.type, modo });
  });
}

function alertaCamera(el, e, resolve) {
  el.innerHTML = `<div class="cam-erro">Não consegui abrir a câmera (${e.name}). Libere a câmera para este site no Chrome e tente de novo.<button>Fechar</button></div>`;
  el.querySelector('button').onclick = () => { el.remove(); resolve(null); };
}
