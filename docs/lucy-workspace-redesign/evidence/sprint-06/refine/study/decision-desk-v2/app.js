const params = new URLSearchParams(location.search);
const lang = params.get('lang') === 'tr' ? 'tr' : 'en';
const mode = params.get('mode') === 'sequence' ? 'sequence' : 'dossier';
const craft = params.get('craft') === 'spread' && mode === 'dossier' ? 'spread' : 'default';
let state = ['home','edit','review'].includes(params.get('state')) ? params.get('state') : 'home';
const plain = params.get('plain') === '1';
const compactCopy = params.get('copy') !== 'full';
const copySuffix = compactCopy ? '' : '&copy=full';
const routeSuffix = params.get('route') === 'columns' ? '&route=columns' : '';
let choice = sessionStorage.getItem('lucy-study-choice') || 'original';
let customLine = sessionStorage.getItem('lucy-study-line');
let saved = sessionStorage.getItem('lucy-study-saved') === 'yes';
const x = {
 en: {study:'SPRINT 06 / DESIGN STUDY · SYNTHETIC TASK · SIMULATED INTERACTIONS',nav:['Home','Projects','Customers','Journeys'],home:'Your work, continued.',task:'Cart reminder · Still Objects',sub:'A draft email and a proposed journey revision',resume:'Resume this work',next:'Also in this workspace',journey:'Prepare journey v2',journeyDesc:'Active v1 keeps its 1h and 24h waits.',openJourney:'Open journey work',active:'ACTIVE REFERENCE',draft:'DRAFT · NOT SENT',permission:'DRAFT ONLY',customer:'Customer signal',customerDetail:'Cart activity · email consent granted',journeySignal:'Journey record',journeyDetail:'Version 1 active · results not mature',lucy:'Lucy noticed a claim to check',claim:'“Before they are gone” suggests limited stock. No inventory record is attached to this draft.',limit:'The available journey results cannot establish which wording converts better.',proposal:'Suggested first line',line:'Your saved pieces are here when you are.',original:'Take another look at your saved pieces before they are gone.',ask:'Review this suggestion',keep:'Keep original wording',use:'Use suggested line',save:'Save draft version',unsaved:'UNSAVED LOCAL EDIT',saved:'DRAFT V2 SAVED · SIMULATED',emailTitle:'Your cart is still here.',emailButton:'Return to your cart',emailFooter:'Still Objects · Unsubscribe',emailLabel:'EMAIL / EM-204',step1:'Cart update',step2:'1h wait',step3:'First email',step4:'24h wait',step5:'Second email',editor:'Edit the selected line.',editorSub:'The customer and journey records inform Lucy’s question. They do not verify inventory.',current:'Current line',proposed:'Editable line',back:'Back to Lucy',review:'Review draft v2.',reviewSub:'A material copy change requires review before an external action.',before:'Current draft · v1',after:'Proposed draft · v2',unchanged:'Audience: returning customers · Channel: email · Wait and second reminder unchanged',approve:'Approve',schedule:'Schedule',send:'Send',blocked:'Blocked: Lucy permissions and execution gates have not been verified.',blockedApprove:'Approval permissions are not connected in this prototype.',blockedSchedule:'Scheduling requires an approved version and verified execution controls.',blockedSend:'Sending requires approval, consent, and verified execution controls.',notes:'SOURCE NOTES',source1:'Consent and two sandbox message records',source2:'Active cart journey v1; immature results',source3:'Email Studio empty canvas; generation not run',fiction:'Still Objects, the email and v2 are fictional prototype content',work:'WORK / 01',read:'Inspect journey note',preview:'Draft preview',fullEmail:'Full email preview',decision:'Decision / 01',open:'Inspect source note',compare:'Compare versions'},
 tr: {study:'SPRINT 06 / TASARIM ÇALIŞMASI · KURGUSAL GÖREV · SİMÜLE ETKİLEŞİMLER',nav:['Ana sayfa','Projeler','Müşteriler','Yolculuklar'],home:'İşiniz kaldığı yerden.',task:'Sepet hatırlatması · Still Objects',sub:'E-posta taslağı ve önerilen yolculuk değişikliği',resume:'Bu işe dön',next:'Bu çalışma alanında',journey:'Yolculuk sürüm 2’yi hazırla',journeyDesc:'Aktif s1, 1 ve 24 saatlik beklemeyi korur.',openJourney:'Yolculuk işini aç',active:'AKTİF REFERANS',draft:'TASLAK · GÖNDERİLMEDİ',permission:'YALNIZCA TASLAK',customer:'Müşteri sinyali',customerDetail:'Sepet etkinliği · e-posta izni verildi',journeySignal:'Yolculuk kaydı',journeyDetail:'Sürüm 1 aktif · sonuçlar henüz olgun değil',lucy:'Lucy bir iddiayı kontrol etmenizi öneriyor',claim:'“Tükenmeden önce” stokun sınırlı olduğunu ima ediyor. Bu taslağa bağlı stok kaydı yok.',limit:'Mevcut yolculuk sonuçları hangi metnin daha iyi dönüşeceğini göstermez.',proposal:'Önerilen ilk satır',line:'Kaydettiğiniz parçalar, siz hazır olduğunuzda burada.',original:'Kaydettiğiniz parçalara tükenmeden önce yeniden göz atın.',ask:'Öneriyi incele',keep:'Mevcut metni koru',use:'Önerilen satırı kullan',save:'Taslak sürümü kaydet',unsaved:'KAYDEDİLMEMİŞ YEREL DEĞİŞİKLİK',saved:'TASLAK S2 KAYDEDİLDİ · SİMÜLE',emailTitle:'Sepetiniz hâlâ burada.',emailButton:'Sepetime dön',emailFooter:'Still Objects · Abonelikten çık',emailLabel:'E-POSTA / EM-204',step1:'Sepet güncelleme',step2:'1 sa bekle',step3:'İlk e-posta',step4:'24 sa bekle',step5:'İkinci e-posta',editor:'Seçili satırı düzenleyin.',editorSub:'Müşteri ve yolculuk kayıtları Lucy’nin sorusuna dayanak olur. Stoku doğrulamaz.',current:'Mevcut satır',proposed:'Düzenlenebilir satır',back:'Lucy’ye dön',review:'Taslak sürüm 2’yi inceleyin.',reviewSub:'Önemli metin değişikliği dış işlemden önce inceleme gerektirir.',before:'Mevcut taslak · s1',after:'Önerilen taslak · s2',unchanged:'Kitle: geri dönen müşteriler · Kanal: e-posta · Bekleme ve ikinci hatırlatma değişmedi',approve:'Onayla',schedule:'Zamanla',send:'Gönder',blocked:'Engelli: Lucy yetkileri ve uygulama kapıları doğrulanmadı.',blockedApprove:'Bu prototipte onay yetkileri bağlı değil.',blockedSchedule:'Zamanlama için onaylı sürüm ve doğrulanmış uygulama kontrolleri gerekir.',blockedSend:'Gönderim için onay, izin ve doğrulanmış uygulama kontrolleri gerekir.',notes:'KAYNAK NOTLARI',source1:'İzin ve iki test mesajı kaydı',source2:'Aktif sepet yolculuğu s1; sonuçlar olgun değil',source3:'Email Studio boş tuval; üretim çalıştırılmadı',fiction:'Still Objects, e-posta ve s2 kurgusal prototip içeriğidir',work:'İŞ / 01',read:'Yolculuk notunu incele',preview:'Taslak önizleme',fullEmail:'Tam e-posta önizlemesi',decision:'Karar / 01',open:'Kaynak notunu incele',compare:'Sürümleri karşılaştır'}
}[lang];
if (compactCopy) Object.assign(x, lang === 'tr' ? {
  sub:'',lucy:'Bu satırda bir iddia var.',claim:'“Tükenmeden önce” kıtlık ima ediyor.',limit:'Stok kaynağı yok · Dönüşüm sonucu yok',ask:'Satırı incele',
  editorSub:'Stok bilgisi doğrulanmadı.',reviewSub:'Değişikliği inceleyin; gönderim ayrı bir işlemdir.',
} : {
  sub:'',lucy:'A claim in this line.',claim:'“Before they are gone” implies scarcity.',limit:'No inventory source · No conversion conclusion',ask:'Review line',
  editorSub:'Inventory has not been verified.',reviewSub:'Review the change; sending is a separate action.',
});
let savedVersions = [];
try { savedVersions = JSON.parse(sessionStorage.getItem('lucy-study-versions') || '[]'); } catch { savedVersions = []; }
if (!Array.isArray(savedVersions) || !savedVersions.every(v => typeof v === 'string')) savedVersions = [];
if (saved && savedVersions.length < 2) savedVersions = [x.original, customLine || x.line];
const currentVersion = saved ? savedVersions.length : 1;
const previousLine = saved ? savedVersions[currentVersion - 2] : x.original;
const versionLabel = n => `${lang === 'tr' ? 's' : 'v'}${n}`;
if (saved) {
  x.saved = lang === 'tr' ? `TASLAK S${currentVersion} KAYDEDİLDİ · SİMÜLE` : `DRAFT V${currentVersion} SAVED · SIMULATED`;
  x.before = lang === 'tr' ? `Önceki taslak · ${versionLabel(currentVersion - 1)}` : `Previous draft · ${versionLabel(currentVersion - 1)}`;
  x.after = lang === 'tr' ? `Kayıtlı taslak · ${versionLabel(currentVersion)}` : `Saved draft · ${versionLabel(currentVersion)}`;
  x.review = lang === 'tr' ? `Taslak ${versionLabel(currentVersion)}’ü inceleyin.` : `Review draft ${versionLabel(currentVersion)}.`;
  x.save = lang === 'tr' ? 'Yeni taslak sürümü kaydet' : 'Save new draft version';
  x.keep = lang === 'tr' ? 'İlk satıra geri dön' : 'Restore original line';
  x.fiction = lang === 'tr' ? `Still Objects, e-posta ve ${versionLabel(currentVersion)} kurgusal prototip içeriğidir` : `Still Objects, the email and ${versionLabel(currentVersion)} are fictional prototype content`;
  if (state === 'edit') x.editorSub = lang === 'tr' ? `Kayıtlı ${versionLabel(currentVersion)} üzerinde çalışıyorsunuz. Kaydetmek yeni sürüm oluşturur.` : `You are revising saved ${versionLabel(currentVersion)}. Saving creates a new version.`;
}
x.revise = lang === 'tr' ? 'Taslak satırını düzelt' : 'Revise draft line';
const recordText = lang === 'tr' ? {
  title:'Kaynak kaydı', close:'Çalışmaya dön', fixture:'İzole test müşterisi · kişisel bilgi gösterilmez',
  customer:'Müşteri sinyali', journey:'Yolculuk kaydı',
  customerRows:[['Olay','Sepet güncellendi'],['İzin','E-posta izni verildi'],['Mesaj izi','İki test mesajı kaydı'],['Gönderim kapısı','Kararlar ve durumlar kaydedildi']],
  customerNote:'Lucy bu kayıtları sepet ve izin bağlamı için kullanabilir. Stok durumu veya dönüşüm etkisi bu kayıtlardan çıkarılamaz.',
  journeyRows:[['Durum','Sürüm 1 aktif'],['Akış','Sepet güncelleme → 1 sa → ilk e-posta → 24 sa → ikinci e-posta → bitiş. Satın alma olursa erken çıkış.'],['Sonuç','Yeterince olgun müşteri yok'],['Öneri','Sürüm 2 yalnızca bu prototipte taslak']],
  journeyNote:'Aktif sürüm değişmez. Lucy öneriyi hazırlayabilir; onay ve etkinleştirme burada yapılmaz.',
  provenance:'SENARYO / DENETİME DAYALI ÖRNEK', simulated:'Bu ekran prototip rekonstrüksiyonudur; canlı müşteri kaydı değildir.'
} : {
  title:'Source record', close:'Return to work', fixture:'Isolated test customer · no personal details shown',
  customer:'Customer signal', journey:'Journey record',
  customerRows:[['Event','Cart updated'],['Consent','Email permission granted'],['Message trail','Two sandbox message records'],['Send gate','Decisions and states recorded']],
  customerNote:'Lucy may use these records for cart and consent context. They do not establish stock availability or a conversion effect.',
  journeyRows:[['State','Version 1 active'],['Path','Cart update → 1h → first email → 24h → second email → end. A purchase exits early.'],['Results','Not enough mature customers'],['Proposal','Version 2 is a prototype draft only']],
  journeyNote:'The active version stays untouched. Lucy may prepare a proposal; approval and activation do not occur here.',
  provenance:'SCENARIO / AUDIT-GROUNDED FIXTURE', simulated:'This is a prototype reconstruction, not a live customer record.'
};
const leaveText = lang === 'tr' ? {
  title:'Kaydedilmemiş düzenleme var',
  detail:'Seçili satırdaki değişiklik yalnızca bu editörde. Ayrılırsanız değişiklik atılır; son kaydedilmiş taslak korunur.',
  stay:'Düzenlemeye devam et', discard:'Değişikliği at ve ayrıl'
} : {
  title:'You have an unsaved edit',
  detail:'The selected-line change exists only in this editor. Leaving discards it; the last saved draft stays intact.',
  stay:'Continue editing', discard:'Discard edit and leave'
};
document.documentElement.lang = lang;
const h = s => String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const changedWords = (before, after) => {
  const a = before.match(/\S+\s*/g) || [];
  const b = after.match(/\S+\s*/g) || [];
  let start = 0;
  while (start < Math.min(a.length,b.length) && a[start] === b[start]) start++;
  let endA = a.length, endB = b.length;
  while (endA > start && endB > start && a[endA-1] === b[endB-1]) { endA--; endB--; }
  const render = (tokens, end) => h(tokens.slice(0,start).join('')) + (end > start ? `<mark class="diff-change">${h(tokens.slice(start,end).join(''))}</mark>` : '') + h(tokens.slice(end).join(''));
  return [render(a,endA), render(b,endB)];
};
const url = s => `?mode=${mode}&lang=${lang}&state=${s}${craft==='spread'?'&craft=spread':''}${plain?'&plain=1':''}${copySuffix}${routeSuffix}`;
// A bare review URL cannot invent a saved version in this synthetic session.
if (state === 'review' && !saved) {
  state = 'home';
  history.replaceState(null, '', url('home'));
}
document.body.className = `mode-${mode} state-${state} craft-${craft}${plain?' plain':''}`;
const line = () => customLine !== null ? customLine : (choice === 'suggested' ? x.line : x.original);
const [priorMarkup, currentMarkup] = changedWords(previousLine, line());
const savedCopy = lang==='tr' ? {
  title:'Taslak sürüm 2 incelemeye hazır',
  reason:'İlk satır taslakta değişti. Sürüm 1 karşılaştırma için duruyor; mesaj gönderilmedi.',
  limit:'Bu sürüm hâlâ taslak. Onay, zamanlama ve gönderim burada yapılmaz.',
  action:'Sürüm değişikliğini incele'
} : {
  title:'Draft v2 is ready for review',
  reason:'The first line changed in the draft. Version 1 remains for comparison; nothing was sent.',
  limit:'This is still a draft. Approval, scheduling and sending do not happen here.',
  action:'Review version changes'
};
if (compactCopy) Object.assign(savedCopy, lang === 'tr' ? {
  title:'Taslak s2 kayıtlı.',reason:'İlk satır değişti. Gönderim yapılmadı.',limit:'Onay ve gönderim ayrı işlemler.'
} : {
  title:'Draft v2 saved.',reason:'The first line changed. Nothing was sent.',limit:'Approval and sending are separate.'
});
if (saved) savedCopy.title = lang === 'tr' ? `Taslak ${versionLabel(currentVersion)} kayıtlı.` : `Draft ${versionLabel(currentVersion)} saved.`;
const customerUrl = `customer.html?lang=${lang}&from=email`;
const source = `<div class="sources"><span>${x.notes}</span><a href="#evidence">01 ${x.source1}</a><a href="#evidence">02 ${x.source2}</a><span>03 ${x.source3}</span><a href="${customerUrl}">${lang==='tr'?'Müşteri kaydını aç':'Open customer record'} ↗</a></div>`;
const workLabel = (full, short) => `<span class="nav-full">${full}</span><span class="nav-short">${short}</span>`;
const workspaceNav = craft==='spread'
  ? `<nav class="work-nav" aria-label="${lang==='tr'?'Çalışma alanı':'Workspace'}"><a class="current" aria-current="page" href="${url('home')}">${workLabel(lang==='tr'?'E-posta işi':'Email work',lang==='tr'?'E-posta':'Email')}</a><a href="journey.html?lang=${lang}&state=home${plain?'&plain=1':''}${copySuffix}${routeSuffix}">${workLabel(lang==='tr'?'Yolculuk işi':'Journey work',lang==='tr'?'Yolculuk':'Journey')}</a><a href="${customerUrl}">${workLabel(x.nav[2],lang==='tr'?'Müşteri':'Customers')}</a></nav>`
  : `<nav aria-label="Workspace"><a class="current" href="${url('home')}">${x.nav[0]}</a><span>${x.nav[1]}</span><button type="button" data-inspect="customer">${x.nav[2]}</button><button type="button" data-inspect="journey">${x.nav[3]}</button></nav>`;
const nav = `<div class="study-tag">${x.study}</div><header class="header"><a class="brand" href="${url('home')}"><span class="brand-icon">✦</span><span>messign</span></a>${workspaceNav}<span class="user">HA</span></header>`;
const signal = `<div class="signal" id="evidence"><div class="signal-mark">01</div><div><span class="label">${x.customer}</span><strong>${x.customerDetail}</strong><button type="button" data-inspect="customer">${x.open} ↗</button></div></div><div class="signal"><div class="signal-mark">02</div><div><span class="label">${x.journeySignal}</span><strong>${x.journeyDetail}</strong><button type="button" data-inspect="journey">${x.open} ↗</button></div></div>`;
const journey = `<div class="journey"><div class="journey-title"><span class="label">JY-014 / ${x.active}</span><button type="button" data-inspect="journey">${x.read} ↗</button></div><div class="steps"><span><i>01</i>${x.step1}</span><span><i>02</i>${x.step2}</span><span><i>03</i>${x.step3}</span><span><i>04</i>${x.step4}</span><span><i>05</i>${x.step5}</span></div></div>`;
const email = (compact=false) => `<div class="email ${compact?'compact':''}"><div class="email-top"><b>STILL OBJECTS</b><span>EM-204 / 02</span></div><div class="email-art" role="img" aria-label="${lang==='tr'?'Koyu yeşil zeminde seramik vazo ve kase':'Ceramic vase and bowl on a dark green ground'}"><span class="art-letter">S/O</span></div><div class="email-copy"><span class="label">${x.emailLabel}</span><h3>${x.emailTitle}</h3><p class="email-selected">${h(line())}</p><span class="email-button">${x.emailButton} ↗</span></div><div class="email-foot">${x.emailFooter}</div></div>`;
const homeLucy = saved ? `<section class="lucy saved-decision"><div class="lucy-top"><span class="spark">✳</span><span>LUCY / ${x.decision}</span><span>EM-204 / ${versionLabel(currentVersion).toUpperCase()}</span></div><h2>${savedCopy.title}</h2><p>${savedCopy.reason}</p><p class="lucy-limit">${savedCopy.limit}</p><a class="lucy-action" href="${url('review')}">${savedCopy.action}<b>↗</b></a></section>` : `<section class="lucy"><div class="lucy-top"><span class="spark">✳</span><span>LUCY / ${x.decision}</span><span>EM-204 / LINE 01</span></div><h2>${x.lucy}</h2><p>${x.claim}</p><p class="lucy-limit">${x.limit}</p><div class="lucy-proposal"><span class="label">${x.proposal}</span><strong>“${x.line}”</strong></div><a class="lucy-action" href="${url('edit')}">${x.ask}<b>↗</b></a></section>`;
const lucy = state==='home' ? homeLucy : `<section class="lucy"><div class="lucy-top"><span class="spark">✳</span><span>LUCY / ${x.decision}</span><span>EM-204 / LINE 01</span></div><h2>${x.lucy}</h2><p>${x.claim}</p><p class="lucy-limit">${x.limit}</p><div class="lucy-proposal"><span class="label">${x.proposal}</span><strong>“${x.line}”</strong></div><a class="lucy-action" href="${url('edit')}">${x.ask}<b>↗</b></a></section>`;
const mobileFocus = `<section class="mobile-focus" aria-label="${x.emailLabel} / LUCY"><div class="focus-head"><div><span class="label">EM-204 / ${saved?versionLabel(currentVersion).toUpperCase():'LINE 01'}</span><h2>${x.emailTitle}</h2></div><div class="focus-art" role="img" aria-label="${lang==='tr'?'Koyu yeşil zeminde seramik vazo ve kase':'Ceramic vase and bowl on a dark green ground'}"></div></div><div class="focus-current"><span class="label">${x.current}</span><p>${h(line())}</p></div><div class="focus-decision"><span class="label">LUCY / ${x.decision}</span>${saved ? `<p class="focus-saved-title">${savedCopy.title}</p><p>${savedCopy.reason}</p><p class="focus-limit">${savedCopy.limit}</p><a href="${url('review')}">${savedCopy.action} ↗</a>` : `<p>${x.claim}</p><p class="focus-limit">${x.limit}</p><span class="label">${x.proposal}</span><strong>“${x.line}”</strong><a href="${url('edit')}">${x.ask} ↗</a>`}</div></section>`;
const task = `<section class="task"><span class="label">${x.work} / EM-204 <span class="status-dot"></span> ${saved?x.saved:x.draft}</span><h1>${x.home}</h1>${x.sub?`<p>${x.sub}</p>`:''}<div class="task-name">${x.task}</div><a class="primary" href="${url(saved?'review':'edit')}">${saved?savedCopy.action:x.resume}<b>↗</b></a></section>`;
const next = `<section class="next"><span class="label">${x.next} / JY-014</span><h3>${x.journey}</h3><p>${x.journeyDesc}</p>${craft==='spread'?`<a class="next-link" href="journey.html?lang=${lang}&state=home${plain?'&plain=1':''}${copySuffix}${routeSuffix}">${x.openJourney} ↗</a>`:`<span class="next-arrow">↗</span>`}</section>`;
let content='';
if(state==='home') {
  const previewBody=`<div class="preview-label"><span>${x.preview}</span><span>${x.permission}</span></div>${email(true)}`;
  const preview=craft==='spread' ? `<div class="preview-wrap"><details class="full-draft"><summary>${x.fullEmail}<span aria-hidden="true">⌄</span></summary>${previewBody}</details></div>` : `<div class="preview-wrap">${previewBody}</div>`;
  content=`<main class="home-grid">${task}${mode==='dossier'?mobileFocus:''}${craft==='spread'?preview+lucy:lucy+preview}<div class="signals">${signal}</div><div class="journey-wrap">${journey}</div>${next}</main>`;
}
if(state==='edit') content=`<main class="flow"><div class="flow-head"><a href="${url('home')}" class="back">← ${x.back}</a><span class="label">EM-204 / ${saved?x.saved:x.unsaved}</span><h1>${x.editor}</h1><p>${x.editorSub}</p></div><div class="flow-grid"><div class="flow-left"><div class="editor-panel"><div class="editor-top"><span class="label">EM-204 / LINE 01</span><span>${x.draft}</span></div><span class="current-label">${x.current}</span><div class="old-line">${saved ? h(line()) : x.original}</div>${saved ? '' : `<div class="editor-suggestion"><span class="label">${x.proposal}</span><strong>${x.line}</strong></div>`}<label for="edit-line">${x.proposed}</label><textarea id="edit-line" rows="3" aria-describedby="edit-error">${h(line())}</textarea><p id="edit-error" class="edit-error" role="status" hidden>${lang==='tr'?'Kaydetmek için bir satır yazın.':'Write a line before saving.'}</p><div class="editor-actions">${saved ? '' : `<button id="use" class="secondary-button">${x.use}</button>`}<button id="save" class="primary" disabled>${x.save}<b>↗</b></button><button id="keep" class="text-button">${x.keep}</button></div><p class="simulation">${x.fiction}</p></div>${journey}<div class="edit-context">${signal}</div></div><div class="flow-right">${craft==='spread'?(compactCopy?email():email()+`<div class="lucy-edit">${lucy}</div>`):`<div class="lucy-edit">${lucy}</div>`+email()}</div></div></main>`;
if(state==='review') content=`<main class="flow review-flow"><div class="flow-head"><a href="${url('home')}" class="back">← ${x.back}</a><span class="label">EM-204 / ${x.saved}</span><h1>${x.review}</h1><p>${x.reviewSub}</p></div><div class="review-grid"><div class="review-main">${craft==='spread'?'':journey}<div class="diff"><div><span class="label">${x.before}</span><p>${priorMarkup}</p></div><div><span class="label">${x.after}</span><p>${currentMarkup}</p></div></div><div class="unchanged review-meta"><span>${x.unchanged}</span><a class="revise-link" href="${url('edit')}">${x.revise} ↗</a></div>${craft==='spread'?(compactCopy?`<details class="related-journey"><summary>${lang==='tr'?'Yolculuk değişmedi · İncele':'Journey unchanged · Inspect'}<span aria-hidden="true">⌄</span></summary>${journey}</details>`:journey):''}<div class="approval"><span class="label">${x.permission}</span><div><button disabled>${x.approve}</button><p>${craft==='spread'?x.blockedApprove:x.blocked}</p></div><div><button disabled>${x.schedule}</button><p>${craft==='spread'?x.blockedSchedule:x.blocked}</p></div><div><button disabled>${x.send}</button><p>${craft==='spread'?x.blockedSend:x.blocked}</p></div></div></div><aside class="review-side">${craft==='spread'?`<details class="review-preview"><summary>${x.fullEmail}<span aria-hidden="true">⌄</span></summary>${email(true)}</details>`:email(true)}${next}</aside></div></main>`;
const leaveMarkup=state==='edit' ? `<div class="leave-scrim" hidden></div><section class="leave-dialog" role="alertdialog" aria-modal="true" aria-labelledby="leave-title" aria-describedby="leave-detail" hidden><span class="label">EM-204 / ${x.unsaved}</span><h2 id="leave-title">${leaveText.title}</h2><p id="leave-detail">${leaveText.detail}</p><div class="leave-actions"><button type="button" class="secondary-button" id="leave-stay">${leaveText.stay}</button><button type="button" class="text-button" id="leave-discard">${leaveText.discard}</button></div></section>` : '';
document.getElementById('app').innerHTML=nav+content+`<footer id="sources">${source}<p>${x.fiction}</p></footer>${leaveMarkup}<div class="inspector-scrim" hidden></div><aside class="inspector" role="dialog" aria-modal="true" aria-labelledby="inspector-title" hidden><div class="inspector-head"><span class="label">${recordText.provenance}</span><button type="button" class="inspector-close">← ${recordText.close}</button></div><div class="inspector-body"><span class="inspector-number">01 / 02</span><h2 id="inspector-title"></h2><p class="inspector-fixture">${recordText.fixture}</p><dl class="inspector-rows"></dl><div class="inspector-conclusion"><span class="label">LUCY / ${x.decision}</span><p class="inspector-note"></p></div><p class="inspector-disclaimer">${recordText.simulated}</p></div></aside>`;
const fullDraft=document.querySelector('.full-draft');
if(fullDraft){
  const desktop=matchMedia('(min-width:761px)');
  const matchLayout=event=>{fullDraft.open=event.matches};
  matchLayout(desktop);
  desktop.addEventListener('change',matchLayout);
}
const reviewPreview=document.querySelector('.review-preview');
if(reviewPreview){
  const desktop=matchMedia('(min-width:1001px)');
  const matchLayout=event=>{reviewPreview.open=event.matches};
  matchLayout(desktop);
  desktop.addEventListener('change',matchLayout);
}
let lastInspectorTrigger;
const inspector=document.querySelector('.inspector'),scrim=document.querySelector('.inspector-scrim');
function closeInspector(){inspector.hidden=true;scrim.hidden=true;document.body.classList.remove('inspector-open');lastInspectorTrigger?.focus()}
document.querySelectorAll('[data-inspect]').forEach(button=>button.addEventListener('click',()=>{
  lastInspectorTrigger=button;const kind=button.dataset.inspect;
  inspector.querySelector('.inspector-number').textContent=kind==='customer'?'01 / 02':'02 / 02';
  inspector.querySelector('#inspector-title').textContent=recordText[kind];
  inspector.querySelector('.inspector-rows').innerHTML=recordText[kind+'Rows'].map(([label,value])=>`<div><dt>${h(label)}</dt><dd>${h(value)}</dd></div>`).join('');
  inspector.querySelector('.inspector-note').textContent=recordText[kind+'Note'];
  inspector.hidden=false;scrim.hidden=false;document.body.classList.add('inspector-open');inspector.querySelector('.inspector-close').focus();
}));
if(params.get('inspect')==='customer') document.querySelector('[data-inspect="customer"]')?.click();
inspector.querySelector('.inspector-close').addEventListener('click',closeInspector);
scrim.addEventListener('click',closeInspector);
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!inspector.hidden)closeInspector();if(event.key==='Tab'&&!inspector.hidden){const focusable=[...inspector.querySelectorAll('button:not([disabled])')];if(event.shiftKey&&document.activeElement===focusable[0]){event.preventDefault();focusable.at(-1).focus()}else if(!event.shiftKey&&document.activeElement===focusable.at(-1)){event.preventDefault();focusable[0].focus()}}});
const editField=document.querySelector('#edit-line');
if(editField){
  const persistedLine=line();
  const persistedSaved=saved;
  const back=document.querySelector('.flow-head .back');
  const leave=document.querySelector('.leave-dialog');
  const leaveScrim=document.querySelector('.leave-scrim');
  const app=document.getElementById('app');
  const background=[...app.children].filter(el=>el!==leave&&el!==leaveScrim);
  let dirty=false;
  let pendingHref=url('home');
  let lastNavigationTrigger=back;
  const updateEdit=()=>{
    customLine=editField.value;
    dirty=editField.value!==persistedLine;
    document.querySelector('.email-selected').textContent=editField.value;
    const blank=!editField.value.trim();
    const error=document.querySelector('#edit-error');
    error.hidden=!blank;
    editField.setAttribute('aria-invalid',String(blank));
    document.querySelector('#save').disabled=!dirty||blank;
    document.querySelector('.flow-head .label').textContent='EM-204 / '+(dirty?x.unsaved:(persistedSaved?x.saved:x.draft));
  };
  const closeLeave=()=>{leave.hidden=true;leaveScrim.hidden=true;background.forEach(el=>el.inert=false);document.body.classList.remove('leave-open');lastNavigationTrigger.focus()};
  app.querySelectorAll('a[href]').forEach(anchor=>anchor.addEventListener('click',event=>{
    if(!dirty || anchor.getAttribute('href').startsWith('#'))return;
    event.preventDefault();
    pendingHref=anchor.href;
    lastNavigationTrigger=anchor;
    leave.hidden=false;leaveScrim.hidden=false;
    background.forEach(el=>el.inert=true);
    document.body.classList.add('leave-open');
    document.querySelector('#leave-stay').focus();
  }));
  document.querySelector('#leave-stay').addEventListener('click',closeLeave);
  document.querySelector('#leave-discard').addEventListener('click',()=>{location.href=pendingHref});
  document.addEventListener('keydown',event=>{
    if(leave.hidden)return;
    if(event.key==='Escape'){event.preventDefault();closeLeave()}
    if(event.key==='Tab'){
      const first=document.querySelector('#leave-stay'),last=document.querySelector('#leave-discard');
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus()}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
    }
  });
  document.querySelector('#use')?.addEventListener('click',()=>{choice='suggested';editField.value=x.line;updateEdit()});
  editField.addEventListener('input',updateEdit);
  document.querySelector('#keep').addEventListener('click',()=>{choice='original';editField.value=x.original;updateEdit()});
  document.querySelector('#save').addEventListener('click',()=>{if(!dirty||!editField.value.trim())return;const history=persistedSaved?savedVersions.slice():[x.original];history.push(editField.value);sessionStorage.setItem('lucy-study-versions',JSON.stringify(history));sessionStorage.setItem('lucy-study-choice',choice);sessionStorage.setItem('lucy-study-line',editField.value);sessionStorage.setItem('lucy-study-saved','yes');location.href=url('review')});
}
