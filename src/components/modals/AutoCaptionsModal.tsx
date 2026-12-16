import React, { useState, useEffect, useRef } from 'react';
import {
  Type,
  Sparkles,
  Mic,
  MicOff,
  FileText,
  Download,
  Upload,
  CheckCircle2,
  X,
  Plus,
  Trash2,
  Film,
  Loader2
} from 'lucide-react';
import type { ProjectState, TextLayer, SubtitleStyle } from '../../types/project';
import {
  CaptionSegment,
  SUBTITLE_PRESETS,
  convertCaptionsToTextLayers,
  parseSRT,
  exportToSRT,
  SpeechTranscriptionEngine,
  transcribeTimelineMediaAudio
} from '../../core/audio/autoCaptionsEngine';
import { useStudioToast } from '../common/ToastContext';

interface AutoCaptionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectState;
  onApplyTextLayers: (textLayers: TextLayer[]) => void;
}

export function AutoCaptionsModal({
  isOpen,
  onClose,
  project,
  onApplyTextLayers
}: AutoCaptionsModalProps) {
  const toast = useStudioToast();

  const [activeTab, setActiveTab] = useState<'ai_speech' | 'srt_import' | 'manual'>('ai_speech');
  const [selectedStyle, setSelectedStyle] = useState<SubtitleStyle>('karaoke_glow');
  const [language, setLanguage] = useState<string>('pl-PL');
  const [isListening, setIsListening] = useState<boolean>(false);
  const [isTranscribingVideo, setIsTranscribingVideo] = useState<boolean>(false);
  const [transcribeStatus, setTranscribeStatus] = useState<string>('');
  const [captionsList, setCaptionsList] = useState<CaptionSegment[]>(() => {
    const existing = (project.textLayers || []).filter(t => t.type === 'caption' || t.type === 'subtitle');
    return existing.map(t => ({
      id: t.id,
      text: t.text,
      startTime: t.timelineStart,
      endTime: t.timelineStart + t.duration,
      speaker: t.subtitleSpeaker,
      words: t.wordsTiming
    }));
  });

  const [rawSrtText, setRawSrtText] = useState<string>('');
  const speechEngineRef = useRef<SpeechTranscriptionEngine | null>(null);

  useEffect(() => {
    if (isOpen && typeof window !== 'undefined') {
      speechEngineRef.current = new SpeechTranscriptionEngine(language);
    }
    return () => {
      speechEngineRef.current?.stopTranscription();
    };
  }, [isOpen, language]);

  if (!isOpen) return null;

  const audioClipCount = (project.mediaLibrary || []).filter(c => c.type === 'video' || c.type === 'audio').length;

  const handleTranscribeFromVideoAudio = async () => {
    if (audioClipCount === 0) {
      toast.showWarning('Dodaj najpierw wideo lub nagranie audio do projektu, aby wygenerować napisy.');
      return;
    }

    setIsTranscribingVideo(true);
    setTranscribeStatus('Analizuję ścieżkę dźwiękową filmu...');
    try {
      const segments = await transcribeTimelineMediaAudio(
        project.mediaLibrary || [],
        project.timelineItems || [],
        language,
        (msg) => setTranscribeStatus(msg)
      );

      if (segments.length === 0) {
        toast.showWarning('Nie wykryto wyraźnej mowy w materiale wideo.');
      } else {
        setCaptionsList(segments);
        toast.showSuccess(`Wygenerowano ${segments.length} zsynchronizowanych napisów z dźwięku filmu.`);
      }
    } catch (err: any) {
      toast.showError(err?.message || 'Nie udało się przeprowadzić transkrypcji audio z filmu.');
    } finally {
      setIsTranscribingVideo(false);
      setTranscribeStatus('');
    }
  };

  const handleToggleMic = () => {
    if (!speechEngineRef.current?.isSupported()) {
      toast.showWarning('Transkrypcja mowy z mikrofonu wymaga wsparcia SpeechRecognition (Chrome, Edge, Safari).');
      return;
    }

    if (isListening) {
      speechEngineRef.current.stopTranscription();
      setIsListening(false);
      toast.showInfo('Zatrzymano nagrywanie transkrypcji.');
    } else {
      speechEngineRef.current.setLanguage(language);
      speechEngineRef.current.startTranscription(
        (newCaps) => {
          setCaptionsList(prev => {
            const updated = [...prev];
            newCaps.forEach(nc => {
              const existingIdx = updated.findIndex(u => Math.abs(u.startTime - nc.startTime) < 1.0);
              if (existingIdx >= 0) {
                updated[existingIdx] = nc;
              } else {
                updated.push(nc);
              }
            });
            return updated.sort((a, b) => a.startTime - b.startTime);
          });
        },
        (err) => {
          setIsListening(false);
          toast.showError(err?.message || 'Brak uprawnień do mikrofonu lub błąd rozpoznawania.');
        }
      );
      setIsListening(true);
      toast.showSuccess('Rozpoczęto nasłuchiwanie mowy z mikrofonu...');
    }
  };

  const handleParseSrtInput = () => {
    if (!rawSrtText.trim()) {
      toast.showWarning('Wklej treść pliku SRT lub VTT.');
      return;
    }
    try {
      const parsed = parseSRT(rawSrtText);
      if (parsed.length === 0) {
        toast.showWarning('Nie wykryto poprawnych segmentów napisów w formacie SRT.');
        return;
      }
      setCaptionsList(parsed);
      toast.showSuccess(`Zaimportowano ${parsed.length} segmentów napisów.`);
      setActiveTab('manual');
    } catch (e: any) {
      toast.showError('Błąd parsowania SRT: ' + e?.message);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      if (text) {
        setRawSrtText(text);
        const parsed = parseSRT(text);
        if (parsed.length > 0) {
          setCaptionsList(parsed);
          toast.showSuccess(`Załadowano plik ${file.name} (${parsed.length} napisów).`);
          setActiveTab('manual');
        }
      }
    };
    reader.readAsText(file);
  };

  const handleAddCaptionRow = () => {
    const lastCap = captionsList[captionsList.length - 1];
    const start = lastCap ? lastCap.endTime + 0.5 : 0;
    const end = start + 3.0;

    setCaptionsList(prev => [
      ...prev,
      {
        id: `cap_custom_${Date.now()}`,
        text: 'Nowa kwestia / napis',
        startTime: Number(start.toFixed(1)),
        endTime: Number(end.toFixed(1))
      }
    ]);
  };

  const handleUpdateCaption = (id: string, updates: Partial<CaptionSegment>) => {
    setCaptionsList(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
  };

  const handleRemoveCaption = (id: string) => {
    setCaptionsList(prev => prev.filter(c => c.id !== id));
  };

  const handleExportSRTFile = () => {
    if (captionsList.length === 0) {
      toast.showWarning('Brak napisów do wyeksportowania.');
      return;
    }
    const layers = convertCaptionsToTextLayers(captionsList, selectedStyle);
    const srtData = exportToSRT(layers);
    const blob = new Blob([srtData], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name || 'kapi_studio'}_subtitles.srt`;
    a.click();
    URL.revokeObjectURL(url);
    toast.showSuccess('Pobrano plik .SRT!');
  };

  const handleApplyToProject = () => {
    if (captionsList.length === 0) {
      toast.showWarning('Brak napisów do zastosowania.');
      return;
    }

    const generatedLayers = convertCaptionsToTextLayers(captionsList, selectedStyle);
    const otherLayers = (project.textLayers || []).filter(t => t.type !== 'caption' && t.type !== 'subtitle');
    const finalLayers = [...otherLayers, ...generatedLayers];

    onApplyTextLayers(finalLayers);
    toast.showSuccess(`Zastosowano ${generatedLayers.length} napisów na osi czasu i podglądzie!`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fadeIn">
      <div className="bg-[#18181b] border border-[#27272a] rounded-2xl w-full max-w-3xl overflow-hidden shadow-[0_16px_50px_rgba(0,0,0,0.85)] flex flex-col max-h-[92vh]">

        {/* Header */}
        <div className="p-5 border-b border-[#27272a] flex items-center justify-between bg-[#141417]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#00e5cc]/15 border border-[#00e5cc]/35 flex items-center justify-center text-[#00e5cc]">
              <Type className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-wide font-sans flex items-center gap-2">
                AUTOMATYCZNE NAPISY & TRANSKRYPCJA
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-[#00e5cc]/15 border border-[#00e5cc]/30 text-[#00e5cc]">
                  AUDIO AI
                </span>
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Generuj napisy ze ścieżki dźwiękowej filmu, dyktuj z mikrofonu lub importuj pliki SRT
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-zinc-400 hover:text-white rounded-xl hover:bg-[#222226] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-[#27272a] bg-[#141417] px-5 gap-4 overflow-x-auto custom-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('ai_speech')}
            className={`py-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'ai_speech'
                ? 'border-[#00e5cc] text-white font-bold'
                : 'border-transparent text-zinc-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-4 h-4 text-[#00e5cc]" />
            <span>Transkrypcja Audio & Mowy</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('manual')}
            className={`py-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'manual'
                ? 'border-[#00e5cc] text-white font-bold'
                : 'border-transparent text-zinc-400 hover:text-white'
            }`}
          >
            <FileText className="w-4 h-4 text-[#00e5cc]" />
            <span className="tabular-nums">Lista Kwestii ({captionsList.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('srt_import')}
            className={`py-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'srt_import'
                ? 'border-[#00e5cc] text-white font-bold'
                : 'border-transparent text-zinc-400 hover:text-white'
            }`}
          >
            <Upload className="w-4 h-4 text-[#00e5cc]" />
            <span>Import / Eksport SRT</span>
          </button>
        </div>

        {/* Body Area */}
        <div className="p-6 overflow-y-auto custom-scrollbar space-y-6 flex-1">

          {/* Subtitle Style Presets Bar */}
          <div>
            <label className="text-xs font-semibold text-[#00e5cc] uppercase tracking-wider block mb-2.5 font-mono">
              Szablon Wizualny Napisów
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {SUBTITLE_PRESETS.map(preset => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSelectedStyle(preset.id)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    selectedStyle === preset.id
                      ? 'bg-[#00e5cc]/15 border-[#00e5cc] text-white shadow-[0_0_12px_rgba(0,229,204,0.16)]'
                      : 'bg-[#141417] border-[#27272a] text-zinc-300 hover:border-zinc-600'
                  }`}
                >
                  <div>
                    <span className="text-xs font-bold block">{preset.name}</span>
                    <span className="text-[10px] text-zinc-400 mt-1 block leading-tight">{preset.description}</span>
                  </div>
                  <div className="mt-3 pt-2 border-t border-white/5 flex items-center justify-between">
                    <span className="text-[9px] font-mono uppercase text-[#00e5cc]">{preset.animation}</span>
                    {selectedStyle === preset.id && <CheckCircle2 className="w-3.5 h-3.5 text-[#00e5cc]" />}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* TAB 1: VIDEO AUDIO & SPEECH RECOGNITION */}
          {activeTab === 'ai_speech' && (
            <div className="space-y-4">
              {/* Language Selector */}
              <div className="flex items-center justify-between bg-[#141417] border border-[#27272a] rounded-xl px-4 py-2.5">
                <span className="text-xs font-medium text-zinc-300">Język rozpoznawania mowy</span>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="bg-[#18181b] border border-[#27272a] text-white text-xs rounded-lg px-3 py-1.5 cursor-pointer outline-none focus:border-[#00e5cc]"
                >
                  <option value="pl-PL">Polski (PL)</option>
                  <option value="en-US">English (US)</option>
                  <option value="de-DE">Deutsch (DE)</option>
                  <option value="es-ES">Español (ES)</option>
                  <option value="fr-FR">Français (FR)</option>
                  <option value="uk-UA">Українська (UA)</option>
                </select>
              </div>

              {/* Card 1: Transcribe from Video / Audio Clips */}
              <div className="p-4 rounded-xl bg-[#141417] border border-[#00e5cc]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-[#00e5cc]/15 border border-[#00e5cc]/30 flex items-center justify-center text-[#00e5cc] shrink-0">
                    {isTranscribingVideo ? <Loader2 className="w-5 h-5 animate-spin" /> : <Film className="w-5 h-5" />}
                  </div>
                  <div>
                    <span className="text-xs font-bold text-white block">
                      Transkrypcja z dźwięku filmu (AI)
                    </span>
                    <p className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                      {transcribeStatus || `Rozpoznaje mowę ze ścieżek wideo/audio projektu (${audioClipCount} plików dostępnych).`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleTranscribeFromVideoAudio}
                  disabled={isTranscribingVideo || audioClipCount === 0}
                  className="px-4 py-2.5 rounded-xl bg-[#00e5cc] hover:bg-[#14f3db] text-[#09090b] font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-45 shrink-0 whitespace-nowrap"
                >
                  {isTranscribingVideo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>{isTranscribingVideo ? 'Transkrybowanie...' : 'Generuj z Audio Filmu'}</span>
                </button>
              </div>

              {/* Card 2: Live Microphone Dictation */}
              <div className="p-4 rounded-xl bg-[#141417] border border-[#27272a] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                    isListening ? 'bg-rose-500/20 text-rose-400 animate-pulse border border-rose-500/40' : 'bg-[#222226] text-zinc-400 border border-[#27272a]'
                  }`}>
                    {isListening ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
                  </div>
                  <div>
                    <span className="text-xs font-bold text-white block">
                      {isListening ? 'Nasłuchiwanie mikrofonu aktywne...' : 'Dyktowanie na żywo z mikrofonu'}
                    </span>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Nagrywaj dialog lub komentarz lektora na żywo bezpośrednio na listę napisów
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleToggleMic}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0 whitespace-nowrap ${
                    isListening
                      ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse'
                      : 'bg-[#222226] hover:bg-[#2e2e33] text-white border border-[#27272a]'
                  }`}
                >
                  {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#00e5cc]" />}
                  <span>{isListening ? 'Zatrzymaj Mikrofon' : 'Start Dyktowania'}</span>
                </button>
              </div>

              {/* Real-time Results Preview */}
              {captionsList.length > 0 && (
                <div className="p-4 rounded-xl bg-[#141417] border border-[#27272a] space-y-2">
                  <div className="flex justify-between items-center text-xs text-zinc-400">
                    <span>Rozpoznane segmenty napisów:</span>
                    <span className="font-mono tabular-nums text-[#00e5cc] font-bold">{captionsList.length} segmentów</span>
                  </div>
                  <div className="max-h-40 overflow-y-auto custom-scrollbar space-y-1.5">
                    {captionsList.map(c => (
                      <div key={c.id} className="p-2 rounded-lg bg-[#18181b] text-xs flex items-center justify-between border border-[#27272a]">
                        <span className="text-white truncate flex-1">{c.text}</span>
                        <span className="text-[10px] font-mono tabular-nums text-[#00e5cc] ml-2 shrink-0">
                          {c.startTime.toFixed(1)}s - {c.endTime.toFixed(1)}s
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: MANUAL CAPTION EDITOR */}
          {activeTab === 'manual' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">Edycja poszczególnych linii dialogowych</span>
                <button
                  type="button"
                  onClick={handleAddCaptionRow}
                  className="px-3 py-1.5 rounded-lg bg-[#222226] hover:bg-[#2e2e33] text-white text-xs font-medium border border-[#27272a] flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#00e5cc]" />
                  <span>Dodaj kwestię</span>
                </button>
              </div>

              <div className="space-y-2 max-h-80 overflow-y-auto custom-scrollbar">
                {captionsList.length === 0 ? (
                  <div className="p-8 text-center text-xs text-zinc-500">
                    Brak dodanych kwestii. Użyj transkrypcji audio AI, dyktowania lub zaimportuj plik SRT.
                  </div>
                ) : (
                  captionsList.map((cap, idx) => (
                    <div key={cap.id} className="p-3 rounded-xl bg-[#141417] border border-[#27272a] flex items-center gap-3">
                      <span className="text-xs font-mono tabular-nums font-bold text-zinc-500 w-6">{idx + 1}.</span>
                      <input
                        type="text"
                        value={cap.text}
                        onChange={(e) => handleUpdateCaption(cap.id, { text: e.target.value })}
                        placeholder="Treść wypowiedzi..."
                        className="flex-1 bg-[#18181b] border border-[#27272a] rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-[#00e5cc]"
                      />
                      <div className="flex items-center gap-1 shrink-0 text-xs font-mono tabular-nums">
                        <input
                          type="number"
                          step="0.1"
                          value={cap.startTime}
                          onChange={(e) => handleUpdateCaption(cap.id, { startTime: parseFloat(e.target.value) || 0 })}
                          className="w-14 bg-[#18181b] border border-[#27272a] rounded-lg px-1.5 py-1 text-center text-white outline-none focus:border-[#00e5cc]"
                          title="Czas początkowy (sekundy)"
                        />
                        <span className="text-zinc-600">-</span>
                        <input
                          type="number"
                          step="0.1"
                          value={cap.endTime}
                          onChange={(e) => handleUpdateCaption(cap.id, { endTime: parseFloat(e.target.value) || 1 })}
                          className="w-14 bg-[#18181b] border border-[#27272a] rounded-lg px-1.5 py-1 text-center text-white outline-none focus:border-[#00e5cc]"
                          title="Czas końcowy (sekundy)"
                        />
                        <span className="text-[10px] text-zinc-500">s</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveCaption(cap.id)}
                        className="p-1.5 text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 3: SRT IMPORT / EXPORT */}
          {activeTab === 'srt_import' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#141417] border border-[#27272a] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-white block">Import pliku .SRT / .VTT</span>
                    <p className="text-[11px] text-zinc-400 mt-0.5">Wgraj plik z dysku lub wklej zawartość tekstową poniżej</p>
                  </div>
                  <label className="px-4 py-2 rounded-xl bg-[#222226] hover:bg-[#2e2e33] text-white text-xs font-semibold border border-[#27272a] flex items-center gap-2 cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-[#00e5cc]" />
                    <span>Wybierz plik SRT</span>
                    <input type="file" accept=".srt,.vtt,.txt" onChange={handleFileUpload} className="hidden" />
                  </label>
                </div>

                <textarea
                  value={rawSrtText}
                  onChange={(e) => setRawSrtText(e.target.value)}
                  placeholder={`1\n00:00:01,000 --> 00:00:04,500\nWitajcie w nowym odcinku!\n\n2\n00:00:05,000 --> 00:00:09,000\nDzisiaj pokażę Wam niesamowity montaż.`}
                  className="w-full h-32 bg-[#18181b] border border-[#27272a] rounded-xl p-3 font-mono text-xs text-white outline-none focus:border-[#00e5cc] custom-scrollbar"
                />

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleParseSrtInput}
                    className="px-4 py-2 rounded-xl bg-[#00e5cc] hover:bg-[#14f3db] text-[#09090b] font-bold text-xs cursor-pointer"
                  >
                    Przetwórz i Załaduj
                  </button>
                </div>
              </div>

              {captionsList.length > 0 && (
                <div className="p-4 rounded-xl bg-[#141417] border border-[#27272a] flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-white block">Eksportuj do pliku .SRT</span>
                    <p className="text-[11px] text-zinc-400 mt-0.5">Pobierz napisy zsynchronizowane z czasem osi montażu</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportSRTFile}
                    className="px-4 py-2 rounded-xl bg-[#222226] hover:bg-[#2e2e33] text-white font-semibold text-xs border border-[#27272a] flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#00e5cc]" />
                    <span>Pobierz .SRT</span>
                  </button>
                </div>
              )}
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="p-5 border-t border-[#27272a] bg-[#141417] flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs text-zinc-400 hover:text-white hover:bg-[#222226] transition-colors cursor-pointer"
          >
            Zamknij
          </button>

          <button
            type="button"
            onClick={handleApplyToProject}
            disabled={captionsList.length === 0}
            className="px-6 py-2.5 rounded-xl bg-[#00e5cc] hover:bg-[#14f3db] text-[#09090b] font-extrabold text-xs flex items-center gap-2 transition-all cursor-pointer disabled:opacity-40"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span className="tabular-nums">Zastosuj Napisy ({captionsList.length}) do Filmu</span>
          </button>
        </div>

      </div>
    </div>
  );
}
