/**
 * CineForge Studio - AI Auto-Captions & Dynamic Subtitle Engine
 * Generates synchronized subtitle tracks using Web Speech API, AI Transcription, and SRT/VTT parsing.
 */

import type { TextLayer, SubtitleStyle, TextAnimation, MediaClip, TimelineItem } from '../../types/project';
import { resolveClipMediaUrl, getMediaArrayBuffer } from '../media/mediaResolver';

export interface CaptionSegment {
  id: string;
  text: string;
  startTime: number;
  endTime: number;
  speaker?: string;
  confidence?: number;
  words?: Array<{ word: string; start: number; end: number }>;
}

export interface SubtitlePresetConfig {
  id: SubtitleStyle;
  name: string;
  description: string;
  fontSize: number;
  fontFamily: string;
  fontWeight: 'normal' | 'bold' | '300' | '600' | '800';
  color: string;
  backgroundColor?: string;
  outlineColor?: string;
  outlineWidth?: number;
  animation: TextAnimation;
  position: { x: number; y: number };
}

export const SUBTITLE_PRESETS: SubtitlePresetConfig[] = [
  {
    id: 'classic',
    name: 'Klasyczny Kinowy',
    description: 'Czysta, czytelna czcionka z subtelnym cieniem w dolnej części kadru.',
    fontSize: 30,
    fontFamily: '"Cinzel", "Playfair Display", "Times New Roman", serif',
    fontWeight: 'bold',
    color: '#FFFFFF',
    outlineColor: '#000000',
    outlineWidth: 2,
    animation: 'fade',
    position: { x: 0.5, y: 0.88 }
  },
  {
    id: 'karaoke_glow',
    name: 'Viral Karaoke Glow',
    description: 'Dynamiczne podświetlenie słowo po słowie z kontrastowym tłem.',
    fontSize: 36,
    fontFamily: '"Plus Jakarta Sans", "Montserrat", "Inter", sans-serif',
    fontWeight: '800',
    color: '#FFFFFF',
    backgroundColor: 'rgba(9, 9, 11, 0.78)',
    outlineColor: '#000000',
    outlineWidth: 3,
    animation: 'scale',
    position: { x: 0.5, y: 0.82 }
  },
  {
    id: 'modern_minimal',
    name: 'Modern Minimal',
    description: 'Elegancka, nowoczesna typografia bez zbędnych ramek.',
    fontSize: 28,
    fontFamily: '"Inter", system-ui, -apple-system, sans-serif',
    fontWeight: '600',
    color: '#FFFFFF',
    outlineColor: 'rgba(0,0,0,0.8)',
    outlineWidth: 1.5,
    animation: 'fade',
    position: { x: 0.5, y: 0.86 }
  },
  {
    id: 'boxed_retro',
    name: 'Boxed Studio Slate',
    description: 'Kontrastowy ciemny prostokąt z wyrazistym białym tekstem.',
    fontSize: 32,
    fontFamily: '"JetBrains Mono", "Roboto Mono", monospace',
    fontWeight: 'bold',
    color: '#FFFFFF',
    backgroundColor: 'rgba(10, 10, 15, 0.92)',
    animation: 'typewriter',
    position: { x: 0.5, y: 0.85 }
  },
  {
    id: 'neon_cyber',
    name: 'Cyan Neon Glow',
    description: 'Wyrazisty cyjanowy akcent pasujący do dynamicznych rolek.',
    fontSize: 34,
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    fontWeight: '800',
    color: '#00E5CC',
    outlineColor: '#09090B',
    outlineWidth: 2,
    animation: 'bounce',
    position: { x: 0.5, y: 0.82 }
  },
  {
    id: 'elegant',
    name: 'Szampański Elegancki',
    description: 'Szlachetna typografia do filmów dokumentalnych i reportaży.',
    fontSize: 30,
    fontFamily: '"Cinzel", "Playfair Display", Georgia, serif',
    fontWeight: 'bold',
    color: '#F4F4F5',
    outlineColor: '#000000',
    outlineWidth: 2,
    animation: 'fade',
    position: { x: 0.5, y: 0.87 }
  }
];

function writeWavString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

function encodeMono16kWavBase64(samples: Float32Array, sampleRate: number): string {
  const byteLength = 44 + samples.length * 2;
  const buffer = new ArrayBuffer(byteLength);
  const view = new DataView(buffer);

  writeWavString(view, 0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeWavString(view, 8, 'WAVE');
  writeWavString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeWavString(view, 36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Extracts a 16kHz mono PCM WAV segment (base64) directly from a MediaClip (video or audio)
 * strictly on demand when the user requests video-audio caption transcription.
 */
export async function extractClipAudioWavBase64(
  clip: MediaClip,
  sourceStart: number = 0,
  sourceEnd?: number
): Promise<{ base64: string; mimeType: string; duration: number } | null> {
  if (!clip || clip.type === 'image') return null;

  const resolvedUrl = await resolveClipMediaUrl(clip, false);
  const rawBuffer = await getMediaArrayBuffer(clip.id, clip.file, resolvedUrl || clip.objectUrl);
  if (!rawBuffer || rawBuffer.byteLength === 0) {
    return null;
  }

  const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('Przeglądarka nie obsługuje Web Audio API.');
  }

  const decodeCtx = new AudioCtx();
  try {
    const decoded = await decodeCtx.decodeAudioData(rawBuffer.slice(0));
    const clipStart = Math.max(0, Math.min(sourceStart, decoded.duration));
    const clipEnd = Math.min(
      decoded.duration,
      sourceEnd !== undefined ? Math.max(clipStart + 0.5, sourceEnd) : decoded.duration
    );
    // Cap segment length to 180s for fast/reliable upload
    const targetDuration = Math.min(180, Math.max(0.5, clipEnd - clipStart));
    const targetRate = 16000;
    const frameCount = Math.max(1, Math.floor(targetDuration * targetRate));

    const offlineCtx = new OfflineAudioContext(1, frameCount, targetRate);
    const source = offlineCtx.createBufferSource();
    source.buffer = decoded;
    source.connect(offlineCtx.destination);
    source.start(0, clipStart, targetDuration);

    const rendered = await offlineCtx.startRendering();
    const monoSamples = rendered.getChannelData(0);

    // Quick RMS silence check so silent/music-less B-roll doesn't waste requests
    let sumSq = 0;
    const stride = Math.max(1, Math.floor(monoSamples.length / 4000));
    let count = 0;
    for (let i = 0; i < monoSamples.length; i += stride) {
      sumSq += monoSamples[i] * monoSamples[i];
      count++;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, count));
    if (rms < 0.001) {
      return null;
    }

    const base64 = encodeMono16kWavBase64(monoSamples, targetRate);
    return { base64, mimeType: 'audio/wav', duration: targetDuration };
  } finally {
    try {
      await decodeCtx.close();
    } catch {}
  }
}

/**
 * Generates word-level timing array for Karaoke highlight mode
 */
function buildWordTimings(text: string, startSec: number, endSec: number) {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const totalDur = Math.max(0.4, endSec - startSec);
  const perWord = totalDur / words.length;
  return words.map((word, idx) => ({
    word,
    start: Number((startSec + idx * perWord).toFixed(2)),
    end: Number((startSec + (idx + 1) * perWord).toFixed(2))
  }));
}

/**
 * Extracts audio from active timeline video/audio clips (or media library fallback),
 * transcribes spoken dialogue via `/api/transcribe-audio`, and returns timeline-aligned CaptionSegments.
 */
export async function transcribeTimelineMediaAudio(
  clips: MediaClip[],
  timelineItems: TimelineItem[],
  language: string = 'pl-PL',
  onProgress?: (statusText: string) => void
): Promise<CaptionSegment[]> {
  const clipMap = new Map(clips.map((c) => [c.id, c]));
  const sortedItems = [...timelineItems]
    .sort((a, b) => a.timelineStart - b.timelineStart)
    .filter((item) => {
      const c = clipMap.get(item.clipId);
      return c && (c.type === 'video' || c.type === 'audio') && !item.muted;
    });

  // Fallback to mediaLibrary if timeline is empty
  const targets: Array<{ clip: MediaClip; sourceStart: number; sourceEnd: number; timelineStart: number; speed: number }> =
    sortedItems.length > 0
      ? sortedItems.map((item) => ({
          clip: clipMap.get(item.clipId)!,
          sourceStart: item.sourceStart,
          sourceEnd: item.sourceEnd,
          timelineStart: item.timelineStart,
          speed: item.speed || 1
        }))
      : clips
          .filter((c) => c.type === 'video' || c.type === 'audio')
          .reduce<Array<{ clip: MediaClip; sourceStart: number; sourceEnd: number; timelineStart: number; speed: number }>>(
            (acc, clip) => {
              const prevEnd = acc.length > 0 ? acc[acc.length - 1].timelineStart + (acc[acc.length - 1].sourceEnd - acc[acc.length - 1].sourceStart) : 0;
              acc.push({
                clip,
                sourceStart: 0,
                sourceEnd: clip.duration || 10,
                timelineStart: prevEnd,
                speed: 1
              });
              return acc;
            },
            []
          );

  if (targets.length === 0) {
    throw new Error('Brak klipów wideo lub audio ze ścieżką dźwiękową do transkrypcji.');
  }

  const allCaptions: CaptionSegment[] = [];

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    onProgress?.(`Ekstrakcja ścieżki audio (${i + 1}/${targets.length}): ${t.clip.name}...`);

    const extracted = await extractClipAudioWavBase64(t.clip, t.sourceStart, t.sourceEnd);
    if (!extracted) continue;

    onProgress?.(`Transkrypcja AI (${i + 1}/${targets.length}): ${t.clip.name}...`);
    const res = await fetch('/api/transcribe-audio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audioBase64: extracted.base64,
        mimeType: extracted.mimeType,
        language,
        durationSec: extracted.duration
      })
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || `Błąd serwera transkrypcji (${res.status}).`);
    }

    const data = await res.json();
    const rawSegments: Array<{ startTime: number; endTime: number; text: string }> = data.segments || [];

    rawSegments.forEach((seg, segIdx) => {
      const absStart = Number((t.timelineStart + seg.startTime / t.speed).toFixed(2));
      const absEnd = Number(Math.max(absStart + 0.5, t.timelineStart + seg.endTime / t.speed).toFixed(2));
      allCaptions.push({
        id: `ai_audio_${Date.now()}_${i}_${segIdx}`,
        text: seg.text,
        startTime: absStart,
        endTime: absEnd,
        words: buildWordTimings(seg.text, absStart, absEnd)
      });
    });
  }

  return allCaptions.sort((a, b) => a.startTime - b.startTime);
}

/**
 * Converts CaptionSegments into Kapi-Studio project TextLayers ready for Timeline & Exporter
 */
export function convertCaptionsToTextLayers(
  captions: CaptionSegment[],
  presetId: SubtitleStyle = 'karaoke_glow'
): TextLayer[] {
  const preset = SUBTITLE_PRESETS.find(p => p.id === presetId) || SUBTITLE_PRESETS[0];

  return captions.map((cap, index) => {
    const duration = Math.max(0.5, cap.endTime - cap.startTime);
    const wordsTiming = cap.words && cap.words.length > 0
      ? cap.words
      : buildWordTimings(cap.text, cap.startTime, cap.endTime);

    return {
      id: `caption_${Date.now()}_${index}_${Math.random().toString(36).substring(2, 6)}`,
      text: cap.text,
      type: 'caption',
      style: preset.id,
      timelineStart: Number(cap.startTime.toFixed(3)),
      duration: Number(duration.toFixed(3)),
      position: { ...preset.position },
      fontSize: preset.fontSize,
      fontFamily: preset.fontFamily,
      fontWeight: preset.fontWeight,
      color: preset.color,
      backgroundColor: preset.backgroundColor,
      outlineColor: preset.outlineColor,
      outlineWidth: preset.outlineWidth,
      animation: preset.animation,
      shadow: true,
      opacity: 1.0,
      subtitleSpeaker: cap.speaker,
      wordsTiming
    };
  });
}

/**
 * Parses standard SRT (SubRip) format text into structured CaptionSegments
 */
export function parseSRT(srtContent: string): CaptionSegment[] {
  const clean = srtContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = clean.split('\n\n');
  const results: CaptionSegment[] = [];

  const timeRegex = /(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/;

  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i].trim().split('\n');
    if (lines.length < 2) continue;

    let timeLineIdx = 0;
    if (/^\d+$/.test(lines[0].trim())) {
      timeLineIdx = 1;
    }

    const match = lines[timeLineIdx]?.match(timeRegex);
    if (!match) continue;

    const startSec = 
      parseInt(match[1], 10) * 3600 +
      parseInt(match[2], 10) * 60 +
      parseInt(match[3], 10) +
      parseInt(match[4], 10) / 1000;

    const endSec = 
      parseInt(match[5], 10) * 3600 +
      parseInt(match[6], 10) * 60 +
      parseInt(match[7], 10) +
      parseInt(match[8], 10) / 1000;

    const textLines = lines.slice(timeLineIdx + 1).join('\n').trim();
    if (textLines) {
      results.push({
        id: `srt_${i}_${Math.round(startSec * 1000)}`,
        text: textLines,
        startTime: Number(startSec.toFixed(3)),
        endTime: Number(endSec.toFixed(3))
      });
    }
  }

  return results;
}

function formatSrtTime(sec: number): string {
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 1000);
  return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')},${ms.toString().padStart(3, '0')}`;
}

export function exportToSRT(textLayers: TextLayer[]): string {
  const captions = textLayers
    .filter(t => t.type === 'caption' || t.type === 'subtitle')
    .sort((a, b) => a.timelineStart - b.timelineStart);

  return captions.map((c, idx) => {
    const num = idx + 1;
    const start = formatSrtTime(c.timelineStart);
    const end = formatSrtTime(c.timelineStart + c.duration);
    return `${num}\n${start} --> ${end}\n${c.text}\n`;
  }).join('\n');
}

export class SpeechTranscriptionEngine {
  private recognition: any = null;
  private isListening: boolean = false;

  constructor(private lang: string = 'pl-PL') {
    const SpeechClass = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechClass) {
      this.recognition = new SpeechClass();
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.lang = lang;
    }
  }

  public isSupported(): boolean {
    return Boolean(this.recognition);
  }

  public setLanguage(lang: string): void {
    this.lang = lang;
    if (this.recognition) {
      this.recognition.lang = lang;
    }
  }

  public startTranscription(
    onResult: (captions: CaptionSegment[], isFinalChunk: boolean) => void,
    onError?: (err: any) => void
  ): void {
    if (!this.recognition || this.isListening) return;

    let sessionStartTime = Date.now();

    this.recognition.onresult = (event: any) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0].transcript.trim();
        const isFinal = res.isFinal;
        const nowSec = (Date.now() - sessionStartTime) / 1000;

        if (transcript) {
          const seg: CaptionSegment = {
            id: `speech_${i}_${Date.now()}`,
            text: transcript,
            startTime: Math.max(0, nowSec - (transcript.length * 0.08)),
            endTime: Math.max(1, nowSec + 0.4),
            confidence: res[0].confidence || 0.9
          };
          onResult([seg], isFinal);
        }
      }
    };

    this.recognition.onerror = (e: any) => {
      console.warn('[SpeechTranscriptionEngine] Recognition error:', e);
      if (e?.error === 'no-speech') {
        return;
      }
      let errorMsg = 'Błąd rozpoznawania mowy.';
      if (e?.error === 'not-allowed') {
        errorMsg = 'Brak uprawnień do mikrofonu. Zezwól na uprawnienie "Mikrofon" w przeglądarce.';
      } else if (e?.error === 'audio-capture') {
        errorMsg = 'Nie wykryto sprawnego mikrofonu w Twoim urządzeniu.';
      } else if (e?.error === 'network') {
        errorMsg = 'Błąd sieciowy usługi rozpoznawania mowy.';
      } else if (e?.message) {
        errorMsg = e.message;
      }
      onError?.({ ...e, message: errorMsg });
    };

    try {
      this.isListening = true;
      sessionStartTime = Date.now();
      this.recognition.start();
    } catch (e) {
      console.error('[SpeechTranscriptionEngine] Could not start speech recognition:', e);
    }
  }

  public stopTranscription(): void {
    if (this.recognition && this.isListening) {
      try {
        this.recognition.stop();
      } catch (e) {}
      this.isListening = false;
    }
  }
}
