'use client';

import React, { useRef, useState } from 'react';
import { Mic, MicOff, Volume2, VolumeX } from 'lucide-react';

export function VoiceControls({
  onTranscript,
  ttsEnabled,
  onToggleTts,
}: {
  onTranscript: (text: string) => void;
  ttsEnabled: boolean;
  onToggleTts: () => void;
}) {
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  const toggleListen = () => {
    const SpeechRec =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    if (!SpeechRec) {
      alert('Speech recognition is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) onTranscript(transcript);
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  };

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={toggleListen}
        title={listening ? 'Stop voice input' : 'Voice order (STT)'}
        className={`rounded-lg p-2 transition ${
          listening
            ? 'animate-pulse bg-red-100 text-red-600'
            : 'text-stone-500 hover:bg-stone-100 hover:text-orange-600'
        }`}
      >
        {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
      </button>
      <button
        type="button"
        onClick={onToggleTts}
        title={ttsEnabled ? 'Disable spoken replies (TTS)' : 'Enable spoken replies (TTS)'}
        className={`rounded-lg p-2 transition ${
          ttsEnabled
            ? 'bg-orange-50 text-orange-600'
            : 'text-stone-500 hover:bg-stone-100 hover:text-stone-800'
        }`}
      >
        {ttsEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
      </button>
    </div>
  );
}
