import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultWeek,validWeek,shiftWorkout,weekId} from '../src/trainingWeek.js';
import {exercises} from '../src/program.js';
import {getRecommendation} from '../src/progression.js';

test('a missed Legs session moves forward and preserves workout order without changing the original',()=>{
 const next=shiftWorkout(defaultWeek,2,3,{today:3,done:['push','pull']});
 assert.deepEqual(next,['push','pull',null,'legs','upper','lower',null]);
 assert.equal(defaultWeek[2],'legs');
 assert.equal(validWeek(next),true);
 assert.equal(validWeek([...next.slice(0,6),'legs']),false);
 assert.equal(weekId(new Date(2026,11,13,8)),'2026-12-07');
 assert.equal(weekId(new Date(2026,11,14,8)),'2026-12-14');
});
test('moving workouts respects completed, active, date and end-of-week constraints',()=>{
 assert.equal(shiftWorkout(defaultWeek,2,3,{done:['legs']}),null);
 assert.equal(shiftWorkout(defaultWeek,2,3,{active:'legs'}),null);
 assert.equal(shiftWorkout(defaultWeek,2,3,{done:['upper']}),null);
 assert.equal(shiftWorkout(defaultWeek,2,3,{today:4}),null);
 assert.equal(shiftWorkout(defaultWeek,2,5,{today:5}),null);
 assert.deepEqual(shiftWorkout(defaultWeek,2,4,{today:4,done:['upper']}),['push','pull',null,'upper','legs','lower',null]);
});
const exercise={...exercises.flatPress,sets:3};
const record=(reps,weight=45,rir=null)=>({workoutId:'push',status:'completed',completedAt:'2026-12-09T12:00:00Z',
 exercises:[{id:exercise.id,logs:reps.map((r,i)=>({completed:true,reps:r,weight,...(i===reps.length-1&&rir!=null?{rir}:{})}))}]});
test('same-load progression increments only one set and respects recorded effort',()=>{
 assert.deepEqual(getRecommendation(exercise,[record([10,9,8])],'push').plan,[10,10,8]);
 assert.deepEqual(getRecommendation(exercise,[record([12,12,12],45,0)],'push').plan,[12,12,12]);
 assert.equal(getRecommendation(exercise,[record([12,12,12],50,2)],'push').weight,52.5);
});
test('ceiling guidance never suggests a weight above the equipment limit',()=>{
 const a=getRecommendation(exercise,[record([12,12,12],52.5)],'push');
 assert.equal(a.weight,52.5);
 assert.deepEqual(a.plan,[13,12,12]);
 const b=getRecommendation(exercise,[record([14,14,14],52.5)],'push');
 assert.deepEqual(b.plan,[14,14,14]);
 assert.match(b.message,/pause/);
});
