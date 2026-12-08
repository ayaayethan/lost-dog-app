import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowUpRight, ArrowRight, Check, Clock3, Eye, Heart, LockKeyhole, PawPrint, Download, ChevronLeft, ChevronDown, LogOut, ScanEye, ShieldCheck, RefreshCw, Trash2, X } from 'lucide-react';
import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-500.css';
import '@fontsource/dm-sans/latin-600.css';
import '@fontsource/manrope/latin-500.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-800.css';
import './styles.css';
import { traitCategories } from '../shared/trait-categories.js';

async function api(url, body) {
  const response = await fetch(`/api${url}`, { credentials: 'same-origin', ...(body !== undefined ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  const data = await response.json();
  if (!response.ok) { const error = new Error(data.error || 'Unable to connect. Please try again.'); error.status = response.status; throw error; }
  return data;
}
function App() {
  const [admin, setAdmin] = useState(window.location.pathname.startsWith('/admin'));
  const [landingVisit, setLandingVisit] = useState(0);
  const [studyStarted, setStudyStarted] = useState(false);
  const [exitOpen, setExitOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState('');
  function requestHome() {
    if (studyStarted) { setResetError(''); setExitOpen(true); }
    else navigate(false);
  }
  async function confirmExit() {
    setResetting(true); setResetError('');
    try {
      await api('/session/reset', {});
      setExitOpen(false); setStudyStarted(false); navigate(false);
    } catch (error) { setResetError(error.message); }
    finally { setResetting(false); }
  }
  useEffect(() => { const onPop = () => setAdmin(window.location.pathname.startsWith('/admin')); window.addEventListener('popstate', onPop); return () => window.removeEventListener('popstate', onPop); }, []);
  function navigate(value) { window.history.pushState({}, '', value ? '/admin' : '/'); setAdmin(value); if (!value) setLandingVisit(visit => visit + 1); }
  return <div className="app"><header className="site-header"><a href="/" onClick={e => { e.preventDefault(); requestHome(); }} className="brand"><span className="brand-icon"><PawPrint size={22}/></span>good look<span className="brand-dot">.</span></a><span className="header-label">A STUDY IN OBSERVATION</span><button className="text-button admin-link" onClick={() => admin ? requestHome() : navigate(true)}>{admin ? <><ChevronLeft size={15}/> Back to study</> : <>Research dashboard <ArrowUpRight size={15}/></>}</button></header>{admin ? <Admin/> : <Study key={landingVisit} initialLanding={landingVisit > 0} onExit={requestHome} onStageChange={setStudyStarted}/>}<footer className="footer"><span><PawPrint size={14}/> A little attention makes a difference.</span><span>Lost dog recall study <span className="footer-dot">·</span> CST462S</span></footer>{exitOpen && <ExitStudyModal onCancel={() => setExitOpen(false)} onConfirm={confirmExit} busy={resetting} error={resetError}/>}</div>;
}
function ConfirmationModal({ id, eyebrow, title, description, onCancel, onConfirm, busy, error, cancelLabel, confirmLabel, busyLabel, danger = false }) {
  const dialog = useRef(null);
  const cancel = useRef(null);
  useEffect(() => {
    const previousFocus = document.activeElement;
    dialog.current.showModal();
    cancel.current.focus();
    return () => previousFocus?.focus();
  }, []);
  return <dialog ref={dialog} className="exit-dialog" aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`} onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
    <div className="eyebrow">{eyebrow}</div>
    <h2 id={`${id}-title`}>{title}</h2>
    <p id={`${id}-description`}>{description}</p>
    {error && <p className="error-message" role="alert">{error}</p>}
    <div className="exit-dialog-actions"><button ref={cancel} className="button secondary" onClick={onCancel} disabled={busy}>{cancelLabel}</button><button className={`button ${danger ? 'danger' : 'primary'}`} onClick={onConfirm} disabled={busy}>{busy ? busyLabel : confirmLabel}</button></div>
  </dialog>;
}
function ExitStudyModal(props) {
  return <ConfirmationModal {...props} id="exit" eyebrow="LEAVE THE STUDY" title="Start fresh next time?" description="Going back to the landing page will reset your study. When you start again, you'll begin at dog 1 with a new set of three photos. Any text you haven't submitted will be lost. Responses you've already submitted will stay saved for the study team." cancelLabel="Keep studying" confirmLabel="Reset and go back" busyLabel="Resetting…"/>;
}
const instructionsPreferenceKey = 'good-look:hide-study-instructions:v1';
function StudyInstructionsModal({ onCancel, onBegin }) {
  const dialog = useRef(null);
  const cancel = useRef(null);
  const [dontShowAgain, setDontShowAgain] = useState(false);
  useEffect(() => {
    const previousFocus = document.activeElement;
    dialog.current.showModal();
    cancel.current.focus();
    return () => previousFocus?.focus();
  }, []);
  return <dialog ref={dialog} className="exit-dialog instructions-dialog" aria-labelledby="instructions-title" aria-describedby="instructions-description" onCancel={event => { event.preventDefault(); onCancel(); }}>
    <div className="eyebrow">A QUICK GUIDE</div>
    <h2 id="instructions-title">Before you begin</h2>
    <p id="instructions-description">You'll see three different dogs, one at a time. The study takes about two minutes. Here's what to expect:</p>
    <ol className="instructions-steps">
      <li><strong>Look for five seconds.</strong><p>Each photo appears briefly, then disappears automatically. Wait until you're ready before starting.</p></li>
      <li><strong>Describe what you remember.</strong><p>Once the photo is hidden, a text box appears. Describe the dog in your own words to the best of your ability. There are no right or wrong answers.</p></li>
      <li><strong>Continue until you've seen three dogs.</strong><p>Click Next dog to save each description and move on. Click Finish study after the third dog to save your final response.</p></li>
    </ol>
    <p className="instructions-note">Your descriptions are saved anonymously for the study team. Please don't include personal information.</p>
    <label className="instructions-preference"><input type="checkbox" checked={dontShowAgain} onChange={event => setDontShowAgain(event.target.checked)}/><span>Don't show again<span className="preference-detail">Remember this choice in this browser.</span></span></label>
    <div className="exit-dialog-actions"><button ref={cancel} className="button secondary" onClick={onCancel}>Cancel</button><button className="button primary" onClick={() => onBegin(dontShowAgain)}>Begin study <ArrowRight size={16}/></button></div>
  </dialog>;
}
function Study({ initialLanding = false, onExit, onStageChange }) {
  const [state, setState] = useState(initialLanding ? { stage: 'welcome' } : null);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [seconds, setSeconds] = useState(5);
  const [instructionsOpen, setInstructionsOpen] = useState(false);
  useEffect(() => { if (state) onStageChange(state.stage === 'viewing' || state.stage === 'describing'); }, [state?.stage, onStageChange]);
  const timer = useRef(null);
  const mounted = useRef(true);
  const load = async () => { try { setError(''); setState(await api('/session')); } catch (e) { setError(e.message); } };
  useEffect(() => {
    if (!initialLanding) load();
    return () => { mounted.current = false; clearInterval(timer.current); };
  }, []);
  useEffect(() => { setLoaded(false); setSeconds(5); clearInterval(timer.current); }, [state?.round, state?.stage === 'complete']);
  function requestStart() {
    let skipInstructions = false;
    try { skipInstructions = localStorage.getItem(instructionsPreferenceKey) === 'true'; }
    catch { /* The study also works if browser storage is unavailable. */ }
    if (skipInstructions) start();
    else setInstructionsOpen(true);
  }
  function beginAfterInstructions(dontShowAgain) {
    if (dontShowAgain) {
      try { localStorage.setItem(instructionsPreferenceKey, 'true'); }
      catch { /* A blocked preference must not prevent participation. */ }
    }
    setInstructionsOpen(false);
    start();
  }
  async function start() { setBusy(true); setError(''); try { setState(await api('/session', {})); } catch(e) { setError(e.message); } finally { setBusy(false); } }
  async function photoLoaded() {
    if (loaded || timer.current) return;
    setLoaded(true); setError('');
    try {
      const current = await api('/view', { round: state.round });
      if (!mounted.current) return;
      if (current.stage !== 'viewing') { setState(current); return; }
      let remaining = current.remaining;
      let last = performance.now();
      setSeconds(Math.ceil(remaining / 1000));
      timer.current = setInterval(() => {
        const tick = performance.now();
        if (!document.hidden) remaining -= tick - last;
        last = tick;
        setSeconds(Math.max(0, Math.ceil(remaining / 1000)));
        if (remaining <= 0) { clearInterval(timer.current); timer.current = null; setState(s => ({ ...s, stage: 'describing' })); }
      }, 50);
    } catch(e) { setError(e.message); setLoaded(false); }
  }
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { const next = await api('/responses', { round: state.round, description }); setState(next); setDescription(''); } catch(e) { setError(e.message); } finally { setBusy(false); }
  }
  if (!state) return <main className="loading">{error ? <><p role="alert">{error}</p><button className="button" onClick={load}>Try again</button></> : 'Getting things ready…'}</main>;
  const welcome = state.stage === 'welcome';
  const complete = state.stage === 'complete';
  return <main className={`study-main ${welcome ? 'welcome' : 'active-study'}`}>
    {welcome ? <>
      <section className="intro"><div className="eyebrow"><span className="status-dot"/> THE DOG RECALL STUDY</div><h1>A good look.<br/>A lasting <span>impression.</span></h1><p className="intro-copy">When a dog goes missing, the details we remember matter. Help us understand what catches your eye—and what stays with you.</p><div className="intro-actions"><button className="button primary" onClick={requestStart} disabled={busy}>{busy ? 'Getting ready…' : 'Start the study'}<ArrowRight size={18}/></button><span className="duration"><Clock3 size={16}/> About 2 minutes</span></div><div className="privacy-note"><ShieldCheck size={15}/> Anonymous participation. No personal details needed.<br/><span>Your descriptions are saved for the study team to review.</span></div></section>
      <section className="hero-art" aria-label="A simple illustration of a dog, with the note Every detail tells a story"><div className="art-grid"/><div className="art-corner top-left"/><div className="art-corner bottom-right"/><div className="art-tag"><span className="status-dot"/> A FAMILIAR FACE. A FRESH PERSPECTIVE.</div><DogIllustration/><div className="art-note">Every detail<br/><span>tells a story.</span><svg viewBox="0 0 80 55" aria-hidden="true"><path d="M3 5 Q60 0 60 40 M48 31 L61 43 L72 29"/></svg></div><div className="art-caption"><span>SUBJECT NO. 001</span><span><Eye size={14}/> Look a little closer</span></div></section>
      <section className="how-it-works"><div className="how-heading"><span className="eyebrow">SMALL STUDY. MEANINGFUL DETAILS.</span><h2>Three dogs. Your perspective.</h2></div><div className="steps"><Step number="01" icon={<Eye/>} title="Take a good look" text="A random dog photo appears for 5 seconds. Take in what you can."/><Step number="02" icon={<ScanEye/>} title="Tell us what you remember" text="The photo disappears. Describe the dog in your own words."/><Step number="03" icon={<Heart/>} title="Do it two more times" text="Meet three different dogs, then you're all done. Every detail helps."/></div></section>
    </> : complete ? <section className="completion"><div className="success-icon"><Check size={34}/></div><div className="eyebrow">THREE DOGS. ONE HELPFUL PERSPECTIVE.</div><h1>That's a <span>good look.</span></h1><p>Thank you for sharing what you remembered.<br/>All three descriptions have been saved for the study team.</p><div className="completion-checks">{[1,2,3].map(i => <span key={i}><Check size={15}/> Dog {i}</span>)}</div><button className="button secondary" onClick={requestStart} disabled={busy}>Take the study again <RefreshCw size={16}/></button></section> : <>
      <button className="text-button study-exit" onClick={onExit} disabled={busy}><ChevronLeft size={15}/> Back to landing page</button>
      <div className="study-topline"><span className="eyebrow">YOUR PERSPECTIVE MATTERS</span><span className="round-label">DOG <b>{String(state.round).padStart(2,'0')}</b> / 03</span></div><div className="progress-track">{[1,2,3].map(i => <div key={i} className={i <= state.round ? 'filled' : ''}/>)}</div>
      <section className="trial-heading"><h1>{state.stage === 'viewing' ? <>Take a <span>good look.</span></> : <>What do you <span>remember?</span></>}</h1><p>{state.stage === 'viewing' ? 'You have five seconds. Let the details sink in.' : 'The photo is hidden. Describe the dog you just saw in your own words.'}</p></section>
      {state.stage === 'viewing' ? <div className="viewing-card"><div className="photo-frame"><img key={state.photo.id} src={state.photo.url} onLoad={photoLoaded} onError={() => setError('The photo could not load. Check your connection and reload to try again.')} alt="Dog to observe for this round"/>{!loaded && <div className="image-loading">Loading your photo…</div>}</div><div className="photo-bar"><span><span className="status-dot"/> OBSERVE & REMEMBER</span><span className="countdown"><Clock3 size={18}/>{loaded ? `${seconds}s remaining` : 'Preparing…'}</span></div><div className="timer-track"><div style={{ width: `${seconds / 5 * 100}%` }}/></div></div> : <form className="description-card" onSubmit={submit}><div className="hidden-photo"><Eye size={22}/><span>Just your memory now.</span></div><label htmlFor="description">Your description <span>Dog {state.round} of 3</span></label><textarea id="description" autoFocus value={description} onChange={e => setDescription(e.target.value)} maxLength={3000} required placeholder="I remember…" rows={6}/><div className="input-help"><span>There are no right or wrong answers.</span><span>{description.length.toLocaleString()} / 3,000</span></div><div className="form-bottom"><span><LockKeyhole size={14}/> Saved anonymously</span><button className="button primary" disabled={busy || !description.trim()}>{busy ? 'Saving…' : state.round === 3 ? 'Finish study' : 'Next dog'}<ArrowRight size={17}/></button></div></form>}
      <p className="study-footnote">{state.stage === 'viewing' ? 'The photo will disappear automatically. The timer pauses when you leave this tab.' : 'Your response is saved when you continue.'}</p>
    </>}
    {error && <div className="error-message" role="alert">{error}{state.stage === 'viewing' && !loaded && <button className="text-button" onClick={photoLoaded}>Retry timer</button>}</div>}
    {instructionsOpen && <StudyInstructionsModal onCancel={() => setInstructionsOpen(false)} onBegin={beginAfterInstructions}/>}
  </main>;
}
function Step({number, icon, title, text}) { return <article className="step"><div className="step-top"><span>{number}</span>{icon}</div><h3>{title}</h3><p>{text}</p></article>; }
function DogIllustration() { return <svg className="dog-illustration" viewBox="0 0 440 420" role="img" aria-label="Illustrated golden dog"><ellipse cx="224" cy="373" rx="120" ry="16" fill="#c9cabc" opacity=".55"/><path d="M131 367 Q112 272 154 234 L278 234 Q325 280 308 367Z" fill="#c79255"/><path d="M178 260 Q211 287 257 260 L271 367 L166 367Z" fill="#f2ddba"/><path d="M137 132 Q93 107 78 155 Q66 211 98 247 Q127 252 153 191Z" fill="#aa713e"/><path d="M295 131 Q341 106 356 157 Q369 214 337 245 Q306 250 280 191Z" fill="#aa713e"/><path d="M132 128 Q151 71 216 72 Q281 71 303 132 L297 214 Q290 275 219 286 Q146 278 133 218Z" fill="#d6a366"/><path d="M151 123 Q179 90 207 100" fill="none" stroke="#e6be88" strokeWidth="12" strokeLinecap="round"/><path d="M138 158 Q128 209 152 236" fill="none" stroke="#e2b77f" strokeWidth="10" strokeLinecap="round"/><path d="M175 192 Q211 168 255 193 Q284 213 260 246 Q217 272 172 246 Q144 219 175 192Z" fill="#f4dfbd"/><ellipse cx="169" cy="170" rx="9" ry="11" fill="#3e352b"/><ellipse cx="264" cy="170" rx="9" ry="11" fill="#3e352b"/><circle cx="172" cy="166" r="3" fill="#fff8ed"/><circle cx="267" cy="166" r="3" fill="#fff8ed"/><path d="M201 207 Q217 199 233 207 Q233 222 217 226 Q201 222 201 207Z" fill="#45392f"/><path d="M217 226 L217 237 M197 236 Q217 251 237 236" fill="none" stroke="#6c4b32" strokeWidth="3" strokeLinecap="round"/><path d="M205 245 Q217 251 230 245 Q232 270 218 273 Q204 270 205 245Z" fill="#cc7a67"/><path d="M150 271 Q215 300 283 271 L280 288 Q217 318 152 288Z" fill="#596d5a"/><circle cx="219" cy="304" r="15" fill="#e7b554"/><path d="M219 297 L219 310 M213 303 L225 303" stroke="#fff3cd" strokeWidth="2"/><path d="M144 316 L148 367 M289 316 L285 367" stroke="#a77543" strokeWidth="3" strokeLinecap="round"/><path d="M125 367 Q145 351 167 367 M268 367 Q289 351 310 367" fill="#d6a366"/><path d="M329 98 L342 78 M347 112 L369 104 M120 83 L110 65" stroke="#f8f5ea" strokeWidth="4" strokeLinecap="round"/></svg>; }

function Admin() {
  const [data, setData] = useState(null);
  const [authenticated, setAuthenticated] = useState(null);
  const [password, setPassword] = useState('');
  const [filter, setFilter] = useState('');
  const [tab, setTab] = useState('overview');
  const [category, setCategory] = useState('All traits');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedResponse, setSelectedResponse] = useState(null);
  const requestId = useRef(0);
  async function refresh(photo = filter) {
    const id = ++requestId.current;
    setBusy(true); setError('');
    try { const result = await api(`/admin/results${photo ? `?photo=${encodeURIComponent(photo)}` : ''}`); if (id === requestId.current) { setData(result); setAuthenticated(true); } }
    catch(e) { if (id === requestId.current) { if(e.status === 401) { setAuthenticated(false); setSelectedResponse(null); } else setError(e.message); } }
    finally { if (id === requestId.current) setBusy(false); }
  }
  useEffect(() => { refresh(filter); }, [filter]);
  async function login(e) { e.preventDefault(); setBusy(true); setError(''); try { await api('/admin/login', { password }); setPassword(''); await refresh(); } catch(e) { setError(e.message); } finally { setBusy(false); } }
  async function logout() { try { await api('/admin/logout', {}); setAuthenticated(false); setData(null); setSelectedResponse(null); } catch(e) { setError(e.message); } }
  async function clearResponses() {
    setClearing(true); setClearError(''); setNotice('');
    try {
      const result = await api('/admin/responses/clear', { confirmation: 'clear-all-responses' });
      // Ignore pre-deletion requests that could otherwise restore stale results.
      requestId.current++;
      setData(current => ({ ...current, responses: [], summary: [], categoryBreakdown: (current.categoryBreakdown || []).map(row => ({ ...row, responseCount: 0, responsePercentage: 0 })), filteredCount: 0, totals: { responses: 0, participants: 0, completed: 0 } }));
      setClearOpen(false);
      setSelectedResponse(null);
      setNotice(`Cleared ${result.deletedResponses} ${result.deletedResponses === 1 ? 'response' : 'responses'} across all dogs.`);
      await refresh();
    } catch (error) {
      if (error.status === 401) { setClearOpen(false); setAuthenticated(false); setData(null); setSelectedResponse(null); }
      else setClearError(error.message);
    } finally { setClearing(false); }
  }
  function exportCSV() {
    const safe = value => { let s = String(value); if (/^[=+\-@\t\r\n]/.test(s.trimStart())) s = `'${s}`; return `"${s.replaceAll('"', '""')}"`; };
    const rows = [['Participant ID', 'Photo', 'Round', 'Description', 'Submitted at'], ...data.responses.map(r => [r.participantId, r.photoId, r.round, r.description, new Date(r.submittedAt).toISOString()])];
    const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map(r => r.map(safe).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8;' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `good-look-responses-${new Date().toISOString().slice(0,10)}.csv`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  if (!authenticated) return <main className="login-main"><div className="login-card"><span className="login-icon"><LockKeyhole size={24}/></span><div className="eyebrow">FOR THE STUDY TEAM</div><h1>A closer <span>look.</span></h1><p>Sign in to explore the details people remember.</p>{authenticated === null && !error ? <p>Checking your session…</p> : <form onSubmit={login}><label htmlFor="password">Admin password</label><input id="password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)}/><button className="button primary" disabled={busy}> {busy ? 'Signing in…' : 'Open dashboard'}<ArrowRight size={17}/></button></form>}{error && <p role="alert" className="error-message">{error}<button className="text-button" onClick={() => refresh()}>Retry connection</button></p>}<span className="login-note">Protected access · Anonymous responses</span></div></main>;
  const traits = data?.summary.filter(t => category === 'All traits' || t.category === category) || [];
  const categories = ['All traits', ...traitCategories];
  return <main className="admin-main"><div className="dashboard-heading"><div><div className="eyebrow"><span className="status-dot"/> RESEARCH DASHBOARD</div><h1>The details that <span>stay.</span></h1><p>Explore the observations behind every good look.</p></div><div className="dashboard-actions"><button className="button danger-outline small" disabled={busy || clearing || !data?.totals.responses} onClick={() => { setClearError(''); setNotice(''); setClearOpen(true); }}><Trash2 size={16}/>Clear all responses</button><button className="button secondary small" disabled={busy || !data?.responses.length} onClick={exportCSV}><Download size={16}/>Export CSV</button><button className="icon-button" aria-label="Sign out" onClick={logout}><LogOut size={18}/></button></div></div>
    {error && <p role="alert" className="error-message">{error}</p>}
    {notice && <p role="status" className="success-message">{notice}</p>}
    <div className="stat-grid"><Stat label="TOTAL DESCRIPTIONS" value={data?.totals.responses ?? '—'} note="A perspective on each photo" icon={<Eye size={20}/>}/><Stat label="PARTICIPANTS" value={data?.totals.participants ?? '—'} note="People who shared a description" icon={<Heart size={20}/>}/><Stat label="COMPLETED STUDIES" value={data?.totals.completed ?? '—'} note="All three dogs described" icon={<Check size={20}/>}/></div>
    {data && <CategoryBreakdown breakdown={data.categoryBreakdown || []} totals={data.totals}/>}
    <div className="dashboard-toolbar"><div className="tabs"><button className={tab === 'overview' ? 'selected' : ''} onClick={() => setTab('overview')}>Trait overview</button><button className={tab === 'responses' ? 'selected' : ''} onClick={() => setTab('responses')}>All responses <span>{data?.filteredCount || 0}</span></button></div><div className="filters"><label htmlFor="photo-filter">Photo</label><select id="photo-filter" value={filter} onChange={e => setFilter(e.target.value)}>{[<option key="all" value="">All dogs</option>, ...(data?.photos || []).map(p => <option key={p.id} value={p.id}>{p.label}</option>)]}</select><button className="icon-button" onClick={() => refresh()} disabled={busy} aria-label="Refresh results"><RefreshCw size={16}/></button></div></div>
    {tab === 'overview' ? <section className="summary-panel"><div className="panel-heading"><div><h2>What people remember</h2><p>Most-mentioned traits across {data?.filteredCount || 0} descriptions{filter ? ' of this dog' : ''}.</p></div><span className="pill">KEYWORD SUMMARY</span></div><div className="category-filters">{categories.map(c => <button key={c} onClick={() => setCategory(c)} className={category === c ? 'active' : ''}>{c}</button>)}</div>{traits.length ? <ul className="trait-list">{traits.map((trait, i) => <li key={`${trait.category}-${trait.label}`}><div className="trait-main"><span className="trait-rank">{String(i+1).padStart(2,'0')}</span><div><strong>{trait.label}</strong><span>{trait.category}</span></div></div><div className="trait-meter"><div style={{ width: `${trait.percentage}%` }}/></div><div className="trait-count"><strong>{trait.percentage}%</strong><span>{trait.count} out of {data.filteredCount} {data.filteredCount === 1 ? 'description' : 'descriptions'}</span></div></li>)}</ul> : <Empty icon={<ScanEye size={30}/>} title={data?.filteredCount ? 'No matching traits yet' : 'A fresh set of eyes starts here'} text={data?.filteredCount ? 'No keywords in this category were recognized. Read the original descriptions in All responses.' : 'Once participants describe a dog, their most-mentioned traits will appear here.'}/>}
    <div className="summary-note"><ShieldCheck size={17}/><p>Percentages show the share of filtered descriptions mentioning each trait. A description can include several traits, so percentages may exceed 100% when added. Keyword matching groups common terms; it can miss context or synonyms. These are participant impressions, not verified traits. Review original responses before drawing conclusions.</p></div></section> : <section className="responses-panel"><div className="panel-heading"><div><h2>In their own words</h2><p>Original descriptions, exactly as participants submitted them.</p></div></div>{data?.responses.length ? <div className="response-list">{data.responses.map(r => <article className="response-row" key={`${r.participantId}-${r.round}`}><button className="response-photo-button" aria-label={`View ${data.photos.find(p => p.id === r.photoId)?.label || 'dog'} photo and description from participant ${r.participantId.slice(0,8)}, round ${r.round}`} aria-haspopup="dialog" onClick={() => setSelectedResponse(r)}><img src={data.photos.find(p => p.id === r.photoId)?.url} alt={data.photos.find(p => p.id === r.photoId)?.label}/><span>View</span></button><div><div className="response-meta"><strong>{data.photos.find(p => p.id === r.photoId)?.label}</strong><span>Participant {r.participantId.slice(0,8)} · Round {r.round}</span><time dateTime={new Date(r.submittedAt).toISOString()}>{new Date(r.submittedAt).toLocaleString()}</time></div><p>{r.description}</p></div></article>)}</div> : <Empty icon={<Eye size={30}/>} title="No descriptions yet" text="Responses will appear here as people take the study."/>}</section>}
    {selectedResponse && <ResponsePhotoModal response={selectedResponse} photo={data.photos.find(photo => photo.id === selectedResponse.photoId)} onClose={() => setSelectedResponse(null)}/>}
    {clearOpen && <ConfirmationModal id="clear-responses" eyebrow="PERMANENT ACTION" title="Clear all responses?" description="This permanently deletes every submitted description for all dogs, including responses from unfinished studies, regardless of your current photo filter. Participant study sessions will also reset. Export a CSV first if you need a copy. This cannot be undone." cancelLabel="Cancel" confirmLabel="Yes, clear all responses" busyLabel="Clearing…" danger onCancel={() => setClearOpen(false)} onConfirm={clearResponses} busy={clearing} error={clearError}/>}
  </main>;
}
function ResponsePhotoModal({ response, photo, onClose }) {
  const dialog = useRef(null);
  const close = useRef(null);
  useEffect(() => {
    const previousFocus = document.activeElement;
    dialog.current.showModal();
    close.current.focus();
    return () => previousFocus?.focus();
  }, []);
  return <dialog ref={dialog} className="response-dialog" aria-labelledby="response-photo-title" onCancel={event => { event.preventDefault(); onClose(); }}>
    <header className="response-dialog-header"><div><div className="eyebrow">IN THEIR OWN WORDS</div><h2 id="response-photo-title">{photo?.label || 'Dog photo'} · Response</h2></div><button ref={close} className="icon-button" aria-label="Close photo and description" onClick={onClose}><X size={20}/></button></header>
    <div className="response-dialog-content">
      <div className="response-dialog-image"><img src={photo?.url} alt={`${photo?.label || 'Dog'} full photo`}/></div>
      <section className="response-dialog-text" aria-label="Participant response"><h3>Participant description</h3><p className="response-dialog-description">{response.description}</p><div className="response-dialog-meta"><span>Participant {response.participantId.slice(0,8)}</span><span>Round {response.round} of 3</span><time dateTime={new Date(response.submittedAt).toISOString()}>{new Date(response.submittedAt).toLocaleString()}</time></div></section>
    </div>
  </dialog>;
}
function CategoryBreakdown({ breakdown, totals }) {
  return <section className="category-summary" aria-labelledby="category-summary-title">
    <div className="panel-heading"><div><h2 id="category-summary-title">Which characteristics do people use?</h2><p>Based on {totals.responses} submitted {totals.responses === 1 ? 'description' : 'descriptions'} across all dogs.</p></div><span className="pill">ALL DOGS</span></div>
    {!totals.responses && <p className="category-empty">Category percentages will appear as people submit descriptions.</p>}
    <ul className="category-breakdown-list">{breakdown.map(row => <li key={row.category} data-category={row.category}>
      <div className="category-breakdown-label"><strong>{row.category}</strong></div>
      <div className="category-breakdown-bar" aria-hidden="true"><div style={{ width: `${row.responsePercentage}%` }}/></div>
      <div className="category-breakdown-value"><strong>{row.responsePercentage}%</strong><span>{row.responseCount} out of {totals.responses} {totals.responses === 1 ? 'description' : 'descriptions'}</span></div>
    </li>)}</ul>
    <details className="category-explanation">
      <summary><span><ScanEye size={17}/> How are these percentages counted?</span><ChevronDown size={16} className="explanation-chevron"/></summary>
      <div className="summary-note"><div className="category-counting-note">
      <p><strong>Descriptions:</strong> “A black, white, and brown dog” counts as one description mentioning Color, even though it names three colors.</p>
      <p><strong>Example:</strong> If 2 out of 10 descriptions mention a breed, Breed shows 20%. Each submitted description counts separately, including descriptions written by the same person.</p>
      <p><strong>Several categories can apply:</strong> “A small, black Labrador” counts toward Size, Color, and Breed. This is why the category percentages can add up to more than 100%.</p>
      <p>Percentages use all submitted descriptions as their total, including descriptions with no recognized traits. Results use keyword matching across all dogs; the filters below do not change these totals.</p>
      </div></div>
    </details>
  </section>;
}
function Stat({label,value,note,icon}) { return <section className="stat-card"><div><span>{label}</span>{icon}</div><strong>{value}</strong><p>{note}</p></section>; }
function Empty({icon,title,text}) { return <div className="empty-state">{icon}<h3>{title}</h3><p>{text}</p></div>; }
createRoot(document.getElementById('root')).render(<App/>);
