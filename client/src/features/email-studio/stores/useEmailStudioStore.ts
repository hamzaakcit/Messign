import { create } from 'zustand';

export type ViewportMode = 'desktop' | 'mobile';
export type ColorSchemeMode = 'light' | 'dark';
export type InspectorTab = 'canvas' | 'brief' | 'tsx' | 'html';

export interface LivePipelineStatus {
  isRunning: boolean;
  stage:
    | 'idle'
    | 'queued'
    | 'creative_director'
    | 'copy_and_visuals'
    | 'code_architect'
    | 'qa_critic'
    | 'completed'
    | 'failed';
  agentName: string;
  progressPercent: number;
  message: string;
  error?: string;
}

export interface BrandContextDraft {
  brandName: string;
  logoUrl: string;
  primaryColor: string;
  secondaryColor: string;
  productDetails: string;
  offerDetails: string;
  targetAudience: string;
  toneOfVoice: string;
}

interface EmailStudioState {
  activeProjectId: string | null;
  selectedVersionNumber: number | null;
  viewportMode: ViewportMode;
  colorSchemeMode: ColorSchemeMode;
  inspectorTab: InspectorTab;
  selectedSectionId: string | null;
  promptInput: string;
  revisionInput: string;
  isContextDrawerOpen: boolean;
  brandContext: BrandContextDraft;
  pipelineStatus: LivePipelineStatus;
  /** Progressive HTML from socket while a job is running (before DB versions exist). */
  previewHtml: string | null;
  language: 'en' | 'tr';

  // Actions
  setActiveProject: (projectId: string | null) => void;
  setSelectedVersion: (versionNumber: number | null) => void;
  setViewportMode: (mode: ViewportMode) => void;
  setColorSchemeMode: (mode: ColorSchemeMode) => void;
  setInspectorTab: (tab: InspectorTab) => void;
  setSelectedSectionId: (sectionId: string | null) => void;
  setPromptInput: (val: string) => void;
  setRevisionInput: (val: string) => void;
  toggleContextDrawer: (open?: boolean) => void;
  updateBrandContext: (patch: Partial<BrandContextDraft>) => void;
  updatePipelineStatus: (patch: Partial<LivePipelineStatus>) => void;
  resetPipelineStatus: () => void;
  setPreviewHtml: (html: string | null) => void;
  setLanguage: (language: 'en' | 'tr') => void;
}

const INITIAL_BRAND_CONTEXT: BrandContextDraft = {
  brandName: '',
  logoUrl: '',
  primaryColor: '#111111',
  secondaryColor: '#C8A97E',
  productDetails: '',
  offerDetails: '',
  targetAudience: '',
  toneOfVoice: 'Editorial, refined, high-converting',
};

const INITIAL_PIPELINE_STATUS: LivePipelineStatus = {
  isRunning: false,
  stage: 'idle',
  agentName: '',
  progressPercent: 0,
  message: '',
};

export const useEmailStudioStore = create<EmailStudioState>((set) => ({
  activeProjectId: null,
  selectedVersionNumber: null,
  viewportMode: 'desktop',
  colorSchemeMode: 'light',
  inspectorTab: 'canvas',
  selectedSectionId: null,
  promptInput: '',
  revisionInput: '',
  isContextDrawerOpen: false,
  brandContext: INITIAL_BRAND_CONTEXT,
  pipelineStatus: INITIAL_PIPELINE_STATUS,
  previewHtml: null,
  language: 'en',

  setActiveProject: (projectId) =>
    set({
      activeProjectId: projectId,
      selectedVersionNumber: null,
      selectedSectionId: null,
      inspectorTab: 'canvas',
      pipelineStatus: INITIAL_PIPELINE_STATUS,
      previewHtml: null,
    }),
  setSelectedVersion: (versionNumber) => set({ selectedVersionNumber: versionNumber }),
  setViewportMode: (viewportMode) => set({ viewportMode }),
  setColorSchemeMode: (colorSchemeMode) => set({ colorSchemeMode }),
  setInspectorTab: (inspectorTab) => set({ inspectorTab }),
  setSelectedSectionId: (selectedSectionId) => set({ selectedSectionId }),
  setPromptInput: (promptInput) => set({ promptInput }),
  setRevisionInput: (revisionInput) => set({ revisionInput }),
  toggleContextDrawer: (open) =>
    set((s) => ({ isContextDrawerOpen: open !== undefined ? open : !s.isContextDrawerOpen })),
  updateBrandContext: (patch) =>
    set((s) => ({ brandContext: { ...s.brandContext, ...patch } })),
  updatePipelineStatus: (patch) =>
    set((s) => ({ pipelineStatus: { ...s.pipelineStatus, ...patch } })),
  resetPipelineStatus: () => set({ pipelineStatus: INITIAL_PIPELINE_STATUS, previewHtml: null }),
  setPreviewHtml: (previewHtml) => set({ previewHtml }),
  setLanguage: (language) => set({ language }),
}));
