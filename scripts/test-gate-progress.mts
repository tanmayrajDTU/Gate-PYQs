import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gateProgress, isFocusYear, latestAnswers, percent, practiceUrl, type Attempt } from '../lib/gateProgress';
import type { Question } from '../lib/types';

const questions: Question[] = JSON.parse(readFileSync(new URL('../data/questions.json',import.meta.url),'utf8'));
const empty = latestAnswers([]);
const all = gateProgress(questions, empty, 'all');
const recent = gateProgress(questions, empty, 'recent');
assert.equal(all.total, 3822);
assert.equal(recent.total, 1977);
assert.equal(recent.accuracy, null);
assert.equal(recent.coverage, 0);
assert.deepEqual([null,2009,2010,2026,2027].map(isFocusYear), [false,false,true,true,false]);
const bank = [2009,2010,2026,2015,2013,2014,null,2027,2011,2012].map((year,i): Question => ({
  ...questions[0], year, id:String(i), type:i === 4 ? 'descriptive' : 'mcq',
}));
function row(id:number,result:string,answer=['A']):Attempt {
  return {question_id:String(id), result, answer, attempted_at:'2026-11-01T10:00:00Z'};
}
const attempts = [
  row(0,'correct'), row(1,'unanswered'), {...row(1,'correct'),confidence:'guessed'},
  row(1,'incorrect'),row(2,'incorrect'),row(3,'incorrect'),row(4,'correct'),row(5,'recorded'),
  row(6,'correct'),row(7,'incorrect'),row(8,'incorrect',[]),row(9,'incorrect',[' ']),row(999,'correct'),
];
const progress = gateProgress(bank,latestAnswers(attempts),'recent');
assert.equal(progress.total,7);
assert.equal(progress.attempted,5);
assert.equal(progress.remaining,2);
assert.equal(progress.graded,3);
assert.equal(progress.guessed,1);
assert.equal(progress.incorrect,2);
assert.equal(percent(progress.accuracy),'33.3%');
assert.equal(percent(progress.coverage),'71.4%');
assert.equal(progress.topics[0].weak,true);
assert.equal(progress.subjects[0].coverage,progress.coverage);
assert.equal(gateProgress(bank,latestAnswers(attempts),'all').attempted,8);
assert.equal(gateProgress(bank,latestAnswers([row(1,'incorrect'),row(2,'incorrect')]),'recent').topics[0].weak,false);
assert.equal(gateProgress(bank,latestAnswers([row(8,'correct'),row(9,'correct'),...attempts]),'recent').topics[0].weak,false);
assert.equal(percent(100*3821/3822),'>99.9%');
assert.equal(percent(100/3822),'<0.1%');
assert.equal(percent(100),'100%');
const url = new URL(practiceUrl('recent',progress.topics[0],'mistakes'),'https://example.org');
assert.equal(url.searchParams.get('topics'),bank[0].topicId);
assert.equal(url.searchParams.get('subject'),bank[0].subjectId);
assert.equal(url.searchParams.get('only'),'mistakes');
assert.equal(url.searchParams.get('year'),'2010-2026');
const complete = gateProgress(questions,latestAnswers(questions.map(q=>({...row(1,'correct'),question_id:q.id}))),'recent');
assert.equal(complete.coverage,100);
assert.equal(complete.remaining,0);
assert.equal(complete.topics.reduce((sum,t)=>sum+t.attempted,0),complete.total);
assert.equal(complete.subjects.reduce((sum,t)=>sum+t.total,0),complete.total);
console.log('GATE coverage, accuracy, topic thresholds and practice links passed.');
