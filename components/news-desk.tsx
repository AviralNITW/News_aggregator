"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, BookmarkCheck, ChevronDown, ChevronRight, Clock3, Compass, ExternalLink, Globe2, Headphones, LoaderCircle, MessageCircle, Newspaper, Search, Send, Sparkles, X } from "lucide-react";
import type { Article, Category } from "@/lib/types";
import { CATEGORIES } from "@/lib/types";

type PageData = { items: Article[]; nextPage: number | null; demo: boolean };
type SavedPanel = "bookmarks" | "history" | null;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers }, cache: "no-store" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Something went wrong. Please try again.");
  return data as T;
}

function timeAgo(value: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Time unavailable";
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(value)) / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? "" : "s"} ago`;
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(value));
}

function initials(source: string) { return source.split(/[ ·]/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase(); }

export default function NewsDesk() {
  const [category, setCategory] = useState<Category>("tech");
  const [items, setItems] = useState<Article[]>([]);
  const [nextPage, setNextPage] = useState<number | null>(1);
  const [demo, setDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Article | null>(null);
  const [expanded, setExpanded] = useState<Record<string, { bullets: string[]; mode: string }>>({});
  const [summaryBusy, setSummaryBusy] = useState("");
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [history, setHistory] = useState(false);
  const [notice, setNotice] = useState("");
  const [panel, setPanel] = useState<SavedPanel>(null);
  const [panelItems, setPanelItems] = useState<Article[]>([]);
  const [panelBusy, setPanelBusy] = useState(false);
  const [discoverPrompt, setDiscoverPrompt] = useState("");
  const [discoverBusy, setDiscoverBusy] = useState(false);
  const [discoverReason, setDiscoverReason] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [questionBusy, setQuestionBusy] = useState(false);
  const [sessionReady, setSessionReady] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const requestLock = useRef(false);
  const activeRequest = useRef<AbortController | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((message: string) => {
    setNotice(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setNotice(""), 3800);
  }, []);

  useEffect(() => {
    let live = true;
    api<{ ok: boolean }>("/api/session", { method: "POST" }).then(() => { if (live) setSessionReady(true); })
      .catch((reason: Error) => { if (live) { setError(reason.message); setLoading(false); } });
    return () => { live = false; };
  }, []);

  const loadPage = useCallback(async (page: number, currentCategory: Category, reset = false, signal?: AbortSignal) => {
    if (requestLock.current && !reset) return;
    requestLock.current = true;
    if (reset) { setLoading(true); setError(""); }
    else setLoadingMore(true);
    try {
      const data = await api<PageData>(`/api/articles?category=${currentCategory}&page=${page}`, { signal });
      if (signal?.aborted) return;
      setItems((previous) => {
        const merged = reset ? data.items : [...previous, ...data.items];
        const seen = new Set<string>();
        return merged.filter((article) => { if (seen.has(article.id)) return false; seen.add(article.id); return true; });
      });
      setNextPage(data.nextPage);
      setDemo(data.demo);
    } catch (reason) {
      if (!signal?.aborted) setError(reason instanceof Error ? reason.message : "Unable to load news.");
    } finally {
      requestLock.current = false;
      if (reset) setLoading(false); else setLoadingMore(false);
    }
  }, []);

  useEffect(() => {
    if (!sessionReady) return;
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setItems([]); setNextPage(1); setExpanded({});
    void loadPage(1, category, true, controller.signal);
    return () => controller.abort();
  }, [category, loadPage, sessionReady]);

  useEffect(() => {
    if (!sessionReady) return;
    api<{ items: Article[] }>("/api/me/bookmarks").then((result) => setSavedIds(new Set(result.items.map((item) => item.id)))).catch(() => setHistory(false));
  }, [sessionReady]);

  useEffect(() => {
    const node = sentinel.current;
    if (!node || loading || loadingMore || !nextPage || !sessionReady) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void loadPage(nextPage, category);
    }, { rootMargin: "500px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [category, loading, loadingMore, loadPage, nextPage, sessionReady]);

  const selectedCategory = useMemo(() => CATEGORIES.find((item) => item.id === category)!, [category]);

  async function toggleBookmark(article: Article) {
    try {
      if (savedIds.has(article.id)) {
        await api(`/api/me/bookmarks?id=${encodeURIComponent(article.id)}`, { method: "DELETE" });
        setSavedIds((old) => { const next = new Set(old); next.delete(article.id); return next; });
        notify("Removed from your reading list");
      } else {
        await api("/api/me/bookmarks", { method: "POST", body: JSON.stringify({ article }) });
        setSavedIds((old) => new Set(old).add(article.id));
        notify("Saved to your reading list");
      }
    } catch (reason) { notify(reason instanceof Error ? reason.message : "Could not update bookmark."); }
  }

  async function openArticle(article: Article) {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSelected(article); setAnswer(""); setQuestion("");
    setHistory(false);
    try { await api("/api/me/history", { method: "POST", body: JSON.stringify({ article }) }); setHistory(true); }
    catch (reason) { notify(reason instanceof Error ? reason.message : "Could not save reading history."); }
  }

  async function summarizeArticle(article: Article) {
    setSummaryBusy(article.id);
    try {
      const result = await api<{ bullets: string[] | null; mode: string }>("/api/articles/summary", { method: "POST", body: JSON.stringify({ article }) });
      if (!result.bullets) { notify("This article has too little text to summarize."); return; }
      setExpanded((old) => ({ ...old, [article.id]: { bullets: result.bullets!, mode: result.mode } }));
    } catch (reason) { notify(reason instanceof Error ? reason.message : "Summary unavailable."); }
    finally { setSummaryBusy(""); }
  }

  async function askQuestion(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || question.trim().length < 3 || questionBusy) return;
    setQuestionBusy(true); setAnswer("");
    try {
      const result = await api<{ answer: string }>("/api/articles/question", { method: "POST", body: JSON.stringify({ article: selected, question }) });
      setAnswer(result.answer);
    } catch (reason) { setAnswer(reason instanceof Error ? reason.message : "Answer unavailable."); }
    finally { setQuestionBusy(false); }
  }

  async function discover(event: React.FormEvent) {
    event.preventDefault();
    if (discoverPrompt.trim().length < 3 || discoverBusy) return;
    setDiscoverBusy(true); setDiscoverReason("");
    try {
      const result = await api<{ category: Category; reason: string }>("/api/discover", { method: "POST", body: JSON.stringify({ prompt: discoverPrompt }) });
      setCategory(result.category); setDiscoverReason(result.reason); setDiscoverPrompt("");
    } catch (reason) { notify(reason instanceof Error ? reason.message : "Topic suggestion unavailable."); }
    finally { setDiscoverBusy(false); }
  }

  async function openPanel(kind: Exclude<SavedPanel, null>) {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPanel(kind); setPanelBusy(true); setPanelItems([]);
    try {
      const result = await api<{ items: Article[] }>(`/api/me/${kind}`);
      setPanelItems(result.items);
    } catch (reason) { notify(reason instanceof Error ? reason.message : "Could not load saved items."); }
    finally { setPanelBusy(false); }
  }

  function closeModal() { setSelected(null); setAnswer(""); setQuestion(""); }

  useEffect(() => {
    if (!selected && !panel) { returnFocus.current?.focus(); return; }
    const dialog = document.querySelector<HTMLElement>("[role='dialog']");
    dialog?.querySelector<HTMLElement>("button:not(:disabled), a[href], input")?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") { closeModal(); setPanel(null); }
      if (event.key === "Tab" && dialog) {
        const focusable = Array.from(dialog.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input:not(:disabled)"));
        if (!focusable.length) return;
        const first = focusable[0]; const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, panel]);

  return <main className="app-shell">
    <header className="topbar">
      <a className="brand" href="#top" aria-label="The Daily Brief home"><span className="brand-mark"><Newspaper size={18} /></span><span>The Daily Brief<span className="brand-period">.</span></span></a>
      <div className="topbar-center"><span className="edition-dot" /> YOUR DAILY READING DESK <span className="topbar-date">· {new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date())}</span></div>
      <div className="topbar-actions">
        <button className="icon-button" onClick={() => void openPanel("history")} aria-label="Open reading history"><Clock3 size={19} /></button>
        <button className="icon-button saved-shortcut" onClick={() => void openPanel("bookmarks")} aria-label="Open bookmarks"><Bookmark size={19} />{savedIds.size > 0 && <span className="count-badge">{savedIds.size}</span>}</button>
        <button className="avatar" aria-label="Anonymous reading session">R</button>
      </div>
    </header>

    <div className="workspace" id="top">
      <aside className="left-rail">
        <div className="rail-label">YOUR SPACE</div>
        <button className="rail-link active" onClick={() => { setPanel(null); window.scrollTo({ top: 0, behavior: "smooth" }); }}><Compass size={17} />Discover</button>
        <button className="rail-link" onClick={() => void openPanel("bookmarks")}><Bookmark size={17} />Reading list<span className="rail-count">{savedIds.size}</span></button>
        <button className="rail-link" onClick={() => void openPanel("history")}><Clock3 size={17} />Reading history</button>
        <div className="rail-divider" />
        <div className="rail-label">YOUR DAILY MIX</div>
        <div className="mix-card"><span className="mix-icon"><Sparkles size={15} /></span><div><strong>A little more you</strong><p>Choose a topic and make this space yours.</p></div></div>
        <div className="rail-bottom"><div className="rail-note-icon"><Headphones size={15} /></div><p><strong>Read at your pace.</strong><br />Less noise, more signal.</p><span>MADE FOR CURIOUS MINDS</span></div>
      </aside>

      <section className="main-column">
        <section className="welcome-block">
          <div className="eyebrow"><span className="eyebrow-line" />TUESDAY, DECEMBER 1 <span className="eyebrow-line" /></div>
          <h1>Good evening<span className="title-comma">,</span><br /><span>there.</span></h1>
          <p className="welcome-copy">Here’s what’s worth your attention today.</p>
          <form className="discover-box" onSubmit={discover}>
            <span className="discover-spark"><Sparkles size={17} /></span>
            <input aria-label="Describe a topic you are interested in" value={discoverPrompt} onChange={(event) => setDiscoverPrompt(event.target.value)} maxLength={300} placeholder="Tell me what you're curious about today..." />
            <button aria-label="Find my topic" disabled={discoverBusy || discoverPrompt.trim().length < 3}>{discoverBusy ? <LoaderCircle className="spin" size={18} /> : <ChevronRight size={19} />}</button>
          </form>
          {discoverReason && <p className="discovery-result"><Sparkles size={13} /> {discoverReason}</p>}
          <div className="suggestions"><span>TRY</span>{["AI & technology", "Markets & money", "World around us"].map((suggestion) => <button key={suggestion} onClick={() => setDiscoverPrompt(suggestion)}>{suggestion}<ChevronRight size={13} /></button>)}</div>
        </section>

        <section className="feed-section" aria-label="News feed">
          <div className="feed-heading"><div><div className="feed-kicker"><span className="live-dot" /> YOUR FRONT PAGE</div><h2>Stories for you<span>.</span></h2></div><button className="feed-filter" onClick={() => void openPanel("bookmarks")}><Bookmark size={15} /> Saved <ChevronDown size={14} /></button></div>
          <nav className="category-tabs" aria-label="News categories">
            {CATEGORIES.map((item) => <button key={item.id} onClick={() => setCategory(item.id)} className={category === item.id ? "category-tab selected" : "category-tab"} aria-pressed={category === item.id}>{item.label}<span>{category === item.id ? "↗" : ""}</span></button>)}
          </nav>
          {demo && !loading && <div className="demo-banner"><Sparkles size={14} /><span>Preview mode · sample stories</span><span>Connect GNews for live headlines</span></div>}
          {error && <div className="error-state"><div className="error-mark">!</div><div><strong>We hit a small snag.</strong><p>{error}</p><button onClick={() => { setError(""); setNextPage(1); void loadPage(1, category, true); }}>Try again <ChevronRight size={14} /></button></div></div>}
          {loading && <div className="loading-state"><LoaderCircle className="spin" size={20} /><span>Gathering the latest stories…</span></div>}
          {!loading && !error && items.length === 0 && <div className="empty-state"><div className="empty-icon"><Search size={22} /></div><h3>No stories in this section yet</h3><p>Try another topic. Fresh stories will appear here when they’re available.</p></div>}
          <div className="article-list">{items.map((article, index) => <article className="article-card" key={article.id}>
            <div className="article-main" role="button" tabIndex={0} onClick={() => void openArticle(article)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); void openArticle(article); } }} aria-label={`Read: ${article.title}`}>
              <div className="article-copy"><div className="article-meta"><span className="source-avatar">{initials(article.source)}</span><span className="source-name">{article.source}</span><span className="meta-separator">·</span><span>{timeAgo(article.publishedAt)}</span>{index === 0 && <span className="fresh-tag">JUST IN</span>}</div>
                <h3>{article.title}</h3><p className="article-description">{article.description || "Open this story to read the available details from the publisher."}</p>
                {expanded[article.id] && <div className="summary-box" onClick={(event) => event.stopPropagation()}><div className="summary-heading"><Sparkles size={14} /> THREE-POINT BRIEF <button onClick={() => setExpanded((old) => { const next = { ...old }; delete next[article.id]; return next; })} aria-label="Collapse summary"><X size={14} /></button></div><ul>{expanded[article.id].bullets.map((bullet, i) => <li key={`${article.id}-summary-${i}`}>{bullet}</li>)}</ul><span className="summary-mode">{expanded[article.id].mode === "gemini" ? "GEMINI SUMMARY" : "QUICK SUMMARY"}</span></div>}
              </div>
              <div className={`article-art art-${article.category}`}><span className="art-orbit orbit-one" /><span className="art-orbit orbit-two" /><span className="art-symbol">{article.category === "tech" ? "◉" : article.category === "finance" ? "↗" : article.category === "sports" ? "◌" : "⌁"}</span><span className="art-index">0{index + 1}</span>{article.imageUrl && <img src={article.imageUrl} alt="" loading="lazy" onError={(event) => event.currentTarget.remove()} />}</div>
            </div>
            <div className="article-actions"><button onClick={() => void summarizeArticle(article)} disabled={summaryBusy === article.id} className="summary-action"><Sparkles size={14} />{summaryBusy === article.id ? "Thinking…" : expanded[article.id] ? "Summarized" : "Summarize"}</button><button className="bookmark-action" aria-label={savedIds.has(article.id) ? "Remove bookmark" : "Bookmark article"} onClick={() => void toggleBookmark(article)}>{savedIds.has(article.id) ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}</button><button className="read-action" onClick={() => void openArticle(article)}>Read story <ChevronRight size={14} /></button></div>
          </article>)}</div>
          <div ref={sentinel} className="feed-sentinel" aria-hidden="true" />
          {loadingMore && <div className="loading-more"><LoaderCircle className="spin" size={17} />Finding more stories…</div>}
          {!loading && !loadingMore && !error && items.length > 0 && !nextPage && <div className="end-of-feed"><span /> You’re all caught up <span /></div>}
        </section>
      </section>

      <aside className="right-rail">
        <div className="date-card"><div className="date-top"><span>YOUR TUESDAY</span><Globe2 size={15} /></div><div className="date-big">01<span>DEC</span></div><p>One day at a time.<br />Stay curious.</p><div className="date-sun">◒</div></div>
        <div className="briefing-card"><div className="briefing-head"><span className="briefing-icon"><Headphones size={15} /></span><span>THE EDITOR’S NOTE</span></div><h3>A slower way to stay informed.</h3><p>One thoughtful story at a time beats a thousand open tabs. Start wherever your curiosity takes you.</p><div className="briefing-foot"><span>2 MIN READ</span><span>·</span><span>BY THE DAILY BRIEF</span></div></div>
        <div className="topic-card"><div className="topic-top"><span>ON YOUR RADAR</span><span className="radar-dot" /></div><h3>{selectedCategory.label}<br />&amp; what’s next.</h3><p>Your feed is tuned to this topic. Ask for another one above.</p><button onClick={() => document.querySelector<HTMLInputElement>(".discover-box input")?.focus()}>Tune my feed <ChevronRight size={14} /></button></div>
        <div className="quote-card"><span>“</span><p>Curiosity is the<br />best way forward.</p><div>YOUR DAILY REMINDER</div><span className="quote-star">✳</span></div>
      </aside>
    </div>
    <footer className="site-footer"><span>THE DAILY BRIEF<span className="brand-period">.</span></span><span>Independent by design. Curious by nature.</span><span>© 2026</span></footer>

    {notice && <div className="toast" role="status"><span className="toast-check">✓</span>{notice}<button onClick={() => setNotice("")} aria-label="Dismiss notification"><X size={15} /></button></div>}

    {selected && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}><section className="reader-modal" role="dialog" aria-modal="true" aria-label="Article reader">
      <div className="reader-top"><a className="reader-brand"><span className="brand-mark"><Newspaper size={16} /></span>The Daily Brief<span className="brand-period">.</span></a><button className="modal-close" onClick={closeModal} aria-label="Close reader"><X size={19} /></button></div>
      <div className="reader-content"><div className="reader-meta"><span className="reader-category">{CATEGORIES.find((item) => item.id === selected.category)?.label}</span><span>·</span><span>{selected.source}</span><span>·</span><span>{timeAgo(selected.publishedAt)}</span></div><h2>{selected.title}</h2>{selected.description && <p className="reader-deck">{selected.description}</p>}
        <div className="reader-divider"><span /><Sparkles size={14} /><span /></div>
        {selected.content ? <p className="reader-body">{selected.content}</p> : <div className="reader-unavailable"><Newspaper size={19} /><p>This provider hasn’t supplied the full article text. You can continue reading at the publisher.</p></div>}
        <a className="publisher-link" href={selected.url} target="_blank" rel="noopener noreferrer">Continue at {selected.source.replace(/ · Sample$/, "")} <ExternalLink size={15} /></a>
        <div className="reader-actions"><button className="reader-save" onClick={() => void toggleBookmark(selected)}>{savedIds.has(selected.id) ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}{savedIds.has(selected.id) ? "Saved to reading list" : "Save for later"}</button><span><Clock3 size={15} />{history ? "Added to your history" : "History is saved when opened"}</span></div>
        <div className="ask-card"><div className="ask-header"><span className="ask-icon"><MessageCircle size={16} /></span><div><strong>Ask about this story</strong><p>Get an answer grounded in the article text.</p></div><span className="ask-ai"><Sparkles size={12} />AI</span></div><form className="ask-form" onSubmit={askQuestion}><input value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="What would you like to know?" maxLength={500} aria-label="Ask a question about this article" /><button disabled={question.trim().length < 3 || questionBusy} aria-label="Send question">{questionBusy ? <LoaderCircle size={16} className="spin" /> : <Send size={16} />}</button></form>{answer && <div className="answer-box"><span>THE SHORT ANSWER</span><p>{answer}</p></div>}</div>
      </div>
    </section></div>}

    {panel && <div className="modal-backdrop panel-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPanel(null); }}><section className="saved-panel" role="dialog" aria-modal="true" aria-label={panel === "bookmarks" ? "Reading list" : "Reading history"}><div className="panel-header"><div><span className="feed-kicker">YOUR SPACE</span><h2>{panel === "bookmarks" ? "Reading list" : "Reading history"}<span>.</span></h2></div><button className="modal-close" onClick={() => setPanel(null)} aria-label="Close panel"><X size={19} /></button></div>{panelBusy ? <div className="loading-state"><LoaderCircle size={19} className="spin" />Loading your stories…</div> : panelItems.length === 0 ? <div className="panel-empty"><div className="empty-icon">{panel === "bookmarks" ? <Bookmark size={21} /> : <Clock3 size={21} />}</div><h3>{panel === "bookmarks" ? "Your list is a blank page." : "Your reading history starts here."}</h3><p>{panel === "bookmarks" ? "Save stories that you want to come back to." : "Open an article and it will show up here."}</p></div> : <div className="panel-list">{panelItems.map((article) => <button className="panel-story" key={article.id} onClick={() => { setPanel(null); void openArticle(article); }}><span className="panel-story-category">{CATEGORIES.find((item) => item.id === article.category)?.label}</span><strong>{article.title}</strong><span>{article.source} · {timeAgo(article.publishedAt)}</span></button>)}</div>}</section></div>}
  </main>;
}
