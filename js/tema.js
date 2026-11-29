/* tema.js: funções novas, só adiciona coisas (não mexe em nada do fluxo existente) */
(function () {
    'use strict';
    var d = document;
    function $(s, r) { return (r || d).querySelector(s); }
    function mk(t, c, h) { var e = d.createElement(t); e.className = c; if (h) e.innerHTML = h; return e; }

    /* 1. barra de leitura (todas as páginas que rolam) */
    var pb = mk('div', 'tm-progress'); pb.setAttribute('aria-hidden', 'true'); d.body.appendChild(pb);
    function prog() {
        var m = d.documentElement.scrollHeight - innerHeight;
        pb.style.transform = 'scaleX(' + (m > 8 ? Math.min(1, scrollY / m) : 0) + ')';
    }
    addEventListener('scroll', prog, { passive: true }); addEventListener('resize', prog); prog();

    /* 2. brilho que segue o dedo/mouse nos cards */
    d.addEventListener('pointermove', function (e) {
        var c = e.target.closest && e.target.closest('.post'); if (!c) return;
        var r = c.getBoundingClientRect();
        c.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        c.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }, { passive: true });

    /* daqui pra baixo: só na página inicial */
    var hero = $('.hero'); if (!hero) return;
    var sec = $('section.next'); if (!sec) return;
    if (!sec.id) sec.id = 'posts';

    /* 3. contador de posts abertos (acompanha quando um post destranca) */
    var grid = $('.post-grid', sec);
    if (grid) {
        var st = mk('div', 'tm-stat'); grid.parentNode.insertBefore(st, grid);
        var cnt = function () {
            var all = grid.querySelectorAll('.post').length, lk = grid.querySelectorAll('.post.locked').length, a = all - lk;
            st.innerHTML = '<div class="tm-stat-t"><b>' + a + '</b> de ' + all + ' posts abertos</div><div class="tm-stat-b"><i style="width:' + (all ? a / all * 100 : 0) + '%"></i></div>';
        };
        cnt();
        new MutationObserver(cnt).observe(grid, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }

    /* 4. dock de atalhos */
    var alvos = [[hero, 'Início', '#'], [sec, 'Posts', '#' + sec.id], [$('#seus-posts'), 'Seus posts', '#seus-posts'], [$('#cartas'), 'Surpresas', '#cartas']];
    var dock = mk('nav', 'tm-dock'); dock.setAttribute('aria-label', 'Atalhos');
    alvos.forEach(function (a) { if (a[0]) dock.appendChild(mk('a', '', a[1])).setAttribute('href', a[2]); });
    d.body.appendChild(dock);
    var links = dock.querySelectorAll('a');
    dock.addEventListener('click', function (e) {
        var l = e.target.closest('a'); if (l && l.getAttribute('href') === '#') { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); }
    });
    var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
            if (e.isIntersecting) links.forEach(function (l, i) { l.classList.toggle('on', i === e.target._i); });
        });
    }, { rootMargin: '-45% 0px -45% 0px' });
    var n = 0; alvos.forEach(function (a) { if (a[0]) { a[0]._i = n++; io.observe(a[0]); } });

    /* 5. dias juntos (preencha data-desde no index, ex.: 2026-05-20) */
    var j = $('#juntos');
    if (j) {
        var v = j.getAttribute('data-desde'), t = Date.parse(v);
        if (v && !isNaN(t)) {
            var dias = Math.floor((Date.now() - t) / 864e5);
            if (dias >= 0) { j.innerHTML = '<b>' + dias + '</b> dias juntos'; j.hidden = false; }
        }
    }
})();
