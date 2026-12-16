import React, { useState, useEffect, useRef, useMemo, useCallback, memo } from 'react';
import { 
  Play, 
  Pause, 
  Square, 
  SkipBack, 
  SkipForward, 
  Scissors, 
  Volume2, 
  VolumeX, 
  RotateCw, 
  Trash2, 
  ChevronLeft, 
  ChevronRight, 
  Film, 
  Layers, 
  Clock, 
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  Sliders,
  Sparkles,
  ArrowRight,
  Monitor,
  Smartphone,
  Eye,
  ImageIcon,
  Gauge,
  Wand2,
  Type,
  Mic,
  Music,
  Upload,
  Activity,
  FileText,
  Flame,
  ZapOff,
  Zap,
  Plus,
  Copy,
  Split,
  Palette,
  Sun,
  Contrast,
  SlidersHorizontal,
  Scaling,
  Check,
  Search,
  Smile,
  Folder,
  Undo2,
  Redo2,
  Lock,
  Unlock,
  MoreHorizontal,
  Bookmark,
  Ban,
  X
} from 'lucide-react';
import type { ProjectState, TimelineItem, MediaClip, FitMode, TransitionType, TitleCard, AudioTrackItem } from '../../types/project';
import { urlRegistry } from '../../core/media/urlRegistry';
import { thumbnailCache } from '../../core/media/thumbnailCache';
import { resolveClipMediaUrl, resolveAudioTrackUrl } from '../../core/media/mediaResolver';
import { localIndexedDB } from '../../core/storage/indexedDBProvider';
import { useStudioToast } from '../common/ToastContext';
import { proxyEngine } from '../../core/proxy/proxyEngine';
import { adaptiveResourceManager, SystemMetrics } from '../../core/performance/adaptiveResourceManager';
import { SequenceManager } from '../../core/sequence/sequenceManager';
import { liveAudioEngine } from '../../core/audio/liveAudioEngine';
import { AudioVuMeter } from '../player/AudioVuMeter';
import { CapCutResourceBrowser } from './CapCutResourceBrowser';
import { CapCutInspectorPanel } from './CapCutInspectorPanel';

export type BeautyPreset = 
  | 'none' 
  | 'beauty_glow' 
  | 'hollywood_warm' 
  | 'teal_orange' 
  | 'glamour_soft' 
  | 'nordic_frost' 
  | 'vintage_35mm' 
  | 'moody_noir' 
  | 'vibrant_pop';

export interface BeautyGradeSettings {
  enabled: boolean;
  preset: BeautyPreset;
  skinGlow: number; // 0 - 100
  brightness: number; // 80 - 140 (%)
  contrast: number; // 80 - 150 (%)
  saturation: number; // 0 - 200 (%)
  warmth: number; // -50 to +50
  vignette: number; // 0 - 100
  sharpness: number; // 0 - 100
}

export const BEAUTY_PRESETS: Record<BeautyPreset, { name: string; icon: string; desc: string; settings: Omit<BeautyGradeSettings, 'preset'> }> = {
  none: {
    name: 'Oryginał',
    icon: '⭕',
    desc: 'Bez efektów kolorystycznych',
    settings: { enabled: false, skinGlow: 0, brightness: 100, contrast: 100, saturation: 100, warmth: 0, vignette: 0, sharpness: 0 }
  },
  beauty_glow: {
    name: 'Efekt Piękna Pro',
    icon: '✨',
    desc: 'Wygładzenie cery, naturalny blask, świeże oświetlenie',
    settings: { enabled: true, skinGlow: 45, brightness: 105, contrast: 104, saturation: 112, warmth: 8, vignette: 18, sharpness: 20 }
  },
  hollywood_warm: {
    name: 'Złoty Hollywood',
    icon: '🎬',
    desc: 'Ciepłe złociste tony kinowe i miękkie przejścia tonalne',
    settings: { enabled: true, skinGlow: 35, brightness: 104, contrast: 110, saturation: 118, warmth: 24, vignette: 25, sharpness: 15 }
  },
  teal_orange: {
    name: 'Teal & Orange',
    icon: '🎥',
    desc: 'Nowoczesna kinowa gradacja barwna z głębokim błękitem',
    settings: { enabled: true, skinGlow: 25, brightness: 102, contrast: 116, saturation: 125, warmth: -4, vignette: 30, sharpness: 25 }
  },
  glamour_soft: {
    name: 'Glamour Dream',
    icon: '💎',
    desc: 'Miękkie rozświetlenie, eteryczna poświata i redukcja szumu',
    settings: { enabled: true, skinGlow: 65, brightness: 108, contrast: 98, saturation: 105, warmth: 12, vignette: 22, sharpness: 5 }
  },
  nordic_frost: {
    name: 'Nordic Frost',
    icon: '❄️',
    desc: 'Chłodny, elegancki błękit i krystaliczna przejrzystość',
    settings: { enabled: true, skinGlow: 20, brightness: 102, contrast: 108, saturation: 92, warmth: -25, vignette: 20, sharpness: 20 }
  },
  vintage_35mm: {
    name: 'Vintage 35mm',
    icon: '🎞️',
    desc: 'Ciepły analogowy film, styl klasycznej taśmy filmowej',
    settings: { enabled: true, skinGlow: 30, brightness: 98, contrast: 112, saturation: 88, warmth: 18, vignette: 35, sharpness: 10 }
  },
  moody_noir: {
    name: 'Moody Noir',
    icon: '🖤',
    desc: 'Artystyczny czarno-biały kontrast z głęboką czernią',
    settings: { enabled: true, skinGlow: 0, brightness: 96, contrast: 135, saturation: 0, warmth: 0, vignette: 45, sharpness: 30 }
  },
  vibrant_pop: {
    name: 'Vibrant Pop',
    icon: '🌈',
    desc: 'Soczyste nasycenie kolorów, dynamika i żywy kontrast',
    settings: { enabled: true, skinGlow: 30, brightness: 103, contrast: 108, saturation: 140, warmth: 6, vignette: 12, sharpness: 25 }
  }
};

export const CAPCUT_FILTER_CATEGORIES = [
  { id: 'featured', label: 'Featured' },
  { id: 'pro', label: 'Pro' },
  { id: 'texture', label: 'Texture' },
  { id: 'landscape', label: 'Landscape' },
  { id: 'movies', label: 'Movies' },
  { id: 'mono', label: 'Mono' },
  { id: 'portrait', label: 'Portrait' },
  { id: 'retro', label: 'Retro' },
  { id: 'night', label: 'Night scene' },
  { id: 'stylize', label: 'Stylize' },
  { id: 'food', label: 'Food' }
];

export const CAPCUT_FILTER_ITEMS = [
  { id: 'holiday', name: 'Hollywood Warm', category: 'featured', gradient: 'bg-gradient-to-br from-amber-600 via-orange-500 to-indigo-900', preset: 'hollywood_warm' as BeautyPreset },
  { id: 'anime_bw', name: 'Moody Noir', category: 'featured', gradient: 'bg-gradient-to-br from-zinc-950 via-zinc-800 to-zinc-900', preset: 'moody_noir' as BeautyPreset },
  { id: '4k_cinema', name: 'Teal & Orange', category: 'featured', gradient: 'bg-gradient-to-br from-cyan-600 via-teal-700 to-amber-600', preset: 'teal_orange' as BeautyPreset },
  { id: 'enhance', name: 'Beauty Glow', category: 'featured', gradient: 'bg-gradient-to-br from-pink-500 via-rose-400 to-amber-300', preset: 'beauty_glow' as BeautyPreset },
  { id: '8k_crystal', name: 'Vibrant Pop', category: 'featured', gradient: 'bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-400', preset: 'vibrant_pop' as BeautyPreset },
  { id: 'low_key', name: 'Low-Key Dark', category: 'featured', gradient: 'bg-gradient-to-br from-slate-950 via-slate-900 to-zinc-950', preset: 'moody_noir' as BeautyPreset },
  { id: 'clear_ii', name: 'Nordic Frost', category: 'featured', gradient: 'bg-gradient-to-br from-sky-700 via-cyan-600 to-slate-900', preset: 'nordic_frost' as BeautyPreset },
  { id: 'peach_glow', name: 'Glamour Soft', category: 'featured', gradient: 'bg-gradient-to-br from-orange-400 via-amber-300 to-rose-400', preset: 'glamour_soft' as BeautyPreset },
  { id: 'humble', name: 'Vintage 35mm', category: 'featured', gradient: 'bg-gradient-to-br from-amber-800 via-yellow-700 to-zinc-900', preset: 'vintage_35mm' as BeautyPreset }
];

interface MontageViewProps {
  project: ProjectState;
  onUpdateTimelineItem: (id: string, updates: Partial<TimelineItem>) => void;
  onDeleteTimelineItem: (id: string) => void;
  onMoveTimelineItemOrder: (fromIndex: number, toIndex: number) => void;
  onNavigateTab: (tab: string) => void;
  onAddAudioTrack?: (track: AudioTrackItem) => void;
  onUpdateAudioTrack?: (id: string, updates: Partial<AudioTrackItem>) => void;
  onDeleteAudioTrack?: (id: string) => void;
  onUpdateTimelineItems?: (items: TimelineItem[]) => void;
  onOpenVoiceRecorder?: () => void;
  onOpenBeatSync?: () => void;
  onOpenAutoCaptions?: () => void;
  onSplitTimelineItem?: (id: string, splitAtSourceTime: number) => void;
  onCreateSequence?: (name: string, aspectRatio?: any) => void;
  onSwitchSequence?: (sequenceId: string) => void;
  onDuplicateSequence?: (sequenceId: string, newName?: string, targetAspectRatio?: any) => void;
  onDeleteSequence?: (sequenceId: string) => void;
}

type AspectRatioMode = '16:9' | '9:16' | '4:3' | '1:1';

const formatTimeSimple = (sec: number) => {
  const mins = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1);
  return `${mins.toString().padStart(2, '0')}:${parseFloat(s) < 10 ? '0' : ''}${s}`;
};

const formatTimePrecise = (sec: number) => {
  const mins = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 1000);
  return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms.toString().padStart(3, '0')}`;
};

/**
 * Highly optimized, memoized TimelineItemCard
 * Features:
 * - Asynchronous, lazy thumbnail and filmstrip loading via IntersectionObserver
 * - Cached thumbnail reuse from memory-bounded ThumbnailCache
 * - Isolated from 60fps playhead ticks: does not re-render on currentTime updates
 * - Multi-frame filmstrip tiles when zoomed in or on longer items
 */
interface TimelineItemCardProps {
  item: TimelineItem;
  clip: MediaClip | undefined;
  idx: number;
  isSelected: boolean;
  isDraggingThis: boolean;
  isTargetingThis: boolean;
  widthPct: number;
  timelineZoom: number;
  onSelect: (id: string, start: number) => void;
  onDragStart: (idx: number, e: React.DragEvent) => void;
  onDragOver: (idx: number, e: React.DragEvent) => void;
  onDragLeave: () => void;
  onDrop: (idx: number, e: React.DragEvent) => void;
  onResolveClipUrl: (clip: MediaClip) => Promise<string | null>;
}

const TimelineItemCard = memo(function TimelineItemCard({
  item,
  clip,
  idx,
  isSelected,
  isDraggingThis,
  isTargetingThis,
  widthPct,
  timelineZoom,
  onSelect,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onResolveClipUrl
}: TimelineItemCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [cachedThumbnails, setCachedThumbnails] = useState<string[]>(() => {
    if (!clip) return [];
    const directKey = thumbnailCache.getCachedThumbnail(clip.id, item.sourceStart);
    if (directKey) return [directKey];
    if (clip.thumbnailUrl) return [clip.thumbnailUrl];
    return [];
  });
  const [isVisible, setIsVisible] = useState(false);

  // Lazy-load thumbnails only when card enters the viewport or buffer
  useEffect(() => {
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.disconnect();
          }
        });
      },
      { rootMargin: '250px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Fetch or generate thumbnails when visible
  useEffect(() => {
    if (!isVisible || !clip) return;

    let isCancelled = false;

    const loadThumbnails = async () => {
      // If image, use thumbnail or image source directly
      if (clip.type === 'image') {
        const url = clip.thumbnailUrl || clip.objectUrl;
        if (url && !isCancelled) {
          setCachedThumbnails([url]);
        }
        return;
      }

      const getUrl = async () => onResolveClipUrl(clip);

      // Determine strip frame count based on zoom and duration
      const effectivePixelWidth = (widthPct / 100) * 1200 * (timelineZoom / 100);
      const targetFrames = effectivePixelWidth > 220 && item.duration > 3 ? 3 : (effectivePixelWidth > 110 ? 2 : 1);

      if (targetFrames > 1) {
        try {
          const strip = await thumbnailCache.getOrRequestTimelineStrip(
            clip.id,
            item.sourceStart,
            item.duration,
            getUrl,
            targetFrames
          );
          if (!isCancelled && strip.length > 0) {
            setCachedThumbnails(strip);
            return;
          }
        } catch (e) {
          // fallback to single thumbnail
        }
      }

      // Single frame at sourceStart
      try {
        const thumb = await thumbnailCache.getOrRequestThumbnail(
          clip.id,
          item.sourceStart,
          getUrl,
          { width: 140, height: 80, quality: 0.65 }
        );
        if (!isCancelled && thumb) {
          setCachedThumbnails([thumb]);
        } else if (!isCancelled && clip.thumbnailUrl) {
          setCachedThumbnails([clip.thumbnailUrl]);
        }
      } catch (e) {
        if (!isCancelled && clip.thumbnailUrl) {
          setCachedThumbnails([clip.thumbnailUrl]);
        }
      }
    };

    loadThumbnails();

    return () => {
      isCancelled = true;
    };
  }, [isVisible, clip, item.sourceStart, item.duration, widthPct, timelineZoom, onResolveClipUrl]);

  return (
    <div
      ref={cardRef}
      draggable
      onDragStart={(e) => onDragStart(idx, e)}
      onDragOver={(e) => onDragOver(idx, e)}
      onDragLeave={onDragLeave}
      onDrop={(e) => onDrop(idx, e)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(item.id, item.timelineStart);
      }}
      style={{ width: `${widthPct}%` }}
      className={`h-full border-r border-[#27272a] p-2 flex flex-col justify-between overflow-hidden transition-all relative cursor-grab active:cursor-grabbing select-none ${
        isDraggingThis ? 'opacity-40 scale-95 shadow-inner' : ''
      } ${
        isTargetingThis ? 'border-l-4 border-l-[#00e5cc]' : ''
      } ${
        isSelected 
          ? 'bg-[#222226] border-t-2 border-t-[#00e5cc] shadow-[0_0_16px_rgba(0,229,204,0.16)] z-10' 
          : 'bg-[#18181b] hover:bg-[#1f1f23]'
      }`}
    >
      {/* Background Filmstrip / Cached Thumbnail Preview with smooth gradient overlay */}
      {cachedThumbnails.length > 0 ? (
        <div className="absolute inset-0 flex pointer-events-none overflow-hidden opacity-30">
          {cachedThumbnails.map((tUrl, tIdx) => (
            <div 
              key={tIdx}
              className="flex-1 h-full bg-cover bg-center border-r border-black/40 last:border-r-0 transition-opacity duration-300"
              style={{ backgroundImage: `url(${tUrl})` }}
            />
          ))}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/70" />
        </div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-10">
          <Film className="w-8 h-8 text-white" />
        </div>
      )}

      {/* Header in Clip */}
      <div className="relative z-10 flex items-center justify-between text-[11px] font-mono tabular-nums drop-shadow-sm">
        <span className="font-bold text-zinc-100 px-1.5 py-0.5 rounded bg-black/75 backdrop-blur-md border border-white/10">
          #{idx + 1}
        </span>
        <span className="text-[10px] text-[#00e5cc] font-bold px-1.5 py-0.5 rounded bg-black/75 backdrop-blur-md border border-[#00e5cc]/30">
          {item.duration.toFixed(1)}s
        </span>
      </div>

      {/* Clip Name */}
      <div className="relative z-10 text-[11px] text-zinc-200 truncate font-semibold drop-shadow-sm px-0.5">
        {clip?.name || 'Ujęcie'}
      </div>

      {/* Timeline In/Out boundaries */}
      <div className="relative z-10 text-[9px] text-zinc-400 font-mono tabular-nums flex justify-between drop-shadow-sm px-0.5">
        <span className="bg-black/60 px-1 rounded border border-white/5">{formatTimeSimple(item.timelineStart)}</span>
        <span className="bg-black/60 px-1 rounded border border-white/5">{formatTimeSimple(item.timelineStart + item.duration)}</span>
      </div>
    </div>
  );
});

export function MontageView({
  project,
  onUpdateTimelineItem,
  onDeleteTimelineItem,
  onMoveTimelineItemOrder,
  onNavigateTab,
  onAddAudioTrack,
  onUpdateAudioTrack,
  onDeleteAudioTrack,
  onUpdateTimelineItems,
  onOpenVoiceRecorder,
  onOpenBeatSync,
  onOpenAutoCaptions,
  onSplitTimelineItem,
  onCreateSequence,
  onSwitchSequence,
  onDuplicateSequence,
  onDeleteSequence
}: MontageViewProps) {
  const toast = useStudioToast();
  const fileAudioInputRef = useRef<HTMLInputElement>(null);

  const clips = project.mediaLibrary || [];
  const clipMap = useMemo(() => new Map<string, MediaClip>(clips.map(c => [c.id, c])), [clips]);

  const sortedItems = useMemo(() => {
    return [...(project.timelineItems || [])].sort((a, b) => a.timelineStart - b.timelineStart);
  }, [project.timelineItems]);

  const totalDuration = useMemo(() => {
    return sortedItems.reduce((acc, item) => Math.max(acc, item.timelineStart + item.duration), 0);
  }, [sortedItems]);

  // Selected Clip
  const [selectedItemId, setSelectedItemId] = useState<string | null>(
    sortedItems.length > 0 ? sortedItems[0].id : null
  );

  // Playback & Timing
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);

  // Display & Framing Options
  const [aspectMode, setAspectMode] = useState<AspectRatioMode>('16:9');
  const [fitStyle, setFitStyle] = useState<'fit' | 'fill' | 'blur'>('fit');
  const [timelineZoom, setTimelineZoom] = useState<number>(100); // 50% to 300%
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPlayerMenuOpen, setIsPlayerMenuOpen] = useState(false);
  const [showSubtitlesPreview, setShowSubtitlesPreview] = useState(true);
  const [showHudOverlay, setShowHudOverlay] = useState(true);

  // Proxy Playback & Adaptive Resource Engine (ETAP 2) - Bazowo WYŁĄCZONY
  const [useProxyPreview, setUseProxyPreview] = useState<boolean>(false);
  const [systemMetrics, setSystemMetrics] = useState<SystemMetrics>(adaptiveResourceManager.getMetrics());
  const [isGeneratingAllProxies, setIsGeneratingAllProxies] = useState<boolean>(false);

  // Studio Efektów Piękna & Color Grading
  const [beautyGrade, setBeautyGrade] = useState<BeautyGradeSettings>({
    enabled: false,
    preset: 'none',
    skinGlow: 0,
    brightness: 100,
    contrast: 100,
    saturation: 100,
    warmth: 0,
    vignette: 0,
    sharpness: 0
  });
  const [isBeautyStudioOpen, setIsBeautyStudioOpen] = useState<boolean>(false);

  const beautyFilterStyle = useMemo(() => {
    if (!beautyGrade.enabled) return 'none';
    const b = beautyGrade.brightness / 100;
    const c = beautyGrade.contrast / 100;
    const s = beautyGrade.saturation / 100;
    const warmth = beautyGrade.warmth;
    const sepia = warmth > 0 ? (warmth / 100) * 0.28 : 0;
    const hue = warmth < 0 ? (warmth / 50) * 14 : (warmth / 50) * 6;
    
    return `brightness(${b}) contrast(${c}) saturate(${s}) sepia(${sepia}) hue-rotate(${hue}deg)`;
  }, [beautyGrade]);

  const handleApplyBeautyPreset = useCallback((presetKey: BeautyPreset) => {
    const preset = BEAUTY_PRESETS[presetKey];
    if (!preset) return;
    setBeautyGrade({
      preset: presetKey,
      ...preset.settings
    });
    if (presetKey === 'none') {
      toast.showInfo('Wyłączono filtry barwne (Oryginalny obraz).');
    } else {
      toast.showSuccess(`Zastosowano styl: ${preset.name}`);
    }
  }, [toast]);

  // Sequences Management Modal / Quick Creator
  const [isNewSeqModalOpen, setIsNewSeqModalOpen] = useState(false);
  const [newSeqName, setNewSeqName] = useState('');
  const [newSeqAspect, setNewSeqAspect] = useState<'16:9' | '9:16' | '1:1'>('16:9');

  // Drag & drop state
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  // Hover Scrub Tooltip
  const [hoverPosition, setHoverPosition] = useState<{ xPct: number; timeSec: number } | null>(null);

  // DOM Refs
  const playerContainerRef = useRef<HTMLDivElement>(null);
  const playerMenuRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const blurCanvasRef = useRef<HTMLCanvasElement>(null);
  const timelineTrackRef = useRef<HTMLDivElement>(null);
  const animationFrameRef = useRef<number | null>(null);
  const lastTickTimeRef = useRef<number>(0);
  const audioPoolRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const offscreenAudioHostRef = useRef<HTMLDivElement>(null);
  const lastActiveClipIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isPlayerMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (playerMenuRef.current && !playerMenuRef.current.contains(e.target as Node)) {
        setIsPlayerMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPlayerMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [isPlayerMenuOpen]);

  // Target FPS
  const targetFps = project.settings?.targetFps || 30;
  const currentFrameIndex = Math.floor(currentTime * targetFps);

  // Subscribe to real-time adaptive resource load
  useEffect(() => {
    const unsub = adaptiveResourceManager.subscribe(setSystemMetrics);
    return unsub;
  }, []);

  // Sync selected item
  useEffect(() => {
    if (sortedItems.length > 0 && (!selectedItemId || !sortedItems.some(i => i.id === selectedItemId))) {
      setSelectedItemId(sortedItems[0].id);
    }
  }, [sortedItems, selectedItemId]);

  const selectedItem = sortedItems.find(i => i.id === selectedItemId);
  const selectedClip = selectedItem ? clipMap.get(selectedItem.clipId) : null;

  // Selected Clip thumbnail state for Inspector
  const [inspectorThumbnail, setInspectorThumbnail] = useState<string | null>(null);

  // Find active item at currentTime
  const activeTimelineItem = useMemo(() => {
    return sortedItems.find(item => 
      currentTime >= item.timelineStart && currentTime < (item.timelineStart + item.duration)
    ) || (currentTime >= totalDuration && sortedItems.length > 0 ? sortedItems[sortedItems.length - 1] : sortedItems[0]);
  }, [sortedItems, currentTime, totalDuration]);

  const activeClip = activeTimelineItem ? clipMap.get(activeTimelineItem.clipId) : null;

  const isPlayingProxy = useMemo(() => {
    if (!useProxyPreview || !activeClip || activeClip.type !== 'video') return false;
    return Boolean(activeClip.isProxyReady || activeClip.proxyUrl || activeClip.proxyStatus === 'PROXY_READY');
  }, [useProxyPreview, activeClip]);

  const activeDedication = useMemo(() => {
    if (!activeTimelineItem?.dedication?.enabled || !activeTimelineItem.dedication.text) return null;
    const itemOffset = currentTime - activeTimelineItem.timelineStart;
    const maxDur = activeTimelineItem.dedication.displayDuration || activeTimelineItem.duration;
    if (itemOffset >= 0 && itemOffset <= maxDur) {
      return activeTimelineItem.dedication;
    }
    return null;
  }, [currentTime, activeTimelineItem]);

  // Asynchronously resolve active clip URL if missing or dead
  const [resolvedClipUrls, setResolvedClipUrls] = useState<Record<string, string>>({});

  const resolveClipUrl = useCallback(async (clip: MediaClip): Promise<string | null> => {
    if (!clip) return null;
    // If proxy requested and ready, prioritize proxy URL
    if (useProxyPreview && clip.type === 'video' && clip.proxyUrl && urlRegistry.isAlive(clip.proxyUrl)) {
      return clip.proxyUrl;
    }
    const fresh = await resolveClipMediaUrl(clip, useProxyPreview);
    if (fresh) {
      setResolvedClipUrls(prev => ({ ...prev, [clip.id]: fresh }));
      return fresh;
    }
    if (clip.objectUrl && (clip.objectUrl.startsWith('http') || clip.objectUrl.startsWith('data:') || urlRegistry.isAlive(clip.objectUrl))) {
      return clip.objectUrl;
    }
    if (clip.thumbnailUrl) {
      return clip.thumbnailUrl;
    }
    return null;
  }, [useProxyPreview]);

  // Split at current playhead frame
  const handleSplitAtPlayhead = useCallback(() => {
    if (!onSplitTimelineItem || totalDuration === 0) return;
    const itemAtPlayhead = sortedItems.find(
      i => currentTime >= i.timelineStart && currentTime < (i.timelineStart + i.duration)
    );
    if (!itemAtPlayhead) {
      toast.showWarning('Ustaw suwak czasu na ujęciu, które chcesz rozciąć.');
      return;
    }

    const localTimeSec = currentTime - itemAtPlayhead.timelineStart;
    const speed = itemAtPlayhead.speed || 1;
    const sourceSplitTime = itemAtPlayhead.sourceStart + (localTimeSec * speed);

    if (sourceSplitTime <= itemAtPlayhead.sourceStart + 0.1 || sourceSplitTime >= itemAtPlayhead.sourceEnd - 0.1) {
      toast.showWarning('Suwak czasu znajduje się zbyt blisko krawędzi ujęcia (margines min. 0.1s).');
      return;
    }

    onSplitTimelineItem(itemAtPlayhead.id, sourceSplitTime);
    toast.showSuccess(`✂️ Rozcięto ujęcie w czasie ${formatTimePrecise(currentTime)}.`);
  }, [onSplitTimelineItem, sortedItems, currentTime, totalDuration, toast]);

  // 1-Click batch generate proxies for all clips currently in timeline
  const handleBatchGenerateTimelineProxies = useCallback(() => {
    const videoItems = sortedItems.map(i => clipMap.get(i.clipId)).filter((c): c is MediaClip => Boolean(c && c.type === 'video'));
    const unproxied = videoItems.filter(c => !c.isProxyReady && c.proxyStatus !== 'PROXY_READY');
    if (unproxied.length === 0) {
      toast.showInfo('Wszystkie ujęcia na osi czasu posiadają już gotowe pliki robocze Proxy.');
      return;
    }

    setIsGeneratingAllProxies(true);
    unproxied.forEach(c => {
      proxyEngine.enqueueClip(c, 'medium_720p');
    });
    toast.showSuccess(`⚡ Dodano ${unproxied.length} ujęć z osi czasu do kolejki generowania Proxy 720p.`);
    setTimeout(() => setIsGeneratingAllProxies(false), 2500);
  }, [sortedItems, clipMap, toast]);

  // Pre-resolve all clips in timeline so switching between them has zero black frames
  useEffect(() => {
    if (sortedItems.length === 0) return;
    let isCancelled = false;
    sortedItems.forEach(item => {
      const clip = clipMap.get(item.clipId);
      if (clip && !resolvedClipUrls[clip.id]) {
        resolveClipUrl(clip).then(url => {
          if (!isCancelled && url) {
            setResolvedClipUrls(prev => ({ ...prev, [clip.id]: url }));
          }
        });
      }
    });
    return () => { isCancelled = true; };
  }, [sortedItems, clipMap, resolveClipUrl]);

  useEffect(() => {
    if (!activeClip) return;
    if (activeClip.objectUrl && (activeClip.objectUrl.startsWith('http') || activeClip.objectUrl.startsWith('data:') || urlRegistry.isAlive(activeClip.objectUrl))) {
      return;
    }
    let isCancelled = false;
    resolveClipUrl(activeClip).then(fresh => {
      if (!isCancelled && fresh) {
        setResolvedClipUrls(prev => ({ ...prev, [activeClip.id]: fresh }));
      }
    });
    return () => { isCancelled = true; };
  }, [activeClip, resolveClipUrl]);

  // Update Inspector thumbnail when selected item or trim changes
  useEffect(() => {
    if (!selectedClip || !selectedItem) {
      setInspectorThumbnail(null);
      return;
    }
    let isCancelled = false;
    const direct = thumbnailCache.getCachedThumbnail(selectedClip.id, selectedItem.sourceStart);
    if (direct) {
      setInspectorThumbnail(direct);
      return;
    }
    if (selectedClip.thumbnailUrl) {
      setInspectorThumbnail(selectedClip.thumbnailUrl);
    }
    thumbnailCache.getOrRequestThumbnail(
      selectedClip.id,
      selectedItem.sourceStart,
      () => resolveClipUrl(selectedClip),
      { width: 240, height: 135, quality: 0.72 }
    ).then((thumb) => {
      if (!isCancelled && thumb) {
        setInspectorThumbnail(thumb);
      }
    });

    return () => { isCancelled = true; };
  }, [selectedClip, selectedItem?.sourceStart, resolveClipUrl]);

  const activeMediaSourceUrl = useMemo(() => {
    if (!activeClip) return '';
    // Prefer Proxy URL when Proxy Mode is active
    if (useProxyPreview && activeClip.type === 'video' && activeClip.proxyUrl && urlRegistry.isAlive(activeClip.proxyUrl)) {
      return activeClip.proxyUrl;
    }
    if (activeClip.objectUrl && (activeClip.objectUrl.startsWith('http') || activeClip.objectUrl.startsWith('data:') || urlRegistry.isAlive(activeClip.objectUrl))) {
      return activeClip.objectUrl;
    }
    if (activeClip.file) {
      try {
        const u = urlRegistry.create(activeClip.file);
        activeClip.objectUrl = u;
        return u;
      } catch (e) {}
    }
    if (resolvedClipUrls[activeClip.id]) {
      return resolvedClipUrls[activeClip.id];
    }
    if (activeClip.type === 'image') {
      return activeClip.thumbnailUrl || '';
    }
    return '';
  }, [activeClip, resolvedClipUrls, useProxyPreview]);

  const activeTitleCard = useMemo(() => {
    if (!activeTimelineItem?.titleCard?.enabled) return null;
    const itemOffset = currentTime - activeTimelineItem.timelineStart;
    const cardDuration = Math.min(Math.max(0.8, activeTimelineItem.duration * 0.35), activeTimelineItem.titleCard.duration || 2.5);
    if (itemOffset < cardDuration) {
      return activeTimelineItem.titleCard;
    }
    return null;
  }, [currentTime, activeTimelineItem]);

  const activeOutroCard = useMemo(() => {
    if (!activeTimelineItem?.outroCard?.enabled) return null;
    const itemOffset = currentTime - activeTimelineItem.timelineStart;
    const cardDuration = Math.min(Math.max(1.0, activeTimelineItem.duration * 0.5), activeTimelineItem.outroCard.duration || 3.5);
    const outroStart = Math.max(0, activeTimelineItem.duration - cardDuration);
    if (itemOffset >= outroStart) {
      return activeTimelineItem.outroCard;
    }
    return null;
  }, [currentTime, activeTimelineItem]);

  const activeTextLayers = useMemo(() => {
    return (project.textLayers || []).filter(
      (tl) => currentTime >= tl.timelineStart && currentTime < tl.timelineStart + tl.duration
    );
  }, [project.textLayers, currentTime]);

  const combinedMediaFilter = useMemo(() => {
    const parts: string[] = [];
    if (beautyFilterStyle !== 'none') parts.push(beautyFilterStyle);
    const adj = activeTimelineItem?.colorAdjustments;
    if (adj) {
      const b = 1 + ((adj.brightness || 0) + (adj.exposure || 0) * 0.5) / 100;
      const c = 1 + (adj.contrast || 0) / 100;
      const s = 1 + (adj.saturation || 0) / 100;
      if (Math.abs(b - 1) > 0.01) parts.push(`brightness(${Math.max(0.2, b).toFixed(2)})`);
      if (Math.abs(c - 1) > 0.01) parts.push(`contrast(${Math.max(0.2, c).toFixed(2)})`);
      if (Math.abs(s - 1) > 0.01) parts.push(`saturate(${Math.max(0, s).toFixed(2)})`);
      if (adj.temperature > 0) parts.push(`sepia(${((adj.temperature / 100) * 0.25).toFixed(2)})`);
      if (adj.temperature < 0) parts.push(`hue-rotate(${((adj.temperature / 100) * 18).toFixed(1)}deg)`);
    }
    return parts.length > 0 ? parts.join(' ') : 'none';
  }, [beautyFilterStyle, activeTimelineItem?.colorAdjustments]);

  const activeMediaTransform = useMemo(() => {
    const scale = activeTimelineItem?.scale ?? 1;
    const rot = activeTimelineItem?.rotation ?? 0;
    return `scale(${scale}) rotate(${rot}deg)`;
  }, [activeTimelineItem?.scale, activeTimelineItem?.rotation]);

  const effectiveFitMode = activeTimelineItem?.fitMode || fitStyle;

  // Playback Loop via rAF
  useEffect(() => {
    if (!isPlaying) {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      if (videoRef.current && !videoRef.current.paused) videoRef.current.pause();
      audioPoolRef.current.forEach(a => { try { a.pause(); } catch(e) {} });
      return;
    }

    lastTickTimeRef.current = performance.now();

    const loop = (now: number) => {
      const delta = (now - lastTickTimeRef.current) / 1000;
      lastTickTimeRef.current = now;

      const vid = videoRef.current;
      if (vid && !vid.paused && vid.readyState >= 2 && activeTimelineItem && activeClip?.type === 'video') {
        const speed = activeTimelineItem.speed || 1;
        const vidElapsed = Math.max(0, (vid.currentTime - activeTimelineItem.sourceStart) / speed);
        const syncCurrent = activeTimelineItem.timelineStart + vidElapsed;
        if (syncCurrent >= totalDuration) {
          setIsPlaying(false);
          setCurrentTime(0);
          lastActiveClipIdRef.current = null;
          return;
        }
        setCurrentTime(syncCurrent);
      } else {
        setCurrentTime(prev => {
          const next = prev + delta;
          if (next >= totalDuration) {
            setIsPlaying(false);
            lastActiveClipIdRef.current = null;
            return 0;
          }
          return next;
        });
      }

      animationFrameRef.current = requestAnimationFrame(loop);
    };

    animationFrameRef.current = requestAnimationFrame(loop);
    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, [isPlaying, totalDuration, activeTimelineItem, activeClip]);

  // Sync HTML5 video element with active item and currentTime
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !activeTimelineItem || !activeClip || activeClip.type === 'image') {
      lastActiveClipIdRef.current = null;
      return;
    }

    if (activeMediaSourceUrl && vid.src !== activeMediaSourceUrl) {
      vid.src = activeMediaSourceUrl;
    }

    const timeInItem = Math.max(0, currentTime - activeTimelineItem.timelineStart);
    const speed = activeTimelineItem.speed || 1;
    const targetSourceTime = activeTimelineItem.sourceStart + (timeInItem * speed);

    const isNewClip = lastActiveClipIdRef.current !== activeClip.id;
    if (isNewClip) {
      lastActiveClipIdRef.current = activeClip.id;
      if (Number.isFinite(targetSourceTime)) {
        try { vid.currentTime = targetSourceTime; } catch (e) {}
      }
    } else if (!isPlaying || Math.abs(vid.currentTime - targetSourceTime) > 0.8) {
      if (Number.isFinite(targetSourceTime)) {
        try { vid.currentTime = targetSourceTime; } catch (e) {}
      }
    }

    const finalMuted = isMuted || Boolean(activeTimelineItem.muted);
    const finalVolume = finalMuted ? 0 : Math.min(1, Math.max(0, volume * (activeTimelineItem.volume ?? 1)));
    if (vid.muted !== finalMuted) {
      vid.muted = finalMuted;
    }
    vid.volume = finalVolume;
    vid.playbackRate = speed;

    if (isPlaying && vid.paused && !(vid as any)._isPlayPending) {
      (vid as any)._isPlayPending = true;
      const p = vid.play();
      if (p !== undefined) {
        p.then(() => {
          (vid as any)._isPlayPending = false;
        }).catch(err => {
          (vid as any)._isPlayPending = false;
          console.warn('[MontageView] Video playback promise prevented, retrying muted:', err);
          if (!vid.muted) {
            vid.muted = true;
            vid.play().catch(() => {});
          }
        });
      }
    } else if (!isPlaying && !vid.paused) {
      vid.pause();
    }
  }, [currentTime, activeTimelineItem, activeClip, isPlaying, volume, isMuted, activeMediaSourceUrl]);

  // Sync background audio tracks in MontageView with continuous playback across photo transitions
  useEffect(() => {
    liveAudioEngine.setMasterVolume(volume, isMuted);
    liveAudioEngine.syncAudioTracks(
      project.audioTracks || [],
      currentTime,
      isPlaying,
      project.settings?.audioBalance?.musicVolume ?? 0.85
    );
  }, [currentTime, isPlaying, isMuted, volume, project.audioTracks, project.settings?.audioBalance]);

  // Render lightweight blurred background if 'blur' style is enabled
  useEffect(() => {
    const vid = videoRef.current;
    const canvas = blurCanvasRef.current;
    if (!vid || !canvas || fitStyle !== 'blur') return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Use small 64x36 scratch canvas for blur efficiency without GPU lag
    canvas.width = 64;
    canvas.height = 36;
    try {
      ctx.drawImage(vid, 0, 0, 64, 36);
    } catch {}
  }, [currentTime, fitStyle, activeClip]);

  const handlePlayToggle = () => {
    if (totalDuration === 0) return;
    const next = !isPlaying;
    if (currentTime >= totalDuration) {
      setCurrentTime(0);
      lastActiveClipIdRef.current = null;
    }

    // Unlock browser AudioContext immediately on user interaction
    liveAudioEngine.resume();
    liveAudioEngine.setMasterVolume(volume, isMuted);

    setIsPlaying(next);
    if (next) {
      if (videoRef.current && activeClip?.type === 'video') {
        videoRef.current.muted = isMuted || Boolean(activeTimelineItem?.muted);
        liveAudioEngine.connectVideoElement(videoRef.current);
        videoRef.current.play().catch(() => {});
      }
      liveAudioEngine.syncAudioTracks(
        project.audioTracks || [],
        currentTime,
        true,
        project.settings?.audioBalance?.musicVolume ?? 0.85
      );
    } else {
      if (videoRef.current && !videoRef.current.paused) videoRef.current.pause();
      liveAudioEngine.pauseAll();
    }
  };

  const handleStop = () => {
    setIsPlaying(false);
    setCurrentTime(0);
    if (videoRef.current) videoRef.current.currentTime = 0;
    liveAudioEngine.pauseAll();
  };

  const handleSeek = (time: number) => {
    const clamped = Math.max(0, Math.min(time, totalDuration));
    setCurrentTime(clamped);
  };

  // Skip ±5 seconds
  const handleSkip = (seconds: number) => {
    handleSeek(currentTime + seconds);
  };

  // Step exact frames
  const handleStepFrames = (frames: number) => {
    const frameInterval = 1 / targetFps;
    handleSeek(currentTime + (frames * frameInterval));
  };

  // Trim Handler for Start and End handles
  const handleTrimChange = (type: 'start' | 'end', value: number) => {
    if (!selectedItem || !selectedClip) return;
    const sourceDuration = selectedClip.duration || 10;

    if (type === 'start') {
      const clampedStart = Math.max(0, Math.min(value, selectedItem.sourceEnd - 0.2));
      const newDur = selectedItem.sourceEnd - clampedStart;
      onUpdateTimelineItem(selectedItem.id, {
        sourceStart: clampedStart,
        duration: newDur
      });
      handleSeek(selectedItem.timelineStart);
    } else {
      const clampedEnd = Math.min(sourceDuration, Math.max(value, selectedItem.sourceStart + 0.2));
      const newDur = clampedEnd - selectedItem.sourceStart;
      onUpdateTimelineItem(selectedItem.id, {
        sourceEnd: clampedEnd,
        duration: newDur
      });
      handleSeek(selectedItem.timelineStart + newDur);
    }
  };

  // Upload custom MP3 / audio soundtrack file
  const handleUploadAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onAddAudioTrack) return;

    const trackId = `music_${Date.now()}`;
    const url = urlRegistry.create(file);

    try {
      await localIndexedDB.saveMediaBlob(trackId, file);
    } catch (err) {
      console.warn('Could not save audio file to IndexedDB:', err);
    }

    // Probe duration accurately
    let duration = 30;
    try {
      const probeAudio = new Audio(url);
      await new Promise<void>((resolve) => {
        probeAudio.onloadedmetadata = () => {
          if (probeAudio.duration && Number.isFinite(probeAudio.duration) && probeAudio.duration > 0) {
            duration = Math.round(probeAudio.duration * 10) / 10;
          }
          resolve();
        };
        probeAudio.onerror = () => resolve();
        setTimeout(resolve, 3000);
      });
    } catch {}

    const newTrack: AudioTrackItem = {
      id: trackId,
      name: file.name,
      file,
      objectUrl: url,
      duration,
      trackType: 'music',
      sourceStart: 0,
      sourceEnd: duration,
      timelineStart: 0,
      volume: 0.85,
      fadeIn: 1.0,
      fadeOut: 1.5
    };

    onAddAudioTrack(newTrack);
    toast.showSuccess(`Dodano własny podkład muzyczny MP3: ${file.name} (${duration.toFixed(1)}s)! Muzyka będzie grać w trybie ciągłym.`);
    if (fileAudioInputRef.current) fileAudioInputRef.current.value = '';
  };

  // Photo duration changer
  const handlePhotoDurationChange = (newDur: number) => {
    if (!selectedItem) return;
    const dur = Math.max(0.5, Math.min(60, Number(newDur.toFixed(1))));
    
    // Update item duration
    onUpdateTimelineItem(selectedItem.id, {
      duration: dur,
      sourceEnd: selectedItem.sourceStart + dur
    });
  };

  // Apply duration to all image items on timeline
  const handleApplyDurationToAllImages = (dur: number) => {
    const duration = Math.max(0.5, Math.min(60, Number(dur.toFixed(1))));
    const imageClipIds = new Set(project.mediaLibrary.filter(m => m.type === 'image').map(m => m.id));
    
    let t = 0;
    const resequenced = sortedItems.map(item => {
      const isImg = imageClipIds.has(item.clipId);
      const itemDur = isImg ? duration : item.duration;
      const updated = {
        ...item,
        timelineStart: t,
        duration: itemDur,
        sourceEnd: isImg ? (item.sourceStart + duration) : item.sourceEnd
      };
      t += itemDur;
      return updated;
    });

    if (onUpdateTimelineItems) {
      onUpdateTimelineItems(resequenced);
    } else {
      resequenced.forEach(i => onUpdateTimelineItem(i.id, i));
    }
    toast.showSuccess(`Ustawiono ${duration.toFixed(1)}s dla wszystkich zdjęć w filmie!`);
  };
  const handleStepTrim = (type: 'start' | 'end', frames: number) => {
    if (!selectedItem) return;
    const frameInterval = 1 / targetFps;
    const curVal = type === 'start' ? selectedItem.sourceStart : selectedItem.sourceEnd;
    handleTrimChange(type, curVal + (frames * frameInterval));
  };

  // Move Order
  const handleMoveOrder = (direction: 'prev' | 'next') => {
    if (!selectedItem) return;
    const currentIndex = sortedItems.findIndex(i => i.id === selectedItem.id);
    if (currentIndex === -1) return;

    const targetIndex = direction === 'prev' ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex >= 0 && targetIndex < sortedItems.length) {
      onMoveTimelineItemOrder(currentIndex, targetIndex);
    }
  };

  const handleDuplicateSelectedClip = useCallback(() => {
    if (!selectedItem || !onUpdateTimelineItems) {
      toast.showWarning('Zaznacz ujęcie do sklonowania.');
      return;
    }
    const currentIndex = sortedItems.findIndex(i => i.id === selectedItem.id);
    const cloned: TimelineItem = {
      ...selectedItem,
      id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    };
    const updated = [...sortedItems];
    updated.splice(currentIndex + 1, 0, cloned);
    let runningTime = 0;
    const normalized = updated.map(item => {
      const recalculated = { ...item, timelineStart: runningTime };
      runningTime += item.duration;
      return recalculated;
    });
    onUpdateTimelineItems(normalized);
    toast.showSuccess('Zduplikowano ujęcie na osi czasu.');
  }, [selectedItem, sortedItems, onUpdateTimelineItems, toast]);

  // Fullscreen toggle
  const toggleFullscreen = () => {
    if (!playerContainerRef.current) return;
    if (!document.fullscreenElement && !isFullscreen) {
      playerContainerRef.current.requestFullscreen().catch(() => {
        // Fallback to in-window cinema mode if iframe restricts fullscreen API
        setIsFullscreen(true);
      });
      setIsFullscreen(true);
    } else {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      setIsFullscreen(false);
    }
  };

  // Keyboard Shortcuts (Space for Play/Pause, J/K/L Shuttle, S for Split, Delete/Backspace, Left/Right)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;

      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        handlePlayToggle();
      } else if (e.key === 'j' || e.key === 'J') {
        if (!e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          handleSkip(-2);
        }
      } else if (e.key === 'k' || e.key === 'K') {
        if (!e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          if (isPlaying) handlePlayToggle();
        }
      } else if (e.key === 'l' || e.key === 'L') {
        if (!e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          if (!isPlaying) handlePlayToggle();
          else handleSkip(2);
        }
      } else if (e.key === 's' || e.key === 'S' || e.key === 'b' || e.key === 'B') {
        if (!e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          handleSplitAtPlayhead();
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (!e.ctrlKey && !e.metaKey && selectedItemId) {
          e.preventDefault();
          onDeleteTimelineItem(selectedItemId);
          setSelectedItemId(null);
          toast.showInfo('Usunięto ujęcie z osi czasu.');
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepFrames(e.shiftKey ? -5 : -1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepFrames(e.shiftKey ? 5 : 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isPlaying, totalDuration, currentTime, selectedItemId, handlePlayToggle, handleStepFrames, handleSplitAtPlayhead, handleSkip, onDeleteTimelineItem, toast]);

  // Handle timeline track click
  const handleTrackClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const pct = Math.max(0, Math.min(1, clickX / rect.width));
    handleSeek(pct * totalDuration);
  }, [totalDuration]);

  // Handle timeline track touch for mobile scrubbing (Poco F6 / Android / iOS)
  const handleTrackTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (!e.touches[0]) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const touchX = e.touches[0].clientX - rect.left;
    const pct = Math.max(0, Math.min(1, touchX / rect.width));
    liveAudioEngine.resume();
    handleSeek(pct * totalDuration);
  }, [totalDuration]);

  const handleTrackTouchMove = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (!e.touches[0]) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const touchX = e.touches[0].clientX - rect.left;
    const xPct = Math.max(0, Math.min(100, (touchX / rect.width) * 100));
    const timeSec = (xPct / 100) * totalDuration;
    handleSeek(timeSec);
  }, [totalDuration]);

  // Handle hover scrub move
  const handleTrackMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const xPct = Math.max(0, Math.min(100, (x / rect.width) * 100));
    const timeSec = (xPct / 100) * totalDuration;
    setHoverPosition({ xPct, timeSec });
  }, [totalDuration]);

  const handleTrackMouseLeave = useCallback(() => {
    setHoverPosition(null);
  }, []);

  // Drag handlers
  const handleCardDragStart = useCallback((idx: number, e: React.DragEvent) => {
    e.stopPropagation();
    setDraggedIdx(idx);
    e.dataTransfer.setData('text/plain', String(idx));
    e.dataTransfer.effectAllowed = 'move';
  }, []);

  const handleCardDragOver = useCallback((idx: number, e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIdx !== idx) setDragOverIdx(idx);
  }, [dragOverIdx]);

  const handleCardDragLeave = useCallback(() => {
    setDragOverIdx(null);
  }, []);

  const handleCardDrop = useCallback((idx: number, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const fromIdx = Number(e.dataTransfer.getData('text/plain'));
    setDraggedIdx(null);
    setDragOverIdx(null);
    if (!isNaN(fromIdx) && fromIdx !== idx) {
      onMoveTimelineItemOrder(fromIdx, idx);
      toast.showSuccess(`Przestawiono ujęcie na pozycję #${idx + 1}`);
    }
  }, [onMoveTimelineItemOrder, toast]);

  const handleCardSelect = useCallback((id: string, start: number) => {
    setSelectedItemId(id);
    handleSeek(start);
  }, []);

  return (
    <div className="h-full w-full flex flex-col overflow-y-auto md:overflow-hidden bg-[#121214] text-zinc-100 select-none p-1.5 gap-1.5">
      {/* TOP ROW: CapCut 3-Panel Layout (Resource Browser + Player + Inspector) */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-1.5 md:overflow-hidden">
        {/* Quadrant 1: Left Resource Browser */}
        <div className="w-full md:w-[320px] lg:w-[370px] shrink-0 h-44 md:h-full overflow-hidden">
          <CapCutResourceBrowser
            project={project}
            activePreset={beautyGrade.preset}
            onSelectFilter={handleApplyBeautyPreset}
            onAddMediaClick={() => onNavigateTab('media')}
            onOpenVoiceRecorder={onOpenVoiceRecorder}
            onOpenBeatSync={onOpenBeatSync}
            onOpenAutoCaptions={onOpenAutoCaptions}
            onAddClipToTimeline={(clip) => {
              if (onUpdateTimelineItems) {
                const newItem: TimelineItem = {
                  id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  clipId: clip.id,
                  trackId: 'v1',
                  sourceStart: 0,
                  sourceEnd: clip.duration,
                  timelineStart: totalDuration,
                  duration: clip.duration,
                  speed: 1.0,
                  volume: 1.0,
                  fadeIn: 0,
                  fadeOut: 0,
                  muted: false,
                  scale: 1.0,
                  rotation: 0
                };
                onUpdateTimelineItems([...sortedItems, newItem]);
                toast.showSuccess(`Dodano "${clip.name}" do osi czasu.`);
              }
            }}
          />
        </div>

        {/* Quadrant 2: Center Player Monitor */}
        <div 
          ref={playerContainerRef}
          className={`flex-1 min-w-0 min-h-[240px] md:min-h-0 bg-[#18181b] border border-[#27272a] rounded-lg flex flex-col overflow-hidden relative ${
            isFullscreen ? 'fixed inset-0 z-50 rounded-none border-none justify-center p-2 bg-black' : ''
          }`}
        >
          {/* Player Header */}
          <div className="h-7 px-3 border-b border-[#27272a] bg-[#141417] flex items-center justify-between shrink-0 text-xs font-semibold text-zinc-300 relative">
            <div className="flex items-center gap-2">
              <span>Podgląd</span>
              <span className="text-[10px] font-mono tabular-nums text-[#00e5cc] bg-[#00e5cc]/10 px-1.5 py-0.5 rounded border border-[#00e5cc]/30">
                {aspectMode}
              </span>
            </div>
            <div ref={playerMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setIsPlayerMenuOpen((prev) => !prev)}
                className={`px-2 py-0.5 rounded border text-xs flex items-center gap-1 transition-colors cursor-pointer ${
                  isPlayerMenuOpen
                    ? 'bg-[#27272a] border-[#00e5cc]/60 text-[#00e5cc]'
                    : 'border-transparent text-zinc-400 hover:text-white hover:bg-[#222226]'
                }`}
                title="Opcje okna podglądu"
                aria-label="Opcje okna podglądu"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {isPlayerMenuOpen && (
                <div className="absolute right-0 top-7 w-60 bg-[#18181b] border border-[#27272a] rounded-xl shadow-2xl p-2 z-50 space-y-2 text-xs">
                  <div>
                    <div className="text-[10px] font-mono uppercase text-zinc-500 px-1.5 pb-1">Proporcje kadru</div>
                    <div className="grid grid-cols-4 gap-1">
                      {(['16:9', '9:16', '4:3', '1:1'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => {
                            setAspectMode(mode);
                            setIsPlayerMenuOpen(false);
                          }}
                          className={`py-1 rounded font-mono text-[11px] cursor-pointer transition-colors ${
                            aspectMode === mode
                              ? 'bg-[#00e5cc] text-[#09090b] font-bold'
                              : 'bg-[#222226] text-zinc-300 hover:text-white'
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-[#27272a] pt-2">
                    <div className="text-[10px] font-mono uppercase text-zinc-500 px-1.5 pb-1">Tryb dopasowania</div>
                    <div className="grid grid-cols-3 gap-1">
                      {[
                        { id: 'fit', label: 'Dopasuj' },
                        { id: 'blur', label: 'Rozmycie' },
                        { id: 'fill', label: 'Wypełnij' }
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setFitStyle(m.id as 'fit' | 'blur' | 'fill');
                            setIsPlayerMenuOpen(false);
                          }}
                          className={`py-1 rounded text-[11px] cursor-pointer transition-colors ${
                            fitStyle === m.id
                              ? 'bg-[#00e5cc] text-[#09090b] font-bold'
                              : 'bg-[#222226] text-zinc-300 hover:text-white'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-[#27272a] pt-2 space-y-1">
                    <button
                      type="button"
                      onClick={() => setShowSubtitlesPreview((prev) => !prev)}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-[#222226] text-zinc-200 cursor-pointer transition-colors"
                    >
                      <span>Napisy na podglądzie</span>
                      <span className={`text-[10px] font-mono font-bold ${showSubtitlesPreview ? 'text-[#00e5cc]' : 'text-zinc-500'}`}>
                        {showSubtitlesPreview ? 'WŁ' : 'WYŁ'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowHudOverlay((prev) => !prev)}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-[#222226] text-zinc-200 cursor-pointer transition-colors"
                    >
                      <span>Nakładka FPS & Klatka</span>
                      <span className={`text-[10px] font-mono font-bold ${showHudOverlay ? 'text-[#00e5cc]' : 'text-zinc-500'}`}>
                        {showHudOverlay ? 'WŁ' : 'WYŁ'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlayerMenuOpen(false);
                        toggleFullscreen();
                      }}
                      className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-[#222226] text-zinc-200 cursor-pointer transition-colors"
                    >
                      <span>{isFullscreen ? 'Zamknij pełny ekran' : 'Pełny ekran'}</span>
                      <Maximize2 className="w-3.5 h-3.5 text-zinc-400" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Viewport with Aspect Ratio constraint */}
          <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden bg-[#09090b] relative select-none p-2">
            <div
              className={`relative h-full max-h-full max-w-full flex items-center justify-center overflow-hidden bg-black rounded-md border border-[#27272a]/70 shadow-2xl ${
                aspectMode === '9:16'
                  ? 'aspect-[9/16]'
                  : aspectMode === '1:1'
                  ? 'aspect-square'
                  : aspectMode === '4:3'
                  ? 'aspect-[4/3]'
                  : 'aspect-video w-full'
              }`}
            >
              {/* Cinematic Ambient Blur Background for mixed horizontal/vertical clips */}
              {fitStyle === 'blur' && (activeMediaSourceUrl || activeClip?.thumbnailUrl) && (
                <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none">
                  {activeClip?.type === 'image' ? (
                    <img
                      src={(activeMediaSourceUrl || activeClip.thumbnailUrl) || undefined}
                      alt=""
                      className="w-full h-full object-cover filter blur-3xl opacity-45 scale-125"
                    />
                  ) : activeMediaSourceUrl ? (
                    <video
                      src={activeMediaSourceUrl}
                      muted
                      playsInline
                      className="w-full h-full object-cover filter blur-3xl opacity-45 scale-125"
                    />
                  ) : null}
                </div>
              )}

              {/* Video Element with Real-Time GPU Color Grading & Per-Clip Transforms */}
              <video
                ref={videoRef}
                playsInline
                style={{ filter: combinedMediaFilter, transform: activeMediaTransform }}
                className={`relative z-10 w-full h-full pointer-events-none transition-all duration-150 ${
                  activeClip?.type === 'video' ? 'block opacity-100' : 'hidden opacity-0'
                } ${
                  effectiveFitMode === 'fill' ? 'object-cover' : effectiveFitMode === 'original' ? 'object-none' : 'object-contain'
                }`}
                onLoadedMetadata={() => {
                  if (videoRef.current && activeTimelineItem) {
                    const timeInItem = Math.max(0, currentTime - activeTimelineItem.timelineStart);
                    const target = activeTimelineItem.sourceStart + (timeInItem * (activeTimelineItem.speed || 1));
                    if (Number.isFinite(target) && videoRef.current.readyState >= 1) {
                      try { videoRef.current.currentTime = target; } catch (e) {}
                    }
                  }
                }}
                onError={() => {
                  if (activeClip) {
                    console.warn('[MontageView] Video element error, resolving fresh media URL for clip:', activeClip.name);
                    resolveClipUrl(activeClip);
                  }
                }}
              />

              {/* Photo Element with Color Grading & Per-Clip Transforms */}
              {(activeMediaSourceUrl || activeClip?.thumbnailUrl) && (
                <img
                  src={(activeMediaSourceUrl || activeClip?.thumbnailUrl) || undefined}
                  alt={activeClip?.name || 'Zdjęcie'}
                  style={{ filter: combinedMediaFilter, transform: activeMediaTransform }}
                  className={`relative z-10 w-full h-full pointer-events-none transition-all duration-150 ${
                    activeClip?.type === 'image' ? 'block opacity-100' : 'hidden opacity-0'
                  } ${
                    effectiveFitMode === 'fill' ? 'object-cover' : effectiveFitMode === 'original' ? 'object-none' : 'object-contain'
                  }`}
                />
              )}

              {/* Empty Timeline Helper */}
              {!activeClip && (
                <div className="relative z-10 flex flex-col items-center justify-center text-center px-6 text-zinc-500 space-y-2">
                  <Film className="w-8 h-8 text-zinc-600" />
                  <p className="text-xs font-medium text-zinc-400">Dodaj klipy na oś czasu z panelu Media, aby rozpocząć montaż.</p>
                </div>
              )}

              {/* Cinematic Vignette Overlay Layer */}
              {beautyGrade.enabled && beautyGrade.vignette > 0 && (
                <div 
                  className="absolute inset-0 z-20 pointer-events-none transition-opacity duration-300"
                  style={{
                    background: `radial-gradient(circle at center, transparent ${Math.max(20, 100 - beautyGrade.vignette * 0.7)}%, rgba(0, 0, 0, ${(beautyGrade.vignette / 100) * 0.85}) 100%)`
                  }}
                />
              )}

              {/* Studio Beauty Skin Glow & Soft Diffuse Overlay Layer */}
              {beautyGrade.enabled && beautyGrade.skinGlow > 0 && (
                <div 
                  className="absolute inset-0 z-20 pointer-events-none mix-blend-screen transition-opacity duration-300"
                  style={{
                    opacity: (beautyGrade.skinGlow / 100) * 0.35,
                    background: 'radial-gradient(ellipse at 50% 40%, rgba(255, 237, 213, 0.5) 0%, rgba(254, 215, 170, 0.2) 40%, transparent 75%)'
                  }}
                />
              )}

              {/* Offscreen Audio Pool Host */}
              <div
                ref={offscreenAudioHostRef}
                style={{ position: 'fixed', bottom: 0, right: 0, width: 16, height: 16, opacity: 0.001, pointerEvents: 'none', zIndex: -9999 }}
                aria-hidden="true"
              />

              {/* Live Subtitles / TextLayers Overlay */}
              {showSubtitlesPreview && activeTextLayers.length > 0 && (
                <div className="absolute inset-0 z-30 pointer-events-none">
                  {activeTextLayers.map((tl) => {
                    const topPct = Math.max(8, Math.min(92, (tl.position?.y ?? 0.82) * 100));
                    const leftPct = Math.max(10, Math.min(90, (tl.position?.x ?? 0.5) * 100));
                    const isKaraoke = tl.style === 'karaoke_glow';
                    return (
                      <div
                        key={tl.id}
                        style={{
                          top: `${topPct}%`,
                          left: `${leftPct}%`,
                          transform: 'translate(-50%, -50%)'
                        }}
                        className="absolute max-w-[88%] text-center px-3"
                      >
                        <span
                          style={{
                            color: tl.color || '#ffffff',
                            backgroundColor: tl.backgroundColor || (isKaraoke ? 'rgba(9, 9, 11, 0.78)' : 'rgba(9, 9, 11, 0.65)'),
                            fontSize: `${Math.max(13, Math.min(28, (tl.fontSize || 24) * 0.58))}px`,
                            fontWeight: tl.fontWeight || 'bold',
                            textShadow: tl.outlineColor ? `0 0 6px ${tl.outlineColor}, 0 2px 6px rgba(0,0,0,0.95)` : '0 2px 6px rgba(0,0,0,0.95)'
                          }}
                          className={`inline-block px-3 py-1 rounded-lg leading-snug tracking-wide ${
                            isKaraoke ? 'border border-[#00e5cc]/50 shadow-[0_0_14px_rgba(0,229,204,0.25)]' : ''
                          }`}
                        >
                          {tl.wordsTiming && tl.wordsTiming.length > 0
                            ? tl.wordsTiming.map((wt, wi) => {
                                const isSpoken = currentTime >= wt.start && currentTime <= wt.end + 0.15;
                                return (
                                  <span
                                    key={wi}
                                    className={isSpoken ? 'text-[#00e5cc] font-extrabold transition-colors' : 'transition-colors'}
                                  >
                                    {wt.word}{' '}
                                  </span>
                                );
                              })
                            : tl.text}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Dedication Overlay Preview */}
              {activeDedication && (
                <div className="absolute inset-x-4 bottom-14 z-30 flex justify-center pointer-events-none animate-in fade-in duration-300">
                  <div className="bg-black/85 backdrop-blur-xl border border-[#00e5cc]/40 rounded-2xl px-6 py-4 max-w-xl text-center shadow-2xl space-y-1">
                    {activeDedication.title && (
                      <span className="text-[10px] sm:text-xs font-mono font-bold tracking-widest text-[#00e5cc] uppercase block">
                        {activeDedication.title}
                      </span>
                    )}
                    <p className="text-white text-xs sm:text-sm font-sans italic tracking-wide leading-relaxed">
                      „{activeDedication.text}”
                    </p>
                    {activeDedication.author && (
                      <div className="text-[#00e5cc]/80 text-[10px] font-mono font-medium tracking-wider pt-0.5">
                        — {activeDedication.author} —
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Intro / Scene Title Card Overlay */}
              {activeTitleCard && (
                <div 
                  className="absolute inset-0 z-30 flex flex-col items-center justify-center p-8 transition-opacity duration-300 pointer-events-none"
                  style={{
                    background: activeTitleCard.backgroundColor === 'gradient'
                      ? 'linear-gradient(135deg, #18181b 0%, #09090b 100%)'
                      : activeTitleCard.backgroundColor || 'rgba(0, 0, 0, 0.85)'
                  }}
                >
                  <h3 className="text-xl sm:text-3xl font-extrabold text-white tracking-widest uppercase text-center mb-2 font-sans">
                    {activeTitleCard.text}
                  </h3>
                  {activeTitleCard.subtitle && (
                    <p className="text-xs sm:text-sm font-sans tracking-wide text-[#00e5cc] text-center">
                      {activeTitleCard.subtitle}
                    </p>
                  )}
                </div>
              )}

              {/* Outro Card Overlay */}
              {activeOutroCard && (
                <div
                  className="absolute inset-0 z-30 flex flex-col items-center justify-center p-8 transition-opacity duration-300 pointer-events-none"
                  style={{
                    background: activeOutroCard.backgroundColor === 'gradient'
                      ? 'linear-gradient(135deg, #18181b 0%, #09090b 100%)'
                      : activeOutroCard.backgroundColor || 'rgba(9, 9, 11, 0.9)'
                  }}
                >
                  <h3 className="text-xl sm:text-3xl font-extrabold text-white tracking-widest uppercase text-center mb-2 font-sans">
                    {activeOutroCard.text}
                  </h3>
                  {activeOutroCard.subtitle && (
                    <p className="text-xs sm:text-sm font-sans tracking-wide text-[#00e5cc] text-center">
                      {activeOutroCard.subtitle}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Active Clip & Proxy Mode Status Badge */}
            {showHudOverlay && activeClip && (
              <div className="absolute top-3 left-3 z-20 flex items-center gap-2 flex-wrap">
                <div className="bg-black/80 backdrop-blur-md px-3 py-1 rounded-lg border border-white/10 text-xs font-mono text-white flex items-center gap-2 shadow-lg">
                  <span className="w-2 h-2 rounded-full bg-[#00e5cc]" />
                  <span className="font-semibold truncate max-w-[130px] sm:max-w-[200px]">{activeClip.name}</span>
                </div>

                <div className={`px-2.5 py-1 rounded-lg backdrop-blur-md border text-[10px] font-mono font-bold flex items-center gap-1.5 shadow-lg ${
                  isPlayingProxy 
                    ? 'bg-[#00e5cc]/15 border-[#00e5cc]/50 text-[#00e5cc]' 
                    : 'bg-[#18181b]/90 border-[#27272a] text-zinc-300'
                }`}>
                  {isPlayingProxy ? (
                    <>
                      <Zap className="w-3 h-3 text-[#00e5cc]" />
                      <span>PROXY 720p</span>
                    </>
                  ) : (
                    <>
                      <Film className="w-3 h-3 text-emerald-400" />
                      <span>ORYGINAŁ</span>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Hardware Performance & Frame Overlay */}
            {showHudOverlay && (
              <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
                <div className="bg-black/80 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/10 text-[10px] font-mono tabular-nums text-zinc-300 hidden sm:flex items-center gap-2 shadow-lg">
                  <span className={systemMetrics.currentFps >= 50 ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                    {systemMetrics.currentFps} FPS
                  </span>
                  <span>•</span>
                  <span>OBCIĄŻENIE: {systemMetrics.memoryPressureScore}%</span>
                </div>
                <div className="bg-black/80 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/10 text-[11px] font-mono tabular-nums text-[#00e5cc] shadow-lg">
                  KLATKA #{currentFrameIndex} • {formatTimePrecise(currentTime)}
                </div>
              </div>
            )}
          </div>

            {/* Transport Control Bar (CapCut Desktop PC/Mac Pro Style) */}
            <div className="w-full bg-[#18181b] border-t border-[#27272a] px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0 select-none">
              {/* Transport Buttons */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  onClick={handleStop}
                  className="p-2 rounded-md bg-[#222226] hover:bg-[#2e2e33] text-zinc-300 hover:text-white transition-colors cursor-pointer border border-[#3f3f46]/30 flex items-center justify-center"
                  title="Stop (Reset do początku)"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>

                <button
                  onClick={() => handleSkip(-5)}
                  className="px-2 py-1 rounded-md bg-[#222226] hover:bg-[#2e2e33] text-zinc-300 hover:text-white transition-colors cursor-pointer text-xs font-mono font-bold border border-[#3f3f46]/30 flex items-center justify-center"
                  title="Cofnij o 5 sekund"
                >
                  -5s
                </button>

                <button
                  onClick={() => handleStepFrames(-1)}
                  className="px-2 py-1 rounded-md bg-[#222226] hover:bg-[#2e2e33] text-zinc-300 hover:text-white transition-colors cursor-pointer font-mono text-xs border border-[#3f3f46]/30 flex items-center justify-center"
                  title="Cofnij o 1 klatkę"
                >
                  -1 kl.
                </button>

                <button
                  onClick={handlePlayToggle}
                  className="px-4 py-1.5 rounded-md bg-[#00e5cc] hover:bg-[#00c5b5] text-black font-extrabold flex items-center gap-1.5 transition-all shadow-[0_0_12px_rgba(0,229,204,0.3)] cursor-pointer"
                  title={isPlaying ? 'Pauza (Spacja)' : 'Odtwórz (Spacja)'}
                >
                  {isPlaying ? <Pause className="w-4 h-4 fill-black" /> : <Play className="w-4 h-4 fill-black" />}
                  <span className="text-xs uppercase font-mono tracking-wider font-bold">{isPlaying ? 'PAUZA' : 'PLAY'}</span>
                </button>

                <button
                  onClick={() => handleStepFrames(1)}
                  className="px-2 py-1 rounded-md bg-[#222226] hover:bg-[#2e2e33] text-zinc-300 hover:text-white transition-colors cursor-pointer font-mono text-xs border border-[#3f3f46]/30 flex items-center justify-center"
                  title="Następna klatka (+1)"
                >
                  +1 kl.
                </button>

                <button
                  onClick={() => handleSkip(5)}
                  className="px-2 py-1 rounded-md bg-[#222226] hover:bg-[#2e2e33] text-zinc-300 hover:text-white transition-colors cursor-pointer text-xs font-mono font-bold border border-[#3f3f46]/30 flex items-center justify-center"
                  title="Przewiń o 5 sekund"
                >
                  +5s
                </button>

                {/* Razor Blade / Split at Playhead Button */}
                {onSplitTimelineItem && (
                  <button
                    onClick={handleSplitAtPlayhead}
                    className="px-2.5 py-1 bg-[#222226] hover:bg-[#2e2e33] border border-[#00e5cc]/50 hover:border-[#00e5cc] text-[#00e5cc] rounded-md text-xs font-mono font-bold flex items-center gap-1.5 transition cursor-pointer shadow-sm"
                    title="Rozetnij ujęcie w miejscu suwaka czasu (Skrót klawiszowy: S lub B)"
                  >
                    <Scissors className="w-3.5 h-3.5 text-[#00e5cc]" />
                    <span>Rozetnij (B)</span>
                  </button>
                )}
              </div>

              {/* Timecode Display */}
              <div className="font-mono text-xs tabular-nums text-zinc-200 flex items-center gap-1.5 bg-[#141417] px-3 py-1 rounded-md border border-[#27272a] shrink-0">
                <Clock className="w-3.5 h-3.5 text-[#00e5cc]" />
                <span className="text-[#00e5cc] font-bold">{formatTimePrecise(currentTime)}</span>
                <span className="text-zinc-600">/</span>
                <span className="text-zinc-400">{formatTimeSimple(totalDuration)}</span>
              </div>

              {/* Aspect Ratio, Fit Mode, Proxy Mode & Volume Controls */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {/* Proxy Preview Toggle Button */}
                <button
                  type="button"
                  onClick={() => {
                    const next = !useProxyPreview;
                    setUseProxyPreview(next);
                    toast.showInfo(next ? 'Włączono tryb podglądu PROXY (płynny montaż).' : 'Włączono tryb podglądu PEŁNEJ JAKOŚCI (oryginał).');
                  }}
                  className={`px-2.5 py-1 rounded-md border text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                    useProxyPreview
                      ? 'bg-[#00e5cc]/15 border-[#00e5cc]/60 text-[#00e5cc] shadow-[0_0_8px_rgba(0,229,204,0.2)]'
                      : 'bg-[#141417] border-[#27272a] text-zinc-400 hover:text-white'
                  }`}
                  title={useProxyPreview ? 'Podgląd Proxy aktywny (płynny montaż 720p). Kliknij, aby przełączyć na pełną jakość oryginału.' : 'Podgląd w pełnej jakości. Kliknij, aby przełączyć na lekkie Proxy.'}
                >
                  <Zap className={`w-3.5 h-3.5 ${useProxyPreview ? 'text-[#00e5cc]' : 'text-zinc-500'}`} />
                  <span>PROXY: {useProxyPreview ? 'WŁ' : 'WYŁ'}</span>
                </button>

                {/* Aspect Switcher */}
                <div className="flex items-center gap-0.5 bg-[#141417] p-0.5 rounded-md border border-[#27272a] text-xs font-mono tabular-nums">
                  {(['16:9', '9:16', '1:1'] as const).map(mode => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setAspectMode(mode)}
                      className={`px-2 py-0.5 rounded transition-colors cursor-pointer text-xs ${
                        aspectMode === mode ? 'bg-[#27272a] text-[#00e5cc] font-bold shadow' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>

                {/* Studio Efektów Piękna & Color Studio Button */}
                <button
                  type="button"
                  onClick={() => setIsBeautyStudioOpen(!isBeautyStudioOpen)}
                  className={`px-2.5 py-1 rounded-md border text-xs font-mono font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                    beautyGrade.enabled
                      ? 'bg-[#00e5cc]/15 border-[#00e5cc]/60 text-[#00e5cc]'
                      : 'bg-[#141417] border-[#27272a] text-zinc-400 hover:text-white'
                  }`}
                  title="Otwórz Studio Kolorów, Wygładzania Cery i Kinowych LUTów"
                >
                  <Sparkles className={`w-3.5 h-3.5 ${beautyGrade.enabled ? 'text-[#00e5cc]' : 'text-zinc-400'}`} />
                  <span>KOLOR: {beautyGrade.enabled ? 'WŁ' : 'WYŁ'}</span>
                </button>

                {/* Framing Fit Mode */}
                <button
                  type="button"
                  onClick={() => {
                    const next = fitStyle === 'fit' ? 'blur' : (fitStyle === 'blur' ? 'fill' : 'fit');
                    setFitStyle(next);
                  }}
                  className="px-2.5 py-1 bg-[#141417] border border-[#27272a] rounded-md text-xs font-mono text-zinc-300 flex items-center gap-1.5 hover:border-zinc-500 cursor-pointer whitespace-nowrap"
                  title="Przełącz styl kadrowania: Dopasuj, Kinowe Rozmycie tła lub Wypełnij"
                >
                  <Eye className="w-3.5 h-3.5 text-[#00e5cc]" />
                  <span className="font-bold text-[11px]">
                    {fitStyle === 'fit' ? 'Dopasuj' : fitStyle === 'blur' ? 'Rozmyte tło' : 'Wypełnij'}
                  </span>
                </button>

                {/* Volume & Mute with Real-Time VU Meter */}
                <div className="flex items-center gap-1.5 bg-[#141417] px-2.5 py-1 rounded-md border border-[#27272a]">
                  <button
                    type="button"
                    onClick={() => setIsMuted(!isMuted)}
                    className="text-zinc-400 hover:text-white cursor-pointer"
                    title={isMuted ? 'Wyłącz wyciszenie' : 'Wycisz dźwięk'}
                  >
                    {isMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-[#00e5cc]" />}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={(e) => {
                      setVolume(parseFloat(e.target.value));
                      if (isMuted) setIsMuted(false);
                    }}
                    className="w-12 sm:w-16 accent-[#00e5cc] cursor-pointer"
                  />
                  <AudioVuMeter isPlaying={isPlaying} isMuted={isMuted} className="hidden xs:flex border-none !p-0 !bg-transparent" />
                </div>

                {/* Fullscreen Button */}
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="p-1.5 rounded-md bg-[#141417] hover:bg-[#27272a] text-zinc-400 hover:text-white border border-[#27272a] transition-colors cursor-pointer"
                  title="Pełny ekran"
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {/* Quadrant 3: Right Inspector / Details Panel */}
          <div className="w-full md:w-[300px] lg:w-[340px] xl:w-[370px] shrink-0 h-56 md:h-full overflow-hidden">
            <CapCutInspectorPanel
              selectedItem={selectedItem || null}
              selectedClip={selectedClip || null}
              project={project}
              fps={targetFps}
              canMovePrev={Boolean(selectedItem && sortedItems.findIndex(i => i.id === selectedItem.id) > 0)}
              canMoveNext={Boolean(selectedItem && sortedItems.findIndex(i => i.id === selectedItem.id) < sortedItems.length - 1)}
              onUpdateTimelineItem={onUpdateTimelineItem}
              onDeleteTimelineItem={onDeleteTimelineItem}
              onMoveOrder={handleMoveOrder}
              onSplitClip={onSplitTimelineItem ? handleSplitAtPlayhead : undefined}
              onDuplicateClip={onUpdateTimelineItems ? handleDuplicateSelectedClip : undefined}
              onSeekToClipStart={selectedItem ? () => handleSeek(selectedItem.timelineStart) : undefined}
              onTrimChange={handleTrimChange}
              onStepTrim={handleStepTrim}
              onPhotoDurationChange={handlePhotoDurationChange}
              onApplyDurationToAllImages={handleApplyDurationToAllImages}
              onOpenBeautyStudio={() => setIsBeautyStudioOpen(true)}
            />
          </div>
        </div>

            {/* Studio Kolorów i Efektów Piękna (Interactive Beauty & Color Grading Drawer) */}
            {isBeautyStudioOpen && (
              <div className="w-full bg-[#18181b] border border-[#00e5cc]/35 rounded-xl p-4 sm:p-5 text-xs animate-fadeIn space-y-4 shadow-2xl shrink-0 max-h-80 overflow-y-auto custom-scrollbar">
                {/* Drawer Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#27272a]">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-[#00e5cc]/15 border border-[#00e5cc]/40 flex items-center justify-center">
                      <Sparkles className="w-4 h-4 text-[#00e5cc]" />
                    </div>
                    <div>
                      <h4 className="text-white font-bold text-sm tracking-tight flex items-center gap-2">
                        Studio Kolorów & Efektów Piękna
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-[#00e5cc]/15 text-[#00e5cc] border border-[#00e5cc]/30">
                          GPU 4K Real-Time
                        </span>
                      </h4>
                      <p className="text-[11px] text-zinc-400">
                        Wygładzanie cery, kinowy blask, zaawansowane LUTy i korekcja barwna
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        const next = !beautyGrade.enabled;
                        setBeautyGrade(prev => ({ ...prev, enabled: next }));
                        toast.showInfo(next ? 'Włączono efekty kolorystyczne i piękna.' : 'Wyłączono efekty (oryginał).');
                      }}
                      className={`px-3 py-1.5 rounded-lg font-mono font-bold text-xs cursor-pointer transition flex items-center gap-1.5 border ${
                        beautyGrade.enabled
                          ? 'bg-[#00e5cc]/15 border-[#00e5cc]/50 text-[#00e5cc]'
                          : 'bg-[#141417] border-[#27272a] text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{beautyGrade.enabled ? 'EFEKTY: WŁ' : 'EFEKTY: WYŁ'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleApplyBeautyPreset('beauty_glow')}
                      className="px-3 py-1.5 rounded-lg font-mono font-bold text-xs bg-[#00e5cc] hover:bg-[#14f3db] text-[#09090b] cursor-pointer transition flex items-center gap-1.5"
                      title="Automatycznie ustaw idealny balans wygładzenia, blasku i ciepła cery"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      <span>Auto Piękno</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleApplyBeautyPreset('none')}
                      className="px-2.5 py-1.5 rounded-lg font-mono text-xs bg-[#141417] hover:bg-[#222226] border border-[#27272a] text-zinc-400 hover:text-white cursor-pointer transition"
                      title="Zresetuj wszystkie suwaki i wyłącz filtry"
                    >
                      Reset
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsBeautyStudioOpen(false)}
                      className="p-1.5 rounded-lg bg-[#141417] hover:bg-[#222226] border border-[#27272a] text-zinc-400 hover:text-white cursor-pointer transition"
                      title="Zamknij panel kolorów"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Preset Cards Grid */}
                <div>
                  <label className="text-[11px] font-mono text-zinc-400 uppercase tracking-wider block mb-2 font-semibold">
                    Kinowe Style & Presety Piękna
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-9 gap-2">
                    {(Object.keys(BEAUTY_PRESETS) as BeautyPreset[]).map((key) => {
                      const p = BEAUTY_PRESETS[key];
                      const isSelected = beautyGrade.enabled && beautyGrade.preset === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handleApplyBeautyPreset(key)}
                          className={`p-2.5 rounded-xl border flex flex-col items-center text-center gap-1.5 transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-[#00e5cc]/15 border-[#00e5cc] text-white shadow-[0_0_12px_rgba(0,229,204,0.2)]'
                              : 'bg-[#141417] hover:bg-[#222226] border-[#27272a] text-zinc-300'
                          }`}
                        >
                          {key === 'none' ? (
                            <Ban className="w-4 h-4 text-zinc-400 my-0.5" />
                          ) : (
                            <Palette className={`w-4 h-4 my-0.5 ${isSelected ? 'text-[#00e5cc]' : 'text-zinc-400'}`} />
                          )}
                          <span className="font-bold text-[11px] leading-tight truncate w-full">{p.name}</span>
                          <span className="text-[9px] text-zinc-400 line-clamp-2 leading-tight">{p.desc}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Sliders Control Panel */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-[#27272a]">
                  {[
                    { key: 'skinGlow', label: 'Blask & Wygładzenie Cery', min: 0, max: 100, suffix: '%', icon: Sparkles },
                    { key: 'brightness', label: 'Ekspozycja / Jasność', min: 80, max: 140, suffix: '%', icon: Sun },
                    { key: 'contrast', label: 'Kontrast Kinowy', min: 80, max: 150, suffix: '%', icon: Contrast },
                    { key: 'saturation', label: 'Nasycenie Barw', min: 0, max: 200, suffix: '%', icon: Palette },
                    { key: 'warmth', label: 'Temperatura Barwowa', min: -50, max: 50, suffix: '', icon: Flame },
                    { key: 'vignette', label: 'Winieta Kinowa', min: 0, max: 100, suffix: '%', icon: Eye },
                    { key: 'sharpness', label: 'Ostrość Krawędzi', min: 0, max: 100, suffix: '%', icon: SlidersHorizontal }
                  ].map((slider) => {
                    const Icon = slider.icon;
                    const val = beautyGrade[slider.key as keyof BeautyGradeSettings] as number;
                    return (
                      <div key={slider.key} className="bg-[#141417] p-3 rounded-xl border border-[#27272a] space-y-1.5">
                        <div className="flex justify-between text-zinc-300 font-mono text-[11px]">
                          <span className="flex items-center gap-1.5">
                            <Icon className="w-3.5 h-3.5 text-[#00e5cc]" />
                            {slider.label}
                          </span>
                          <span className="font-bold text-[#00e5cc] tabular-nums">
                            {slider.key === 'warmth' && val > 0 ? `+${val}` : `${val}${slider.suffix}`}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={slider.min}
                          max={slider.max}
                          value={val}
                          onChange={(e) =>
                            setBeautyGrade((prev) => ({
                              ...prev,
                              enabled: true,
                              [slider.key]: parseInt(e.target.value, 10)
                            }))
                          }
                          className="w-full accent-[#00e5cc] cursor-pointer"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Timeline 2.0 Sequence Section */}
          <div className="bg-[#18181b] border border-[#27272a] rounded-xl p-3 sm:p-4 shadow-xl space-y-2.5 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-zinc-400">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="uppercase flex items-center gap-1.5 text-white font-semibold tabular-nums">
                  <Layers className="w-4 h-4 text-[#00e5cc]" />
                  Oś Czasu ({sortedItems.length})
                </span>

                {/* Multi-Sequence Switcher Bar */}
                <div className="flex items-center gap-1.5 bg-[#121214] border border-[#27272a] rounded-lg px-2.5 py-1 text-xs font-mono">
                  <Film className="w-3.5 h-3.5 text-[#00e5cc]" />
                  <span className="text-zinc-500">Sekwencja:</span>
                  <select
                    value={project.activeSequenceId || (project.sequences && project.sequences[0]?.id) || 'default'}
                    onChange={(e) => onSwitchSequence?.(e.target.value)}
                    className="bg-transparent text-white font-bold focus:outline-none cursor-pointer"
                  >
                    {(project.sequences && project.sequences.length > 0 ? project.sequences : [
                      { id: 'default', name: 'Master 16:9', aspectRatio: '16:9' }
                    ]).map(seq => (
                      <option key={seq.id} value={seq.id} className="bg-[#18181b] text-white">
                        {seq.name} [{seq.aspectRatio}]
                      </option>
                    ))}
                  </select>
                </div>

                {/* New Sequence Button (Opens In-App Modal) */}
                {onCreateSequence && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewSeqName(`Sekwencja #${(project.sequences?.length || 1) + 1}`);
                      setNewSeqAspect(aspectMode === '9:16' || aspectMode === '1:1' ? aspectMode : '16:9');
                      setIsNewSeqModalOpen(true);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 bg-[#121214] hover:bg-[#222226] border border-[#27272a] text-zinc-300 hover:text-white rounded-lg text-xs font-mono cursor-pointer transition whitespace-nowrap"
                    title="Utwórz nową, czystą sekwencję montażową w bieżącym projekcie"
                  >
                    <Plus className="w-3 h-3 text-[#00e5cc]" />
                    <span>Nowa</span>
                  </button>
                )}

                {/* Duplicate Sequence Button */}
                {onDuplicateSequence && project.activeSequenceId && (
                  <button
                    type="button"
                    onClick={() => {
                      onDuplicateSequence(project.activeSequenceId!);
                      toast.showSuccess('Zduplikowano aktywną sekwencję montażową.');
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 bg-[#121214] hover:bg-[#222226] border border-[#27272a] text-zinc-300 hover:text-white rounded-lg text-xs font-mono cursor-pointer transition whitespace-nowrap"
                    title="Utwórz kopię roboczą aktywnej sekwencji"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Klonuj</span>
                  </button>
                )}

                {/* Smart Reflow 9:16 Button */}
                {onDuplicateSequence && (
                  <button
                    type="button"
                    onClick={() => {
                      const currentSeq = (project.sequences || []).find(s => s.id === project.activeSequenceId) || {
                        id: 'default',
                        name: 'Master 16:9',
                        aspectRatio: '16:9',
                        tracks: project.tracks,
                        timelineItems: project.timelineItems,
                        audioTracks: project.audioTracks,
                        textLayers: project.textLayers,
                        markers: project.markers,
                        createdAt: project.createdAt,
                        updatedAt: project.updatedAt
                      };
                      const reflowed = SequenceManager.smartReflow(currentSeq as any, '9:16', `${currentSeq.name} (Shorts / Reels 9:16)`);
                      if (onCreateSequence) {
                        onCreateSequence(reflowed.name, '9:16');
                        if (onUpdateTimelineItems) onUpdateTimelineItems(reflowed.timelineItems);
                      } else {
                        onDuplicateSequence(currentSeq.id, reflowed.name, '9:16');
                      }
                      setAspectMode('9:16');
                      toast.showSuccess('Smart Reflow 9:16: Wygenerowano pionową sekwencję Reels/Shorts!');
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 bg-[#00e5cc]/10 hover:bg-[#00e5cc]/20 border border-[#00e5cc]/40 text-[#00e5cc] rounded-lg text-xs font-mono font-bold cursor-pointer transition whitespace-nowrap"
                    title="Smart Reflow: automatycznie konwertuje całą sekwencję do pionowego formatu 9:16 dla TikTok / Reels"
                  >
                    <Smartphone className="w-3 h-3" />
                    <span>Smart Reflow 9:16</span>
                  </button>
                )}

                {/* Batch Proxy Generate for Timeline Button */}
                <button
                  type="button"
                  onClick={handleBatchGenerateTimelineProxies}
                  disabled={isGeneratingAllProxies}
                  className="flex items-center gap-1 px-2.5 py-1 bg-[#121214] hover:bg-[#222226] border border-[#27272a] hover:border-[#00e5cc]/40 text-zinc-300 hover:text-[#00e5cc] rounded-lg text-xs font-mono font-bold cursor-pointer transition disabled:opacity-50 whitespace-nowrap"
                  title="Wygeneruj pliki robocze Proxy 720p dla wszystkich filmów na osi czasu"
                >
                  <Zap className="w-3 h-3 text-[#00e5cc]" />
                  <span>{isGeneratingAllProxies ? 'Generowanie...' : 'Proxy dla Osi'}</span>
                </button>

                {/* Hidden Audio File Input */}
                <input 
                  type="file" 
                  ref={fileAudioInputRef} 
                  accept="audio/*" 
                  className="hidden" 
                  onChange={handleUploadAudioFile} 
                />

                {/* Add MP3 Music Button */}
                {onAddAudioTrack && (
                  <button
                    type="button"
                    onClick={() => fileAudioInputRef.current?.click()}
                    className="flex items-center gap-1.5 px-2.5 py-1 bg-[#121214] hover:bg-[#222226] border border-[#27272a] hover:border-emerald-500/50 text-zinc-200 rounded-lg transition-all cursor-pointer font-sans text-xs font-semibold whitespace-nowrap"
                    title="Wgraj własny plik dźwiękowy MP3, WAV lub M4A jako podkład muzyczny"
                  >
                    <Music className="w-3.5 h-3.5 text-emerald-400" />
                    <span>+ Wgraj MP3</span>
                  </button>
                )}

                {/* Record Voice Button */}
                {onOpenVoiceRecorder && (
                  <button
                    type="button"
                    onClick={onOpenVoiceRecorder}
                    className="flex items-center gap-1.5 px-2.5 py-1 bg-[#121214] hover:bg-[#222226] border border-[#27272a] hover:border-amber-500/50 text-zinc-200 rounded-lg transition-all cursor-pointer font-sans text-xs font-semibold whitespace-nowrap"
                    title="Nagraj własny głos lub lektora z mikrofonu"
                  >
                    <Mic className="w-3.5 h-3.5 text-amber-400" />
                    <span>+ Nagraj Głos</span>
                  </button>
                )}

                {/* Beat-Sync Button */}
                {onOpenBeatSync && (
                  <button
                    type="button"
                    onClick={onOpenBeatSync}
                    className="flex items-center gap-1.5 px-2.5 py-1 bg-[#00e5cc]/10 hover:bg-[#00e5cc]/20 border border-[#00e5cc]/40 text-[#00e5cc] rounded-lg transition-all cursor-pointer font-sans text-xs font-bold whitespace-nowrap"
                    title="Wykryj tempo BPM i automatycznie dopasuj cięcia do uderzeń muzyki"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>Beat-Sync</span>
                  </button>
                )}

                {/* Auto-Captions & Subtitles Button */}
                {onOpenAutoCaptions && (
                  <button
                    type="button"
                    onClick={onOpenAutoCaptions}
                    className="flex items-center gap-1.5 px-2.5 py-1 bg-[#00e5cc]/10 hover:bg-[#00e5cc]/20 border border-[#00e5cc]/40 text-[#00e5cc] rounded-lg transition-all cursor-pointer font-sans text-xs font-bold whitespace-nowrap"
                    title="Automatyczna transkrypcja mowy, napisy z audio filmu oraz edytor SRT"
                  >
                    <Type className="w-3.5 h-3.5" />
                    <span>Napisy & Auto-Captions</span>
                  </button>
                )}

                {/* Bulk Photo Duration Quick Setter */}
                <div className="flex items-center gap-1 bg-[#121214] px-2 py-1 rounded-lg border border-[#27272a] text-[11px]">
                  <Clock className="w-3 h-3 text-[#00e5cc]" />
                  <span className="text-zinc-500">Zdjęcia:</span>
                  {[2, 3, 5, 8].map(sec => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => handleApplyDurationToAllImages(sec)}
                      className="px-1.5 py-0.5 rounded hover:bg-[#00e5cc] hover:text-[#09090b] text-zinc-300 font-mono tabular-nums cursor-pointer transition"
                      title={`Ustaw czas ${sec}s dla wszystkich zdjęć w filmie`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>
              </div>

              {/* Timeline Zoom Controls */}
              <div className="flex items-center gap-1.5 bg-[#121214] p-1 rounded-lg border border-[#27272a]">
                <button
                  type="button"
                  onClick={() => setTimelineZoom(prev => Math.max(50, prev - 25))}
                  className="p-1 hover:text-white rounded cursor-pointer"
                  title="Pomniejsz oś czasu"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 text-[11px] font-bold text-white tabular-nums">{timelineZoom}%</span>
                <button
                  type="button"
                  onClick={() => setTimelineZoom(prev => Math.min(300, prev + 25))}
                  className="p-1 hover:text-white rounded cursor-pointer"
                  title="Powiększ oś czasu"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setTimelineZoom(100)}
                  className="px-1.5 py-0.5 text-[10px] text-[#00e5cc] hover:underline cursor-pointer"
                >
                  Reset
                </button>
              </div>
            </div>

            {/* CapCut Desktop Pro Secondary Quick Action Toolbar */}
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#141417] border border-[#27272a] rounded-lg text-xs font-mono text-zinc-300">
              <div className="flex items-center gap-1 sm:gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleSplitAtPlayhead}
                  className="flex items-center gap-1.5 px-2.5 py-1 bg-[#18181b] hover:bg-[#00e5cc] hover:text-[#09090b] border border-[#27272a] hover:border-[#00e5cc] rounded-md text-xs font-medium cursor-pointer transition whitespace-nowrap"
                  title="Rozetnij ujęcie w pozycji suwaka czasu (Skrót: B lub S)"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  <span className="font-semibold">Rozetnij</span>
                  <span className="text-[10px] opacity-70 font-mono hidden sm:inline">[B]</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!selectedItem) {
                      toast.showWarning('Zaznacz ujęcie, które chcesz usunąć z osi.');
                      return;
                    }
                    onDeleteTimelineItem(selectedItem.id);
                    toast.showInfo('Usunięto zaznaczone ujęcie z osi.');
                  }}
                  disabled={!selectedItem}
                  className="flex items-center gap-1.5 px-2.5 py-1 bg-[#18181b] hover:bg-rose-600 hover:text-white border border-[#27272a] hover:border-rose-500 rounded-md text-xs font-medium cursor-pointer transition disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
                  title="Usuń zaznaczone ujęcie z osi czasu (Skrót: Delete)"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                  <span className="font-semibold">Usuń</span>
                  <span className="text-[10px] text-zinc-500 font-mono hidden sm:inline">[Del]</span>
                </button>

                <button
                  type="button"
                  onClick={handleDuplicateSelectedClip}
                  disabled={!selectedItem || !onUpdateTimelineItems}
                  className="flex items-center gap-1.5 px-2.5 py-1 bg-[#18181b] hover:bg-[#222226] text-zinc-300 hover:text-white border border-[#27272a] rounded-md text-xs font-medium cursor-pointer transition disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
                  title="Zduplikuj wybrane ujęcie i wstaw na osi czasu"
                >
                  <Copy className="w-3.5 h-3.5 text-[#00e5cc]" />
                  <span className="font-semibold hidden sm:inline">Klonuj</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!selectedItem) {
                      toast.showWarning('Zaznacz ujęcie, aby obrócić kadr.');
                      return;
                    }
                    const nextRot = (((selectedItem.rotation || 0) + 90) % 360) as 0 | 90 | 180 | 270;
                    onUpdateTimelineItem(selectedItem.id, { rotation: nextRot });
                    toast.showSuccess(`Obrócono kadr do ${nextRot}°.`);
                  }}
                  disabled={!selectedItem}
                  className="flex items-center gap-1.5 px-2.5 py-1 bg-[#18181b] hover:bg-[#222226] text-zinc-300 hover:text-white border border-[#27272a] rounded-md text-xs font-medium cursor-pointer transition disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap"
                  title="Obróć zaznaczone ujęcie o 90 stopni"
                >
                  <RotateCw className="w-3.5 h-3.5 text-[#00e5cc]" />
                  <span className="font-semibold hidden sm:inline">Obróć 90°</span>
                </button>

                {selectedItem && (
                  <button
                    type="button"
                    onClick={() => handleSeek(selectedItem.timelineStart)}
                    className="flex items-center gap-1 px-2 py-1 bg-[#18181b] hover:bg-[#222226] text-zinc-400 hover:text-white border border-[#27272a] rounded-md text-xs cursor-pointer transition whitespace-nowrap"
                    title="Przejdź suwakiem czasu do początku zaznaczonego ujęcia"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 text-[#00e5cc]" />
                    <span className="text-[11px] hidden md:inline">Do początku ujęcia</span>
                  </button>
                )}
              </div>

              {/* Timecode & Frame Display */}
              <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] bg-[#18181b] px-2.5 py-1 rounded-md border border-[#27272a]">
                <span className="text-zinc-500">KADR:</span>
                <span className="text-[#00e5cc] font-bold">#{currentFrameIndex}</span>
                <span className="text-zinc-700">|</span>
                <span className="text-emerald-400 font-bold">{formatTimePrecise(currentTime)}</span>
                <span className="text-zinc-600">/</span>
                <span className="text-zinc-400">{formatTimePrecise(totalDuration)}</span>
              </div>
            </div>

            {/* Scrollable Track Container */}
            <div 
              ref={timelineTrackRef}
              onWheel={(e) => {
                if (e.ctrlKey || e.metaKey) {
                  e.preventDefault();
                  const delta = e.deltaY < 0 ? 15 : -15;
                  setTimelineZoom(prev => Math.max(50, Math.min(300, prev + delta)));
                  return;
                }
                if (timelineTrackRef.current && (e.shiftKey || Math.abs(e.deltaX) > 0 || Math.abs(e.deltaY) > 0)) {
                  if (!e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                    timelineTrackRef.current.scrollLeft += e.deltaY;
                  }
                }
              }}
              className="w-full overflow-x-auto overflow-y-hidden custom-scrollbar pb-1 select-none space-y-2"
            >
              {/* TRACK 1: VIDEO & PHOTO CLIPS */}
              <div 
                style={{ width: `${timelineZoom}%`, minWidth: '100%' }}
                onClick={handleTrackClick}
                onTouchStart={handleTrackTouchStart}
                onTouchMove={handleTrackTouchMove}
                onMouseMove={handleTrackMouseMove}
                onMouseLeave={handleTrackMouseLeave}
                className="relative h-20 bg-[#121214] rounded-xl border border-[#27272a] overflow-hidden flex cursor-pointer transition-[width] duration-150 shadow-inner"
              >
                {sortedItems.map((item, idx) => {
                  const clip = clipMap.get(item.clipId);
                  const widthPct = Math.max(3, (item.duration / Math.max(0.1, totalDuration)) * 100);
                  const isSelected = item.id === selectedItemId;
                  const isDraggingThis = draggedIdx === idx;
                  const isTargetingThis = dragOverIdx === idx;

                  return (
                    <TimelineItemCard
                      key={item.id}
                      item={item}
                      clip={clip}
                      idx={idx}
                      isSelected={isSelected}
                      isDraggingThis={isDraggingThis}
                      isTargetingThis={isTargetingThis}
                      widthPct={widthPct}
                      timelineZoom={timelineZoom}
                      onSelect={handleCardSelect}
                      onDragStart={handleCardDragStart}
                      onDragOver={handleCardDragOver}
                      onDragLeave={handleCardDragLeave}
                      onDrop={handleCardDrop}
                      onResolveClipUrl={resolveClipUrl}
                    />
                  );
                })}

                {/* Hover Scrubbing Playhead & Time Preview */}
                {hoverPosition && (
                  <div
                    className="absolute top-0 bottom-0 w-px bg-white/50 pointer-events-none z-15 flex flex-col items-center"
                    style={{ left: `${hoverPosition.xPct}%` }}
                  >
                    <div className="absolute -top-1 bg-black/90 text-white font-mono tabular-nums text-[9px] px-1.5 py-0.5 rounded border border-white/20 whitespace-nowrap shadow-md">
                      {formatTimeSimple(hoverPosition.timeSec)}
                    </div>
                  </div>
                )}

                {/* Smooth Real-Time Playhead Marker */}
                {totalDuration > 0 && (
                  <div 
                    className="absolute top-0 bottom-0 w-0.5 bg-[#00e5cc] pointer-events-none z-20 shadow-[0_0_10px_rgba(0,229,204,0.85)] transition-[left] duration-75"
                    style={{ left: `${(currentTime / totalDuration) * 100}%` }}
                  >
                    <div className="w-3 h-3 -ml-1.5 -top-1.5 bg-[#00e5cc] rotate-45 rounded-sm shadow-md" />
                  </div>
                )}
              </div>

              {/* TRACK 2: CONTINUOUS AUDIO & MUSIC TRACKS */}
              <div 
                style={{ width: `${timelineZoom}%`, minWidth: '100%' }}
                className="relative min-h-[50px] bg-[#121214] rounded-xl border border-emerald-900/50 p-2 flex flex-col gap-1.5 overflow-hidden"
              >
                <div className="flex items-center justify-between px-1 text-[10px] font-mono text-emerald-400">
                  <span className="flex items-center gap-1.5 font-bold text-emerald-300">
                    <Music className="w-3.5 h-3.5 text-emerald-400" />
                    PODKŁAD DŹWIĘKOWY I LEKTOR (AUDIO)
                  </span>
                  <div className="flex items-center gap-2">
                    {onOpenBeatSync && (
                      <button
                        type="button"
                        onClick={onOpenBeatSync}
                        className="px-2 py-0.5 bg-[#00e5cc]/15 hover:bg-[#00e5cc]/25 border border-[#00e5cc]/40 text-[#00e5cc] rounded text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                        title="Dopasuj cięcia ujęć wideo do rytmu i uderzeń muzyki (Beat-Sync)"
                      >
                        <Activity className="w-3 h-3" />
                        <span>Beat-Sync</span>
                      </button>
                    )}
                    {onAddAudioTrack && (
                      <button
                        type="button"
                        onClick={() => fileAudioInputRef.current?.click()}
                        className="px-2 py-0.5 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-600/50 text-emerald-200 rounded text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                        title="Wgraj własny plik dźwiękowy MP3, WAV lub M4A jako podkład muzyczny"
                      >
                        <Music className="w-3 h-3 text-emerald-400" />
                        <span>+ Muzyka MP3</span>
                      </button>
                    )}
                    {onOpenVoiceRecorder && (
                      <button
                        type="button"
                        onClick={onOpenVoiceRecorder}
                        className="px-2 py-0.5 bg-amber-950/80 hover:bg-amber-900 border border-amber-500/50 text-amber-200 rounded text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                        title="Nagraj własny komentarz głosowy lub lektora z mikrofonu"
                      >
                        <Mic className="w-3 h-3 text-amber-400" />
                        <span>+ Nagraj Głos</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="relative h-10 w-full bg-black/60 rounded-lg border border-emerald-950/80 overflow-hidden flex items-center px-1">
                  {/* Beat Markers Overlay on Audio Track */}
                  {totalDuration > 0 && (project.markers || []).filter(m => m.type === 'music').map(marker => {
                    const posPct = (marker.time / totalDuration) * 100;
                    const isDownbeat = marker.label === 'DOWNBEAT';
                    return (
                      <div
                        key={marker.id}
                        className={`absolute top-0 bottom-0 pointer-events-none z-10 transition-opacity ${
                          isDownbeat ? 'w-0.5 bg-amber-400/90 shadow-[0_0_6px_rgba(251,191,36,0.8)]' : 'w-px bg-amber-400/40'
                        }`}
                        style={{ left: `${posPct}%` }}
                        title={`Beat ${marker.time.toFixed(2)}s`}
                      />
                    );
                  })}

                  {(project.audioTracks || []).length === 0 ? (
                    <div className="w-full text-center text-[10px] font-mono text-emerald-500/70 py-1 italic flex items-center justify-center gap-2">
                      <span>Brak dodanej muzyki. Kliknij przyciski powyżej, aby dodać własny podkład MP3 lub nagrać lektora z mikrofonu.</span>
                    </div>
                  ) : (
                    (project.audioTracks || []).map(track => {
                      const trackLeftPct = totalDuration > 0 ? (track.timelineStart / totalDuration) * 100 : 0;
                      const trackWidthPct = totalDuration > 0 ? Math.min(100, (track.duration / totalDuration) * 100) : 100;
                      const isVoice = track.trackType === 'voiceover';

                      return (
                        <div
                          key={track.id}
                          className={`absolute top-1 bottom-1 rounded-md px-2.5 flex items-center justify-between gap-2 border text-[10px] font-mono shadow transition-all ${
                            isVoice 
                              ? 'bg-amber-950/80 border-amber-500/60 text-amber-100 shadow-[0_0_10px_rgba(245,158,11,0.2)]' 
                              : 'bg-emerald-950/80 border-emerald-500/60 text-emerald-100 shadow-[0_0_10px_rgba(16,185,129,0.2)]'
                          }`}
                          style={{
                            left: `${trackLeftPct}%`,
                            width: `${Math.max(5, trackWidthPct)}%`,
                            minWidth: '140px'
                          }}
                        >
                          <div className="flex items-center gap-1.5 truncate">
                            {isVoice ? <Mic className="w-3.5 h-3.5 text-amber-400 shrink-0" /> : <Music className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                            <span className="truncate font-bold">{track.name}</span>
                            {track.bpm && (
                              <span className="text-[9px] px-1.5 py-0.2 bg-black/40 rounded text-amber-300 font-bold border border-amber-500/30">
                                {track.bpm} BPM
                              </span>
                            )}
                            <span className="opacity-70 text-[9px]">({track.duration.toFixed(1)}s)</span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {onUpdateAudioTrack && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onUpdateAudioTrack(track.id, { muted: !track.muted });
                                }}
                                className={`p-1 rounded cursor-pointer ${track.muted ? 'text-rose-400 bg-rose-950/50' : 'text-emerald-300 hover:bg-white/10'}`}
                                title={track.muted ? 'Włącz dźwięk' : 'Wycisz tę ścieżkę'}
                              >
                                {track.muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                              </button>
                            )}

                            {onDeleteAudioTrack && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteAudioTrack(track.id);
                                  toast.showInfo(`Usunięto ścieżkę "${track.name}".`);
                                }}
                                className="p-1 rounded text-rose-400 hover:bg-rose-950/50 cursor-pointer"
                                title="Usuń tę ścieżkę audio"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* TRACK 3: SUBTITLES & DYNAMIC TEXT LAYERS TRACK */}
              <div 
                style={{ width: `${timelineZoom}%`, minWidth: '100%' }}
                className="relative min-h-[44px] bg-[#121214] rounded-xl border border-[#27272a] p-2 flex flex-col gap-1 overflow-hidden"
              >
                <div className="flex items-center justify-between px-1 text-[10px] font-mono text-[#00e5cc]">
                  <span className="flex items-center gap-1.5 font-bold tabular-nums">
                    <Type className="w-3.5 h-3.5 text-[#00e5cc]" />
                    ŚCIEŻKA NAPISÓW & DYNAMICZNYCH TEKSTÓW ({((project.textLayers || []).filter(t => t.type === 'caption' || t.type === 'subtitle')).length})
                  </span>
                  {onOpenAutoCaptions && (
                    <button
                      type="button"
                      onClick={onOpenAutoCaptions}
                      className="px-2 py-0.5 bg-[#00e5cc]/15 hover:bg-[#00e5cc]/25 border border-[#00e5cc]/40 text-[#00e5cc] rounded text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>+ Automatyczne Napisy</span>
                    </button>
                  )}
                </div>

                <div className="relative h-7 w-full bg-black/60 rounded-lg border border-[#27272a] overflow-hidden flex items-center px-1">
                  {((project.textLayers || []).filter(t => t.type === 'caption' || t.type === 'subtitle')).length === 0 ? (
                    <div className="w-full text-center text-[9px] font-mono text-zinc-500 py-0.5 italic">
                      Brak napisów. Kliknij "+ Automatyczne Napisy", aby wygenerować napisy z dźwięku filmu lub edytować napisy SRT.
                    </div>
                  ) : (
                    ((project.textLayers || []).filter(t => t.type === 'caption' || t.type === 'subtitle')).map(tl => {
                      const tlLeftPct = totalDuration > 0 ? (tl.timelineStart / totalDuration) * 100 : 0;
                      const tlWidthPct = totalDuration > 0 ? Math.min(100, (tl.duration / totalDuration) * 100) : 100;
                      return (
                        <div
                          key={tl.id}
                          className="absolute top-0.5 bottom-0.5 rounded px-2 flex items-center border border-[#00e5cc]/50 bg-[#00e5cc]/15 text-[#00e5cc] text-[9px] font-mono truncate shadow-sm cursor-pointer hover:bg-[#00e5cc]/25"
                          style={{
                            left: `${tlLeftPct}%`,
                            width: `${Math.max(3, tlWidthPct)}%`,
                            minWidth: '60px'
                          }}
                          onClick={() => onOpenAutoCaptions?.()}
                          title={`"${tl.text}" (${tl.timelineStart.toFixed(1)}s - ${(tl.timelineStart + tl.duration).toFixed(1)}s)`}
                        >
                          <span className="truncate">{tl.text}</span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* New Sequence In-App Modal */}
          {isNewSeqModalOpen && onCreateSequence && (
            <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="w-full max-w-md bg-[#18181b] border border-[#27272a] rounded-2xl p-5 shadow-2xl space-y-4">
                <div className="flex items-center justify-between border-b border-[#27272a] pb-3">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Film className="w-4 h-4 text-[#00e5cc]" />
                    Nowa Sekwencja Montażowa
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsNewSeqModalOpen(false)}
                    className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <label className="text-[11px] font-mono text-zinc-400 block mb-1">Nazwa sekwencji</label>
                    <input
                      type="text"
                      value={newSeqName}
                      onChange={(e) => setNewSeqName(e.target.value)}
                      placeholder="np. TikTok / Reel 9:16, Trailer"
                      autoFocus
                      className="w-full bg-[#121214] border border-[#27272a] focus:border-[#00e5cc] focus:outline-none rounded-lg px-3 py-2 text-white"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-mono text-zinc-400 block mb-1">Proporcje obrazu</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['16:9', '9:16', '1:1'] as const).map((ar) => (
                        <button
                          key={ar}
                          type="button"
                          onClick={() => setNewSeqAspect(ar)}
                          className={`py-2 rounded-lg font-mono font-bold cursor-pointer border transition-colors ${
                            newSeqAspect === ar
                              ? 'bg-[#00e5cc] text-[#09090b] border-[#00e5cc]'
                              : 'bg-[#121214] text-zinc-300 border-[#27272a] hover:text-white'
                          }`}
                        >
                          {ar}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#27272a]">
                  <button
                    type="button"
                    onClick={() => setIsNewSeqModalOpen(false)}
                    className="px-3.5 py-2 rounded-lg bg-[#222226] hover:bg-[#2e2e33] text-zinc-300 text-xs font-medium cursor-pointer"
                  >
                    Anuluj
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = newSeqName.trim() || `Sekwencja #${(project.sequences?.length || 1) + 1}`;
                      onCreateSequence(trimmed, newSeqAspect);
                      setAspectMode(newSeqAspect);
                      setIsNewSeqModalOpen(false);
                      toast.showSuccess(`Utworzono sekwencję "${trimmed}" (${newSeqAspect}).`);
                    }}
                    className="px-4 py-2 rounded-lg bg-[#00e5cc] hover:bg-[#14f3db] text-[#09090b] text-xs font-bold cursor-pointer"
                  >
                    Utwórz Sekwencję
                  </button>
                </div>
              </div>
            </div>
          )}
    </div>
  );
}
