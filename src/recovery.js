// Optional self-reported recovery. No medical score.
export const groups=['Chest','Back','Shoulders','Arms','Legs','Core'];
export function dayKey(now=new Date()){return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');}
export function validateRecovery(v){
 if(!v||typeof v!=='object'||typeof v.sleep!=='number'||!Number.isFinite(v.sleep)||v.sleep<0||v.sleep>24)throw new Error('Sleep must be 0–24 hours.');
 for(const k of ['quality','energy','stress'])if(!Number.isInteger(v[k])||v[k]<1||v[k]>5)throw new Error('Choose a rating from 1 to 5.');
 if(!Array.isArray(v.soreness)||v.soreness.some(x=>!groups.includes(x)))throw new Error('Invalid muscle group.');
 return {sleep:v.sleep,quality:v.quality,energy:v.energy,stress:v.stress,soreness:[...new Set(v.soreness)]};
}
export function recoveryHistory(settings){return settings.filter(s=>/^recovery:\d{4}-\d{2}-\d{2}$/.test(s.key)).flatMap(s=>{try{return [{date:s.key.slice(9),...validateRecovery(s.value)}]}catch{return []}}).sort((a,b)=>b.date.localeCompare(a.date));}
export function guidance(v){if(!v)return 'Check in if you want guidance before training.';
 if(v.sleep<6||v.energy<=2||v.quality<=2||v.stress>=4)return 'Consider an easier session, fewer sets or rest. Adjust based on how you feel.';
 if(v.soreness.length)return 'Warm up and adjust training for sore muscles. Avoid movements that cause pain.';
 return 'Follow your planned routine if you feel well. Adjust as needed.';}
export function parseRir(v){if(v===''||v===null)return null;const n=Number(v);if(!Number.isInteger(n)||n<0||n>5)throw new Error('RIR must be 0–5.');return n;}
