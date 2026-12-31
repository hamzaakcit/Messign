import { fold, guessColumns, isMonthFirst, lineInFile, prepare, readAnswer, readDay } from '@/engage/addCustomers/columns';
import { FileProblem, parseCustomerFile, readCustomerFile } from '@/engage/addCustomers/customerFile';

/** Reading the lists that stores and spreadsheets really write (LW-03). */
const bytes = (s: string) => new TextEncoder().encode(s);
const read = (s: string, name = 'musteriler.csv') => parseCustomerFile(name, bytes(s));
/** What a Turkish Excel writes when "UTF-8" is not chosen. */
const windows1254 = (s: string) => Uint8Array.from([...s].map((c) => ({ İ: 0xdd, ı: 0xfd, Ş: 0xde, ş: 0xfe, Ğ: 0xd0, ğ: 0xf0 } as Record<string, number>)[c] ?? c.charCodeAt(0)));
const lines = (csv: string) => csv.trimEnd().split('\n');
const NONE = { where: '', day: '' };

describe('reading the file', () => {
  it('reads commas, semicolons and tabs, quotes, a byte mark and Windows line ends', () => {
    for (const s of [',', ';', '\t']) {
      const f = read(`\ufeffE-posta${s}Ad\r\na@example.com${s}"Kaya${s} ""Ayşe"""\r\n`);
      expect(f).toMatchObject({ headers: ['E-posta', 'Ad'], rows: [{ line: 2, cells: ['a@example.com', `Kaya${s} "Ayşe"`] }], hasHeader: true });
    }
  });

  it('reads Turkish letters from UTF-8, UTF-16 and the old Windows encoding', () => {
    const text = 'E-posta;İsim\na@example.com;Işık Şahin Ğ\n';
    const utf16 = new Uint8Array(new Uint16Array([0xfeff, ...[...text].map((c) => c.charCodeAt(0))]).buffer);
    for (const b of [bytes(text), utf16, windows1254(text)]) {
      expect(parseCustomerFile('x.csv', b)).toMatchObject({ headers: ['E-posta', 'İsim'], rows: [{ cells: ['a@example.com', 'Işık Şahin Ğ'] }] });
    }
  });

  it('keeps the row numbers of the spreadsheet over empty rows and a cell with line breaks, and skips the Excel hint', () => {
    const f = read('sep=;\nemail;note\na@example.com;"one\ntwo"\n;;\n\nb@example.com;x\n');
    expect(f.rows.map((r) => r.line)).toEqual([2, 5]);
  });

  it('a file without a header row starts with a customer', () => {
    const f = read('a@example.com,Ayşe\nb@example.com,Mert\n');
    expect(f).toMatchObject({ hasHeader: false, headers: ['Column 1', 'Column 2'] });
    expect(f.rows.map((r) => r.line)).toEqual([1, 2]);
  });

  it('drops empty columns at the end and names a column that has no name', () => {
    expect(read('email,,city,,,\na@example.com,x,Izmir,,,\n').headers).toEqual(['email', 'Column 2', 'city']);
  });

  it.each([
    ['nothing', '', /empty/],
    ['only empty rows', ';;\n\n;;\n', /empty/],
    ['only a header', 'email;name\n', /no customers/],
    ['a cell that never ends', 'email\n"a@example.com\n', /middle of a cell/],
    ['a web page called .xls', '<html><table><tr><td>a@example.com</td></tr></table></html>', /save it as CSV/],
    ['something that is not text', 'a\0b\0c', /not a list/],
  ])('says what is wrong with %s', (_what, text, message) => {
    expect(() => read(text)).toThrow(FileProblem);
    expect(() => read(text)).toThrow(message);
  });

  it('says how to turn an Excel file into a CSV file', () => {
    expect(() => parseCustomerFile('list.xlsx', new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2]))).toThrow(/save it as CSV/);
    expect(() => parseCustomerFile('list.xls', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1, 2]))).toThrow(/save it as CSV/);
  });

  it('takes 100,000 customers, and says how to split a longer list', () => {
    const long = (n: number) => `email\n${'a@example.com\n'.repeat(n)}`;
    expect(read(long(100_000)).rows).toHaveLength(100_000);
    expect(() => read(long(100_001))).toThrow('Split it into files of up to 100,000 rows.');
  });

  it('refuses a file that is too big before reading it', async () => {
    const file = new File(['x'], 'big.csv');
    Object.defineProperty(file, 'size', { value: 61 * 1024 * 1024 });
    await expect(readCustomerFile(file)).rejects.toThrow(/too big/);
  });
});

describe('answers and dates', () => {
  it('reads yes, "no yes" and a refusal, in Turkish and English, whatever the letters', () => {
    for (const v of ['evet', 'EVET', 'Yes', 'TRUE', '1', 'İzinli', 'ONAYLI', 'Subscribed', 'abone', '✓']) expect(readAnswer(v), v).toBe('granted');
    for (const v of ['hayır', 'HAYIR', 'No', '0', 'İzinsiz', 'not_subscribed', 'Onaysız', 'yok']) expect(readAnswer(v), v).toBe('not_given');
    for (const v of ['unsubscribed', 'İptal', 'RET', 'Abonelikten çıktı']) expect(readAnswer(v), v).toBe('revoked');
    for (const v of ['belki', '2', 'aktif', 'üye']) expect(readAnswer(v), v).toBeNull();
  });

  it('reads Turkish and ISO dates, and not a day that does not exist', () => {
    const march14 = new Date(2026, 2, 14);
    for (const v of ['14.03.2026', '14/3/2026', '14-03-26', '2026-03-14', '2026-03-14T10:20:00Z', '14.03.2026 18:45', '2026-03-14 09:00:00 +0300']) expect(readDay(v), v).toEqual(march14);
    expect(readDay('03/14/2026', true)).toEqual(march14);
    for (const v of ['31.02.2026', '14.13.2026', '2026-3', 'yesterday', '', '46000']) expect(readDay(v), v).toBeNull();
  });

  it('takes a column as month first only when a row proves it', () => {
    expect(isMonthFirst(['03/04/2026', '03/25/2026'])).toBe(true);
    expect(isMonthFirst(['03/04/2026'])).toBe(false);
    expect(isMonthFirst(['25/03/2026', '03/25/2026'])).toBe(false);
  });

  it('folds headers', () => {
    expect([fold('İzin Tarihi'), fold('E-posta İzni'), fold('AcceptsMarketing'), fold('SOYADI')]).toEqual(['izin tarihi', 'e posta izni', 'accepts marketing', 'soyadi']);
  });
});

describe('the first guess', () => {
  const guess = (header: string, row: string) => guessColumns(read(`${header}\n${row}\n`));
  it.each([
    ['a Turkish list', 'E-posta;Ad Soyad;E-posta izni;İzin tarihi;Şehir', 'a@example.com;Ayşe Kaya;evet;14.03.2026;İzmir', { email: '0', name: '1', yes: '2', when: '3' }],
    ['a store with names in two columns', 'Üye No;Adı;Soyadı;E-mail;Telefon;SMS İzni;E-Mail İzni;Kayıt Tarihi', '7;Ayşe;Kaya;a@example.com;0532;1;0;14.03.2026', { email: '3', name: '1+2', yes: '6', when: '' }],
    ['an English export', 'First Name,Last Name,Email,Accepts Email Marketing,Accepts SMS Marketing,Total Spent', 'Ayşe,Kaya,a@example.com,yes,no,10', { email: '2', name: '0+1', yes: '3', when: '' }],
    ['a newsletter tool', 'Email Address,Name,Status,Opt-in time', 'a@example.com,Ayşe Kaya,x,2026-03-14 10:00:00', { email: '0', name: '1', yes: '', when: '' }],
    ['a tool that writes "at" for a date', 'email,newsletter,newsletter_subscribed_at', 'a@example.com,yes,2026-03-14', { email: '0', name: '', yes: '1', when: '2' }],
    ['a column with a misleading name', 'mail,iletisim', 'evet,a@example.com', { email: '1', name: '', yes: '', when: '' }],
    ['a privacy notice, which is not a yes to emails', 'email,KVKK onayı', 'a@example.com,evet', { email: '0', name: '', yes: '', when: '' }],
    ['a list with nothing it knows', 'code,city', '7,Izmir', { email: '', name: '', yes: '', when: '' }],
  ])('%s', (_what, header, row, expected) => { expect(guess(header, row)).toEqual(expected); });

  it('matches by the values when there is no header', () => {
    expect(guessColumns(read('Ayşe,a@example.com\nMert,b@example.com\n'))).toMatchObject({ email: '1' });
  });

  it('does not take registration dates for the date of the yes', () => {
    expect(guess('email,izin,kayıt tarihi', 'a@example.com,evet,14.03.2026').when).toBe('');
  });
});

describe('the list that is sent', () => {
  const file = read('E-posta;Ad Soyad;İzin;Tarih;Gizli not\nA@example.com;Ayşe Nur Kaya;evet;14.03.2026;vip\n;;;;\nb@example.com;Mert;hayır;;\nc@example.com;"Acar; ""Onur""";belki;x;\nd@example.com;Ece Tekin;iptal;;\n');
  const columns = { email: '0', name: '1', yes: '2', when: '3' };

  it('has only the chosen columns, one line per row of the file', () => {
    const p = prepare(file, columns, { where: 'At checkout in our shop', day: '' });
    expect(lines(p.csv)).toEqual([
      'email,first_name,last_name,consent_email,consent_recorded_at,consent_evidence_ref',
      `A@example.com,Ayşe Nur,Kaya,granted,${new Date(2026, 2, 14).toISOString()},At checkout in our shop. File: musteriler.csv`,
      '',
      'b@example.com,Mert,,not_given,,',
      'c@example.com,"Acar;","""Onur""",,,',
      'd@example.com,Ece,Tekin,revoked,,At checkout in our shop. File: musteriler.csv',
    ]);
    expect(p).toMatchObject({ unclear: 1, unclearExamples: ['belki'], badDates: 0 });
    expect(p.csv).not.toMatch(/vip|Gizli|belki/);
  });

  it('without a yes column nobody has a yes, whatever else is filled in', () => {
    const p = prepare(file, { ...columns, yes: '', when: '' }, { where: 'On paper, in the shop', day: '2026-03-01' });
    expect(p.csv).not.toMatch(/granted|paper/);
  });

  it('one day and "everybody" are written into the evidence', () => {
    const p = prepare(file, { ...columns, yes: 'all', when: '' }, { where: 'On paper, in the shop', day: '2026-03-01' });
    expect(lines(p.csv)[3]).toBe(`b@example.com,Mert,,granted,${new Date(2026, 2, 1).toISOString()},"On paper, in the shop. File: musteriler.csv. Said for everybody in the file. The same day was given for everybody"`);
    expect(prepare(file, { ...columns, when: '' }, NONE).csv, 'no day: a yes without a date').toContain('A@example.com,Ayşe Nur,Kaya,granted,,');
  });

  it('counts a date that cannot be read, and leaves it out', () => {
    const p = prepare(read('email,izin,tarih\na@example.com,evet,soon\nb@example.com,evet,\n'), { email: '0', name: '', yes: '1', when: '2' }, NONE);
    expect(p.badDates).toBe(1);
    expect(lines(p.csv)[1]).toMatch(/^a@example.com,,,granted,,/);
  });

  it('a first name of two words stays a first name', () => {
    const f = read('Ad,Soyad,email\nAyşe Nur,Kaya,a@example.com\n');
    expect(lines(prepare(f, { email: '2', name: '0+1', yes: '', when: '' }, NONE).csv)[1]).toBe('a@example.com,Ayşe Nur,Kaya,,,');
    expect(lines(prepare(f, { email: '2', name: '0', yes: '', when: '' }, NONE).csv)[1]).toBe('a@example.com,Ayşe Nur,,,,');
  });

  it('gives back the row number of the spreadsheet when the file has no header', () => {
    const f = read('a@example.com\nbroken\n');
    const sent = lines(prepare(f, { email: '0', name: '', yes: '', when: '' }, NONE).csv);
    const at = sent.indexOf('broken,,,,,') + 1;
    expect(at).toBe(3);
    expect(lineInFile(f, at)).toBe(2);
    expect(lineInFile(file, 6)).toBe(6);
  });
});
