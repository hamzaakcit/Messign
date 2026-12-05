import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../engage/email-studio/aiEmailRepository.js', () => ({
  AiEmailRepository: {
    createProject: vi.fn(),
  },
}));

vi.mock('../../../engage/email-studio/queue/emailStudioQueue.js', () => ({
  enqueueEmailStudioJob: vi.fn(),
}));

import {
  briefFromDurationSelection,
  coerceReelProfile,
  draftLucyStudioContent,
  draftLucyStudioTurn,
  lucyBriefSchema,
  lucyDraftSchema,
  lucyTurnSchema,
  normalizeLucyStudioReply,
  splitCinematicShots,
} from '../../../services/marketing/lucyStudio.js';
import { parseReelPackage } from '../../../services/marketing/workflows/reelStoryboard.js';
import { AiEmailRepository } from '../../../engage/email-studio/aiEmailRepository.js';
import { enqueueEmailStudioJob } from '../../../engage/email-studio/queue/emailStudioQueue.js';

const brief = {
  channel: 'reel' as const, title: 'Kılıç nerede?', goal: 'Kısa bir tarihi komedi',
  audience: 'Markayı takip eden genç yetişkinler', tone: 'Doğal ve komik', language: 'tr' as const,
  creative: 'Napolyon ve bir subay, bir sahra çadırında tek kadrajda.',
  shots: ['Napolyon arkadaşına güven verir.', 'Telefonuna bildirim gelir.', 'Kılıcını unuttuğunu fark eder.'],
};

describe('Lucy Studio', () => {
  it('asks for missing context and passes the conversation to the next turn', async () => {
    const call = vi.fn()
      .mockResolvedValueOnce('{"kind":"question","message":"Kime hitap edelim?"}')
      .mockResolvedValueOnce(JSON.stringify({ kind: 'brief', message: 'Tarihi komedi hazırlayalım.', brief }));
    const first = lucyTurnSchema.parse({ shop: 'messign', messages: [{ role: 'user', text: 'Bir Napolyon Reel’i yapalım.' }] });
    const question = await draftLucyStudioTurn(first, call);
    expect(question).toEqual({ kind: 'question', message: 'Kime hitap edelim?' });
    const next = lucyTurnSchema.parse({ ...first, messages: [
      ...first.messages, { role: 'assistant', text: question.message },
      { role: 'user', text: 'Markamızı takip eden genç yetişkinlere.' },
    ] });
    await expect(draftLucyStudioTurn(next, call)).resolves.toMatchObject({ kind: 'brief', brief: { language: 'tr', shots: brief.shots } });
    expect(JSON.parse(call.mock.calls[1]![0].userMessage).conversation).toEqual(next.messages);
  });

  it('blocks contact details before calling the model', async () => {
    const call = vi.fn();
    const input = lucyTurnSchema.parse({ shop: 'messign', messages: [{ role: 'user', text: 'A draft for a@example.com' }] });
    await expect(draftLucyStudioTurn(input, call)).rejects.toMatchObject({ status: 422 });
    expect(call).not.toHaveBeenCalled();
  });

  it('uses selected answer labels and the optional note in the next model turn', async () => {
    const interaction = { type: 'multiple', language: 'tr', options: ['Ürün tanıtımı', 'Mizah', 'Marka bilinirliği'] };
    const question = { kind: 'question', message: 'Reel hangi amaçlara hizmet etsin?', interaction };
    const call = vi.fn().mockResolvedValueOnce(JSON.stringify(question))
      .mockResolvedValueOnce(JSON.stringify({ kind: 'brief', message: 'Brief hazır.', brief }));
    const input = { shop: 'messign', messages: [{ role: 'user', text: 'Bir Reel oluşturalım.' }] };
    await expect(draftLucyStudioTurn(lucyTurnSchema.parse(input), call)).resolves.toEqual(question);
    await draftLucyStudioTurn(lucyTurnSchema.parse({ ...input, messages: [
      ...input.messages,
      { role: 'assistant', text: question.message, interaction },
      { role: 'user', text: 'Ürün ismi geçmesin.', selected: [1, 2] },
    ] }), call);
    expect(JSON.parse(call.mock.calls[1]![0].userMessage).conversation).toEqual([
      ...input.messages,
      { role: 'assistant', text: question.message },
      { role: 'user', text: 'Mizah\nMarka bilinirliği\n\nAdditional user context:\nÜrün ismi geçmesin.' },
    ]);
  });

  it('splits a pasted multi-beat cinematography block into verbatim shots', () => {
    const paste = [
      'Cinematic medium shot of Emperor Napoleon Bonaparte inside a lavishly decorated 19th-century military command tent at dusk. Warm candlelight.',
      'Close-up shot of Napoleon Bonaparte\'s white-gloved hand holding a modern sleek black smartphone with a Messign Engage notification.',
      'Extreme close-up on Emperor Napoleon Bonaparte\'s face illuminated by the cold blue glow of a smartphone screen from below.',
    ].join('\n\n');
    const shots = splitCinematicShots(paste);
    expect(shots).toHaveLength(3);
    expect(shots[0]).toContain('Cinematic medium shot');
    expect(shots[1]).toContain('Close-up shot');
    expect(shots[2]).toContain('Extreme close-up');
  });

  it('does not split “Cinematic medium shot” into a stub “Cinematic” beat', () => {
    const paste = [
      'Cinematic medium shot of Emperor Napoleon Bonaparte inside a lavishly decorated 19th-century military command tent at dusk. Warm candlelight and maps on the table, photorealistic.',
      'Close-up shot of Napoleon Bonaparte\'s white-gloved hand holding a modern sleek black smartphone with a Messign Engage notification about a sword.',
      'Extreme close-up on Emperor Napoleon Bonaparte\'s face illuminated by the cold blue glow of a smartphone screen from below with sweat on his brow.',
    ].join(' ');
    const shots = splitCinematicShots(paste);
    expect(shots.length).toBeGreaterThanOrEqual(3);
    expect(shots[0]).toMatch(/^Cinematic medium shot/);
    expect(shots.every((shot) => shot.length >= 40)).toBe(true);
    expect(shots).not.toContain('Cinematic');
  });

  it('assembles a brief when the cinematic paste is typed with the duration choice', async () => {
    const paste = [
      'Cinematic medium shot of Emperor Napoleon Bonaparte inside a lavishly decorated 19th-century military command tent at dusk. Warm candlelight.',
      'Close-up shot of Napoleon Bonaparte\'s white-gloved hand holding a modern sleek black smartphone with a Messign Engage notification.',
      'Extreme close-up on Emperor Napoleon Bonaparte\'s face illuminated by the cold blue glow of a smartphone screen from below.',
    ].join('\n\n');
    const interaction = {
      type: 'single' as const,
      language: 'tr' as const,
      options: ['Fast 6s', 'Studio 8s', 'Extended 15s', 'Extended 30s'],
    };
    const input = lucyTurnSchema.parse({
      shop: 'messign',
      channel: 'reel',
      messages: [
        { role: 'user', text: 'Reel yapalım' },
        { role: 'assistant', text: 'Reel süresi için tercih ettiğiniz uzunluğu seçin:', interaction },
        { role: 'user', text: paste, selected: [1] },
      ],
    });
    const call = vi.fn().mockRejectedValue(new Error('LLM must not run'));
    await expect(draftLucyStudioTurn(input, call)).resolves.toMatchObject({
      kind: 'brief',
      brief: { reelProfile: 'studio', channel: 'reel' },
    });
    expect(call).not.toHaveBeenCalled();
  });

  it('assembles a Reel brief from a cinematic paste when the user only picks Extended 15s', async () => {
    const paste = [
      'Cinematic medium shot of Emperor Napoleon Bonaparte inside a lavishly decorated 19th-century military command tent at dusk. Warm candlelight and flickering oil lamps.',
      'Close-up shot of Napoleon Bonaparte\'s white-gloved hand holding a modern sleek black smartphone. Messign Engage WhatsApp-style notification about a forgotten sword.',
      'Extreme close-up on Emperor Napoleon Bonaparte\'s face inside the dim candlelit war tent, illuminated by the cold blue glow of a smartphone.',
    ].join('\n\n');
    const interaction = {
      type: 'single' as const,
      language: 'tr' as const,
      options: ['Fast 6s', 'Studio 8s', 'Extended 15s', 'Extended 30s'],
    };
    const input = lucyTurnSchema.parse({
      shop: 'messign',
      channel: 'reel',
      messages: [
        { role: 'user', text: paste },
        { role: 'assistant', text: 'Reel süresi için tercih ettiğiniz uzunluğu seçin:', interaction },
        { role: 'user', text: '', selected: [2] },
      ],
    });
    const assembled = briefFromDurationSelection(input);
    expect(assembled).toMatchObject({
      kind: 'brief',
      brief: {
        channel: 'reel',
        reelProfile: 'extended_15',
        product: 'Messign Engage',
        withAudio: false,
      },
    });
    expect(assembled?.kind === 'brief' && assembled.brief.shots?.[0]).toContain('Cinematic medium shot');
    const call = vi.fn();
    await expect(draftLucyStudioTurn(input, call)).resolves.toMatchObject({
      kind: 'brief',
      brief: { reelProfile: 'extended_15', shots: expect.arrayContaining([expect.stringContaining('Napoleon')]) },
    });
    expect(call).not.toHaveBeenCalled();
  });

  it('maps duration labels and accepts messy briefs after a time choice', async () => {
    expect(coerceReelProfile('Studio 8s')).toBe('studio');
    expect(coerceReelProfile('extended_15 (15 saniye)')).toBe('extended_15');
    expect(coerceReelProfile('30 sn Kling')).toBe('extended_30');
    const messy = normalizeLucyStudioReply({
      kind: 'brief',
      message: 'Süre seçildi, brief hazır.',
      brief: {
        channel: 'reel',
        title: 'Napoleon',
        goal: 'Ürün hatırlatması',
        audience: 'KOBİ pazarlama ekipleri',
        tone: 'Mizahi',
        creative: 'Kısa',
        language: 'tr',
        format: 'reel',
        product: null,
        tagline: null,
        withAudio: 'true',
        reelProfile: 'Studio 8s',
        shots: ['Açılış', 'Bildirim', 'CTA Messign Engage'],
      },
    });
    expect(lucyBriefSchema.parse((messy as { brief: unknown }).brief)).toMatchObject({
      channel: 'reel',
      creative: 'Kısa Vertical marketing frame.',
      reelProfile: 'studio',
      withAudio: true,
      shots: ['Açılış', 'Bildirim', 'CTA Messign Engage'],
    });
    expect((messy as { brief: Record<string, unknown> }).brief.format).toBeUndefined();

    const interaction = {
      type: 'single' as const,
      language: 'tr' as const,
      options: ['Fast 6s', 'Studio 8s', 'Extended 15s', 'Extended 30s'],
    };
    const call = vi.fn().mockResolvedValue(JSON.stringify({
      kind: 'brief',
      message: '8 saniyelik Studio ile devam.',
      brief: {
        ...brief,
        format: 'reel',
        product: null,
        withAudio: 'evet',
        reelProfile: '8 saniye',
      },
    }));
    const input = lucyTurnSchema.parse({
      shop: 'messign',
      messages: [
        { role: 'user', text: 'Reel yapalım.' },
        { role: 'assistant', text: 'Süre?', interaction },
        { role: 'user', text: '', selected: [1] },
      ],
    });
    await expect(draftLucyStudioTurn(input, call)).resolves.toMatchObject({
      kind: 'brief',
      brief: { reelProfile: 'studio', withAudio: true, channel: 'reel' },
    });
    expect(JSON.parse(call.mock.calls[0]![0].userMessage).conversation.at(-1).text).toContain('reelProfile=studio');
  });

  it('greets and follows the opening menu without calling a model', async () => {
    const call = vi.fn();
    const menu = await draftLucyStudioTurn({ shop: 'messign', messages: [{ role: 'user', text: 'Merhaba' }] }, call);
    expect(menu).toMatchObject({ kind: 'question', interaction: { type: 'single', language: 'tr' } });
    if (menu.kind !== 'question') throw new Error('expected a question');
    const interaction = menu.interaction as { type: 'single'; language: 'tr'; options: string[] };
    // Studio makes posts, stories, Reels and email; it does not offer what it cannot do.
    expect(interaction.options).toHaveLength(4);
    const picked = await draftLucyStudioTurn({ shop: 'messign', messages: [
      { role: 'user', text: 'Merhaba' },
      { role: 'assistant', text: menu.message, interaction },
      { role: 'user', text: '', selected: [2] },
    ] }, call);
    expect(picked).toMatchObject({ kind: 'question', message: expect.stringContaining('Reel'), interaction: { type: 'text' } });
    const hinted = await draftLucyStudioTurn({ shop: 'messign', channel: 'email', messages: [{ role: 'user', text: 'hi' }] }, call);
    expect(hinted).toMatchObject({ kind: 'question', interaction: { type: 'text', language: 'en' } });
    expect(call).not.toHaveBeenCalled();
  });

  it('validates selections against the preceding question and falls back to text for invalid model options', async () => {
    const messages = [
      { role: 'user', text: 'Let’s make a post.' },
      { role: 'assistant', text: 'Which format?', interaction: { type: 'single', language: 'en', options: ['Post', 'Story'] } },
    ];
    const answer = (selected: number[]) => lucyTurnSchema.safeParse({ shop: 'messign', messages: [...messages, { role: 'user', text: '', selected }] });
    expect(answer([0]).success).toBe(true);
    for (const badSelection of [[0, 1], [0, 0], [2], []]) expect(answer(badSelection).success).toBe(false);
    const call = vi.fn().mockResolvedValue(JSON.stringify({
      kind: 'question', message: 'Which format?', interaction: { type: 'single', language: 'en', options: ['Post', 'post'] },
    }));
    const input = lucyTurnSchema.parse({ shop: 'messign', messages: messages.slice(0, 1) });
    await expect(draftLucyStudioTurn(input, call)).resolves.toEqual({ kind: 'question', message: 'Which format?' });
  });

  it('keeps long cinematic shot copy instead of clipping at 380 characters', () => {
    const opening =
      'Cinematic medium shot of Emperor Napoleon Bonaparte inside a lavishly decorated 19th-century military command tent at dusk. '
      + 'Warm candlelight and flickering oil lamps illuminate the space. Napoleon, wearing his iconic bicorne hat and detailed dark blue '
      + 'military uniform with gold epaulettes, leans over a large wooden table covered in parchment maps and brass compasses. '
      + 'He speaks with arrogant confidence and boasts to two uniformed generals standing beside him, gesturing dismissively with his hand '
      + 'as if victory is effortless. Historical drama cinematography, 35mm lens, shallow depth of field, rich textures, moody warm color grading.';
    expect(opening.length).toBeGreaterThan(380);
    expect(opening.length).toBeLessThanOrEqual(3000);
    const normalized = normalizeLucyStudioReply({
      kind: 'brief',
      message: 'Brief hazır.',
      brief: {
        ...brief,
        creative: opening,
        shots: [
          opening,
          'Close-up of a white-gloved hand holding a sleek black smartphone with a Messign Engage WhatsApp-style notification about a forgotten sword.',
          'Extreme close-up of Napoleon’s face lit by cold phone glow — smirk gone, wide-eyed shock.',
        ],
      },
    });
    const parsed = lucyBriefSchema.parse((normalized as { brief: unknown }).brief);
    expect(parsed.shots?.[0]).toBe(opening);
    expect(parsed.creative).toBe(opening);
  });

  it('persists the Reel draft in the existing cover and storyboard format', async () => {
    const call = vi.fn().mockResolvedValue('Savaşa hazır… gibi.');
    const { offer, draft } = await draftLucyStudioContent(
      { userId: 'actor', organizationId: 'org', role: 'employee' },
      lucyDraftSchema.parse({
        shop: 'messign', requestId: '6f4263be-c40f-4154-b898-91545909d777',
        brief: { ...brief, tagline: 'Messign Engage', withAudio: true, reelProfile: 'studio' },
      }),
      call,
    );
    expect(offer.user_brief).toContain('truth_id: messign:lucy');
    expect(draft.tags).toContain('ig_format:reel');
    expect(draft.image_prompt).toContain('frame 0 of the video');
    expect(draft.image_prompt).toContain(brief.shots[0]);
    expect(draft.image_prompt).toContain('Lighting, palette and set dressing only');
    expect(draft.image_prompt).not.toContain(brief.shots[2]);
    expect(parseReelPackage(draft.body!)).toMatchObject({
      caption: 'Savaşa hazır… gibi.',
      audioNote: 'Sesli render (Veo). Storyboard’daki konuşma metinleri korunur.',
      shots: [
        { shot: brief.shots[0], onScreen: '' },
        { shot: brief.shots[1], onScreen: '' },
        { shot: brief.shots[2], onScreen: 'Messign Engage' },
      ],
    });
  });

  it('hands an approved email brief to AI Email Studio (not Unlayer/VA2 flatten)', async () => {
    const projectId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
    vi.mocked(AiEmailRepository.createProject).mockResolvedValue({
      id: projectId,
      organization_id: '11111111-1111-1111-1111-111111111111',
      created_by: 'actor',
      title: 'Yeni sezon',
      brand_context: {},
      current_version: 0,
      latest_status: 'queued',
      last_error: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    vi.mocked(enqueueEmailStudioJob).mockResolvedValue('job-1');

    const call = vi.fn();
    const { draft } = await draftLucyStudioContent(
      { userId: 'actor', organizationId: '11111111-1111-1111-1111-111111111111', role: 'employee' },
      lucyDraftSchema.parse({
        shop: 'messign',
        requestId: '6f4263be-c40f-4154-b898-91545909d777',
        brief: { ...brief, channel: 'email', title: 'Yeni sezon' },
      }),
      call,
    );

    expect(call).not.toHaveBeenCalled();
    expect(AiEmailRepository.createProject).toHaveBeenCalled();
    expect(enqueueEmailStudioJob).toHaveBeenCalledWith(expect.objectContaining({
      jobType: 'full_generation',
      projectId,
      language: 'tr',
    }));
    expect(draft).toMatchObject({
      channel: 'email',
      title: 'Yeni sezon',
      body_design: {
        generatorSource: 'ai-email-studio',
        ai_email_project_id: projectId,
        language: 'tr',
      },
    });
    expect(draft.body).not.toMatch(/Section \w+: \{/);
    expect(draft.body).toContain('{{unsubscribe_url}}');
    expect(draft.body_design).not.toHaveProperty('va2_manifest');
  });

  it('assembles email designs when the model omits version and stringifies section order', async () => {
    const call = vi.fn().mockResolvedValue(`\`\`\`json
{"theme":"luxury","subject":"Crimson stilettos","sections":[{"type":"hero","order":"1","content":{"headline":"Crimson","ctaUrl":"#"}}]}
\`\`\``);
    const { draft } = await draftLucyStudioContent(
      { userId: 'actor', organizationId: 'org', role: 'employee' },
      lucyDraftSchema.parse({ shop: 'messign', requestId: '6f4263be-c40f-4154-b898-91545909d777', brief: { ...brief, channel: 'email', language: 'en' } }),
      call,
    );
    expect(draft.body_design).toMatchObject({
      va2_manifest: {
        version: '2.0',
        theme: 'luxury',
        subject: 'Crimson stilettos',
      },
    });
    expect(call).toHaveBeenCalledTimes(1);
  });

  it('falls back to a brief-based email design when the model returns unusable output twice', async () => {
    const call = vi.fn().mockResolvedValue('Sorry, I cannot help with that.');
    const { draft } = await draftLucyStudioContent(
      { userId: 'actor', organizationId: 'org', role: 'employee' },
      lucyDraftSchema.parse({
        shop: 'messign',
        requestId: '6f4263be-c40f-4154-b898-91545909d777',
        brief: { ...brief, channel: 'email', language: 'en', title: 'Crimson launch', goal: 'VIP early access' },
      }),
      call,
    );
    expect(call).toHaveBeenCalledTimes(2);
    expect(draft.body_design).toMatchObject({
      va2_manifest: {
        version: '2.0',
        subject: 'Crimson launch',
        metadata: { fallback: true },
      },
    });
  });

  it('strips HTML and invented emails from email section copy instead of failing', async () => {
    const call = vi.fn().mockResolvedValue(JSON.stringify({
      version: '2.0',
      theme: 'minimal',
      subject: 'Launch day',
      preheader: 'A clean preview line for the inbox.',
      sections: [{
        type: 'hero',
        order: 1,
        content: {
          headline: 'Launch <b>day</b>',
          body: 'Write to vip@example.com for help',
          ctaUrl: '#',
        },
      }],
    }));
    const { draft } = await draftLucyStudioContent(
      { userId: 'actor', organizationId: 'org', role: 'employee' },
      lucyDraftSchema.parse({ shop: 'messign', requestId: '6f4263be-c40f-4154-b898-91545909d777', brief: { ...brief, channel: 'email', language: 'en' } }),
      call,
    );
    const hero = (draft.body_design as { va2_manifest: { sections: Array<{ type: string; content: Record<string, string> }> } })
      .va2_manifest.sections.find((section) => section.type === 'hero');
    expect(hero?.content.headline).toBe('Launch day');
    expect(hero?.content.body).not.toMatch(/@/);
  });
});
