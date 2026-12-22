import { allQuestions } from './data';
import { loadAttempts } from './persistence';
import { evaluateAnswer, loadLocalSessions } from './sessionHistory';
import type { Attempt } from './gateProgress';

// Signed-in history is account-specific. Guest history comes only from completed
// guest sessions, since the device-wide attempted-ID list has no user or result.
export async function progressHistory(uid: string | null): Promise<Attempt[]> {
  if (uid) return loadAttempts(uid);
  const byId = new Map(allQuestions.map(q => [q.id, q]));
  const rows: Attempt[] = [];
  const sessions = loadLocalSessions().filter(s => !s.userId && s.completedAt)
    .sort((a,b) => Date.parse(b.completedAt!) - Date.parse(a.completedAt!));
  for (const s of sessions) {
    for (const id of s.questionIds ?? []) {
      const q = byId.get(id);
      const answer = s.answers?.[id];
      if (!q || !s.submitted?.[id] || !answer?.length) continue;
      const correct = evaluateAnswer(q, answer);
      rows.push({ question_id: id, attempted_at: s.completedAt!, answer,
        result: correct === null ? 'recorded' : correct ? 'correct' : 'incorrect' });
    }
  }
  return rows;
}
