/* Source-level smoke checks for the isolated Sprint 06 design prototype.
   This does not replace browser rendering, accessibility, or user testing. */
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const html = fs.readFileSync(__dirname + '/prototype.html', 'utf8');
const scriptOpen = html.indexOf('<script>');
const scriptClose = html.lastIndexOf('</script>');
assert.ok(scriptOpen !== -1 && scriptClose > scriptOpen, 'inline prototype script exists');
const script = html.slice(scriptOpen + '<script>'.length, scriptClose);

function render(query) {
  const handlers = {};
  const app = {innerHTML: '', addEventListener: (event, handler) => { handlers[event] = handler; }};
  const banner = {innerHTML: ''};
  const location = { pathname: '/prototype.html', search: '?' + query };
  const body = {className: ''};
  const context = {
    URLSearchParams,
    location,
    history: { replaceState: (_state, _title, url) => { location.search = url.slice(url.indexOf('?')); } },
    document: {
      body, documentElement: {lang: ''},
      getElementById: (id) => id === 'app' ? app : id === 'active-edit' ? null : banner,
      querySelector: () => ({textContent: ''})
    }
  };
  vm.runInNewContext(script, context, {filename: 'prototype.html'});
  return {app, handlers, location, banner, body};
}

function target(kind, attributes) {
  const element = {
    dataset: attributes.dataset || {},
    value: attributes.value,
    getAttribute: (name) => attributes[name]
  };
  return {closest: (selector) => selector === `[${kind}]` ? element : null};
}

for (const dir of ['a', 'c', 'desk']) for (const lang of ['en', 'tr']) {
  const base = `dir=${dir}&lang=${lang}`;
  const home = render(base + '&state=home');
  assert.match(home.app.innerHTML, /EM-204/);
  assert.match(home.app.innerHTML, /data-go="customers"/);
  assert.match(home.app.innerHTML, /data-go="journeys"/);
  assert.match(home.app.innerHTML, /data-go="campaigns"/);
    assert.match(home.banner.innerHTML, /PROTOT/);
    if (dir === 'desk') {
      assert.match(home.banner.innerHTML, lang === 'en' ? /visual baseline not approved/ : /görsel temel onaylanmadı/);
    }
  if (dir === 'c') {
    assert.match(home.app.innerHTML, /class="studio home-studio"/);
    assert.match(home.app.innerHTML, /class="mobile-state mobile-insight"/);
  }
  if (dir === 'desk') {
    assert.match(home.body.className, /craft-folio/);
    assert.match(home.body.className, /craft-air/);
    assert.doesNotMatch(render(base + '&state=home&craft=classic').body.className, /craft-folio/);
    assert.doesNotMatch(render(base + '&state=home&craft=folio').body.className, /craft-air/);
    const air = render(base + '&state=home&craft=air');
    assert.match(air.body.className, /craft-air/);
    assert.match(air.app.innerHTML, lang === 'en' ? /The first line and button disagree/ : /İlk satır ve düğme uyuşmuyor/);
    assert.match(home.app.innerHTML, /class="desk-home"/);
    assert.match(home.app.innerHTML, /class="workspace"/);
    assert.match(home.app.innerHTML, /class="workbench"/);
    assert.match(home.app.innerHTML, /class="lucy-compact"/);
    assert.ok(home.app.innerHTML.indexOf('class="workbench"') < home.app.innerHTML.indexOf('class="lucy-compact"'));
    assert.match(home.app.innerHTML, /mail-block is-selected" data-block="body"/);
    assert.match(home.app.innerHTML, /mail-block is-selected" data-block="cta"/);
    assert.doesNotMatch(home.app.innerHTML, /craft candidate|görsel aday|candidate-label/);
    assert.match(home.app.innerHTML, lang === 'en' ? /Is this campaign for one bouquet, or for the winter collection/ : /Bu kampanya tek buket için mi, kış koleksiyonu için mi/);
    assert.match(home.app.innerHTML, lang === 'en' ? /The first line and button disagree/ : /İlk satır ve düğme uyuşmuyor/);
    assert.match(home.app.innerHTML, lang === 'en' ? /Explore the winter collection/ : /Kış koleksiyonunu keşfet/);
    assert.match(home.app.innerHTML, lang === 'en' ? /Returning customers can shop the winter bouquet through Sunday/ : /Geri dönen müşteriler kış buketini pazar gününe kadar satın alabilir/);
    assert.match(home.app.innerHTML, lang === 'en' ? /Review one-bouquet change/ : /Tek buket değişikliğini incele/);
    assert.match(home.app.innerHTML, lang === 'en' ? /Review collection change/ : /Koleksiyon değişikliğini incele/);
    assert.match(home.app.innerHTML, /class="btn primary"[^>]*data-go="work"/);
    assert.doesNotMatch(home.app.innerHTML, lang === 'en' ? /Apply suggested line/ : /Önerilen satırı uygula/);
    assert.doesNotMatch(home.app.innerHTML, /catalog|katalog/i);
    assert.doesNotMatch(home.app.innerHTML, lang === 'en' ? /photograph shows one winter bouquet/ : /fotoğrafta ise tek bir kış buketi/);
    assert.match(home.app.innerHTML, /class="also desk-ledger"/);
    home.handlers.click({target: target('data-go', {'data-go':'review-bouquet'})});
    const reviewingQuery = home.location.search.startsWith('?') ? home.location.search.slice(1) : home.location.search;
    const reviewing = render(reviewingQuery);
    assert.equal(new URLSearchParams(reviewing.location.search).get('dir'), 'desk');
    assert.equal(new URLSearchParams(reviewing.location.search).get('state'), 'selected');
    assert.equal(new URLSearchParams(reviewing.location.search).get('block'), 'body');
    assert.equal(new URLSearchParams(reviewing.location.search).get('answer'), 'bouquet');
    assert.equal(new URLSearchParams(reviewing.location.search).has('copy'), false);
    assert.match(reviewing.app.innerHTML, /class="desk-edit/);
    assert.match(reviewing.app.innerHTML, lang === 'en' ? /Returning customers can explore the winter selection through Sunday/ : /Geri dönen müşteriler kış seçkisini pazar gününe kadar keşfedebilir/);
    assert.match(reviewing.app.innerHTML, lang === 'en' ? /Returning customers can shop the winter bouquet through Sunday/ : /Geri dönen müşteriler kış buketini pazar gününe kadar satın alabilir/);
    assert.match(reviewing.app.innerHTML, lang === 'en' ? /Use bouquet wording/ : /Buket ifadesini kullan/);
    assert.doesNotMatch(reviewing.app.innerHTML, lang === 'en' ? /Unsaved changes/ : /Kaydedilmemiş değişiklikler/);
    reviewing.handlers.click({target: target('data-go', {'data-go':'use-bouquet'})});
    const usedQuery = reviewing.location.search.startsWith('?') ? reviewing.location.search.slice(1) : reviewing.location.search;
    const used = render(usedQuery);
    assert.equal(new URLSearchParams(used.location.search).get('copy'), 'tight');
    assert.match(used.app.innerHTML, lang === 'en' ? /Returning customers can shop the winter bouquet through Sunday/ : /Geri dönen müşteriler kış buketini pazar gününe kadar satın alabilir/);
    assert.match(used.app.innerHTML, lang === 'en' ? /Shop the bouquet/ : /Buketi gör/);
    assert.match(used.app.innerHTML, lang === 'en' ? /Unsaved changes/ : /Kaydedilmemiş değişiklikler/);
    used.handlers.click({target: target('data-go', {'data-go':'saved'})});
    const savedQuery = used.location.search.startsWith('?') ? used.location.search.slice(1) : used.location.search;
    const savedSuggestion = render(savedQuery);
    assert.match(savedSuggestion.app.innerHTML, lang === 'en' ? /Returning customers can shop the winter bouquet through Sunday/ : /Geri dönen müşteriler kış buketini pazar gününe kadar satın alabilir/);
    assert.doesNotMatch(savedSuggestion.app.innerHTML, lang === 'en' ? /Unsaved changes/ : /Kaydedilmemiş değişiklikler/);
    const collectionHome = render(base + '&state=home');
    collectionHome.handlers.click({target: target('data-go', {'data-go':'review-collection'})});
    const collectionReviewQuery = collectionHome.location.search.startsWith('?') ? collectionHome.location.search.slice(1) : collectionHome.location.search;
    const collectionReview = render(collectionReviewQuery);
    assert.equal(new URLSearchParams(collectionReview.location.search).get('answer'), 'collection');
    assert.equal(new URLSearchParams(collectionReview.location.search).has('buttonText'), false);
    assert.match(collectionReview.app.innerHTML, lang === 'en' ? /Explore the winter collection/ : /Kış koleksiyonunu keşfet/);
    assert.match(collectionReview.app.innerHTML, lang === 'en' ? /Shop the bouquet/ : /Buketi gör/);
    assert.match(collectionReview.app.innerHTML, lang === 'en' ? /Use collection button/ : /Koleksiyon düğmesini kullan/);
    assert.doesNotMatch(collectionReview.app.innerHTML, lang === 'en' ? /Unsaved changes/ : /Kaydedilmemiş değişiklikler/);
    collectionReview.handlers.click({target: target('data-go', {'data-go':'use-collection'})});
    const collectionUsedQuery = collectionReview.location.search.startsWith('?') ? collectionReview.location.search.slice(1) : collectionReview.location.search;
    const collectionUsed = render(collectionUsedQuery);
    assert.equal(new URLSearchParams(collectionUsed.location.search).get('buttonText'), lang === 'en' ? 'Explore the winter collection' : 'Kış koleksiyonunu keşfet');
    assert.match(collectionUsed.app.innerHTML, lang === 'en' ? /Returning customers can explore the winter selection through Sunday/ : /Geri dönen müşteriler kış seçkisini pazar gününe kadar keşfedebilir/);
    assert.match(collectionUsed.app.innerHTML, lang === 'en' ? /Unsaved changes/ : /Kaydedilmemiş değişiklikler/);
    const plainHome = render(base + '&state=home&plain=1');
    assert.doesNotMatch(plainHome.app.innerHTML, />MESSIGN</);
    assert.match(plainHome.app.innerHTML, /mail is-plain/);
    assert.doesNotMatch(plainHome.app.innerHTML, /mail-hero-plain|<img class="mail-hero"/);
    assert.match(plainHome.app.innerHTML, lang === 'en' ? /winter selection through Sunday/ : /kış seçkisini pazar gününe kadar/);
  }

  const editing = render(base + '&state=copy&block=body&copy=tight');
  if (dir === 'desk') {
    assert.match(editing.app.innerHTML, /class="lucy lucy-edit"/);
    assert.match(editing.app.innerHTML, lang === 'en' ? /first line now names the winter bouquet/ : /İlk satır artık kış buketini adlandırıyor/);
    assert.match(editing.app.innerHTML, lang === 'en' ? /This change is not saved/ : /Bu değişiklik kaydedilmedi/);
    assert.doesNotMatch(editing.app.innerHTML, /catalog|katalog/i);
  }
  editing.handlers.input({target: target('data-edit', {dataset: {edit:'body'}, value:'A newly edited line'})});
  assert.equal(new URLSearchParams(editing.location.search).get('line'), 'A newly edited line');
  editing.handlers.click({target: target('data-image', {'data-image':'stems'})});
  const afterImage = render(editing.location.search.slice(1));
  assert.match(afterImage.app.innerHTML, /A newly edited line/);
  assert.match(afterImage.app.innerHTML, /lilyana-stems-detail.jpg/);
  assert.match(afterImage.app.innerHTML, lang === 'en' ? /Unsaved changes/ : /Kaydedilmemiş değişiklikler/);
  afterImage.handlers.click({target: target('data-go', {'data-go':'saved'})});
  const saved = render(afterImage.location.search.slice(1));
  assert.match(saved.app.innerHTML, /A newly edited line/);
  assert.match(saved.app.innerHTML, /lilyana-stems-detail.jpg/);
  assert.match(saved.app.innerHTML, /data-go="approval"/);
  assert.doesNotMatch(saved.app.innerHTML, /v3 saved and approved|kayıt ve onay s3/);
  assert.doesNotMatch(saved.app.innerHTML, lang === 'en' ? /Unsaved changes/ : /Kaydedilmemiş değişiklikler/);
  saved.handlers.click({target: target('data-block', {'data-block':'body'})});
  assert.equal(new URLSearchParams(saved.location.search).has('saved'), false);

  const button = render(base + '&state=selected&block=cta');
  button.handlers.input({target: target('data-edit', {dataset: {edit:'cta'}, value:'A new button'})});
  const editedButton = render(button.location.search.slice(1));
  assert.match(editedButton.app.innerHTML, /A new button/);

  const approvalAuthor = render(base + '&state=approval&role=author');
  assert.doesNotMatch(approvalAuthor.app.innerHTML, /data-go="approved"/);
  assert.match(approvalAuthor.app.innerHTML, /data-role="reviewer"/);

  const author = render(base + '&state=review&role=author&image=stems&copy=tight');
  assert.match(author.app.innerHTML, /EM-204/g);
  assert.doesNotMatch(author.app.innerHTML, /data-go="review-approved"/);
  assert.match(author.app.innerHTML, /data-role="reviewer"/);
  const reviewer = render(base + '&state=review&role=reviewer&image=stems&copy=tight');
  assert.match(reviewer.app.innerHTML, /data-go="review-approved"/);
  assert.match(reviewer.app.innerHTML, /disabled[^>]*>/);
  assert.match(reviewer.app.innerHTML, /lilyana-stems-detail.jpg/);
  assert.match(reviewer.app.innerHTML, /lilyana-weekend-hero.jpg/);
  if (dir === 'desk') {
    assert.match(reviewer.app.innerHTML, lang === 'en' ? /Audience expands from returning customers to all customers/ : /Kitle, geri dönen müşterilerden tüm müşterilere genişliyor/);
    assert.match(reviewer.app.innerHTML, /class="audience-decision"/);
    assert.match(reviewer.app.innerHTML, lang === 'en' ? /Material change/ : /Önemli değişiklik/);
    assert.match(reviewer.app.innerHTML, /mail-block is-changed/);
    assert.match(reviewer.app.innerHTML, /mail-kicker is-changed/);
    assert.match(reviewer.app.innerHTML, lang === 'en' ? />Approve</ : />Onayla</);
    assert.match(reviewer.app.innerHTML, lang === 'en' ? /disabled>Schedule</ : /disabled>Zamanla</);
    assert.match(reviewer.app.innerHTML, lang === 'en' ? /disabled>Send</ : /disabled>Gönder</);
    assert.match(reviewer.app.innerHTML, /class="blocked-action"/);
    assert.match(reviewer.app.innerHTML, lang === 'en' ? /Unavailable until this version is approved/ : /Bu sürüm onaylanmadan kullanılamaz/);
    assert.match(reviewer.app.innerHTML, lang === 'en' ? /Unavailable until approval, permission, consent, and the send gate/ : /Onay, izin, rıza ve gönderim kapısı olmadan kullanılamaz/);
    assert.match(reviewer.app.innerHTML, lang === 'en' ? /Version 3 approval does not cover version 4/ : /Sürüm 3 onayı sürüm 4/);
    assert.doesNotMatch(reviewer.app.innerHTML, lang === 'en' ? /The audience change returned EM-204 to review/ : /Kitle değişikliği EM-204/);
    assert.doesNotMatch(reviewer.app.innerHTML, /v3 approved → v4 waiting for review|s3 onaylandı → s4 inceleme bekliyor/);
  }
  const current = render(base + '&state=review-approved&role=reviewer&image=stems&copy=tight');
  assert.match(current.app.innerHTML, /lilyana-weekend-hero.jpg/);
  assert.doesNotMatch(current.app.innerHTML, /data-go="approved"/);
  assert.match(current.app.innerHTML, /disabled[^>]*>/);
}

const escaped = render('dir=a&lang=en&state=work&line=%3Cscript%3Ex%3C%2Fscript%3E');
assert.match(escaped.app.innerHTML, /&lt;script&gt;x&lt;\/script&gt;/);
assert.doesNotMatch(escaped.app.innerHTML, /<script>x<\/script>/);
const inspectXss = render('dir=desk&lang=en&state=home&inspect=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E');
assert.doesNotMatch(inspectXss.app.innerHTML, /<img src=x/);
assert.doesNotMatch(inspectXss.app.innerHTML, /onerror=alert/);
const empty = render('dir=a&lang=en&state=selected&block=body&line=');
assert.doesNotMatch(empty.app.innerHTML, /Returning customers can explore the winter selection through Sunday/);

const historicalA = render('dir=a&lang=en&state=home');
assert.match(historicalA.app.innerHTML, /class="shell"/);
assert.doesNotMatch(historicalA.app.innerHTML, /class="desk-home"/);
const historicalC = render('dir=c&lang=en&state=home');
assert.match(historicalC.app.innerHTML, /class="studio home-studio"/);

console.log('PASS: A/C/desk × EN/TR render, direct records, combined copy/image edit, save, role review, version 4');
