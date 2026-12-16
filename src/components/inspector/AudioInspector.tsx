import React from 'react';
import { Music, Volume2 } from 'lucide-react';
import type { AudioTrackItem } from '../../types/project';

interface AudioInspectorProps {
  track: AudioTrackItem;
  onUpdate: (id: string, updates: Partial<AudioTrackItem>) => void;
}

export function AudioInspector({ track, onUpdate }: AudioInspectorProps) {
  const update = (updates: Partial<AudioTrackItem>) => {
    onUpdate(track.id, updates);
  };

  return (
    <div className="h-full w-80 border-l border-[#27272a] bg-[#18181b] flex flex-col custom-scrollbar overflow-y-auto">
      
      {/* Header */}
      <div className="p-4 border-b border-[#27272a] shrink-0 bg-[#141417]">
        <h3 className="text-[#00e5cc] font-bold text-sm flex items-center gap-2">
          <Music className="w-4 h-4" /> Inspektor Audio
        </h3>
        <p className="text-xs text-zinc-400 mt-1 font-mono truncate">{track.name}</p>
      </div>

      <div className="p-4 space-y-6">
        
        {/* Głośność (Volume) */}
        <div className="space-y-3">
          <div className="flex justify-between">
            <label className="text-xs font-mono font-bold text-zinc-400 uppercase tracking-wider flex items-center gap-2">
              <Volume2 className="w-3.5 h-3.5 text-[#00e5cc]" /> Głośność
            </label>
            <span className="text-xs text-[#00e5cc] font-mono tabular-nums font-bold">{Math.round(track.volume * 100)}%</span>
          </div>
          <input 
            type="range" 
            min="0" 
            max="2" 
            step="0.05" 
            value={track.volume}
            onChange={(e) => update({ volume: parseFloat(e.target.value) })}
            className="w-full h-8 accent-[#00e5cc] cursor-pointer"
          />
        </div>

        {/* Zanikanie (Fades) */}
        <div className="space-y-3 pt-4 border-t border-[#27272a]">
          <label className="text-xs font-mono font-bold text-zinc-400 uppercase tracking-wider">Płynne Przejścia (Fade)</label>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <span className="text-[10px] text-zinc-500 uppercase block">Fade In (s)</span>
              <input 
                type="number" 
                min="0" 
                step="0.1" 
                value={track.fadeIn}
                onChange={(e) => update({ fadeIn: parseFloat(e.target.value) })}
                className="w-full h-11 bg-[#141417] border border-[#27272a] rounded-lg px-3 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-[#00e5cc]"
              />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] text-zinc-500 uppercase block">Fade Out (s)</span>
              <input 
                type="number" 
                min="0" 
                step="0.1" 
                value={track.fadeOut}
                onChange={(e) => update({ fadeOut: parseFloat(e.target.value) })}
                className="w-full h-11 bg-[#141417] border border-[#27272a] rounded-lg px-3 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-[#00e5cc]"
              />
            </div>
          </div>
        </div>

        {/* Trim (Przycinanie) */}
        <div className="space-y-3 pt-4 border-t border-[#27272a]">
          <label className="text-xs font-mono font-bold text-zinc-400 uppercase tracking-wider">Czas na osi (Timeline)</label>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <span className="text-[10px] text-zinc-500 uppercase block">Początek (s)</span>
              <input 
                type="number" 
                min="0" 
                step="0.5" 
                value={track.timelineStart.toFixed(1)}
                onChange={(e) => update({ timelineStart: parseFloat(e.target.value) })}
                className="w-full h-11 bg-[#141417] border border-[#27272a] rounded-lg px-3 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-[#00e5cc]"
              />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] text-zinc-500 uppercase block">Koniec (s)</span>
              <input 
                type="number" 
                min="0.1" 
                step="0.5" 
                value={(track.timelineStart + track.duration).toFixed(1)}
                onChange={(e) => update({ duration: Math.max(0.1, parseFloat(e.target.value) - track.timelineStart) })}
                className="w-full h-11 bg-[#141417] border border-[#27272a] rounded-lg px-3 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-[#00e5cc]"
              />
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
