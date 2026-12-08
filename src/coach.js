import { getRecommendation } from './progression.js';
import { dayKey, guidance } from './recovery.js';
import { cardioWeek, CARDIO_GOAL } from './cardio.js';
import { physiqueStats } from './physique.js';
export function buildCoach({history=[],recovery=[],cardio=[],physique=[],workout=null,now=new Date()}={}){
 const today=dayKey(now),check=recovery.find(x=>x.date===today);
 const start=new Date(now);start.setDate(start.getDate()-(start.getDay()+6)%7);start.setHours(0,0,0,0);
 const weekly=history.filter(x=>x.status==='completed'&&Date.parse(x.completedAt)>=+start&&Date.parse(x.completedAt)<=+now);
 const cw=cardioWeek(cardio,now),ps=physiqueStats(physique.filter(x=>x.date<=today));
 const cautious=check&&(check.sleep<6||check.energy<=2||check.quality<=2||check.stress>=4);
 const title=cautious?'Consider a lighter day':workout?'Ready for '+workout.name+' Day':'Recovery day';
 const daily=check?guidance(check):'No recovery check-in today. Use how you feel to decide your training intensity.';
 const priorities=[];
 if(workout)priorities.push(cautious?'Consider fewer sets or a rest day; do not force progression.':'Use your exercise progression recommendations and controlled form.');
 else priorities.push('Rest or choose comfortable light activity if you feel well.');
 if(check?.soreness.length)priorities.push('Reported soreness: '+check.soreness.join(', ')+'. Adjust affected movements; avoid painful exercises.');
 priorities.push(cw.count>=CARDIO_GOAL?'Weekly cardio session goal reached.':'Cardio: '+cw.count+' of '+CARDIO_GOAL+' sessions this week. Schedule remaining sessions as appropriate.');
 const weight=ps.average===null?'Not enough weigh-ins to assess weight.':ps.average.toFixed(1)+' lb average over the seven days ending at your latest weigh-in. '+(ps.average>=160&&ps.average<=165?'Within your target range.':'Compare longer-term trends with your target of 160–165 lb.');
 return {title,daily,priorities,exercises:exerciseCoaching(workout,history.filter(s=>Date.parse(s.completedAt)<=+now),cautious),weekly:{strength:weekly.length,cardio:cw.count,minutes:cw.minutes,recovery:recovery.filter(x=>x.date>=dayKey(start)&&x.date<=today).length,weight},hasCheck:!!check};
}

 // Compare only full sessions with matching exercise, routine, set count and load.
export function exerciseTrend(exercise,history,workoutId){
 const rows=history.filter(s=>s.status==='completed'&&s.workoutId===workoutId).slice().sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt)).flatMap(s=>{
 const e=s.exercises?.find(x=>x.id===exercise.id&&x.unit===exercise.unit&&x.weightMode===exercise.weightMode);
 if(!e||e.logs.length!==exercise.sets||e.minReps!==exercise.minReps||e.maxReps!==exercise.maxReps||!e.logs.every(x=>x.completed&&Number.isFinite(x.reps)&&x.reps>0))return [null];
 const body=e.weightMode==='bodyweight',weight=body?null:e.logs[0].weight;
 if(!body&&(!Number.isFinite(weight)||!e.logs.every(x=>x.weight===weight)))return [null];
 return [{weight,reps:e.logs.reduce((n,x)=>n+x.reps,0)}];
 }).slice(0,3);
 if(rows.length<2||!rows[0]||!rows[1])return 'insufficient';
 const [a,b,c]=rows;
 if(a.weight!==b.weight)return 'changed-load';
 if(a.reps>b.reps)return 'improved';
 if(a.reps<b.reps)return 'lower';
 if(c&&c.weight===a.weight&&c.reps===a.reps)return 'flat';
 return 'steady';
}
export function exerciseCoaching(workout,history,cautious=false){
 if(!workout)return [];
 return workout.exercises.map(e=>{
 const advice=getRecommendation(e,history,workout.id),trend=exerciseTrend(e,history,workout.id);
 const notes={improved:'More total reps or seconds at the same load than last comparable session.',lower:'Fewer total reps or seconds at the same load; review rest and technique.',flat:'Three comparable sessions with unchanged total reps or seconds. Review rest, technique and targets before changing the plan.',steady:'Stable performance across two comparable sessions.', 'changed-load':'Load changed; repetition totals are not directly comparable.',insufficient:'Not enough comparable completed sessions for a trend.'};
 return {name:e.name,trend,type:advice.type,weight:advice.weight,note:notes[trend],advice:cautious?'Recovery check-in suggests caution; avoid forcing progression today.':advice.message};
 });
}

export function coachHighlights(advice){
 const lines=[];
 if(advice.title==='Consider a lighter day')lines.push('Recovery is low: consider fewer sets or rest.');
 const sore=advice.priorities.find(p=>p.startsWith('Reported soreness:'));
 if(sore)lines.push(sore.split('. Adjust')[0]+'. Avoid painful movements.');
 if(advice.title!=='Consider a lighter day'){
 for(const e of advice.exercises.filter(e=>e.type==='reduce'))lines.push(e.name+': consider '+e.weight+' lb.');
 for(const e of advice.exercises.filter(e=>e.type==='increase'))lines.push(e.name+': try '+e.weight+' lb if form stays controlled.');
 for(const e of advice.exercises.filter(e=>e.trend==='flat'&&e.type!=='increase'&&e.type!=='reduce'))lines.push(e.name+': review rest and technique.');
 }
 if(!lines.length)lines.push(advice.title==='Recovery day'?'Rest or light activity.':'Follow your planned workout if you feel well.');
 return lines.slice(0,3);
}
