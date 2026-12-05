/**
 * End-to-end AI Email Studio verification (real LiteLLM/gateway, Supabase assets, local Postgres).
 *
 * Safety: refuses non-loopback ENGAGE_DATABASE_URL. Use the throwaway local DB only.
 *
 * Run (from server/):
 *   ENGAGE_DATABASE_URL='postgresql://messign_engage@127.0.0.1:5432/messign_email_studio_e2e' \
 *   npx tsx src/engage/email-studio/scripts/e2e-verify-studio.ts
 */
import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
loadDotenv({ path: resolve(__dirname, '../../../../.env') });

/** Prefer an explicit E2E URL; otherwise keep a pre-set loopback ENGAGE_DATABASE_URL. Never keep Railway. */
const LOCAL_E2E_URL =
  process.env.EMAIL_STUDIO_E2E_DATABASE_URL?.trim()
  || 'postgresql://messign_engage@127.0.0.1:5432/messign_email_studio_e2e';
process.env.ENGAGE_DATABASE_URL = LOCAL_E2E_URL;
delete process.env.MESSIGN_ALLOW_PRODUCTION_CREDENTIALS;

const ORG_ID = process.env.EMAIL_STUDIO_E2E_ORG_ID?.trim() || 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const USER_ID = process.env.EMAIL_STUDIO_E2E_USER_ID?.trim() || randomUUID();
const GMAIL_LIMIT = 102 * 1024;
const MIN_QA_SCORE = 85;

const GENERATION_PROMPT =
  'Design an ultra-luxury editorial launch email for a crimson patent-leather stiletto heel collection with dramatic studio photography, refined serif typography, and a VIP 20% early-access invitation.';

const REVISION_PROMPT =
  'Change the hero stiletto image to a moody dark-velvet spotlight studio shot and update the primary CTA button to brushed gold.';

function assertLoopbackEngageUrl(raw: string): void {
  let host = '';
  try {
    host = new URL(raw.replace(/^postgresql:/, 'http:')).hostname;
  } catch {
    throw new Error('ENGAGE_DATABASE_URL is not a valid Postgres URL.');
  }
  const loopback = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  if (!loopback) {
    throw new Error(
      `E2E refused ENGAGE_DATABASE_URL host "${host}". Only loopback (127.0.0.1/localhost) is allowed.`,
    );
  }
}

function fail(message: string): never {
  console.error(`[email-studio/e2e] FAIL: ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) fail(message);
}

async function main(): Promise<void> {
  const engageUrl = process.env.ENGAGE_DATABASE_URL?.trim();
  assert(engageUrl, 'ENGAGE_DATABASE_URL is required (loopback throwaway database).');
  assertLoopbackEngageUrl(engageUrl);

  // Import after env is validated so the engage pool binds to the local URL.
  const { closeEngagePool } = await import('../../../engage/db.js');
  const { AiEmailRepository } = await import('../aiEmailRepository.js');
  const { runEmailStudioPipeline } = await import('../agents/pipeline.orchestrator.js');
  const { executeSurgicalRevision } = await import('../agents/surgical-revision.agent.js');
  const { exportGenerationForCampaign } = await import('../bridges/campaign-export.bridge.js');

  const resumeProjectId = process.env.EMAIL_STUDIO_E2E_RESUME_PROJECT_ID?.trim();
  let projectId = '';
  let v1Version = 1;
  let v1Bytes = 0;
  let v1QaScore = 0;
  let v1AssetCount = 0;
  let baseBrief: Awaited<ReturnType<typeof runEmailStudioPipeline>>['brief'];
  let baseCopy: Awaited<ReturnType<typeof runEmailStudioPipeline>>['copy'];
  let baseAssets: Awaited<ReturnType<typeof runEmailStudioPipeline>>['assets'];
  let baseTsx = '';

  if (resumeProjectId) {
    console.log(`[email-studio/e2e] Resuming from project ${resumeProjectId} (skip generation)…`);
    const existing = await AiEmailRepository.getProjectWithVersions(ORG_ID, resumeProjectId);
    assert(existing, 'Resume project not found');
    const v1Row = existing.generations.find((g) => g.version_number === 1) ?? existing.generations[0];
    assert(v1Row?.creative_brief && v1Row.copy_deck && v1Row.tsx_source && v1Row.compiled_html, 'Resume generation incomplete');
    projectId = existing.project.id;
    v1Version = v1Row.version_number;
    v1Bytes = Buffer.byteLength(v1Row.compiled_html, 'utf8');
    v1QaScore = typeof (v1Row.qa_report as { score?: number } | null)?.score === 'number'
      ? (v1Row.qa_report as { score: number }).score
      : 0;
    v1AssetCount = Object.keys(v1Row.generated_assets ?? {}).length;
    baseBrief = v1Row.creative_brief;
    baseCopy = v1Row.copy_deck;
    baseAssets = v1Row.generated_assets ?? {};
    baseTsx = v1Row.tsx_source;
    assert(v1Bytes <= GMAIL_LIMIT, `Resumed v1 HTML ${v1Bytes} exceeds 102KB`);
    assert(v1QaScore >= MIN_QA_SCORE, `Resumed v1 QA score ${v1QaScore} below ${MIN_QA_SCORE}`);
  } else {
    console.log('[email-studio/e2e] Starting zero-touch generation…');
    console.log(`[email-studio/e2e] Organization: ${ORG_ID}`);

    const project = await AiEmailRepository.createProject(
      ORG_ID,
      USER_ID,
      'Crimson Stiletto Editorial Launch',
      {
        brandName: 'Maison Crimson',
        primaryColor: '#7A0C1A',
        secondaryColor: '#C8A97E',
        productDetails:
          'Crimson patent-leather stiletto heel collection. VIP early access with code VIP20 for 20% off.',
        offerDetails: 'VIP20 — 20% early access',
        targetAudience: 'Luxury fashion collectors and high-intent style editors',
        toneOfVoice: 'Editorial, refined, high-converting',
      },
    );
    projectId = project.id;

    const stages: string[] = [];
    const pipeline = await runEmailStudioPipeline(
      {
        organizationId: ORG_ID,
        projectId: project.id,
        userPrompt: GENERATION_PROMPT,
        brandContextRaw: {
          brandName: 'Maison Crimson',
          primaryColor: '#7A0C1A',
          secondaryColor: '#C8A97E',
          productDetails:
            'Crimson patent-leather stiletto heel collection. VIP early access with code VIP20 for 20% off.',
          offerDetails: 'VIP20 — 20% early access',
          targetAudience: 'Luxury fashion collectors and high-intent style editors',
          toneOfVoice: 'Editorial, refined, high-converting',
        },
        contextSource: 'manual',
        tenantId: ORG_ID,
      },
      (event) => {
        stages.push(event.stage);
        console.log(
          `[email-studio/e2e] stage=${event.stage} agent=${event.agentName} ${event.progressPercent}% — ${event.message}`,
        );
      },
    );

    assert(stages.includes('creative_director'), 'Creative Director stage missing');
    assert(stages.includes('parallel_copy_visual'), 'Copy/Visual stage missing');
    assert(stages.includes('code_architect'), 'Code Architect stage missing');
    assert(stages.includes('qa_critic'), 'QA Critic stage missing');
    assert(stages.includes('complete'), 'Pipeline did not complete');

    assert(pipeline.html.trim().length > 500, 'Compiled HTML is too short');
    assert(pipeline.byteSize <= GMAIL_LIMIT, `HTML ${pipeline.byteSize} bytes exceeds 102KB Gmail limit`);
    assert(/name=["']color-scheme["']/i.test(pipeline.html), 'Missing color-scheme meta');
    assert(/prefers-color-scheme:\s*dark/i.test(pipeline.html), 'Missing dark-mode media query');
    assert(pipeline.qa.passed, `QA failed: ${pipeline.qa.summary}`);
    if (pipeline.qa.score < MIN_QA_SCORE) {
      console.error('[email-studio/e2e] QA checks:', JSON.stringify(pipeline.qa.checks, null, 2));
    }
    assert(pipeline.qa.score >= MIN_QA_SCORE, `QA score ${pipeline.qa.score} is below ${MIN_QA_SCORE}`);

    const assetUrls = Object.values(pipeline.assets).map((asset) => asset.publicUrl);
    assert(assetUrls.length > 0, 'No Visual Director assets were produced');
    for (const url of assetUrls) {
      assert(/^https:\/\//i.test(url), `Asset URL is not https: ${url}`);
      assert(!url.startsWith('data:'), `Forbidden data URI asset: ${url}`);
      assert(pipeline.html.includes(url), `Compiled HTML missing asset URL: ${url}`);
    }

    const v1 = await AiEmailRepository.saveGenerationVersion({
      organizationId: ORG_ID,
      projectId: project.id,
      generationType: 'full',
      prompt: GENERATION_PROMPT,
      creativeBrief: pipeline.brief,
      copyDeck: pipeline.copy,
      generatedAssets: pipeline.assets,
      tsxSource: pipeline.code.tsxSource,
      compiledHtml: pipeline.html,
      plainText: pipeline.plainText,
      qaReport: pipeline.qa,
      metrics: {
        durationMs: 0,
        htmlByteSize: pipeline.byteSize,
        compileAttempts: pipeline.code.attempts,
        e2e: true,
      },
    });

    v1Version = v1.version_number;
    v1Bytes = pipeline.byteSize;
    v1QaScore = pipeline.qa.score;
    v1AssetCount = assetUrls.length;
    baseBrief = pipeline.brief;
    baseCopy = pipeline.copy;
    baseAssets = pipeline.assets;
    baseTsx = pipeline.code.tsxSource;

    console.log(
      `[email-studio/e2e] v1 saved — version=${v1.version_number} bytes=${pipeline.byteSize} qa=${pipeline.qa.score} assets=${assetUrls.length}`,
    );
  }

  console.log('[email-studio/e2e] Starting surgical revision…');
  const revision = await executeSurgicalRevision({
    organizationId: ORG_ID,
    projectId,
    tenantId: ORG_ID,
    revisionPrompt: REVISION_PROMPT,
    currentBrief: baseBrief!,
    currentCopyDeck: baseCopy!,
    currentAssets: baseAssets!,
    currentTsxSource: baseTsx,
  });

  assert(revision.compiledHtml.trim().length > 500, 'Revision HTML is too short');
  assert(revision.byteSize <= GMAIL_LIMIT, `Revision HTML ${revision.byteSize} bytes exceeds 102KB`);
  assert(revision.qa.passed, `Revision QA failed: ${revision.qa.summary}`);
  assert(revision.qa.score >= MIN_QA_SCORE, `Revision QA score ${revision.qa.score} is below ${MIN_QA_SCORE}`);
  assert(
    /gold|velvet|spotlight|dark/i.test(
      `${revision.plan.architectInstructions} ${JSON.stringify(revision.plan.updatedBrief)} ${revision.compiledHtml}`,
    ),
    'Revision output does not reflect brushed gold / dark-velvet intent',
  );

  const v2 = await AiEmailRepository.saveGenerationVersion({
    organizationId: ORG_ID,
    projectId,
    generationType: 'surgical_revision',
    parentVersion: v1Version,
    prompt: REVISION_PROMPT,
    creativeBrief: revision.creativeBrief,
    copyDeck: revision.copyDeck,
    generatedAssets: revision.generatedAssets,
    tsxSource: revision.tsxSource,
    compiledHtml: revision.compiledHtml,
    plainText: revision.plainText,
    qaReport: revision.qa,
    metrics: {
      durationMs: 0,
      htmlByteSize: revision.byteSize,
      compileAttempts: revision.compileAttempts,
      e2e: true,
    },
  });

  assert(v2.version_number === v1Version + 1, `Expected v2=${v1Version + 1}, got ${v2.version_number}`);
  console.log(
    `[email-studio/e2e] v2 saved — version=${v2.version_number} bytes=${revision.byteSize} qa=${revision.qa.score}`,
  );

  console.log('[email-studio/e2e] Exporting campaign bridge payload…');
  const exported = await exportGenerationForCampaign({
    organizationId: ORG_ID,
    projectId,
    versionNumber: v2.version_number,
  });

  assert(exported.generatorSource === 'ai-email-studio', 'generatorSource mismatch');
  assert(exported.subjectLine.trim().length >= 8, 'Export subjectLine missing');
  assert(exported.preheaderText.trim().length >= 8, 'Export preheaderText missing');
  assert(exported.htmlBody.includes('<'), 'Export htmlBody missing');
  assert(exported.plainTextBody.trim().length > 0, 'Export plainTextBody missing');
  assert(exported.versionNumber === v2.version_number, 'Export version mismatch');

  console.log('[email-studio/e2e] PASS');
  console.log(
    JSON.stringify(
      {
        projectId,
        v1: { version: v1Version, bytes: v1Bytes, qaScore: v1QaScore, assets: v1AssetCount },
        v2: { version: v2.version_number, bytes: revision.byteSize, qaScore: revision.qa.score },
        export: {
          subjectLine: exported.subjectLine,
          preheaderText: exported.preheaderText,
          generatorSource: exported.generatorSource,
          qaStatus: exported.qaStatus,
          htmlBytes: Buffer.byteLength(exported.htmlBody, 'utf8'),
        },
        localStudioUrl: 'http://127.0.0.1:3000/marketing/email-studio',
      },
      null,
      2,
    ),
  );

  await closeEngagePool().catch(() => undefined);
}

main().catch(async (err) => {
  console.error('[email-studio/e2e] FAIL:', err instanceof Error ? err.stack || err.message : err);
  try {
    const { closeEngagePool } = await import('../../../engage/db.js');
    await closeEngagePool();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
