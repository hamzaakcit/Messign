// Sprint 06 isolated visual prototype. All work and records below are synthetic.
const q = new URLSearchParams(location.search);
const lang = q.get('lang') === 'tr' ? 'tr' : 'en';
const plain = q.get('plain') === '1';
const compactCopy = q.get('copy') !== 'full';
const copySuffix = compactCopy ? '' : '&copy=full';
const ledger = q.get('route') !== 'columns';
const routeSuffix = ledger ? '' : '&route=columns';
const key = 'lucy-journey-study-v2';
const versionsKey = 'lucy-journey-study-versions';
if (q.get('reset') === '1') { sessionStorage.removeItem(key); sessionStorage.removeItem(versionsKey); }
let versions = [];
try { versions = JSON.parse(sessionStorage.getItem(versionsKey) || '[]'); } catch { versions = []; }
if (!Array.isArray(versions) || !versions.every(v => v === '24' || v === '48')) versions = [];
if (versions.length < 2 && sessionStorage.getItem(key) === '48') versions = ['24','48'];
const saved = versions.length > 1;
const currentVersion = saved ? versions.length : 1;
const currentWait = saved ? versions.at(-1) : '24';
const previousWait = saved ? versions.at(-2) : '24';
let state = ['home', 'edit', 'review'].includes(q.get('state')) ? q.get('state') : 'home';
const link = s => `journey.html?lang=${lang}&state=${s}${plain?'&plain=1':''}${copySuffix}${routeSuffix}`;
if (state === 'review' && !saved) {
  state = 'home';
  history.replaceState(null, '', link('home'));
}
document.documentElement.lang = lang;
document.body.className = `journey-study journey-${state}${ledger?' route-ledger':''}${plain?' plain':''}`;
const t = {
  en: {
    banner:'SPRINT 06 / SECOND WORK TYPE · SYNTHETIC JOURNEY · SIMULATED ACTIONS',
    nav:['Home','Projects','Customers','Journeys'],
    home:'The second reminder, reconsidered.', task:'Abandoned cart · Journey JY-014',
    sub:'Active v1 remains untouched. A draft v2 timing decision is waiting.',
    resume:'Resume timing work', back:'Back to Lucy', record:'WORK / 02 · JY-014',
    active:'ACTIVE V1 · REFERENCE', pending:'V2 IDEA · NOT SAVED', saved:'DRAFT V2 SAVED · SIMULATED',
    canvas:'Journey map', openMap:'Inspect complete journey map', selected:'SELECTED WAIT', first:'Cart updated', wait:'1 hour', email:'First reminder', second:'Second wait', reminder:'Second reminder',
    firstTime:'First wait', secondTime:'24 hours', alternative:'48 hours', draftOption:'NOT SELECTED · POSSIBLE DRAFT WAIT', end:'After second reminder → end', earlyExit:'If purchased → exit early',
    next:'Decision / 02', question:'When should the second reminder wait?',
    reason:'Version 1 is active, but its results are not mature enough to compare a 24-hour and a 48-hour delay.',
    limit:'Lucy cannot claim that either timing will perform better.',
    proposal:'A 48-hour draft is possible. The active journey stays at 24 hours until a separately authorized release.',
    inspect:'Inspect timing choice', current:'Current active wait', proposed:'Draft wait, chosen by you',
    source:'Scenario sources', customerRecord:'Inspect sample customer', sourceA:'Active v1 · cart update, 1h wait, email, 24h wait, second email',
    sourceB:'Email consent and two sandbox message records', sourceC:'Results are immature; no comparative timing conclusion',
    edit:'Choose a timing for draft v2.', editSub:'This changes only a proposed wait step. It does not activate or send the journey.',
    choose:'Draft timing', option24:'Keep 24 hours', option48:'Use 48 hours in the draft',
    noChange:'Choose a different wait to save a new version.', save:'Save draft version', unsaved:'UNSAVED LOCAL CHOICE', feedbackOriginal:'24 hours remains the draft wait. No unsaved change. Save is unavailable.', feedbackChanged:'48 hours selected for draft v2, not saved. Active v1 remains at 24 hours.',
    discardTitle:'You have an unsaved timing choice', discardDetail:'Leaving this editor discards the choice. Active v1 remains unchanged.',
    stay:'Continue editing', discard:'Discard choice and leave',
    review:'Review journey draft v2.', reviewSub:'Compare the proposed wait with active v1 before any approval or activation.',
    before:'ACTIVE V1', after:'SAVED DRAFT V2', unchanged:'Cart event, first wait, email content and second reminder remain unchanged.',
    approve:'Approve draft', activate:'Activate journey', approveReason:'Approval permissions are not connected in this prototype.',
    activateReason:'Activation requires approval, consent, execution gates and an authorized operator.',
    axisActive:'Active v1', axisCandidate:'Possible v2', axisSaved:'Saved draft v2', axisLabel:'Second wait · timing only',
    savedTitle:'A timing draft is ready for review', savedReason:'The second wait is 48 hours in saved draft v2. Active v1 still uses 24 hours.',
    savedAction:'Compare journey versions', emailDraft:'SEPARATE EMAIL DRAFT', openEmail:'Open separate email draft',
    fixture:'Still Objects, the timing values and v2 are fictional prototype fixtures. No journey was changed or activated.',
    evidence:'SOURCE NOTES / AUDIT LIMITS'
  },
  tr: {
    banner:'SPRINT 06 / İKİNCİ İŞ TÜRÜ · KURGUSAL YOLCULUK · SİMÜLE İŞLEMLER',
    nav:['Ana sayfa','Projeler','Müşteriler','Yolculuklar'],
    home:'İkinci hatırlatmayı yeniden ele alın.', task:'Terk edilen sepet · Yolculuk JY-014',
    sub:'Aktif s1 değişmez. Taslak s2 için zaman kararı bekliyor.',
    resume:'Zaman kararına dön', back:'Lucy’ye dön', record:'İŞ / 02 · JY-014',
    active:'AKTİF S1 · REFERANS', pending:'S2 FİKRİ · KAYITLI DEĞİL', saved:'TASLAK S2 KAYDEDİLDİ · SİMÜLE',
    canvas:'Yolculuk haritası', openMap:'Yolculuğun tamamını incele', selected:'SEÇİLİ BEKLEME', first:'Sepet güncellendi', wait:'1 saat', email:'İlk hatırlatma', second:'İkinci bekleme', reminder:'İkinci hatırlatma',
    firstTime:'İlk bekleme', secondTime:'24 saat', alternative:'48 saat', draftOption:'SEÇİLMEDİ · OLASI TASLAK BEKLEME', end:'İkinci hatırlatma sonrası → bitiş', earlyExit:'Satın alırsa → erken çıkış',
    next:'Karar / 02', question:'İkinci hatırlatma ne kadar beklemeli?',
    reason:'Sürüm 1 aktif, fakat 24 ve 48 saatlik beklemeyi karşılaştırmak için sonuçları henüz yeterince olgun değil.',
    limit:'Lucy hangi zamanın daha iyi sonuç vereceğini iddia edemez.',
    proposal:'48 saatlik taslak hazırlanabilir. Ayrı bir yetkili yayın işlemi yapılmadıkça aktif yolculuk 24 saatte kalır.',
    inspect:'Zaman seçimini incele', current:'Mevcut aktif bekleme', proposed:'Sizin seçtiğiniz taslak bekleme',
    source:'Senaryo kaynakları', customerRecord:'Örnek müşteriyi incele', sourceA:'Aktif s1 · sepet güncelleme, 1 sa bekle, e-posta, 24 sa bekle, ikinci e-posta',
    sourceB:'E-posta izni ve iki test mesajı kaydı', sourceC:'Sonuçlar olgun değil; karşılaştırmalı zaman sonucu yok',
    edit:'Taslak s2 için bekleme seçin.', editSub:'Yalnızca önerilen bekleme adımı değişir. Yolculuk etkinleşmez veya mesaj göndermez.',
    choose:'Taslak zamanı', option24:'24 saati koru', option48:'Taslakta 48 saat kullan',
    noChange:'Yeni sürümü kaydetmek için farklı bir bekleme seçin.', save:'Taslak sürümü kaydet', unsaved:'KAYDEDİLMEMİŞ YEREL SEÇİM', feedbackOriginal:'Taslak bekleme 24 saat. Kaydedilmemiş değişiklik yok; Kaydet kullanılamaz.', feedbackChanged:'Taslak s2 için 48 saat seçildi, kaydedilmedi. Aktif s1 hâlâ 24 saat.',
    discardTitle:'Kaydedilmemiş zaman seçimi var', discardDetail:'Bu editörden ayrılırsanız seçiminiz atılır. Aktif s1 değişmez.',
    stay:'Düzenlemeye devam et', discard:'Seçimi at ve ayrıl',
    review:'Yolculuk taslağı s2’yi inceleyin.', reviewSub:'Onay veya etkinleştirmeden önce önerilen beklemeyi aktif s1 ile karşılaştırın.',
    before:'AKTİF S1', after:'KAYITLI TASLAK S2', unchanged:'Sepet olayı, ilk bekleme, e-posta içeriği ve ikinci hatırlatma değişmedi.',
    approve:'Taslağı onayla', activate:'Yolculuğu etkinleştir', approveReason:'Bu prototipte onay yetkileri bağlı değil.',
    activateReason:'Etkinleştirme için onay, izin, gönderim kapıları ve yetkili kullanıcı gerekir.',
    axisActive:'Aktif s1', axisCandidate:'Olası s2', axisSaved:'Kayıtlı taslak s2', axisLabel:'İkinci bekleme · yalnızca süre',
    savedTitle:'Zaman taslağı incelemeye hazır', savedReason:'Kayıtlı taslak s2’de ikinci bekleme 48 saat. Aktif s1 hâlâ 24 saattir.',
    savedAction:'Yolculuk sürümlerini karşılaştır', emailDraft:'AYRI E-POSTA TASLAĞI', openEmail:'Ayrı e-posta taslağını aç',
    fixture:'Still Objects, zaman değerleri ve s2 kurgusal prototip verileridir. Yolculuk değiştirilmedi veya etkinleştirilmedi.',
    evidence:'KAYNAK NOTLARI / DENETİM SINIRLARI'
  }
}[lang];
if (compactCopy) Object.assign(t, lang === 'tr' ? {
  home:'İkinci hatırlatma.',question:'24 mü, 48 saat mi?',reason:'Sonuçlar zaman karşılaştırması için henüz erken.',limit:'Karşılaştırmalı sonuç yok.',proposal:'48 saat taslak olabilir. Aktif süre 24 saat kalır.',inspect:'Zamanı incele',
  edit:'Taslak beklemesini seçin.',editSub:'Aktif yolculuk değişmez.',reviewSub:'24 saat aktif; 48 saat taslak. Onay ve etkinleştirme ayrı.',
  savedTitle:'Taslak incelemeye hazır.',savedReason:'Taslak 48 saat. Aktif sürüm 24 saat.',savedAction:'Sürümleri karşılaştır'
} : {
  home:'Second reminder.',question:'24 or 48 hours?',reason:'Results are too early for a timing comparison.',limit:'No supported timing comparison.',proposal:'A 48-hour draft is possible. Active stays at 24 hours.',inspect:'Review timing',
  edit:'Choose the draft wait.',editSub:'The active journey stays unchanged.',reviewSub:'24 hours active; 48 hours proposed. Approval and activation are separate.',
  savedTitle:'Draft ready for review.',savedReason:'Draft: 48 hours. Active: 24 hours.',savedAction:'Compare versions'
});
const emailLink = `index.html?mode=dossier&craft=spread&lang=${lang}&state=home${plain?'&plain=1':''}${copySuffix}${routeSuffix}`;
const waitLabel = value => value === '48' ? t.alternative : t.secondTime;
if (saved) {
  t.saved = lang === 'tr' ? `TASLAK S${currentVersion} KAYDEDİLDİ · SİMÜLE` : `DRAFT V${currentVersion} SAVED · SIMULATED`;
  t.savedTitle = lang === 'tr' ? `Taslak s${currentVersion} incelemeye hazır.` : `Draft v${currentVersion} ready for review.`;
  t.savedReason = lang === 'tr' ? `Taslak ${waitLabel(currentWait)}. Aktif s1 hâlâ 24 saat.` : `Draft: ${waitLabel(currentWait)}. Active v1 remains at 24 hours.`;
  t.savedAction = lang === 'tr' ? `Sürüm s${currentVersion}’ü incele` : `Review version v${currentVersion}`;
  t.axisSaved = lang === 'tr' ? `Kayıtlı taslak s${currentVersion}` : `Saved draft v${currentVersion}`;
  t.fixture = lang === 'tr' ? `Still Objects, zaman değerleri ve s${currentVersion} kurgusal prototip verileridir. Yolculuk değiştirilmedi veya etkinleştirilmedi.` : `Still Objects, the timing values and v${currentVersion} are fictional prototype fixtures. No journey was changed or activated.`;
  t.after = lang === 'tr' ? `KAYITLI TASLAK S${currentVersion}` : `SAVED DRAFT V${currentVersion}`;
  t.review = lang === 'tr' ? `Yolculuk taslağı s${currentVersion}’ü inceleyin.` : `Review journey draft v${currentVersion}.`;
  t.editSub = lang === 'tr' ? `Kayıtlı s${currentVersion} üzerinde çalışıyorsunuz. Kaydetmek yeni sürüm oluşturur; aktif s1 değişmez.` : `You are revising saved v${currentVersion}. Saving creates a new version; active v1 stays unchanged.`;
  t.save = lang === 'tr' ? 'Yeni taslak sürümü kaydet' : 'Save new draft version';
  if (currentVersion > 2) {
    t.before = lang === 'tr' ? `ÖNCEKİ TASLAK S${currentVersion-1}` : `PREVIOUS DRAFT V${currentVersion-1}`;
    t.reviewSub = lang === 'tr' ? `${waitLabel(previousWait)} önceki; ${waitLabel(currentWait)} kayıtlı. Aktif s1: 24 saat.` : `${waitLabel(previousWait)} previous; ${waitLabel(currentWait)} saved. Active v1: 24 hours.`;
  }
}
const reviseLabel = lang === 'tr' ? 'Taslak zamanını düzelt' : 'Revise draft timing';
const customerLink = `customer.html?lang=${lang}&from=journey`;
const workLabel = (full, short) => `<span class="nav-full">${full}</span><span class="nav-short">${short}</span>`;
const nav = `<div class="study-tag">${t.banner}</div><header class="header"><a class="brand" href="${link('home')}"><span class="brand-icon">✦</span><span>messign</span></a><nav class="work-nav" aria-label="${lang==='tr'?'Çalışma alanı':'Workspace'}"><a href="${emailLink}">${workLabel(lang==='tr'?'E-posta işi':'Email work',lang==='tr'?'E-posta':'Email')}</a><a class="current" aria-current="page" href="${link('home')}">${workLabel(lang==='tr'?'Yolculuk işi':'Journey work',lang==='tr'?'Yolculuk':'Journey')}</a><a href="${customerLink}">${workLabel(t.nav[2],lang==='tr'?'Müşteri':'Customers')}</a></nav><span class="user">HA</span></header>`;
const waitValue = waitLabel(currentWait);
function map(value, variant='draft', showOption=false) {
  const option = showOption ? `<div class="timing-possibility"><span>${t.draftOption}</span><strong>${t.alternative}</strong></div>` : '';
  const status = variant === 'active' ? t.active : saved ? t.saved : t.pending;
  return `<section class="journey-sheet ${variant}" aria-label="${t.canvas}"><div class="sheet-head"><span>${t.canvas} / JY-014</span><span>${status}</span></div><ol class="route-track" role="list"><li class="route-node"><b aria-hidden="true">01</b><strong>${t.first}</strong></li><li class="route-node"><b aria-hidden="true">02</b><strong>${t.wait}</strong><small>${t.firstTime}</small></li><li class="route-node"><b aria-hidden="true">03</b><strong>${t.email}</strong></li><li class="route-node selected-wait"><b aria-hidden="true">04 / ${t.selected}</b><span class="screen-reader-only">${t.selected}: </span><strong class="wait-value">${value}</strong><small>${t.second}</small></li><li class="route-node"><b aria-hidden="true">05</b><strong>${t.reminder}</strong></li></ol>${option}<div class="sheet-foot"><span>${t.end}</span><span>${t.earlyExit}</span></div></section>`;
}
const sources = `<section class="journey-sources" aria-label="${t.source}"><span class="label">${t.source}</span><div><p><b>01</b> ${t.sourceA}</p><p><b>02</b> ${t.sourceB}</p><p><b>03</b> ${t.sourceC}</p></div><a class="customer-record" href="${customerLink}">${t.customerRecord} ↗</a></section>`;
const axis = `<div class="timing-axis"><span class="label">${t.axisLabel}</span><div class="axis-row"><span>${t.axisActive}</span><b>${t.secondTime}</b><i aria-hidden="true"></i></div><div class="axis-row candidate"><span>${saved?t.axisSaved:t.axisCandidate}</span><b>${saved?waitLabel(currentWait):t.alternative}</b><i aria-hidden="true"></i></div></div>`;
const note = `<aside class="journey-lucy"><div class="lucy-top"><span class="spark">✳</span><span>LUCY / ${t.next}</span><span>JY-014 / 04</span></div><h2>${saved?t.savedTitle:t.question}</h2><p>${saved?t.savedReason:t.reason}</p>${compactCopy?'':`<p class="lucy-limit">${t.limit}</p>`}${saved?`<a href="${link('review')}" class="lucy-action">${t.savedAction} <b>↗</b></a>`:`<p class="journey-proposal">${t.proposal}</p><a href="${link('edit')}" class="lucy-action">${t.inspect} <b>↗</b></a>`}${axis}</aside>`;
let content = '';
if (state === 'home') content = `<main class="journey-main"><div class="journey-heading"><span class="label">${t.record} <span class="status-dot"></span> ${saved?t.saved:t.pending}</span><h1>${t.home}</h1><p>${t.task}</p><a class="primary" href="${link(saved?'review':'edit')}">${saved?t.savedAction:t.resume}<b>↗</b></a></div><div class="journey-work">${map(waitValue,saved?'draft':'active',false)}${note}</div><div class="journey-support">${sources}<a href="${emailLink}" class="related-work"><span class="label">EM-204 / ${t.emailDraft}</span><strong>${t.openEmail}</strong><b>↗</b></a></div></main>`;
if (state === 'edit') content = `<main class="journey-main journey-flow"><div class="journey-heading"><a class="back" href="${link('home')}">← ${t.back}</a><span class="label">${t.record} / ${saved?t.saved:t.pending}</span><h1>${t.edit}</h1><p>${t.editSub}</p></div><div class="journey-work"><section class="timing-editor"><div class="sheet-head"><span>JY-014 / 04</span><span>${saved?t.saved:t.pending}</span></div><div class="timing-current"><span class="label">${saved?(lang==='tr'?`Kayıtlı s${currentVersion} beklemesi`:`Saved v${currentVersion} wait`):t.current}</span><strong>${waitValue}</strong></div><fieldset><legend>${t.choose}</legend><label class="timing-choice"><input type="radio" name="timing" value="24" ${currentWait==='24'?'checked':''}><span>${t.option24}</span></label><label class="timing-choice"><input type="radio" name="timing" value="48" ${currentWait==='48'?'checked':''}><span>${t.option48}</span></label></fieldset><p class="screen-reader-only" id="timing-feedback" role="status" aria-live="polite">${saved?(lang==='tr'?`Kayıtlı s${currentVersion}: ${waitValue}. Kaydedilmemiş değişiklik yok.`:`Saved v${currentVersion}: ${waitValue}. No unsaved change.`):t.feedbackOriginal}</p><p class="timing-limit">${t.limit}</p><button class="primary" id="save-journey" disabled>${t.save}<b>↗</b></button><p class="simulation">${t.fixture}</p></section><div class="journey-preview"><span class="label">${t.canvas} / ${saved?t.saved:t.pending}</span>${map(waitValue)}${compactCopy?'':`<div class="journey-reason"><span class="label">LUCY / ${t.next}</span><p>${t.reason}</p></div>`}</div></div>${sources}</main>`;
if (state === 'review') content = `<main class="journey-main journey-flow"><div class="journey-heading"><a class="back" href="${link('home')}">← ${t.back}</a><span class="label">${t.record} / ${t.saved}</span><h1>${t.review}</h1><p>${t.reviewSub}</p></div><div class="journey-review"><div class="timing-diff"><div><span class="label">${t.before}</span><strong>${waitLabel(previousWait)}</strong><small>${t.second}</small></div><div><span class="label">${t.after}</span><strong>${waitLabel(currentWait)}</strong><small>${t.second}</small></div></div><div class="unchanged review-meta"><span>${t.unchanged}</span><a class="revise-link" href="${link('edit')}">${reviseLabel} ↗</a></div><div class="approval"><span class="label">${t.saved}</span><div><button disabled>${t.approve}</button><p>${t.approveReason}</p></div><div><button disabled>${t.activate}</button><p>${t.activateReason}</p></div></div><details class="review-map"><summary>${t.openMap}<span aria-hidden="true">⌄</span></summary>${map(waitLabel(currentWait))}</details></div>${sources}</main>`;
const leave = state === 'edit' ? `<div class="leave-scrim" hidden></div><section class="leave-dialog" role="alertdialog" aria-modal="true" aria-labelledby="leave-title" aria-describedby="leave-detail" hidden><span class="label">JY-014 / ${t.unsaved}</span><h2 id="leave-title">${t.discardTitle}</h2><p id="leave-detail">${t.discardDetail}</p><div class="leave-actions"><button type="button" class="secondary-button" id="leave-stay">${t.stay}</button><button type="button" class="text-button" id="leave-discard">${t.discard}</button></div></section>` : '';
document.getElementById('app').innerHTML = nav + content + `<footer>${t.fixture}</footer>` + leave;
const reviewMap = document.querySelector('.review-map');
if (reviewMap) {
  const wide = matchMedia('(min-width:761px)');
  const matchLayout = event => { reviewMap.open = event.matches; };
  matchLayout(wide);
  wide.addEventListener('change', matchLayout);
}
const saveButton = document.getElementById('save-journey');
if (saveButton) {
  const choices = [...document.querySelectorAll('input[name="timing"]')];
  const preview = document.querySelector('.journey-preview .wait-value');
  const back = document.querySelector('.journey-heading .back');
  const dialog = document.querySelector('.leave-dialog');
  const scrim = document.querySelector('.leave-scrim');
  const background = [...document.getElementById('app').children].filter(el => el !== dialog && el !== scrim);
  let pendingHref = link('home');
  let lastNavigationTrigger = back;
  function update() {
    const value = document.querySelector('input[name="timing"]:checked').value;
    preview.textContent = value === '48' ? t.alternative : t.secondTime;
    saveButton.disabled = value === currentWait;
    document.getElementById('timing-feedback').textContent = value === currentWait ? (saved ? (lang === 'tr' ? `Kayıtlı s${currentVersion}: ${waitValue}. Kaydedilmemiş değişiklik yok.` : `Saved v${currentVersion}: ${waitValue}. No unsaved change.`) : t.feedbackOriginal) : (saved ? (lang === 'tr' ? `Yeni taslak: ${waitLabel(value)}; kaydedilmedi. Aktif s1: 24 saat.` : `New draft: ${waitLabel(value)}; not saved. Active v1: 24 hours.`) : t.feedbackChanged);
    document.querySelector('.journey-heading>.label').textContent = `${t.record} / ${value !== currentWait ? t.unsaved : (saved?t.saved:t.pending)}`;
    document.querySelector('.timing-editor .sheet-head span:last-child').textContent = value !== currentWait ? t.unsaved : (saved?t.saved:t.pending);
    document.querySelector('.journey-preview>.label').textContent = `${t.canvas} / ${value !== currentWait ? t.unsaved : (saved?t.saved:t.pending)}`;
  }
  function close() {
    dialog.hidden = scrim.hidden = true;
    background.forEach(el => el.inert = false);
    document.body.classList.remove('leave-open');
    lastNavigationTrigger.focus();
  }
  choices.forEach(input => input.addEventListener('change', update));
  saveButton.addEventListener('click', () => { const value=document.querySelector('input[name="timing"]:checked').value; if(value===currentWait)return; const history=saved?versions.slice():['24']; history.push(value); sessionStorage.setItem(versionsKey,JSON.stringify(history)); sessionStorage.setItem(key,value); location.href=link('review'); });
  document.getElementById('app').querySelectorAll('a[href]').forEach(anchor => anchor.addEventListener('click', e => {
    if (document.querySelector('input[name="timing"]:checked').value === currentWait) return;
    if (anchor.getAttribute('href').startsWith('#')) return;
    e.preventDefault();
    pendingHref = anchor.href;
    lastNavigationTrigger = anchor;
    dialog.hidden = scrim.hidden = false;
    background.forEach(el => el.inert = true);
    document.body.classList.add('leave-open');
    document.getElementById('leave-stay').focus();
  }));
  document.getElementById('leave-stay').addEventListener('click', close);
  document.getElementById('leave-discard').addEventListener('click', () => { location.href = pendingHref; });
  document.addEventListener('keydown', e => {
    if (dialog.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key === 'Tab') {
      const buttons = [...dialog.querySelectorAll('button')];
      if (e.shiftKey && document.activeElement === buttons[0]) { e.preventDefault(); buttons.at(-1).focus(); }
      else if (!e.shiftKey && document.activeElement === buttons.at(-1)) { e.preventDefault(); buttons[0].focus(); }
    }
  });
  update();
}
