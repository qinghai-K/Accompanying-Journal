'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';

const SDK_URL = process.env.NEXT_PUBLIC_XINGYUN_SDK_URL ?? ''
const GATEWAY_SERVER = process.env.NEXT_PUBLIC_XINGYUN_GATEWAY_SERVER ?? ''
const SENTENCE_END = /[\n.!?]/;
const DIGITAL_HUMAN_READY_EVENT = 'digital-human-ready';
const ROUTE_LOADING_START_EVENT = 'route-transition:start';
const ROUTE_LOADING_DONE_EVENT = 'route-transition:done';
const MAX_INIT_ATTEMPTS = 3;
const INIT_STALL_MS = 6500;
const INIT_READY_TIMEOUT_MS = 45000;
const RETRY_DELAY_MS = 450;

type ChatState = 'loading' | 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';
interface Message { role: 'user' | 'assistant'; content: string }
let sdkScriptPromise: Promise<void> | null = null;
type WindowWithWebkitAudio = Window & typeof globalThis & {
  webkitAudioContext?: typeof AudioContext
}

// Section
function loadSDKScript(): Promise<void> {
  if ((window as any).XmovAvatar) return Promise.resolve();
  if (sdkScriptPromise) return sdkScriptPromise;
  if (!SDK_URL) return Promise.reject(new Error('Digital human SDK URL is not configured'));

  sdkScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${SDK_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('SDK script failed to load')), { once: true });
      return;
    }
    const s = document.createElement('script');
    s.src = SDK_URL;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('SDK script failed to load'));
    document.head.appendChild(s);
  });

  return sdkScriptPromise;
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function encodeWav(samples: Float32Array, sampleRate: number) {
  const buffer = new ArrayBuffer(44 + samples.length * 2)
  const view = new DataView(buffer)
  const writeString = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i))
  }

  writeString(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  writeString(8, 'WAVE')
  writeString(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeString(36, 'data')
  view.setUint32(40, samples.length * 2, true)

  let offset = 44
  for (let i = 0; i < samples.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, samples[i] ?? 0))
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
    offset += 2
  }

  return new Blob([buffer], { type: 'audio/wav' })
}

async function audioBlobToWavBlob(blob: Blob): Promise<Blob> {
  const arrayBuffer = await blob.arrayBuffer()
  const AudioCtx = window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext
  if (!AudioCtx) throw new Error('AudioContext unavailable')
  const audioContext = new AudioCtx()
  const decoded = await audioContext.decodeAudioData(arrayBuffer.slice(0))
  await audioContext.close()

  const sampleRate = 16000
  const frameCount = Math.max(1, Math.ceil(decoded.duration * sampleRate))
  const offline = new OfflineAudioContext(1, frameCount, sampleRate)
  const source = offline.createBufferSource()
  source.buffer = decoded
  source.connect(offline.destination)
  source.start(0)
  const rendered = await offline.startRendering()
  return encodeWav(rendered.getChannelData(0), sampleRate)
}

async function fetchCredentials(): Promise<{ appId: string; appSecret: string }> {
  const res = await fetch('/api/xingyun-token', { method: 'POST' });
  if (!res.ok) {
    const b = await res.json().catch(() => ({}));
    throw new Error(b.error ?? `Credential request failed (${res.status})`);
  }
  const d = await res.json();
  if (!d.appId || !d.appSecret) throw new Error('Credentials are incomplete');
  return d;
}

// Section
export default function DigitalHumanChat() {
  const sdkRef = useRef<any>(null);
  const readyNotifiedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const asrChunksRef = useRef<BlobPart[]>([]);
  const asrPollRef = useRef<number | null>(null);
  const asrBusyRef = useRef(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const messagesRef = useRef<Message[]>([]);

  const [progress, setProgress] = useState(0);
  const [chatState, setChatState] = useState<ChatState>('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [subtitleText, setSubtitleText] = useState('');

  // Section
  useEffect(() => { messagesRef.current = messages; }, [messages]);
  // Section
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, subtitleText]);

  const cleanupAsrCapture = useCallback(() => {
    if (asrPollRef.current !== null) {
      window.clearInterval(asrPollRef.current);
      asrPollRef.current = null;
    }
    mediaRecorderRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    mediaStreamRef.current = null;
    asrChunksRef.current = [];
    asrBusyRef.current = false;
  }, []);

  const transcribeRecordedAudio = useCallback(async (isFinal: boolean) => {
    if (asrBusyRef.current || asrChunksRef.current.length === 0) return '';
    asrBusyRef.current = true;
    try {
      const recorder = mediaRecorderRef.current;
      const mimeType = recorder?.mimeType || 'audio/webm';
      const audioBlob = new Blob(asrChunksRef.current, { type: mimeType });
      const wavBlob = await audioBlobToWavBlob(audioBlob);
      const form = new FormData();
      form.append('audio', wavBlob, 'recording.wav');
      form.append('lang', 'zh');

      const res = await fetch('/api/asr', { method: 'POST', body: form });
      if (!res.ok) {
        const err = await res.text().catch(() => '');
        throw new Error(err || `ASR error ${res.status}`);
      }

      const result = await res.json();
      const text = String(result.text ?? '').trim();
      if (text && !isFinal) setInterimText(text);
      if (isFinal) setInterimText('');
      return text;
    } finally {
      asrBusyRef.current = false;
    }
  }, []);

  // Section
  useEffect(() => {
    let destroyed = false;
    let progressTimer: number | null = null;
    let readyTimer: number | null = null;

    const clearTimers = () => {
      if (progressTimer !== null) window.clearTimeout(progressTimer);
      if (readyTimer !== null) window.clearTimeout(readyTimer);
      progressTimer = null;
      readyTimer = null;
    };

    const resetStallTimer = (reject: (reason?: unknown) => void) => {
      if (progressTimer !== null) window.clearTimeout(progressTimer);
      progressTimer = window.setTimeout(() => {
        reject(new Error('Digital human connection timed out, retrying'));
      }, INIT_STALL_MS);
    };

    const markReady = () => {
      if (destroyed || readyNotifiedRef.current) return;
      readyNotifiedRef.current = true;
      clearTimers();
      setChatState('idle');
      window.dispatchEvent(new Event(DIGITAL_HUMAN_READY_EVENT));
      window.dispatchEvent(new Event(ROUTE_LOADING_DONE_EVENT));
    };

    const createSdk = (appId: string, appSecret: string, XmovAvatar: any) => new XmovAvatar({
      containerId: '#sdk',
      appId,
      appSecret,
      gatewayServer: GATEWAY_SERVER,
      hardwareAcceleration: 'prefer-hardware',
      onMessage: (msg: any) => console.log('[sdk] message:', msg),
      onStateChange: (state: string) => console.log('[sdk] state:', state),
      onStatusChange: (status: number) => console.log('[sdk] status:', status),
      onVoiceStateChange: (vs: string) => {
        console.log('[sdk] voice:', vs);
        if (vs === 'end') {
          sdkRef.current?.interactiveIdle?.();
          setChatState('idle');
          setSubtitleText('');
        }
      },
    });

    const initSdkOnce = async (appId: string, appSecret: string, XmovAvatar: any) => {
      clearTimers();
      setProgress(0);
      setChatState('loading');

      const sdk = createSdk(appId, appSecret, XmovAvatar);
      sdkRef.current = sdk;

      await new Promise<void>((resolve, reject) => {
        resetStallTimer(reject);
        readyTimer = window.setTimeout(() => reject(new Error('Digital human assets timed out, retrying')), INIT_READY_TIMEOUT_MS);

        try {
          sdk.init({
            onDownloadProgress: (p: number) => {
              if (destroyed) return;
              const nextProgress = Number.isFinite(p) ? Math.max(0, Math.min(100, Math.round(p))) : 0;
              setProgress(nextProgress);
              resetStallTimer(reject);
              if (nextProgress >= 100) {
                clearTimers();
                resolve();
              }
            },
          });
        } catch (error) {
          reject(error);
        }
      });
    };

    (async () => {
      try {
        window.dispatchEvent(new CustomEvent(ROUTE_LOADING_START_EVENT, {
          detail: { targetPath: '/demo', holdUntilReady: true },
        }));

        const { appId, appSecret } = await fetchCredentials();
        if (destroyed) return;
        await loadSDKScript();
        if (destroyed) return;

        const XmovAvatar = (window as any).XmovAvatar;
        if (!XmovAvatar) throw new Error('window.XmovAvatar is unavailable');

        for (let attempt = 1; attempt <= MAX_INIT_ATTEMPTS; attempt += 1) {
          try {
            await initSdkOnce(appId, appSecret, XmovAvatar);
            markReady();
            return;
          } catch (error) {
            if (destroyed) return;
            console.warn(`[sdk] init attempt ${attempt} failed:`, error);
            clearTimers();
            sdkRef.current?.destroy?.();
            sdkRef.current = null;
            if (attempt === MAX_INIT_ATTEMPTS) throw error;
            await wait(RETRY_DELAY_MS);
          }
        }
      } catch (err: any) {
        if (!destroyed) {
          setChatState('error');
          setErrorMsg(err.message);
          window.dispatchEvent(new Event(ROUTE_LOADING_DONE_EVENT));
        }
      }
    })();

    return () => {
      destroyed = true;
      clearTimers();
      cleanupAsrCapture();
      abortRef.current?.abort();
      sdkRef.current?.destroy?.();
      sdkRef.current = null;
    };
  }, [cleanupAsrCapture]);

  // Section
  useEffect(() => {
    if (progress >= 100 && chatState === 'loading') {
      setChatState('idle');
      if (!readyNotifiedRef.current) {
        readyNotifiedRef.current = true;
        window.dispatchEvent(new Event(DIGITAL_HUMAN_READY_EVENT));
        window.dispatchEvent(new Event(ROUTE_LOADING_DONE_EVENT));
      }
    }
  }, [progress, chatState]);

  const speakWithDigitalHumanTts = useCallback(async (text: string, isFirst: boolean, isLast: boolean) => {
    const sdk = sdkRef.current;
    if (!sdk) return;

    sdk.speak(text, isFirst, isLast);
  }, []);

  // Section
  const streamChatAndSpeak = useCallback(async (userText: string) => {
    const sdk = sdkRef.current;
    if (!sdk) return;

    // Section
    setChatState('thinking');
    sdk.think?.();
    setSubtitleText('');

    // Section
    setMessages(prev => [...prev, { role: 'user', content: userText }]);

    abortRef.current?.abort();
    abortRef.current = new AbortController();

    try {
      const history = messagesRef.current.slice(-10).map(m => ({
        role: m.role, content: m.content,
      }));

      const res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userText, lang: 'zh', history }),
        signal: abortRef.current.signal,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let sentenceBuf = '';
      let fullText = '';
      let isFirst = true;

      setChatState('speaking');

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const data = line.slice(6).trim();
          if (data === '[DONE]') continue;
          try {
            const delta = JSON.parse(data).choices?.[0]?.delta?.content ?? '';
            if (!delta) continue;
            fullText += delta;
            sentenceBuf += delta;
            setSubtitleText(fullText);

            // Section
            const match = sentenceBuf.match(SENTENCE_END);
            if (match) {
              const idx = match.index! + 1;
              const sentence = sentenceBuf.slice(0, idx);
              sentenceBuf = sentenceBuf.slice(idx);
              console.log(`[chat] speak chunk: "${sentence}" first=${isFirst}`);
              await speakWithDigitalHumanTts(sentence, isFirst, false);
              isFirst = false;
            }
          } catch { /* partial JSON */ }
        }
      }

      // Section
      if (sentenceBuf.trim()) {
        console.log(`[chat] speak final: "${sentenceBuf}" first=${isFirst}`);
        await speakWithDigitalHumanTts(sentenceBuf, isFirst, true);
      } else {
        // Section
        sdk.speak('', false, true);
      }

      // Section
      if (fullText) {
        setMessages(prev => [...prev, { role: 'assistant', content: fullText }]);
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      console.error('[chat] error:', e);
      setErrorMsg(e.message);
      setChatState('idle');
      sdk.interactiveIdle?.();
    }
  }, [speakWithDigitalHumanTts]);

  const startListening = useCallback(async () => {
    if (chatState !== 'idle') return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('This browser does not support recording. Please use Chrome or Edge.');
      return;
    }

    cleanupAsrCapture();
    abortRef.current?.abort();
    setErrorMsg('');
    setInterimText('');
    setSubtitleText('');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType =
        MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
            ? 'audio/webm'
            : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      asrChunksRef.current = [];
      setChatState('listening');
      sdkRef.current?.listen?.();

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) asrChunksRef.current.push(event.data);
      };

      recorder.onerror = () => {
        setErrorMsg('Speech recognition error: recorder');
        setChatState('idle');
        sdkRef.current?.interactiveIdle?.();
        cleanupAsrCapture();
      };

      recorder.onstop = async () => {
        try {
          const transcript = await transcribeRecordedAudio(true);
          cleanupAsrCapture();
          if (transcript.trim()) {
            await streamChatAndSpeak(transcript.trim());
          } else {
            setChatState('idle');
            sdkRef.current?.interactiveIdle?.();
          }
        } catch (e) {
          cleanupAsrCapture();
          setErrorMsg(`Speech recognition error: ${e instanceof Error ? e.message : 'network'}`);
          setChatState('idle');
          sdkRef.current?.interactiveIdle?.();
        }
      };

      recorder.start(1000);
    } catch (e) {
      cleanupAsrCapture();
      setErrorMsg(`Speech recognition error: ${e instanceof Error ? e.message : 'network'}`);
      setChatState('idle');
      sdkRef.current?.interactiveIdle?.();
    }
  }, [chatState, cleanupAsrCapture, streamChatAndSpeak, transcribeRecordedAudio]);

  const stopListening = useCallback(() => {
    if (chatState !== 'listening') return;
    if (asrPollRef.current !== null) {
      window.clearInterval(asrPollRef.current);
      asrPollRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
      return;
    }
    cleanupAsrCapture();
    setChatState('idle');
    sdkRef.current?.interactiveIdle?.();
  }, [chatState, cleanupAsrCapture]);
  // Section
  const handleSend = useCallback(() => {
    const text = inputText.trim();
    if (!text || chatState !== 'idle') return;
    setInputText('');
    streamChatAndSpeak(text);
  }, [inputText, chatState, streamChatAndSpeak]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  }, [handleSend]);

  // Section
  const handleMicToggle = useCallback(() => {
    if (chatState === 'listening') stopListening();
    else if (chatState === 'idle') startListening();
  }, [chatState, startListening, stopListening]);

  // Section
  const isBusy = chatState === 'thinking' || chatState === 'speaking';
  const isListening = chatState === 'listening';

  const STATE_COLORS: Record<string, string> = {
    loading: 'text-white/30', idle: 'text-white/30', listening: 'text-emerald-400',
    thinking: 'text-blue-400', speaking: 'text-violet-400', error: 'text-red-400',
  };
  const STATE_LABELS: Record<string, string> = {
    loading: 'LOADING', idle: 'IDLE', listening: 'LISTENING',
    thinking: 'THINKING', speaking: 'SPEAKING', error: 'ERROR',
  };

  // Section
  return (
    <div className="flex flex-col h-screen bg-black text-white overflow-hidden">
      <Link href="/studio"
        className="fixed right-7 top-7 z-[90] inline-flex h-12 items-center gap-2 rounded-full border border-white/20 bg-black/75 px-6
          text-xs font-mono uppercase tracking-[0.18em] text-white/75 shadow-[0_0_36px_rgba(255,255,255,0.08)]
          backdrop-blur-xl transition-all duration-200 hover:border-white/40 hover:bg-white/10 hover:text-white">
        <span className="text-xl leading-none">&lt;</span>
        Back
      </Link>

      {/* Section */}
      <div className="relative flex-1 min-h-0">
        <div id="sdk" className="w-full h-full" />
      </div>

      {/* Section */}
      <div className="shrink-0 border-t border-white/10 bg-black/90 backdrop-blur-md px-4 py-3">
        {/* Section */}
        <div className="flex items-center gap-3 mb-2 px-1">
          <span className={`text-[10px] font-mono tracking-widest ${STATE_COLORS[chatState]}`}>
            {STATE_LABELS[chatState]}
          </span>
          {interimText && (
            <span className="text-[11px] text-white/25 italic truncate max-w-[20rem]">
              {interimText}
            </span>
          )}
          {errorMsg && (
            <span className="text-[11px] text-red-400/70 truncate max-w-[20rem]">
              {errorMsg}
            </span>
          )}
        </div>

        {/* Section */}
        {messages.length > 0 && (
          <div className="max-h-32 overflow-y-auto mb-2 space-y-1 px-1 scrollbar-thin">
            {messages.map((m, i) => (
              <div key={i} className={`text-xs ${m.role === 'user' ? 'text-blue-300/60 text-right' : 'text-white/40'}`}>
                <span className="text-[9px] font-mono text-white/20 mr-1">
                  {m.role === 'user' ? 'YOU' : 'AI'}
                </span>
                {m.content}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
        )}

        {/* Section */}
        <div className={[
          'flex items-center gap-2 px-3 h-[42px] rounded-2xl border transition-all duration-300',
          isListening
            ? 'border-emerald-400/30 shadow-[0_0_16px_rgba(52,211,153,0.08)] bg-black/60'
            : chatState === 'speaking'
              ? 'border-violet-400/30 shadow-[0_0_16px_rgba(167,139,250,0.08)] bg-black/60'
              : 'border-white/10 bg-black/60',
        ].join(' ')}>
          <input
            type="text"
            value={inputText}
            onChange={e => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a message..."
            disabled={isBusy || isListening}
            className="flex-1 bg-transparent outline-none text-sm text-white/80 placeholder:text-white/20 disabled:cursor-not-allowed disabled:opacity-40 caret-blue-300"
          />

          {/* Section */}
          {inputText.trim() && !isBusy && (
            <button onClick={handleSend} className="text-white/30 hover:text-blue-300 transition-colors px-1">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
                <path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z" />
              </svg>
            </button>
          )}

          {/* Section */}
          <button
            type="button"
            onClick={handleMicToggle}
            disabled={isBusy}
            title={isListening ? 'Stop recording' : 'Voice input'}
            className={[
              'relative flex items-center justify-center w-10 h-10 rounded-full shrink-0',
              'border transition-all duration-200 outline-none',
              isListening
                ? 'border-red-400/80 bg-red-500/20 text-red-300'
                : 'border-white/20 bg-white/5 text-white/50 hover:border-blue-400/50 hover:text-blue-300',
              isBusy ? 'opacity-30 cursor-not-allowed' : '',
            ].join(' ')}
          >
            {isListening && (
              <span className="absolute inset-0 rounded-full border border-red-400/40 animate-ping" />
            )}
            {isListening ? (
              <svg viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
                <rect x="6" y="6" width="12" height="12" rx="2" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                <path d="M12 2a3 3 0 0 1 3 3v7a3 3 0 0 1-6 0V5a3 3 0 0 1 3-3Z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" y1="19" x2="12" y2="22" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
