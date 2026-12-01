// Shared catalogue + business rules. Loaded as a classic <script> in the browser
// and with require() on the server, so prices and rules cannot drift apart.
const COURT_IMG={
  clay:'https://caliclay.net/cdn/shop/articles/tennis-court-by-caliclay_1200x.jpg?v=1629869430',
  hard:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTC2XPL-RsuF_CUg8d_GLWNxpzF4eczb_pxGG4MpIQnmJzOoxKlNUTIn_U&s=10',
  clayIndoor:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRergVxNXXE4GD8mOt5V4d2nCqhVPIv68vgduMcPFcKFQIAOrG4uIESN6I2&s=10',
  hardIndoor:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcToZEFR7IYDf8Z4kbA-_i88VPU0G2uXu0POheGobY47PTEZq1K1_TMKiFom&s=10',
  premium:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRH5_C5SoYTkTFVNuzXx7DH-BcDmWel1oPqwwM-0Plyfr8a3u_AwQso_Q&s=10',
  center:'https://images.unsplash.com/photo-1638444889769-ae6d9369e61d?auto=format&fit=crop&q=80&w=1000'
};
// 27 courts: 6 clay outdoor, 6 hard outdoor, 6 clay indoor, 6 hard indoor, 2 premium indoor (clay + hard), 1 centre court.
const COURT_GROUPS=[
  {n:6,clay:true, indoor:false,premium:false,price:22,img:COURT_IMG.clay},
  {n:6,clay:false,indoor:false,premium:false,price:22,img:COURT_IMG.hard},
  {n:6,clay:true, indoor:true, premium:false,price:25,img:COURT_IMG.clayIndoor},
  {n:6,clay:false,indoor:true, premium:false,price:25,img:COURT_IMG.hardIndoor},
  {n:1,clay:true, indoor:true, premium:true, price:30,img:COURT_IMG.premium},
  {n:1,clay:false,indoor:true, premium:true, price:30,img:COURT_IMG.premium},
  {n:1,clay:false,indoor:true, premium:true, price:50,img:COURT_IMG.center,center:true}
];
const courts = COURT_GROUPS.flatMap((g,gi)=>{
  const start=COURT_GROUPS.slice(0,gi).reduce((a,x)=>a+x.n,0);
  return Array.from({length:g.n},(_,i)=>{
    const id=start+i+1, num=String(id).padStart(2,'0');
    const c={id,name:`Pista ${num}`,nameEn:`Court ${num}`,surface:g.clay?'Tierra':'Dura',surfaceEn:g.clay?'Clay':'Hard',type:g.indoor?'Indoor':'Exterior',typeEn:g.indoor?'Indoor':'Outdoor',indoor:g.indoor,premium:g.premium,price:g.price,img:g.img};
    if(g.center) c.center=true;
    return c;
  });
});

const coaches = [
  {name:'Marcos Vidal',email:'marcos.vidal@lapista.es',roleEs:'Entrenador principal',roleEn:'Head Coach',specEs:'Tierra y táctica',specEn:'Clay & Tactics',lang:'ES / EN',price:45,exp:'12 años',expEn:'12 years',img:'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?q=80&w=400&auto=format&fit=crop',cats:['private','performance','match'],descEs:'Especialista en tierra batida y lectura de partido. Trabaja con jugadores de todos los niveles.',descEn:'Clay court specialist and match reader. Works with players of all levels.',schedule:{days:[1,2,3,4,5],start:7,end:14,breaks:[[10,10.5]],busyRate:0.35}},
  {name:'Elena Rostova',email:'elena.rostova@lapista.es',roleEs:'Rendimiento',roleEn:'Performance',specEs:'Saque y juego de pies',specEn:'Serve & Footwork',lang:'EN / RU',price:50,exp:'10 años',expEn:'10 years',img:'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?q=80&w=400&auto=format&fit=crop',cats:['private','performance'],descEs:'Ex jugadora profesional. Se enfoca en saque, juego de pies y rendimiento físico.',descEn:'Former professional player. Focuses on serve, footwork and physical performance.',schedule:{days:[1,2,3,4,5,6],start:14,end:21,breaks:[[17,17.5]],busyRate:0.45}},
  {name:'Javier Soler',email:'javier.soler@lapista.es',roleEs:'Entrenador sénior',roleEn:'Senior Coach',specEs:'Preparación de partido',specEn:'Match Preparation',lang:'ES / EN',price:40,exp:'15 años',expEn:'15 years',img:'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?q=80&w=400&auto=format&fit=crop',cats:['private','match'],descEs:'Preparación táctica y mental para torneos. Análisis de rivales y estrategia.',descEn:'Tactical and mental preparation for tournaments. Opponent analysis and strategy.',schedule:{days:[2,3,4,5,6],start:16,end:22,breaks:[[19,19.5]],busyRate:0.3}},
  {name:'Sofia Lind',email:'sofia.lind@lapista.es',roleEs:'Responsable academia',roleEn:'Academy Lead',specEs:'Desarrollo junior',specEn:'Junior Development',lang:'EN / SV',price:38,exp:'8 años',expEn:'8 years',img:'https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?q=80&w=400&auto=format&fit=crop',cats:['junior','beginner','group'],descEs:'Desarrollo integral de jóvenes jugadores. Técnica, diversión y competición.',descEn:'Comprehensive development of young players. Technique, fun and competition.',schedule:{days:[1,2,3,4,5],start:8,end:15,breaks:[[11,11.5]],busyRate:0.25}},
  {name:'Lucas Meyer',email:'lucas.meyer@lapista.es',roleEs:'Entrenador',roleEn:'Coach',specEs:'Ataque en dura',specEn:'Hard Court Attack',lang:'DE / EN',price:35,exp:'7 años',expEn:'7 years',img:'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?q=80&w=400&auto=format&fit=crop',cats:['group','performance','private'],descEs:'Juego agresivo en dura. Volea, ataque y finalización de puntos.',descEn:'Aggressive hard court play. Volley, attack and point finishing.',schedule:{days:[1,2,3,4,5],start:12,end:19,breaks:[[15,15.5]],busyRate:0.2}},
  {name:'Nora Pujol',email:'nora.pujol@lapista.es',roleEs:'Entrenadora',roleEn:'Coach',specEs:'Iniciación y técnica',specEn:'Beginner & Technique',lang:'ES / FR',price:35,exp:'6 años',expEn:'6 years',img:'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=400&auto=format&fit=crop',cats:['beginner','private','junior'],descEs:'Iniciación para adultos y niños. Técnica básica y fundamentos del juego.',descEn:'Introduction for adults and children. Basic technique and fundamentals.',schedule:{days:[1,3,5],start:8,end:13,breaks:[[10,10.5]],busyRate:0.15}},
  {name:'Adrian Kovač',email:'adrian.kovac@lapista.es',roleEs:'Rendimiento',roleEn:'Performance',specEs:'Físico y movimiento',specEn:'Fitness & Movement',lang:'HR / EN',price:48,exp:'9 años',expEn:'9 years',img:'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?q=80&w=400&auto=format&fit=crop',cats:['performance','private','group'],descEs:'Preparación física específica para tenis. Movilidad, fuerza y prevención.',descEn:'Tennis-specific physical preparation. Mobility, strength and prevention.',schedule:{days:[1,2,3,4,5,6],start:17,end:23,breaks:[[20,20.5]],busyRate:0.4}},
  {name:'Camille Dubois',email:'camille.dubois@lapista.es',roleEs:'Entrenadora',roleEn:'Coach',specEs:'Grupo y cardio tenis',specEn:'Group & Cardio Tennis',lang:'FR / EN',price:35,exp:'5 años',expEn:'5 years',img:'https://images.unsplash.com/photo-1534528741775-53994a69daeb?q=80&w=400&auto=format&fit=crop',cats:['group','beginner','junior'],descEs:'Sesiones grupales dinámicas. Cardio tenis y juegos para todos los niveles.',descEn:'Dynamic group sessions. Cardio tennis and games for all levels.',schedule:{days:[2,3,4,5,6,7],start:13,end:20,breaks:[[16,16.5]],busyRate:0.2}},
  {name:'Iñigo Arrieta',email:'inigo.arrieta@lapista.es',roleEs:'Entrenador',roleEn:'Coach',specEs:'Táctica y competición',specEn:'Tactics & Competition',lang:'ES / EN',price:40,exp:'11 años',expEn:'11 years',img:'https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91?q=80&w=400&auto=format&fit=crop',cats:['private','match','group'],descEs:'Lectura de partido y patrones de ataque. Acompaña a jugadores de competición.',descEn:'Match reading and attacking patterns. Works with competitive players.',schedule:{days:[1,2,4,5,6],start:9,end:16,breaks:[[12,12.5]],busyRate:0.3}},
  {name:'Hana Sato',email:'hana.sato@lapista.es',roleEs:'Técnica y movimiento',roleEn:'Technique & Movement',specEs:'Técnica de base',specEn:'Fundamentals',lang:'EN / JA',price:38,exp:'9 años',expEn:'9 years',img:'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?q=80&w=400&auto=format&fit=crop',cats:['private','beginner','junior'],descEs:'Fundamentos claros y movimiento eficiente para jugadores que empiezan o vuelven.',descEn:'Clear fundamentals and efficient movement for new and returning players.',schedule:{days:[2,3,4,5,7],start:10,end:18,breaks:[[13,13.5]],busyRate:0.35}},
  {name:'Diego Ferrer',email:'diego.ferrer@lapista.es',roleEs:'Preparación física',roleEn:'Physical Preparation',specEs:'Fuerza y prevención',specEn:'Strength & Prevention',lang:'ES / EN',price:40,exp:'8 años',expEn:'8 years',img:'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?q=80&w=400&auto=format&fit=crop',cats:['performance','group'],descEs:'Fuerza específica, movilidad y prevención de lesiones para tenistas.',descEn:'Tennis-specific strength, mobility and injury prevention.',schedule:{days:[1,3,5,6],start:15,end:22,breaks:[[18,18.5]],busyRate:0.4}},
  {name:'Alicia Gómez',email:'alicia.gomez@lapista.es',roleEs:'Iniciación y grupo',roleEn:'Beginner & Group',specEs:'Iniciación y grupos',specEn:'Beginners & Groups',lang:'ES / EN',price:35,exp:'6 años',expEn:'6 years',img:'https://images.unsplash.com/photo-1504257432389-52343af06ae3?q=80&w=400&auto=format&fit=crop',cats:['beginner','group','junior'],descEs:'Sesiones accesibles y dinámicas para adultos, niños y grupos de amigos.',descEn:'Friendly, dynamic sessions for adults, children and groups of friends.',schedule:{days:[1,2,3,4,6],start:8,end:14,breaks:[[10.5,11]],busyRate:0.2}},
];

const DURATIONS=[60,90,120,150,180,210,240];
const MAX_DURATION=240;
const OPEN_HOUR=8, CLOSE_HOUR=24; // club closes at 24:00

function timeToH(t){const[a,b]=String(t).split(':').map(Number);return a+(b||0)/60}
function hToTime(h){
  const hh=Math.floor(h+1e-9), mm=Math.round((h-hh)*60);
  return String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0');
}
const CLOSING_TIME='24:00';
function isClosingTime(t){return String(t).trim()===CLOSING_TIME}

function fitsOpeningHours(time,durMin){
  // A session may start at any time from opening until 24:00 and may run past midnight (up to MAX_DURATION).
  const d=durMin||60;
  if(d<=0||d>MAX_DURATION) return false;
  if(isClosingTime(time)) return true;
  const sh=timeToH(time);
  return sh>=OPEN_HOUR-1e-9 && sh<CLOSE_HOUR-1e-9;
}

// Member benefits – applied by the server to every booking of an approved member (and previewed by the client).
const MEMBERSHIPS={
  Essential:{fee:49,court:15,coach:0},
  Club:{fee:79,court:20,coach:20},
  Performance:{fee:119,court:25,coach:30}
};
// Coaching gets cheaper every extra hour: hour 1 at full rate, then 11% less per hour (floor 70%).
const COACH_HOUR_STEP=0.11, COACH_HOUR_FLOOR=0.7;
function coachHourFactor(k){return Math.max(COACH_HOUR_FLOOR,1-COACH_HOUR_STEP*k)}
function coachCost(price,durMin){
  let left=durMin/60,k=0,t=0;
  while(left>1e-9){const part=Math.min(1,left);t+=price*part*coachHourFactor(k);left-=part;k++}
  return Math.round(t);
}
function bookingPrice(court,coach,durMin,plan){
  const f=durMin/60, m=MEMBERSHIPS[plan]||{court:0,coach:0};
  const courtBase=Math.round(court.price*f), coachBase=coach?coachCost(coach.price,durMin):0;
  const courtDisc=Math.round(courtBase*m.court/100), coachDisc=Math.round(coachBase*m.coach/100);
  return {courtBase,coachBase,courtTotal:courtBase-courtDisc,coachTotal:coachBase-coachDisc,discount:courtDisc+coachDisc,total:courtBase+coachBase-courtDisc-coachDisc};
}

const DEPOSIT_RATE=0.3;
const PAY_MODES=['full','deposit','onsite'];
const PAY_METHODS=['card','apple','google'];

function payAmounts(total,mode){
  const m=PAY_MODES.includes(mode)?mode:'full';
  const cents=Math.round(total*100);
  const dep=Math.round(cents*DEPOSIT_RATE);
  const now=m==='full'?cents:(m==='deposit'?dep:0);
  return {mode:m,total:cents/100,payNow:now/100,due:(cents-now)/100};
}

const INDIVIDUAL_TYPES=['private','match'];
function parseTraining(s){return [...new Set(String(s||'').split(',').map(x=>x.trim()).filter(Boolean))]}
function trainingConflict(a,b){return (a==='group'&&INDIVIDUAL_TYPES.includes(b))||(b==='group'&&INDIVIDUAL_TYPES.includes(a))}
function trainingValid(s,cats){const l=parseTraining(s);if(!l.length||l.length>3||!l.every(t=>cats.includes(t)))return false;return !l.some((a,i)=>l.some((b,j)=>j>i&&trainingConflict(a,b)))}
if(typeof module!=='undefined'&&module.exports){
  module.exports={coachCost,COACH_HOUR_STEP,parseTraining,trainingValid,trainingConflict,MEMBERSHIPS,bookingPrice,courts,coaches,DURATIONS,MAX_DURATION,OPEN_HOUR,CLOSE_HOUR,CLOSING_TIME,timeToH,hToTime,isClosingTime,fitsOpeningHours,DEPOSIT_RATE,PAY_MODES,PAY_METHODS,payAmounts};
}
