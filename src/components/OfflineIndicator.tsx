import React, { useEffect, useState } from 'react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { WifiOff, RefreshCw } from 'lucide-react';
import { getPendingDirectorNotes } from '../lib/offlineSync';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [pendingCount, setPendingCount] = useState(0);

  useEffect(() => {
    getPendingDirectorNotes().then(notes => setPendingCount(notes.length));
    const interval = setInterval(() => {
      getPendingDirectorNotes().then(notes => setPendingCount(notes.length));
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  if (isOnline && pendingCount === 0) return null;

  return (
    <div 
      id="offline-status-banner"
      className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-50 flex items-center justify-between gap-3 rounded-2xl bg-[#18181b]/95 border border-[#27272a] backdrop-blur-xl px-4 py-3 text-xs text-zinc-100 shadow-2xl animate-in fade-in slide-in-from-bottom-2 duration-300"
    >
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-xl bg-amber-500/15 flex items-center justify-center shrink-0 border border-amber-500/35">
          <WifiOff className="w-4 h-4 text-amber-400" />
        </div>
        <div>
          <p className="font-bold text-sm text-white flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400 animate-ping" />
            {!isOnline ? 'Tryb Offline Aktywny' : 'Oczekiwanie na Sync'}
          </p>
          <p className="text-[11px] text-zinc-400 leading-tight mt-0.5 tabular-nums">
            {pendingCount > 0 
              ? `${pendingCount} notatek w kolejce Background Sync (automatyczna wysyłka).`
              : 'Dostępny ostatni projekt i pliki lokalne.'}
          </p>
        </div>
      </div>
      {pendingCount > 0 && (
        <div className="flex items-center gap-1.5 bg-[#00e5cc]/15 px-3 py-1.5 rounded-xl border border-[#00e5cc]/35 text-[11px] font-mono font-bold text-[#00e5cc] shrink-0 shadow tabular-nums">
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#00e5cc]" />
          <span>{pendingCount} w tle</span>
        </div>
      )}
    </div>
  );
};
