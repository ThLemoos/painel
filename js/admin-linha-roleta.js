// Abas "Linha do tempo" e "Roleta" do painel. Carregado depois do admin.js (que já iniciou o Firebase e o login).
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { app, db, fs, $, el, botao, agora, comprimir, deISO, dataBR, hojeISO } from './nos-core.js';

const toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 3500); };
async function tentar(fn, ok) { try { await fn(); if (ok) toast(ok); return true; } catch (e) { console.error(e); toast('Não deu: ' + (e.code || e.message)); return false; } }
const vazio = t => el('p', 'mute peq', t);
const apagar = ref => botao('btn ghost lr-apagar', 'Apagar', () => confirm('Apagar de vez?') && tentar(() => fs.deleteDoc(ref), 'Apagado'));
const semPermissao = id => e => { console.error(e); $(id).replaceChildren(vazio('Não consegui carregar. Confira as regras do Firestore.')); };

/* ====================== linha do tempo ====================== */
$('lt-data').max = hojeISO();
$('lt-form').onsubmit = async e => {
  e.preventDefault();
  const b = e.submitter, arq = $('lt-arq').files[0]; if (!arq) return;
  b.disabled = true;
  if (await tentar(async () => fs.addDoc(fs.collection(db, 'linha'), { img: await comprimir(arq), data: $('lt-data').value, legenda: $('lt-leg').value.trim(), local: $('lt-local').value.trim(), quem: 'ele', criadoEm: agora() }), 'Foto guardada 💜')) e.target.reset();
  b.disabled = false;
};
// ordem escolhida no painel; foto sem "ordem" (nova) vai pro fim, por data
const posicao = d => typeof d.data().ordem === 'number' ? d.data().ordem : Infinity;
const emOrdem = docs => [...docs].sort((a, b) => (posicao(a) - posicao(b) || 0) || String(a.data().data).localeCompare(String(b.data().data)));
let fotos = [], rascunho = null, pararLinha = null;
const btOrg = botao('btn ghost', '↕ Organizar fotos', () => { rascunho = emOrdem(fotos); desenharLinha(); });
$('lt-lista').before(btOrg);

function mover(de, para) {
  if (para < 0 || para >= rascunho.length) return;
  rascunho.splice(para, 0, ...rascunho.splice(de, 1));
  desenharLinha();
}
async function gravarOrdem(lista, valor, ok) {
  const lote = fs.writeBatch(db);
  lista.forEach((d, i) => lote.update(d.ref, { ordem: valor(i) }));
  if (await tentar(() => lote.commit(), ok)) { rascunho = null; desenharLinha(); }
}
function desenharOrganizar() {
  const barra = el('div', 'lr-barra');
  barra.append(
    botao('btn', 'Salvar ordem', () => gravarOrdem(rascunho, i => i, 'Ordem salva 💜')),
    botao('btn ghost', 'Cancelar', () => { rascunho = null; desenharLinha(); }),
    botao('btn ghost', 'Voltar à ordem por data', () => confirm('Desfazer a ordem personalizada?') && gravarOrdem(rascunho, () => fs.deleteField(), 'Ordenado por data')));
  $('lt-lista').replaceChildren(barra, ...rascunho.map((d, i) => {
    const x = d.data(), linha = el('div', 'lr-org'), img = el('img'), txt = el('span', null, (i + 1) + '. ' + x.legenda);
    if (String(x.img).startsWith('data:image/jpeg;base64,')) img.src = x.img;
    img.alt = '';
    const seta = (rotulo, nome, para) => { const b = botao('btn ghost', rotulo, () => mover(i, para)); b.title = nome; b.setAttribute('aria-label', nome); b.disabled = para < 0 || para >= rascunho.length || para === i; return b; };
    linha.append(img, txt, seta('⤒', 'Mandar pro começo', 0), seta('↑', 'Subir', i - 1), seta('↓', 'Descer', i + 1));
    return linha;
  }));
}
function desenharLinha() {
  btOrg.hidden = !!rascunho || fotos.length < 2;
  if (rascunho) return desenharOrganizar();
  $('lt-lista').replaceChildren(...emOrdem(fotos).map(d => {
    const x = d.data(), f = el('figure', 'lr-foto'), img = el('img'), c = el('figcaption', null, x.legenda);
    if (String(x.img).startsWith('data:image/jpeg;base64,')) img.src = x.img;
    img.alt = x.legenda; img.loading = 'lazy';
    c.append(el('small', null, dataBR(deISO(x.data)) + (x.local ? ' · 📍 ' + x.local : '') + ' · por ' + (x.quem === 'ele' ? 'Thiago' : 'Sandy')));
    f.append(img, c, apagar(d.ref)); return f;
  }));
  if (!fotos.length) $('lt-lista').append(vazio('A primeira foto ainda está pra chegar.'));
}
// carrega todas: a ordem personalizada não funciona vendo só um pedaço
function ligarLinha() {
  pararLinha && pararLinha();
  $('lt-mais').hidden = true;
  pararLinha = fs.onSnapshot(fs.query(fs.collection(db, 'linha'), fs.orderBy('data', 'asc')), s => {
    fotos = s.docs;
    if (!rascunho) desenharLinha();   // não bagunça enquanto você organiza
  }, semPermissao('lt-lista'));
}

/* ====================== roleta ====================== */
let ideias = [], girando = false, pararRoleta = null;
$('ro-form').onsubmit = async e => {
  window.__admMexi = Date.now();
  e.preventDefault();
  const texto = $('ro-nova').value.trim(); if (!texto) return;
  if (await tentar(() => fs.addDoc(fs.collection(db, 'ideias'), { texto, feito: false, feitoEm: null, criadoEm: agora() }), 'Entrou na lista')) e.target.reset();
};
$('ro-girar').onclick = () => {
  if (girando) return;
  const livres = ideias.filter(i => !i.feito);
  if (!livres.length) { $('ro-tela').textContent = 'Coloquem ideias novas na lista 💡'; return; }
  const sorteada = livres[Math.floor(Math.random() * livres.length)];
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { $('ro-tela').textContent = '🎉 ' + sorteada.texto; return; }
  girando = true; let n = 0;
  (function passo() {
    if (n++ < 22) { $('ro-tela').textContent = livres[n % livres.length].texto; setTimeout(passo, 60 + n * n * .6); }
    else { $('ro-tela').textContent = '🎉 ' + sorteada.texto; girando = false; }
  })();
};
function ligarRoleta() {
  pararRoleta = fs.onSnapshot(fs.query(fs.collection(db, 'ideias'), fs.orderBy('criadoEm', 'asc')), s => {
    ideias = s.docs.map(d => ({ ...d.data(), id: d.id, ref: d.ref }));
    $('ro-cont').textContent = `${ideias.filter(i => i.feito).length} de ${ideias.length} já vividas`;
    $('ro-lista').replaceChildren(...ideias.map(i => {
      const linha = el('div', 'lr-ideia' + (i.feito ? ' feito' : '')), rotulo = el('label'), c = el('input');
      c.type = 'checkbox'; c.checked = !!i.feito;
      c.onchange = async () => { window.__admMexi = Date.now(); if (!await tentar(() => fs.updateDoc(fs.doc(db, 'ideias', i.id), { feito: c.checked, feitoEm: c.checked ? agora() : null }))) c.checked = !c.checked; };
      rotulo.append(c, el('span', null, i.texto));
      if (i.feito && i.feitoEm) rotulo.append(el('small', 'mute peq', dataBR(i.feitoEm.toDate(), { day: '2-digit', month: '2-digit' })));
      linha.append(rotulo, apagar(i.ref)); return linha;
    }));
  }, semPermissao('ro-lista'));
}

onAuthStateChanged(getAuth(app), u => {
  pararLinha && pararLinha(); pararRoleta && pararRoleta(); pararLinha = pararRoleta = null;
  if (u) { ligarLinha(); ligarRoleta(); }
});