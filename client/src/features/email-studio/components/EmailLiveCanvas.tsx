import React, { useMemo, useState } from 'react';
import { Monitor, Smartphone, Moon, Sun, Code2, Eye, Layers, CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';
import { useEmailStudioStore } from '../stores/useEmailStudioStore';
import type { EmailGenerationVersion } from '../hooks/useEmailStudioApi';

interface EmailLiveCanvasProps {
  generation: EmailGenerationVersion | null;
}

function injectDarkPreview(html: string): string {
  const darkOverrideScript = `
      <style>
        :root { color-scheme: dark !important; }
        body { background-color: #0d0d0f !important; color: #f4f4f5 !important; }
      </style>
    `;
  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${darkOverrideScript}</head>`);
  }
  return `<head>${darkOverrideScript}</head>${html}`;
}

export const EmailLiveCanvas: React.FC<EmailLiveCanvasProps> = ({ generation }) => {
  const [qaOpen, setQaOpen] = useState(false);
  const {
    viewportMode,
    setViewportMode,
    colorSchemeMode,
    setColorSchemeMode,
    inspectorTab,
    setInspectorTab,
    previewHtml,
    pipelineStatus,
  } = useEmailStudioStore();

  const liveHtml = generation?.compiled_html || (pipelineStatus.isRunning ? previewHtml : null) || '';

  const iframeSrcDoc = useMemo(() => {
    if (!liveHtml) return '';
    if (colorSchemeMode === 'light') return liveHtml;
    return injectDarkPreview(liveHtml);
  }, [liveHtml, colorSchemeMode]);

  const htmlByteSize = generation?.qa_report?.htmlByteSize ?? generation?.metrics?.htmlByteSize;
  const byteSizeKb = htmlByteSize ? (htmlByteSize / 1024).toFixed(1) : null;
  const isUnderGmailLimit = !htmlByteSize || htmlByteSize <= 102 * 1024;
  const qaScore = typeof generation?.qa_report?.score === 'number' ? generation.qa_report.score : null;
  const qaStatus = generation?.qa_report?.status
    ?? (generation?.qa_report?.passed === false ? 'failed' : generation?.qa_report?.passed ? 'passed' : null);
  const qaChecks = generation?.qa_report?.checks ?? [];

  if (!generation && !liveHtml) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-zinc-950/40 border border-zinc-800/80 rounded-2xl p-12 text-center">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-500/20 to-rose-500/20 border border-amber-500/30 flex items-center justify-center mb-5">
          <Layers className="w-7 h-7 text-amber-400" />
        </div>
        <h3 className="text-lg font-semibold text-zinc-100 mb-2">
          Bespoke AI Email Canvas Ready
        </h3>
        <p className="text-sm text-zinc-400 max-w-md leading-relaxed">
          Describe your campaign, product, or brand vision in a single prompt. Our multi-agent studio will art-direct, write, shoot custom studio photography, and compile production-grade email HTML.
        </p>
      </div>
    );
  }

  // Progressive preview while agents run (no persisted generation yet).
  if (!generation) {
    return (
      <div className="flex-1 flex flex-col bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl">
        <div className="px-4 py-3 bg-zinc-900/90 border-b border-zinc-800 text-xs text-amber-400 font-medium">
          Live pipeline preview
        </div>
        <iframe
          title="Email Studio live preview"
          sandbox=""
          srcDoc={iframeSrcDoc}
          className="flex-1 w-full min-h-[480px] bg-white"
        />
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-zinc-900/90 border-b border-zinc-800">
        {/* View Tabs */}
        <div className="flex items-center gap-1 bg-zinc-950 p-1 rounded-lg border border-zinc-800">
          <button
            type="button"
            onClick={() => setInspectorTab('canvas')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition ${
              inspectorTab === 'canvas'
                ? 'bg-zinc-800 text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Live Preview
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('brief')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition ${
              inspectorTab === 'brief'
                ? 'bg-zinc-800 text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Art Direction
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('tsx')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition ${
              inspectorTab === 'tsx'
                ? 'bg-zinc-800 text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            React Email TSX
          </button>
          <button
            type="button"
            onClick={() => setInspectorTab('html')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition ${
              inspectorTab === 'html'
                ? 'bg-zinc-800 text-white shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Compiled HTML
          </button>
        </div>

        {/* Viewport & Dark Mode Controls */}
        {inspectorTab === 'canvas' && (
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-zinc-950 p-1 rounded-lg border border-zinc-800">
              <button
                type="button"
                onClick={() => setViewportMode('desktop')}
                title="Desktop Preview (640px)"
                className={`p-1.5 rounded-md transition ${
                  viewportMode === 'desktop' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Monitor className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewportMode('mobile')}
                title="Mobile Preview (375px)"
                className={`p-1.5 rounded-md transition ${
                  viewportMode === 'mobile' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Smartphone className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center bg-zinc-950 p-1 rounded-lg border border-zinc-800">
              <button
                type="button"
                onClick={() => setColorSchemeMode('light')}
                title="Light Mode"
                className={`p-1.5 rounded-md transition ${
                  colorSchemeMode === 'light' ? 'bg-zinc-800 text-amber-300' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Sun className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setColorSchemeMode('dark')}
                title="Dark Mode Simulation"
                className={`p-1.5 rounded-md transition ${
                  colorSchemeMode === 'dark' ? 'bg-zinc-800 text-indigo-300' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Moon className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Health & Size Telemetry */}
        <div className="relative flex items-center gap-2 text-xs">
          {qaScore != null && (
            <button
              type="button"
              onClick={() => setQaOpen((open) => !open)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border transition ${
                qaStatus === 'failed'
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  : qaStatus === 'passed_with_warnings'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              }`}
              title="QA score and deliverability checks"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              QA {qaScore}/100
              {qaStatus ? ` · ${qaStatus.replace(/_/g, ' ')}` : ''}
            </button>
          )}
          {byteSizeKb && (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border ${
                isUnderGmailLimit
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              }`}
            >
              {isUnderGmailLimit ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              {byteSizeKb} KB / 102 KB
            </span>
          )}
          {qaOpen && qaChecks.length > 0 && (
            <div className="absolute right-0 top-full z-20 mt-2 w-[min(100vw-2rem,22rem)] rounded-xl border border-zinc-700 bg-zinc-950 p-3 shadow-2xl">
              <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Deliverability checks
              </div>
              <ul className="max-h-56 space-y-2 overflow-y-auto">
                {qaChecks.map((check, index) => (
                  <li key={`${check.code}-${index}`} className="text-[11px] leading-relaxed text-zinc-300">
                    <span
                      className={
                        check.severity === 'critical'
                          ? 'text-rose-300'
                          : check.severity === 'warning'
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                      }
                    >
                      [{check.severity}]
                    </span>{' '}
                    {check.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Inbox Subject & Preheader Strip */}
      {generation.copy_deck && (
        <div className="px-5 py-3 bg-zinc-900/50 border-b border-zinc-800/80 flex flex-col gap-1">
          <div className="flex items-center gap-2 text-xs">
            <span className="uppercase tracking-wider text-zinc-500 font-semibold w-20">Subject</span>
            <span className="text-zinc-100 font-medium">{generation.copy_deck.subjectLine}</span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="uppercase tracking-wider text-zinc-500 font-semibold w-20">Preheader</span>
            <span className="text-zinc-400">{generation.copy_deck.preheaderText}</span>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 overflow-auto bg-[#09090b] p-6 flex justify-center">
        {inspectorTab === 'canvas' && (
          <div
            className="transition-all duration-300 bg-white rounded-xl shadow-2xl overflow-hidden border border-zinc-800"
            style={{
              width: viewportMode === 'mobile' ? '375px' : '640px',
              minHeight: '780px',
            }}
          >
            <iframe
              title={`Email Preview v${generation.version_number}`}
              srcDoc={iframeSrcDoc}
              sandbox="allow-same-origin"
              className="w-full h-[820px] border-0"
            />
          </div>
        )}

        {inspectorTab === 'brief' && generation.creative_brief && (
          <div className="w-full max-w-3xl space-y-6 text-zinc-200">
            <div className="p-5 rounded-xl bg-zinc-900 border border-zinc-800">
              <div className="text-xs uppercase tracking-widest text-amber-400 font-semibold mb-1">
                Aesthetic Direction · {generation.creative_brief.aestheticDirection}
              </div>
              <h3 className="text-xl font-semibold text-white mb-2">
                {generation.creative_brief.campaignTitle}
              </h3>
              <p className="text-sm text-zinc-400 leading-relaxed">
                {generation.creative_brief.brandPersona}
              </p>
            </div>

            <div className="p-5 rounded-xl bg-zinc-900 border border-zinc-800">
              <h4 className="text-xs uppercase tracking-widest text-zinc-400 font-semibold mb-3">
                Signature Agency Design Moves
              </h4>
              <ul className="space-y-2 text-sm text-zinc-300">
                {generation.creative_brief.signatureDesignMoves?.map((move, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-amber-400 font-bold">•</span>
                    <span>{move}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs uppercase tracking-widest text-zinc-400 font-semibold">
                Architectural Section Blueprint
              </h4>
              {generation.creative_brief.sections?.map((sec) => (
                <div
                  key={sec.sectionId}
                  className="p-4 rounded-xl bg-zinc-900/70 border border-zinc-800 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-white">{sec.sectionId}</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 font-mono">
                      {sec.layoutType}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400">{sec.visualNotes}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {inspectorTab === 'tsx' && (
          <pre className="w-full max-w-4xl p-5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-emerald-300 font-mono overflow-x-auto whitespace-pre-wrap">
            {generation.tsx_source || '// No TSX source available'}
          </pre>
        )}

        {inspectorTab === 'html' && (
          <pre className="w-full max-w-4xl p-5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-sky-300 font-mono overflow-x-auto whitespace-pre-wrap">
            {generation.compiled_html || '<!-- No HTML compiled -->'}
          </pre>
        )}
      </div>
    </div>
  );
};
