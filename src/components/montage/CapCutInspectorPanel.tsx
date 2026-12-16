import React, { useState } from 'react';
import {
  Trash2,
  Gauge,
  Sparkles,
  Volume2,
  VolumeX,
  Scissors,
  Wand2,
  Clock,
  ChevronLeft,
  ChevronRight,
  Copy,
  Type,
  Film,
  ImageIcon,
  Palette
} from 'lucide-react';
import type {
  TimelineItem,
  MediaClip,
  ProjectState,
  ClipColorAdjustments,
  TransitionType
} from '../../types/project';

interface StudioInspectorPanelProps {
  selectedItem: TimelineItem | null;
  selectedClip: MediaClip | null;
  project: ProjectState;
  fps?: number;
  canMovePrev?: boolean;
  canMoveNext?: boolean;
  onUpdateTimelineItem: (id: string, updates: Partial<TimelineItem>) => void;
  onDeleteTimelineItem: (id: string) => void;
  onMoveOrder?: (direction: 'prev' | 'next') => void;
  onSplitClip?: () => void;
  onDuplicateClip?: () => void;
  onSeekToClipStart?: () => void;
  onTrimChange?: (type: 'start' | 'end', value: number) => void;
  onStepTrim?: (type: 'start' | 'end', frames: number) => void;
  onPhotoDurationChange?: (newDur: number) => void;
  onApplyDurationToAllImages?: (dur: number) => void;
  onOpenBeautyStudio?: () => void;
}

const formatTimeShort = (sec: number) => {
  const safe = Math.max(0, sec || 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.floor((safe % 1) * 100);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
};

export function StudioInspectorPanel({
  selectedItem,
  selectedClip,
  project,
  fps = 30,
  canMovePrev = false,
  canMoveNext = false,
  onUpdateTimelineItem,
  onDeleteTimelineItem,
  onMoveOrder,
  onSplitClip,
  onDuplicateClip,
  onSeekToClipStart,
  onTrimChange,
  onStepTrim,
  onPhotoDurationChange,
  onApplyDurationToAllImages,
  onOpenBeautyStudio
}: StudioInspectorPanelProps) {
  const [mainTab, setMainTab] = useState<'video' | 'audio' | 'speed' | 'animation' | 'adjust'>('video');

  if (!selectedItem || !selectedClip) {
    return (
      <div className="w-full h-full flex flex-col bg-[#18181b] border border-[#27272a] rounded-lg p-3.5 select-none overflow-y-auto custom-scrollbar">
        <h3 className="text-xs font-bold text-white mb-4 flex items-center justify-between border-b border-[#27272a] pb-2">
          <span>Szczegóły Projektu</span>
          <span className="text-[10px] font-mono text-[#00e5cc] font-bold">Kapi-Studio</span>
        </h3>

        <div className="space-y-3 text-xs">
          <div className="flex justify-between items-center text-zinc-400">
            <span>Nazwa:</span>
            <span className="text-zinc-200 font-mono font-medium truncate max-w-[180px]">{project.name || 'Nowy Projekt'}</span>
          </div>
          <div className="flex justify-between items-center text-zinc-400">
            <span>Pamięć:</span>
            <span className="text-zinc-300 font-mono text-[11px] truncate max-w-[180px]">IndexedDB + Dysk</span>
          </div>
          <div className="flex justify-between items-center text-zinc-400">
            <span>Proporcje:</span>
            <span className="text-zinc-200 font-mono tabular-nums">
              {project.sequences?.find(s => s.id === project.activeSequenceId)?.aspectRatio || project.settings?.aspectRatio || '16:9'}
            </span>
          </div>
          <div className="flex justify-between items-center text-zinc-400">
            <span>Rozdzielczość:</span>
            <span className="text-zinc-200 font-mono tabular-nums">
              {project.settings?.targetResolution === '4k'
                ? '4K UHD (3840×2160)'
                : project.settings?.targetResolution === '720p'
                ? 'HD (1280×720)'
                : 'Full HD (1920×1080)'}
            </span>
          </div>
          <div className="flex justify-between items-center text-zinc-400">
            <span>Klatkaż:</span>
            <span className="text-zinc-200 font-mono tabular-nums">{project.settings?.targetFps || fps} FPS</span>
          </div>
          <div className="flex justify-between items-center text-zinc-400">
            <span>Liczba Klipów:</span>
            <span className="text-zinc-200 font-mono font-bold tabular-nums">{project.mediaLibrary?.length || 0}</span>
          </div>
          <div className="flex justify-between items-center text-zinc-400 pt-1">
            <span>Akceleracja GPU:</span>
            <span className="text-[#00e5cc] font-mono font-bold text-[11px]">WebGL2 Aktywna</span>
          </div>
        </div>

        <div className="mt-6 p-3 rounded-xl bg-[#141417] border border-[#27272a] text-zinc-300 text-xs space-y-1.5">
          <p className="font-semibold text-white">Wskazówka:</p>
          <p className="text-zinc-400 text-[11px] leading-relaxed">
            Zaznacz klip na osi czasu, aby przycinać klatki, zmieniać kadr, prędkość, głośność, przejścia lub planszę tytułową.
          </p>
        </div>
      </div>
    );
  }

  const colorAdj: ClipColorAdjustments = selectedItem.colorAdjustments || {
    exposure: 0,
    contrast: 0,
    brightness: 0,
    saturation: 0,
    temperature: 0,
    tint: 0,
    sharpness: 0,
    highlights: 0,
    shadows: 0,
    vignette: 0
  };

  const handleColorChange = (key: keyof ClipColorAdjustments, value: number) => {
    onUpdateTimelineItem(selectedItem.id, {
      colorAdjustments: {
        ...colorAdj,
        [key]: value
      }
    });
  };

  const handleLocalTrim = (type: 'start' | 'end', value: number) => {
    if (onTrimChange) {
      onTrimChange(type, value);
      return;
    }
    const sourceDuration = selectedClip.duration || 10;
    const speed = selectedItem.speed || 1;
    if (type === 'start') {
      const clampedStart = Math.max(0, Math.min(value, selectedItem.sourceEnd - 0.2));
      const newDur = (selectedItem.sourceEnd - clampedStart) / speed;
      onUpdateTimelineItem(selectedItem.id, { sourceStart: clampedStart, duration: newDur });
    } else {
      const clampedEnd = Math.min(sourceDuration, Math.max(value, selectedItem.sourceStart + 0.2));
      const newDur = (clampedEnd - selectedItem.sourceStart) / speed;
      onUpdateTimelineItem(selectedItem.id, { sourceEnd: clampedEnd, duration: newDur });
    }
  };

  const handleLocalStepTrim = (type: 'start' | 'end', frames: number) => {
    if (onStepTrim) {
      onStepTrim(type, frames);
      return;
    }
    const frameInterval = 1 / Math.max(1, fps);
    const curVal = type === 'start' ? selectedItem.sourceStart : selectedItem.sourceEnd;
    handleLocalTrim(type, curVal + frames * frameInterval);
  };

  const handleLocalPhotoDuration = (newDur: number) => {
    if (onPhotoDurationChange) {
      onPhotoDurationChange(newDur);
      return;
    }
    const dur = Math.max(0.5, Math.min(60, Number(newDur.toFixed(1))));
    onUpdateTimelineItem(selectedItem.id, {
      duration: dur,
      sourceEnd: selectedItem.sourceStart + dur
    });
  };

  return (
    <div className="w-full h-full flex flex-col bg-[#18181b] border border-[#27272a] rounded-lg overflow-hidden select-none">
      {/* Selected Clip Summary & Quick Order Controls */}
      <div className="px-3 py-2 border-b border-[#27272a] bg-[#141417] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded bg-[#27272a] border border-white/10 flex items-center justify-center text-[#00e5cc] shrink-0">
            {selectedClip.type === 'image' ? <ImageIcon className="w-3.5 h-3.5" /> : <Film className="w-3.5 h-3.5" />}
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-bold text-white truncate">{selectedClip.name}</div>
            <div className="text-[10px] text-zinc-400 font-mono tabular-nums">
              {selectedItem.duration.toFixed(2)}s • {selectedClip.width || 1920}×{selectedClip.height || 1080}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onMoveOrder && (
            <>
              <button
                type="button"
                onClick={() => onMoveOrder('prev')}
                disabled={!canMovePrev}
                className="p-1.5 rounded bg-[#222226] hover:bg-[#2e2e33] text-zinc-300 hover:text-white border border-[#27272a] disabled:opacity-35 cursor-pointer transition-colors"
                title="Przesuń ujęcie wcześniej"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onMoveOrder('next')}
                disabled={!canMoveNext}
                className="p-1.5 rounded bg-[#222226] hover:bg-[#2e2e33] text-zinc-300 hover:text-white border border-[#27272a] disabled:opacity-35 cursor-pointer transition-colors"
                title="Przesuń ujęcie później"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          {onDuplicateClip && (
            <button
              type="button"
              onClick={onDuplicateClip}
              className="p-1.5 rounded bg-[#222226] hover:bg-[#2e2e33] text-zinc-300 hover:text-[#00e5cc] border border-[#27272a] cursor-pointer transition-colors"
              title="Klonuj ujęcie"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          )}
          {onSplitClip && (
            <button
              type="button"
              onClick={onSplitClip}
              className="p-1.5 rounded bg-[#222226] hover:bg-[#00e5cc]/15 text-[#00e5cc] border border-[#00e5cc]/30 cursor-pointer transition-colors"
              title="Rozetnij ujęcie w miejscu głowicy [B]"
            >
              <Scissors className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Top Main Tabs */}
      <div className="flex items-center gap-1 px-2.5 pt-2 pb-1.5 border-b border-[#27272a] bg-[#141417] overflow-x-auto custom-scrollbar shrink-0">
        {[
          { id: 'video', label: 'Wideo & Trim' },
          { id: 'audio', label: 'Audio' },
          { id: 'speed', label: 'Prędkość' },
          { id: 'animation', label: 'Przejścia & Plansza' },
          { id: 'adjust', label: 'Kolorystyka' }
        ].map((tab) => {
          const isActive = mainTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMainTab(tab.id as any)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                isActive
                  ? 'text-[#00e5cc] bg-[#222226] border border-[#00e5cc]/30'
                  : 'text-zinc-400 hover:text-white hover:bg-[#1f1f23] border border-transparent'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Inspector Body Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4 custom-scrollbar text-xs">
        {/* VIDEO & TRIM TAB */}
        {mainTab === 'video' && (
          <div className="space-y-4">
            {/* Trim / Photo Duration */}
            {selectedClip.type === 'image' ? (
              <div className="p-2.5 rounded-lg bg-[#141417] border border-[#27272a] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-zinc-200 uppercase font-mono flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#00e5cc]" />
                    Czas Zdjęcia
                  </span>
                  <span className="text-xs font-mono font-bold text-[#00e5cc] tabular-nums">
                    {selectedItem.duration.toFixed(1)}s
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleLocalPhotoDuration(selectedItem.duration - 1)}
                    className="px-2 py-1 rounded bg-[#222226] hover:bg-[#2e2e33] text-zinc-200 font-mono text-[11px] border border-[#27272a] cursor-pointer"
                  >
                    -1s
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLocalPhotoDuration(selectedItem.duration - 0.5)}
                    className="px-2 py-1 rounded bg-[#222226] hover:bg-[#2e2e33] text-zinc-200 font-mono text-[11px] border border-[#27272a] cursor-pointer"
                  >
                    -0.5s
                  </button>
                  <input
                    type="number"
                    min="0.5"
                    max="60"
                    step="0.5"
                    value={selectedItem.duration.toFixed(1)}
                    onChange={(e) => handleLocalPhotoDuration(parseFloat(e.target.value) || 3)}
                    className="flex-1 min-w-0 text-center bg-[#18181b] border border-[#27272a] focus:border-[#00e5cc] rounded py-1 text-xs font-mono font-bold text-[#00e5cc] tabular-nums focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleLocalPhotoDuration(selectedItem.duration + 0.5)}
                    className="px-2 py-1 rounded bg-[#222226] hover:bg-[#2e2e33] text-zinc-200 font-mono text-[11px] border border-[#27272a] cursor-pointer"
                  >
                    +0.5s
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLocalPhotoDuration(selectedItem.duration + 1)}
                    className="px-2 py-1 rounded bg-[#222226] hover:bg-[#2e2e33] text-zinc-200 font-mono text-[11px] border border-[#27272a] cursor-pointer"
                  >
                    +1s
                  </button>
                </div>

                <input
                  type="range"
                  min="1"
                  max="30"
                  step="0.5"
                  value={selectedItem.duration}
                  onChange={(e) => handleLocalPhotoDuration(parseFloat(e.target.value))}
                  className="w-full accent-[#00e5cc] cursor-pointer"
                />

                <div className="flex items-center gap-1 flex-wrap">
                  {[2, 3, 4, 5, 7, 10, 15, 20].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => handleLocalPhotoDuration(sec)}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono tabular-nums cursor-pointer transition-colors ${
                        Math.abs(selectedItem.duration - sec) < 0.2
                          ? 'bg-[#00e5cc] text-[#09090b] font-bold'
                          : 'bg-[#222226] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {sec}s
                    </button>
                  ))}
                </div>

                {onApplyDurationToAllImages && (
                  <button
                    type="button"
                    onClick={() => onApplyDurationToAllImages(selectedItem.duration)}
                    className="w-full py-1.5 px-2.5 rounded-md bg-[#00e5cc]/10 hover:bg-[#00e5cc]/20 border border-[#00e5cc]/40 text-[#00e5cc] text-[11px] font-mono font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Zastosuj {selectedItem.duration.toFixed(1)}s do wszystkich zdjęć</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="p-2.5 rounded-lg bg-[#141417] border border-[#27272a] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-zinc-200 uppercase font-mono flex items-center gap-1.5">
                    <Scissors className="w-3.5 h-3.5 text-[#00e5cc]" />
                    Przycinanie (Trim)
                  </span>
                  <span className="text-[10px] font-mono font-bold text-[#00e5cc] tabular-nums">
                    {formatTimeShort(selectedItem.duration)}
                  </span>
                </div>

                {/* Source Start */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-zinc-400">Start:</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleLocalStepTrim('start', -1)}
                        className="px-1.5 py-0.5 rounded bg-[#222226] hover:bg-[#2e2e33] text-zinc-200 border border-[#27272a] cursor-pointer text-[10px]"
                      >
                        -1 kl.
                      </button>
                      <span className="text-white font-bold tabular-nums">{selectedItem.sourceStart.toFixed(2)}s</span>
                      <button
                        type="button"
                        onClick={() => handleLocalStepTrim('start', 1)}
                        className="px-1.5 py-0.5 rounded bg-[#222226] hover:bg-[#2e2e33] text-zinc-200 border border-[#27272a] cursor-pointer text-[10px]"
                      >
                        +1 kl.
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, selectedItem.sourceEnd - 0.2)}
                    step={0.033}
                    value={selectedItem.sourceStart}
                    onChange={(e) => handleLocalTrim('start', parseFloat(e.target.value))}
                    className="w-full accent-[#00e5cc] cursor-pointer"
                  />
                </div>

                {/* Source End */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-zinc-400">Koniec:</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleLocalStepTrim('end', -1)}
                        className="px-1.5 py-0.5 rounded bg-[#222226] hover:bg-[#2e2e33] text-zinc-200 border border-[#27272a] cursor-pointer text-[10px]"
                      >
                        -1 kl.
                      </button>
                      <span className="text-white font-bold tabular-nums">{selectedItem.sourceEnd.toFixed(2)}s</span>
                      <button
                        type="button"
                        onClick={() => handleLocalStepTrim('end', 1)}
                        className="px-1.5 py-0.5 rounded bg-[#222226] hover:bg-[#2e2e33] text-zinc-200 border border-[#27272a] cursor-pointer text-[10px]"
                      >
                        +1 kl.
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={Math.min(selectedClip.duration, selectedItem.sourceStart + 0.2)}
                    max={Math.max(selectedItem.sourceStart + 0.2, selectedClip.duration || 10)}
                    step={0.033}
                    value={selectedItem.sourceEnd}
                    onChange={(e) => handleLocalTrim('end', parseFloat(e.target.value))}
                    className="w-full accent-[#00e5cc] cursor-pointer"
                  />
                </div>
              </div>
            )}

            <div className="text-[11px] font-bold text-zinc-300 uppercase font-mono">Transformacja i Skala</div>

            {/* Scale */}
            <div>
              <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                <span>Skala (Zoom):</span>
                <span className="text-[#00e5cc] font-mono font-bold tabular-nums">{Math.round((selectedItem.scale || 1.0) * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={2.5}
                step={0.05}
                value={selectedItem.scale || 1.0}
                onChange={(e) => onUpdateTimelineItem(selectedItem.id, { scale: parseFloat(e.target.value) })}
                className="w-full accent-[#00e5cc] cursor-pointer"
              />
            </div>

            {/* Rotation */}
            <div>
              <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                <span>Obrót:</span>
                <span className="text-white font-mono tabular-nums">{selectedItem.rotation || 0}°</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[0, 90, 180, 270].map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => onUpdateTimelineItem(selectedItem.id, { rotation: deg })}
                    className={`py-1.5 text-xs font-mono tabular-nums rounded transition-colors cursor-pointer ${
                      (selectedItem.rotation || 0) === deg
                        ? 'bg-[#00e5cc] text-[#09090b] font-bold'
                        : 'bg-[#27272a] text-zinc-300 hover:text-white'
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
              </div>
            </div>

            {/* Fit Mode (default: 'fit') */}
            <div>
              <span className="text-[11px] text-zinc-400 block mb-1">Dopasowanie do kadru:</span>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'fit', label: 'Fit (Całość)' },
                  { id: 'fill', label: 'Fill (Wypełnij)' },
                  { id: 'original', label: 'Oryginał' }
                ].map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onUpdateTimelineItem(selectedItem.id, { fitMode: mode.id as any })}
                    className={`py-1.5 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                      (selectedItem.fitMode || 'fit') === mode.id
                        ? 'bg-[#00e5cc] text-[#09090b] font-bold'
                        : 'bg-[#27272a] text-zinc-300 hover:text-white'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* AUDIO TAB */}
        {mainTab === 'audio' && (
          <div className="space-y-4">
            <div className="text-[11px] font-bold text-zinc-300 uppercase font-mono">Dźwięk i Głośność</div>

            <div>
              <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                <span>Głośność:</span>
                <span className="text-[#00e5cc] font-mono font-bold tabular-nums">{Math.round((selectedItem.volume ?? 1.0) * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={2.0}
                step={0.05}
                value={selectedItem.volume ?? 1.0}
                onChange={(e) => onUpdateTimelineItem(selectedItem.id, { volume: parseFloat(e.target.value) })}
                className="w-full accent-[#00e5cc] cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <span className="text-[10px] text-zinc-400 block mb-1">Fade In (s):</span>
                <input
                  type="number"
                  min={0}
                  max={5}
                  step={0.1}
                  value={selectedItem.fadeIn || 0}
                  onChange={(e) => onUpdateTimelineItem(selectedItem.id, { fadeIn: parseFloat(e.target.value) || 0 })}
                  className="w-full bg-[#121214] border border-[#27272a] focus:border-[#00e5cc] focus:outline-none rounded px-2 py-1 text-white font-mono text-xs tabular-nums"
                />
              </div>
              <div>
                <span className="text-[10px] text-zinc-400 block mb-1">Fade Out (s):</span>
                <input
                  type="number"
                  min={0}
                  max={5}
                  step={0.1}
                  value={selectedItem.fadeOut || 0}
                  onChange={(e) => onUpdateTimelineItem(selectedItem.id, { fadeOut: parseFloat(e.target.value) || 0 })}
                  className="w-full bg-[#121214] border border-[#27272a] focus:border-[#00e5cc] focus:outline-none rounded px-2 py-1 text-white font-mono text-xs tabular-nums"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onUpdateTimelineItem(selectedItem.id, { muted: !selectedItem.muted })}
              className={`w-full py-2 rounded font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                selectedItem.muted
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  : 'bg-[#27272a] text-zinc-200 hover:text-white border border-transparent'
              }`}
            >
              {selectedItem.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#00e5cc]" />}
              <span>{selectedItem.muted ? 'Wyciszony (Kliknij, aby włączyć)' : 'Wycisz ten klip'}</span>
            </button>
          </div>
        )}

        {/* SPEED TAB */}
        {mainTab === 'speed' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-[11px] font-bold text-zinc-300 uppercase font-mono flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-[#00e5cc]" />
                Prędkość (Speed)
              </div>
              <span className="text-xs font-mono font-bold text-[#00e5cc] tabular-nums">
                {selectedItem.speed || 1.0}x
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {[0.25, 0.5, 1.0, 1.5, 2.0, 4.0].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => {
                    const newDur = (selectedItem.sourceEnd - selectedItem.sourceStart) / spd;
                    onUpdateTimelineItem(selectedItem.id, { speed: spd, duration: newDur });
                  }}
                  className={`py-2 text-xs font-mono tabular-nums rounded transition-colors cursor-pointer ${
                    (selectedItem.speed || 1.0) === spd
                      ? 'bg-[#00e5cc] text-[#09090b] font-bold'
                      : 'bg-[#27272a] text-zinc-300 hover:text-white'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            {/* Speed Curve Presets */}
            <div className="space-y-1.5 pt-2 border-t border-[#27272a]">
              <div className="text-[10px] font-mono text-zinc-400 uppercase">Kinowe Krzywe Prędkości</div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'hero_curve', name: 'Hero Ramp', speed: 0.5 },
                  { id: 'flash_drop', name: 'Flash Drop', speed: 2.0 },
                  { id: 'bullet_time', name: 'Bullet Time', speed: 0.25 },
                  { id: 'hyperlapse', name: 'Hyperlapse', speed: 4.0 }
                ].map((ramp) => (
                  <button
                    key={ramp.id}
                    type="button"
                    onClick={() => {
                      const newDur = (selectedItem.sourceEnd - selectedItem.sourceStart) / ramp.speed;
                      onUpdateTimelineItem(selectedItem.id, {
                        speed: ramp.speed,
                        duration: newDur,
                        speedRampPreset: ramp.id as any
                      });
                    }}
                    className={`p-2 rounded border text-left transition-colors cursor-pointer ${
                      selectedItem.speedRampPreset === ramp.id
                        ? 'bg-[#00e5cc]/15 border-[#00e5cc] text-[#00e5cc]'
                        : 'bg-[#141417] border-[#27272a] text-zinc-300 hover:border-zinc-600'
                    }`}
                  >
                    <div className="text-[11px] font-semibold">{ramp.name}</div>
                    <div className="text-[10px] text-zinc-400 font-mono tabular-nums">{ramp.speed}x</div>
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[10px] text-zinc-400 font-mono tabular-nums">
              Długość na osi czasu: <span className="text-zinc-200 font-bold">{selectedItem.duration?.toFixed(2)}s</span>
            </p>
          </div>
        )}

        {/* TRANSITIONS & TITLE CARD TAB */}
        {mainTab === 'animation' && (
          <div className="space-y-4">
            <div className="text-[11px] font-bold text-zinc-300 uppercase font-mono flex items-center gap-1.5">
              <Wand2 className="w-3.5 h-3.5 text-[#00e5cc]" />
              Przejście na Wejściu (Transition In)
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {[
                { id: 'cut', label: 'Brak (Cięcie)' },
                { id: 'fade', label: 'Ściemnienie (Fade)' },
                { id: 'dissolve', label: 'Przenikanie (Dissolve)' },
                { id: 'dip_black', label: 'Czerń (Dip Black)' },
                { id: 'dip_white', label: 'Biel (Dip White)' },
                { id: 'light_leak', label: 'Kinowy Błysk' },
                { id: 'zoom', label: 'Dynamiczny Zoom' },
                { id: 'slide', label: 'Przesunięcie (Slide)' }
              ].map((tr) => (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => onUpdateTimelineItem(selectedItem.id, { transitionIn: tr.id as TransitionType })}
                  className={`p-2 rounded border text-left text-[11px] font-medium cursor-pointer transition-all ${
                    (selectedItem.transitionIn || 'cut') === tr.id
                      ? 'bg-[#00e5cc]/15 border-[#00e5cc] text-[#00e5cc] font-bold'
                      : 'bg-[#1f1f23] border-[#27272a] text-zinc-300 hover:text-white'
                  }`}
                >
                  {tr.label}
                </button>
              ))}
            </div>

            {/* Title Card Editor */}
            <div className="pt-3 border-t border-[#27272a] space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-zinc-200 uppercase font-mono flex items-center gap-1.5">
                  <Type className="w-3.5 h-3.5 text-[#00e5cc]" />
                  Plansza Tytułowa
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const enabled = !selectedItem.titleCard?.enabled;
                    onUpdateTimelineItem(selectedItem.id, {
                      titleCard: {
                        enabled,
                        text: selectedItem.titleCard?.text || selectedClip.name.replace(/\.[^/.]+$/, ''),
                        subtitle: selectedItem.titleCard?.subtitle || 'Master Cut',
                        duration: selectedItem.titleCard?.duration || 2.5,
                        style: selectedItem.titleCard?.style || 'modern_bold',
                        backgroundColor: selectedItem.titleCard?.backgroundColor || '#09090b'
                      }
                    });
                  }}
                  className={`px-2.5 py-1 text-[10px] rounded font-mono font-bold cursor-pointer transition-colors ${
                    selectedItem.titleCard?.enabled
                      ? 'bg-[#00e5cc] text-[#09090b]'
                      : 'bg-[#27272a] text-zinc-300 hover:text-white'
                  }`}
                >
                  {selectedItem.titleCard?.enabled ? 'WŁĄCZONA' : 'WYŁĄCZONA'}
                </button>
              </div>

              {selectedItem.titleCard?.enabled && (
                <div className="space-y-2 bg-[#141417] p-2.5 rounded-lg border border-[#27272a]">
                  <div>
                    <label className="text-[10px] font-mono text-zinc-400 block mb-1">Tytuł Główny</label>
                    <input
                      type="text"
                      value={selectedItem.titleCard.text}
                      onChange={(e) =>
                        onUpdateTimelineItem(selectedItem.id, {
                          titleCard: { ...selectedItem.titleCard!, text: e.target.value }
                        })
                      }
                      className="w-full bg-[#18181b] border border-[#27272a] focus:border-[#00e5cc] focus:outline-none rounded px-2 py-1 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-mono text-zinc-400 block mb-1">Podtytuł</label>
                    <input
                      type="text"
                      value={selectedItem.titleCard.subtitle || ''}
                      onChange={(e) =>
                        onUpdateTimelineItem(selectedItem.id, {
                          titleCard: { ...selectedItem.titleCard!, subtitle: e.target.value }
                        })
                      }
                      className="w-full bg-[#18181b] border border-[#27272a] focus:border-[#00e5cc] focus:outline-none rounded px-2 py-1 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-mono text-zinc-400 block mb-1">Styl Planszy</label>
                    <select
                      value={selectedItem.titleCard.style}
                      onChange={(e) =>
                        onUpdateTimelineItem(selectedItem.id, {
                          titleCard: { ...selectedItem.titleCard!, style: e.target.value as any }
                        })
                      }
                      className="w-full bg-[#18181b] border border-[#27272a] focus:border-[#00e5cc] focus:outline-none rounded px-2 py-1 text-xs text-white"
                    >
                      <option value="modern_bold">Nowoczesny Bold</option>
                      <option value="cinematic">Kinowy Noir</option>
                      <option value="studio_slate">Studio Slate</option>
                      <option value="minimalist">Minimalistyczny Clean</option>
                      <option value="classic">Klasyczny Szeryfowy</option>
                      <option value="cyber_neon">Cyber Neon</option>
                      <option value="credits">Napisy Końcowe</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* COLOR ADJUST TAB */}
        {mainTab === 'adjust' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-bold text-zinc-300 uppercase font-mono">Korekcja Barwna</div>
              {onOpenBeautyStudio && (
                <button
                  type="button"
                  onClick={onOpenBeautyStudio}
                  className="px-2 py-1 rounded bg-[#00e5cc]/15 hover:bg-[#00e5cc]/25 text-[#00e5cc] border border-[#00e5cc]/40 text-[10px] font-mono font-bold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <Palette className="w-3 h-3" />
                  <span>Studio Kolorów 4K</span>
                </button>
              )}
            </div>

            {[
              { key: 'exposure', label: 'Ekspozycja' },
              { key: 'contrast', label: 'Kontrast' },
              { key: 'brightness', label: 'Jasność' },
              { key: 'saturation', label: 'Nasycenie' },
              { key: 'temperature', label: 'Temperatura' }
            ].map(({ key, label }) => {
              const val = (colorAdj[key as keyof ClipColorAdjustments] as number) || 0;
              return (
                <div key={key}>
                  <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                    <span>{label}:</span>
                    <span className="text-white font-mono tabular-nums">{val}</span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={val}
                    onChange={(e) => handleColorChange(key as keyof ClipColorAdjustments, parseInt(e.target.value, 10))}
                    className="w-full accent-[#00e5cc] cursor-pointer"
                  />
                </div>
              );
            })}

            <button
              type="button"
              onClick={() =>
                onUpdateTimelineItem(selectedItem.id, {
                  colorAdjustments: {
                    exposure: 0,
                    contrast: 0,
                    brightness: 0,
                    saturation: 0,
                    temperature: 0,
                    tint: 0,
                    sharpness: 0,
                    highlights: 0,
                    shadows: 0,
                    vignette: 0
                  }
                })
              }
              className="w-full py-1.5 bg-[#27272a] hover:bg-zinc-700 text-zinc-200 rounded text-xs font-medium transition-colors cursor-pointer mt-2"
            >
              Resetuj korekcję barwną
            </button>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="p-2.5 border-t border-[#27272a] bg-[#141417] flex items-center justify-between gap-2 shrink-0">
        {onSeekToClipStart ? (
          <button
            type="button"
            onClick={onSeekToClipStart}
            className="text-[10px] text-zinc-400 hover:text-[#00e5cc] font-mono truncate cursor-pointer transition-colors"
            title="Przesuń głowicę na początek tego klipu"
          >
            Skocz do {formatTimeShort(selectedItem.timelineStart)}
          </button>
        ) : (
          <span className="text-[10px] text-zinc-400 font-mono truncate max-w-[160px]">{selectedClip.name}</span>
        )}
        <button
          type="button"
          onClick={() => onDeleteTimelineItem(selectedItem.id)}
          className="px-2.5 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 border border-rose-500/30 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Usuń z osi</span>
        </button>
      </div>
    </div>
  );
}

export const CapCutInspectorPanel = StudioInspectorPanel;
