'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronRight, RotateCcw, Search, Target } from 'lucide-react';
import { allQuestions } from '../../lib/data';
import { getCurrentUserId } from '../../lib/persistence';
import { progressHistory } from '../../lib/progressHistory';
import {
  focusLabel, gateProgress, latestAnswers, minimumGraded, percent, practiceUrl, weakBelow,
  type Attempt, type ProgressRow, type Scope,
} from '../../lib/gateProgress';
import { formatNumber } from '../../lib/format';
import { accuracyColor } from '../../lib/accuracyColor';

const scopes = { recent: focusLabel, all: 'All GATE' } as const;
const sorts = { remaining: 'Most left', accuracy: 'Lowest accuracy', coverage: 'Lowest coverage', name: 'A–Z' };
type Sort = keyof typeof sorts;
type Detail = 'subjects' | 'topics' | 'weak';

function compare(sort: Sort) {
  return (a: ProgressRow, b: ProgressRow) => {
    if (sort === 'accuracy') return (a.accuracy ?? 101) - (b.accuracy ?? 101) || b.incorrect - a.incorrect;
    if (sort === 'coverage') return a.coverage - b.coverage || b.remaining - a.remaining;
    if (sort === 'name') return a.name.localeCompare(b.name, 'en');
    return b.remaining - a.remaining || b.incorrect - a.incorrect;
  };
}

function BreakdownRow({ row, scope, onExplore }: {
  row: ProgressRow; scope: Scope; onExplore?: () => void;
}) {
  return <div className="performance-row">
    <div className="performance-name">
      {onExplore
        ? <button onClick={onExplore}>{row.name} <ChevronRight size={15}/></button>
        : <><strong>{row.name}</strong><small>{row.subject}</small></>}
      {row.topicId && row.weak && <span className="weak-tag">Weak</span>}
    </div>
    <div>
      <div className="coverage-value"><b>{percent(row.coverage)}</b> <small>{row.attempted}/{row.total}</small></div>
      <div className="progress"><span style={{width: row.coverage + '%'}}/></div>
    </div>
    <div>
      <b style={{color: row.accuracy === null ? 'var(--muted)' : accuracyColor(row.accuracy)}}>{percent(row.accuracy)}</b>
      <small>{row.graded ? row.correct + '/' + row.graded + ' correct' : 'No grades'}</small>
    </div>
    <div className="row-actions">
      {row.incorrect > 0 && <Link className="retry-action" href={practiceUrl(scope, row, 'mistakes')}
        aria-label={'Retry ' + row.incorrect + ' mistakes in ' + row.name}><RotateCcw size={13}/> Retry {row.incorrect}</Link>}
      <Link className="btn btn-soft" href={practiceUrl(scope, row, row.remaining ? 'new' : undefined)}
        aria-label={(row.remaining ? 'Practice unattempted questions in ' : 'Practice ') + row.name}>
        {row.remaining ? row.remaining + ' left' : 'Practice'} <ArrowRight size={13}/>
      </Link>
    </div>
  </div>;
}

function Explorer({ data, scope }: {data: ReturnType<typeof gateProgress>; scope: Scope}) {
  const [detail, setDetail] = useState<Detail>('subjects');
  const [subject, setSubject] = useState('');
  const [sort, setSort] = useState<Sort>('remaining');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(12);
  const views = { subjects: 'Subjects', topics: 'Topics', weak: 'Weak topics' } as const;
  const term = search.toLowerCase().trim();
  const rows = (detail === 'subjects' ? data.subjects : data.topics)
    .filter(row => (detail !== 'weak' || row.weak) && (!subject || row.subjectId === subject)
      && (row.name + ' ' + row.subject).toLowerCase().includes(term))
    .sort(compare(sort));

  function show(view: Detail, id = '') {
    setDetail(view);
    setSubject(id);
    setSearch('');
    setSort(view === 'weak' ? 'accuracy' : 'remaining');
    setLimit(12);
  }

  return <section className="card explorer">
    <div className="explorer-tools">
      <div className="segments" role="group" aria-label="Breakdown">
        {(Object.keys(views) as Detail[]).map(view =>
          <button key={view} aria-pressed={view === detail} onClick={() => show(view)}>{views[view]}</button>)}
      </div>
      <div className="stat-filters">
        <label><Search size={15}/><input type="search" placeholder={'Search ' + (detail === 'subjects' ? 'subjects' : 'topics')}
          aria-label="Search breakdown" value={search} onChange={e => { setSearch(e.target.value); setLimit(12); }}/></label>
        {detail !== 'subjects' && <select aria-label="Filter by subject" value={subject} onChange={e => {setSubject(e.target.value); setLimit(12);}}>
          <option value="">All subjects</option>
          {data.subjects.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select>}
        <select aria-label="Sort results" value={sort} onChange={e => { setSort(e.target.value as Sort); setLimit(12); }}>
          {Object.entries(sorts).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>
    </div>
    <div className="performance-row heading">
      <span>{views[detail]} ({rows.length})</span><span>Coverage</span><span>Accuracy</span><span>Practice</span>
    </div>
    {rows.slice(0,limit).map(row => <BreakdownRow key={row.id} row={row} scope={scope}
      onExplore={detail === 'subjects' ? () => { show('topics', row.id); document.getElementById('breakdown')?.scrollIntoView(); } : undefined}/>)}
    {!rows.length && <div className="no-results">{detail === 'weak' && !term && !subject
      ? 'No topics meet the weak topic criteria in this range.' : 'No matches. Try another search or subject.'}</div>}
    {rows.length > limit && <button className="show-more" onClick={() => setLimit(limit + 24)}>
      Show more ({rows.length - limit} left) <ChevronDown size={15}/>
    </button>}
  </section>;
}

export default function Statistics() {
  const [scope, setScope] = useState<Scope>('recent');
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [state, setState] = useState<'loading'|'guest'|'ready'|'error'>('loading');
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const uid = await getCurrentUserId();
        const history = await progressHistory(uid);
        if (active) {
          setAttempts(history);
          setState(uid ? 'ready' : 'guest');
        }
      } catch { if (active) setState('error'); }
    })();
    return () => { active = false; };
  }, []);
  const data = useMemo(() => gateProgress(allQuestions, latestAnswers(attempts), scope), [attempts, scope]);
  const weak = data.topics.filter(t => t.weak).sort(compare('accuracy'));
  const review = weak[0] ?? data.topics.filter(t => t.incorrect).sort(compare('accuracy'))[0];
  const next = data.topics.filter(t => t.remaining).sort(compare('remaining'))[0];

  return <div className="analytics">
    <div className="page-title">
      <div><div className="eyebrow">GATE performance</div><h1>Statistics</h1>
        <p>Coverage counts each question once. Accuracy uses the latest answer to each graded question.</p>
      </div>
      <div className="segments" role="group" aria-label="Question years">
        {(Object.keys(scopes) as Scope[]).map(key =>
          <button key={key} aria-pressed={scope === key} onClick={() => setScope(key)}>{scopes[key]}</button>)}
      </div>
    </div>
    {state === 'guest' && <div className="card notice">Showing completed guest sessions on this device.<Link href="/login" className="btn btn-soft">Sign in</Link></div>}
    {state === 'loading' || state === 'error'
      ? <div role="status" className="card section">{state === 'loading' ? 'Loading your results…' : 'Could not load your results. Refresh to try again.'}</div>
      : <>
        <section className="card stat-band" aria-label="Performance summary" aria-live="polite">
          <div><span>Coverage</span><strong>{percent(data.coverage)}</strong><small>{formatNumber(data.attempted)} of {formatNumber(data.total)} attempted</small></div>
          <div><span>Accuracy</span><strong>{percent(data.accuracy)}</strong><small>{data.correct} correct · {data.incorrect} wrong</small></div>
          <div><span>Weak topics</span><strong>{weak.length}</strong><small>of {data.topics.filter(t => t.graded >= minimumGraded).length} with {minimumGraded}+ graded</small></div>
          <div><span>Lucky guesses</span><strong>{percent(data.rated ? data.guessed * 100 / data.rated : null)}</strong><small>{data.rated ? data.guessed + ' of ' + data.rated + ' rated correct' : 'Rate answers in practice'}</small></div>
        </section>
        <div className="next-steps">
          <section className="card step-card">
            <div className="step-label"><RotateCcw size={16}/>{weak.length ? 'Weakest topic' : 'Review mistakes'}</div>
            {review ? <>
              <h2>{review.name}</h2><p>{review.subject} · {percent(review.accuracy)} accuracy</p>
              <Link className="btn btn-soft" href={practiceUrl(scope,review,'mistakes')}>Retry {review.incorrect} {review.incorrect === 1 ? 'mistake' : 'mistakes'} <ArrowRight size={14}/></Link>
            </> : <><h2>{data.graded ? 'No mistakes to retry' : 'No graded answers yet'}</h2>
              <p>Topics with repeated mistakes will appear here as you practice.</p></>}
          </section>
          <section className="card step-card">
            <div className="step-label"><Target size={16}/> {next ? 'Most questions left' : 'Coverage complete'}</div>
            {next ? <><h2>{next.name}</h2><p>{next.subject} · {next.remaining} of {next.total} left</p>
              <Link className="btn btn-primary" href={practiceUrl(scope,next,'new')}>Practice unattempted <ArrowRight size={14}/></Link></>
              : <><h2>You’ve attempted every question</h2><Link className="btn btn-primary" href={practiceUrl(scope)}>Practice again <ArrowRight size={14}/></Link></>}
          </section>
        </div>
        <h2 id="breakdown">Performance breakdown</h2>
        <p className="stat-help">Select a subject to explore its topics. Weak means below {weakBelow}% accuracy on at least {minimumGraded} graded questions. Ungraded answers count toward coverage only.</p>
        <Explorer key={scope} scope={scope} data={data}/>
        <h2>By question type</h2>
        <section className="card stat-band">{data.types.map(t => <div key={t.id}>
          <span>{t.name}</span><strong>{percent(t.coverage)}</strong>
          <small>{t.attempted}/{t.total} attempted</small>
          <small>{t.graded ? percent(t.accuracy) + ' accuracy' : 'No graded answers'}</small>
        </div>)}</section>
      </>}
  </div>;
}
