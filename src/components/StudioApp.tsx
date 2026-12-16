import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { StudioLayout } from './layout/StudioLayout';
import type { VoiceoverSaveOptions } from './VoiceRecorderModal';
import type { DirectorMergeOptions } from './director/AiChronologicalMergeModal';
import type { DirectorHubTab } from './director/MasterDirectorHubModal';
import { CommandPalette, type CommandItem } from './common/CommandPalette';
import { DebugOverlay } from './common/DebugOverlay';
import { 
  Play, 
  Scissors, 
  Sparkles, 
  Wand2, 
  Film, 
  Zap, 
  Download, 
  Mic, 
  Type, 
  RotateCcw, 
  RotateCw, 
  Cloud,
  FolderPlus,
  Sliders,
  Loader2
} from 'lucide-react';
import type { ProjectTemplate } from '../types/template';
import { useProject } from '../hooks/useProject';
import { useAutoSave } from '../hooks/useAutoSave';
import { useAuth } from '../lib/firebase/AuthContext';
import { loadProject, deleteProjectFromCloud } from '../lib/firebase/api';
import { onFirestoreConnectionChange, isFirestoreConnected } from '../lib/firebase/config';
import { useStudioToast } from './common/ToastContext';
import { probeVideoMetadata } from '../core/media/metadataProber';
import { urlRegistry } from '../core/media/urlRegistry';
import { localIndexedDB } from '../core/storage/indexedDBProvider';
import type { ProjectState, MediaClip, TimelineItem, AudioTrackItem, TextLayer, VideoChapter, ClipCategory } from '../types/project';

// Lazy-loaded heavy studio tabs & modals for fast clean startup
const ProjectOverviewView = lazy(() => import('./project/ProjectOverviewView').then(m => ({ default: m.ProjectOverviewView })));
const MediaManager = lazy(() => import('./media/MediaManager').then(m => ({ default: m.MediaManager })));
const MontageView = lazy(() => import('./montage/MontageView').then(m => ({ default: m.MontageView })));
const ExportView = lazy(() => import('./export/ExportView').then(m => ({ default: m.ExportView })));
const SettingsDiagnosticsView = lazy(() => import('./settings/SettingsDiagnosticsView').then(m => ({ default: m.SettingsDiagnosticsView })));
const ProjectHealthPanel = lazy(() => import('./director/ProjectHealthPanel').then(m => ({ default: m.ProjectHealthPanel })));
const MasterDirectorHubModal = lazy(() => import('./director/MasterDirectorHubModal').then(m => ({ default: m.MasterDirectorHubModal })));
const AiChronologicalMergeModal = lazy(() => import('./director/AiChronologicalMergeModal').then(m => ({ default: m.AiChronologicalMergeModal })));
const VoiceRecorderModal = lazy(() => import('./VoiceRecorderModal').then(m => ({ default: m.VoiceRecorderModal })));
const TemplateGalleryModal = lazy(() => import('./templates/TemplateGalleryModal').then(m => ({ default: m.TemplateGalleryModal })));
const BeatSyncModal = lazy(() => import('./modals/BeatSyncModal').then(m => ({ default: m.BeatSyncModal })));
const AutoCaptionsModal = lazy(() => import('./modals/AutoCaptionsModal').then(m => ({ default: m.AutoCaptionsModal })));
const SmartCutModal = lazy(() => import('./modals/SmartCutModal').then(m => ({ default: m.SmartCutModal })));

function StudioViewLoader() {
  return (
    <div className="flex-1 w-full h-full min-h-[240px] flex flex-col items-center justify-center gap-3 text-zinc-400">
      <Loader2 className="w-6 h-6 text-[#00e5cc] animate-spin" />
      <span className="text-xs font-mono tracking-wider uppercase text-zinc-500">Wczytywanie modułu...</span>
    </div>
  );
}

export function StudioApp() {
  const [activeTab, setActiveTab] = useState<string>('montage');
  const [isMasterHubOpen, setIsMasterHubOpen] = useState(false);
  const [masterHubTab, setMasterHubTab] = useState<DirectorHubTab>('director');
  const [isChronologicalModalOpen, setIsChronologicalModalOpen] = useState(false);
  const [chronologicalClips, setChronologicalClips] = useState<MediaClip[]>([]);
  const [isHealthPanelOpen, setIsHealthPanelOpen] = useState(false);
  const [isVoiceRecorderOpen, setIsVoiceRecorderOpen] = useState(false);
  const [isTemplateGalleryOpen, setIsTemplateGalleryOpen] = useState(false);
  const [isBeatSyncModalOpen, setIsBeatSyncModalOpen] = useState(false);
  const [isAutoCaptionsModalOpen, setIsAutoCaptionsModalOpen] = useState(false);
  const [isSmartCutModalOpen, setIsSmartCutModalOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isProcessingFiles, setIsProcessingFiles] = useState(false);
  
  const { 
    project, 
    addMediaClips, 
    updateMediaClip, 
    removeMediaClip,
    removeMediaClips,
    relinkMediaSource,
    addTimelineItem,
    addTimelineItems,
    updateTimelineItem,
    updateTimelineItems,
    removeTimelineItem,
    removeTimelineItems,
    duplicateTimelineItem,
    moveTimelineItem,
    splitTimelineItem,
    addMarker,
    removeMarker,
    addTextLayer,
    updateTextLayer,
    removeTextLayer,
    addAudioTrack,
    updateAudioTrack,
    removeAudioTrack,
    createSequence,
    switchSequence,
    duplicateSequence,
    deleteSequence,
    undo,
    redo,
    canUndo,
    canRedo,
    recoveryAvailable,
    restoreRecoveredProject,
    dismissRecovery,
    pushState,
    verifyAndRepairAllClipDurations,
    clearFavorites,
    clearAllMedia,
    resetToCleanProject
  } = useProject();
  
  const { user, loading: authLoading } = useAuth();
  const [isSaving, setIsSaving] = useState(false);
  const [isDbConnected, setIsDbConnected] = useState(true);
  const toast = useStudioToast();

  // Unified auto-save coordinator (IndexedDB instant draft + 30s inactivity cloud sync to Firebase Firestore)
  const {
    isAutoSaving,
    autoSaveStatus,
    lastSavedAt: autoSaveLastSavedAt,
    secondsUntilAutoSave,
    hasUnsavedChanges: autoSaveHasUnsaved,
    triggerImmediateSave
  } = useAutoSave({
    project,
    user,
    isLoaded: hasLoaded,
    inactivityDelayMs: 30_000,
    onSaveSuccess: (time) => {
      console.log(`[StudioApp] Auto-saved at ${time}`);
    },
    onSaveError: (err) => {
      console.warn('[StudioApp] Auto-save error notice:', err);
    }
  });

  // Sync DB connection status
  useEffect(() => {
    setIsDbConnected(isFirestoreConnected);
    return onFirestoreConnectionChange((status: boolean) => setIsDbConnected(status));
  }, []);

  const handleResetProject = useCallback(async () => {
    try {
      urlRegistry.releaseAll();
      await resetToCleanProject();
      if (user) {
        await deleteProjectFromCloud('main-project');
      }
      setActiveTab('project');
      toast.showSuccess("Projekt został zresetowany do stanu początkowego.");
    } catch (err) {
      console.error("Failed to reset project:", err);
    }
  }, [resetToCleanProject, user, toast]);

  const handleClearCache = useCallback(() => {
    urlRegistry.releaseAll();
    toast.showSuccess("Pamięć podręczna została pomyślnie wyczyszczona.");
  }, [toast]);

  // Initial load
  useEffect(() => {
    async function initLoad() {
      if (user && !hasLoaded) {
        try {
          const loadedProject = await loadProject('main-project');
          if (loadedProject) {
            pushState(loadedProject);
          } else {
            pushState({ ...project, id: 'main-project' });
          }
          setHasLoaded(true);
        } catch (err) {
          console.error("Failed to load project from cloud:", err);
          setHasLoaded(true);
        }
      } else if (!authLoading && !user) {
        setHasLoaded(true);
      }
    }
    initLoad();
  }, [user, authLoading, hasLoaded]);

  // Keyboard Shortcuts (Cmd+K, Undo/Redo, Cmd+S)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
        return;
      }

      // Command Palette (Cmd+K / Ctrl+K)
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }

      // Save Project (Cmd+S / Ctrl+S)
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 's' || e.key === 'S')) {
        e.preventDefault();
        handleSave();
        return;
      }

      // Undo (Cmd+Z / Ctrl+Z)
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        if (canUndo) undo();
        return;
      }

      // Redo (Cmd+Shift+Z / Cmd+Y)
      if (((e.ctrlKey || e.metaKey) && (e.key === 'y' || e.key === 'Y')) || 
          ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'z' || e.key === 'Z'))) {
        e.preventDefault();
        if (canRedo) redo();
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [canUndo, canRedo, undo, redo, isCommandPaletteOpen]);

  // Save Project (manual trigger)
  const handleSave = async () => {
    setIsSaving(true);
    try {
      const ok = await triggerImmediateSave();
      if (ok) {
        toast.showSuccess("Projekt został pomyślnie zsynchronizowany z chmurą Firebase Firestore!");
      } else {
        if (!user) {
          toast.showWarning("Zapisano lokalnie (IndexedDB). Zaloguj się przez konto Google, aby synchronizować z chmurą Firestore.");
        } else {
          toast.showInfo("Zapisano kopię roboczą.");
        }
      }
    } catch (err: any) {
      toast.showError("Błąd podczas zapisywania: " + (err?.message || "Nieznany błąd"));
    } finally {
      setIsSaving(false);
    }
  };

  // Add files from device
  const handleAddFiles = useCallback(async (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    setIsProcessingFiles(true);
    const newClips: MediaClip[] = [];

    for (let i = 0; i < fileArray.length; i++) {
      const file = fileArray[i];
      try {
        const meta = await probeVideoMetadata(file);
        const clipId = `clip_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        const objectUrl = urlRegistry.create(file);

        const clip: MediaClip = {
          id: clipId,
          file,
          objectUrl,
          type: 'video',
          name: file.name,
          duration: meta.duration,
          width: meta.width,
          height: meta.height,
          aspectRatio: meta.aspectRatio,
          orientation: meta.orientation,
          fps: meta.fps,
          hasAudio: meta.hasAudio,
          size: file.size,
          thumbnailUrl: meta.thumbnailUrl,
          category: 'unassigned',
          status: 'READY',
          isFavorite: false,
          tags: [],
          createdAt: new Date().toISOString()
        };

        // Persist media blob in IndexedDB for reliable offline rendering & exports
        try {
          await localIndexedDB.saveMediaBlob(clipId, file);
        } catch (idbErr) {
          console.warn(`[StudioApp] Error saving media blob ${clipId}:`, idbErr);
        }

        newClips.push(clip);
      } catch (e: any) {
        console.error(`Błąd wczytywania ${file.name}:`, e);
        toast.showError(`"${file.name}": Ten film nie może zostać przetworzony w tym środowisku (${e.message || 'Nieobsługiwany format'}).`);
      }
    }

    if (newClips.length > 0) {
      // Create sequence timeline items automatically
      let start = project.timelineItems.length > 0
        ? project.timelineItems[project.timelineItems.length - 1].timelineStart + project.timelineItems[project.timelineItems.length - 1].duration
        : 0;

      const newTimelineItems: TimelineItem[] = newClips.map((clip, idx) => {
        const item: TimelineItem = {
          id: `ti_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
          clipId: clip.id,
          trackId: 'v1',
          sourceStart: 0,
          sourceEnd: clip.duration,
          timelineStart: start,
          duration: clip.duration,
          speed: 1,
          volume: 1,
          fadeIn: 0,
          fadeOut: 0,
          muted: false,
          scale: 1,
          rotation: 0,
          fitMode: 'fit'
        };
        start += clip.duration;
        return item;
      });

      pushState({
        ...project,
        mediaLibrary: [...project.mediaLibrary, ...newClips],
        timelineItems: [...project.timelineItems, ...newTimelineItems]
      });

      toast.showSuccess(`Pomyślnie dodano ${newClips.length} filmów do projektu.`);
      setActiveTab('media');
    }

    setIsProcessingFiles(false);
  }, [project, pushState, toast]);

  // Resequence timeline clips order
  const handleMoveTimelineItemOrder = useCallback((fromIndex: number, toIndex: number) => {
    const sorted = [...project.timelineItems].sort((a, b) => a.timelineStart - b.timelineStart);
    if (fromIndex < 0 || fromIndex >= sorted.length || toIndex < 0 || toIndex >= sorted.length) return;
    
    const [item] = sorted.splice(fromIndex, 1);
    sorted.splice(toIndex, 0, item);

    let currentStart = 0;
    const resequenced = sorted.map(i => {
      const updated = { ...i, timelineStart: currentStart };
      currentStart += i.duration;
      return updated;
    });

    pushState({
      ...project,
      timelineItems: resequenced
    });
  }, [project, pushState]);

  const handleAddToTimeline = (clip: MediaClip, customRange?: { start: number; end: number }) => {
    if (clip.type === 'audio') {
      const trackId = `audio_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const sourceStart = customRange ? Math.max(0, customRange.start) : 0;
      const sourceEnd = customRange ? Math.min(clip.duration, customRange.end) : clip.duration;
      const duration = Math.max(0.5, sourceEnd - sourceStart);

      const newTrack: AudioTrackItem = {
        id: trackId,
        name: clip.name || 'Podkład dźwiękowy MP3',
        objectUrl: clip.objectUrl || '',
        duration,
        trackType: 'music',
        sourceStart,
        sourceEnd,
        timelineStart: 0,
        volume: 0.85,
        fadeIn: 1.0,
        fadeOut: 1.5
      };
      addAudioTrack(newTrack);
      toast.showSuccess(`Dodano ścieżkę dźwiękową "${clip.name}" (${duration.toFixed(1)}s) do filmu!`);
      setActiveTab('montage');
      return;
    }

    const lastItem = project.timelineItems[project.timelineItems.length - 1];
    const newStartTime = lastItem ? lastItem.timelineStart + lastItem.duration : 0;
    
    const sourceStart = customRange ? Math.max(0, customRange.start) : 0;
    const sourceEnd = customRange ? Math.min(clip.duration, customRange.end) : clip.duration;
    const duration = Math.max(0.2, sourceEnd - sourceStart);
    
    const newItem: TimelineItem = {
      id: `ti_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
      clipId: clip.id,
      trackId: 'v1',
      sourceStart,
      sourceEnd,
      timelineStart: newStartTime,
      duration,
      speed: 1,
      volume: 1,
      fadeIn: 0,
      fadeOut: 0,
      muted: false,
      scale: 1,
      rotation: 0,
      fitMode: 'fit',
      transitionIn: 'cut'
    };
    
    addTimelineItem(newItem);
    setActiveTab('montage');
  };

  const handleBatchAddToTimeline = useCallback((clipsToAdd: MediaClip[]) => {
    if (!clipsToAdd || clipsToAdd.length === 0) return;
    const lastItem = project.timelineItems[project.timelineItems.length - 1];
    let start = lastItem ? lastItem.timelineStart + lastItem.duration : 0;

    const newItems: TimelineItem[] = clipsToAdd.map((clip, idx) => {
      const duration = Math.max(0.2, clip.duration);
      const item: TimelineItem = {
        id: `ti_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
        clipId: clip.id,
        trackId: 'v1',
        sourceStart: 0,
        sourceEnd: duration,
        timelineStart: start,
        duration: duration,
        speed: 1,
        volume: 1,
        fadeIn: 0,
        fadeOut: 0,
        muted: false,
        scale: 1,
        rotation: 0,
        fitMode: 'fit',
        transitionIn: 'cut'
      };
      start += duration;
      return item;
    });

    addTimelineItems(newItems);
    toast.showSuccess(`Pomyślnie dodano ${newItems.length} filmów do montażu.`);
    setActiveTab('montage');
  }, [project.timelineItems, addTimelineItems, toast]);

  const handleBatchRemoveMediaClips = useCallback((ids: string[]) => {
    if (!ids || ids.length === 0) return;
    removeMediaClips(ids);
  }, [removeMediaClips]);

  const handleApplyChronologicalMerge = useCallback(async (
    items: { clip: MediaClip; smartTitle: string; subtitleCaption: string; category: ClipCategory; transition: string; trimStart: number; trimEnd: number; emotion?: string; timeOfDay?: string }[],
    options?: DirectorMergeOptions
  ) => {
    if (!items || items.length === 0) return;

    let start = 0;
    const newTimelineItems: TimelineItem[] = [];
    const newTextLayers: TextLayer[] = [];
    const updatedMediaMap = new Map<string, Partial<MediaClip>>();
    const newChapters: VideoChapter[] = [];

    const applyTransitions = options ? options.applyTransitions : true;
    const includeSubtitles = options ? options.includeSubtitles : true;
    const includeIntro = options ? options.includeIntroTitleCard : true;
    const includeScenes = options ? options.includeSceneTitles : true;
    const includeOutro = options ? options.includeOutroTitleCard : true;

    let lastCategory: string | null = null;
    let lastTimeOfDay: string | null = null;

    // 2. Default BPM for pacing
    const musicBpm = 72;
    const beatDuration = 60 / musicBpm;
    const transitionDuration = Math.max(0.3, Math.min(1.5, beatDuration)); // Match 1 beat or half beat

    items.forEach((item, idx) => {
      // UNRESTRICTED DURATION & NATURAL MONTAGE:
      // Zero artificial limits - preserves full speech, vows, dance or smart cuts
      const rawDuration = (item.trimEnd > item.trimStart) 
        ? (item.trimEnd - item.trimStart) 
        : (item.clip.duration || 10);
      
      let clipDuration = rawDuration;
      if (options?.applySmartTrim) {
        if (options?.pacing === 'fast') {
          // Fast highlights: keep between 4s and 8s
          clipDuration = Math.min(8.0, Math.max(3.0, rawDuration));
        } else if (options?.pacing === 'slow') {
          // Slow emotional pacing: keep full natural length
          clipDuration = rawDuration;
        } else {
          // Cinematic / Natural: keep natural length without artificial cutoff
          clipDuration = rawDuration;
        }
      }
      
      const effectiveTrimEnd = item.trimStart + clipDuration;

      const isFirstItem = idx === 0;
      const isLastItem = idx === items.length - 1;
      const isNewCategory = lastCategory !== item.category;
      const isNewTimeOfDay = lastTimeOfDay !== item.timeOfDay;
      
      lastCategory = item.category;
      lastTimeOfDay = item.timeOfDay;

      const transitionType = applyTransitions
        ? ((item.transition as any) || (isFirstItem ? 'dip_black' : 'dissolve'))
        : 'cut';
      
      // I.2 GENEROWANIE KART I PODPISÓW
      let itemTitleCard = undefined;
      let hasActiveTitleCard = false;

      if (isFirstItem && includeIntro) {
        hasActiveTitleCard = true;
        itemTitleCard = {
          enabled: true,
          text: options?.introTitle || `PRODUKCJA: ${project.name || 'NOWY FILM'}`,
          subtitle: options?.introSubtitle || `${new Date().toLocaleDateString('pl-PL')} • Smart Montage`,
          duration: options?.introDuration || 3.5,
          style: (options?.introStyle as any) || 'cinematic',
          backgroundColor: 'gradient',
          cardType: 'intro' as const
        };
      } else if (includeScenes && (isNewCategory || isNewTimeOfDay)) {
        // Only show scene card on major transitions (Category or Time of Day change) for "Maximal Quality"
        hasActiveTitleCard = true;
        const timeLabel = item.timeOfDay ? ` [${item.timeOfDay.replace('_', ' ').toUpperCase()}]` : '';
        itemTitleCard = {
          enabled: true,
          text: item.smartTitle,
          subtitle: `${item.subtitleCaption}${timeLabel}`,
          duration: 3.0,
          style: 'cinematic' as const,
          backgroundColor: 'gradient',
          cardType: 'scene' as const
        };
      }

      // Determine Outro Card on the final item
      let itemOutroCard = undefined;
      if (isLastItem && includeOutro) {
        itemOutroCard = {
          enabled: true,
          text: options?.outroTitle || 'FINAŁ',
          subtitle: options?.outroSubtitle || 'Dziękujemy za bycie częścią naszej historii. Joanna & Piotr.',
          duration: 4.5,
          style: 'elegant' as const,
          backgroundColor: 'gradient',
          cardType: 'outro' as const
        };
      }

      const tItem: TimelineItem = {
        id: `ti_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
        clipId: item.clip.id,
        trackId: 'v1',
        sourceStart: item.trimStart,
        sourceEnd: effectiveTrimEnd,
        timelineStart: start,
        duration: clipDuration,
        speed: 1,
        volume: 1,
        fadeIn: transitionDuration, 
        fadeOut: transitionDuration,
        muted: false,
        scale: 1,
        rotation: 0,
        fitMode: 'fit',
        transitionIn: transitionType,
        transitionDuration: applyTransitions ? transitionDuration : 0,
        titleCard: itemTitleCard,
        outroCard: itemOutroCard
      };
      newTimelineItems.push(tItem);

      // Add floating "Time of Day" badge as TextLayer if it's a new time of day but not a full title card
      if (item.timeOfDay && isNewTimeOfDay && !hasActiveTitleCard) {
        newTextLayers.push({
          id: `tl_time_${Date.now()}_${idx}`,
          text: item.timeOfDay.replace('_', ' ').toUpperCase(),
          type: 'title',
          style: 'minimalist',
          timelineStart: start + 0.5,
          duration: 3.0,
          position: { x: 0.1, y: 0.1 },
          fontSize: 14,
          color: '#FDE047',
          backgroundColor: 'transparent',
          animation: 'slide',
          fontWeight: '800'
        });
      }

      // Add subtitle text layer without overlapping title cards or spilling into subsequent clips
      if (includeSubtitles && item.subtitleCaption && item.subtitleCaption.trim()) {
        const titleCardDur = hasActiveTitleCard ? (itemTitleCard?.duration || 3.0) : 0;
        const availableDuration = clipDuration - titleCardDur;
        
        // Only insert subtitle if there is enough space remaining on the clip
        if (availableDuration >= 1.2) {
          const subtitleOffset = titleCardDur > 0 ? titleCardDur + 0.2 : 0.4;
          const maxAllowedDuration = Math.max(1.0, clipDuration - subtitleOffset - 0.2);
          const subDuration = Math.max(1.2, Math.min(maxAllowedDuration, 4.5));
          newTextLayers.push({
            id: `tl_${Date.now()}_${idx}`,
            text: item.subtitleCaption,
            type: 'caption',
            style: 'cinematic',
            timelineStart: Number((start + subtitleOffset).toFixed(2)),
            duration: Number(subDuration.toFixed(2)),
            position: { x: 0.5, y: 0.88 },
            fontSize: 18,
            color: '#FFFFFF',
            backgroundColor: 'rgba(0,0,0,0.7)',
            animation: 'fade',
            fontWeight: '600'
          });
        }
      }

      // Collect chapter marker if category changed
      if (options?.generateChapters && isNewCategory && item.category !== 'unassigned') {
        newChapters.push({
          id: `chap_${Date.now()}_${idx}`,
          chapterKey: item.category as any,
          name: item.smartTitle,
          startTime: start,
          endTime: start + clipDuration,
          description: item.subtitleCaption
        });
      }

      updatedMediaMap.set(item.clip.id, {
        category: item.category,
        name: item.smartTitle,
        comment: item.subtitleCaption,
        analysis: {
          ...item.clip.analysis,
          emotion: item.emotion as any,
          timeOfDay: item.timeOfDay as any
        } as any
      });

      start += clipDuration;
    });

    // Update media library items with smart titles & categories
    const updatedLibrary = project.mediaLibrary.map(clip => {
      const update = updatedMediaMap.get(clip.id);
      if (update) {
        return { ...clip, ...update };
      }
      return clip;
    });

    // Sound handling: preserve all user-added audio tracks (MP3 / WAV uploads and voice recordings) without synthetic ambient sounds
    const updatedAudioTracks: AudioTrackItem[] = [...(project.audioTracks || [])];

    const updatedSettings = {
      ...(project.settings || {}),
      colorGrade: (options?.colorGrade && options.colorGrade !== 'none') 
        ? options.colorGrade 
        : (project.settings?.colorGrade || 'golden_hour'),
      outroCard: includeOutro ? {
        enabled: true,
        text: options?.outroTitle || 'PODZIĘKOWANIA',
        subtitle: options?.outroSubtitle || 'Z całego serca dziękujemy Rodzicom za dar życia i miłość, Świadkom za pomoc i wsparcie, oraz wszystkim wspaniałym Gościom za modlitwę, radość i wspólne świętowanie. Joanna & Piotr • 14.09.2024',
        duration: options?.outroDuration || 4.0,
        style: 'elegant' as const,
        backgroundColor: 'gradient',
        cardType: 'outro' as const
      } : project.settings?.outroCard,
      audioDucking: true,
      duckingIntensity: 65,
      audioBalance: {
        musicVolume: 0.85,
        clipVolume: 1.0,
        duckingEnabled: true,
        duckingAmount: 0.65
      }
    };

    pushState({
      ...project,
      mediaLibrary: updatedLibrary,
      timelineItems: newTimelineItems,
      audioTracks: updatedAudioTracks,
      textLayers: newTextLayers,
      chapters: newChapters.length > 0 ? newChapters : project.chapters,
      settings: updatedSettings as any,
      updatedAt: new Date().toISOString()
    });

    const destinationTab = options?.targetTab || 'montage';
    setActiveTab(destinationTab);
  }, [project, pushState]);

  const handleApplyTemplate = useCallback((
    template: ProjectTemplate,
    options: { applySettingsOnly: boolean; generateChapters: boolean; applyTitleCards: boolean }
  ) => {
    const s = template.structure;
    const updatedSettings = {
      ...(project.settings || {}),
      colorGrade: s.colorGrade || project.settings?.colorGrade || 'golden_hour',
      resolution: s.resolution || project.settings?.resolution || '1080p',
      fps: s.fps || project.settings?.fps || 30,
      fitMode: s.fitMode || project.settings?.fitMode || 'fit',
    };

    if (options.applyTitleCards) {
      if (s.introCard) (updatedSettings as any).introCard = s.introCard;
      if (s.outroCard) (updatedSettings as any).outroCard = s.outroCard;
    }

    let updatedChapters = project.chapters;
    if (options.generateChapters && s.chapters && s.chapters.length > 0) {
      let currentStart = 0;
      updatedChapters = s.chapters.map((ch, idx) => {
        const dur = ch.targetDurationSec || 60;
        const start = currentStart;
        const end = start + dur;
        currentStart = end;
        return {
          id: `ch_${Date.now()}_${idx}`,
          chapterKey: (ch.chapterKey as ClipCategory) || 'ceremony',
          name: ch.name,
          startTime: start,
          endTime: end,
          description: ch.description || ''
        };
      });
    }

    pushState({
      ...project,
      settings: updatedSettings as any,
      chapters: updatedChapters,
      updatedAt: new Date().toISOString()
    });

    // Switch to montage tab to see the new structure/chapters
    setActiveTab('montage');

    toast.showSuccess(`✨ Zastosowano szablon "${template.title}" do projektu!`);
  }, [project, pushState, toast]);

  const handleOneClickDirectorCut = useCallback(async (selectedClips?: MediaClip[]) => {
    const clipsToUse = (selectedClips && selectedClips.length > 0) ? selectedClips : project.mediaLibrary;
    if (!clipsToUse || clipsToUse.length === 0) {
      toast.showWarning('Dodaj filmy do projektu, aby reżyser mógł je scalić.');
      return;
    }

    toast.showInfo('🚀 Przygotowywanie zaawansowanego scenariusza Smart Montage (analiza kompozycji i pory dnia)...');

    let sequencedItems: any[] = [];
    const isMostlyVertical = clipsToUse.filter(c => c.orientation === 'portrait').length > clipsToUse.length / 2;

    const defaultOptions: DirectorMergeOptions = {
      includeIntroTitleCard: true,
      introTitle: `PRODUKCJA FILMOWA: ${project.name || 'NOWY FILM'}`,
      introSubtitle: new Date().toLocaleDateString('pl-PL'),
      introDuration: 3.5,
      introStyle: 'cinematic',
      includeOutroTitleCard: true,
      outroTitle: 'NAPISY KOŃCOWE',
      outroSubtitle: 'Dziękujemy za uwagę • Montaż i realizacja: Kapi-studio by Piotr',
      outroDuration: 4.0,
      includeSceneTitles: true,
      includeSubtitles: true,
      applyTransitions: true,
      applySmartTrim: true,
      colorGrade: 'golden_hour',
      generateChapters: true,
      includeSoundtrack: false,
      soundtrackPresetId: 'golden_hour_piano',
      targetTab: 'montage'
    };

    // Update project resolution if mostly vertical
    if (isMostlyVertical && project.settings?.targetResolution !== '720p' && !project.settings?.resolution?.includes('vertical')) {
      pushState({
        ...project,
        settings: {
          ...project.settings,
          resolution: 'vertical_1080p',
          targetResolution: '1080p',
          aspectRatio: '9:16'
        } as any
      });
    }

    try {
      // 1. Call the advanced sequencing API
      const response = await fetch('/api/smart-chronological-sequencing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clips: clipsToUse.map(c => ({
            id: c.id,
            name: c.name,
            duration: c.duration,
            capturedAt: c.capturedAt || c.createdAt,
            tags: c.tags,
            comment: c.comment
          })),
          pacing: 'cinematic',
          projectTitle: project.name || 'Nowy Film Kinowy',
          projectYear: new Date().getFullYear().toString()
        })
      });

      if (!response.ok) throw new Error('API Error');
      const data = await response.json();
      
      const clipMap = new Map(clipsToUse.map(c => [c.id, c]));
      sequencedItems = (data.orderedSequence || []).map((item: any) => {
        const clip = clipMap.get(item.clipId);
        if (!clip) return null;
        return {
          clip,
          smartTitle: item.smartTitle,
          subtitleCaption: item.subtitleCaption,
          category: item.category as ClipCategory,
          emotion: item.emotion,
          timeOfDay: item.timeOfDay,
          transition: item.transition,
          trimStart: item.trimStart,
          trimEnd: item.trimEnd
        };
      }).filter(Boolean);
    } catch (err) {
      console.warn('[Smart Montage] Fallback to local sequencing:', err);
      // Fallback: Local chronological sort (previous logic)
      const sorted = [...clipsToUse].sort((a, b) => {
        const tA = new Date(a.capturedAt || a.createdAt || 0).getTime();
        const tB = new Date(b.capturedAt || b.createdAt || 0).getTime();
        if (tA !== tB) return tA - tB;
        const catA = a.category || 'unassigned';
        const catB = b.category || 'unassigned';
        if (catA !== catB) return catA.localeCompare(catB);
        return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' });
      });

      const categoriesList: ClipCategory[] = ['opening', 'a_roll', 'b_roll', 'action', 'climax', 'ending'];
      sequencedItems = sorted.map((c, idx) => {
        const catIdx = Math.min(categoriesList.length - 1, Math.floor((idx / sorted.length) * categoriesList.length));
        return {
          clip: c,
          smartTitle: c.name || `Scena ${idx + 1}`,
          subtitleCaption: `Ujęcie filmowe – ${c.name}`,
          category: c.category && c.category !== 'unassigned' ? c.category : categoriesList[catIdx],
          transition: idx === 0 ? 'dip_black' : 'dissolve',
          trimStart: 0,
          trimEnd: c.duration
        };
      });
    }

    if (sequencedItems.length > 0) {
      await handleApplyChronologicalMerge(sequencedItems, defaultOptions);
      toast.showSuccess('✨ Inteligentny montaż Smart Montage zakończony sukcesem!');
    }
  }, [project, handleApplyChronologicalMerge, toast]);

  const handleApplyCaptionsToLibrary = useCallback((updates: { id: string; name: string; category: ClipCategory; comment: string; tags: string[] }[]) => {
    const updateMap = new Map<string, { name: string; category: ClipCategory; comment: string; tags: string[] }>();
    updates.forEach(u => updateMap.set(u.id, u));

    const updatedLibrary = project.mediaLibrary.map(clip => {
      const u = updateMap.get(clip.id);
      if (u) {
        return {
          ...clip,
          name: u.name,
          category: u.category,
          comment: u.comment,
          tags: Array.from(new Set([...(clip.tags || []), ...(u.tags || [])]))
        };
      }
      return clip;
    });

    pushState({
      ...project,
      mediaLibrary: updatedLibrary,
      updatedAt: new Date().toISOString()
    });
  }, [project, pushState]);

  const handleVoiceoverSave = async (
    audioBlob: Blob, 
    audioUrl: string, 
    durationSeconds: number,
    options?: VoiceoverSaveOptions
  ) => {
    const isVoice = options?.trackType !== 'music';
    const trackId = `${isVoice ? 'vo' : 'music'}_${Date.now()}`;
    
    // Persist audio blob in IndexedDB so it survives page reloads
    try {
      await localIndexedDB.saveMediaBlob(trackId, audioBlob);
    } catch (e) {
      console.warn('[StudioApp] Could not persist audio blob to IndexedDB:', e);
    }

    // Determine timeline start position
    const timelineStart = typeof options?.timelineStart === 'number'
      ? options.timelineStart
      : (options?.timelineStartMode === 'start' ? 0 : 0);

    const sourceStart = typeof options?.sourceStart === 'number' ? options.sourceStart : 0;
    const sourceEnd = typeof options?.sourceEnd === 'number' ? options.sourceEnd : durationSeconds;
    const effectiveDuration = Math.max(0.5, (sourceEnd > sourceStart ? sourceEnd - sourceStart : durationSeconds));

    const newTrack: AudioTrackItem = {
      id: trackId,
      name: options?.customName || (isVoice ? `Własny głos (${effectiveDuration.toFixed(1)}s)` : `Podkład MP3 (${effectiveDuration.toFixed(1)}s)`),
      objectUrl: audioUrl,
      duration: effectiveDuration,
      trackType: isVoice ? 'voiceover' : 'music',
      sourceStart,
      sourceEnd,
      timelineStart,
      volume: typeof options?.volume === 'number' ? options.volume : (isVoice ? 1.2 : 0.85),
      fadeIn: typeof options?.fadeIn === 'number' ? options.fadeIn : 1.0,
      fadeOut: typeof options?.fadeOut === 'number' ? options.fadeOut : 1.5,
      duckingAmount: isVoice ? 65 : undefined
    };

    addAudioTrack(newTrack);
    toast.showSuccess(
      `Pomyślnie dodano ${isVoice ? 'własny głos (nagranie z mikrofonu)' : 'podkład muzyczny MP3'} (${effectiveDuration.toFixed(1)}s, start: ${timelineStart.toFixed(1)}s)! Dźwięk będzie odtwarzany w trybie ciągłym.`
    );
    setActiveTab('montage');
  };

  const handleProjectNameChange = (name: string) => {
    pushState({
      ...project,
      name,
      updatedAt: new Date().toISOString()
    });
  };

  const handleOpenMasterHub = useCallback((tab: DirectorHubTab = 'director') => {
    setMasterHubTab(tab);
    setIsMasterHubOpen(true);
  }, []);

  return (
    <>
      <StudioLayout
        activeTab={activeTab}
        onTabChange={setActiveTab}
        projectName={project.name}
        onProjectNameChange={handleProjectNameChange}
        isSaving={isSaving || isAutoSaving}
        onSave={handleSave}
        hasUnsavedChanges={autoSaveHasUnsaved}
        autoSaveStatus={autoSaveStatus}
        lastSavedAt={autoSaveLastSavedAt}
        secondsUntilAutoSave={secondsUntilAutoSave}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
        recoveryAvailable={!!recoveryAvailable}
        onRestoreRecovery={restoreRecoveredProject}
        onDismissRecovery={() => {
          dismissRecovery();
          if (user) {
            deleteProjectFromCloud('main-project').catch(() => {});
          }
        }}
        onResetProject={handleResetProject}
        onOpenAiAssistant={() => handleOpenMasterHub('ai_chat')}
        onOpenDirector={() => handleOpenMasterHub('director')}
        onToggleHealthPanel={() => setIsHealthPanelOpen(!isHealthPanelOpen)}
        isHealthPanelOpen={isHealthPanelOpen}
        onOpenVoiceRecorder={() => setIsVoiceRecorderOpen(true)}
        onOpenTemplateGallery={() => setIsTemplateGalleryOpen(true)}
        onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
        onOpenAutoCaptions={() => setIsAutoCaptionsModalOpen(true)}
        onOpenBeatSync={() => setIsBeatSyncModalOpen(true)}
        onOpenSmartCut={() => setIsSmartCutModalOpen(true)}
        isDbConnected={isDbConnected}
      >
        {activeTab === 'montage' ? (
          <div className="flex-1 min-h-0 w-full h-full flex flex-col overflow-hidden">
            {isHealthPanelOpen && (
              <div className="shrink-0 p-2 bg-[#141417] border-b border-[#27272a] max-h-64 overflow-y-auto custom-scrollbar">
                <Suspense fallback={null}>
                  <ProjectHealthPanel
                    project={project}
                    onApplyFixedProject={pushState}
                    onOpenFullReport={() => setActiveTab('export')}
                  />
                </Suspense>
              </div>
            )}
            <Suspense fallback={<StudioViewLoader />}>
              <MontageView
                project={project}
                onUpdateTimelineItem={updateTimelineItem}
                onDeleteTimelineItem={removeTimelineItem}
                onMoveTimelineItemOrder={handleMoveTimelineItemOrder}
                onNavigateTab={setActiveTab}
                onAddAudioTrack={addAudioTrack}
                onUpdateAudioTrack={updateAudioTrack}
                onDeleteAudioTrack={removeAudioTrack}
                onUpdateTimelineItems={updateTimelineItems}
                onSplitTimelineItem={splitTimelineItem}
                onCreateSequence={createSequence}
                onSwitchSequence={switchSequence}
                onDuplicateSequence={duplicateSequence}
                onDeleteSequence={deleteSequence}
                onOpenVoiceRecorder={() => setIsVoiceRecorderOpen(true)}
                onOpenBeatSync={() => setIsBeatSyncModalOpen(true)}
                onOpenAutoCaptions={() => setIsAutoCaptionsModalOpen(true)}
              />
            </Suspense>
          </div>
        ) : (
          <div className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden relative custom-scrollbar flex flex-col gap-5 p-3 sm:p-5 md:p-6 max-w-full">
            {isHealthPanelOpen && (
              <div className="shrink-0 max-w-7xl mx-auto w-full">
                <Suspense fallback={null}>
                  <ProjectHealthPanel
                    project={project}
                    onApplyFixedProject={pushState}
                    onOpenFullReport={() => setActiveTab('export')}
                  />
                </Suspense>
              </div>
            )}

            <Suspense fallback={<StudioViewLoader />}>
              {activeTab === 'project' && (
                <ProjectOverviewView
                  project={project}
                  onNavigateTab={setActiveTab}
                  onAddFiles={handleAddFiles}
                  isProcessing={isProcessingFiles}
                />
              )}

              {activeTab === 'media' && (
                <MediaManager
                  clips={project.mediaLibrary}
                  onAddClips={(newClips) => {
                    addMediaClips(newClips);
                  }}
                  onUpdateClip={updateMediaClip}
                  onRemoveClip={(id) => {
                    removeMediaClip(id);
                  }}
                  onAddToTimeline={handleAddToTimeline}
                  onBatchAddToTimeline={handleBatchAddToTimeline}
                  onBatchRemoveClips={handleBatchRemoveMediaClips}
                  onEditClip={(clip) => {
                    handleAddToTimeline(clip);
                    setActiveTab('montage');
                  }}
                  onMoveClipOrder={handleMoveTimelineItemOrder}
                  onRelinkSource={relinkMediaSource}
                  onVerifyDurations={verifyAndRepairAllClipDurations}
                  onClearFavorites={clearFavorites}
                  onClearAllMedia={clearAllMedia}
                  onOpenChronologicalModal={(selected) => {
                    setChronologicalClips(selected && selected.length > 0 ? selected : project.mediaLibrary);
                    setIsChronologicalModalOpen(true);
                  }}
                  onQuickApplyDirectorCut={handleOneClickDirectorCut}
                  onNavigateToExport={() => setActiveTab('export')}
                />
              )}

              {activeTab === 'export' && (
                <ExportView
                  project={project}
                  onUpdateProject={pushState}
                  onNavigateTab={setActiveTab}
                  onResetProject={handleResetProject}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsDiagnosticsView
                  project={project}
                  onUpdateProject={pushState}
                  onClearCache={handleClearCache}
                  onResetProject={handleResetProject}
                />
              )}
            </Suspense>
          </div>
        )}
      </StudioLayout>

      <Suspense fallback={null}>
        {isMasterHubOpen && (
          <MasterDirectorHubModal
            isOpen={isMasterHubOpen}
            initialTab={masterHubTab}
            onClose={() => setIsMasterHubOpen(false)}
            project={project}
            onApplyProject={(updated) => {
              pushState(updated);
              setActiveTab('montage');
            }}
            onNavigateToExport={() => setActiveTab('export')}
            onOpenVoiceRecorder={() => setIsVoiceRecorderOpen(true)}
          />
        )}

        {isChronologicalModalOpen && (
          <AiChronologicalMergeModal
            isOpen={isChronologicalModalOpen}
            onClose={() => setIsChronologicalModalOpen(false)}
            clips={chronologicalClips.length > 0 ? chronologicalClips : project.mediaLibrary}
            onApplyToTimeline={handleApplyChronologicalMerge}
            onApplyCaptionsToLibrary={handleApplyCaptionsToLibrary}
            onOpenQuickMerge={() => setActiveTab('export')}
          />
        )}

        {isVoiceRecorderOpen && (
          <VoiceRecorderModal
            isOpen={isVoiceRecorderOpen}
            onClose={() => setIsVoiceRecorderOpen(false)}
            onSaveVoiceover={handleVoiceoverSave}
            defaultText="Głos lektora i narracja do filmu..."
          />
        )}

        {isTemplateGalleryOpen && (
          <TemplateGalleryModal
            isOpen={isTemplateGalleryOpen}
            onClose={() => setIsTemplateGalleryOpen(false)}
            project={project}
            onApplyTemplate={handleApplyTemplate}
          />
        )}

        {isBeatSyncModalOpen && (
          <BeatSyncModal
            isOpen={isBeatSyncModalOpen}
            onClose={() => setIsBeatSyncModalOpen(false)}
            project={project}
            onApplyUpdatedProject={(updated) => {
              pushState(updated);
              setActiveTab('montage');
            }}
          />
        )}

        {isAutoCaptionsModalOpen && (
          <AutoCaptionsModal
            isOpen={isAutoCaptionsModalOpen}
            onClose={() => setIsAutoCaptionsModalOpen(false)}
            project={project}
            onApplyTextLayers={(newTextLayers) => {
              pushState({
                ...project,
                textLayers: newTextLayers,
                updatedAt: new Date().toISOString()
              });
              setActiveTab('montage');
            }}
          />
        )}

        {isSmartCutModalOpen && (
          <SmartCutModal
            isOpen={isSmartCutModalOpen}
            onClose={() => setIsSmartCutModalOpen(false)}
            project={project}
            onUpdateTimelineItems={(newItems) => {
              updateTimelineItems(newItems);
              setActiveTab('montage');
            }}
          />
        )}
      </Suspense>

      <DebugOverlay />

      {/* Global Raycast/Linear Command Palette (Cmd+K) */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        commands={[
          {
            id: 'cmd-montage',
            category: 'Montaż',
            title: 'Przejdź do Osi Czasu i Montażu',
            subtitle: 'Główny edytor wideo, przycinanie i podgląd',
            icon: Film,
            shortcut: 'M',
            action: () => setActiveTab('montage')
          },
          {
            id: 'cmd-smartcut',
            category: 'Audio & Automatyzacja',
            title: 'Smart Cut • Automatyczne Usuwanie Ciszy',
            subtitle: 'Wykrywanie przerw w mowie (RMS dB) i montaż Ripple',
            icon: Scissors,
            action: () => setIsSmartCutModalOpen(true)
          },
          {
            id: 'cmd-captions',
            category: 'Audio & Automatyzacja',
            title: 'Automatyczne Napisy & Style Subtitles',
            subtitle: 'Generowanie animowanych napisów viralowych i kinowych',
            icon: Type,
            action: () => setIsAutoCaptionsModalOpen(true)
          },
          {
            id: 'cmd-beatsync',
            category: 'Audio & Automatyzacja',
            title: 'Beat Sync • Montaż do Rytmu Muzyki',
            subtitle: 'Automatyczne dopasowanie cięć do transjentów audio',
            icon: Zap,
            action: () => setIsBeatSyncModalOpen(true)
          },
          {
            id: 'cmd-voiceover',
            category: 'Audio & Automatyzacja',
            title: 'Nagraj Lektora & Ścieżkę Dźwiękową',
            subtitle: 'Nagrywanie mikrofonem i synteza głosu lektora',
            icon: Mic,
            action: () => setIsVoiceRecorderOpen(true)
          },
          {
            id: 'cmd-director',
            category: 'Audio & Automatyzacja',
            title: 'Reżyser Master & Asystent Montażu',
            subtitle: 'Inteligentny audyt, storyboard i automatyczne sekwencjonowanie',
            icon: Wand2,
            action: () => handleOpenMasterHub('director')
          },
          {
            id: 'cmd-export',
            category: 'Eksport & Jakość',
            title: 'Eksportuj Film (4K / 1080p WebCodecs)',
            subtitle: 'Sprzętowe kodowanie GPU MP4/WebM bez utraty jakości',
            icon: Download,
            shortcut: 'E',
            action: () => setActiveTab('export')
          },
          {
            id: 'cmd-save',
            category: 'Projekt & Narzędzia',
            title: 'Zapisz Projekt w Chmurze Firebase',
            subtitle: 'Synchronizacja stanu z Firestore i IndexedDB',
            icon: Cloud,
            shortcut: 'Cmd+S',
            action: () => handleSave()
          },
          {
            id: 'cmd-undo',
            category: 'Projekt & Narzędzia',
            title: 'Cofnij ostatnią zmianę',
            icon: RotateCcw,
            shortcut: 'Cmd+Z',
            action: () => { if (canUndo) undo(); }
          },
          {
            id: 'cmd-redo',
            category: 'Projekt & Narzędzia',
            title: 'Ponów cofniętą zmianę',
            icon: RotateCw,
            shortcut: 'Cmd+Shift+Z',
            action: () => { if (canRedo) redo(); }
          },
          {
            id: 'cmd-templates',
            category: 'Projekt & Narzędzia',
            title: 'Galeria Szablonów & Gotowe Projekty',
            icon: Sparkles,
            action: () => setIsTemplateGalleryOpen(true)
          },
          {
            id: 'cmd-media',
            category: 'Media & Dysk',
            title: 'Przejdź do Biblioteki Mediów',
            icon: FolderPlus,
            action: () => setActiveTab('media')
          },
          {
            id: 'cmd-settings',
            category: 'Projekt & Narzędzia',
            title: 'Ustawienia & Diagnostyka Sprzętowa',
            icon: Sliders,
            action: () => setActiveTab('settings')
          }
        ]}
      />
    </>
  );
}
