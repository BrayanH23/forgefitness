import test from 'node:test';
import assert from 'node:assert/strict';
import {progressRecords,progressComparison,renderProgressSpotlight} from '../src/progressSpotlight.js';
const r=(day,reps,weight=45,routine='push',full=true)=>({
 status:'completed',workoutId:routine,name:routine,completedAt:'2026-12-0'+day+'T10:00:00Z',
 exercises:[{id:'bench',name:'Bench',unit:'reps',weightMode:'per-dumbbell',sets:2,minReps:8,maxReps:12,
 logs:[{completed:true,reps,weight},{completed:full,reps:8,weight}]}]
});
const compare=(...rs)=>progressComparison(progressRecords(rs)[0]);
test('progress compares best sets at a matching load and prescription',()=>{
 assert.equal(compare(r(8,10),r(7,8)).delta,2);
 assert.equal(compare(r(8,10,50),r(7,8)).delta,null);
 assert.match(compare(r(8,10,50),r(7,8)).note,/Load changed/);
 assert.equal(compare(r(8,10,45,'upper'),r(7,8)).delta,null);
 assert.equal(compare(r(8,10,45,'push',false),r(7,8)).delta,null);
});
test('empty state invites training, full state has a picker and a plain-language comparison',()=>{
 assert.match(renderProgressSpotlight([]),/View training plan/);
 assert.match(renderProgressSpotlight([r(8,10),r(7,8)]),/2 more reps/);
 assert.match(renderProgressSpotlight([r(8,10),r(7,8)]),/data-progress-exercise/);
});
