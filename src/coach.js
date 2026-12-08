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
 return {title,daily,priorities,weekly:{strength:weekly.length,cardio:cw.count,minutes:cw.minutes,recovery:recovery.filter(x=>x.date>=dayKey(start)&&x.date<=today).length,weight},hasCheck:!!check};
}
