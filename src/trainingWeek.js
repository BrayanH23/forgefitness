import { dayKey } from './recovery.js';
import { program, fullBodyProgram } from './program.js';

export const weekdays=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
export const defaultWeek=[...program.map(w=>w.id),null,null];
export const fullBodyWeek=['full-body-a',null,'full-body-b',null,'full-body-c',null,null];
export const trainingPlans=Object.freeze({
 pplul:Object.freeze({id:'pplul',label:'PPLUL',description:'Push · Pull · Legs · Upper · Lower',days:5,duration:'45–60 min',week:Object.freeze(defaultWeek),workouts:program}),
 'full-body':Object.freeze({id:'full-body',label:'Full Body',description:'Three dumbbell and bench sessions',days:3,duration:'30–45 min',week:Object.freeze(fullBodyWeek),workouts:fullBodyProgram}),
});
export const validPlan=id=>typeof id==='string'&&Object.hasOwn(trainingPlans,id);
export const planForWeek=(settings,id)=>trainingPlans[validPlan(settings.get('training-plan:'+id))?settings.get('training-plan:'+id):'pplul'];
export const scheduleKey=(plan,id)=>'training-schedule:'+(plan==='full-body'?'full-body:':'')+id;
export function weekProgress(plan,history){
 const ids=new Set(plan.workouts.map(w=>w.id));
 const matching=history.filter(s=>ids.has(s.workoutId));
 return {completed:new Set(matching.map(s=>s.workoutId)).size,other:history.length-matching.length};
}
export const weekdayIndex=(date=new Date())=>(date.getDay()+6)%7;
export function weekId(date=new Date()){
 const monday=new Date(date);
 monday.setDate(monday.getDate()-weekdayIndex(monday));
 return dayKey(monday);
}
export function validWeek(value,planId=null){
 if(!Array.isArray(value)||value.length!==7)return false;
 const plans=validPlan(planId)?[trainingPlans[planId]]:planId===null?Object.values(trainingPlans):[];
 return plans.some(plan=>value.filter(v=>v===null).length===7-plan.days&&
  plan.workouts.every(w=>value.filter(v=>v===w.id).length===1));
}
export function shiftWorkout(week,from,to,{today=0,done=[],active=null}={}){
 if(!validWeek(week)||!Number.isInteger(from)||!Number.isInteger(to)||from<0||from>6||to<today||to>6||to<=from||!week[from])return null;
 const locked=new Set([...done,active]);
 if(locked.has(week[from]))return null;
 const result=week.slice();
 const queue=week.slice(from).map((id,i)=>({id,slot:i+from})).filter(({id})=>id&&!locked.has(id));
 for(const {slot} of queue)result[slot]=null;
 let next=to;
 for(const {id,slot} of queue){
  next=Math.max(next,slot);
  while(next<7&&result[next]!==null)next++;
  if(next>6)return null;
  result[next++]=id;
 }
 return result[to]===week[from]?result:null;
}
