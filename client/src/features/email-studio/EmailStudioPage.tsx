import React from 'react';
import type { Socket } from 'socket.io-client';
import {
  Sparkles,
  SlidersHorizontal,
  Send,
  Copy,
  Check,
  History,
  Wand2,
  Loader2,
  Plus,
} from 'lucide-react';
import { toast } from 'sonner';
import { getSocket } from '@/lib/socket';
import { useEmailStudioStore } from './stores/useEmailStudioStore';
import {
  useEmailStudioProjects,
  useEmailStudioProjectDetail,
  useGenerateEmailMutation,
  useReviseEmailMutation,
  useExportToCampaignMutation,
  useEmailStudioSocketSync,
  type CampaignExportResponse,
} from './hooks/useEmailStudioApi';
import { EmailLiveCanvas } from './components/EmailLiveCanvas';

interface EmailStudioPageProps {
  /** Existing Socket.io client (from `getSocket` / `connectSocket`). Defaults to the app singleton. */
  socket?: Socket | null;
  onExportHtmlToCampaign?: (payload: CampaignExportResponse) => void;
  /** Primary export CTA label (Lucy draft vs campaign vs templates). */
  exportLabel?: string;
  /** Emails can be opened and copied, but not created, changed or published (the server refuses it, too). */
  readOnly?: boolean;
  /** Why it is read-only, when it is not engage's admin rule. */
  readOnlyMessage?: string;
}

export const EmailStudioPage: React.FC<EmailStudioPageProps> = ({
  socket = null,
  onExportHtmlToCampaign,
  exportLabel = 'Use in Campaign',
  readOnly = false,
  readOnlyMessage = 'Only an admin can create, change or publish emails. You can open the designs below and look at every version.',
}) => {
  const liveSocket = socket ?? getSocket();
  const [copiedHtml, setCopiedHtml] = React.useState(false);

  const {
    activeProjectId,
    setActiveProject,
    selectedVersionNumber,
    setSelectedVersion,
    selectedSectionId,
    setSelectedSectionId,
    promptInput,
    setPromptInput,
    revisionInput,
    setRevisionInput,
    isContextDrawerOpen,
    toggleContextDrawer,
    brandContext,
    updateBrandContext,
    pipelineStatus,
    language,
    setLanguage,
    resetPipelineStatus,
  } = useEmailStudioStore();

  useEmailStudioSocketSync(liveSocket, activeProjectId);

  const { data: projectsData } = useEmailStudioProjects();
  const { data: projectDetail } = useEmailStudioProjectDetail(activeProjectId);
  const generateMutation = useGenerateEmailMutation();
  const reviseMutation = useReviseEmailMutation();
  const exportMutation = useExportToCampaignMutation();

  const generations = projectDetail?.generations || [];
  const activeGeneration =
    generations.find((g) => g.version_number === selectedVersionNumber) || generations[0] || null;

  const handleGenerateNew = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!promptInput.trim() || pipelineStatus.isRunning) return;
    generateMutation.mutate({
      prompt: promptInput.trim(),
      brandContext,
      language,
    });
  };

  const handleSurgicalRevise = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!activeProjectId || !revisionInput.trim() || pipelineStatus.isRunning) return;
    reviseMutation.mutate({
      projectId: activeProjectId,
      prompt: revisionInput.trim(),
      parentVersion: activeGeneration?.version_number,
      targetSectionId: selectedSectionId || undefined,
      language,
    });
  };

  const handleCopyHtml = async (): Promise<void> => {
    if (!activeGeneration?.compiled_html) return;
    await navigator.clipboard.writeText(activeGeneration.compiled_html);
    setCopiedHtml(true);
    setTimeout(() => setCopiedHtml(false), 2000);
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 flex flex-col lg:flex-row gap-5 p-5">
      {/* LEFT SIDEBAR: Prompt Command Center & Agent Telemetry */}
      <aside className="w-full lg:w-[400px] xl:w-[430px] flex-shrink-0 flex flex-col gap-4">
        {/* Studio Header */}
        <div className="p-5 rounded-2xl bg-zinc-900/90 border border-zinc-800 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 text-amber-400 text-xs font-semibold uppercase tracking-widest">
              <Sparkles className="w-3.5 h-3.5" />
              Message Engage Studio
            </div>
            <h1 className="text-lg font-semibold text-white mt-0.5">
              Zero-Touch AI Email Architect
            </h1>
          </div>
          {!readOnly && <button
            type="button"
            onClick={() => {
              setActiveProject(null);
              setPromptInput('');
              resetPipelineStatus();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            New
          </button>}
        </div>

        {readOnly && (
          <p className="p-5 rounded-2xl bg-zinc-900/90 border border-zinc-800 text-sm leading-relaxed text-zinc-300" data-testid="email-studio-read-only">
            {readOnlyMessage}
          </p>
        )}

        {/* Single-Prompt Creation Form */}
        {!readOnly && <form
          onSubmit={handleGenerateNew}
          className="p-5 rounded-2xl bg-zinc-900/90 border border-zinc-800 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Creative Direction Prompt
            </label>
            <div className="flex items-center gap-2">
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value === 'tr' ? 'tr' : 'en')}
                className="rounded-lg bg-zinc-950 border border-zinc-800 px-2 py-1 text-[11px] text-zinc-300"
                aria-label="Copy language"
              >
                <option value="en">EN</option>
                <option value="tr">TR</option>
              </select>
              <button
                type="button"
                onClick={() => toggleContextDrawer()}
                className="inline-flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-300 transition"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {isContextDrawerOpen ? 'Hide Brand Data' : 'Brand & Product Context'}
              </button>
            </div>
          </div>

          <textarea
            rows={5}
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            placeholder='e.g., "Design an ultra-luxury editorial launch email for our new crimson patent-leather stiletto heel collection. Include dramatic studio photography, VIP 20% early-access code, and refined serif typography."'
            className="w-full rounded-xl bg-zinc-950 border border-zinc-800 focus:border-amber-500/60 focus:outline-none p-3.5 text-sm text-zinc-100 placeholder:text-zinc-600 leading-relaxed resize-none"
          />

          {/* Optional Manual Context Drawer (Replaces API feeds when testing manually) */}
          {isContextDrawerOpen && (
            <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800/90 space-y-3 text-xs">
              <p className="text-zinc-500 leading-relaxed">
                Optional: Supply manual brand or product details. Leave blank to let AI invent the entire brand identity and studio photography autonomously.
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  placeholder="Brand Name"
                  value={brandContext.brandName}
                  onChange={(e) => updateBrandContext({ brandName: e.target.value })}
                  className="rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-2 text-zinc-200"
                />
                <input
                  type="text"
                  placeholder="Primary Hex (#111111)"
                  value={brandContext.primaryColor}
                  onChange={(e) => updateBrandContext({ primaryColor: e.target.value })}
                  className="rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-2 text-zinc-200 font-mono"
                />
              </div>
              <input
                type="text"
                placeholder="Logo URL (optional)"
                value={brandContext.logoUrl}
                onChange={(e) => updateBrandContext({ logoUrl: e.target.value })}
                className="w-full rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-2 text-zinc-200"
              />
              <textarea
                rows={2}
                placeholder="Product specs, pricing, materials, or SKU highlights..."
                value={brandContext.productDetails}
                onChange={(e) => updateBrandContext({ productDetails: e.target.value })}
                className="w-full rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-2 text-zinc-200 resize-none"
              />
              <input
                type="text"
                placeholder="Offer / Promo Code (e.g., VIP20 for 20% off)"
                value={brandContext.offerDetails}
                onChange={(e) => updateBrandContext({ offerDetails: e.target.value })}
                className="w-full rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-2 text-zinc-200"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={!promptInput.trim() || pipelineStatus.isRunning}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-40 text-zinc-950 font-semibold text-sm flex items-center justify-center gap-2 transition shadow-lg shadow-amber-500/10"
          >
            {pipelineStatus.isRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Crafting Bespoke Email...
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" />
                Generate Agency-Grade Email
              </>
            )}
          </button>
        </form>}

        {/* Live Multi-Agent Pipeline Progress Card */}
        {(pipelineStatus.isRunning || pipelineStatus.stage === 'failed') && (
          <div className="p-4 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-amber-400">{pipelineStatus.agentName}</span>
              <span className="font-mono text-zinc-400">{pipelineStatus.progressPercent}%</span>
            </div>
            <div className="w-full h-1.5 bg-zinc-950 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${
                  pipelineStatus.stage === 'failed' ? 'bg-rose-500' : 'bg-amber-400'
                }`}
                style={{ width: `${pipelineStatus.progressPercent}%` }}
              />
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed">{pipelineStatus.message}</p>
          </div>
        )}

        {/* Recent Studio Campaigns */}
        <div className="flex-1 p-4 rounded-2xl bg-zinc-900/60 border border-zinc-800/80 overflow-y-auto max-h-[300px]">
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">
            Recent Studio Designs
          </div>
          <div className="space-y-1.5">
            {projectsData?.projects?.map((proj) => (
              <button
                key={proj.id}
                type="button"
                onClick={() => setActiveProject(proj.id)}
                className={`w-full text-left px-3 py-2.5 rounded-xl text-xs transition flex items-center justify-between ${
                  activeProjectId === proj.id
                    ? 'bg-zinc-800 text-white border border-zinc-700'
                    : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
                }`}
              >
                <span className="truncate pr-2 font-medium">{proj.title}</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-950 text-zinc-400">
                  v{proj.current_version}
                </span>
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* RIGHT WORKSPACE: Version Bar + Live Canvas + Surgical AI Revision Bar */}
      <main className="flex-1 flex flex-col gap-4 min-w-0">
        {/* Top Action & Version Time-Travel Bar */}
        {activeGeneration && (
          <div className="px-4 py-3 rounded-2xl bg-zinc-900/90 border border-zinc-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-zinc-400" />
              <span className="text-xs text-zinc-400 font-medium">Versions:</span>
              <div className="flex items-center gap-1">
                {generations.map((gen) => (
                  <button
                    key={gen.id}
                    type="button"
                    onClick={() => setSelectedVersion(gen.version_number)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono transition ${
                      activeGeneration.version_number === gen.version_number
                        ? 'bg-amber-500 text-zinc-950 font-bold'
                        : 'bg-zinc-950 text-zinc-400 hover:text-white border border-zinc-800'
                    }`}
                  >
                    v{gen.version_number}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void handleCopyHtml();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-100 transition"
              >
                {copiedHtml ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedHtml ? 'HTML Copied' : 'Copy Production HTML'}
              </button>

              {!readOnly && onExportHtmlToCampaign && activeProjectId && activeGeneration.compiled_html && (
                <button
                  type="button"
                  disabled={exportMutation.isPending}
                  onClick={() => {
                    exportMutation.mutate(
                      {
                        projectId: activeProjectId,
                        versionNumber: activeGeneration.version_number,
                      },
                      {
                        onSuccess: (payload) => onExportHtmlToCampaign(payload),
                        onError: (err) => {
                          toast.error(err instanceof Error ? err.message : 'Export failed.');
                        },
                      },
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-zinc-950 text-xs font-semibold transition"
                >
                  {exportMutation.isPending ? 'Exporting…' : exportLabel}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Sandboxed Live Preview / Art Direction / TSX / HTML Canvas */}
        <EmailLiveCanvas generation={activeGeneration} />

        {/* Simple AI revision bar */}
        {!readOnly && activeGeneration && (
          <div className="p-3.5 rounded-2xl bg-zinc-900 border border-zinc-800 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {(language === 'tr'
                ? [
                  { label: 'Başlığı güçlendir', prompt: 'Konu satırını ve hero başlığını daha net ve çekici yap, geri kalanı koru.' },
                  { label: 'Daha sade yap', prompt: 'Metni kısalt, daha sade ve okunabilir hale getir, düzeni bozma.' },
                  { label: 'CTA büyüt', prompt: 'Ana CTA düğmesini daha belirgin ve büyük yap, metni net tut.' },
                  { label: 'Daha sıcak ton', prompt: 'Tonu daha sıcak ve samimi yap, abartılı satış dilinden kaçın.' },
                ]
                : [
                  { label: 'Stronger headline', prompt: 'Strengthen the subject line and hero headline; keep the rest intact.' },
                  { label: 'Make it simpler', prompt: 'Shorten the copy and make it clearer without changing the layout.' },
                  { label: 'Bigger CTA', prompt: 'Make the primary CTA button larger and more obvious; keep wording clear.' },
                  { label: 'Warmer tone', prompt: 'Warm the tone; avoid hard-sell language while keeping the offer clear.' },
                ]
              ).map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={pipelineStatus.isRunning}
                  onClick={() => setRevisionInput(chip.prompt)}
                  className="rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-[11px] text-zinc-300 hover:border-amber-500/50 hover:text-amber-200 disabled:opacity-40"
                >
                  {chip.label}
                </button>
              ))}
            </div>
            <form
              onSubmit={handleSurgicalRevise}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
            >
              <select
                value={selectedSectionId || ''}
                onChange={(e) => setSelectedSectionId(e.target.value || null)}
                className="rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2.5 text-xs text-zinc-300 focus:outline-none focus:border-amber-500/60"
                aria-label={language === 'tr' ? 'Hedef bölüm' : 'Target section'}
              >
                <option value="">{language === 'tr' ? 'Tüm e-posta' : 'Entire email'}</option>
                {activeGeneration.creative_brief?.sections?.map((sec) => (
                  <option key={sec.sectionId} value={sec.sectionId}>
                    {sec.layoutType}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={revisionInput}
                onChange={(e) => setRevisionInput(e.target.value)}
                placeholder={
                  language === 'tr'
                    ? 'Ne değişsin? Örn. butonu kırmızı yap'
                    : 'What should change? e.g. make the button red'
                }
                className="flex-1 rounded-xl bg-zinc-950 border border-zinc-800 px-4 py-2.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/60"
              />

              <button
                type="submit"
                disabled={revisionInput.trim().length < 12 || pipelineStatus.isRunning}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-100 hover:bg-white disabled:opacity-40 text-zinc-950 text-xs font-semibold transition"
              >
                <Send className="w-3.5 h-3.5" />
                {language === 'tr' ? 'Uygula' : 'Apply'}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
};
