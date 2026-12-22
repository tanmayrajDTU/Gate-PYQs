'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, BarChart3, BookOpenCheck, Bookmark, CalendarClock, Flame, Layers, Minus, Plus, RotateCcw, Target, Trophy, XCircle } from 'lucide-react';
import { allQuestions, getSubjects } from '../lib/data';
import { allOtherQuestions } from '../lib/otherData';
import { getCurrentUserId, loadFlags, type FlagRow } from '../lib/persistence';
import { computeStreak, daysUntil, dayKey } from '../lib/spacedRepetition';
import { computePoints, computeLevel, computeBadges, computeRedemptionCount, hasPerfectWeek, computeReviewPoints, mergeActivityDates, BadgeContext } from '../lib/gamification';
import { focusLabel, gateProgress, latestAnswers, percent, practiceUrl, type Attempt } from '../lib/gateProgress';
import { progressHistory } from '../lib/progressHistory';
import { StreakHeatmap } from './StreakHeatmap';
import { formatNumber } from '../lib/format';

const GATE_DATE = new Date('2027-02-07T00:00:00');
const DAILY_GOAL_KEY = 'dailyGoal';
const DEFAULT_DAILY_GOAL = 15;
const SUBJECT_COUNT = new Set(allQuestions.map(q => q.subjectId)).size;

function CoverageCard({ data, focus = false, ready }: {
  data: ReturnType<typeof gateProgress>; focus?: boolean; ready: boolean;
}) {
  const label = focus ? 'GATE ' + focusLabel : 'All GATE questions';
  return <section className={'card coverage-card' + (focus ? ' focus-bank' : '')}>
    {focus && <svg viewBox="0 0 120 120" className="coverage-ring" role="img" aria-label={label + (ready ? " coverage " + percent(data.coverage) : " coverage unavailable")}>
      <circle cx="60" cy="60" r="53" fill="none" stroke="var(--track-bg)" strokeWidth="9"/>
      <circle cx="60" cy="60" r="53" fill="none" stroke="var(--accent)" strokeWidth="9"
        pathLength="100" strokeDasharray={data.coverage + ' 100'} strokeLinecap={data.attempted ? 'round' : 'butt'} transform="rotate(-90 60 60)"/>
      <text x="60" y="67" textAnchor="middle" style={{fontSize:percent(data.coverage).length > 5 ? 19 : 22}}>{ready ? percent(data.coverage) : '—'}</text>
    </svg>}
    <div className="bank-details">
      {focus && <div className="eyebrow">Priority coverage</div>}
      <h2>{label}</h2>
      {!focus && <strong>{ready ? percent(data.coverage) : '—'}</strong>}
      <div>{ready ? formatNumber(data.attempted) : '—'} of {formatNumber(data.total)} attempted</div>
      {!focus && <div className="progress"><span style={{width:data.coverage + '%'}}/></div>}
      <small>{ready ? formatNumber(data.remaining) + ' left' : '—'}{data.graded > 0 && ' · ' + percent(data.accuracy) + ' accuracy'}</small>
      {focus && <Link href={practiceUrl('recent', undefined, ready && data.remaining ? 'new' : undefined)} className="btn btn-primary">
        {ready && data.remaining ? 'Practice unattempted' : 'Practice ' + focusLabel} <ArrowRight size={15}/>
      </Link>}
    </div>
  </section>;
}

export function DashboardClient(){
  const [attempts,setAttempts]=useState<Attempt[]>([]); const [flags,setFlags]=useState<Record<string,FlagRow>>({}); const [status,setStatus]=useState('');
  const [guest, setGuest] = useState(false);
  const [dailyGoal, setDailyGoal] = useState(DEFAULT_DAILY_GOAL);

  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const uid = await getCurrentUserId();
        const history = await progressHistory(uid);
        if (!active) return;
        setAttempts(history);
        setReady(true);
        setGuest(!uid);
        if (!uid) setStatus('Showing completed guest sessions on this device. Sign in to see synced progress.');
        else {
          const saved = await loadFlags(uid);
          if (active) setFlags(saved);
        }
      } catch {
        if (active) setStatus('Some preparation data could not load. Refresh to try again.');
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    try { const saved = localStorage.getItem(DAILY_GOAL_KEY); if (saved) setDailyGoal(Number(saved)); } catch {}
  }, []);

  function adjustGoal(delta: number) {
    setDailyGoal(g => {
      const next = Math.max(1, g + delta);
      try { localStorage.setItem(DAILY_GOAL_KEY, String(next)); } catch {}
      return next;
    });
  }

  const answers = useMemo(() => latestAnswers(attempts), [attempts]);
  const recent = useMemo(() => gateProgress(allQuestions, answers, 'recent'), [answers]);
  const overall = useMemo(() => gateProgress(allQuestions, answers, 'all'), [answers]);
  const metrics=useMemo(()=>{
    const now=Date.now();
    const revisionDue=Object.values(flags).filter(v=>v.revision && (!v.nextReviewAt || new Date(v.nextReviewAt).getTime()<=now)).length;
    return {bookmarks:Object.values(flags).filter(v=>v.bookmarked).length,revision:Object.values(flags).filter(v=>v.revision).length,revisionDue}
  }, [flags]);

  // Streak/heatmap should reflect revision-review days too, not just fresh
  // practice attempts — see mergeActivityDates for why lastReviewedAt
  // specifically (not question_flags.updated_at) is the source for this.
  const activityDates = useMemo(() => mergeActivityDates(attempts, flags), [attempts, flags]);
  const streak = useMemo(() => computeStreak(activityDates), [activityDates]);
  const todayCount = useMemo(() => {
    const today = dayKey(new Date());
    return attempts.filter(a => dayKey(new Date(a.attempted_at)) === today).length;
  }, [attempts]);
  // Computed from Date.now() and rendered as text directly — must not run
  // during the server prerender of this static page, or the number gets
  // frozen at build time and mismatches the real value on hydration (the
  // same class of bug as StreakHeatmap). Compute it client-side only.
  const [gateDaysLeft, setGateDaysLeft] = useState<number | null>(null);
  useEffect(() => { setGateDaysLeft(daysUntil(GATE_DATE)); }, []);


  const typeMap = useMemo(() => {
    const map = new Map(allQuestions.map(q => [q.id, q.type]));
    for (const q of allOtherQuestions) map.set(q.id, q.type);
    return map;
  }, []);
  const subjectMap = useMemo(() => new Map(allQuestions.map(q => [q.id, q.subjectId])), []);
  const topicMap = useMemo(() => new Map(allQuestions.map(q => [q.id, q.topicId])), []);
  const yearMap = useMemo(() => new Map(allQuestions.map(q => [q.id, q.year])), []);
  const subjectsTotalCount = useMemo(() => getSubjects().length, []);
  const { total: solvePoints, solvedIds } = useMemo(() => computePoints(attempts, typeMap), [attempts, typeMap]);
  const reviewPoints = useMemo(() => computeReviewPoints(flags), [flags]);
  const points = solvePoints + reviewPoints;
  const levelInfo = useMemo(() => computeLevel(points), [points]);
  const badgeCtx: BadgeContext = useMemo(() => {
    const scoredBySubject = new Map<string, { correct: number; scored: number; name: string }>();
    const latestPerQuestion = new Map<string, string>();
    for (const a of attempts) if (!latestPerQuestion.has(a.question_id)) latestPerQuestion.set(a.question_id, a.result);
    for (const [qid, result] of latestPerQuestion) {
      if (result !== 'correct' && result !== 'incorrect') continue;
      const subjectId = subjectMap.get(qid);
      if (!subjectId) continue;
      const q = allQuestions.find(x => x.subjectId === subjectId)!;
      if (!scoredBySubject.has(subjectId)) scoredBySubject.set(subjectId, { correct: 0, scored: 0, name: q.subject });
      const s = scoredBySubject.get(subjectId)!;
      s.scored++;
      if (result === 'correct') s.correct++;
    }
    const subjectStats = [...scoredBySubject.entries()].map(([id, s]) => ({ id, name: s.name, scored: s.scored, accuracy: s.scored ? Math.round(s.correct / s.scored * 100) : 0 }));
    const subjectsAttemptedCount = new Set(attempts.map(a => subjectMap.get(a.question_id)).filter(Boolean)).size;
    const natCorrectCount = [...solvedIds].filter(id => typeMap.get(id) === 'nat').length;
    const msqCorrectCount = [...solvedIds].filter(id => typeMap.get(id) === 'msq').length;
    const mcqCorrectCount = [...solvedIds].filter(id => typeMap.get(id) === 'mcq').length;
    const descriptiveCorrectCount = [...solvedIds].filter(id => typeMap.get(id) === 'descriptive').length;
    const totalAttemptedCount = new Set(attempts.map(a => a.question_id)).size;
    const topicsAttemptedCount = new Set(attempts.map(a => topicMap.get(a.question_id)).filter(Boolean)).size;
    const attemptedTypesCount = new Set(attempts.map(a => typeMap.get(a.question_id)).filter(Boolean)).size;
    const yearsAttemptedCount = new Set(attempts.map(a => yearMap.get(a.question_id)).filter(Boolean)).size;
    const redemptionCount = computeRedemptionCount(attempts);
    const totalReviewCount = Object.values(flags).reduce((sum, f) => sum + (f.reviewCount ?? 0), 0);
    const activeRevisionCount = Object.values(flags).filter(f => f.revision).length;

    const otherQuestionMap = new Map(allOtherQuestions.map(q => [q.id, q]));
    const gateQuestionMap = new Map(allQuestions.map(q => [q.id, q]));
    const nonGateCorrectCount = [...solvedIds].filter(id => otherQuestionMap.has(id)).length;
    const gateCorrectCount = [...solvedIds].filter(id => gateQuestionMap.has(id)).length;
    const knowledgeGateCorrectCount = [...solvedIds].filter(id => otherQuestionMap.get(id)?.exam === 'Knowledge Gate Practice').length;
    const isroCorrectCount = [...solvedIds].filter(id => otherQuestionMap.get(id)?.exam === 'ISRO CSE').length;
    const tifrCorrectCount = [...solvedIds].filter(id => otherQuestionMap.get(id)?.exam === 'TIFR CSE').length;
    const solutionQuestionsCorrectCount = [...solvedIds].filter(id => Boolean(otherQuestionMap.get(id)?.solution)).length;
    const nonGateExamsAttemptedCount = new Set(attempts.map(a => otherQuestionMap.get(a.question_id)?.exam).filter(Boolean)).size;

    return {
      correctCount: solvedIds.size, longestStreak: streak.longest, subjectStats, natCorrectCount, subjectsAttemptedCount,
      msqCorrectCount, mcqCorrectCount, descriptiveCorrectCount, totalAttemptedCount, topicsAttemptedCount,
      subjectsTotalCount, attemptedTypesCount, yearsAttemptedCount, redemptionCount, hasPerfectWeek: hasPerfectWeek(activityDates),
      totalReviewCount, activeRevisionCount,
      nonGateCorrectCount, knowledgeGateCorrectCount, isroCorrectCount, tifrCorrectCount,
      solutionQuestionsCorrectCount, nonGateExamsAttemptedCount, gateCorrectCount,
    };
  }, [attempts, flags, subjectMap, topicMap, yearMap, subjectsTotalCount, solvedIds, streak.longest, typeMap, activityDates]);
  const badges = useMemo(() => computeBadges(badgeCtx), [badgeCtx]);
  const nextBadge = badges.filter(b => !b.unlocked).sort((a, b) => (b.progress.current / b.progress.target) - (a.progress.current / a.progress.target))[0];

  return <>
  <div className="page-title"><div><div className="eyebrow">Dashboard</div><h1>GATE PYQ Practice</h1><p>Practice, review and track the fixed Volume 1–3 question bank.</p></div><Link href="/practice" className="btn btn-primary">Start practice <ArrowRight size={16}/></Link></div>
  {status&&<div className="card notice">{status}{guest && <Link href="/login" className="btn btn-soft">Sign in</Link>}</div>}

  <div className="bank-grid">
    <CoverageCard data={recent} focus ready={ready}/>
    <CoverageCard data={overall} ready={ready}/>
  </div>

  <div className="grid pulse-grid" style={{marginTop:14}}>
    <div className="card stat">
      <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:10}}><div className="icon-box tone-warning" style={{width:30,height:30}}><Flame size={15}/></div><div className="label" style={{marginBottom:0}}>Streak</div></div>
      <div className="value">{streak.current}<span style={{fontSize:13,fontWeight:500,color:'var(--muted)'}}> day{streak.current===1?'':'s'}</span></div>
      <div className="sub">Best: {streak.longest} day{streak.longest===1?'':'s'}</div>
    </div>
    <div className="card stat">
      <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:10}}><div className="icon-box" style={{width:30,height:30}}><Target size={15}/></div><div className="label" style={{marginBottom:0}}>Today&apos;s goal</div>
        <span style={{marginLeft:'auto',display:'flex',gap:4}}>
          <button className="icon-btn" style={{width:24,height:24}} onClick={()=>adjustGoal(-1)}><Minus size={12}/></button>
          <button className="icon-btn" style={{width:24,height:24}} onClick={()=>adjustGoal(1)}><Plus size={12}/></button>
        </span>
      </div>
      <div className="value">{todayCount}<span style={{fontSize:13,fontWeight:500,color:'var(--muted)'}}> / {dailyGoal}</span></div>
      <div className="progress" style={{marginTop:9}}><span style={{width:`${Math.min(100,todayCount/dailyGoal*100)}%`}}/></div>
    </div>
    <div className="card stat">
      <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:10}}><div className="icon-box tone-danger" style={{width:30,height:30}}><CalendarClock size={15}/></div><div className="label" style={{marginBottom:0}}>GATE CSE 2027</div></div>
      <div className="value">{gateDaysLeft ?? '—'}<span style={{fontSize:13,fontWeight:500,color:'var(--muted)'}}> days left</span></div>
      <div className="sub">Feb 7, 2027</div>
    </div>
  </div>

  <Link href="/achievements" className="card section" style={{marginTop:14,display:'flex',alignItems:'center',gap:20,flexWrap:'wrap'}}>
    <div className="icon-box" style={{width:44,height:44}}><Trophy size={20}/></div>
    <div style={{flex:1,minWidth:200}}>
      <div style={{display:'flex',alignItems:'baseline',gap:8}}><b style={{fontSize:15}}>{levelInfo.level.name}</b><span className="muted" style={{fontSize:12,fontFamily:'var(--font-mono)'}}>{formatNumber(points)} pts</span></div>
      <div className="progress" style={{marginTop:8,maxWidth:360}}><span style={{width:`${levelInfo.progressPct}%`}}/></div>
    </div>
    {nextBadge && <div className="muted" style={{fontSize:12}}>Next: <b style={{color:'var(--text)'}}>{nextBadge.badge.title}</b> ({nextBadge.progress.current}/{nextBadge.progress.target})</div>}
    <ArrowRight size={16} className="muted"/>
  </Link>

  <div className="card section" style={{marginTop:14}}>
    <div className="section-head"><h3>Practice activity</h3></div>
    <StreakHeatmap attempts={activityDates} />
  </div>

  <div className="section-head" style={{marginTop:20,marginBottom:2}}><h3 style={{fontSize:13,textTransform:'uppercase',letterSpacing:'.04em',color:'var(--muted)',fontWeight:600}}>Jump to</h3></div>
  <div className="grid launch-grid">
    <Quick href="/practice" icon={<BookOpenCheck/>} title="Practice" text="Build a targeted question set."/>
    <Quick href="/subjects" icon={<Layers/>} title="Subjects" text={`${SUBJECT_COUNT} subjects · ${formatNumber(allQuestions.length)} questions`}/>
    <Quick href="/statistics" icon={<BarChart3/>} title="Statistics" text={overall.graded?`${percent(overall.accuracy)} accuracy overall`:'Full performance breakdown'}/>
    <Quick href="/bookmarks" icon={<Bookmark/>} title="Bookmarks" text={`${metrics.bookmarks} saved question${metrics.bookmarks===1?'':'s'}`} tone="warning"/>
    <Quick href={overall.incorrect ? practiceUrl('all', undefined, 'mistakes') : '/incorrect'} icon={<XCircle/>} title="Incorrect" text={`${overall.incorrect} to review`} tone="danger"/>
    <Quick href="/revision" icon={<RotateCcw/>} title="Revision" text={metrics.revisionDue?`${metrics.revisionDue} due now`:`${metrics.revision} scheduled`} tone="success"/>
  </div>
  </>;
}
function Quick({href,icon,title,text,tone}:{href:string;icon:React.ReactNode;title:string;text:string;tone?:'success'|'danger'|'warning'}){return <Link href={href} className="card quick"><div className={`icon-box${tone?` tone-${tone}`:''}`}>{icon}</div><h4>{title}</h4><p>{text}</p></Link>}
