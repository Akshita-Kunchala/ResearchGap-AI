"use client";
import { ChangeEvent, DragEvent, useEffect, useRef, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
type Paper = { id: string; filename: string; title: string; published_year: number | null; chunk_count: number };
type Evidence = { chunk_id: string; paper_id: string; title: string; filename: string; page_number: number; content: string };
type Gap = { title: string; rationale: string; research_question: string; suggested_method: string; evidence: Evidence[]; verification_status: string };
type Analysis = { id: string; topic?: string; provider: string; limitations: string[]; candidate_gaps: Gap[]; disclaimer: string };
type User = { id: string; email: string; display_name: string };
type HistoryItem = { id: string; topic: string; created_at: string; result: Analysis };

function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };
  const paths: Record<string, React.ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
    library: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 5.5V21M8 7h8M8 11h7"/></>,
    scan: <><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.2 1-1.5 2.6-1.5-.6a7 7 0 0 1-1.7 1l-.3 1.6h-3l-.3-1.6a7 7 0 0 1-1.7-1l-1.5.6-1.5-2.6 1.2-1a7 7 0 0 1 0-2l-1.2-1 1.5-2.6 1.5.6a7 7 0 0 1 1.7-1l.3-1.6h3l.3 1.6a7 7 0 0 1 1.7 1l1.5-.6 1.5 2.6-1.2 1a7 7 0 0 1-.1 2Z"/></>,
    upload: <><path d="M12 16V4m-4 4 4-4 4 4"/><path d="M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/></>,
    file: <><path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10z"/><path d="M13 3v7h7M8 14h8M8 17h6"/></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6"/></>,
    spark: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="m19 16 .9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9z"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    shield: <><path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/></>,
    help: <><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 17h.01"/></>,
    user: <><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></>,
    logout: <><path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M16 8l4 4-4 4M20 12H9"/></>,
    close: <path d="M6 6l12 12M18 6 6 18"/>,
    book: <><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5"/></>,
    external: <><path d="M14 3h7v7M10 14 21 3"/><path d="M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6"/></>,
  };
  return <svg {...common}>{paths[name] || paths.spark}</svg>;
}

export default function Home() {
  const [papers, setPapers] = useState<Paper[]>([]);
  const [token, setToken] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authName, setAuthName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyMode, setBusyMode] = useState<"upload" | "analysis" | null>(null);
  const [message, setMessage] = useState("");
  const [messageError, setMessageError] = useState(false);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [dragging, setDragging] = useState(false);
  const [activeTab, setActiveTab] = useState("workspace");
  const fileRef = useRef<HTMLInputElement>(null);
  type Panel = null | "workspace" | "avatar" | "settings" | "help" | "privacy";
  type Health = { status: string; provider: string; embedding_model: string; gemini_available?: boolean };
  const [panel, setPanel] = useState<Panel>(null);
  const [wsName, setWsName] = useState("Research workspace");
  const [health, setHealth] = useState<Health | null>(null);
  const [aiMode, setAiMode] = useState<"local" | "gemini">("local");
  const [healthState, setHealthState] = useState<"idle" | "checking" | "ok" | "down">("idle");
  const [textSize, setTextSize] = useState<"sm" | "md" | "lg">("md");
  const [reduceMotion, setReduceMotion] = useState(false);

  async function checkHealth() {
    setHealthState("checking");
    try {
      const r = await fetch(`${API}/health`, { cache: "no-store" });
      if (!r.ok) throw new Error();
      const h = await r.json(); setHealth(h); setHealthState("ok"); if (h.gemini_available && h.provider === "gemini") setAiMode("gemini");
    } catch { setHealth(null); setHealthState("down"); }
  }
  useEffect(() => {
    try {
      const n = localStorage.getItem("rg_ws_name"); if (n) setWsName(n);
      const t = localStorage.getItem("rg_text_size"); if (t === "sm" || t === "md" || t === "lg") setTextSize(t);
      setReduceMotion(localStorage.getItem("rg_reduce_motion") === "1");
    } catch {}
  }, []);
  useEffect(() => {
    document.documentElement.dataset.size = textSize;
    document.documentElement.dataset.motion = reduceMotion ? "reduced" : "full";
    try { localStorage.setItem("rg_text_size", textSize); localStorage.setItem("rg_reduce_motion", reduceMotion ? "1" : "0"); } catch {}
  }, [textSize, reduceMotion]);
  useEffect(() => { if (user) void checkHealth(); }, [user]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") { setPanel(null); return; }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const map: Record<string, string> = { "1": "workspace", "2": "library", "3": "analysis", "4": "history" };
        if (map[e.key]) { e.preventDefault(); setActiveTab(map[e.key]); setPanel(null); window.scrollTo({ top: 0 }); }
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  function renameWorkspace(v: string) { setWsName(v); try { localStorage.setItem("rg_ws_name", v); } catch {} }
  function go(tab: string) { setActiveTab(tab); setPanel(null); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function openPanel(p: Panel) { setPanel(p); if (p === "settings" || p === "privacy") void checkHealth(); }

  function authHeaders(extra: Record<string, string> = {}) { return { ...extra, Authorization: `Bearer ${token}` }; }
  async function load() {
    if (!token) return;
    try {
      const [p, h] = await Promise.all([fetch(`${API}/api/papers`, { headers: authHeaders() }), fetch(`${API}/api/analysis/history`, { headers: authHeaders() })]);
      if (p.status === 401 || h.status === 401) { logout(); return; }
      if (p.ok) setPapers(await p.json()); if (h.ok) setHistory(await h.json());
    } catch { setMessageError(true); setMessage("API unavailable. Check that the backend is running."); }
  }
  useEffect(() => { const saved = localStorage.getItem("rg_token"); if (saved) { setToken(saved); fetch(`${API}/api/auth/me`, { headers: { Authorization: `Bearer ${saved}` } }).then(r => r.ok ? r.json() : Promise.reject()).then((u: User) => setUser(u)).catch(() => { localStorage.removeItem("rg_token"); setToken(""); }); } }, []);
  useEffect(() => { if (token && user) void load(); }, [token, user]);
  async function submitAuth() {
    setAuthBusy(true); setMessage("");
    try {
      const endpoint = authMode === "login" ? "login" : "register";
      const payload = authMode === "login" ? { email: authEmail, password: authPassword } : { email: authEmail, password: authPassword, display_name: authName || "Researcher" };
      const r = await fetch(`${API}/api/auth/${endpoint}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || "Authentication failed.");
      localStorage.setItem("rg_token", d.access_token); setToken(d.access_token); setUser(d.user); setAuthPassword("");
    } catch (e) { setMessageError(true); setMessage(e instanceof Error ? e.message : "Could not sign in."); }
    finally { setAuthBusy(false); }
  }
  function logout() { localStorage.removeItem("rg_token"); setToken(""); setUser(null); setPapers([]); setHistory([]); setAnalysis(null); }
  function addFiles(incoming: FileList | File[]) {
    const pdfs = Array.from(incoming).filter(f => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"));
    if (!pdfs.length) { setMessageError(true); setMessage("Please choose PDF files to add to your library."); return; }
    const merged = [...files];
    for (const f of pdfs) if (!merged.some(x => x.name === f.name && x.size === f.size)) merged.push(f);
    setFiles(merged); setMessage(""); setMessageError(false);
  }
  function onDrop(e: DragEvent<HTMLDivElement>) { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }
  function onFileChange(e: ChangeEvent<HTMLInputElement>) { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }

  async function upload() {
    if (!files.length) { setMessageError(true); setMessage("Choose at least one PDF first."); return; }
    setBusy(true); setBusyMode("upload"); setMessage(""); setMessageError(false);
    try {
      const form = new FormData(); files.forEach(f => form.append("files", f));
      const r = await fetch(`${API}/api/papers/upload`, { method: "POST", headers: authHeaders(), body: form });
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || "Upload failed. Please try again.");
      setMessage(`Successfully processed ${d.uploaded?.length ?? files.length} paper(s). Your library is updated.`); setFiles([]); await load();
    } catch (e) { setMessageError(true); setMessage(e instanceof Error ? e.message : "Upload failed. Check that the API is running."); }
    finally { setBusy(false); setBusyMode(null); }
  }
  async function analyze() {
    if (topic.trim().length < 5) { setMessageError(true); setMessage("Add a research topic or question with at least 5 characters."); return; }
    if (!papers.length) { setMessageError(true); setMessage("Upload and index at least one paper before running an evidence-based analysis."); return; }
    setBusy(true); setBusyMode("analysis"); setMessage(""); setMessageError(false); setAnalysis(null);
    try {
      const r = await fetch(`${API}/api/analysis/run`, { method: "POST", headers: authHeaders({ "Content-Type": "application/json" }), body: JSON.stringify({ topic, top_k: 12, mode: aiMode }) });
      const d = await r.json(); if (!r.ok) throw new Error(d.detail || "Analysis failed. Please try again."); setAnalysis(d);
      if (aiMode === "gemini" && !String(d.provider || "").includes("gemini")) { setMessageError(true); setMessage("Gemini could not be used this time, so a basic local analysis is shown instead. See Limitations at the bottom of the results."); setBusy(false); setBusyMode(null); await load(); return; }
      setMessage("Analysis complete. Review each candidate against its supporting evidence before drawing conclusions."); await load();
    } catch (e) { setMessageError(true); setMessage(e instanceof Error ? e.message : "Analysis failed. Check the API connection."); }
    finally { setBusy(false); setBusyMode(null); }
  }
  function downloadText(filename: string, text: string, mime = "text/plain;charset=utf-8") {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function exportMarkdown() {
    if (!analysis) return;
    const body = [`# ResearchGap AI analysis`, ``, `**Question:** ${analysis.topic || topic}`, `**Provider:** ${analysis.provider}`, ``, `> ${analysis.disclaimer}`, ``, ...analysis.candidate_gaps.flatMap((g, i) => [`## Candidate gap ${i + 1}: ${g.title}`, ``, g.rationale, ``, `**Research question:** ${g.research_question}`, ``, `**Suggested method:** ${g.suggested_method}`, ``, `### Supporting evidence`, ...g.evidence.map(e => `- **${e.title || e.filename}**, page ${e.page_number}: ${e.content}`), ``]), `## Limitations`, ...(analysis.limitations || []).map(x => `- ${x}`)];
    downloadText("researchgap-analysis.md", body.join("\n"));
  }
  function exportCsv() {
    if (!analysis) return;
    const rows = [["gap_title","rationale","research_question","suggested_method","source_title","filename","page_number","evidence"]];
    for (const g of analysis.candidate_gaps) for (const e of g.evidence || []) rows.push([g.title,g.rationale,g.research_question,g.suggested_method,e.title,e.filename,String(e.page_number),e.content]);
    const csv = rows.map(row => row.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
    downloadText("researchgap-evidence.csv", csv, "text/csv;charset=utf-8");
  }
  const totalPassages = papers.reduce((n, p) => n + (p.chunk_count || 0), 0);

  if (!token || !user) return <main className="auth-shell"><div className="auth-grid"/><div className="auth-scanline"/><section className="auth-panel"><div className="auth-brand"><span className="brand-symbol"><span/><span/><span/></span><span className="brand-name">RESEARCHGAP<span>.AI</span><small>NEURAL RESEARCH SYSTEM</small></span></div><div className="auth-orb"><div className="auth-orbit one"/><div className="auth-orbit two"/><div className="auth-orb-core"><Icon name="spark" size={32}/></div><span className="auth-orb-dot d1"/><span className="auth-orb-dot d2"/></div><div className="auth-kicker"><span className="pulse-dot"/> SECURE RESEARCH WORKSPACE</div><h1>Enter the <em>unknown.</em></h1><p className="auth-copy">Your literature. Your evidence. Your research intelligence — secured to your account.</p><form className="auth-form" onSubmit={e => { e.preventDefault(); void submitAuth(); }}>
    {authMode === "register" && <label>DISPLAY NAME<input value={authName} onChange={e => setAuthName(e.target.value)} placeholder="Researcher name" autoComplete="name" required minLength={2}/></label>}
    <label>EMAIL ADDRESS<input type="email" value={authEmail} onChange={e => setAuthEmail(e.target.value)} placeholder="you@lab.edu" autoComplete="email" required/></label>
    <label>PASSWORD<input type="password" value={authPassword} onChange={e => setAuthPassword(e.target.value)} placeholder="At least 8 characters" autoComplete={authMode === "login" ? "current-password" : "new-password"} minLength={8} required/></label>
    {message && <div className="auth-error">{message}</div>}
    <button className="auth-submit" disabled={authBusy}>{authBusy ? <><span className="spinner"/> AUTHENTICATING...</> : <>{authMode === "login" ? "AUTHENTICATE" : "CREATE SECURE ACCOUNT"}<Icon name="arrow" size={17}/></>}</button>
    </form><div className="auth-switch">{authMode === "login" ? "NEW TO THE SYSTEM?" : "ALREADY REGISTERED?"}<button onClick={() => { setAuthMode(authMode === "login" ? "register" : "login"); setMessage(""); }}>{authMode === "login" ? "CREATE ACCOUNT" : "SIGN IN"}</button></div><div className="auth-security"><Icon name="shield" size={15}/> Passwords are hashed. Private papers and history are scoped to your account.</div></section><footer className="auth-footer">PRIVATE BY DEFAULT <span/> ENCRYPTED SESSION TOKEN <span/> HUMAN-VERIFIED DISCOVERY</footer></main>;


    const modal = (title: string, kicker: string, body: React.ReactNode) => <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setPanel(null); }}><div className="modal" role="dialog" aria-modal="true" aria-label={title}><div className="modal-head"><div><div className="card-eyebrow">{kicker}</div><h2>{title}</h2></div><button className="modal-close" onClick={() => setPanel(null)} aria-label="Close" autoFocus><Icon name="close" size={18}/></button></div><div className="modal-body">{body}</div></div></div>;

  const settingsModal = modal("System settings", "", <>
    <section className="set-block"><h3>Account</h3><div className="kv"><span>Name</span><b>{user.display_name}</b></div><div className="kv"><span>Email</span><b>{user.email}</b></div></section>
    <section className="set-block"><h3>Service status</h3>
      <div className="kv"><span>Status</span><b className={`status-${healthState}`}>{healthState === "checking" ? "Checking…" : healthState === "ok" ? "Connected" : healthState === "down" ? "Not reachable" : "—"}</b></div>
      {health && <div className="kv"><span>Gemini AI mode</span><b>{health.gemini_available ? "Available" : "Not available"}</b></div>}
      {healthState === "down" && <p className="set-hint warn">The service can’t be reached right now. Please try again in a moment.</p>}
      <div className="set-actions"><button className="secondary-button" onClick={() => void checkHealth()}>Re-check connection</button></div></section>
    <section className="set-block"><h3>Appearance</h3>
      <div className="kv"><span>Text size</span><div className="seg" role="group" aria-label="Text size">{(["sm","md","lg"] as const).map(k => <button key={k} className={textSize === k ? "on" : ""} onClick={() => setTextSize(k)}>{k === "sm" ? "Compact" : k === "md" ? "Default" : "Large"}</button>)}</div></div>
      <div className="kv"><span>Reduce motion</span><button className={`switch ${reduceMotion ? "on" : ""}`} role="switch" aria-checked={reduceMotion} onClick={() => setReduceMotion(!reduceMotion)}><span/></button></div></section>
    <section className="set-block"><h3>Session</h3><p className="set-hint">You stay signed in on this browser for up to 12 hours or you sign out.</p><div className="set-actions"><button className="secondary-button danger" onClick={() => { setPanel(null); logout(); }}>Sign out</button></div></section>
  </>);

  const helpModal = modal("Help center", "GETTING STARTED", <>
    <section className="set-block"><h3>Quick start</h3><ol className="help-steps">
      <li><button onClick={() => go("library")}><b>Add papers</b><span>Upload PDFs in the Paper library. Text is extracted and split into evidence passages.</span></button></li>
      <li><button onClick={() => go("analysis")}><b>Ask a question</b><span>Write a specific research topic in Gap analysis, then run the discovery.</span></button></li>
      <li><button onClick={() => go("analysis")}><b>Check the evidence</b><span>Every candidate gap lists the passages behind it. Verify before trusting any of them.</span></button></li>
      <li><button onClick={() => go("history")}><b>Come back later</b><span>Past runs are saved in Analysis history and can be reopened or exported.</span></button></li></ol></section>
    <section className="set-block"><h3>Common questions</h3>
      <details className="faq"><summary>Are these gaps proven to be novel?</summary><p>No. They are candidates inferred from the passages retrieved from your library. A human needs to confirm each one.</p></details>
      <details className="faq"><summary>Why are my results thin?</summary><p>Add more relevant papers and make the topic more specific. Retrieval only sees what is in your library.</p></details>
      <details className="faq"><summary>Is my data sent anywhere?</summary><p>Your papers are processed by this service and are private to your account. Only if you choose Gemini mode are your question and the retrieved passages sent to Google. Open “Your data stays yours” in the sidebar for details.</p></details>
      <details className="faq"><summary>Upload fails or nothing loads</summary><p>Check System settings to see whether the service is reachable. Files must be PDFs with selectable text, under 25 MB.</p></details></section>
    <section className="set-block"><h3>Keyboard shortcuts</h3><div className="kv"><span>Overview</span><kbd>Alt 1</kbd></div><div className="kv"><span>Paper library</span><kbd>Alt 2</kbd></div><div className="kv"><span>Gap analysis</span><kbd>Alt 3</kbd></div><div className="kv"><span>Analysis history</span><kbd>Alt 4</kbd></div><div className="kv"><span>Close any panel</span><kbd>Esc</kbd></div></section>
  </>);

  const privacyModal = modal("Your data & privacy", "WHERE YOUR DATA GOES", <>
    <div className={`privacy-banner ${aiMode === "gemini" ? "ext" : ""}`}><Icon name="shield" size={20}/><div><b>{aiMode === "gemini" ? "Gemini mode is selected" : "Local mode is selected"}</b><span>{aiMode === "gemini" ? "When you run an analysis, your question and the retrieved passages from your papers are sent to Google to write the gap proposals." : "Nothing is sent to Google. Gap proposals are built from simple templates on this service."}</span></div></div>
    <section className="set-block"><h3>What we store for you</h3><ul className="plain"><li>The text extracted from your PDFs (the PDF file itself is not kept)</li><li>Search data created from that text, so relevant passages can be found</li><li>Your account details and your saved analyses</li></ul><p className="set-hint">All of it is private to your account. Passwords are stored hashed, never in plain text.</p></section>
    <section className="set-block"><h3>What is sent to Google</h3><ul className="plain"><li>Only in Gemini mode: your research question and the passages found for it.</li><li>Never in Local mode.</li></ul><p className="set-hint">Switch modes any time on the Gap analysis screen. Avoid Gemini mode for confidential or unpublished work.</p></section>
  </>);

  return <main className="app-shell">
    <aside className="sidebar">
      <a className="brand-lockup" href="#top" aria-label="ResearchGap AI home"><span className="brand-symbol"><span /><span /><span /></span><span className="brand-name">ResearchGap<span>.AI</span><small>RESEARCH INTELLIGENCE</small></span></a>
      <div className="ws-wrap"><button className="workspace-switch" onClick={() => openPanel(panel === "workspace" ? null : "workspace")} aria-haspopup="dialog" aria-expanded={panel === "workspace"}><span className="workspace-avatar">{(wsName.trim()[0] || "R").toUpperCase()}</span><span><b>{wsName || "Research workspace"}</b><small>Personal workspace</small></span><span className={`switch-caret ${panel === "workspace" ? "open" : ""}`}>⌄</span></button>
        {panel === "workspace" && <><div className="popover-backdrop" onClick={() => setPanel(null)}/><div className="popover ws-popover" role="dialog" aria-label="Workspace">
          <label className="pop-label" htmlFor="wsname">WORKSPACE NAME</label>
          <input id="wsname" className="pop-input" value={wsName} maxLength={40} onChange={e => renameWorkspace(e.target.value)} onBlur={() => { if (!wsName.trim()) renameWorkspace("Research workspace"); }} autoFocus/>
          <div className="pop-stats"><div><b>{papers.length}</b><span>papers</span></div><div><b>{totalPassages.toLocaleString()}</b><span>passages</span></div><div><b>{history.length}</b><span>analyses</span></div></div>
          <button className="pop-item" onClick={() => go("library")}><Icon name="library" size={16}/> Open paper library</button>
          <button className="pop-item" onClick={() => go("analysis")}><Icon name="scan" size={16}/> Start a gap analysis</button>
          <p className="pop-note">Your account has one private workspace. Everything you upload and analyze is saved here.</p>
        </div></>}</div>
      <div className="nav-label">RESEARCH SYSTEM</div>
      <nav className="nav-list" aria-label="Main navigation">
        <button className={`nav-item ${activeTab === "workspace" ? "active" : ""}`} onClick={() => setActiveTab("workspace")}><Icon name="grid"/><span>Overview</span><kbd>Alt 1</kbd></button>
        <button className={`nav-item ${activeTab === "library" ? "active" : ""}`} onClick={() => setActiveTab("library")}><Icon name="library"/><span>Paper library</span><span className="nav-count">{papers.length}</span></button>
        <button className={`nav-item ${activeTab === "analysis" ? "active" : ""}`} onClick={() => setActiveTab("analysis")}><Icon name="scan"/><span>Gap analysis</span></button><button className={`nav-item ${activeTab === "history" ? "active" : ""}`} onClick={() => setActiveTab("history")}><Icon name="clock"/><span>Analysis history</span><span className="nav-count">{history.length}</span></button>
      </nav>
      <div className="sidebar-bottom"><div className="profile"><div className="profile-avatar">{user.display_name.slice(0,2).toUpperCase()}</div><div><b>{user.display_name}</b><small>{user.email}</small></div></div></div>    
    </aside>

    <section className="main-area" id="top">
      <header className="topbar"><nav className="breadcrumb" aria-label="Breadcrumb"><button className="crumb-link" onClick={() => go("workspace")}>{wsName || "Workspace"}</button><span className="crumb-slash">/</span><b aria-current="page">{activeTab === "library" ? "Paper library" : activeTab === "analysis" ? "Gap analysis" : activeTab === "history" ? "Analysis history" : "Overview"}</b></nav><div className="top-actions"><div className={`api-pill ${healthState === "down" ? "down" : ""}`} title={healthState === "down" ? "Service not reachable" : "Signed in"}><span className="pulse-dot"/> {healthState === "down" ? "OFFLINE" : "SECURE SESSION"}</div><button className="help-button" onClick={() => openPanel("help")}><Icon name="help" size={14}/> Help center</button><div className="avatar-wrap"><button className="top-avatar" onClick={() => openPanel(panel === "avatar" ? null : "avatar")} aria-haspopup="menu" aria-expanded={panel === "avatar"} title="Account">{user.display_name.slice(0,1).toUpperCase()}</button>
        {panel === "avatar" && <><div className="popover-backdrop" onClick={() => setPanel(null)}/><div className="popover avatar-popover" role="menu"><div className="pop-user"><b>{user.display_name}</b><small>{user.email}</small></div><button className="pop-item" role="menuitem" onClick={() => openPanel("settings")}><Icon name="settings" size={16}/> System settings</button><button className="pop-item" role="menuitem" onClick={() => openPanel("help")}><Icon name="help" size={16}/> Help center</button><button className="pop-item" role="menuitem" onClick={() => openPanel("privacy")}><Icon name="shield" size={16}/> Data &amp; privacy</button><button className="pop-item danger" role="menuitem" onClick={() => { setPanel(null); logout(); }}><Icon name="logout" size={16}/> Sign out</button></div></>}</div></div></header>
      <div className={`content-wrap screen-${activeTab}`}>
        <section className="welcome-row"><div><div className="section-kicker"><span className="kicker-line"/> NEURAL RESEARCH LAB</div><h1>Mine the literature.<br/>Expose the <em>unknown.</em></h1><p className="welcome-copy">Evidence mapping. Semantic retrieval. Candidate research gaps — traceable, private, and built for deep discovery.</p></div><div className="hero-art" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orb-core"><Icon name="spark" size={31}/></div><span className="orbit-node node-one"/><span className="orbit-node node-two"/><span className="orbit-node node-three"/><span className="orbit-caption">EVIDENCE → INSIGHT</span></div></section>

        <section className="metric-grid" aria-label="Workspace statistics"><div className="metric-card"><div className="metric-top"><span>Indexed papers</span><span className="metric-icon violet"><Icon name="library" size={17}/></span></div><div className="metric-value">{papers.length.toString().padStart(2, "0")}<small> papers</small></div><div className="metric-foot"><span className="metric-dot violet-dot"/> Research library <span className="metric-tail">↗</span></div></div><div className="metric-card"><div className="metric-top"><span>Evidence passages</span><span className="metric-icon blue"><Icon name="file" size={17}/></span></div><div className="metric-value">{totalPassages.toLocaleString()}<small> chunks</small></div><div className="metric-foot"><span className="metric-dot blue-dot"/> Extracted from PDFs</div></div><div className="metric-card"><div className="metric-top"><span>Analysis window</span><span className="metric-icon green"><Icon name="clock" size={17}/></span></div><div className="metric-value">2025 <small>—</small> 2026</div><div className="metric-foot"><span className="metric-dot green-dot"/> Recent literature focus</div></div><div className="metric-card"><div className="metric-top"><span>Processing mode</span><span className="metric-icon amber"><Icon name="spark" size={17}/></span></div><div className="metric-value mode-value">{aiMode === "gemini" ? "Gemini AI" : "Local"}</div><div className="metric-foot"><span className="metric-dot green-dot"/> {aiMode === "gemini" ? "AI-written gap proposals" : "Template-based gap proposals"}</div></div></section>

        <section className="quick-launch" aria-label="Quick launch">
          <button onClick={() => setActiveTab("library")}><span className="launch-icon">01 / CORPUS</span><strong>Open paper library ↗</strong><span>Upload PDFs and build your evidence collection.</span></button>
          <button onClick={() => setActiveTab("analysis")}><span className="launch-icon">02 / DISCOVERY</span><strong>Start gap analysis ↗</strong><span>Ask a research question and inspect retrieved evidence.</span></button>
          <button onClick={() => setActiveTab("history")}><span className="launch-icon">03 / MEMORY</span><strong>View saved analyses ↗</strong><span>Return to previous research sessions at any time.</span></button>
        </section>

        <section className="work-grid">
          <article className="surface upload-surface" id="library"><div className="card-heading"><div className="step-icon"><Icon name="upload" size={19}/></div><div className="card-heading-copy"><div className="card-eyebrow">STEP 01 <span>·</span> BUILD YOUR CORPUS</div><h2>Paper library</h2></div><span className="count-chip">{papers.length} indexed</span></div><p className="card-description">Bring your source material together. We’ll extract text, split it into evidence passages and prepare it for retrieval.</p>
            <div className={`dropzone ${dragging ? "dragging" : ""}`} onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={onDrop} onClick={() => fileRef.current?.click()} role="button" tabIndex={0} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") fileRef.current?.click(); }}><input ref={fileRef} type="file" accept=".pdf,application/pdf" multiple onChange={onFileChange} hidden/><div className="upload-illustration"><div className="upload-page"><span/><span/><span/><b>PDF</b></div><div className="upload-arrow"><Icon name="upload" size={18}/></div></div><b className="drop-title">Drop your papers here</b><span className="drop-subtitle">or <u>browse files</u> from your computer</span><span className="file-rules">PDF documents <i/> Up to 25 MB each</span></div>
            {files.length > 0 && <div className="selected-files"><div className="selected-head"><b>{files.length} file{files.length > 1 ? "s" : ""} ready to upload</b><button onClick={() => setFiles([])}>Clear all</button></div>{files.map(f => <div className="selected-file" key={`${f.name}-${f.size}`}><span className="pdf-icon">PDF</span><span className="file-name">{f.name}<small>{(f.size / 1024 / 1024).toFixed(2)} MB</small></span><button aria-label={`Remove ${f.name}`} onClick={() => setFiles(old => old.filter(x => x !== f))}>×</button></div>)}</div>}
            <button className="primary-button upload-button" onClick={upload} disabled={busy}>{busyMode === "upload" ? <><span className="spinner"/> Processing papers…</> : <><Icon name="upload" size={16}/> Upload & index papers <Icon name="arrow" size={16}/></>}</button><div className="micro-note"><Icon name="check" size={13}/> The PDF file itself is not kept, only its extracted text.</div>
            <div className="library-divider"><span>YOUR LIBRARY</span><span>{papers.length} DOCUMENTS</span></div><div className="paper-list">{papers.map(p => <div className="paper-row" key={p.id}><span className="paper-file-icon"><Icon name="file" size={18}/></span><span className="paper-meta"><b title={p.title}>{p.title || p.filename}</b><small>{p.filename} · {p.chunk_count} passages</small></span><span className="paper-year">{p.published_year || "—"}</span></div>)}{!papers.length && <div className="empty-library"><div className="empty-icon"><Icon name="library" size={20}/></div><b>Your library is waiting</b><span>Uploaded papers will appear here, ready to explore.</span></div>}</div>
          </article>

          <article className="surface analysis-surface" id="analysis"><div className="card-heading"><div className="step-icon step-icon-violet"><Icon name="scan" size={19}/></div><div className="card-heading-copy"><div className="card-eyebrow">STEP 02 <span>·</span> EXPLORE THE UNKNOWN</div><h2>Research gap analysis</h2></div><span className="beta-chip">AI ASSISTED</span></div><p className="card-description">Define the question you care about. Retrieve relevant passages and surface candidate gaps for expert review.</p>
            <div className="field-label-row"><label htmlFor="topic">YOUR RESEARCH TOPIC</label><span>Be specific for better retrieval</span></div><textarea id="topic" value={topic} onChange={e => setTopic(e.target.value)} placeholder="e.g. What limitations remain in retrieval-augmented generation for scientific literature review?" className="topic-input"/><div className="topic-suggestions"><span>Try a topic</span><button onClick={() => setTopic("Limitations of retrieval-augmented generation for scientific literature review")}>RAG for literature review</button><button onClick={() => setTopic("Multimodal reasoning for scientific document understanding")}>Multimodal research</button></div>
            <div className="mode-switch" role="group" aria-label="Synthesis mode"><span className="setting-label">SYNTHESIS MODE</span><div className="mode-options"><button type="button" className={aiMode === "local" ? "active" : ""} aria-pressed={aiMode === "local"} onClick={() => setAiMode("local")}>Local<small>basic templates, nothing sent to Google</small></button><button type="button" className={aiMode === "gemini" ? "active" : ""} aria-pressed={aiMode === "gemini"} disabled={!health?.gemini_available} onClick={() => setAiMode("gemini")}>Gemini<small>{health?.gemini_available ? "AI reasoning, sends passages to Google" : "not configured on server"}</small></button></div>{aiMode === "gemini" && <p className="mode-note">Gemini mode sends your question and the retrieved passages from your papers to Google. Avoid it for confidential material.</p>}</div>
            <button className="primary-button analysis-button" onClick={analyze} disabled={busy}>{busyMode === "analysis" ? <><span className="spinner"/> Analyzing literature…</> : <><Icon name="spark" size={17}/> Discover candidate gaps <Icon name="arrow" size={16}/></>}</button><div className="analysis-foot"><span><Icon name="shield" size={14}/> Evidence-linked results</span><span><Icon name="clock" size={14}/> Usually under a minute*</span></div><p className="foot-disclaimer">*Actual time depends on corpus size and model availability. All candidate gaps require human verification.</p>
          </article>
        </section>

        {message && <div className={`toast ${messageError ? "toast-error" : ""}`} role="status"><span className="toast-icon"><Icon name={messageError ? "clock" : "check"} size={17}/></span><span>{message}</span><button onClick={() => setMessage("")} aria-label="Dismiss notification">×</button></div>}

        {analysis && <section className="results-section"><div className="results-header"><div><div className="card-eyebrow">ANALYSIS COMPLETE <span>·</span> {analysis.provider || "LOCAL MODE"}</div><h2>Candidate research gaps<span className="results-count">{analysis.candidate_gaps.length}</span></h2><p>Potential directions inferred from retrieved passages. Inspect the evidence before treating any gap as novel.</p></div><div className="export-actions"><button className="secondary-button" onClick={exportMarkdown}><Icon name="file" size={15}/> Download Markdown</button><button className="secondary-button" onClick={exportCsv}><Icon name="file" size={15}/> Export evidence CSV</button><button className="secondary-button" onClick={() => window.print()}><Icon name="file" size={15}/> Print / Save PDF</button></div></div>
          {!analysis.candidate_gaps.length && <div className="empty-library"><b>No candidate gaps returned</b><span>Try a more focused topic or add more relevant papers to your library.</span></div>}
          {analysis.candidate_gaps.map((g, i) => <article className="gap-card" key={`${g.title}-${i}`}><div className="gap-card-top"><span className="gap-number">0{i + 1}</span><span className="review-chip"><span/> HUMAN REVIEW REQUIRED</span><span className="evidence-count"><Icon name="file" size={13}/> {g.evidence?.length || 0} sources</span></div><h3>{g.title}</h3><p className="gap-rationale">{g.rationale}</p><div className="gap-insights"><div><span className="insight-label">RESEARCH QUESTION</span><p>{g.research_question}</p></div><div><span className="insight-label">SUGGESTED METHOD</span><p>{g.suggested_method}</p></div></div><div className="evidence-heading"><span>SUPPORTING EVIDENCE</span><span>TRACEABLE PASSAGES</span></div>{g.evidence?.length ? g.evidence.map(e => <details className="evidence-item" key={e.chunk_id}><summary><span className="evidence-doc"><Icon name="file" size={15}/></span><span className="evidence-title">{e.title || e.filename}<small>{e.filename} · Page {e.page_number}</small></span><span className="evidence-expand">+</span></summary><p>{e.content}</p><code>{e.chunk_id}</code></details>) : <p className="no-evidence">No supporting passages were attached to this candidate. Verify independently.</p>}</article>)}
          <div className="integrity-note"><div className="integrity-symbol"><Icon name="spark" size={18}/></div><div><b>Research integrity comes first</b><p>{analysis.disclaimer || "These are candidate research directions, not proof of novelty."}</p>{analysis.limitations?.length > 0 && <ul>{analysis.limitations.map(x => <li key={x}>{x}</li>)}</ul>}</div></div>
        </section>}
        <section className="history-section" id="history"><div className="history-head"><div><div className="card-eyebrow">PERSISTENT MEMORY · YOUR ACCOUNT</div><h2>Analysis history <span>{history.length.toString().padStart(2,"0")}</span></h2><p>Reopen previous runs, even days later. Results are saved to your account.</p></div><button className="secondary-button" onClick={() => void load()}><Icon name="clock" size={15}/> Refresh history</button></div>{history.length ? history.map(item => <button className="history-row" key={item.id} onClick={() => { setAnalysis(item.result); setTopic(item.topic); setActiveTab("history"); window.scrollTo({top:0,behavior:"smooth"}); }}><span className="history-mark"><Icon name="scan" size={17}/></span><span className="history-info"><b>{item.topic}</b><small>{new Date(item.created_at).toLocaleString()} · {item.result.candidate_gaps?.length || 0} candidate gaps</small></span><span className="history-open">REOPEN ↗</span></button>) : <div className="history-empty"><Icon name="clock" size={22}/><b>No saved analyses yet</b><span>Run your first analysis and it will appear here automatically.</span></div>}</section>
        <footer className="app-footer"><span>RESEARCHGAP.AI <i/> MADE FOR DEEPER DISCOVERY</span><span><span className="footer-live"/> SYSTEM READY <span className="footer-version">v0.1.0</span></span></footer>
      </div>
    </section>
    {panel === "settings" && settingsModal}{panel === "help" && helpModal}{panel === "privacy" && privacyModal}
  </main>;
}
