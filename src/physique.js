export const MEASUREMENTS=['chest','waist','shoulders','arms','thighs','calves'];
export const ANGLES=['front','side','back'];
export const MAX_PHOTO=160000;
export const MAX_PHOTOS=90;
export function validDate(date){return typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date;}
export function validatePhysique(v){
 if(!v||!validDate(v.date))throw Error('Choose a valid date.');
 const out={date:v.date};for(const k of ['weight',...MEASUREMENTS]){const n=v[k]??null;if(n!==null&&(typeof n!=='number'||!Number.isFinite(n)||n<=0||n>(k==='weight'?1500:150)))throw Error('Invalid '+k+'.');out[k]=n;}
 if(['weight',...MEASUREMENTS].every(k=>out[k]===null))throw Error('Enter at least one measurement.');return out;
}
export function validatePhoto(v){if(!v||!validDate(v.date)||!ANGLES.includes(v.angle)||typeof v.image!=='string'||v.image.length>MAX_PHOTO||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(v.image))throw Error('Invalid progress photo.');return {date:v.date,angle:v.angle,image:v.image};}
export function physiqueHistory(settings){return settings.filter(s=>s.key.startsWith('physique:')).flatMap(s=>{try{const v=validatePhysique(s.value);return s.key==='physique:'+v.date?[v]:[]}catch{return []}}).sort((a,b)=>b.date.localeCompare(a.date));}
export function photoHistory(settings){return settings.filter(s=>s.key.startsWith('photo:')).flatMap(s=>{try{const v=validatePhoto(s.value);return s.key==='photo:'+v.date+':'+v.angle?[v]:[]}catch{return []}}).sort((a,b)=>b.date.localeCompare(a.date)||a.angle.localeCompare(b.angle));}
export function physiqueStats(rows){const weights=rows.filter(x=>x.weight!==null).sort((a,b)=>b.date.localeCompare(a.date));const latest=weights[0];const cutoff=latest?Date.parse(latest.date)-6*86400000:0;const week=weights.filter(x=>Date.parse(x.date)>=cutoff);return {latest:latest?.weight??null,average:week.length?week.reduce((s,x)=>s+x.weight,0)/week.length:null,change:weights.length>1?latest.weight-weights.at(-1).weight:null,weights};}
export async function compressPhoto(file){if(!file||!file.type.startsWith('image/')||file.size>30*1024*1024)throw Error('Choose an image under 30 MB.');const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();const canvas=document.createElement('canvas');for(const size of [1000,800,600,400]){const scale=Math.min(1,size/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);for(const q of [.8,.65,.5]){const data=canvas.toDataURL('image/jpeg',q);if(data.length<=MAX_PHOTO)return data;}}throw Error('Could not compress photo.');}finally{URL.revokeObjectURL(url);}}
