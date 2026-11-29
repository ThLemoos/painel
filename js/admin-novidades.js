// Aba "Nós" do painel. Carregado depois do admin.js (que já iniciou o Firebase e o login).
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { app, db, fs, $, el, botao, agora, comprimir, lerMusica, hojeISO, deISO, dataBR } from './nos-core.js';
import { PERGUNTAS_DO_DIA as LISTA, INICIO_PERGUNTAS as INICIO } from './conteudo.js';

const toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 3500); };
async function tentar(fn, ok) { try { await fn(); if (ok) toast(ok); return true; } catch (e) { console.error(e); toast('Não deu: ' + (e.code || e.message)); return false; } }
const vazio = t => el('p', 'mute peq', t);
function item(texto, ...acoes) { const d = el('div', 'nos-i'); d.append(el('span', null, texto), ...acoes); return d; }
const apagar = ref => botao('btn ghost', 'Apagar', () => confirm('Apagar de vez?') && tentar(() => fs.deleteDoc(ref), 'Apagado'));
let subs = [];
function escutar(q, fn, caixa) {
  subs.push(fs.onSnapshot(q, fn, e => { console.error(e); $(caixa).replaceChildren(vazio('Sem permissão. Publique o arquivo firestore.rules.')); }));
}

/* ---- próximo encontro ---- */
$('enc-form').onsubmit = e => {
  e.preventDefault();
  tentar(() => fs.setDoc(fs.doc(db, 'config', 'encontro'), { titulo: $('enc-titulo').value.trim(), data: $('enc-data').value, local: $('enc-local').value.trim(), atualizadoEm: agora() }), 'Encontro salvo');
};
$('enc-limpar').onclick = () => tentar(() => fs.deleteDoc(fs.doc(db, 'config', 'encontro')), 'Cartão escondido');

/* ---- avisar o celular dela ---- */
$('av-form').onsubmit = async e => {
  e.preventDefault();
  const quando = $('av-quando').value ? new Date($('av-quando').value) : new Date();
  if (await tentar(() => fs.addDoc(fs.collection(db, 'avisos'), { texto: $('av-texto').value.trim(), url: $('av-url').value.trim() || './', quando: fs.Timestamp.fromDate(quando), enviado: false, criadoEm: agora() }), 'Aviso agendado')) e.target.reset();
};

/* ---- pergunta do dia ---- */
const dia = () => $('pa-dia').value;
const perguntaDe = d => { const n = Math.round((deISO(d) - deISO(INICIO)) / 864e5); return LISTA[((n % LISTA.length) + LISTA.length) % LISTA.length]; };
async function verPergunta() {
  const d = dia(), box = $('pa-box'); if (!d) return;
  if (d < INICIO) { box.replaceChildren(vazio('As perguntas começam em ' + dataBR(deISO(INICIO)) + '.')); return; }
  box.replaceChildren(el('b', null, perguntaDe(d)));
  const ref = q => fs.doc(db, 'perguntas', d, 'respostas', q);
  try {
    const meu = await fs.getDoc(ref('ele'));
    if (!meu.exists()) {
      const t = el('textarea', 'nos-campo'); t.rows = 3; t.maxLength = 800; t.placeholder = 'Responda para poder ver a dela';
      box.append(t, botao('btn', 'Responder', async () => { if (t.value.trim() && await tentar(() => fs.setDoc(ref('ele'), { texto: t.value.trim(), pergunta: perguntaDe(d), dia: d, criadoEm: agora() }), 'Respondido')) verPergunta(); }));
      return;
    }
    const dela = await fs.getDoc(ref('ela'));
    box.append(el('p', null, 'Você: ' + meu.data().texto), el('p', null, 'Ela: ' + (dela.exists() ? dela.data().texto : '⏳ ainda não respondeu')));
  } catch (e) { console.error(e); box.append(vazio('Não consegui carregar. Confira as regras do Firestore.')); }
}
$('pa-dia').onchange = verPergunta; $('pa-atualizar').onclick = verPergunta;

/* ---- playlist e trilha ---- */
$('mu-form').onsubmit = async e => {
  e.preventDefault();
  const m = lerMusica($('mu-url').value); if (!m) return toast('Link do Spotify, Deezer ou YouTube, com https');
  if (await tentar(() => fs.addDoc(fs.collection(db, 'playlist'), { url: m.url, nome: $('mu-nome').value.trim(), recado: $('mu-recado').value.trim(), quem: 'ele', criadoEm: agora() }), 'Música adicionada')) e.target.reset();
};
$('mu-semtrilha').onclick = () => tentar(() => fs.deleteDoc(fs.doc(db, 'config', 'trilha')), 'Trilha desligada');

/* ---- fotos da linha do tempo ---- */
$('lf-form').onsubmit = async e => {
  e.preventDefault(); const b = e.submitter, arq = $('lf-arq').files[0]; if (!arq) return; b.disabled = true;
  if (await tentar(async () => fs.addDoc(fs.collection(db, 'linha'), { img: await comprimir(arq), data: $('lf-data').value, legenda: $('lf-leg').value.trim(), local: $('lf-local').value.trim(), quem: 'ele', criadoEm: agora() }), 'Foto guardada')) e.target.reset();
  b.disabled = false;
};

/* ---- roleta ---- */
$('id-form').onsubmit = async e => {
  e.preventDefault();
  if (await tentar(() => fs.addDoc(fs.collection(db, 'ideias'), { texto: $('id-texto').value.trim(), feito: false, feitoEm: null, criadoEm: agora() }), 'Ideia salva')) e.target.reset();
};

// fotos da linha do tempo, de 12 em 12 (para gastar poucas leituras)
let qtdFotos = 12, pararFotos = null;
function ligarFotos() {
  pararFotos && pararFotos();
  pararFotos = fs.onSnapshot(fs.query(fs.collection(db, 'linha'), fs.orderBy('data', 'desc'), fs.limit(qtdFotos)), s => {
    $('lf-mais').hidden = s.size < qtdFotos;
    $('lf-lista').replaceChildren(...s.docs.map(d => {
      const x = d.data(), f = el('figure', 'nos-foto'), img = el('img');
      if (String(x.img).startsWith('data:image/jpeg;base64,')) img.src = x.img;
      img.alt = x.legenda; img.loading = 'lazy';
      const info = [dataBR(deISO(x.data)), x.local && '📍 ' + x.local, 'por ' + (x.quem === 'ele' ? 'você' : 'ela')].filter(Boolean).join(' · ');
      f.append(img, el('figcaption', null, x.legenda), el('p', 'mute peq', info), apagar(d.ref));
      return f;
    }));
    if (s.empty) $('lf-lista').append(vazio('Nenhuma foto ainda.'));
  }, e => { console.error(e); $('lf-lista').replaceChildren(vazio('Não consegui carregar as fotos. Confira as regras do Firestore.')); });
  subs.push(pararFotos);
}
$('lf-mais').onclick = () => { qtdFotos += 12; ligarFotos(); };

function ligar() {
  const col = (n, campo, ordem, max) => fs.query(fs.collection(db, n), fs.orderBy(campo, ordem), fs.limit(max));
  escutar(fs.doc(db, 'config', 'encontro'), s => { const x = s.data() || {}; $('enc-titulo').value = x.titulo || ''; $('enc-data').value = x.data || ''; $('enc-local').value = x.local || ''; }, 'pa-box');
  let primeira = true;
  escutar(col('reacoes', 'criadoEm', 'desc', 50), s => {
    if (!primeira && s.docChanges().some(c => c.type === 'added')) toast('Ela reagiu a um post 💜');
    primeira = false;
    const icone = { amei: '❤️', ri: '😂', chorei: '🥹' };
    $('re-lista').replaceChildren(...s.docs.map(d => { const x = d.data(); return item(`${icone[x.tipo] || ''} ${x.post}${x.frase ? ' · “' + x.frase + '”' : ''}${x.criadoEm ? ' · ' + dataBR(x.criadoEm.toDate(), { day: '2-digit', month: '2-digit' }) : ''}`, apagar(d.ref)); }));
    if (s.empty) $('re-lista').append(vazio('Nenhuma reação ainda.'));
  }, 're-lista');
  escutar(col('avisos', 'criadoEm', 'desc', 10), s => $('av-lista').replaceChildren(...s.docs.map(d => item((d.data().enviado ? '✅ ' : '⏳ ') + d.data().texto, apagar(d.ref)))), 'av-lista');
  escutar(col('playlist', 'criadoEm', 'desc', 100), s => $('mu-lista').replaceChildren(...s.docs.map(d => {
    const x = d.data();
    return item(`${x.quem === 'ele' ? 'Você' : 'Ela'}: ${x.nome}${x.recado ? ' · “' + x.recado + '”' : ''}`,
      botao('btn ghost', 'Usar como trilha', () => lerMusica(x.url)?.embed ? tentar(() => fs.setDoc(fs.doc(db, 'config', 'trilha'), { url: x.url, nome: x.nome }), 'Trilha definida') : toast('Link curto não toca como trilha. Use o link completo.')), apagar(d.ref));
  })), 'mu-lista');
  ligarFotos();
  escutar(col('ideias', 'criadoEm', 'asc', 200), s => $('id-lista').replaceChildren(...s.docs.map(d => item((d.data().feito ? '✅ ' : '▫️ ') + d.data().texto, apagar(d.ref)))), 'id-lista');
  $('pa-dia').value = hojeISO(); verPergunta();
}
onAuthStateChanged(getAuth(app), u => { subs.forEach(f => f()); subs = []; if (u) ligar(); });
