'use strict';
// Waqfa's page for a site that it blocks. It does not name the site. The words of the prayer are in Sahih Muslim, 2721.
const WORDS = {
  en: ['This page stays closed', 'You asked Waqfa to keep sites like this away. You can carry on with something better.', 'Go back', 'Close this tab', 'O Allah, I ask You for guidance, piety, chastity and contentment.'],
  tr: ['Bu sayfa kapalı kalıyor', 'Waqfa’dan bu tür siteleri uzak tutmasını istedin. Daha hayırlı bir şeyle devam edebilirsin.', 'Geri dön', 'Bu sekmeyi kapat', 'Allah’ım, Senden hidayet, takva, iffet ve gönül zenginliği dilerim.'],
  ar: ['تبقى هذه الصفحة مغلقة', 'طلبتَ من Waqfa أن يُبعد عنك مثل هذه المواقع. أكمل يومك بما هو خير.', 'رجوع', 'أغلق هذا التبويب', ''],
};
const lang = Object.hasOwn(WORDS, location.search.slice(1)) ? location.search.slice(1) : 'en', $ = (s) => document.querySelector(s), [title, line, back, shut, means] = WORDS[lang];
document.documentElement.lang = lang; document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; document.title = title; $('h1').textContent = title; $('#line').textContent = line; $('#back').textContent = back; $('#shut').textContent = shut; $('#means').textContent = means;
// The blocked page is one step back and would only lead here again, so this goes back two.
$('#back').hidden = history.length < 3; $('#back').onclick = () => history.go(-2); if ($('#back').hidden) $('#shut').className = 'main';
$('#shut').onclick = async () => { const t = await chrome.tabs.getCurrent(); if ((await chrome.tabs.query({ windowId: t.windowId })).length < 2) await chrome.tabs.create({}); chrome.tabs.remove(t.id); };
