// Sprint 06 isolated record study. This is a reconstruction of an audited synthetic tenant fixture.
const params = new URLSearchParams(location.search);
const lang = params.get('lang') === 'tr' ? 'tr' : 'en';
const from = params.get('from') === 'journey' ? 'journey' : 'email';
document.documentElement.lang = lang;
document.body.className = 'customer-study';
const t = {
  en: {
    banner:'SPRINT 06 / SOURCE RECORD · SYNTHETIC TENANT FIXTURE · READ ONLY',
    email:'Email work', journey:'Journey work', customers:'Customers', back:'Return to work',
    record:'CUSTOMER / AUDITED TEST FIXTURE', title:'A customer record.',
    summary:'One cart journey. Two sandbox messages. No purchase in this test seed.',
    consent:'Email consent granted', route:'Journey trail', active:'Version 1 active configuration', completed:'This enrollment completed',
    steps:['Cart updated','Wait 1 hour','First reminder · sandbox sent','Wait 24 hours','Second reminder · sandbox sent','Journey ended'],
    conditional:'An order would exit this journey early. None occurred in this fixture.',
    evidence:'Record evidence', signal:'Cart event', permission:'Consent', messages:'Messages', messageValue:'2 sandbox sends',
    first:'First reminder', second:'Second reminder', gate:'Send gate allowed both test sends',
    boundary:'Decision boundary', unknown:'This record cannot establish stock availability or whether 24 or 48 hours performs better.',
    note:'Reconstructed from the isolated 00B.1 tenant audit. It is not a live customer or a Lucy-connected record.',
    openEmail:'Open email work', openJourney:'Open journey work'
  },
  tr: {
    banner:'SPRINT 06 / KAYNAK KAYDI · KURGUSAL TENANT VERİSİ · SALT OKUNUR',
    email:'E-posta işi', journey:'Yolculuk işi', customers:'Müşteriler', back:'İşe dön',
    record:'MÜŞTERİ / DENETLENMİŞ TEST VERİSİ', title:'Müşteri kaydı.',
    summary:'Bir sepet yolculuğu. İki test gönderimi. Bu testte satın alma yok.',
    consent:'E-posta izni verildi', route:'Yolculuk izi', active:'Sürüm 1 aktif yapılandırma', completed:'Bu katılım tamamlandı',
    steps:['Sepet güncellendi','1 saat bekle','İlk hatırlatma · testte gönderildi','24 saat bekle','İkinci hatırlatma · testte gönderildi','Yolculuk bitti'],
    conditional:'Sipariş olsaydı yolculuk erken biterdi. Bu testte gerçekleşmedi.',
    evidence:'Kayıt kanıtları', signal:'Sepet olayı', permission:'İzin', messages:'Mesajlar', messageValue:'2 test gönderimi',
    first:'İlk hatırlatma', second:'İkinci hatırlatma', gate:'Gönderim kapısı iki test gönderimine izin verdi',
    boundary:'Karar sınırı', unknown:'Bu kayıt stok durumunu veya 24 ile 48 saatten hangisinin daha iyi sonuç vereceğini göstermez.',
    note:'İzole 00B.1 tenant denetiminden yeniden oluşturuldu. Canlı müşteri veya Lucy’ye bağlı kayıt değildir.',
    openEmail:'E-posta işini aç', openJourney:'Yolculuk işini aç'
  }
}[lang];
const email = `index.html?mode=dossier&craft=spread&lang=${lang}&state=home`;
const journey = `journey.html?lang=${lang}&state=home`;
const origin = from === 'journey' ? journey : email;
const workLabel = (full, short) => `<span class="nav-full">${full}</span><span class="nav-short">${short}</span>`;
const nav = `<div class="study-tag">${t.banner}</div><header class="header"><a class="brand" href="${origin}"><span class="brand-icon">✦</span><span>messign</span></a><nav class="work-nav" aria-label="${lang==='tr'?'Çalışma alanı':'Workspace'}"><a href="${email}">${workLabel(t.email,lang==='tr'?'E-posta':'Email')}</a><a href="${journey}">${workLabel(t.journey,lang==='tr'?'Yolculuk':'Journey')}</a><a class="current" aria-current="page" href="customer.html?lang=${lang}&from=${from}">${workLabel(t.customers,lang==='tr'?'Müşteri':'Customers')}</a></nav><span class="user">HA</span></header>`;
const steps = t.steps.map((step,i) => `<li><span aria-hidden="true">${String(i+1).padStart(2,'0')}</span><strong>${step}</strong></li>`).join('');
document.getElementById('app').innerHTML = nav + `<main class="customer-main"><div class="customer-heading"><a class="back" href="${origin}">← ${t.back}</a><span class="label">${t.record}</span><h1>${t.title}</h1><p>${t.summary}</p><span class="consent"><i aria-hidden="true"></i>${t.consent}</span></div><div class="customer-grid"><section class="customer-trail" aria-labelledby="trail-title"><div class="record-top"><span class="label" id="trail-title">${t.route} / JY-014</span><span>${t.active}</span></div><ol>${steps}</ol><div class="trail-end"><strong>${t.completed}</strong><p>${t.conditional}</p></div></section><div class="customer-right"><section class="customer-evidence" aria-labelledby="evidence-title"><span class="label" id="evidence-title">${t.evidence}</span><div class="evidence-count"><div><span>01 / ${t.signal}</span><strong>${t.steps[0]}</strong></div><div><span>02 / ${t.permission}</span><strong>${t.consent}</strong></div><div><span>03 / ${t.messages}</span><strong>${t.messageValue}</strong></div></div><div class="message-pair"><span>${t.first}</span><span>${t.second}</span></div><p>${t.gate}</p></section><aside class="customer-boundary"><span class="label">LUCY / ${t.boundary}</span><p>${t.unknown}</p></aside></div></div><div class="record-links"><a href="${email}">${t.openEmail} ↗</a><a href="${journey}">${t.openJourney} ↗</a></div></main><footer>${t.note}</footer>`;
