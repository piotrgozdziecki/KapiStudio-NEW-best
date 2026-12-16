import React, { useState, useEffect, useMemo } from 'react';
import { 
  Sparkles, 
  Wand2, 
  Loader2, 
  Check, 
  X, 
  Star, 
  Copy, 
  ListOrdered, 
  Film,
  AlertTriangle,
  Play,
  Pause,
  ArrowRight,
  ShieldCheck,
  Eye,
  Sliders
} from 'lucide-react';
import { 
  ProjectState, 
  TimelineItem, 
  MediaClip, 
  ClipCategory, 
  VideoChapter 
} from '../../types/project';
import { analyzeWholeLibrary } from '../../core/director/videoAnalysisEngine';
import { resolveClipMediaUrl } from '../../core/media/mediaResolver';
import { useStudioToast } from '../common/ToastContext';

export interface AiDirectorModalProps {
  project: ProjectState;
  isOpen: boolean;
  onClose: () => void;
  onApplyProject: (updatedState: ProjectState) => void;
  onUpdateClipAnalysis?: (clipId: string, analysis: any) => void;
}

export type AiWeddingDirectorModalProps = AiDirectorModalProps;

interface ProposedItem {
  id: string;
  clip: MediaClip;
  sourceStart: number;
  sourceEnd: number;
  duration: number;
  category: ClipCategory;
  reason: string;
  qualityTag: 'BEST' | 'GOOD' | 'NEUTRAL' | 'PROBLEM';
  isIncluded: boolean;
  duplicateStatus?: string;
  bestInGroup?: boolean;
  similarGroupId?: string;
  rhythmNotice?: string;
}

export function AiDirectorModal({
  project,
  isOpen,
  onClose,
  onApplyProject
}: AiDirectorModalProps) {
  const toast = useStudioToast();
  const [step, setStep] = useState<'ANALYZE' | 'PREVIEW' | 'APPLY'>('ANALYZE');
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisProgress, setAnalysisProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [abortController, setAbortController] = useState<AbortController | null>(null);

  // Director settings with persistent memory
  const [filterOutProblems, setFilterOutProblems] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('kapi_director_filter_problems');
      return saved !== null ? saved === 'true' : true;
    } catch {}
    return true;
  });
  const [applySmartCuts, setApplySmartCuts] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('kapi_director_smart_cuts');
      return saved !== null ? saved === 'true' : true;
    } catch {}
    return true;
  });
  const [targetDurationMinutes, setTargetDurationMinutes] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('kapi_director_target_duration');
      if (saved && !isNaN(Number(saved))) return Number(saved);
    } catch {}
    return 15;
  });

  // Save settings
  useEffect(() => {
    try {
      localStorage.setItem('kapi_director_filter_problems', String(filterOutProblems));
      localStorage.setItem('kapi_director_smart_cuts', String(applySmartCuts));
      localStorage.setItem('kapi_director_target_duration', String(targetDurationMinutes));
    } catch {}
  }, [filterOutProblems, applySmartCuts, targetDurationMinutes]);

  // Proposals
  const [proposedItems, setProposedItems] = useState<ProposedItem[]>([]);
  const [previewClip, setPreviewClip] = useState<{ clip: MediaClip; url: string; start: number; end: number } | null>(null);

  const handleStartAnalysis = async () => {
    const controller = new AbortController();
    setAbortController(controller);
    setIsAnalyzing(true);
    setAnalysisProgress(0);
    setStatusMessage('Rozpoczynanie zaawansowanej analizy biblioteki materiałów wideo...');

    try {
      // 1. Analyze video frames & duplicates
      const analysisMap = await analyzeWholeLibrary(
        project.mediaLibrary,
        controller.signal,
        (p, msg) => {
          setAnalysisProgress(p);
          setStatusMessage(msg);
        }
      );

      // Attach analyses to clips
      const analyzedClips: MediaClip[] = project.mediaLibrary.map(c => {
        const a = analysisMap.get(c.id);
        return a ? { ...c, analysis: a } : c;
      });

      // 2. Generate curated proposal
      setStatusMessage('Układanie narracji reżyserskiej i dramaturgii filmu...');
      const proposals = generateDirectorProposals(analyzedClips, {
        filterOutProblems,
        applySmartCuts,
        targetDurationMinutes
      });

      setProposedItems(proposals);
      setStep('PREVIEW');
    } catch (err: any) {
      if (err?.message !== 'Operacja została przerwana') {
        toast.showError('Błąd podczas analizy: ' + err?.message);
      }
    } finally {
      setIsAnalyzing(false);
      setAbortController(null);
    }
  };

  const handleCancelAnalysis = () => {
    if (abortController) {
      abortController.abort();
      setStatusMessage('Anulowano operację.');
    }
    setIsAnalyzing(false);
  };

  const toggleItemInclusion = (itemId: string) => {
    setProposedItems(prev => prev.map(item => 
      item.id === itemId ? { ...item, isIncluded: !item.isIncluded } : item
    ));
  };

  const handleApplyToTimeline = () => {
    const included = proposedItems.filter(p => p.isIncluded);
    if (included.length === 0) {
      toast.showWarning('Zaznacz co najmniej jedno ujęcie do montażu.');
      return;
    }

    let currentTimelineTime = 0;
    const newTimelineItems: TimelineItem[] = included.map((p, index) => {
      const start = currentTimelineTime;
      currentTimelineTime += p.duration;

      return {
        id: `ti_director_${Date.now()}_${index}`,
        clipId: p.clip.id,
        trackId: 'v1',
        sourceStart: p.sourceStart,
        sourceEnd: p.sourceEnd,
        timelineStart: Number(start.toFixed(2)),
        duration: Number(p.duration.toFixed(2)),
        speed: 1,
        volume: 1,
        fadeIn: index === 0 ? 0.8 : 0,
        fadeOut: index === included.length - 1 ? 1.0 : 0,
        muted: false,
        scale: 1,
        rotation: 0,
        fitMode: 'fit',
        transitionIn: index === 0 ? 'fade' : 'cut',
        transitionDuration: 0.5
      };
    });

    const updatedState: ProjectState = {
      ...project,
      timelineItems: newTimelineItems,
      updatedAt: new Date().toISOString()
    };

    onApplyProject(updatedState);
    onClose();
  };

  const totalProposedDuration = useMemo(() => {
    return proposedItems
      .filter(p => p.isIncluded)
      .reduce((acc, p) => acc + p.duration, 0);
  }, [proposedItems]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-fadeIn">
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col bg-[#18181b] border border-[#27272a] rounded-3xl shadow-2xl overflow-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#27272a] bg-[#141417]">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#00e5cc]/10 text-[#00e5cc] border border-[#00e5cc]/30 shadow-inner">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white tracking-wide flex items-center gap-2 flex-wrap">
                AUTOMATYCZNE SEKWENCJONOWANIE & MONTAŻ
                <span className="text-[11px] font-semibold text-[#00e5cc] bg-[#00e5cc]/10 px-2.5 py-0.5 rounded-md border border-[#00e5cc]/30">
                  Silnik Reżyserii Wideo
                </span>
              </h2>
              <p className="text-xs text-zinc-400">
                Selekcja techniczna ujęć, eliminacja powtórek i budowa dramaturgii montażowej
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-zinc-400 hover:text-white rounded-xl hover:bg-[#27272a] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
          
          {/* STEP 1: ANALYZE & CONFIGURE */}
          {step === 'ANALYZE' && (
            <div className="space-y-6">
              <div className="p-4 rounded-2xl bg-[#141417] border border-[#27272a] text-xs text-zinc-200 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#00e5cc]">
                  <Wand2 className="w-4 h-4" />
                  <span>Jak działa automatyczny reżyser sekwencji?</span>
                </div>
                <p className="text-zinc-400 leading-relaxed">
                  System analizuje klatki wideo pod kątem stabilności, ostrości, ekspozycji i ujęć powtórzonych. 
                  Na tej podstawie układa optymalną sekwencję montażową, eliminując poruszone ujęcia i serie dubli.
                </p>
                <div className="flex items-center gap-2 text-emerald-400 font-medium pt-1">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Zasada bezpieczeństwa: Oryginalne pliki wideo w bibliotece nie są modyfikowane ani usuwane.</span>
                </div>
              </div>

              {/* Director Settings */}
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-[#00e5cc] uppercase tracking-wider flex items-center gap-2">
                  <Sliders className="w-3.5 h-3.5" /> Preferencje Reżyserskie
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#141417] border border-[#27272a] cursor-pointer hover:border-[#00e5cc]/40 transition-all">
                    <input
                      type="checkbox"
                      checked={filterOutProblems}
                      onChange={(e) => setFilterOutProblems(e.target.checked)}
                      className="mt-0.5 accent-[#00e5cc] w-4 h-4 rounded"
                    />
                    <div>
                      <div className="font-semibold text-white">Odrzucaj bardzo poruszone i ciemne klipy</div>
                      <div className="text-[11px] text-zinc-400">Eliminuje materiały o niskiej stabilności (&lt; 40%)</div>
                    </div>
                  </label>

                  <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#141417] border border-[#27272a] cursor-pointer hover:border-[#00e5cc]/40 transition-all">
                    <input
                      type="checkbox"
                      checked={applySmartCuts}
                      onChange={(e) => setApplySmartCuts(e.target.checked)}
                      className="mt-0.5 accent-[#00e5cc] w-4 h-4 rounded"
                    />
                    <div>
                      <div className="font-semibold text-white">Inteligentne cięcie (Smart Cut)</div>
                      <div className="text-[11px] text-zinc-400">Wycina najstabilniejsze 4-8s z długich ujęć</div>
                    </div>
                  </label>

                  <div className="p-3.5 rounded-2xl bg-[#141417] border border-[#27272a] flex flex-col justify-between space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">Docelowy czas filmu:</span>
                      <span className="font-bold text-[#00e5cc] font-mono tabular-nums">
                        {targetDurationMinutes >= 180 ? 'Pełna Długość (Bez limitu)' : `${targetDurationMinutes} min`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="1"
                      max="180"
                      step="1"
                      value={targetDurationMinutes}
                      onChange={(e) => setTargetDurationMinutes(Number(e.target.value))}
                      className="w-full accent-[#00e5cc] cursor-pointer"
                    />
                    <div className="flex items-center gap-1.5 flex-wrap pt-1">
                      {[5, 15, 30, 60, 120, 180].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setTargetDurationMinutes(mins)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-mono transition-colors cursor-pointer tabular-nums ${
                            targetDurationMinutes === mins
                              ? 'bg-[#00e5cc] text-[#09090b] font-bold'
                              : 'bg-[#18181b] hover:bg-[#27272a] text-zinc-400 hover:text-zinc-200 border border-[#27272a]'
                          }`}
                        >
                          {mins === 180 ? 'Max (3h)' : `${mins}m`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Action / Progress */}
              {isAnalyzing ? (
                <div className="p-4 rounded-2xl bg-[#141417] border border-[#27272a] space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-200 font-medium flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#00e5cc]" />
                      {statusMessage}
                    </span>
                    <span className="font-bold text-[#00e5cc] font-mono tabular-nums">{analysisProgress}%</span>
                  </div>
                  <div className="w-full h-2 bg-[#18181b] rounded-full overflow-hidden border border-[#27272a]">
                    <div 
                      className="h-full bg-[#00e5cc] transition-all duration-300"
                      style={{ width: `${analysisProgress}%` }}
                    />
                  </div>
                  <button
                    onClick={handleCancelAnalysis}
                    className="px-3.5 py-1.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-300 text-xs font-medium hover:bg-rose-900/60 cursor-pointer"
                  >
                    Anuluj analizę
                  </button>
                </div>
              ) : (
                <div className="flex justify-center pt-4">
                  <button
                    onClick={handleStartAnalysis}
                    className="flex items-center gap-2.5 px-7 py-3.5 rounded-2xl bg-[#00e5cc] hover:bg-[#14f3db] text-[#09090b] font-bold text-sm shadow-xl shadow-[#00e5cc]/20 active:scale-95 transition-all cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Uruchom Silnik Reżyserii (Generuj Propozycję)</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* STEP 2: PREVIEW & CURATE */}
          {step === 'PREVIEW' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#141417] border border-[#27272a] gap-3 flex-wrap">
                <div className="text-xs space-y-0.5">
                  <div className="font-bold text-white flex items-center gap-2 tabular-nums">
                    <span>Zaproponowano: {proposedItems.filter(p => p.isIncluded).length} ujęć</span>
                    <span className="text-[#00e5cc]">
                      (Łączny czas: {Math.floor(totalProposedDuration / 60)}m {Math.round(totalProposedDuration % 60)}s)
                    </span>
                  </div>
                  <p className="text-zinc-400">
                    Przejrzyj ujęcia przed zatwierdzeniem. Możesz odznaczyć dowolny fragment.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setStep('ANALYZE')}
                    className="px-3 py-1.5 rounded-lg border border-[#27272a] bg-[#18181b] text-zinc-300 hover:text-white text-xs cursor-pointer whitespace-nowrap"
                  >
                    Wróć do ustawień
                  </button>
                  <button
                    onClick={handleApplyToTimeline}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#00e5cc] hover:bg-[#14f3db] text-[#09090b] font-bold text-xs cursor-pointer shadow whitespace-nowrap"
                  >
                    <Check className="w-4 h-4" />
                    <span>Zastosuj do Osi Czasu</span>
                  </button>
                </div>
              </div>

              {/* List of proposed clips */}
              <div className="space-y-2 max-h-[50vh] overflow-y-auto custom-scrollbar pr-1">
                {proposedItems.map((item, index) => (
                  <div 
                    key={item.id}
                    className={`flex items-center gap-3 p-3 rounded-xl border transition-all ${
                      item.isIncluded 
                        ? 'bg-[#141417] border-[#27272a]' 
                        : 'bg-[#121214] border-[#27272a]/50 opacity-50'
                    }`}
                  >
                    {/* Checkbox */}
                    <input
                      type="checkbox"
                      checked={item.isIncluded}
                      onChange={() => toggleItemInclusion(item.id)}
                      className="accent-[#00e5cc] w-4 h-4 cursor-pointer shrink-0"
                    />

                    {/* Sequence number */}
                    <span className="text-xs font-mono font-bold text-zinc-500 w-5 text-center shrink-0 tabular-nums">
                      {index + 1}
                    </span>

                    {/* Thumbnail */}
                    <div className="w-16 h-10 rounded bg-[#18181b] overflow-hidden shrink-0 border border-[#27272a] relative">
                      {item.clip.thumbnailUrl ? (
                        <img 
                          src={item.clip.thumbnailUrl} 
                          alt="" 
                          className="w-full h-full object-cover" 
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[10px] text-zinc-600">
                          <Film className="w-4 h-4" />
                        </div>
                      )}
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-white truncate">
                          {item.clip.name}
                        </span>

                        {/* Chapter Tag */}
                        {item.category && item.category !== 'unassigned' && (
                          <span className="text-[10px] font-semibold text-[#00e5cc] bg-[#00e5cc]/10 px-1.5 py-0.5 rounded border border-[#00e5cc]/25">
                            {item.category}
                          </span>
                        )}
                        
                        {/* Rating Badge */}
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded tabular-nums ${
                          item.qualityTag === 'BEST' ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-500/30' :
                          item.qualityTag === 'GOOD' ? 'bg-sky-950/60 text-sky-400 border border-sky-500/30' :
                          item.qualityTag === 'PROBLEM' ? 'bg-rose-950/60 text-rose-400 border border-rose-500/30' :
                          'bg-[#18181b] text-zinc-400 border border-[#27272a]'
                        }`}>
                          {item.qualityTag} {item.clip.analysis?.qualityScore ? `(${item.clip.analysis.qualityScore})` : ''}
                        </span>

                        {/* Best in group badge */}
                        {item.bestInGroup && (
                          <span className="flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                            <Star className="w-3 h-3 fill-current" />
                            Główne ujęcie z serii
                          </span>
                        )}

                        {/* Duplicate badge */}
                        {item.duplicateStatus && item.duplicateStatus !== 'NONE' && (
                          <span className="flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 border border-zinc-700">
                            <Copy className="w-3 h-3" />
                            {item.duplicateStatus}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400 mt-0.5">
                        <span className="font-mono text-zinc-300 tabular-nums">
                          {item.sourceStart.toFixed(1)}s - {item.sourceEnd.toFixed(1)}s ({item.duration.toFixed(1)}s)
                        </span>
                        <span>•</span>
                        <span className="text-zinc-400 truncate">{item.reason}</span>
                        {item.rhythmNotice && (
                          <>
                            <span>•</span>
                            <span className="text-[#00e5cc]/90 italic">{item.rhythmNotice}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Preview Button */}
                    <button
                      onClick={async () => {
                        const url = await resolveClipMediaUrl(item.clip);
                        if (url) {
                          setPreviewClip({
                            clip: item.clip,
                            url,
                            start: item.sourceStart,
                            end: item.sourceEnd
                          });
                        }
                      }}
                      className="p-1.5 rounded-lg bg-[#18181b] hover:bg-[#27272a] border border-[#27272a] text-zinc-400 hover:text-white cursor-pointer shrink-0"
                      title="Podgląd fragmentu"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Video preview popup inside director */}
        {previewClip && (
          <div className="absolute inset-0 z-30 bg-black/90 flex flex-col items-center justify-center p-6">
            <div className="relative w-full max-w-lg bg-[#18181b] border border-[#27272a] rounded-xl overflow-hidden shadow-2xl">
              <div className="flex items-center justify-between p-3 border-b border-[#27272a] bg-[#141417]">
                <span className="text-xs font-bold text-white truncate">{previewClip.clip.name}</span>
                <button
                  onClick={() => setPreviewClip(null)}
                  className="p-1 rounded text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <video
                src={previewClip.url}
                autoPlay
                controls
                className="w-full max-h-72 bg-black object-contain"
                onLoadedMetadata={(e) => {
                  (e.target as HTMLVideoElement).currentTime = previewClip.start;
                }}
              />
              <div className="p-3 text-[11px] text-zinc-400 text-center bg-[#141417] tabular-nums">
                Podgląd sugerowanego fragmentu: {previewClip.start.toFixed(1)}s - {previewClip.end.toFixed(1)}s
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

const CHAPTER_ORDER: Record<string, number> = {
  'intro': 1,
  'opening': 1,
  'a_roll': 2,
  'dialogue': 3,
  'interview': 4,
  'b_roll': 5,
  'action': 6,
  'scenery': 7,
  'macro': 8,
  'drone': 9,
  'preparations': 10,
  'ceremony': 11,
  'congratulations': 12,
  'wishes': 13,
  'first_dance': 14,
  'toast': 15,
  'party': 16,
  'family': 17,
  'guests': 18,
  'cake': 19,
  'games': 20,
  'outdoor': 21,
  'climax': 22,
  'ending': 23,
  'outro': 24,
  'unassigned': 99
};

export { AiDirectorModal as AiWeddingDirectorModal };

/**
 * Advanced cinematic heuristic rules to generate a director proposal.
 * Preserves narrative flow, pacing rhythm, smart cuts, and duplicate prevention for all genres.
 */
function generateDirectorProposals(
  clips: MediaClip[],
  options: {
    filterOutProblems: boolean;
    applySmartCuts: boolean;
    targetDurationMinutes: number;
  }
): ProposedItem[] {
  // Sort by chapter sequence first (if categorized), then chronologically
  const sorted = [...clips].sort((a, b) => {
    const orderA = CHAPTER_ORDER[a.category] ?? 99;
    const orderB = CHAPTER_ORDER[b.category] ?? 99;

    if (orderA !== orderB && orderA !== 99 && orderB !== 99) {
      return orderA - orderB;
    }

    const timeA = new Date(a.capturedAt || a.createdAt).getTime();
    const timeB = new Date(b.capturedAt || b.createdAt).getTime();
    return timeA - timeB;
  });

  const targetDurationSec = options.targetDurationMinutes * 60;
  let accumulatedSec = 0;
  const proposals: ProposedItem[] = [];

  // Group handling for duplicates
  const seenGroups = new Set<string>();

  for (let i = 0; i < sorted.length; i++) {
    const clip = sorted[i];
    const analysis = clip.analysis;
    const qualityTag = analysis?.ratingCategory || 'NEUTRAL';
    const isDuplicate = clip.duplicateStatus && clip.duplicateStatus !== 'NONE';
    const isBestInGroup = clip.bestInGroup ?? true;

    // Filter out problem clips if requested
    if (options.filterOutProblems && qualityTag === 'PROBLEM') {
      continue;
    }

    // Skip duplicates in same group if we already picked the best
    if (clip.similarGroupId) {
      if (seenGroups.has(clip.similarGroupId) && !isBestInGroup) {
        continue;
      }
      seenGroups.add(clip.similarGroupId);
    }

    // Calculate source cut
    let start = 0;
    let end = clip.duration;
    let cutDuration = clip.duration;

    if (options.applySmartCuts && analysis?.recommendedEnd && analysis.recommendedEnd > analysis.recommendedStart) {
      start = analysis.recommendedStart;
      end = analysis.recommendedEnd;
      cutDuration = end - start;
    } else if (options.applySmartCuts && clip.duration > 10) {
      // Conservative default: pick central 6 seconds
      start = Number((clip.duration * 0.25).toFixed(1));
      end = Number((start + 6).toFixed(1));
      if (end > clip.duration) end = clip.duration;
      cutDuration = end - start;
    }

    // Determine reason & rhythm
    let reason = "Optymalne ujęcie narracyjne.";
    if (isBestInGroup && clip.similarGroupId) {
      reason = "Wybrane jako najwyższej jakości z serii podobnych ujęć.";
    } else if (qualityTag === 'BEST') {
      reason = "Wyjątkowa ostrość i kinowa stabilność kadru.";
    } else if (clip.category === 'drone' || clip.category === 'scenery') {
      reason = "Budowanie przestrzeni i kontekstu lokacji.";
    }

    // Pacing rhythm notice
    let rhythmNotice: string | undefined;
    if (cutDuration <= 4) {
      rhythmNotice = "Szybkie cięcie akcentujące";
    } else if (cutDuration >= 8) {
      rhythmNotice = "Stabilny plan do kontemplacji";
    }

    const isIncluded = accumulatedSec < targetDurationSec || proposals.length < 5;

    proposals.push({
      id: `prop_${clip.id}_${i}`,
      clip,
      sourceStart: start,
      sourceEnd: end,
      duration: cutDuration,
      category: clip.category,
      reason,
      qualityTag,
      isIncluded,
      duplicateStatus: clip.duplicateStatus,
      bestInGroup: clip.bestInGroup,
      similarGroupId: clip.similarGroupId,
      rhythmNotice
    });

    if (isIncluded) {
      accumulatedSec += cutDuration;
    }
  }

  return proposals;
}
