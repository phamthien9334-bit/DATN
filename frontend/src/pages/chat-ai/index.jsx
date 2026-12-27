import { useState, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LuCheck,
  LuCopy,
  LuFlaskConical,
  LuHistory,
  LuImage,
  LuPlus,
  LuSend,
  LuSparkles,
  LuTriangleAlert,
  LuUser,
  LuX,
} from 'react-icons/lu';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import AnimatedPage from '../../components/common/AnimatedPage';
import { Helix } from '../../components/common/ScienceDecor';
import ChatSidebar from './ChatSidebar';
import { loadSessions, saveSessions, shrinkImage } from './chatStorage';

const TITLE_LENGTH = 40;

// Helper for generating unique IDs
const generateId = () => Math.random().toString(36).substring(2, 9);

function BotAvatar() {
  return (
    <div className="w-9 h-9 md:w-10 md:h-10 rounded-2xl bg-gradient-to-br from-primary to-emerald-800 flex items-center justify-center text-white shadow-md shadow-primary/20 ring-2 ring-emerald-50">
      <LuFlaskConical className="w-4 h-4 md:w-5 md:h-5" aria-hidden="true" />
    </div>
  );
}

function WelcomeHero() {
  const { t } = useTranslation();
  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="relative mx-auto my-auto flex max-w-2xl flex-col items-center text-center px-6 py-12"
    >
      <Helix className="pointer-events-none absolute -top-6 h-56 w-28 text-primary/[0.06] rotate-12" />
      <div className="relative mb-6 flex h-18 w-18 items-center justify-center rounded-[1.5rem] bg-gradient-to-br from-primary-dark via-primary to-emerald-600 text-white shadow-xl shadow-primary/25 ring-8 ring-emerald-50">
        <LuSparkles className="h-8 w-8" aria-hidden="true" />
      </div>
      <span className="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-200/80 bg-emerald-50/80 px-3.5 py-1 text-xs font-bold uppercase tracking-[0.14em] text-primary">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
        Cassava Cognitive AI · v8.1
      </span>
      <h2 className="text-2xl md:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900">
        {t('chat_ai.welcome_title')}
      </h2>
      <p className="mt-3.5 text-base md:text-lg leading-relaxed text-slate-600 max-w-xl">
        {t('chat_ai.welcome_intro')}
      </p>
      <p className="mt-2 text-sm md:text-base text-slate-400">
        {t('chat_ai.welcome_outro')}
      </p>
    </motion.div>
  );
}

function CodeBlock({ className, children, ...props }) {
  const [copied, setCopied] = useState(false);
  const match = /language-(\w+)/.exec(className || '');
  const raw = String(children || '').replace(/\n$/, '');
  const isBlock = Boolean(match) || raw.includes('\n');

  if (!isBlock) {
    return (
      <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.88em] font-semibold text-emerald-900" {...props}>
        {children}
      </code>
    );
  }

  const lang = match ? match[1] : 'code';
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(raw);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard permission failure
    }
  };

  return (
    <div className="not-prose my-3 overflow-hidden rounded-xl border border-slate-800 bg-slate-950 text-slate-100 shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-3.5 py-1.5 text-xs text-slate-400">
        <span className="font-mono font-semibold uppercase tracking-wider">{lang}</span>
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-sans font-semibold text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
        >
          {copied ? <LuCheck className="h-3.5 w-3.5 text-emerald-400" /> : <LuCopy className="h-3.5 w-3.5" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-xs md:text-[13px] leading-relaxed">
        <code>{raw}</code>
      </pre>
    </div>
  );
}

const MARKDOWN_COMPONENTS = {
  pre: ({ children }) => <>{children}</>,
  code: CodeBlock,
};

// Normalize \(...\) and \[...\] LaTeX delimiters to $...$ / $$...$$ outside code blocks
function normalizeMathDelimiters(text) {
  if (!text) return '';
  return text
    .split(/(```[\s\S]*?```)/g)
    .map((segment) => {
      if (segment.startsWith('```')) return segment;
      return segment
        .replace(/\\\[([\s\S]*?)\\\]/g, (_, expr) => `\n$$\n${expr.trim()}\n$$\n`)
        .replace(/\\\(([\s\S]*?)\\\)/g, (_, expr) => `$${expr.trim()}$`);
    })
    .join('');
}

export default function ChatAI() {
  const { t, i18n } = useTranslation();
  const [searchParams] = useSearchParams();

  // Sessions state from LocalStorage
  const [sessions, setSessions] = useState(loadSessions);

  const [currentSessionId, setCurrentSessionId] = useState(null);
  const [messages, setMessages] = useState([
    { role: 'model', content: t('chat_ai.welcome') }
  ]);
  const [input, setInput] = useState(searchParams.get("q") || '');
  const [selectedImage, setSelectedImage] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  // Load a session
  const loadSession = (sessionId) => {
    const session = sessions.find(s => s.id === sessionId);
    if (session) {
      setCurrentSessionId(session.id);
      setMessages(session.messages);
      setHistoryOpen(false);
    }
  };

  // Start new chat
  const startNewChat = () => {
    setCurrentSessionId(null);
    setMessages([{ role: 'model', content: t('chat_ai.welcome') }]);
    setInput('');
    setSelectedImage(null);
    setHistoryOpen(false);
  };

  // Delete a session
  const deleteSession = (sessionId) => {
    const newSessions = sessions.filter(s => s.id !== sessionId);
    setSessions(newSessions);
    saveSessions(newSessions);
    if (currentSessionId === sessionId) {
      startNewChat();
    }
  };

  // Save current messages to session whenever it changes
  useEffect(() => {
    // Only save if there's an actual conversation (more than just the welcome message)
    if (messages.length > 1) {
      let activeSessionId = currentSessionId;
      if (!activeSessionId) {
        activeSessionId = generateId();
        setCurrentSessionId(activeSessionId);
      }

      setSessions(prevSessions => {
        const newSessions = [...prevSessions];
        const idx = newSessions.findIndex(s => s.id === activeSessionId);
        if (idx !== -1) {
          // Opening a saved chat sets the same messages again; don't bump its timestamp.
          if (newSessions[idx].messages.length === messages.length) return prevSessions;
          newSessions[idx] = {
            ...newSessions[idx],
            messages,
            timestamp: new Date().toISOString()
          };
        } else {
          const firstText = messages.find(m => m.role === 'user')?.content?.trim() || '';
          const title = !firstText
            ? t('chat_ai.image_chat')
            : firstText.length > TITLE_LENGTH ? `${firstText.substring(0, TITLE_LENGTH).trimEnd()}…` : firstText;
          newSessions.unshift({
            id: activeSessionId,
            title,
            timestamp: new Date().toISOString(),
            messages
          });
        }
        saveSessions(newSessions);
        return newSessions;
      });
    }
  }, [messages, currentSessionId, t]);


  const chatContainerRef = useRef(null);
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + "px";
    }
  }, [input]);

  const handleSend = async (overrideText = null) => {
    const textToSend = typeof overrideText === 'string' ? overrideText : input;
    if ((!textToSend.trim() && !selectedImage) || isLoading) return;

    const userMessage = textToSend.trim();
    const userImage = typeof overrideText === 'string' ? null : selectedImage;

    if (typeof overrideText !== 'string') {
      setInput('');
      setSelectedImage(null);
    }
    setMessages(prev => [...prev, { role: 'user', content: userMessage, image: userImage }]);
    setIsLoading(true);

    try {
      let finalSources = [];
      const headers = { 'Content-Type': 'application/json' };

      const history = [];
      const pastMessages = messages.slice(1);
      for (let index = 0; index < pastMessages.length; index += 1) {
        const current = pastMessages[index];
        const next = pastMessages[index + 1];
        if (current.role === 'user' && next?.role === 'model') {
          history.push(
            { role: 'user', content: current.content || ' ' },
            { role: 'model', content: next.content },
          );
          index += 1;
        }
      }

      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: userMessage,
          image: userImage,
          history: history.slice(-12),
          language: i18n.language,
        }),
      });
      if (!response.ok || !response.body) {
        const failure = new Error('AI request failed');
        failure.status = response.status;
        throw failure;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let bubbleCreated = false;
      let streamedText = '';

      const ensureBubble = () => {
        if (bubbleCreated) return;
        bubbleCreated = true;
        setIsLoading(false);
        setMessages((prev) => [
          ...prev,
          {
            role: 'model',
            content: '',
            sources: finalSources,
          },
        ]);
      };

      const updateLastBubble = (patch) => {
        setMessages((prev) => {
          if (!prev.length) return prev;
          const next = [...prev];
          next[next.length - 1] = { ...next[next.length - 1], ...patch };
          return next;
        });
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';
        for (const rawEvent of events) {
          const line = rawEvent.trim();
          if (!line.startsWith('data:')) continue;
          let evt;
          try {
            evt = JSON.parse(line.slice(5).trim());
          } catch {
            continue;
          }
          if (evt.type === 'meta') {
            finalSources = evt.sources || [];
            if (bubbleCreated) {
              updateLastBubble({ sources: finalSources });
            }
          } else if (evt.type === 'token' && evt.text) {
            ensureBubble();
            streamedText += evt.text;
            updateLastBubble({ content: streamedText });
          }
        }
      }

      if (!bubbleCreated && !streamedText) {
        throw new Error('AI response was empty');
      }
    } catch (error) {
      const key = error.status === 429 ? 'chat_ai.too_many' : 'chat_ai.connection_error';
      setMessages(prev => [...prev, { role: 'error', content: t(key) }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const readImage = async (file) => {
    try {
      setSelectedImage(await shrinkImage(file));
    } catch {
      setMessages(prev => [...prev, { role: 'error', content: t('chat_ai.bad_image') }]);
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files[0];
    if (file) readImage(file);
    e.target.value = '';
  };

  const handlePaste = (e) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf('image') !== -1) {
        const file = items[i].getAsFile();
        if (file) readImage(file);
      }
    }
  };

  const isEmptyChat = messages.length === 1;
  const isNarrow = window.matchMedia('(max-width: 639px)').matches;

  const sidebarProps = {
    sessions,
    currentSessionId,
    onSelect: loadSession,
    onNew: startNewChat,
    onDelete: deleteSession,
  };

  return (
    <AnimatedPage className="pt-23 sm:pt-25 pb-6">
      <div className="px-3 sm:px-6 lg:px-8 max-w-[1680px] mx-auto w-full">
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.992 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
          className="relative flex h-[calc(100svh-7.5rem)] min-h-[540px] overflow-hidden rounded-[2rem] border border-slate-200/90 bg-white shadow-2xl shadow-slate-900/[0.06]"
        >
          {/* Sidebar (desktop) */}
          <aside className="hidden md:block w-72 lg:w-80 shrink-0 border-r border-slate-200/80 bg-slate-50/70" aria-label={t('chat_ai.history')}>
            <ChatSidebar {...sidebarProps} />
          </aside>

          {/* Sidebar (mobile overlay) */}
          <AnimatePresence>
            {historyOpen && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setHistoryOpen(false)}
                  className="md:hidden absolute inset-0 z-20 bg-slate-900/35 backdrop-blur-xs"
                />
                <motion.aside
                  initial={{ x: '-100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '-100%' }}
                  transition={{ type: 'spring', stiffness: 380, damping: 34 }}
                  className="md:hidden absolute inset-y-0 left-0 z-30 w-[85%] max-w-xs border-r border-slate-200 bg-white shadow-2xl"
                  aria-label={t('chat_ai.history')}
                >
                  <ChatSidebar {...sidebarProps} onClose={() => setHistoryOpen(false)} />
                </motion.aside>
              </>
            )}
          </AnimatePresence>

          {/* Chat Studio Canvas */}
          <div className="flex-1 min-w-0 flex flex-col bg-[radial-gradient(ellipse_75%_50%_at_50%_0%,rgba(209,250,229,0.35),transparent_70%)]">
            {/* Integrated Studio Header Bar */}
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 md:px-8 py-3.5 border-b border-slate-200/75 bg-white/85 backdrop-blur-md">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setHistoryOpen(true)}
                  className="md:hidden inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-primary hover:bg-emerald-50 transition-colors"
                >
                  <LuHistory className="w-4 h-4" aria-hidden="true" />
                  <span>{t('chat_ai.history')}</span>
                </button>
                <div className="hidden md:flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-primary ring-1 ring-emerald-200/70">
                  <LuFlaskConical className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h1 className="truncate text-base sm:text-lg font-extrabold text-slate-900 leading-tight">
                    {t('chat_ai.title_1')} <span className="text-primary">{t('chat_ai.title_2')}</span>
                  </h1>
                  <p className="hidden sm:block truncate text-xs text-slate-500">
                    {t('chat_ai.subtitle')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden sm:inline-flex items-center gap-2 rounded-full border border-emerald-200/80 bg-emerald-50/80 px-3 py-1 text-xs font-semibold text-primary">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                  <span>Manihot esculenta v8.1</span>
                </span>
                <button
                  type="button"
                  onClick={startNewChat}
                  className="md:hidden inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-3.5 py-1.5 text-sm font-semibold text-white shadow-sm active:scale-95 transition-all"
                >
                  <LuPlus className="w-4 h-4" aria-hidden="true" />
                  <span>{t('chat_ai.new_chat')}</span>
                </button>
              </div>
            </div>

            {/* Messages Area */}
            <div ref={chatContainerRef} className="flex-1 overflow-y-auto px-4 sm:px-6 md:px-10 py-6 flex flex-col scroll-smooth">
              {isEmptyChat ? (
                <WelcomeHero />
              ) : (
                <div className="mx-auto w-full max-w-4xl space-y-6">
                  {messages.slice(1).map((msg, idx) => {
                    const isUser = msg.role === 'user';
                    const isError = msg.role === 'error';
                    return (
                      <motion.div
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                        key={idx}
                        className={`flex gap-3 md:gap-4 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
                      >
                        <div className="shrink-0 mt-0.5">
                          {isUser ? (
                            <div className="w-9 h-9 md:w-10 md:h-10 rounded-2xl bg-slate-100 text-slate-600 flex items-center justify-center border border-slate-200/80">
                              <LuUser className="w-4 h-4 md:w-5 md:h-5" aria-hidden="true" />
                            </div>
                          ) : isError ? (
                            <div className="w-9 h-9 md:w-10 md:h-10 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center border border-red-100">
                              <LuTriangleAlert className="w-4 h-4 md:w-5 md:h-5" aria-hidden="true" />
                            </div>
                          ) : (
                            <BotAvatar />
                          )}
                        </div>

                        <div className={`min-w-0 max-w-[90%] md:max-w-[85%] flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                          <div className={`rounded-2xl px-5 py-3.5 md:px-6 md:py-4 ${
                            isUser
                              ? 'bg-primary text-white rounded-tr-sm shadow-md shadow-primary/20'
                              : isError
                                ? 'bg-red-50 text-red-700 rounded-tl-sm border border-red-200/80'
                                : 'bg-white text-slate-800 rounded-tl-sm border border-slate-200/80 shadow-xs'
                          }`}>
                            {msg.image && (
                              <img loading="lazy" decoding="async" src={msg.image} alt={t('chat_ai.uploaded_image')} className="mb-3 max-w-full max-h-60 rounded-xl object-contain bg-black/5" />
                            )}
                            {isUser ? (
                              msg.content && <p className="text-base leading-relaxed whitespace-pre-wrap text-justify">{msg.content}</p>
                            ) : (
                              msg.content && (
                                <div className="font-sans text-base leading-[1.72] prose prose-base max-w-none prose-headings:font-bold prose-headings:text-slate-900 prose-p:text-slate-800 prose-strong:text-slate-900 prose-ul:text-slate-800 prose-li:marker:text-primary prose-table:block prose-table:overflow-x-auto prose-table:rounded-xl prose-table:border prose-table:border-slate-200 prose-th:bg-slate-50 prose-th:px-3.5 prose-th:py-2 prose-th:text-left prose-td:px-3.5 prose-td:py-2 prose-td:border-t prose-td:border-slate-100 prose-blockquote:border-l-primary prose-blockquote:bg-emerald-50/50 prose-blockquote:py-1 prose-blockquote:px-3.5 prose-blockquote:rounded-r-xl">
                                  <ReactMarkdown
                                    remarkPlugins={[remarkGfm, remarkMath]}
                                    rehypePlugins={[rehypeKatex]}
                                    components={MARKDOWN_COMPONENTS}
                                  >
                                    {normalizeMathDelimiters(msg.content)}
                                  </ReactMarkdown>
                                </div>
                              )
                            )}
                            {msg.sources?.length > 0 && (
                              <div className="mt-4 border-t border-slate-100 pt-3">
                                <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">{t('chat_ai.sources')}</p>
                                <ol className="space-y-1 text-sm">
                                  {msg.sources.map((source) => (
                                    <li key={`${source.file_id}-${source.page}`} className="flex gap-2">
                                      <span className="shrink-0 font-semibold text-slate-400">[{source.n}]</span>
                                      <a
                                        href={`/api/documents/${source.file_id}#page=${source.page}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="font-semibold text-primary hover:underline"
                                      >
                                        {source.title}{source.year ? `, ${source.year}` : ''}, {t('chat_ai.page', { page: source.page })}
                                      </a>
                                    </li>
                                  ))}
                                </ol>
                              </div>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}

                  {/* Minimalist 3-dot Thinking Indicator (no status text) */}
                  {isLoading && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="flex gap-3 md:gap-4"
                      aria-live="polite"
                    >
                      <BotAvatar />
                      <div className="bg-white border border-slate-200/80 shadow-xs rounded-2xl rounded-tl-sm px-5 py-4 flex items-center gap-1.5">
                        <span className="sr-only">{t('chat_ai.typing')}</span>
                        <span className="w-2 h-2 bg-primary/45 rounded-full animate-bounce" />
                        <span className="w-2 h-2 bg-primary/70 rounded-full animate-bounce" style={{ animationDelay: '0.16s' }} />
                        <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '0.32s' }} />
                      </div>
                    </motion.div>
                  )}
                </div>
              )}
            </div>

            {/* Studio Floating Composer Dock */}
            <div className="shrink-0 px-4 sm:px-6 md:px-10 pt-2 pb-5 flex flex-col items-center">
              <div className="group relative w-full max-w-4xl">
                <div className="pointer-events-none absolute -inset-1 rounded-[1.75rem] bg-gradient-to-r from-primary/12 via-emerald-400/12 to-primary/12 blur-lg opacity-0 group-focus-within:opacity-100 transition-opacity duration-300" />
                <div className="relative w-full rounded-3xl border border-slate-200/90 bg-white shadow-xl shadow-slate-900/[0.06] focus-within:border-primary/60 focus-within:ring-4 focus-within:ring-primary/10 transition-all duration-200">
                {/* Image Preview */}
                <AnimatePresence>
                  {selectedImage && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="px-4 pt-3.5 overflow-hidden"
                    >
                      <div className="relative inline-block">
                        <img loading="lazy" decoding="async" src={selectedImage} alt={t('chat_ai.image_preview')} className="h-20 md:h-24 object-contain rounded-xl border border-slate-200 shadow-xs" />
                        <button
                          type="button"
                          onClick={() => setSelectedImage(null)}
                          aria-label={t('chat_ai.remove_image')}
                          className="absolute -top-2 -right-2 bg-slate-800 text-white p-1 rounded-full hover:bg-red-500 transition-colors shadow-md"
                        >
                          <LuX className="w-3 h-3" />
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="flex items-end gap-2 p-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl text-slate-500 hover:text-primary hover:bg-emerald-50 active:scale-95 transition-all"
                    title={t('chat_ai.upload_image')}
                    aria-label={t('chat_ai.upload_image')}
                  >
                    <LuImage className="w-5 h-5" />
                  </button>
                  <span className="mb-2.5 h-5 w-px bg-slate-200 shrink-0" aria-hidden="true" />
                  <input type="file" accept="image/*" ref={fileInputRef} onChange={handleImageUpload} className="hidden" />

                  <textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    onPaste={handlePaste}
                    placeholder={isNarrow ? t('chat_ai.placeholder_short') : t('chat_ai.placeholder')}
                    aria-label={t('chat_ai.placeholder')}
                    className="flex-1 min-w-0 bg-transparent border-none px-2 py-2 max-h-[180px] text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-0 resize-none text-base leading-relaxed"
                    rows={1}
                  />
                  <button
                    type="button"
                    onClick={() => handleSend()}
                    disabled={isLoading || (!input.trim() && !selectedImage)}
                    aria-label={t('chat_ai.send')}
                    title={t('chat_ai.send')}
                    className="w-10 h-10 md:w-11 md:h-11 shrink-0 flex items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-primary-dark text-white shadow-md shadow-primary/25 hover:shadow-lg active:scale-95 disabled:from-slate-200 disabled:to-slate-200 disabled:text-slate-400 disabled:shadow-none transition-all"
                  >
                    <LuSend className="w-4 h-4 -translate-x-px translate-y-px" />
                  </button>
                </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatedPage>
  );
}
