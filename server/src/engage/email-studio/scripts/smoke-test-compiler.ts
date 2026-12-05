/**
 * Smoke test: compile a luxury editorial React Email sample and assert Gmail-safe HTML.
 *
 * Run: npx tsx src/engage/email-studio/scripts/smoke-test-compiler.ts
 */
import { compileReactEmailTsx } from '../compiler/react-email.compiler.js';

const GMAIL_CLIP_LIMIT_BYTES = 102 * 1024;

const SAMPLE_TSX = `
import { Html, Head, Body, Container, Section, Text, Preview, Img, Button, Hr } from '@react-email/components';

export default function GeneratedEmail() {
  return (
    <Html>
      <Head>
        <meta name="color-scheme" content="light dark" />
        <meta name="supported-color-schemes" content="light dark" />
        <style>{\`
          @media (prefers-color-scheme: dark) {
            .dark-bg { background-color: #0C0A09 !important; }
            .dark-surface { background-color: #1C1917 !important; }
            .dark-text { color: #FAFAF9 !important; }
            .dark-muted { color: #D6D3D1 !important; }
            .dark-border { border-color: #44403C !important; }
          }
        \`}</style>
      </Head>
      <Preview>A quiet spring edit of linen, light, and considered craft.</Preview>
      <Body className="dark-bg" style={{ backgroundColor: '#F4F1EC', margin: 0, padding: '32px 0' }}>
        <Container className="dark-surface" style={{ maxWidth: '600px', margin: '0 auto', backgroundColor: '#FFFFFF', padding: '40px 36px' }}>
          <Section style={{ paddingBottom: '28px' }}>
            <Text className="dark-muted" style={{ fontSize: '11px', letterSpacing: '0.18em', textTransform: 'uppercase', color: '#78716C', margin: 0 }}>
              Maison Linen · Spring 2026
            </Text>
          </Section>
          <Section style={{ paddingBottom: '36px' }}>
            <Img
              src="https://placehold.co/600x340/png"
              width="528"
              alt="Folded stonewashed linen beside a ceramic cup in soft morning light"
              style={{ width: '100%', height: 'auto', display: 'block', borderRadius: '2px' }}
            />
          </Section>
          <Section style={{ paddingBottom: '28px' }}>
            <Text className="dark-text" style={{ fontFamily: "Georgia, 'Times New Roman', serif", fontSize: '34px', lineHeight: '1.15', color: '#1C1917', margin: '0 0 16px 0' }}>
              Quiet fabric. Clear light.
            </Text>
            <Text className="dark-muted" style={{ fontSize: '16px', lineHeight: '1.65', color: '#44403C', margin: 0 }}>
              An editorial open for the season: breathable linen, generous negative space, and one restrained early-access offer.
            </Text>
          </Section>
          <Section style={{ paddingBottom: '36px' }}>
            <Button
              href="{{campaign.primary_url}}"
              style={{ backgroundColor: '#1C1917', color: '#FFFFFF', padding: '16px 34px', fontSize: '13px', letterSpacing: '0.08em', textTransform: 'uppercase', textDecoration: 'none', borderRadius: '2px' }}
            >
              Shop the edit
            </Button>
          </Section>
          <Hr className="dark-border" style={{ borderColor: '#E7E5E4', margin: '0 0 24px 0' }} />
          <Section>
            <Text className="dark-muted" style={{ fontSize: '12px', lineHeight: '1.5', color: '#78716C', margin: 0 }}>
              You are receiving this because you opted in to Maison Linen updates.
              <a href="{{campaign.unsubscribe_url}}" style={{ color: '#78716C' }}>Unsubscribe</a>.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}
`;

async function main(): Promise<void> {
  console.log('[email-studio/smoke] Compiling luxury editorial sample…');
  const result = await compileReactEmailTsx(SAMPLE_TSX);

  if (!result.success || !result.html) {
    console.error('[email-studio/smoke] FAIL:', result.error || 'No HTML returned');
    for (const warning of result.warnings) console.error('  warning:', warning);
    process.exit(1);
  }

  const byteSize = result.byteSize ?? Buffer.byteLength(result.html, 'utf8');
  const hasColorScheme = /name=["']color-scheme["']/i.test(result.html);
  const hasDarkQuery = /prefers-color-scheme:\s*dark/i.test(result.html);

  console.log(`[email-studio/smoke] HTML bytes: ${byteSize} (${(byteSize / 1024).toFixed(1)} KB)`);
  console.log(`[email-studio/smoke] color-scheme meta: ${hasColorScheme ? 'yes' : 'no'}`);
  console.log(`[email-studio/smoke] dark media query: ${hasDarkQuery ? 'yes' : 'no'}`);
  console.log(`[email-studio/smoke] compiler warnings: ${result.warnings.length}`);

  if (byteSize > GMAIL_CLIP_LIMIT_BYTES) {
    console.error('[email-studio/smoke] FAIL: HTML exceeds 102KB Gmail clipping budget.');
    process.exit(1);
  }
  if (!hasColorScheme || !hasDarkQuery) {
    console.error('[email-studio/smoke] FAIL: Missing dark-mode meta or media query.');
    process.exit(1);
  }
  if (result.warnings.some((w) => w.startsWith('FORBIDDEN_'))) {
    console.error('[email-studio/smoke] FAIL: Forbidden CSS/HTML constructs detected.');
    process.exit(1);
  }

  console.log('[email-studio/smoke] PASS: sample compiled under 102KB with dark-mode safeguards.');
}

main().catch((err) => {
  console.error('[email-studio/smoke] FAIL:', err instanceof Error ? err.message : err);
  process.exit(1);
});
