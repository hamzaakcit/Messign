import { describe, expect, it, vi } from 'vitest';
import { draftLucyMessages, lucyMessageRevision, lucyMessageTurn, reviseLucyMessage } from '../../engage/copy/lucyMessages.js';

const context = { brief: 'Yeni kitap koleksiyonunu düzenli okurlara duyur.', language: 'tr' as const };
const example = {
  kind: 'drafts', title: 'Yeni kitaplar',
  drafts: { email: { subject: 'Yeni kitaplar raflarda', body: 'Yeni koleksiyonu keşfedin.' }, sms: { body: 'Yeni kitaplar raflarda.' }, whatsapp: { body: 'Bir sonraki kitabınızı keşfedin.' } },
};

describe('Lucy Studio campaign messages', () => {
  it('accepts one focused question and expects all three drafts after the answer', async () => {
    const question = { kind: 'question', question: 'Hangi tür kitapları öne çıkaralım?' };
    const model = vi.fn().mockResolvedValueOnce(JSON.stringify(question)).mockResolvedValueOnce(JSON.stringify(example));
    await expect(draftLucyMessages(context, model)).resolves.toEqual(question);
    const answer = { ...context, clarification: { question: question.question, answer: 'Bilim kurgu.' } };
    await expect(draftLucyMessages(answer, model)).resolves.toEqual(example);
    expect(JSON.parse(model.mock.calls[1]![1])).toEqual(answer);
    await expect(draftLucyMessages(answer, vi.fn().mockResolvedValue(JSON.stringify(question)))).rejects.toMatchObject({ status: 502 });
  });

  it('screens decoded brief and revision fields before calling the model', async () => {
    const model = vi.fn();
    const input = lucyMessageTurn.parse({ ...context, brief: 'Müşteriyi ara: 0532\n123 45 67' });
    await expect(draftLucyMessages(input, model)).rejects.toMatchObject({ status: 422 });
    const revision = lucyMessageRevision.parse({
      context, channel: 'sms', draft: { body: 'Yeni kitaplar raflarda.' }, instruction: 'ayse@example.com ekle.',
    });
    await expect(reviseLucyMessage(revision, model)).rejects.toMatchObject({ status: 422 });
    expect(model).not.toHaveBeenCalled();
  });

  it('accepts only the chosen format in a revision and rejects identifiers in model copy', async () => {
    const smsRevision = lucyMessageRevision.parse({
      context, channel: 'sms', draft: example.drafts.sms, instruction: 'Biraz daha kısa yaz.',
    });
    const model = vi.fn().mockResolvedValueOnce('{"body":"Yeni kitaplar geldi."}').mockResolvedValueOnce(JSON.stringify(example));
    await expect(reviseLucyMessage(smsRevision, model)).resolves.toEqual({ body: 'Yeni kitaplar geldi.' });
    await expect(reviseLucyMessage(smsRevision, model)).rejects.toMatchObject({ status: 502 });
    const unsafe = { ...example, drafts: { ...example.drafts, whatsapp: { body: 'ayse@example.com' } } };
    await expect(draftLucyMessages(context, vi.fn().mockResolvedValue(JSON.stringify(unsafe)))).rejects.toMatchObject({ status: 502 });
  });
});
