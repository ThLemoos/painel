// Esconderijo: chat secreto ao vivo, "tô aqui" e toque.
// O mesmo arquivo serve pro blog (ela) e pro painel (ele):
//   <html data-quem="ele" data-porta="#v-inicio .topo h1">   (sem isso: quem = ela, porta = selo T&S)
// As mensagens são criptografadas no aparelho. A palavra secreta nunca é salva nem enviada.
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import * as fs from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const EU = document.documentElement.dataset.quem === 'ele' ? 'ele' : 'ela';
const OUTRO = EU === 'ele' ? 'ela' : 'ele';
const NOME_OUTRO = OUTRO === 'ela' ? 'Ela' : 'Ele';
const PORTA = document.documentElement.dataset.porta || '.mono-sel';
const SEGURAR_MS = 1500;      // tempo segurando a porta
const SUMIU_MS = 45000;       // sem sinal por esse tempo = saiu
const TRANCA_MS = 120000;     // app em segundo plano por 2 min = tranca

const app = getApps()[0] || initializeApp(firebaseConfig);
const db = fs.getFirestore(app);

/* ---------- criptografia ---------- */
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = u8 => btoa(String.fromCharCode(...u8));
const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const normal = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

async function derivar(palavra) {
  const base = await crypto.subtle.importKey('raw', enc.encode(normal(palavra)), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode('esconderijo-v1:' + firebaseConfig.projectId), iterations: 600000 }, base, 384));
  return {
    chave: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']),
    sala: [...bits.slice(32)].map(b => b.toString(16).padStart(2, '0')).join('')   // 32 caracteres
  };
}
async function fechar_(chave, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const dado = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chave, enc.encode(JSON.stringify(obj))));
  return { iv: b64(iv), dado: b64(dado) };
}
async function abrir_(chave, m) {
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(m.iv) }, chave, deB64(m.dado))));
}

/* ---------- tela ---------- */
const css = document.createElement('link');
css.rel = 'stylesheet'; css.href = new URL('../css/esconderijo.css', import.meta.url).href;
document.head.append(css);

const tela = document.createElement('div');
tela.id = 'esc'; tela.hidden = true;
tela.setAttribute('role', 'dialog'); tela.setAttribute('aria-modal', 'true'); tela.setAttribute('aria-label', 'Esconderijo');
tela.innerHTML = `
  <form id="esc-porta" autocomplete="off">
    <button type="button" class="esc-x" aria-label="Fechar">×</button>
    <div class="esc-chave" aria-hidden="true">🗝️</div>
    <input id="esc-palavra" type="password" placeholder="a nossa palavra" aria-label="Palavra secreta" autocapitalize="none" spellcheck="false">
    <button class="esc-btn" type="submit">Entrar</button>
    <p id="esc-aviso" role="status"></p>
  </form>
  <div id="esc-sala" hidden>
    <header>
      <div><b>Esconderijo</b><small id="esc-st"></small></div>
      <button type="button" id="esc-toque-bt">✋ Toque</button>
      <button type="button" class="esc-x" aria-label="Sair e trancar">×</button>
    </header>
    <div id="esc-msgs" aria-live="polite"></div>
    <div id="esc-dig" aria-live="polite"></div>
    <form id="esc-form" autocomplete="off">
      <input id="esc-texto" maxlength="1000" placeholder="escreve aqui…" aria-label="Mensagem">
      <button class="esc-btn" type="submit" aria-label="Enviar">➤</button>
    </form>
    <div id="esc-toque" hidden>
      <p id="esc-toque-st">segure o dedo na tela</p>
      <i id="esc-meu" hidden></i><i id="esc-dele" hidden></i>
      <button type="button" id="esc-toque-sair">voltar pra conversa</button>
    </div>
  </div>`;
document.body.append(tela);
const $ = id => tela.querySelector('#' + id);

/* ---------- estado ---------- */
let sessao = null;   // { chave, sala, subs, timers, meu, outro }
let numero = 0;      // muda a cada abre/fecha, pra descartar respostas atrasadas

const refMsgs = () => fs.collection(db, 'esconderijo', sessao.sala, 'msgs');
const refAqui = quem => fs.doc(db, 'esconderijo', sessao.sala, 'aqui', quem);
const EST = { on: true, dig: false, toque: false, x: 0, y: 0 };

function sinal(mudou) {
  if (!sessao) return;
  Object.assign(EST, mudou);
  fs.setDoc(refAqui(EU), { ...EST, visto: fs.serverTimestamp() }).catch(falha);
}
function falha(e) {
  console.error(e);
  const txt = e.code === 'permission-denied' ? 'Falta publicar as regras do Firestore.' : 'Sem conexão. Tenta de novo.';
  $('esc-st').textContent = txt; $('esc-aviso').textContent = txt;
}

// compara horários do servidor, então relógio errado no celular não atrapalha
function outroAqui() {
  const m = sessao?.meu?.visto, o = sessao?.outro;
  return !!(o && o.on && o.visto && m && m.toMillis() - o.visto.toMillis() < SUMIU_MS);
}

let juntosAntes = false;
function desenhaPresenca() {
  if (!sessao) return;
  const aqui = outroAqui();
  $('esc-st').textContent = aqui ? NOME_OUTRO + ' está aqui agora' : 'só você por enquanto';
  tela.classList.toggle('juntos', aqui);
  if (aqui && !juntosAntes) vibrar([60, 80, 60]);
  juntosAntes = aqui;
  $('esc-dig').textContent = aqui && sessao.outro.dig ? NOME_OUTRO.toLowerCase() + ' está digitando…' : '';
  desenhaToque();
}

/* ---------- mensagens ---------- */
let desenhando = 0;
async function desenhaMsgs(docs) {
  const vez = ++desenhando, s = sessao;
  const itens = await Promise.all(docs.map(async d => {
    const m = d.data({ serverTimestamps: 'estimate' });
    try { return { ...(await abrir_(s.chave, m)), em: m.criadoEm.toDate() }; } catch { return null; }
  }));
  if (vez !== desenhando || s !== sessao) return;
  const box = $('esc-msgs'); box.replaceChildren();
  const lista = itens.filter(Boolean).reverse();
  if (!lista.length) { const p = document.createElement('p'); p.className = 'esc-vazio'; p.textContent = 'Ninguém escreveu aqui ainda.'; box.append(p); return; }
  let dia = '';
  for (const m of lista) {
    const d = m.em.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
    if (d !== dia) { dia = d; const s2 = document.createElement('div'); s2.className = 'esc-dia'; s2.textContent = d; box.append(s2); }
    const b = document.createElement('div'); b.className = 'esc-msg' + (m.q === EU ? ' minha' : '');
    const t = document.createElement('span'); t.textContent = m.t;
    const h = document.createElement('small'); h.textContent = m.em.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    b.append(t, h); box.append(b);
  }
  box.scrollTop = box.scrollHeight;
}

let digT = 0;
$('esc-texto').addEventListener('input', () => {
  if (!EST.dig) sinal({ dig: true });
  clearTimeout(digT); digT = setTimeout(() => sinal({ dig: false }), 2500);
});
$('esc-form').addEventListener('submit', async e => {
  e.preventDefault();
  const campo = $('esc-texto'), texto = campo.value.trim();
  if (!texto || !sessao) return;
  const s = sessao; campo.value = ''; campo.focus();
  clearTimeout(digT); sinal({ dig: false });
  try {
    const selado = await fechar_(s.chave, { t: texto, q: EU });
    await fs.addDoc(fs.collection(db, 'esconderijo', s.sala, 'msgs'), { quem: EU, ...selado, criadoEm: fs.serverTimestamp() });
  } catch (err) { campo.value = texto; falha(err); }
});

/* ---------- toque ---------- */
const area = $('esc-toque');
let segurando = false, ultimoEnvio = 0, pendente = 0, batida = 0;
const vibrar = p => { try { navigator.vibrate?.(p); } catch { } };

function mover(e) {
  const r = area.getBoundingClientRect();
  EST.x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  EST.y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
  desenhaToque();
  // no máximo 4 envios por segundo, pra não gastar a cota grátis do Firebase
  clearTimeout(pendente);
  const falta = 250 - (Date.now() - ultimoEnvio);
  const enviar = () => { ultimoEnvio = Date.now(); sinal({ toque: segurando }); };
  if (falta <= 0) enviar(); else pendente = setTimeout(enviar, falta);
}
function soltar() {
  if (!segurando) return;
  segurando = false; clearTimeout(pendente); sinal({ toque: false }); desenhaToque();
}
area.addEventListener('pointerdown', e => {
  if (e.target.closest('button')) return;
  e.preventDefault(); segurando = true; area.setPointerCapture(e.pointerId); vibrar(20); mover(e);
});
area.addEventListener('pointermove', e => { if (segurando) mover(e); });
area.addEventListener('pointerup', soltar);
area.addEventListener('pointercancel', soltar);
area.addEventListener('contextmenu', e => e.preventDefault());

function desenhaToque() {
  if (!sessao || area.hidden) return;
  const o = sessao.outro, dele = outroAqui() && o.toque;
  const poe = (i, ver, x, y) => { i.hidden = !ver; i.style.left = x * 100 + '%'; i.style.top = y * 100 + '%'; };
  poe($('esc-meu'), segurando, EST.x, EST.y);
  poe($('esc-dele'), dele, o?.x || 0, o?.y || 0);
  const dist = segurando && dele ? Math.hypot(EST.x - o.x, EST.y - o.y) : 9;
  const achou = dist < .14;
  area.classList.toggle('achou', achou);
  $('esc-toque-st').textContent = achou ? 'vocês se encontraram ♥'
    : segurando && dele ? 'procura… arrasta o dedo até a outra luz'
    : dele ? NOME_OUTRO + ' está te esperando. Segura também.'
    : segurando ? 'esperando ' + NOME_OUTRO.toLowerCase() + '…'
    : 'segure o dedo na tela';
  if (achou && !batida) { const pulso = () => vibrar([90, 90, 160]); pulso(); batida = setInterval(pulso, 900); }
  if (!achou && batida) { clearInterval(batida); batida = 0; vibrar(0); }
}
$('esc-toque-bt').addEventListener('click', () => { $('esc-texto').blur(); area.hidden = false; desenhaToque(); });
$('esc-toque-sair').addEventListener('click', () => { soltar(); area.hidden = true; clearInterval(batida); batida = 0; vibrar(0); });

/* ---------- entrar e sair ---------- */
function mostrarPorta() {
  numero++;
  tela.hidden = false; $('esc-porta').hidden = false; $('esc-sala').hidden = true;
  $('esc-aviso').textContent = ''; $('esc-palavra').value = '';
  document.body.style.overflow = 'hidden';
  $('esc-palavra').focus();
}
function trancar() {
  numero++;
  if (sessao) {
    sinal({ on: false, dig: false, toque: false });
    sessao.subs.forEach(f => f()); sessao.timers.forEach(clearInterval); sessao = null;
  }
  clearInterval(batida); batida = 0; segurando = false; juntosAntes = false;
  area.hidden = true; $('esc-msgs').replaceChildren(); $('esc-texto').value = ''; $('esc-palavra').value = '';
  tela.hidden = true; tela.classList.remove('juntos'); document.body.style.overflow = '';
}

$('esc-porta').addEventListener('submit', async e => {
  e.preventDefault();
  const palavra = $('esc-palavra').value;
  if (normal(palavra).length < 12) { $('esc-aviso').textContent = 'Essa não é a nossa palavra.'; return; }
  const vez = ++numero, botao = e.target.querySelector('.esc-btn');
  botao.disabled = true; $('esc-aviso').textContent = 'abrindo…';
  try {
    const k = await derivar(palavra);
    if (vez !== numero) return;
    sessao = { ...k, subs: [], timers: [], meu: null, outro: null };
    Object.assign(EST, { on: true, dig: false, toque: false, x: 0, y: 0 });
    $('esc-porta').hidden = true; $('esc-sala').hidden = false; $('esc-palavra').value = '';
    sessao.subs.push(
      fs.onSnapshot(fs.query(refMsgs(), fs.orderBy('criadoEm', 'desc'), fs.limit(150)), s => desenhaMsgs(s.docs), falha),
      ...[EU, OUTRO].map(q => fs.onSnapshot(refAqui(q), { includeMetadataChanges: true }, s => {
        if (s.metadata.hasPendingWrites) return;   // só vale o horário confirmado pelo servidor
        sessao[q === EU ? 'meu' : 'outro'] = s.data() || null; desenhaPresenca();
      }, falha))
    );
    sinal();
    sessao.timers.push(setInterval(() => { if (!document.hidden) sinal(); }, 15000));
  } catch (err) { falha(err); }
  finally { botao.disabled = false; }
});
tela.querySelectorAll('.esc-x').forEach(b => b.addEventListener('click', trancar));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !tela.hidden) trancar(); });

let escondidoT = 0;
document.addEventListener('visibilitychange', () => {
  if (!sessao) return;
  if (document.hidden) { soltar(); sinal({ on: false, dig: false }); escondidoT = Date.now(); }
  else if (Date.now() - escondidoT > TRANCA_MS) trancar();
  else sinal({ on: true });
});
addEventListener('pagehide', () => sinal({ on: false, dig: false, toque: false }));

/* ---------- porta escondida: segurar o dedo ---------- */
const porta = document.querySelector(PORTA);
if (porta) {
  porta.classList.add('esc-porta-alvo');
  let t = 0, x = 0, y = 0;
  const cancela = () => clearTimeout(t);
  porta.addEventListener('pointerdown', e => { x = e.clientX; y = e.clientY; cancela(); t = setTimeout(() => { vibrar(30); mostrarPorta(); }, SEGURAR_MS); });
  porta.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - x, e.clientY - y) > 12) cancela(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => porta.addEventListener(n, cancela));
  porta.addEventListener('contextmenu', e => e.preventDefault());
}
