import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Compass,
  Lock,
  LogOut,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  DemoStepCard,
  DiagramViewId,
  ModelCommand,
} from '../astronomy/aiBridge';

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: ModelCommand[];
  actionSummaries?: string[];
  demoSteps?: DemoStepCard[];
  suggestedDiagramView?: DiagramViewId;
  error?: boolean;
}

export interface AiAuthUserView {
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
}

interface AiTutorChatProps {
  messages: AiChatMessage[];
  isLoading: boolean;
  onSendMessage: (text: string) => void;
  onExecuteCommands: (commands: ModelCommand[]) => void;
  onOpenDiagramView: (view: DiagramViewId) => void;
  onClearChat: () => void;
  authReady: boolean;
  authUser: AiAuthUserView | null;
  isAuthorized: boolean;
  authBusy: boolean;
  authError: string | null;
  onSignInWithGoogle: () => void;
  onSignOut: () => void;
}

const STARTER_PROMPTS = [
  'İstanbul’da 21 Haziran ile 21 Aralık Güneş farkını modelde göster',
  'Enleme göre Gök Ekvatoru neden eğiliyor? Dünya’dan ufka dönüşümle anlat',
  'Galaktik koordinat sistemini ve Samanyolu’nun 62.87° eğimini göster',
  'Ekliptik düzlemi, 23.44° eksen eğikliğini ve NEP noktasını göster',
  '41°K enleminde batmayan (çevrekutup) yıldızları ve PZX üçgenini göster',
  'Ekvator (0°), İstanbul (41°K) ve Kuzey Kutbu (90°K) gökyüzünü karşılaştır',
];

const DIAGRAM_LABELS: Record<DiagramViewId, string> = {
  meridian: '2B Meridyen Kesitinde Gör',
  'horizon-plan': '2B Ufuk Planında (Azimut) Gör',
  'ecliptic-2d': '2B Ekliptik Diyagramında Gör',
  'galactic-2d': '2B Galaktik Diyagramında Gör',
};

/** Safe pure-React inline formatting for **bold** and `code` (zero dangerouslySetInnerHTML). */
function renderInlineTokens(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-slate-800/90 text-cyan-200 font-mono text-[11px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderMessageContent(text: string): React.ReactNode {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listItems.length === 0) return;
    blocks.push(
      <ul key={`ul-${keyPrefix}`} className="space-y-1 pl-4 list-disc marker:text-cyan-400">
        {listItems.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInlineTokens(item)}
          </li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(String(idx));
      return;
    }
    const bulletMatch = line.match(/^([-*•]|\d+\.)\s+(.*)$/);
    if (bulletMatch) {
      listItems.push(bulletMatch[2]);
      return;
    }
    flushList(String(idx));
    if (line.startsWith('### ')) {
      blocks.push(
        <div key={idx} className="font-semibold text-cyan-200 text-xs pt-1">
          {renderInlineTokens(line.slice(4))}
        </div>
      );
    } else if (line.startsWith('## ')) {
      blocks.push(
        <div key={idx} className="font-semibold text-white text-xs pt-1">
          {renderInlineTokens(line.slice(3))}
        </div>
      );
    } else if (line.startsWith('> ')) {
      blocks.push(
        <div
          key={idx}
          className="border-l-2 border-cyan-400/60 bg-cyan-500/5 rounded-r-md px-2.5 py-1.5 text-[11.5px] text-slate-200 leading-relaxed"
        >
          {renderInlineTokens(line.slice(2))}
        </div>
      );
    } else {
      blocks.push(
        <p key={idx} className="leading-relaxed">
          {renderInlineTokens(line)}
        </p>
      );
    }
  });

  flushList('end');
  return <div className="space-y-1.5">{blocks}</div>;
}

export const AiTutorChat: React.FC<AiTutorChatProps> = ({
  messages,
  isLoading,
  onSendMessage,
  onExecuteCommands,
  onOpenDiagramView,
  onClearChat,
  authReady,
  authUser,
  isAuthorized,
  authBusy,
  authError,
  onSignInWithGoogle,
  onSignOut,
}) => {
  const [input, setInput] = useState('');
  const [activeDemoId, setActiveDemoId] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading || !isAuthorized) return;
    setInput('');
    onSendMessage(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  // Gate 1: Auth state initializing
  if (!authReady) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-cyan-500/30 border-t-cyan-400 animate-spin" />
        <p className="text-xs text-slate-400">Oturum durumu kontrol ediliyor...</p>
      </div>
    );
  }

  // Gate 2: User not signed in -> Require Google Sign-In
  if (!authUser) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-5">
        <div className="w-full max-w-xs rounded-xl bg-slate-900/85 border border-slate-800 p-5 text-center space-y-4">
          <div className="w-11 h-11 rounded-full bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5 text-cyan-300" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-sm font-semibold text-white">Google ile Giriş Yap</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Yapay zeka astronomi asistanını kullanmak için yetkili Google hesabınızla giriş yapın.
            </p>
          </div>
          {authError && (
            <div className="rounded-lg bg-rose-950/50 border border-rose-500/40 px-3 py-2 text-[11px] text-rose-200 text-left flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-300" />
              <span>{authError}</span>
            </div>
          )}
          <button
            type="button"
            onClick={onSignInWithGoogle}
            disabled={authBusy}
            className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg bg-white hover:bg-slate-100 text-slate-900 font-medium text-xs transition-colors disabled:opacity-60"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.14-4.06 1.14-3.12 0-5.77-2.11-6.72-4.95H1.29v3.1A12 12 0 0 0 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28v-3.1H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.99-3.1z"
              />
              <path
                fill="#EA4335"
                d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.99 3.1C6.23 6.88 8.88 4.77 12 4.77z"
              />
            </svg>
            <span>{authBusy ? 'Giriş yapılıyor...' : 'Google ile Giriş Yap'}</span>
          </button>
          <p className="text-[10.5px] text-slate-500">
            3B gök küresi, 2B çizimler ve hesaplayıcı giriş yapmadan kullanılabilir.
          </p>
        </div>
      </div>
    );
  }

  // Gate 3: Signed in, but email is NOT bora1n@hotmail.com (or unverified) -> Access Denied
  if (!isAuthorized) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-5">
        <div className="w-full max-w-xs rounded-xl bg-rose-950/25 border border-rose-500/40 p-5 text-center space-y-4">
          <div className="w-11 h-11 rounded-full bg-rose-500/15 border border-rose-500/40 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-5 h-5 text-rose-300" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-sm font-semibold text-rose-200">Erişiminiz yok</h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              Yapay zeka asistanı yalnızca yetkili Google hesabına açıktır.
            </p>
            {authUser.email && (
              <div className="mt-2 px-2.5 py-1.5 rounded-md bg-slate-900/90 border border-slate-800 text-[11px] font-mono text-slate-300 break-all">
                {authUser.email}
              </div>
            )}
          </div>
          {authError && (
            <div className="rounded-lg bg-rose-950/60 border border-rose-500/40 px-3 py-2 text-[11px] text-rose-200 text-left">
              {authError}
            </div>
          )}
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={onSignInWithGoogle}
              disabled={authBusy}
              className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-white text-slate-900 font-medium text-xs transition-colors disabled:opacity-60"
            >
              <span>{authBusy ? 'Yükleniyor...' : 'Farklı Google Hesabıyla Giriş Yap'}</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              disabled={authBusy}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs transition-colors disabled:opacity-60"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Çıkış Yap</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Compact Header Strip inside Chat */}
      <div className="px-3.5 py-2 border-b border-slate-800/80 flex items-center justify-between gap-2 bg-[#070b14]/60 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="text-[11.5px] font-medium text-slate-200 truncate">
            {authUser.email ?? 'Etkileşimli Astronomi Asistanı'}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              disabled={isLoading}
              title="Sohbeti temizle"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors disabled:opacity-40"
            >
              <Trash2 className="w-3 h-3" />
              <span>Temizle</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            disabled={authBusy}
            title="Google hesabından çıkış yap"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] text-slate-400 hover:text-rose-200 hover:bg-slate-800 transition-colors disabled:opacity-40"
          >
            <LogOut className="w-3 h-3" />
            <span>Çıkış</span>
          </button>
        </div>
      </div>

      {/* Scrollable Conversation Area */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-3 select-text">
        {messages.length === 0 ? (
          <div className="space-y-3.5 py-1">
            <div className="rounded-lg bg-slate-900/75 border border-slate-800 p-3.5 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
                <Compass className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>Sorunuzu Sorun, 3B Modelde Canlı Göstereyim</span>
              </div>
              <p className="text-[11.5px] text-slate-400 leading-relaxed">
                Ufuksal, Ekvatoryal, Ekliptik ve Galaktik koordinat sistemleri; enlem eğimi,
                gündönümleri, PZX üçgeni veya yıldız konumlarıyla ilgili her şeyi sorabilirsiniz.
                3B küreyi, kamerayı, tarihi, katmanları ve 2B kesitleri sizin için anında
                ayarlarım.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="text-[10.5px] font-medium uppercase tracking-wider text-slate-500 px-0.5">
                Örnek Sorular (Tıklayıp Başlatın)
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {STARTER_PROMPTS.map((prompt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    disabled={isLoading}
                    onClick={() => onSendMessage(prompt)}
                    className="text-left px-3 py-2 rounded-lg bg-slate-900/60 hover:bg-slate-800/80 border border-slate-800/90 hover:border-cyan-500/40 text-[11.5px] text-slate-300 hover:text-white transition-colors leading-snug"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex flex-col gap-1.5 ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[94%] rounded-xl px-3.5 py-2.5 text-[12px] ${
                    isUser
                      ? 'bg-cyan-600/20 border border-cyan-500/35 text-slate-100'
                      : msg.error
                      ? 'bg-rose-950/40 border border-rose-500/40 text-rose-200'
                      : 'bg-slate-900/85 border border-slate-800 text-slate-200'
                  }`}
                >
                  {msg.error && (
                    <div className="flex items-center gap-1.5 text-rose-300 font-semibold text-[11px] mb-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Bağlantı Hatası</span>
                    </div>
                  )}

                  {/* Applied 3D Model Actions Log */}
                  {!isUser && msg.actionSummaries && msg.actionSummaries.length > 0 && (
                    <div className="mb-2 pb-2 border-b border-slate-800/90 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-wide text-emerald-400">
                          Modelde Uygulandı
                        </span>
                        {msg.actions && msg.actions.length > 0 && (
                          <button
                            type="button"
                            onClick={() => onExecuteCommands(msg.actions!)}
                            className="inline-flex items-center gap-1 text-[10px] text-cyan-300 hover:text-cyan-200 transition-colors"
                          >
                            <RotateCcw className="w-2.5 h-2.5" />
                            <span>Sahneyi Tekrarla</span>
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {msg.actionSummaries.map((summary, sIdx) => (
                          <span
                            key={sIdx}
                            className="inline-block px-2 py-0.5 rounded bg-[#070b14] border border-emerald-500/30 font-mono text-[10.5px] text-emerald-200"
                          >
                            {summary}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Message Body */}
                  {isUser ? (
                    <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                  ) : (
                    renderMessageContent(msg.text)
                  )}

                  {/* Interactive Multi-Step Comparison Cards */}
                  {!isUser && msg.demoSteps && msg.demoSteps.length > 0 && (
                    <div className="mt-2.5 pt-2.5 border-t border-slate-800/90 space-y-1.5">
                      <div className="text-[10px] font-mono uppercase tracking-wide text-amber-300">
                        Karşılaştırma Adımları (Tıklayıp 3B Gösterin)
                      </div>
                      <div className="grid grid-cols-1 gap-1.5">
                        {msg.demoSteps.map((step, sIdx) => {
                          const isSelected = activeDemoId === step.id;
                          return (
                            <button
                              key={step.id}
                              type="button"
                              onClick={() => {
                                setActiveDemoId(step.id);
                                onExecuteCommands([step.command]);
                              }}
                              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors ${
                                isSelected
                                  ? 'bg-cyan-500/15 border-cyan-400/70 text-white'
                                  : 'bg-[#070b14] border-slate-800 hover:border-slate-600 text-slate-200'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-[11.5px] font-medium truncate">
                                  {sIdx + 1}. {step.title}
                                </div>
                                {step.subtitle && (
                                  <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                                    {step.subtitle}
                                  </div>
                                )}
                              </div>
                              <Play
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isSelected ? 'text-cyan-300' : 'text-slate-500'
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 1-Click 2D Diagram Bridge */}
                  {!isUser && msg.suggestedDiagramView && (
                    <div className="mt-2 pt-2 border-t border-slate-800/80">
                      <button
                        type="button"
                        onClick={() => onOpenDiagramView(msg.suggestedDiagramView!)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-cyan-300 hover:text-cyan-200 transition-colors"
                      >
                        <span>{DIAGRAM_LABELS[msg.suggestedDiagramView]}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {isLoading && (
          <div className="flex items-start">
            <div className="rounded-xl px-3.5 py-2.5 bg-slate-900/85 border border-slate-800 text-xs text-slate-300 flex items-center gap-2">
              <span className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse [animation-delay:300ms]" />
              </span>
              <span className="text-[11.5px] text-slate-400">
                Hesaplanıyor ve 3B model hazırlanıyor...
              </span>
            </div>
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Message Input Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-slate-800 bg-[#070b14] shrink-0"
      >
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={isLoading}
            maxLength={2000}
            placeholder="Bir astronomi sorusu sorun veya modelde ne göstermek istediğinizi yazın..."
            className="flex-1 resize-none rounded-lg bg-slate-900/90 border border-slate-700/90 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 leading-relaxed disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            aria-label="Gönder"
            className="h-9 w-9 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-800 disabled:text-slate-600 text-white flex items-center justify-center transition-colors shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500">
          <span>Enter: Gönder · Shift+Enter: Yeni satır</span>
          <span>Modelde canlı 3B/2B kontrol aktif</span>
        </div>
      </form>
    </div>
  );
};
