import React from 'react';
import { Type, AlignLeft, AlignCenter, AlignRight } from 'lucide-react';
import type { TextLayer } from '../../types/project';

interface TextInspectorProps {
  layer: TextLayer;
  onUpdate: (id: string, updates: Partial<TextLayer>) => void;
}

export function TextInspector({ layer, onUpdate }: TextInspectorProps) {
  const update = (updates: Partial<TextLayer>) => {
    onUpdate(layer.id, updates);
  };

  return (
    <div className="h-full w-80 border-l border-[#27272a] bg-[#18181b] flex flex-col custom-scrollbar overflow-y-auto">
      
      {/* Header */}
      <div className="p-4 border-b border-[#27272a] shrink-0 bg-[#141417]">
        <h3 className="text-[#00e5cc] font-bold text-sm flex items-center gap-2">
          <Type className="w-4 h-4" /> Inspektor Tekstu
        </h3>
      </div>

      <div className="p-4 space-y-6">
        
        {/* Treść (Content) */}
        <div className="space-y-3">
          <label className="text-xs font-mono font-bold text-zinc-400 uppercase tracking-wider">Treść tekstu</label>
          <textarea 
            className="w-full bg-[#141417] border border-[#27272a] rounded-lg p-3 text-white text-xs focus:outline-none focus:border-[#00e5cc] transition-colors resize-none h-24"
            value={layer.text}
            onChange={(e) => update({ text: e.target.value })}
            placeholder="Wpisz tekst..."
          />
        </div>

        {/* Styl i Typografia (Style & Typography) */}
        <div className="space-y-3">
          <label className="text-xs font-mono font-bold text-zinc-400 uppercase tracking-wider">Styl i Typografia</label>
          
          <div className="grid grid-cols-2 gap-2">
            {(['standard', 'elegant', 'minimalist', 'cinematic'] as const).map(style => (
              <button
                key={style}
                onClick={() => update({ style: style as TextLayer['style'] })}
                className={`py-2 px-3 rounded-lg text-xs border cursor-pointer transition-colors ${layer.style === style ? 'border-[#00e5cc] bg-[#00e5cc]/15 text-[#00e5cc] font-semibold' : 'border-[#27272a] bg-[#141417] text-zinc-400 hover:text-white hover:border-zinc-600'}`}
              >
                {style.charAt(0).toUpperCase() + style.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* Rozmiar (Size) */}
        <div className="space-y-3">
          <div className="flex justify-between">
            <label className="text-xs font-mono font-bold text-zinc-400 uppercase tracking-wider">Rozmiar</label>
            <span className="text-xs text-[#00e5cc] font-mono tabular-nums font-bold">{layer.fontSize.toFixed(1)}x</span>
          </div>
          <input 
            type="range" 
            min="0.5" 
            max="10" 
            step="0.1" 
            value={layer.fontSize}
            onChange={(e) => update({ fontSize: parseFloat(e.target.value) })}
            className="w-full h-8 accent-[#00e5cc] cursor-pointer"
          />
        </div>

        {/* Kolor (Color) */}
        <div className="space-y-3">
          <label className="text-xs font-mono font-bold text-zinc-400 uppercase tracking-wider">Kolor</label>
          <div className="flex items-center gap-3">
            <input 
              type="color" 
              value={layer.color}
              onChange={(e) => update({ color: e.target.value })}
              className="w-8 h-8 rounded border-none bg-transparent cursor-pointer"
            />
            <input 
              type="text" 
              value={layer.color}
              onChange={(e) => update({ color: e.target.value })}
              className="flex-1 h-11 bg-[#141417] border border-[#27272a] rounded-lg px-3 text-sm text-white font-mono focus:outline-none focus:border-[#00e5cc]"
            />
          </div>
        </div>

        {/* Pozycja (Position X/Y) */}
        <div className="space-y-3">
          <label className="text-xs font-mono font-bold text-zinc-400 uppercase tracking-wider">Pozycja na ekranie</label>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-500">Poziomo (X)</span>
                <span className="text-white font-mono tabular-nums">{(layer.position.x * 100).toFixed(0)}%</span>
              </div>
              <input 
                type="range" 
                min="0" max="1" step="0.01" 
                value={layer.position.x}
                onChange={(e) => update({ position: { ...layer.position, x: parseFloat(e.target.value) }})}
                className="w-full accent-[#00e5cc] cursor-pointer"
              />
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-xs">
                <span className="text-zinc-500">Pionowo (Y)</span>
                <span className="text-white font-mono tabular-nums">{(layer.position.y * 100).toFixed(0)}%</span>
              </div>
              <input 
                type="range" 
                min="0" max="1" step="0.01" 
                value={layer.position.y}
                onChange={(e) => update({ position: { ...layer.position, y: parseFloat(e.target.value) }})}
                className="w-full accent-[#00e5cc] cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Timing (Czas trwania) */}
        <div className="space-y-3 pt-4 border-t border-[#27272a]">
          <label className="text-xs font-mono font-bold text-zinc-400 uppercase tracking-wider">Czas wyświetlania</label>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <span className="text-[10px] text-zinc-500 uppercase block">Start (s)</span>
              <input 
                type="number" 
                min="0" 
                step="0.5" 
                value={layer.timelineStart.toFixed(1)}
                onChange={(e) => update({ timelineStart: parseFloat(e.target.value) })}
                className="w-full h-11 bg-[#141417] border border-[#27272a] rounded-lg px-3 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-[#00e5cc]"
              />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] text-zinc-500 uppercase block">Czas trwania (s)</span>
              <input 
                type="number" 
                min="0.1" 
                step="0.5" 
                value={layer.duration.toFixed(1)}
                onChange={(e) => update({ duration: parseFloat(e.target.value) })}
                className="w-full h-11 bg-[#141417] border border-[#27272a] rounded-lg px-3 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-[#00e5cc]"
              />
            </div>
          </div>
        </div>
        
      </div>
    </div>
  );
}
