// Funções compartilhadas pelas novidades (Firestore, utilidades).
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import * as fs from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

export { fs };
export const app = getApps()[0] || initializeApp(firebaseConfig);
export const db = fs.getFirestore(app);
export const $ = id => document.getElementById(id);
export function el(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
export function botao(cls, txt, ao) { const b = el('button', cls, txt); b.type = 'button'; if (ao) b.onclick = ao; return b; }
export const ler = (k, padrao) => { try { const v = localStorage.getItem(k); return v === null ? padrao : JSON.parse(v); } catch (_) { return padrao; } };
export const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { } };
export const agora = () => fs.serverTimestamp();
export const dataBR = (d, op = { day: 'numeric', month: 'long', year: 'numeric' }) => d.toLocaleDateString('pt-BR', op);
// "2026-12-01" no fuso de Brasília
export const hojeISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
export const deISO = s => new Date(s + 'T12:00:00-03:00');

// só aceita links do Spotify, do Deezer e do YouTube; devolve também o endereço do player
export function lerMusica(texto) {
  let u; try { u = new URL(String(texto).trim()); } catch (_) { return null; }
  if (u.protocol !== 'https:') return null;
  const h = u.hostname.replace(/^(www|m|music)\./, '');
  if (h === 'open.spotify.com') {
    const m = u.pathname.match(/\/(track|album|playlist|episode)\/([A-Za-z0-9]+)/);
    return m ? { url: u.href, servico: 'Spotify', embed: `https://open.spotify.com/embed/${m[1]}/${m[2]}`, alto: 152 } : null;
  }
  // link curto do app do Deezer: dá para abrir, mas não dá para montar o player
  if (h === 'link.deezer.com' || h === 'deezer.page.link') return { url: u.href, servico: 'Deezer', embed: null };
  if (h === 'deezer.com') {
    const m = u.pathname.match(/^\/(?:[a-z]{2}\/)?(track|album|playlist|episode)\/(\d+)\/?$/);
    return m ? { url: u.href, servico: 'Deezer', embed: `https://widget.deezer.com/widget/dark/${m[1]}/${m[2]}`, alto: m[1] === 'track' || m[1] === 'episode' ? 152 : 300 } : null;
  }
  let id = null;
  if (h === 'youtu.be') id = u.pathname.slice(1);
  else if (h === 'youtube.com') id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]+)/) || [])[1];
  return id && /^[\w-]{11}$/.test(id) ? { url: u.href, servico: 'YouTube', embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`, alto: 200 } : null;
}

export function player(m) {
  const f = el('iframe', 'nv-player'); f.src = m.embed; f.height = m.alto; f.title = 'Player do ' + m.servico;
  f.allow = 'autoplay; encrypted-media'; f.loading = 'lazy';
  return f;
}

// o navegador não abre HEIC/HEIF: converte para JPEG (o conversor só é baixado quando precisa)
async function converterHeic(arquivo) {
  if (!window.HeicTo) await new Promise((ok, erro) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/heic-to@1.6.7/dist/iife/heic-to.js';
    s.onload = ok; s.onerror = () => { s.remove(); erro(new Error('sem internet para converter a foto')); };
    document.head.append(s);
  });
  return window.HeicTo({ blob: arquivo, type: 'image/jpeg', quality: .9 });
}

// reduz a foto no aparelho para caber no Firestore (limite de 1 MB por documento)
export async function comprimir(arquivo, limite = 280000) {
  let url = URL.createObjectURL(arquivo);
  try {
    const img = new Image(); img.src = url;
    try { await img.decode(); }
    catch (e) {
      if (!/\.hei[cf]$/i.test(arquivo.name) && !/hei[cf]/i.test(arquivo.type)) throw e;
      const jpg = await converterHeic(arquivo);
      URL.revokeObjectURL(url); url = URL.createObjectURL(jpg);
      img.src = url; await img.decode();
    }
    let lado = 1280, q = .82;
    for (let i = 0; i < 9; i++) {
      const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const dados = c.toDataURL('image/jpeg', q);
      if (dados.length <= limite) return dados;
      q = Math.max(.55, q - .09); lado = Math.round(lado * .85);
    }
    throw new Error('foto grande demais');
  } finally { URL.revokeObjectURL(url); }
}
