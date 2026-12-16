import React, { useState, useEffect, useMemo } from 'react';
import { 
  Sparkles, 
  X, 
  Bookmark, 
  Plus, 
  Trash2, 
  Check, 
  Play, 
  Copy, 
  Layers, 
  Palette, 
  Tv, 
  Music, 
  Clock, 
  Sliders, 
  Cloud, 
  CloudOff, 
  Loader2, 
  Info,
  CheckCircle2,
  FolderHeart,
  Wand2,
  ShieldCheck,
  ChevronRight
} from 'lucide-react';
import type { ProjectState, LookPreset, TitleCard } from '../../types/project';
import type { ProjectTemplate, TemplateStructure } from '../../types/template';
import { PREBUILT_TEMPLATES, getUserTemplates, saveUserTemplate, deleteUserTemplate } from '../../lib/firebase/templateApi';
import { useAuth } from '../../lib/firebase/AuthContext';
import { useStudioToast } from '../common/ToastContext';

interface TemplateGalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectState;
  onApplyTemplate: (
    template: ProjectTemplate, 
    options: { applySettingsOnly: boolean; generateChapters: boolean; applyTitleCards: boolean }
  ) => void;
}

export function TemplateGalleryModal({
  isOpen,
  onClose,
  project,
  onApplyTemplate
}: TemplateGalleryModalProps) {
  const { user, login } = useAuth();
  const toast = useStudioToast();

  const [activeTab, setActiveTab] = useState<'prebuilt' | 'custom' | 'save_new'>('prebuilt');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [customTemplates, setCustomTemplates] = useState<ProjectTemplate[]>([]);
  const [isLoadingCustom, setIsLoadingCustom] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [selectedTemplate, setSelectedTemplate] = useState<ProjectTemplate | null>(PREBUILT_TEMPLATES[0]);

  // Apply options state
  const [applySettingsOnly, setApplySettingsOnly] = useState<boolean>(false);
  const [generateChapters, setGenerateChapters] = useState<boolean>(true);
  const [applyTitleCards, setApplyTitleCards] = useState<boolean>(true);

  // New template form state
  const [newTitle, setNewTitle] = useState<string>('');
  const [newDescription, setNewDescription] = useState<string>('');
  const [newCategory, setNewCategory] = useState<ProjectTemplate['category']>('cinematic_trailer');
  const [newIcon, setNewIcon] = useState<string>('✨');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  // Load user templates from Firebase Firestore when modal opens or user logs in
  const loadCloudTemplates = async () => {
    if (!user) {
      setCustomTemplates([]);
      return;
    }
    setIsLoadingCustom(true);
    try {
      const docs = await getUserTemplates();
      setCustomTemplates(docs);
    } catch (err: any) {
      console.warn('[TemplateGallery] Error loading custom templates:', err);
    } finally {
      setIsLoadingCustom(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadCloudTemplates();
    }
  }, [isOpen, user]);

  // Handle Save Current Project as Template to Firebase
  const handleSaveCurrentAsTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      toast.showWarning('Wprowadź tytuł szablonu.');
      return;
    }

    if (!user) {
      toast.showInfo('Zaloguj się kontem Google, aby zapisać szablon w chmurze Firebase.');
      await login();
      return;
    }

    setIsSaving(true);
    try {
      // Extract structure from current project state
      const chaptersList = (project.chapters || []).map(ch => ({
        chapterKey: ch.chapterKey || 'unassigned',
        name: ch.name,
        targetDurationSec: Math.round(ch.endTime - ch.startTime) || 60,
        description: ch.description || ''
      }));

      const structure: TemplateStructure = {
        pacing: 'cinematic',
        colorGrade: (project.settings?.colorGrade as LookPreset) || 'golden_hour',
        resolution: project.settings?.resolution || '1080p',
        fps: project.settings?.fps || 30,
        fitMode: project.settings?.fitMode || 'fit',
        applySmartTrim: true,
        applyTransitions: true,
        introCard: project.settings?.introCard,
        outroCard: project.settings?.outroCard,
        chapters: chaptersList.length > 0 ? chaptersList : PREBUILT_TEMPLATES[0].structure.chapters,
        sampleTextLayers: project.textLayers || []
      };

      const saved = await saveUserTemplate({
        id: `tpl_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        title: newTitle.trim(),
        description: newDescription.trim() || 'Customowa struktura projektu wideo.',
        category: newCategory,
        icon: newIcon,
        isPrebuilt: false,
        structure
      });

      setCustomTemplates(prev => [saved, ...prev]);
      toast.showSuccess(`✨ Zapisano szablon "${saved.title}" w chmurze Firebase!`);
      setNewTitle('');
      setNewDescription('');
      setActiveTab('custom');
      setSelectedTemplate(saved);
    } catch (err: any) {
      toast.showError(`Nie udało się zapisać szablonu: ${err.message || err}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteTemplate = async (templateId: string, title: string) => {
    if (pendingDeleteId !== templateId) {
      setPendingDeleteId(templateId);
      return;
    }

    try {
      await deleteUserTemplate(templateId);
      setCustomTemplates(prev => prev.filter(t => t.id !== templateId));
      if (selectedTemplate?.id === templateId) {
        setSelectedTemplate(PREBUILT_TEMPLATES[0]);
      }
      setPendingDeleteId(null);
      toast.showSuccess(`Usunięto szablon "${title}".`);
    } catch (err: any) {
      toast.showError(`Nie udało się usunąć szablonu: ${err.message}`);
    }
  };

  const handleApplySelectedTemplate = () => {
    if (!selectedTemplate) return;

    onApplyTemplate(selectedTemplate, {
      applySettingsOnly,
      generateChapters,
      applyTitleCards
    });

    toast.showSuccess(`🎬 Zastosowano szablon "${selectedTemplate.title}" do projektu!`);
    onClose();
  };

  const allDisplayedTemplates = useMemo(() => {
    let list: ProjectTemplate[] = [];
    if (activeTab === 'prebuilt') {
      list = PREBUILT_TEMPLATES;
    } else if (activeTab === 'custom') {
      list = customTemplates;
    } else {
      list = [...PREBUILT_TEMPLATES, ...customTemplates];
    }

    if (selectedCategory === 'all') return list;
    return list.filter(t => t.category === selectedCategory);
  }, [activeTab, customTemplates, selectedCategory]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-5xl max-h-[92vh] flex flex-col bg-[#18181b] border border-[#27272a] rounded-2xl shadow-2xl overflow-hidden text-zinc-100">
        
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#27272a] bg-[#141417] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#00e5cc]/15 border border-[#00e5cc]/30 flex items-center justify-center shrink-0">
              <FolderHeart className="w-5 h-5 text-[#00e5cc]" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Galeria Szablonów Projektów (Firebase Cloud)
              </h2>
              <p className="text-xs text-zinc-400">
                Zapisuj i wczytuj gotowe struktury montażowe, rozkład rozdziałów i profile barwne
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-[#18181b] border border-[#27272a] text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-[#27272a] bg-[#141417]">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setActiveTab('prebuilt')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap tabular-nums ${
                activeTab === 'prebuilt'
                  ? 'bg-[#00e5cc]/15 text-[#00e5cc] border border-[#00e5cc]/40'
                  : 'text-zinc-400 hover:text-white bg-[#18181b] border border-[#27272a]'
              }`}
            >
              Wbudowane Szablony ({PREBUILT_TEMPLATES.length})
            </button>

            <button
              onClick={() => setActiveTab('custom')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap tabular-nums ${
                activeTab === 'custom'
                  ? 'bg-[#00e5cc]/15 text-[#00e5cc] border border-[#00e5cc]/40'
                  : 'text-zinc-400 hover:text-white bg-[#18181b] border border-[#27272a]'
              }`}
            >
              <Cloud className="w-3.5 h-3.5 text-[#00e5cc]" />
              <span>Moje Szablony w Firebase ({customTemplates.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('save_new')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                activeTab === 'save_new'
                  ? 'bg-[#00e5cc] text-[#09090b] shadow-md'
                  : 'bg-[#18181b] text-[#00e5cc] border border-[#00e5cc]/40 hover:border-[#00e5cc]'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Zapisz obecny jako Szablon</span>
            </button>
          </div>

          {/* User Auth Info */}
          <div className="text-[11px] font-mono text-zinc-400 flex items-center gap-2">
            {user ? (
              <span className="flex items-center gap-1 text-emerald-400 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" /> Firebase Cloud
              </span>
            ) : (
              <button
                onClick={() => login()}
                className="text-[#00e5cc] underline hover:text-white cursor-pointer"
              >
                Zaloguj się, aby zapisywać w chmurze
              </button>
            )}
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-5">
          
          {/* TAB 3: SAVE CURRENT PROJECT AS TEMPLATE */}
          {activeTab === 'save_new' ? (
            <div className="max-w-2xl mx-auto space-y-5 py-2">
              <div className="p-4 rounded-xl bg-[#141417] border border-[#27272a] space-y-2">
                <h3 className="text-sm font-bold text-[#00e5cc] flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-[#00e5cc]" />
                  Zapisz obecną strukturę projektu jako wielorazowy szablon
                </h3>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Zapisze obecną konfigurację (profile barwne LUT, rozdzielczość, styl planszy tytułowej Intro i Outro, podział na rozdziały oraz styl podpisów) w Twoim koncie Firebase.
                </p>
              </div>

              <form onSubmit={handleSaveCurrentAsTemplate} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-zinc-300 block mb-1">
                    Nazwa szablonu *
                  </label>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="np. Mój Kinowy Standard Montażu 2026"
                    className="w-full bg-[#141417] border border-[#27272a] rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-[#00e5cc] focus:outline-none"
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-zinc-300 block mb-1">
                      Kategoria
                    </label>
                    <select
                      value={newCategory}
                      onChange={(e: any) => setNewCategory(e.target.value)}
                      className="w-full bg-[#141417] border border-[#27272a] rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-[#00e5cc] focus:outline-none cursor-pointer"
                    >
                      <option value="cinematic_trailer">Kinowy Zwiastun Filmowy (Trailer)</option>
                      <option value="cinematic_master">Pełnometrażowy Film Fabularny</option>
                      <option value="commercial_promo">Spot Reklamowy & Social Hook</option>
                      <option value="travel_vlog">Dziennik Podróży & Vlog</option>
                      <option value="music_video">Dynamiczny Teledysk Muzyczny</option>
                      <option value="documentary">Dokument & Reportaż Autorski</option>
                      <option value="event_showcase">Gala & Prestiżowe Wydarzenie</option>
                      <option value="creative_portfolio">Artystyczne Portfolio & Showreel</option>
                      <option value="custom">Niestandardowy Własny Szablon</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-zinc-300 block mb-1">
                      Ikona wyróżniająca
                    </label>
                    <select
                      value={newIcon}
                      onChange={(e) => setNewIcon(e.target.value)}
                      className="w-full bg-[#141417] border border-[#27272a] rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-[#00e5cc] focus:outline-none cursor-pointer"
                    >
                      <option value="🎬">🎬 Film / Klaps Kinowy</option>
                      <option value="⚡">⚡ Błyskawica / Dynamiczne Promo</option>
                      <option value="🌍">🌍 Glob / Podróże i Plener</option>
                      <option value="🎵">🎵 Nuta / Teledysk Muzyczny</option>
                      <option value="📽️">📽️ Projektor / Dokument</option>
                      <option value="✨">✨ Blask / Gala & Event</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-zinc-300 block mb-1">
                    Opis szablonu (opcjonalny)
                  </label>
                  <textarea
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="Opisz przeznaczenie tego szablonu (np. Idealny do szybkich 10-minutowych teledysków dla klientów wyższego standardu)..."
                    rows={3}
                    className="w-full bg-[#141417] border border-[#27272a] rounded-xl px-3.5 py-2.5 text-xs text-white focus:border-[#00e5cc] focus:outline-none resize-none leading-relaxed"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('prebuilt')}
                    className="px-4 py-2.5 rounded-xl bg-[#141417] border border-[#27272a] text-xs font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer"
                  >
                    Anuluj
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="bg-[#00e5cc] hover:bg-[#14f3db] text-[#09090b] px-6 py-2.5 rounded-xl text-xs font-extrabold uppercase flex items-center gap-2 cursor-pointer shadow-lg disabled:opacity-50 transition-colors"
                  >
                    {isSaving ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#09090b]" />
                    ) : (
                      <Cloud className="w-4 h-4 text-[#09090b]" />
                    )}
                    <span>Zapisz w Firebase</span>
                  </button>
                </div>
              </form>
            </div>
          ) : (
            /* TAB 1 & 2: TEMPLATE BROWSER & DETAILS */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              
              {/* Left Column: Template Cards List */}
              <div className="lg:col-span-7 space-y-3">
                {isLoadingCustom ? (
                  <div className="py-12 flex flex-col items-center justify-center gap-2">
                    <Loader2 className="w-6 h-6 animate-spin text-[#00e5cc]" />
                    <span className="text-xs text-zinc-400">Pobieranie szablonów z chmury Firebase...</span>
                  </div>
                ) : allDisplayedTemplates.length === 0 ? (
                  <div className="p-8 text-center bg-[#141417] border border-[#27272a] rounded-2xl space-y-2">
                    <FolderHeart className="w-10 h-10 text-[#00e5cc]/40 mx-auto" />
                    <h4 className="text-sm font-bold text-white">Brak zapisanych szablonów w tej kategorii</h4>
                    <p className="text-xs text-zinc-400">
                      {activeTab === 'custom' 
                        ? 'Nie utworzyłeś jeszcze własnych szablonów. Kliknij "Zapisz obecny jako Szablon", aby dodać pierwszy.'
                        : 'Brak szablonów spełniających kryteria.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[58vh] overflow-y-auto custom-scrollbar pr-1">
                    {allDisplayedTemplates.map(template => {
                      const isSelected = selectedTemplate?.id === template.id;
                      const isConfirmingDelete = pendingDeleteId === template.id;
                      return (
                        <div
                          key={template.id}
                          onClick={() => {
                            setSelectedTemplate(template);
                            if (pendingDeleteId && pendingDeleteId !== template.id) {
                              setPendingDeleteId(null);
                            }
                          }}
                          className={`p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between relative ${
                            isSelected
                              ? 'bg-[#00e5cc]/10 border-[#00e5cc] shadow-md ring-1 ring-[#00e5cc]/40'
                              : 'bg-[#141417] border-[#27272a] hover:border-zinc-600 hover:bg-zinc-900'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <span className="text-xl">{template.icon || '✨'}</span>
                              <div className="flex items-center gap-1.5">
                                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold uppercase ${
                                  template.isPrebuilt 
                                    ? 'bg-[#00e5cc]/15 text-[#00e5cc] border border-[#00e5cc]/30' 
                                    : 'bg-emerald-950 text-emerald-300 border border-emerald-500/30'
                                }`}>
                                  {template.isPrebuilt ? 'Wbudowany' : 'Firebase'}
                                </span>

                                {!template.isPrebuilt && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeleteTemplate(template.id, template.title);
                                    }}
                                    className={`px-1.5 py-1 rounded text-[10px] font-bold transition-colors flex items-center gap-1 cursor-pointer ${
                                      isConfirmingDelete
                                        ? 'bg-rose-600 text-white'
                                        : 'text-rose-400 hover:text-rose-300 hover:bg-rose-950/50'
                                    }`}
                                    title={isConfirmingDelete ? 'Kliknij ponownie, aby potwierdzić usunięcie' : 'Usuń szablon z Firebase'}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    {isConfirmingDelete && <span>Potwierdź</span>}
                                  </button>
                                )}
                              </div>
                            </div>

                            <h3 className={`text-xs font-bold line-clamp-1 mb-1 ${
                              isSelected ? 'text-[#00e5cc]' : 'text-white'
                            }`}>
                              {template.title}
                            </h3>

                            <p className="text-[11px] text-zinc-400 line-clamp-2 leading-relaxed mb-3">
                              {template.description}
                            </p>
                          </div>

                          <div className="pt-2 border-t border-[#27272a] flex items-center justify-between text-[10px] text-zinc-400 font-mono tabular-nums">
                            <span>Rozdziały: {template.structure.chapters?.length || 0}</span>
                            <span>LUT: {template.structure.colorGrade || 'Brak'}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right Column: Detailed Selected Template Preview & Apply Controls */}
              <div className="lg:col-span-5 bg-[#141417] border border-[#27272a] rounded-2xl p-4 flex flex-col justify-between space-y-4">
                {selectedTemplate ? (
                  <div className="space-y-4">
                    <div className="border-b border-[#27272a] pb-3">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-2xl">{selectedTemplate.icon}</span>
                        <div>
                          <h3 className="text-sm font-bold text-[#00e5cc]">
                            {selectedTemplate.title}
                          </h3>
                          <span className="text-[10px] font-mono text-zinc-400">
                            Kategoria: {selectedTemplate.category}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed mt-2">
                        {selectedTemplate.description}
                      </p>
                    </div>

                    {/* Structure Breakdown */}
                    <div className="space-y-2 text-xs">
                      <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#00e5cc] flex items-center gap-1.5">
                        <Sliders className="w-3.5 h-3.5" /> Parametry Struktury:
                      </h4>

                      <div className="grid grid-cols-2 gap-2 text-[11px] font-mono tabular-nums">
                        <div className="p-2 rounded-lg bg-[#18181b] border border-[#27272a]">
                          <span className="text-zinc-400 block">Tempo:</span>
                          <span className="text-white font-bold">{selectedTemplate.structure.pacing || 'cinematic'}</span>
                        </div>
                        <div className="p-2 rounded-lg bg-[#18181b] border border-[#27272a]">
                          <span className="text-zinc-400 block">Profil barwny:</span>
                          <span className="text-[#00e5cc] font-bold">{selectedTemplate.structure.colorGrade || 'golden_hour'}</span>
                        </div>
                        <div className="p-2 rounded-lg bg-[#18181b] border border-[#27272a]">
                          <span className="text-zinc-400 block">Rozdzielczość:</span>
                          <span className="text-white font-bold">{selectedTemplate.structure.resolution || '1080p'} ({selectedTemplate.structure.fps || 30} FPS)</span>
                        </div>
                        <div className="p-2 rounded-lg bg-[#18181b] border border-[#27272a]">
                          <span className="text-zinc-400 block">Format kadru:</span>
                          <span className="text-white font-bold">{selectedTemplate.structure.fitMode || 'fit'}</span>
                        </div>
                      </div>

                      {/* Chapters List */}
                      {selectedTemplate.structure.chapters && selectedTemplate.structure.chapters.length > 0 && (
                        <div className="pt-2 space-y-1.5">
                          <span className="text-[11px] font-bold text-[#00e5cc] block tabular-nums">
                            Układ Rozdziałów Wideo ({selectedTemplate.structure.chapters.length}):
                          </span>
                          <div className="max-h-36 overflow-y-auto custom-scrollbar space-y-1 pr-1">
                            {selectedTemplate.structure.chapters.map((ch, cIdx) => (
                              <div key={cIdx} className="p-2 rounded-lg bg-[#18181b] border border-[#27272a] flex items-center justify-between text-[11px] tabular-nums">
                                <span className="font-semibold text-white truncate max-w-[170px]">
                                  {cIdx + 1}. {ch.name}
                                </span>
                                <span className="text-[10px] font-mono text-[#00e5cc]">
                                  ~{ch.targetDurationSec}s
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Apply Configuration Options */}
                    <div className="pt-3 border-t border-[#27272a] space-y-2 text-xs">
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="text-zinc-300">Generuj rozdziały i opisy</span>
                        <input
                          type="checkbox"
                          checked={generateChapters}
                          onChange={(e) => setGenerateChapters(e.target.checked)}
                          className="accent-[#00e5cc] w-4 h-4 rounded cursor-pointer"
                        />
                      </label>
                      <label className="flex items-center justify-between cursor-pointer">
                        <span className="text-zinc-300">Aplikuj karty Intro & Outro</span>
                        <input
                          type="checkbox"
                          checked={applyTitleCards}
                          onChange={(e) => setApplyTitleCards(e.target.checked)}
                          className="accent-[#00e5cc] w-4 h-4 rounded cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="py-20 text-center text-xs text-zinc-400">
                    Wybierz szablon z listy po lewej stronie
                  </div>
                )}

                {/* Apply Button */}
                {selectedTemplate && (
                  <button
                    onClick={handleApplySelectedTemplate}
                    className="w-full bg-[#00e5cc] hover:bg-[#14f3db] text-[#09090b] py-3 rounded-xl font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg cursor-pointer mt-4 transition-colors"
                  >
                    <Wand2 className="w-4 h-4 text-[#09090b]" />
                    <span>Zastosuj Szablon do Projektu</span>
                  </button>
                )}
              </div>
            </div>
          )}

        </div>

      </div>
    </div>
  );
}
