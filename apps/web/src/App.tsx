import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUp, Check, ChevronDown, Command, Copy, Menu, Plus, Sparkles, SquarePen } from "lucide-react";

type Message = { id: string; role: "assistant" | "user"; content: string; demo?: boolean; cached?: boolean };
const starters = ["Explain a concept simply", "Help me plan my week", "Give me ideas for a side project"];

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => endRef.current?.scrollIntoView({ behavior: "smooth" }), [messages, sending]);
  useEffect(() => inputRef.current?.focus(), []);
  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setMessages([]);
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  async function sendMessage(event?: FormEvent, prompt = draft) {
    event?.preventDefault();
    const content = prompt.trim();
    if (!content || sending) return;
    const userMessage: Message = { id: crypto.randomUUID(), role: "user", content };
    setMessages((current) => [...current, userMessage]);
    setDraft("");
    setSending(true);
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: content }),
      });
      const payload = (await response.json()) as { answer?: string; error?: string; mode?: "live" | "demo"; cached?: boolean };
      if (!response.ok || !payload.answer) throw new Error(payload.error ?? "The assistant could not reply. Try again.");
      setMessages((current) => [...current, {
        id: crypto.randomUUID(),
        role: "assistant",
        content: payload.answer!,
        demo: payload.mode === "demo",
        cached: payload.cached,
      }]);
    } catch (error) {
      setMessages((current) => [...current, {
        id: crypto.randomUUID(),
        role: "assistant",
        content: error instanceof Error ? error.message : "Something went wrong. Please retry.",
      }]);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  async function copyMessage(message: Message) {
    await navigator.clipboard.writeText(message.content);
    setCopiedId(message.id);
    window.setTimeout(() => setCopiedId(null), 1400);
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <a className="brand" href="#top" aria-label="Lyftr AI home">
          <span className="brand-mark"><Sparkles size={17} strokeWidth={2.2} /></span><span>lyftr<span className="brand-ai">.ai</span></span>
        </a>
        <button className="new-chat" onClick={() => { setMessages([]); setSidebarOpen(false); inputRef.current?.focus(); }}><SquarePen size={16} /> New chat <span className="shortcut">⌘ K</span></button>
        <div className="history-label">YOUR WORKSPACE</div>
        <div className="empty-history"><span className="history-icon"><Command size={16} /></span><span>Your chats will show up here.</span></div>
        <div className="sidebar-spacer" />
        <div className="profile-card"><div className="avatar">U</div><div><strong>Guest session</strong><span>Local prototype</span></div><ChevronDown size={15} className="profile-chevron" /></div>
      </aside>

      <main id="top" className="main-panel">
        <header className="topbar">
          <button className="mobile-menu icon-button" aria-label="Open navigation" onClick={() => setSidebarOpen((open) => !open)}><Menu size={18} /></button>
          <div className="model-select"><span className="model-dot" /><span>Lyftr Assistant</span><ChevronDown size={14} /></div>
          <a href="https://github.com/uddheshya/lyftr-ai" target="_blank" rel="noreferrer" className="top-link">About this prototype <span>↗</span></a>
        </header>

        <section className={`conversation ${messages.length === 0 ? "conversation-empty" : ""}`} aria-live="polite">
          {messages.length === 0 ? (
            <div className="welcome">
              <div className="welcome-orb"><span><Sparkles size={24} /></span></div>
              <div className="eyebrow"><span className="eyebrow-line" /> A QUIETER KIND OF AI <span className="eyebrow-line" /></div>
              <h1>Make space for<br /><span>better thinking.</span></h1>
              <p className="welcome-copy">A clear-headed assistant for the questions, plans, and ideas you’re working through.</p>
              <div className="starter-grid">{starters.map((starter, index) => <button key={starter} className="starter" onClick={() => void sendMessage(undefined, starter)}><span className={`starter-icon starter-${index}`}><Sparkles size={15} /></span>{starter}<ArrowUp size={14} className="starter-arrow" /></button>)}</div>
              <div className="privacy-note"><span className="privacy-dot" /> Start with a thought. Your session stays in this browser.</div>
            </div>
          ) : (
            <div className="message-list">{messages.map((message) => (
              <article key={message.id} className={`message-row ${message.role}`}>
                {message.role === "assistant" && <div className="message-avatar"><Sparkles size={15} /></div>}
                <div className="message-body">
                  <div className="message-label">{message.role === "user" ? "You" : "Lyftr"}</div>
                  <div className={`message-content ${message.role === "user" ? "user-content" : ""}`}>{message.content}</div>
                  {message.role === "assistant" && <div className="message-meta"><button onClick={() => void copyMessage(message)} className="copy-button"><span className="sr-only">Copy answer</span>{copiedId === message.id ? <Check size={14} /> : <Copy size={14} />}{copiedId === message.id ? "Copied" : "Copy"}</button>{message.demo && <span className="demo-badge">DEMO RESPONSE</span>}{message.cached && <span className="cache-badge">CACHED</span>}</div>}
                </div>
              </article>
            ))}{sending && <div className="typing-row"><div className="message-avatar"><Sparkles size={15} /></div><div className="typing-indicator"><i /><i /><i /></div></div>}<div ref={endRef} /></div>
          )}
        </section>

        <div className="composer-wrap">
          <form className="composer" onSubmit={(event) => void sendMessage(event)}>
            <textarea ref={inputRef} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(); } }} placeholder="Ask anything, or start with a thought…" rows={1} maxLength={4000} aria-label="Message Lyftr" />
            <div className="composer-tools"><button type="button" className="add-button" aria-label="New chat" onClick={() => setMessages([])}><Plus size={17} /></button><span className="composer-hint">Shift + Enter for a new line</span><button type="submit" className="send-button" aria-label="Send message" disabled={!draft.trim() || sending}>{sending ? <span className="send-spinner" /> : <ArrowUp size={17} />}</button></div>
          </form>
          <p className="disclaimer">AI can make mistakes. Check important details before you act.</p>
        </div>
      </main>
    </div>
  );
}
