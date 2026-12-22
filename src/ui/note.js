'use strict';
const $ = (id) => document.getElementById(id);
waqfa.note('view').then((v) => { if (!v) return; const L = I18N.lang(v.lang); document.documentElement.lang = L.code; document.documentElement.dir = L.dir; $('t').textContent = L.t('noteBack'); $('n').textContent = v.text; $('ok').textContent = L.t('noteOk'); });
$('ok').onclick = () => waqfa.note('done');
