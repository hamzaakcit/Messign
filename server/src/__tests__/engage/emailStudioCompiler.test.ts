import { describe, expect, it } from 'vitest';
import {
  compileReactEmailTsx,
  sanitizeTsxSource,
} from '../../engage/email-studio/compiler/index.js';

const validTemplate = `
import { Html, Head, Body, Container, Text, Preview } from '@react-email/components';

export default function GeneratedEmail() {
  return (
    <Html>
      <Head />
      <Preview>Quiet spring edit</Preview>
      <Body style={{ backgroundColor: '#F4F1EC', margin: 0 }}>
        <Container style={{ maxWidth: '600px', margin: '0 auto', backgroundColor: '#FFFFFF', padding: '36px 32px' }}>
          <Text style={{ fontSize: '34px', lineHeight: '1.12', letterSpacing: '-0.025em', color: '#1C1917', margin: 0 }}>
            Quiet fabric. Clear light.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
`;

describe('Email Studio React Email compiler', () => {
  it('strips markdown fences from LLM output', () => {
    expect(sanitizeTsxSource('```tsx\nconst x = 1;\n```')).toBe('const x = 1;');
  });

  it('rejects flex layouts before compilation', async () => {
    const result = await compileReactEmailTsx(`
      export default function Bad() {
        return <div style={{ display: 'flex' }}>x</div>;
      }
    `);
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/Static Email Lint Failed/);
    expect(result.warnings.some((warning) => warning.includes('FORBIDDEN_CSS'))).toBe(true);
  });

  it('rejects base64 image assets', async () => {
    const result = await compileReactEmailTsx(`
      export default function Bad() {
        return <img src="data:image/png;base64,AAAA" alt="x" />;
      }
    `);
    expect(result.success).toBe(false);
    expect(result.warnings.some((warning) => warning.includes('FORBIDDEN_ASSET'))).toBe(true);
  });

  it('compiles a valid React Email template to HTML under the Gmail limit', async () => {
    const result = await compileReactEmailTsx(validTemplate);
    expect(result.success).toBe(true);
    expect(result.error).toBeUndefined();
    expect(result.html).toContain('Quiet fabric. Clear light.');
    expect(result.plainText).toMatch(/Quiet fabric/);
    expect(result.byteSize).toBeGreaterThan(100);
    expect(result.byteSize!).toBeLessThan(102 * 1024);
  }, 15_000);
});
