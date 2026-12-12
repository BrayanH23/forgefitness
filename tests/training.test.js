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
 exercises:[{...exercise,logs:reps.map((r,i)=>({completed:true,reps:r,weight,...(i===reps.length-1&&rir!=null?{rir}:{})}))}]});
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

test('coach only uses earlier sessions with the same routine and prescription; keeps set positions',async()=>{
 const {getPerformance}=await import('../src/progression.js');
 const a=record([12,10,8]);
 a.exercises[0].logs[0].completed=false;
 const alternate={...record([20,20,20]),workoutId:'upper'};
 const changed=record([14,14,14]);
 changed.exercises[0].maxReps=15;
 const future={...record([30,30,30]),completedAt:'2099-01-01T00:00:00Z'};
 const saved=getPerformance(exercise,[alternate,changed,a,future],'push');
 assert.equal(saved.length,1);
 assert.deepEqual(saved[0].sets.map(x=>x.index),[1,2]);
 assert.equal(getRecommendation(exercise,[alternate,changed,a,future],'push').type,'maintain');
});
test('rest survives time passage, pause, resume, adjustment, expiry and skip',async()=>{
 const {startRest,restMs,changeRestState}=await import('../src/restTimer.js');
 const timer=startRest(1000);
 assert.equal(restMs(timer,61000),60000);
 const paused=changeRestState(timer,'pause',61000);
 assert.equal(restMs(paused,85000),60000);
 const resumed=changeRestState(paused,'pause',85000);
 assert.deepEqual(resumed,{endsAt:145000,durationMs:120000});
 const more=changeRestState(resumed,'plus',90000);
 assert.equal(restMs(more,90000),70000);
 assert.equal(restMs(more,999999),0);
 assert.equal(changeRestState(more,'skip',90000),null);
});

test('rest ring uses a stable scale across reload, pause and adjustments',async()=>{
 const {startRest,restFraction,changeRestState}=await import('../src/restTimer.js');
 const initial=startRest(1000);
 assert.equal(restFraction(initial,1000),1);
 assert.equal(restFraction(initial,61000),.5);
 const paused=changeRestState(initial,'pause',61000);
 assert.equal(restFraction(JSON.parse(JSON.stringify(paused)),90000),.5);
 assert.equal(restFraction({endsAt:121000},61000),.5);
 const longer=changeRestState(initial,'plus',1000);
 assert.equal(restFraction(longer,1000),1);
 assert.equal(restFraction(longer,68500),.5);
 assert.equal(restFraction(longer,136000),0);
 assert.equal(restFraction(null),0);
});

test('performance points expose the exact completed sets with their original numbering',async()=>{
 const {analyzePerformance}=await import('../src/performance.js');
 const history=[{status:'completed',completedAt:'2026-12-04T17:00:00Z',exercises:[{id:'bench',name:'Bench',weightMode:'per-dumbbell',unit:'reps',logs:[
  {completed:true,reps:10,weight:42.5},{completed:false,reps:9,weight:45},{completed:true,reps:8,weight:47.25}
 ]}]}];
 const point=analyzePerformance(history).exercises[0].points[0];
 assert.equal(point.weight,47.25);
 assert.deepEqual(point.loggedSets,[{number:1,reps:10,weight:42.5},{number:3,reps:8,weight:47.25}]);
});

test('full-body plan can shift independently and counts only its own distinct workouts',async()=>{
 const {fullBodyWeek,validWeek,validPlan,shiftWorkout,trainingPlans,weekProgress,planForWeek,scheduleKey}=await import('../src/trainingWeek.js');
 assert(validPlan('full-body'));assert(!validPlan('constructor'));
 assert(validWeek(fullBodyWeek,'full-body'));assert(!validWeek(fullBodyWeek,'pplul'));
 assert.deepEqual(shiftWorkout(fullBodyWeek,2,3,{today:2,done:['full-body-a']}),['full-body-a',null,null,'full-body-b','full-body-c',null,null]);
 assert.equal(shiftWorkout(fullBodyWeek,0,1,{done:['full-body-a']}),null);
 const id='2026-12-07', settings=new Map([['training-plan:'+id,'full-body']]);
 assert.equal(planForWeek(settings,id).days,3);
 assert.equal(planForWeek(settings,'2026-12-14').days,5);
 assert.equal(scheduleKey('pplul',id),'training-schedule:'+id);
 assert.equal(scheduleKey('full-body',id),'training-schedule:full-body:'+id);
 assert.deepEqual(weekProgress(trainingPlans['full-body'],[{workoutId:'push'},{workoutId:'full-body-a'},{workoutId:'full-body-a'}]),{completed:1,other:1});
 assert.equal(trainingPlans['full-body'].workouts.length,3);
 assert(trainingPlans['full-body'].workouts.every(w=>w.exercises.length===4&&w.exercises.reduce((n,e)=>n+e.sets,0)===10));
});
