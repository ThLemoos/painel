// Aba "Reações" do painel. Carregado depois do admin.js.
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { app, db, fs, $, el, botao, dataBR } from './nos-core.js';

const toast = m => { const t = $('toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 3500); };
const ICONE = { amei: '❤️', ri: '😂', chorei: '🥹' };
const quando = d => dataBR(d, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

let parar = null, primeira = true;
onAuthStateChanged(getAuth(app), u => {
    parar && parar(); parar = null; primeira = true;
    if (!u) return;
    parar = fs.onSnapshot(
        fs.query(fs.collection(db, 'reacoes'), fs.orderBy('criadoEm', 'desc'), fs.limit(100)),
        s => {
            if (!primeira && s.docChanges().some(c => c.type === 'added')) toast('Ela reagiu a um post 💜');
            primeira = false;

            const cont = { amei: 0, ri: 0, chorei: 0 };
            s.docs.forEach(d => { const t = d.data().tipo; if (t in cont) cont[t]++; });
            $('re-resumo').textContent = `❤️ ${cont.amei}   😂 ${cont.ri}   🥹 ${cont.chorei}`;

            $('re-lista').replaceChildren(...s.docs.map(d => {
                const x = d.data(), c = el('div', 'mu-i');
                c.append(el('span', null,
                    `${ICONE[x.tipo] || ''} ${x.post || x.pagina}` +
                    (x.frase ? ` · “${x.frase}”` : '') +
                    (x.criadoEm ? ` · ${quando(x.criadoEm.toDate())}` : '')));
                c.append(botao('btn ghost', 'Apagar', () => confirm('Apagar de vez?') && fs.deleteDoc(d.ref)));
                return c;
            }));
            if (s.empty) $('re-lista').append(el('p', 'mute peq', 'Nenhuma reação ainda.'));
        },
        e => { console.error(e); $('re-lista').replaceChildren(el('p', 'mute peq', 'Sem permissão. Confira as regras do Firestore.')); }
    );
});

// navegação própria da aba Reações
const telaRe = document.getElementById('v-reacoes');
const btnRe = document.querySelector('[data-ir="reacoes"]');
const outros = document.querySelectorAll('[data-ir]:not([data-ir="reacoes"])');

btnRe.addEventListener('click', e => {
    e.stopImmediatePropagation();
    document.querySelectorAll('.tela').forEach(s => { s.hidden = s !== telaRe; });
    document.querySelectorAll('#nav [data-ir]').forEach(b => b.removeAttribute('aria-current'));
    btnRe.setAttribute('aria-current', 'page');
    window.scrollTo(0, 0);
}, true);

// ao ir para outra aba, esconde a de reações
outros.forEach(b => b.addEventListener('click', () => { telaRe.hidden = true; }));