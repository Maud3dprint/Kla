import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  MessageCircleQuestion,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { KeyboardLayout } from '../types/music';

export interface AiCoachContextSnapshot {
  keyboardLayout: KeyboardLayout;
  viewMode: 'play' | 'midi';
  gameOpen: boolean;
  gameLevelNumber?: number;
  gameLevelTitle?: string;
  activeInstrumentName: string;
  activeSlotNumber: number;
  quickSlotsNames: string[];
  scaleName: string;
  bpm: number;
  activeSection: string;
  sectionsList: string[];
  arpMode: string;
  stepRecActive: boolean;
  realInstrumentOpen: boolean;
  hasEvents: boolean;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
  retryPrompt?: string;
}

interface AiCoachDrawerProps {
  context: AiCoachContextSnapshot;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const QUICK_PROMPTS = [
  'Comment enregistrer une mélodie ?',
  'Comment faire un arpège complet ?',
  'Comment ajouter la batterie et superposer des instruments ?',
  'Comment changer l’instrument d’un MIDI importé ?',
  'Comment exporter en vidéo ou en audio WAV ?',
  'Comment enregistrer ma voix au micro ?',
];

/** Rendu React propre (gras **texte** et retours à la ligne, zéro raw HTML) */
function renderFormattedText(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return (
      <div key={lineIdx} className={line.trim() === '' ? 'h-2' : 'leading-relaxed'}>
        {parts.map((part, pIdx) => {
          if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return (
              <strong key={pIdx} className="font-extrabold text-[#0F172A]">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return <React.Fragment key={pIdx}>{part}</React.Fragment>;
        })}
      </div>
    );
  });
}

export const AiCoachDrawer: React.FC<AiCoachDrawerProps> = ({
  context,
  open,
  onOpenChange,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Bonjour ! Je suis votre assistant KlaSynth. Posez-moi n’importe quelle question (ex. « Comment enregistrer ? », « Quelles touches pour l’arpège ? », « Comment exporter en vidéo ? ») et je vous guide pas à pas avec les bonnes touches !',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
    }
  }, [open]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, loading, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onOpenChange(false);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onOpenChange]);

  const sendQuestion = async (rawText: string, isRetry = false) => {
    const text = rawText.trim();
    if (!text || loading) return;

    const nextHistory = messages
      .filter((m) => m.id !== 'welcome' && !m.isError)
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    if (isRetry) {
      setMessages((prev) => prev.filter((m) => !m.isError));
    } else {
      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text,
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
    }
    setLoading(true);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 30000);

    try {
      const resp = await fetch('/api/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        credentials: 'same-origin',
        signal: controller.signal,
        body: JSON.stringify({
          message: text,
          history: nextHistory,
          context,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
      };

      if (!resp.ok || !data.reply) {
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        const fallbackMsg = isOffline
          ? 'Votre appareil semble actuellement hors ligne. Reconnectez-vous puis cliquez sur Réessayer.'
          : resp.status === 404 || resp.status === 405
            ? 'L’assistant IA nécessite le serveur de l’application (ouvrez KlaSynth depuis le lien principal de l’appli, pas un fichier local).'
            : 'Le serveur d’aide a mis trop de temps ou n’a pas pu répondre. Cliquez sur « Réessayer » dans un instant.';

        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            text: data.error || fallbackMsg,
            isError: true,
            retryPrompt: text,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: data.reply!,
          },
        ]);
      }
    } catch (err: unknown) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: isOffline
            ? 'Votre appareil semble actuellement hors ligne. Reconnectez-vous puis cliquez sur Réessayer.'
            : isAbort
              ? 'La réponse a pris un peu trop de temps. Cliquez sur « Réessayer » pour relancer la question.'
              : 'Le serveur de l’assistant n’a pas répondu à temps. Cliquez sur « Réessayer » dans quelques secondes.',
          isError: true,
          retryPrompt: text,
        },
      ]);
    } finally {
      window.clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  const handleResetChat = () => {
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        text: 'Discussion réinitialisée ! De quoi avez-vous besoin dans KlaSynth ?',
      },
    ]);
  };

  const modeBadge = context.gameOpen
    ? `Mode Jeu · Niv. ${context.gameLevelNumber ?? 1}`
    : context.viewMode === 'midi'
      ? 'Mode MIDI'
      : 'Studio';

  return (
    <>
      {/* Bouton flottant discret accessible dans TOUS les modes (Studio, Mode Jeu, Mode MIDI) */}
      {!open && (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          title="Discuter avec l’assistant IA KlaSynth (gratuit, connaît toutes les touches)"
          className="fixed bottom-3 right-3 z-40 h-11 px-4 rounded-2xl bg-[#0284C7] hover:bg-[#0369A1] text-white shadow-lg border-2 border-white/80 flex items-center gap-2 text-xs sm:text-sm font-extrabold cursor-pointer transition-transform hover:scale-[1.03]"
        >
          <MessageCircleQuestion className="w-4 h-4 shrink-0" />
          <span>Aide IA</span>
        </button>
      )}

      {/* Tiroir de discussion propre & lumineux */}
      {open && (
        <aside
          aria-label="Assistant IA KlaSynth"
          className="fixed bottom-3 right-3 z-50 w-[min(410px,calc(100vw-24px))] h-[min(560px,calc(100dvh-24px))] rounded-2xl bg-white border-2 border-[#CBD5E1] shadow-2xl flex flex-col overflow-hidden"
        >
          {/* En-tête */}
          <div className="shrink-0 bg-[#0F172A] text-white px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#0284C7] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold leading-tight truncate">
                  Assistant KlaSynth (IA)
                </div>
                <div className="text-[11px] text-[#94A3B8] truncate">
                  {modeBadge} · Clavier {context.keyboardLayout.toUpperCase()} ·{' '}
                  {context.activeInstrumentName}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleResetChat}
                title="Effacer la conversation"
                className="w-7 h-7 rounded-lg hover:bg-white/10 text-[#CBD5E1] hover:text-white flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                title="Fermer l’assistant (Échap)"
                className="w-7 h-7 rounded-lg hover:bg-white/10 text-[#CBD5E1] hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div
            ref={listRef}
            className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5 bg-[#F8FAFC]"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] shadow-xs ${
                    msg.role === 'user'
                      ? 'bg-[#0284C7] text-white rounded-br-sm font-medium'
                      : msg.isError
                        ? 'bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-bl-sm'
                        : 'bg-white border border-[#E2E8F0] text-[#1E293B] rounded-bl-sm'
                  }`}
                >
                  {msg.isError && (
                    <div className="flex items-center gap-1 font-extrabold mb-1 text-[#B91C1C]">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>Information</span>
                    </div>
                  )}
                  {msg.role === 'user' ? (
                    <div className="leading-relaxed">{msg.text}</div>
                  ) : (
                    renderFormattedText(msg.text)
                  )}
                  {msg.isError && msg.retryPrompt && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void sendQuestion(msg.retryPrompt!, true)}
                      className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Réessayer</span>
                    </button>
                  )}
                </div>
              </div>
            ))}

            {loading && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm bg-white border border-[#E2E8F0] px-3.5 py-2.5 text-xs text-[#475569] flex items-center gap-2 shadow-xs">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0284C7]" />
                  <span>Je cherche les touches exactes pour vous…</span>
                </div>
              </div>
            )}

            {/* Questions rapides en 1 clic quand la conversation débute */}
            {messages.length <= 2 && !loading && (
              <div className="pt-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] mb-1.5 px-0.5">
                  Questions fréquentes (1 clic) :
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void sendQuestion(q)}
                      className="text-left text-[11px] font-semibold px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#EFF6FF] border border-[#CBD5E1] hover:border-[#7DD3FC] text-[#0F172A] cursor-pointer transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Zone de saisie */}
          <form
            onSubmit={handleSubmit}
            className="shrink-0 bg-white border-t border-[#E2E8F0] p-2.5 flex items-center gap-2"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Posez votre question (ex. comment enregistrer ?)"
              disabled={loading}
              className="flex-1 h-10 px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:border-[#0284C7] focus:outline-none text-xs sm:text-sm text-[#0F172A] placeholder:text-[#94A3B8]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="h-10 px-3.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-40 text-white text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </aside>
      )}
    </>
  );
};
