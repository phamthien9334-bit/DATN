import { useState, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LuCheck,
  LuChartColumn,
  LuCopy,
  LuFileText,
  LuFlaskConical,
  LuHistory,
  LuImage,
  LuPlus,
  LuSend,
  LuShieldPlus,
  LuSprout,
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
import ChatHeader from './ChatHeader';
import ChatSidebar from './ChatSidebar';
import { loadSessions, saveSessions, shrinkImage } from './chatStorage';

const TITLE_LENGTH = 40;

// Helper for generating unique IDs
const generateId = () => Math.random().toString(36).substring(2, 9);

// Starter topics shown above an empty conversation; clicking one fills the input.
const TOPICS = [
  { key: 'varieties', icon: LuSprout },
  { key: 'diseases', icon: LuShieldPlus },
  { key: 'data', icon: LuChartColumn },
  { key: 'papers', icon: LuFileText },
];

function BotAvatar() {
  return (
    <div className="w-11 h-11 md:w-12 md:h-12 rounded-full bg-primary flex items-center justify-center text-white">
      <LuFlaskConical className="w-5 h-5 md:w-6 md:h-6" aria-hidden="true" />
    </div>
  );
}

function WelcomeCard() {
  const { t } = useTranslation();
  return (
    <div className="text-gray-700 leading-relaxed">
      <p className="font-bold text-gray-900">{t('chat_ai.welcome_title')}</p>
      <p className="mt-1">{t('chat_ai.welcome_intro')}</p>
      <p className="mt-2 text-sm text-gray-500">{t('chat_ai.welcome_outro')}</p>
    </div>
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
  const [thinkingStage, setThinkingStage] = useState('');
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
    const isVi = i18n.language !== 'en';
    setThinkingStage(isVi ? 'Cassava Brain đang phân tích và suy luận...' : 'Cassava Brain is thinking...');

    try {
      let finalSources = [];
      let finalSuggestions = [];
      let finalThinking = [];
      const headers = { 'Content-Type': 'application/json' };

      setThinkingStage(isVi ? 'Cassava Brain đang phân tích và suy luận...' : 'Cassava Brain is thinking...');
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
        setThinkingStage('');
        setMessages((prev) => [
          ...prev,
          {
            role: 'model',
            content: '',
            sources: finalSources,
            suggestions: finalSuggestions,
            thinking: finalThinking,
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
          if (evt.type === 'thinking') {
            finalThinking = Array.isArray(evt.steps) ? evt.steps : [];
            if (finalThinking.length > 0) {
              setThinkingStage(finalThinking[finalThinking.length - 1]);
            }
          } else if (evt.type === 'meta') {
            finalSources = evt.sources || [];
            finalSuggestions = Array.isArray(evt.suggestions) ? evt.suggestions : [];
            if (bubbleCreated) {
              updateLastBubble({ sources: finalSources, suggestions: finalSuggestions, thinking: finalThinking });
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
      setThinkingStage('');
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

  const applyTopic = (key) => {
    setInput(t(`chat_ai.topics.${key}.prompt`));
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });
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
    <AnimatedPage className="pb-4">
      <ChatHeader />

      <div className="mt-4 px-4 lg:px-8 max-w-[1600px] mx-auto w-full">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative flex h-[calc(100svh-13rem)] min-h-[420px] overflow-hidden rounded-lg border border-gray-300 bg-white"
        >
          {/* Sidebar (desktop) */}
          <aside className="hidden md:block w-80 shrink-0 border-r border-gray-100" aria-label={t('chat_ai.history')}>
            <ChatSidebar {...sidebarProps} />
          </aside>

          {/* Sidebar (mobile overlay) */}
          <AnimatePresence>
            {historyOpen && (
              <motion.aside
                initial={{ x: '-100%' }}
                animate={{ x: 0 }}
                exit={{ x: '-100%' }}
                transition={{ type: 'tween', duration: 0.2 }}
                className="md:hidden absolute inset-y-0 left-0 z-30 w-[85%] max-w-xs border-r border-gray-100 shadow-2xl"
                aria-label={t('chat_ai.history')}
              >
                <ChatSidebar {...sidebarProps} onClose={() => setHistoryOpen(false)} />
              </motion.aside>
            )}
          </AnimatePresence>

          {/* Chat Area */}
          <div className="flex-1 min-w-0 flex flex-col bg-white">
            {/* Mobile bar */}
            <div className="md:hidden flex items-center gap-2 px-4 py-3 border-b border-gray-100">
              <button type="button" onClick={() => setHistoryOpen(true)}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold text-primary hover:bg-green-50">
                <LuHistory className="w-4 h-4" aria-hidden="true" /> {t('chat_ai.history')}
              </button>
              <button type="button" onClick={startNewChat}
                className="ml-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white">
                <LuPlus className="w-4 h-4" aria-hidden="true" /> {t('chat_ai.new_chat')}
              </button>
            </div>

            {/* Messages Area */}
            <div ref={chatContainerRef} className="flex-1 overflow-y-auto px-4 md:px-8 py-6 space-y-6 scroll-smooth">
              {isEmptyChat && (
                <div className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-0 md:px-0 md:pb-0 md:grid md:grid-cols-2 md:gap-3 xl:grid-cols-4 [&>button]:shrink-0 md:[&>button]:shrink">
                  {TOPICS.map(({ key, icon: Icon }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => applyTopic(key)}
                      className="group flex items-center gap-2 md:gap-4 rounded-md border border-gray-300 bg-white px-4 py-2.5 md:py-4 text-left whitespace-nowrap md:whitespace-normal shadow-sm hover:border-primary/40 hover:shadow-md hover:-translate-y-0.5 transition-all"
                    >
                      <Icon className="w-5 h-5 md:w-8 md:h-8 shrink-0 text-primary" aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block font-bold text-gray-900 group-hover:text-primary transition-colors">{t(`chat_ai.topics.${key}.title`)}</span>
                        <span className="hidden sm:block mt-0.5 text-xs text-gray-500 leading-snug">{t(`chat_ai.topics.${key}.desc`)}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isError = msg.role === 'error';
                const isWelcome = idx === 0 && msg.role === 'model';
                return (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    key={idx}
                    className={`flex gap-3 md:gap-5 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
                  >
                    <div className="shrink-0">
                      {isUser ? (
                        <div className="w-10 h-10 md:w-11 md:h-11 rounded-full bg-gray-100 text-gray-600 flex items-center justify-center ring-4 ring-white">
                          <LuUser className="w-5 h-5" aria-hidden="true" />
                        </div>
                      ) : isError ? (
                        <div className="w-11 h-11 md:w-12 md:h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center ring-4 ring-red-50/50">
                          <LuTriangleAlert className="w-5 h-5" aria-hidden="true" />
                        </div>
                      ) : (
                        <BotAvatar />
                      )}
                    </div>

                    <div className={`min-w-0 max-w-[92%] md:max-w-[85%] flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                      <div className={`rounded-2xl px-5 py-4 md:px-6 ${
                        isUser
                          ? 'bg-primary text-white rounded-tr-md shadow-md shadow-primary/20'
                          : isError
                            ? 'bg-red-50 text-red-700 rounded-tl-md border border-red-100'
                            : 'bg-white text-gray-800 rounded-tl-md border border-gray-200 shadow-sm'
                      }`}>
                        {msg.image && (
                          <img loading="lazy" decoding="async" src={msg.image} alt={t('chat_ai.uploaded_image')} className="mb-3 max-w-full max-h-60 rounded-xl object-contain bg-black/10" />
                        )}
                        {isWelcome ? (
                          <WelcomeCard />
                        ) : isUser ? (
                          msg.content && <p className="text-[15px] md:text-base leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                        ) : (
                          <>
                            {msg.thinking?.length > 0 && (
                              <details className="mb-3 rounded-xl border border-emerald-100 bg-emerald-50/50 px-3.5 py-2 text-xs text-gray-600">
                                <summary className="cursor-pointer select-none font-semibold text-primary">
                                  {i18n.language === 'en'
                                    ? `Reasoning steps (${msg.thinking.length})`
                                    : `Quá trình phân tích (${msg.thinking.length} bước)`}
                                </summary>
                                <ol className="mt-2 list-decimal space-y-1 pl-4 leading-relaxed">
                                  {msg.thinking.map((step, stepIdx) => (
                                    <li key={stepIdx}>{step}</li>
                                  ))}
                                </ol>
                              </details>
                            )}
                            {msg.content && (
                              <div className="font-sans text-[15px] md:text-base leading-relaxed prose prose-sm md:prose-base max-w-none prose-headings:font-sans prose-headings:font-bold prose-headings:text-gray-900 prose-p:text-gray-800 prose-strong:text-gray-900 prose-ul:text-gray-800 prose-li:marker:text-primary prose-table:block prose-table:overflow-x-auto prose-table:rounded-lg prose-table:border prose-table:border-gray-200 prose-th:bg-green-50/80 prose-th:px-3 prose-th:py-2 prose-th:text-left prose-td:px-3 prose-td:py-2 prose-td:border-t prose-td:border-gray-100 prose-blockquote:border-l-primary prose-blockquote:bg-amber-50/50 prose-blockquote:py-1 prose-blockquote:px-3 prose-blockquote:rounded-r-lg">
                                <ReactMarkdown
                                  remarkPlugins={[remarkGfm, remarkMath]}
                                  rehypePlugins={[rehypeKatex]}
                                  components={MARKDOWN_COMPONENTS}
                                >
                                  {normalizeMathDelimiters(msg.content)}
                                </ReactMarkdown>
                              </div>
                            )}
                          </>
                        )}
                        {msg.sources?.length > 0 && (
                          <div className="mt-4 border-t border-gray-100 pt-3">
                            <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-gray-500">{t('chat_ai.sources')}</p>
                            <ol className="space-y-1 text-sm">
                              {msg.sources.map((source) => (
                                <li key={`${source.file_id}-${source.page}`} className="flex gap-2">
                                  <span className="shrink-0 font-semibold text-gray-500">[{source.n}]</span>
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
                      {!isUser && !isError && !isWelcome && msg.suggestions?.length > 0 && idx === messages.length - 1 && !isLoading && (
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {msg.suggestions.map((suggestion) => (
                            <button
                              key={suggestion}
                              type="button"
                              onClick={() => handleSend(suggestion)}
                              className="rounded-full border border-primary/25 bg-green-50/70 px-3.5 py-1.5 text-left text-xs font-semibold text-primary transition-colors hover:border-primary hover:bg-primary hover:text-white"
                            >
                              {suggestion}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}

              {/* Typing / Thinking Indicator */}
              {isLoading && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex gap-3 md:gap-5" aria-live="polite">
                  <BotAvatar />
                  <div className="bg-white border border-gray-200 shadow-sm rounded-2xl rounded-tl-md px-5 py-4 flex items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <div className="w-2 h-2 bg-primary/40 rounded-full animate-bounce"></div>
                      <div className="w-2 h-2 bg-primary/65 rounded-full animate-bounce" style={{ animationDelay: '0.18s' }}></div>
                      <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '0.36s' }}></div>
                    </div>
                    <span className="text-sm font-medium text-gray-600">
                      {thinkingStage || t('chat_ai.typing')}
                    </span>
                  </div>
                </motion.div>
              )}
            </div>

            {/* Input Area */}
            <div className="shrink-0 px-4 md:px-8 pt-3 pb-4 md:pb-5 flex flex-col items-center">
              <div className="w-full max-w-4xl rounded-[1.75rem] border border-gray-200 bg-white shadow-lg shadow-gray-200/60 focus-within:border-primary/50 focus-within:ring-4 focus-within:ring-primary/10 transition-all">
                {/* Image Preview */}
                <AnimatePresence>
                  {selectedImage && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="px-5 pt-4 overflow-hidden"
                    >
                      <div className="relative inline-block">
                        <img loading="lazy" decoding="async" src={selectedImage} alt={t('chat_ai.image_preview')} className="h-20 md:h-24 object-contain rounded-xl border border-gray-200 shadow-sm" />
                        <button
                          type="button"
                          onClick={() => setSelectedImage(null)}
                          aria-label={t('chat_ai.remove_image')}
                          className="absolute -top-2 -right-2 bg-gray-800 text-white p-1 rounded-full hover:bg-red-500 transition-colors shadow-md"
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
                    className="w-11 h-11 shrink-0 flex items-center justify-center rounded-md text-gray-600 hover:text-primary hover:bg-gray-50 transition-colors"
                    title={t('chat_ai.upload_image')}
                    aria-label={t('chat_ai.upload_image')}
                  >
                    <LuImage className="w-6 h-6" />
                  </button>
                  <span className="mb-3 h-6 w-px bg-gray-200 shrink-0" aria-hidden="true" />
                  <input type="file" accept="image/*" ref={fileInputRef} onChange={handleImageUpload} className="hidden" />

                  <textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    onPaste={handlePaste}
                    placeholder={isNarrow ? t('chat_ai.placeholder_short') : t('chat_ai.placeholder')}
                    aria-label={t('chat_ai.placeholder')}
                    className="flex-1 min-w-0 bg-transparent border-none px-2 py-2.5 max-h-[200px] text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-0 resize-none text-[15px] md:text-base leading-relaxed"
                    rows={1}
                  />
                  <button
                    type="button"
                    onClick={handleSend}
                    disabled={isLoading || (!input.trim() && !selectedImage)}
                    aria-label={t('chat_ai.send')}
                    title={t('chat_ai.send')}
                    className="w-11 h-11 md:w-12 md:h-12 shrink-0 flex items-center justify-center rounded-md bg-primary text-white hover:bg-primary-dark disabled:bg-gray-300 disabled:shadow-none disabled:cursor-not-allowed transition-colors"
                  >
                    <LuSend className="w-5 h-5 -translate-x-px translate-y-px" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatedPage>
  );
}
