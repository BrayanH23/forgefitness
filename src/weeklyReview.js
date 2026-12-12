import { dayKey } from './recovery.js';
import { MEASUREMENTS } from './physique.js';
export function weeklySummary({history=[],cardio=[],recovery=[],physique=[],now=new Date(),previous=false,planByWeek=()=>({label:"PPLUL",days:5})}={}){
 const start=new Date(now);start.setDate(start.getDate()-(start.getDay()+6)%7-(previous?7:0));
 const end=new Date(start);end.setDate(end.getDate()+6);
 const from=dayKey(start),to=dayKey(end),today=dayKey(now),through=to<today?to:today;
 const within=d=>d>=from&&d<=through;
 const sessions=history.filter(s=>s.status==='completed'&&Number.isFinite(Date.parse(s.completedAt))&&within(dayKey(new Date(s.completedAt)))).sort((a,b)=>Date.parse(a.completedAt)-Date.parse(b.completedAt));
 const plan=planByWeek(from);
 const lines=['STRYVEX weekly review | '+from+' to '+to+(through<to?' (partial through '+through+')':''),'Goal: muscle definition, 160–165 lb; home dumbbells up to 52.5 lb each, bench, treadmill and bike. Planned strength '+plan.days+' sessions ('+plan.label+'), cardio 3.','Strength: '+sessions.length+' completed workouts'];
 for(const s of sessions){lines.push(dayKey(new Date(s.completedAt))+' — '+s.name);for(const e of s.exercises){const sets=e.logs.filter(x=>x.completed);if(sets.length)lines.push('  '+e.name+' ('+e.weightMode+', '+e.unit+'): '+sets.map(x=>(e.weightMode==='bodyweight'?'BW':x.weight+' lb')+' × '+x.reps).join('; '));}}
 const cr=cardio.filter(x=>within(x.date));lines.push('Cardio: '+cr.length+' sessions, '+Number(cr.reduce((n,x)=>n+x.minutes,0).toFixed(1))+' min');
 for(const x of cr)lines.push(x.date+' '+x.type+' '+x.minutes+' min'+(x.distance!=null?' / '+x.distance+' km':'')+(x.speed!=null?' / '+x.speed+' km/h':'')+(x.incline!=null?' / incline '+x.incline+'%':'')+(x.resistance!=null?' / resistance '+x.resistance:'')+(x.intensity?' / '+x.intensity:''));
 const rr=recovery.filter(x=>within(x.date));lines.push('Recovery: '+rr.length+' check-ins (ratings 1–5; higher stress is worse)');
 for(const x of rr)lines.push(x.date+' sleep '+x.sleep+' h, quality '+x.quality+', energy '+x.energy+', stress '+x.stress+', soreness '+(x.soreness.join(', ')||'none'));
 const pr=physique.filter(x=>within(x.date)).sort((a,b)=>a.date.localeCompare(b.date)),weights=pr.filter(x=>Number.isFinite(x.weight));
 lines.push('Physique: '+(weights.length?'weekly mean '+(weights.reduce((n,x)=>n+x.weight,0)/weights.length).toFixed(1)+' lb ('+weights.length+' weigh-ins)':'no weigh-ins'));
 for(const x of pr)lines.push(x.date+' '+[...(x.weight!=null?[x.weight+' lb']:[]),...MEASUREMENTS.filter(k=>x[k]!=null).map(k=>k+' '+x[k]+' in')].join(', '));
 lines.push('Please review my logged week. Give at most 3 actionable recommendations for next week, prioritizing strength progression, recovery and my physique goal. Distinguish missing data from poor performance; do not infer a plateau from one week. Keep it concise.');
 return lines.join('\n');
}
