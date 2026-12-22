import type { Question } from './types';

export type Scope = 'recent' | 'all';
export const focusLabel = '2010–2026';
export const isFocusYear = (year: number | null) => year !== null && year >= 2010 && year <= 2026;
export type Attempt = {
  question_id: string;
  result: string;
  answer?: string[] | null;
  confidence?: string | null;
  attempted_at: string;
};
export const minimumGraded = 3;
export const weakBelow = 60;

export function percent(value: number | null) {
  if (value === null) return '—';
  if (value > 0 && value < .1) return '<0.1%';
  if (value > 99.9 && value < 100) return '>99.9%';
  return Number(value.toFixed(1)) + '%';
}

// Both history sources return newest first. An unanswered retry does not erase an answer.
export function latestAnswers(attempts: Attempt[]) {
  const answers = new Map<string, Attempt>();
  for (const a of attempts) {
    if (answers.has(a.question_id) || !['correct','incorrect','recorded'].includes(a.result)) continue;
    if (Array.isArray(a.answer) && !a.answer.some(v => String(v).trim())) continue;
    answers.set(a.question_id, a);
  }
  return answers;
}

function counts() {
  return { total: 0, attempted: 0, correct: 0, incorrect: 0, rated: 0, guessed: 0 };
}
function measure<T extends ReturnType<typeof counts>>(row: T) {
  const graded = row.correct + row.incorrect;
  const accuracy = graded ? 100 * row.correct / graded : null;
  return {
    ...row, graded, accuracy, remaining: row.total - row.attempted,
    coverage: row.total ? 100 * row.attempted / row.total : 0,
    weak: graded >= minimumGraded && accuracy !== null && accuracy < weakBelow,
  };
}
type Group = ReturnType<typeof counts> & {
  id: string; name: string; subjectId: string; subject: string; topicId?: string;
};
export type ProgressRow = ReturnType<typeof measure<Group>>;

function group(groups: Map<string, Group>, id: string, name: string, q: Question, topicId?: string) {
  let row = groups.get(id);
  if (!row) {
    row = { ...counts(), id, name, subjectId: q.subjectId, subject: q.subject, topicId };
    groups.set(id, row);
  }
  return row;
}

export function gateProgress(bank: Question[], answers: Map<string, Attempt>, scope: Scope) {
  const subjects = new Map<string, Group>();
  const topics = new Map<string, Group>();
  const types = new Map<string, Group>();
  const total = counts();
  for (const q of bank) {
    if (scope === 'recent' && !isFocusYear(q.year)) continue;
    const answer = answers.get(q.id);
    const rows = [
      total, group(subjects, q.subjectId, q.subject, q),
      group(topics, q.subjectId + '/' + q.topicId, q.topic, q, q.topicId),
      group(types, q.type, q.type === 'descriptive' ? 'Descriptive' : q.type.toUpperCase(), q),
    ];
    for (const row of rows) {
      row.total++;
      if (!answer) continue;
      row.attempted++;
      // Descriptive responses are saved as correct by Practice but have no grading key.
      if (q.type === 'descriptive') continue;
      if (answer.result === 'incorrect') row.incorrect++;
      if (answer.result === 'correct') {
        row.correct++;
        if (answer.confidence) row.rated++;
        if (answer.confidence === 'guessed') row.guessed++;
      }
    }
  }
  return {
    ...measure(total),
    subjects: Array.from(subjects.values(), measure),
    topics: Array.from(topics.values(), measure),
    types: Array.from(types.values(), measure),
  };
}

export function practiceUrl(scope: Scope, row?: ProgressRow, only?: 'new' | 'mistakes') {
  const params = new URLSearchParams({ year: scope === 'recent' ? '2010-2026' : 'all', topics: row?.topicId || 'all' });
  if (row) params.set('subject', row.subjectId);
  if (only) params.set('only', only);
  return '/practice?' + params.toString();
}
