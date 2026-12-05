/**
 * Compiles LLM-generated React Email TSX into email-safe inline HTML.
 * Runs in an isolated VM with a whitelist of `react` and `@react-email/components` only.
 */
import * as React from 'react';
import vm from 'node:vm';
import { transform } from 'esbuild';
import { render } from '@react-email/render';
import * as ReactEmailComponents from '@react-email/components';

export interface CompileEmailResult {
  success: boolean;
  html?: string;
  plainText?: string;
  byteSize?: number;
  warnings: string[];
  error?: string;
}

const GMAIL_CLIP_LIMIT_BYTES = 102 * 1024;

/**
 * Strips markdown fences if the LLM wrapped TSX in ```tsx ... ```.
 */
export function sanitizeTsxSource(rawSource: string): string {
  return rawSource
    .replace(/^```(?:tsx|typescript|jsx|javascript)?\s*\n?/i, '')
    .replace(/\n?```\s*$/i, '')
    .trim();
}

/**
 * Flags forbidden CSS/HTML constructs before compilation.
 */
export function runStaticDesignLint(tsxSource: string): string[] {
  const warnings: string[] = [];

  if (/display\s*:\s*['"`](flex|grid|inline-flex|inline-grid)/i.test(tsxSource)) {
    warnings.push('FORBIDDEN_CSS: display:flex or display:grid detected. Use <Row> and <Column> instead.');
  }
  if (/position\s*:\s*['"`](absolute|fixed)/i.test(tsxSource)) {
    warnings.push('FORBIDDEN_CSS: position:absolute/fixed is stripped by Gmail and Outlook.');
  }
  if (/<svg[\s>]/i.test(tsxSource)) {
    warnings.push('FORBIDDEN_TAG: <svg> is blocked by major webmail clients. Use hosted PNG assets.');
  }
  if (/data:image\/[a-zA-Z]+;base64,/i.test(tsxSource)) {
    warnings.push('FORBIDDEN_ASSET: Base64 inline images are blocked by Gmail. Use Supabase public URLs.');
  }

  return warnings;
}

function isReactComponent(value: unknown): value is React.ComponentType<Record<string, unknown>> {
  return typeof value === 'function';
}

/**
 * Compiles LLM-generated React Email TSX into production inline-CSS HTML.
 */
export async function compileReactEmailTsx(
  rawTsxSource: string,
  templateProps: Record<string, unknown> = {},
): Promise<CompileEmailResult> {
  const cleanTsx = sanitizeTsxSource(rawTsxSource);
  const lintWarnings = runStaticDesignLint(cleanTsx);

  const criticalViolations = lintWarnings.filter((warning) => warning.startsWith('FORBIDDEN_'));
  if (criticalViolations.length > 0) {
    return {
      success: false,
      warnings: lintWarnings,
      error: `Static Email Lint Failed:\n${criticalViolations.join('\n')}`,
    };
  }

  try {
    const transformed = await transform(cleanTsx, {
      loader: 'tsx',
      format: 'cjs',
      target: 'node20',
      jsx: 'transform',
      jsxFactory: 'React.createElement',
      jsxFragment: 'React.Fragment',
    });

    const sandboxExports: Record<string, unknown> = {};
    const sandboxModule = { exports: sandboxExports };

    const customRequire = (moduleName: string): unknown => {
      if (moduleName === 'react') return React;
      if (moduleName === '@react-email/components') return ReactEmailComponents;
      throw new Error(`Disallowed import in generated email template: "${moduleName}"`);
    };

    const context = vm.createContext({
      React,
      exports: sandboxExports,
      module: sandboxModule,
      require: customRequire,
      console: { log: () => undefined, warn: () => undefined, error: () => undefined },
    });

    const script = new vm.Script(transformed.code, { filename: 'GeneratedEmail.tsx' });
    script.runInContext(context, { timeout: 2500 });

    const exportedDefault = sandboxModule.exports.default;
    const EmailComponent = isReactComponent(exportedDefault)
      ? exportedDefault
      : Object.values(sandboxModule.exports).find(isReactComponent);

    if (!EmailComponent) {
      return {
        success: false,
        warnings: lintWarnings,
        error: 'Generated TSX must export a default React component function.',
      };
    }

    const element = React.createElement(EmailComponent, templateProps);
    const html = await render(element, { pretty: false });
    const plainText = await render(element, { plainText: true });
    const byteSize = Buffer.byteLength(html, 'utf8');

    if (byteSize > GMAIL_CLIP_LIMIT_BYTES) {
      lintWarnings.push(
        `SIZE_WARNING: Compiled HTML is ${(byteSize / 1024).toFixed(1)}KB, exceeding Gmail's 102KB clipping limit.`,
      );
    }

    return {
      success: true,
      html,
      plainText,
      byteSize,
      warnings: lintWarnings,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      success: false,
      warnings: lintWarnings,
      error: `TSX Compilation/Render Error: ${message}`,
    };
  }
}
