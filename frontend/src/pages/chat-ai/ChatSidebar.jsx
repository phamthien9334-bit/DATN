import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LuEllipsis, LuHistory, LuMessageCircle, LuPlus, LuTrash2, LuX } from "react-icons/lu";

// "5 minutes ago", "yesterday", "3 days ago" in the current language.
function relativeTime(iso, locale) {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return "";
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const minutes = Math.round((then.getTime() - Date.now()) / 60000);
  if (Math.abs(minutes) < 60) return rtf.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return rtf.format(hours, "hour");
  const days = Math.round(hours / 24);
  if (Math.abs(days) < 30) return rtf.format(days, "day");
  return then.toLocaleDateString(locale);
}

export default function ChatSidebar({ sessions, currentSessionId, onSelect, onNew, onDelete, onClose }) {
  const { t, i18n } = useTranslation();
  const [menuFor, setMenuFor] = useState(null);

  return (
    <div className="h-full flex flex-col bg-slate-50/70">
      <div className="p-4 sm:p-5 pb-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onNew}
          className="tab-pill-btn flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-primary-dark via-primary to-primary-light px-4 py-3 text-sm font-bold text-white shadow-md shadow-primary/25 hover:shadow-lg"
        >
          <LuPlus className="w-4 h-4" aria-hidden="true" /> {t("chat_ai.new_chat")}
        </button>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t("chat_ai.close_history")}
            className="md:hidden w-10 h-10 flex items-center justify-center rounded-full text-slate-500 hover:bg-slate-200/70 transition-colors"
          >
            <LuX className="w-5 h-5" />
          </button>
        )}
      </div>

      <h2 className="px-5 pt-2 pb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-slate-400">
        <LuHistory className="w-4 h-4 text-primary" aria-hidden="true" /> {t("chat_ai.history")}
      </h2>

      <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-1.5 custom-scrollbar">
        {sessions.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-slate-400">{t("chat_ai.history_empty")}</p>
        ) : (
          sessions.map((session) => {
            const active = currentSessionId === session.id;
            return (
              <div
                key={session.id}
                className={`group relative flex items-start gap-2.5 rounded-2xl px-3.5 py-3 transition-all duration-200 ${
                  active
                    ? "bg-white shadow-sm ring-1 ring-primary/25"
                    : "hover:bg-white/80 hover:shadow-2xs"
                }`}
              >
                <LuMessageCircle
                  className={`mt-0.5 w-4 h-4 shrink-0 transition-colors ${active ? "text-primary" : "text-slate-400 group-hover:text-primary/70"}`}
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onClick={() => onSelect(session.id)}
                  aria-current={active ? "true" : undefined}
                  className="min-w-0 flex-1 text-left focus:outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-primary/40"
                >
                  <span className={`block truncate text-sm ${active ? "font-bold text-slate-900" : "font-medium text-slate-700"}`}>
                    {session.title}
                  </span>
                  <span className="block mt-0.5 text-xs text-slate-400">{relativeTime(session.timestamp, i18n.language)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMenuFor(menuFor === session.id ? null : session.id)}
                  aria-label={t("chat_ai.session_options")}
                  aria-expanded={menuFor === session.id}
                  className="relative z-10 -mr-1 w-7 h-7 shrink-0 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                >
                  <LuEllipsis className="w-4 h-4" />
                </button>

                {menuFor === session.id && (
                  <>
                    <div className="fixed inset-0 z-20" onClick={() => setMenuFor(null)} aria-hidden="true" />
                    <div className="absolute right-2 top-11 z-30 w-44 rounded-2xl border border-slate-200/90 bg-white py-1.5 shadow-xl" role="menu">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => { setMenuFor(null); onDelete(session.id); }}
                        className="w-full flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <LuTrash2 className="w-4 h-4" aria-hidden="true" /> {t("chat_ai.delete_chat")}
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
