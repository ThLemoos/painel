// Aba "Músicas" do painel. Carregado depois do admin.js (que já iniciou o Firebase e o login).
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { app, db, fs, $, el, botao, agora, lerMusica, player } from './nos-core.js';

const toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 3500); };
async function tentar(fn, ok) { try { await fn(); toast(ok); return true; } catch (e) { console.error(e); toast('Não deu: ' + (e.code || e.message)); return false; } }

$('mu-form').onsubmit = async e => {
  e.preventDefault();
  const m = lerMusica($('mu-url').value); if (!m) return toast('Link do Spotify, Deezer ou YouTube, com https');
  if (await tentar(() => fs.addDoc(fs.collection(db, 'playlist'), { url: m.url, nome: $('mu-nome').value.trim(), recado: $('mu-recado').value.trim(), quem: 'ele', criadoEm: agora() }), 'Música adicionada')) e.target.reset();
};

function linha(d) {
  const x = d.data(), m = lerMusica(x.url), c = el('div', 'mu-i');
  c.append(el('span', null, `${x.quem === 'ele' ? 'Você' : 'Ela'}: ${x.nome}${x.recado ? ' · “' + x.recado + '”' : ''}`));
  if (m) {
    if (m.embed) { const ouvir = botao('btn ghost', '▶ Ouvir', () => { ouvir.replaceWith(player(m)); }); c.append(ouvir); }
    const a = el('a', 'btn ghost', 'Abrir ↗'); a.href = m.url; a.target = '_blank'; a.rel = 'noopener'; c.append(a);
  }
  c.append(botao('btn ghost', 'Apagar', () => confirm('Apagar de vez?') && tentar(() => fs.deleteDoc(d.ref), 'Apagada')));
  return c;
}

let parar = null;
onAuthStateChanged(getAuth(app), u => {
  parar && parar(); parar = null;
  if (!u) return;
  parar = fs.onSnapshot(fs.query(fs.collection(db, 'playlist'), fs.orderBy('criadoEm', 'desc'), fs.limit(100)),
    s => { $('mu-lista').replaceChildren(...s.docs.map(linha)); if (s.empty) $('mu-lista').append(el('p', 'mute peq', 'Nenhuma música ainda.')); },
    e => { console.error(e); $('mu-lista').replaceChildren(el('p', 'mute peq', 'Sem permissão. Confira as regras do Firestore.')); });
});
