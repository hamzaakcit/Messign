const query = new URLSearchParams(location.search);
const lang = query.get('lang') === 'tr' ? 'tr' : 'en';
const roles = ['marketing','creator','crm','owner','social','admin'];
const role = roles.includes(query.get('role')) ? query.get('role') : 'marketing';
const scenario = ['first','loading'].includes(query.get('case')) ? query.get('case') : 'return';
const visualMode = query.get('asset') === 'none' ? 'none' : 'photo';
const screens = ['home','work','records','projects','brief'];
let screen = screens.includes(query.get('screen')) ? query.get('screen') : 'home';
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const copy = {
  en: {
    prototype:'SPRINT 07 / LUCY HOME STUDY · SYNTHETIC WORK · NO EXTERNAL ACTION',
    roleLabel:'Preview role',caseLabel:'Preview state',returning:'Returning',first:'First use',loading:'Loading',loadingTitle:'Finding your work.',loadingBody:'Your work has not loaded in this preview state. No task or recommendation is shown yet.',loadingAction:'Waiting for context',
    roleNames:{marketing:'Marketing manager',creator:'Content creator',crm:'CRM manager',owner:'Business owner',social:'Social manager',admin:'Administrator'},
    nav:['Lucy','Projects','Customers','Journeys','Campaigns'],language:'Türkçe',
    eyebrow:'LUCY / YOUR WORKSPACE',heading:'Make progress from here.',firstHeading:'What would you like to make?',
    sub:'Start something new or return to work in progress.',firstSub:'Give Lucy a goal. You can add context before anything is created.',
    prompt:'Describe what you want Lucy to help with…',start:'Start with Lucy',context:'Context you can check',brand:'Brand',audience:'Audience',channel:'Channel',
    brandValue:'Still Objects',audienceValue:'Returning customers',channelValue:'Email',unknown:'Not chosen',editContext:'Edit context',doneContext:'Done',contextLimit:'Brief context only. Availability and permission are checked before any action.',allCustomers:'All customers',instagram:'Instagram',whatsapp:'WhatsApp',sms:'SMS',
    desk:'On your desk',deskSub:'One place for drafts, decisions and the next step.',open:'Open',allProjects:'All projects',
    emptyTitle:'Your desk starts with an idea.',emptyBody:'No saved tasks are shown in this first-use study. Begin with a brief or inspect a record directly.',
    exampleTitle:'Try a starting point',examples:['Draft a cart reminder email','Prepare a journey change','Review an existing customer signal'],
    waiting:'Needs review',draft:'Draft · not sent',active:'Active reference',notReady:'Not connected',
    resume:'Resume draft',review:'Review change',inspect:'Inspect work',openBrief:'Open brief',
    activeWork:'Other work',records:'Open a record',recordsSub:'Go directly to operational work without starting a conversation.',
    customer:'Customers',journey:'Journeys',campaign:'Campaigns',
    taskEmail:'Cart reminder',taskEmailDesc:'The first line needs a stock claim checked before review.',
    taskJourney:'Cart journey · v2',taskJourneyDesc:'A proposed wait change; active v1 remains untouched.',
    taskOwner:'Cart reminder · v2',taskOwnerDesc:'An audience and first-line change are waiting for review.',
    taskSocial:'Winter collection post',taskSocialDesc:'A planning brief only. Social publishing is not connected in this prototype.',
    taskAdmin:'Channel readiness',taskAdminDesc:'Review setup status before any live action.',
    noteLabel:'LUCY / WHAT I CAN SEE',note:'“Before they are gone” implies scarcity. This draft has no inventory source.',
    noteShort:'Stock is not verified. Review the wording before this draft moves on.',
    lineLabel:'SELECTED LINE',line:'Take another look at your saved pieces before they are gone.',
    nextLabel:'NEXT STEP',nextEmail:'Edit the first line. Saving creates a new draft version.',nextJourney:'Inspect the proposed timing against active v1.',
    reviewLabel:'REVIEW REQUEST',reviewReason:'The audience expands from returning to all customers.',
    ownerLimit:'Review is available here; approval and sending are not connected.',nextOwner:'Compare the audience and first-line change.',
    crmLabel:'CUSTOMER SIGNAL',crmNote:'A sandbox cart update and email consent are visible. Results are not mature.',
    socialLabel:'PLANNING SKETCH',socialNote:'No connected social account or publishing action is represented.',
    adminLabel:'CONNECTION CHECK',adminNote:'Channel status is illustrative. Secrets and live controls are not shown.',
    graphicJourney:['Cart update','1h wait','Email','24h wait'],
    back:'Back to Lucy Home',workTitle:'Work in progress',workIntro:'This is a simulated continuation of the selected task.',
    reviewCompare:'What changed',prior:'Previous draft · v1',current:'Proposed draft · v2',currentDraft:'Current draft · v1',unsavedSuggestion:'Suggested wording · not saved',priorLine:'Take another look at your saved pieces before they are gone.',currentLine:'Your saved pieces are here when you are.',handoff:'This Home study stops at the editor handoff.',
    noExecution:'Draft only. Approve, schedule and send require verified permissions and controls.',journeyPrior:'Active v1 · 24h before the second email',journeyCurrent:'Proposed v2 · 48h before the second email',journeyLimit:'The proposed wait is a draft. Active v1 is unchanged; activation is unavailable.',
    recordTitle:'Operational records',recordIntro:'These are synthetic navigation examples. A professional can reach records without chat.',
    projectTitle:'Projects',projectIntro:'A synthetic overview of work that can be opened without a conversation.',projectEmail:'Still Objects · cart reminder',projectJourney:'Still Objects · cart journey',projectSocial:'Still Objects · winter post brief',projectEmpty:'No projects are shown in this first-use study.',projectLoading:'Projects have not loaded in this preview state.',projectLimit:'Prototype list only. Project persistence and cross-task continuity are future implementation work.',noPreview:'No campaign image is available for this draft.',artEmail:'EMAIL DRAFT',artSocial:'SOCIAL BRIEF',
    recordCustomer:'Test customer · consent and cart event',recordJourney:'Active cart journey · v1',recordCampaign:'Cart reminder · draft',
    briefTitle:'Start a task with Lucy',briefIntro:'The brief is kept in this browser tab for the design study. No AI generation or record creation occurs.',
    briefLabel:'YOUR GOAL',contextLabel:'CONTEXT TO CONFIRM',continue:'Continue to clarification',stop:'Prototype stops before generation',
    emptyPrompt:'Write a goal to begin.',footer:'Prototype fixture. No tenant data, provider call, approval, send or publish.',
    roleHint:'This role can prepare work; execution stays separately permissioned.'
  },
  tr: {
    prototype:'SPRINT 07 / LUCY ANA SAYFA ÇALIŞMASI · KURGUSAL İŞ · DIŞ İŞLEM YOK',
    roleLabel:'Rol önizlemesi',caseLabel:'Durum önizlemesi',returning:'Geri dönen',first:'İlk kullanım',loading:'Yükleniyor',loadingTitle:'İşleriniz aranıyor.',loadingBody:'Bu önizleme durumunda işler henüz yüklenmedi. Görev veya öneri gösterilmiyor.',loadingAction:'Bağlam bekleniyor',
    roleNames:{marketing:'Pazarlama yöneticisi',creator:'İçerik üreticisi',crm:'CRM yöneticisi',owner:'İşletme sahibi',social:'Sosyal medya yöneticisi',admin:'Yönetici'},
    nav:['Lucy','Projeler','Müşteriler','Yolculuklar','Kampanyalar'],language:'English',
    eyebrow:'LUCY / ÇALIŞMA ALANINIZ',heading:'Buradan devam edin.',firstHeading:'Ne oluşturmak istersiniz?',
    sub:'Yeni bir işe başlayın veya yarım kalan işe dönün.',firstSub:'Lucy’ye hedefinizi söyleyin. Bir şey oluşturmadan önce bağlamı tamamlayabilirsiniz.',
    prompt:'Lucy’nin size ne konuda yardımcı olmasını istediğinizi yazın…',start:'Lucy ile başla',context:'Kontrol edebileceğiniz bağlam',brand:'Marka',audience:'Kitle',channel:'Kanal',
    brandValue:'Still Objects',audienceValue:'Geri dönen müşteriler',channelValue:'E-posta',unknown:'Seçilmedi',editContext:'Bağlamı düzenle',doneContext:'Tamam',contextLimit:'Yalnızca brief bağlamı. Kullanılabilirlik ve yetki dış işlemden önce kontrol edilir.',allCustomers:'Tüm müşteriler',instagram:'Instagram',whatsapp:'WhatsApp',sms:'SMS',
    desk:'Masanızdaki işler',deskSub:'Taslaklar, kararlar ve sonraki adım bir arada.',open:'Aç',allProjects:'Tüm projeler',
    emptyTitle:'Çalışma alanınız bir fikirle başlar.',emptyBody:'Bu ilk kullanım örneğinde kayıtlı iş yok. Bir brief ile başlayın veya doğrudan bir kaydı açın.',
    exampleTitle:'Bir başlangıç seçin',examples:['Sepet hatırlatma e-postası hazırla','Yolculuk değişikliği hazırla','Müşteri sinyalini incele'],
    waiting:'İnceleme bekliyor',draft:'Taslak · gönderilmedi',active:'Aktif referans',notReady:'Bağlı değil',
    resume:'Taslağa dön',review:'Değişikliği incele',inspect:'İşi incele',openBrief:'Brief’i aç',
    activeWork:'Diğer işler',records:'Bir kayıt açın',recordsSub:'Konuşma başlatmadan operasyonel işe doğrudan ulaşın.',
    customer:'Müşteriler',journey:'Yolculuklar',campaign:'Kampanyalar',
    taskEmail:'Sepet hatırlatması',taskEmailDesc:'İlk satırdaki stok iddiası inceleme öncesi kontrol edilmeli.',
    taskJourney:'Sepet yolculuğu · s2',taskJourneyDesc:'Önerilen bekleme değişikliği; aktif s1 korunur.',
    taskOwner:'Sepet hatırlatması · s2',taskOwnerDesc:'Kitle ve ilk satır değişikliği inceleme bekliyor.',
    taskSocial:'Kış koleksiyonu gönderisi',taskSocialDesc:'Yalnızca planlama brief’i. Bu prototipte sosyal yayın bağlı değil.',
    taskAdmin:'Kanal hazırlığı',taskAdminDesc:'Canlı işlem öncesi kurulum durumunu inceleyin.',
    noteLabel:'LUCY / GÖREBİLDİĞİM',note:'“Tükenmeden önce” kıtlık ima ediyor. Bu taslakta stok kaynağı yok.',
    noteShort:'Stok doğrulanmadı. Taslak ilerlemeden önce metni inceleyin.',
    lineLabel:'SEÇİLİ SATIR',line:'Kaydettiğiniz parçalara tükenmeden önce yeniden göz atın.',
    nextLabel:'SONRAKİ ADIM',nextEmail:'İlk satırı düzenleyin. Kaydetmek yeni taslak sürümü oluşturur.',nextJourney:'Önerilen zamanlamayı aktif s1 ile karşılaştırın.',
    reviewLabel:'İNCELEME İSTEĞİ',reviewReason:'Kitle geri dönen müşterilerden tüm müşterilere genişliyor.',
    ownerLimit:'İnceleme burada görülebilir; onay ve gönderim bağlı değil.',nextOwner:'Kitle ve ilk satır değişikliğini karşılaştırın.',
    crmLabel:'MÜŞTERİ SİNYALİ',crmNote:'Test sepet güncellemesi ve e-posta izni görülüyor. Sonuçlar olgun değil.',
    socialLabel:'PLANLAMA TASLAĞI',socialNote:'Bağlı sosyal hesap veya yayın işlemi gösterilmiyor.',
    adminLabel:'BAĞLANTI KONTROLÜ',adminNote:'Kanal durumu örnektir. Gizli bilgiler ve canlı kontroller gösterilmez.',
    graphicJourney:['Sepet güncelleme','1 sa bekle','E-posta','24 sa bekle'],
    back:'Lucy ana sayfaya dön',workTitle:'Devam eden iş',workIntro:'Bu, seçili görevin simüle devamıdır.',
    reviewCompare:'Ne değişti',prior:'Önceki taslak · s1',current:'Önerilen taslak · s2',currentDraft:'Mevcut taslak · s1',unsavedSuggestion:'Önerilen metin · kaydedilmedi',priorLine:'Kaydettiğiniz parçalara tükenmeden önce yeniden göz atın.',currentLine:'Kaydettiğiniz parçalar, siz hazır olduğunuzda burada.',handoff:'Bu ana sayfa çalışması editöre geçişte durur.',
    noExecution:'Yalnızca taslak. Onay, zamanlama ve gönderim için doğrulanmış yetki ve kontroller gerekir.',journeyPrior:'Aktif s1 · ikinci e-postadan önce 24 sa',journeyCurrent:'Önerilen s2 · ikinci e-postadan önce 48 sa',journeyLimit:'Önerilen bekleme taslaktır. Aktif s1 değişmez; etkinleştirme kullanılamaz.',
    recordTitle:'Operasyonel kayıtlar',recordIntro:'Bunlar kurgusal gezinme örnekleridir. Kayıtlara sohbet olmadan ulaşılır.',
    projectTitle:'Projeler',projectIntro:'Konuşma açmadan erişilebilen kurgusal iş görünümü.',projectEmail:'Still Objects · sepet hatırlatması',projectJourney:'Still Objects · sepet yolculuğu',projectSocial:'Still Objects · kış gönderisi brief’i',projectEmpty:'Bu ilk kullanım çalışmasında proje gösterilmiyor.',projectLoading:'Bu önizleme durumunda projeler henüz yüklenmedi.',projectLimit:'Yalnızca prototip listesi. Proje kalıcılığı ve görevler arası süreklilik sonraki uygulama işidir.',noPreview:'Bu taslak için kampanya görseli yok.',artEmail:'E-POSTA TASLAĞI',artSocial:'SOSYAL BRIEF',
    recordCustomer:'Test müşterisi · izin ve sepet olayı',recordJourney:'Aktif sepet yolculuğu · s1',recordCampaign:'Sepet hatırlatması · taslak',
    briefTitle:'Lucy ile bir işe başlayın',briefIntro:'Bu tasarım çalışmasında brief yalnızca tarayıcı sekmesinde durur. Yapay zekâ üretimi veya kayıt oluşturma yapılmaz.',
    briefLabel:'HEDEFİNİZ',contextLabel:'DOĞRULANACAK BAĞLAM',continue:'Netleştirmeye devam et',stop:'Prototip üretimden önce durur',
    emptyPrompt:'Başlamak için bir hedef yazın.',footer:'Prototip örneği. Müşteri verisi, sağlayıcı çağrısı, onay, gönderim veya yayın yok.',
    roleHint:'Bu rol iş hazırlayabilir; dış işlemler ayrı yetkilendirilir.'
  }
}[lang];

const roleModel = {
  marketing:{kind:'email',status:'draft',action:'resume',title:'taskEmail',desc:'taskEmailDesc',note:'note',next:'nextEmail'},
  creator:{kind:'email',status:'draft',action:'resume',title:'taskEmail',desc:'taskEmailDesc',note:'noteShort',next:'nextEmail'},
  crm:{kind:'journey',status:'draft',action:'inspect',title:'taskJourney',desc:'taskJourneyDesc',note:'crmNote',next:'nextJourney'},
  owner:{kind:'email',status:'waiting',action:'review',title:'taskOwner',desc:'taskOwnerDesc',note:'reviewReason',next:'nextOwner'},
  social:{kind:'social',status:'notReady',action:'openBrief',title:'taskSocial',desc:'taskSocialDesc',note:'socialNote',next:'stop'},
  admin:{kind:'admin',status:'notReady',action:'inspect',title:'taskAdmin',desc:'taskAdminDesc',note:'adminNote',next:'stop'}
}[role];
const contextKey=`lucy-home-context-${role}-${scenario}`;
const briefKey=`lucy-home-brief-${role}-${scenario}`;
const defaultContext={brand:copy.brandValue,audience:scenario==='return'?'returning':'unknown',channel:scenario!=='return'||['social','admin'].includes(role)?'unknown':'email'};
let context={...defaultContext};
try { const saved=JSON.parse(sessionStorage.getItem(contextKey)||'null'); if(saved&&typeof saved.brand==='string'&&['unknown','returning','all'].includes(saved.audience)&&['unknown','email','sms','whatsapp','instagram'].includes(saved.channel)) context={...saved}; } catch {}
const audienceText=value=>value==='returning'?copy.audienceValue:value==='all'?copy.allCustomers:copy.unknown;
const channelText=value=>value==='email'?copy.channelValue:value==='unknown'?copy.unknown:copy[value];
document.documentElement.lang = lang;
const url = (nextScreen='home', overrides={}) => {
  const u = new URLSearchParams({lang,role,case:scenario,screen:nextScreen});
  if(visualMode==='none') u.set('asset','none');
  for(const [key,value] of Object.entries(overrides)) u.set(key,value);
  return '?'+u.toString();
};
const status = key => `<span class="status status-${key}"><i aria-hidden="true"></i>${copy[key]}</span>`;
const arrow = '<span aria-hidden="true">→</span>';
const roleOptions = roles.map(value=>`<option value="${value}" ${value===role?'selected':''}>${copy.roleNames[value]}</option>`).join('');
const header = `<div class="study"><span>${copy.prototype}</span><div class="study-controls"><label>${copy.roleLabel}<select id="role-switch">${roleOptions}</select></label><label>${copy.caseLabel}<select id="case-switch"><option value="return" ${scenario==='return'?'selected':''}>${copy.returning}</option><option value="first" ${scenario==='first'?'selected':''}>${copy.first}</option><option value="loading" ${scenario==='loading'?'selected':''}>${copy.loading}</option></select></label></div></div><header class="appbar"><a class="brand" href="${url()}"><span class="symbol" aria-hidden="true">✦</span><span>messign</span></a><nav aria-label="${lang==='tr'?'Çalışma alanı':'Workspace'}"><a class="${screen==='home'?'active':''}" ${screen==='home'?'aria-current="page"':''} href="${url()}">${copy.nav[0]}</a><a class="${screen==='projects'?'active':''}" ${screen==='projects'?'aria-current="page"':''} href="${url('projects')}">${copy.nav[1]}</a><a href="${url('records',{record:'customer'})}">${copy.nav[2]}</a><a href="${url('records',{record:'journey'})}">${copy.nav[3]}</a><a href="${url('records',{record:'campaign'})}">${copy.nav[4]}</a></nav><a class="locale" href="${url(screen,{lang:lang==='tr'?'en':'tr'})}" lang="${lang==='tr'?'en':'tr'}">${copy.language}</a><span class="avatar" aria-hidden="true">HA</span></header>`;
const photo = `<div class="campaign-art" role="img" aria-label="${lang==='tr'?'Koyu yeşil zeminde seramik vazo ve kase':'Ceramic vase and bowl on a dark green ground'}"><span>S/O</span></div>`;
const textArtwork = kind => `<div class="no-photo-art" role="img" aria-label="${copy.noPreview}"><span class="art-kicker">STILL OBJECTS / ${kind==='social'?copy.artSocial:copy.artEmail}</span><strong>S/O</strong><div class="art-lines" aria-hidden="true"><i></i><i></i><i></i></div><span class="art-foot">${copy.noPreview}</span></div>`;
const featureFor = (model, item='', detailView=false) => {
  const id=model.kind==='journey'?'JY-014':model.kind==='admin'?'SETUP-01':model.kind==='social'?'SOC-008':'EM-204';
  const graphic=model.kind==='journey' ? `<div class="journey-art"><span class="art-kicker">JY-014 / ${copy.active}</span><div class="journey-line">${copy.graphicJourney.map((step,i)=>`<div><small>0${i+1}</small><strong>${step}</strong></div>`).join('')}</div></div>` : model.kind==='admin' ? `<div class="readiness-art"><span class="art-kicker">SETUP / ${copy.notReady}</span><strong>01 <span>→</span> 02</strong><p>${copy.adminNote}</p></div>` : visualMode==='none'?textArtwork(model.kind):photo;
  const action=model.action==='openBrief'?url('brief'):url('work',item?{item}:{});
  return `<section class="folio folio-kind-${model.kind}" aria-labelledby="folio-title"><div class="folio-visual">${graphic}<div class="folio-caption"><span>${id} / ${copy.roleNames[role]}</span><span>${copy[model.status]}</span></div></div><div class="folio-body"><div class="folio-top">${status(model.status)}<span class="record-id">${id}</span></div><h3 id="folio-title">${copy[model.title]}</h3><p class="folio-desc">${copy[model.desc]}</p><div class="selected"><span class="eyebrow">${model.kind==='email'?copy.lineLabel:model.kind==='social'?copy.socialLabel:model.kind==='admin'?copy.adminLabel:copy.crmLabel}</span><p>${model.kind==='email'&&model.status==='waiting'?copy.currentLine:model.kind==='email'?copy.line:copy[model.note]}</p></div>${model.kind==='email'?`<div class="folio-note"><span aria-hidden="true">✳</span><p>${model.status==='waiting'?copy.ownerLimit:copy[model.note]}</p></div>`:''}<div class="folio-bottom"><p><span class="eyebrow">${copy.nextLabel}</span>${copy[model.next]}</p>${detailView?`<span class="handoff">${copy.handoff}</span>`:`<a class="primary" href="${action}">${copy[model.action]} ${arrow}</a>`}</div></div></section>`;
};
const feature=featureFor(roleModel);
const composer = `<form class="composer" id="composer"><span class="lucy-star" aria-hidden="true">✳</span><label class="sr-only" for="prompt">${copy.prompt}</label><textarea id="prompt" rows="1" placeholder="${copy.prompt}"></textarea><button type="submit" ${scenario==='loading'?'disabled':''}>${scenario==='loading'?copy.loadingAction:copy.start} ${arrow}</button><div class="composer-context"><button type="button" class="context-toggle" aria-controls="context-editor" aria-expanded="false">${copy.editContext} ↓</button><span>${copy.brand}: <b id="context-brand-summary">${escapeHtml(context.brand)}</b></span><span>${copy.audience}: <b id="context-audience-summary">${audienceText(context.audience)}</b></span><span>${copy.channel}: <b id="context-channel-summary">${channelText(context.channel)}</b></span></div><div class="context-editor" id="context-editor" hidden><label>${copy.brand}<input id="context-brand" maxlength="70" value="${escapeHtml(context.brand)}"></label><label>${copy.audience}<select id="context-audience"><option value="unknown">${copy.unknown}</option><option value="returning">${copy.audienceValue}</option><option value="all">${copy.allCustomers}</option></select></label><label>${copy.channel}<select id="context-channel"><option value="unknown">${copy.unknown}</option><option value="email">${copy.channelValue}</option><option value="sms">${copy.sms}</option><option value="whatsapp">${copy.whatsapp}</option><option value="instagram">${copy.instagram}</option></select></label><p>${copy.contextLimit}</p></div><p class="prompt-error" role="status" hidden>${copy.emptyPrompt}</p></form>`;
const supportingItems=[{key:'journey',id:'JY-014',title:copy.taskJourney,desc:copy.taskJourneyDesc,state:'draft'},{key:'review',id:'EM-204',title:copy.taskOwner,desc:copy.reviewReason,state:'waiting'}].filter(item=>{if(role==='social')return false;if(role==='admin')return true;if(role==='crm')return item.key==='review';return item.key==='journey'});
const otherWork = supportingItems.length?`<section class="support" aria-labelledby="support-title"><div class="section-title"><span class="eyebrow">02 / ${copy.activeWork}</span><h2 id="support-title">${copy.activeWork}</h2></div><div class="support-list">${supportingItems.map(item=>`<a href="${url('work',{item:item.key})}"><span class="support-id">${item.id}</span><span><strong>${item.title}</strong><small>${item.desc}</small></span>${status(item.state)} ${arrow}</a>`).join('')}</div></section>`:'';
const recordLinks = `<section class="records" aria-labelledby="records-title"><div class="section-title"><span class="eyebrow">${scenario==='return'&&supportingItems.length?'03':'02'} / ${copy.records}</span><h2 id="records-title">${copy.records}</h2><p>${copy.recordsSub}</p></div><div class="record-links"><a href="${url('records',{record:'customer'})}">${copy.customer} ${arrow}</a><a href="${url('records',{record:'journey'})}">${copy.journey} ${arrow}</a><a href="${url('records',{record:'campaign'})}">${copy.campaign} ${arrow}</a></div></section>`;
const empty = `<section class="empty-folio" aria-labelledby="empty-title"><div class="empty-mark" aria-hidden="true">✳</div><div><span class="eyebrow">01 / ${copy.desk}</span><h3 id="empty-title">${copy.emptyTitle}</h3><p>${copy.emptyBody}</p></div><div class="examples"><span class="eyebrow">${copy.exampleTitle}</span>${copy.examples.map((example,i)=>`<button type="button" class="example" data-example="${i}">${escapeHtml(example)} ${arrow}</button>`).join('')}</div></section>`;
const loading = `<section class="loading-folio" role="status" aria-live="polite"><span class="eyebrow">01 / ${copy.loading}</span><h3>${copy.loadingTitle}</h3><p>${copy.loadingBody}</p><div class="loading-lines" aria-hidden="true"><i></i><i></i><i></i></div></section>`;
const home = `<main class="main"><div class="intro"><div><span class="eyebrow">${copy.eyebrow}</span><h1>${scenario==='first'?copy.firstHeading:copy.heading}</h1><p>${scenario==='first'?copy.firstSub:copy.sub}</p></div><span class="role-caption">${copy.roleNames[role]}<i> / </i>${scenario==='first'?copy.first:scenario==='loading'?copy.loading:copy.returning}</span></div>${composer}<div class="section-title desk-title"><span class="eyebrow">01 / ${copy.desk}</span><h2>${copy.desk}</h2>${scenario==='return'?`<p>${copy.deskSub}</p><a class="desk-projects" href="${url('projects')}">${copy.allProjects} ${arrow}</a>`:''}</div>${scenario==='first'?empty:scenario==='loading'?loading:feature+otherWork}${recordLinks}</main>`;
const workItem=query.get('item');
const workModel=workItem==='journey'?{kind:'journey',status:'draft',action:'inspect',title:'taskJourney',desc:'taskJourneyDesc',note:'crmNote',next:'nextJourney'}:workItem==='review'?{kind:'email',status:'waiting',action:'review',title:'taskOwner',desc:'taskOwnerDesc',note:'reviewReason',next:'nextOwner'}:roleModel;
const aside=workModel.kind==='journey'?`<aside class="review-box"><span class="eyebrow">${copy.reviewCompare}</span><div><small>${copy.active}</small><p>${copy.journeyPrior}</p></div><div><small>${copy.draft}</small><p>${copy.journeyCurrent}</p></div><p class="no-execution">${copy.journeyLimit}</p></aside>`:workModel.kind==='email'?`<aside class="review-box"><span class="eyebrow">${copy.reviewCompare}</span><div><small>${workModel.status==='waiting'?copy.prior:copy.currentDraft}</small><p>${copy.priorLine}</p></div><div><small>${workModel.status==='waiting'?copy.current:copy.unsavedSuggestion}</small><p>${copy.currentLine}</p></div><p class="no-execution">${copy.noExecution}</p></aside>`:`<aside class="review-box"><span class="eyebrow">${copy[workModel.status]}</span><p class="no-execution">${copy[workModel.note]}</p><p class="no-execution">${copy.stop}</p></aside>`;
const work = `<main class="main detail"><a class="back" href="${url()}">← ${copy.back}</a><span class="eyebrow">${workModel.kind==='journey'?'JY-014':workModel.kind==='admin'?'SETUP-01':'EM-204'} / ${copy[workModel.status]}</span><h1>${copy.workTitle}</h1><p>${copy.workIntro}</p><div class="detail-grid"><div>${featureFor(workModel,workItem,true)}</div>${aside}</div></main>`;
const recordItems=[['customer','CUS-TEST',copy.recordCustomer],['journey','JY-014',copy.recordJourney],['campaign','EM-204',copy.recordCampaign]];
const selectedRecord=query.get('record');
const records = `<main class="main detail"><a class="back" href="${url()}">← ${copy.back}</a><span class="eyebrow">DIRECT ACCESS / ${copy.records}</span><h1>${copy.recordTitle}</h1><p>${copy.recordIntro}</p><div class="record-table">${recordItems.map(([key,id,title])=>`<a class="${selectedRecord===key?'selected-record':''}" href="${url('records',{record:key})}"><span>${id}</span><strong>${title}</strong><span>${arrow}</span></a>`).join('')}</div><p class="record-limit">${copy.footer}</p></main>`;
const emailProject={id:'EM-204',title:copy.projectEmail,state:role==='owner'||role==='admin'?copy.waiting:copy.draft,href:url('work',role==='owner'||role==='admin'?{item:'review'}:{})};
const journeyProject={id:'JY-014',title:copy.projectJourney,state:copy.draft,href:url('work',{item:'journey'})};
const projectItems=role==='social'?[{id:'SOC-008',title:copy.projectSocial,state:copy.notReady,href:url('brief')}]:role==='crm'?[journeyProject]:[emailProject,journeyProject];
const projectBody=scenario==='loading'?`<p class="project-empty" role="status">${copy.projectLoading}</p>`:scenario==='first'?`<p class="project-empty">${copy.projectEmpty}</p>`:`<div class="record-table">${projectItems.map(item=>`<a href="${item.href}"><span>${item.id}</span><strong>${item.title} · ${item.state}</strong><span>${arrow}</span></a>`).join('')}</div>`;
const projects = `<main class="main detail"><a class="back" href="${url()}">← ${copy.back}</a><span class="eyebrow">DIRECT ACCESS / ${copy.projectTitle}</span><h1>${copy.projectTitle}</h1><p>${copy.projectIntro}</p>${projectBody}<p class="record-limit">${copy.projectLimit}</p></main>`;
const briefValue=sessionStorage.getItem(briefKey)||(role==='social'?copy.taskSocialDesc:'');
const brief = `<main class="main detail"><a class="back" href="${url()}">← ${copy.back}</a><span class="eyebrow">LUCY / 01</span><h1>${copy.briefTitle}</h1><p>${copy.briefIntro}</p><div class="brief-sheet"><span class="eyebrow">${copy.briefLabel}</span><p id="brief-value">${escapeHtml(briefValue)}</p><div class="brief-context"><span class="eyebrow">${copy.contextLabel}</span><span>${copy.brand}: ${escapeHtml(context.brand)}</span><span>${copy.audience}: ${audienceText(context.audience)}</span><span>${copy.channel}: ${channelText(context.channel)}</span></div><p class="no-execution">${copy.stop}</p></div></main>`;
document.getElementById('app').innerHTML=header+(screen==='home'?home:screen==='work'?work:screen==='records'?records:screen==='projects'?projects:brief)+`<footer>${copy.footer}</footer>`;
document.querySelector('#role-switch').addEventListener('change',event=>location.href=url('home',{role:event.target.value}));
document.querySelector('#case-switch').addEventListener('change',event=>location.href=url('home',{case:event.target.value}));
document.querySelectorAll('[data-example]').forEach(button=>button.addEventListener('click',()=>{const field=document.querySelector('#prompt');field.value=copy.examples[Number(button.dataset.example)];field.focus();field.dispatchEvent(new Event('input'))}));
document.querySelector('.context-toggle')?.addEventListener('click',event=>{const editor=document.querySelector('#context-editor');editor.hidden=!editor.hidden;event.currentTarget.setAttribute('aria-expanded',String(!editor.hidden));event.currentTarget.textContent=(editor.hidden?copy.editContext:copy.doneContext)+(editor.hidden?' ↓':' ↑');if(!editor.hidden)document.querySelector('#context-brand').focus()});
for(const key of ['brand','audience','channel'])document.querySelector(`#context-${key}`)?.addEventListener(key==='brand'?'input':'change',event=>{context[key]=event.target.value;sessionStorage.setItem(contextKey,JSON.stringify(context));document.querySelector(`#context-${key}-summary`).textContent=key==='brand'?context.brand||copy.unknown:key==='audience'?audienceText(context.audience):channelText(context.channel)});
for(const key of ['audience','channel']){const field=document.querySelector(`#context-${key}`);if(field)field.value=context[key]}
document.querySelector('#composer')?.addEventListener('submit',event=>{event.preventDefault();const field=document.querySelector('#prompt');const value=field.value.trim();if(!value){document.querySelector('.prompt-error').hidden=false;field.setAttribute('aria-invalid','true');field.focus();return}sessionStorage.setItem(briefKey,value);location.href=url('brief')});
document.querySelector('#prompt')?.addEventListener('input',()=>{document.querySelector('.prompt-error').hidden=true;document.querySelector('#prompt').removeAttribute('aria-invalid')});
