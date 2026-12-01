// ---- helpers: API client, escaping, language shortcut
function tr(es,en){return lang==='ES'?es:en}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
async function api(method,path,body){
  let res;
  try{
    res=await fetch(path,{method,credentials:'same-origin',headers:body!==undefined?{'Content-Type':'application/json'}:{},body:body!==undefined?JSON.stringify(body):undefined});
  }catch(_){const e=new Error('network');e.code='network';e.status=0;throw e}
  let data=null;try{data=await res.json()}catch(_){}
  if(!res.ok){const e=new Error((data&&data.message)||'Request failed');e.code=(data&&data.error)||'error';e.status=res.status;throw e}
  return data;
}
const API_ERRORS={
  invalid_credentials:['Correo o contraseña incorrectos.','Incorrect email or password.'],
  email_taken:['Este correo ya está registrado. Inicia sesión.','This email is already registered. Please log in.'],
  common_password:['Esa contraseña es demasiado común. Elige otra más difícil de adivinar.','That password is too common. Choose one that is harder to guess.'],
  booking_limit:['Has alcanzado el máximo de 10 reservas próximas. Cancela alguna para reservar más.','You have reached the limit of 10 upcoming bookings. Cancel one to book more.'],
  invalid_message:['El mensaje es demasiado corto.','The message is too short.'],
  bad_origin:['Solicitud bloqueada por seguridad. Recarga la página.','Request blocked for security reasons. Reload the page.'],
  weak_password:['La contraseña debe tener al menos 8 caracteres.','Your password must have at least 8 characters.'],
  invalid_email:['Introduce un correo electrónico válido.','Enter a valid email address.'],
  invalid_name:['Introduce un nombre real (solo letras).','Enter a real name (letters only).'],
  invalid_phone:['Teléfono no válido.','Invalid phone number.'],
  invalid_token:['El enlace no es válido o ha caducado. Solicita uno nuevo.','This link is invalid or has expired. Please request a new one.'],
  wrong_password:['La contraseña actual no es correcta.','The password is incorrect.'],
  has_bookings:['Cancela primero tus reservas próximas.','Cancel your upcoming bookings first.'],
  admin_protected:['Las cuentas de administrador no se pueden eliminar aquí.','Administrator accounts cannot be deleted here.'],
  consent_required:['Debes aceptar la política de privacidad y las condiciones.','You must accept the privacy policy and terms.'],
  rate_limited:['Demasiados intentos. Inténtalo de nuevo en unos minutos.','Too many attempts. Please try again in a few minutes.'],
  network:['No se pudo conectar con el servidor. Comprueba tu conexión.','Could not reach the server. Check your connection.'],
  court_taken:['Esa pista acaba de reservarse. Elige otra.','That court was just booked. Please choose another.'],
  coach_taken:['El entrenador acaba de ser reservado a esa hora. Elige otra hora.','The coach was just booked at that time. Please choose another time.'],
  coach_unavailable:['El entrenador no trabaja a esa hora. Elige otra hora.','The coach is not working at that time. Please choose another time.'],
  outside_hours:['La sesión no cabe en el horario del club.','The session does not fit the club opening hours.'],
  in_the_past:['Esa hora ya ha pasado. Elige otra.','That time has already passed. Please choose another.'],
  invalid_datetime:['Fecha u hora no válidas.','Invalid date or time.'],
  invalid_card:['Datos de tarjeta incompletos.','Card details are incomplete.'],
  already_member:['Ya tienes este plan.','You already have this plan.'],
  not_found:['No se encontró la reserva.','Booking not found.'],
  already_cancelled:['Esta reserva ya está cancelada.','This booking is already cancelled.']
};
function apiMessage(e){
  const m=API_ERRORS[e&&e.code];
  return m?tr(m[0],m[1]):tr('Algo ha salido mal. Inténtalo de nuevo.','Something went wrong. Please try again.');
}
// Two-step confirmation for destructive buttons: first click arms, second click (within 4s) confirms.
const armedActions={};
function confirmTwice(key,rerender){
  if(armedActions[key]){clearTimeout(armedActions[key]);delete armedActions[key];return true}
  armedActions[key]=setTimeout(()=>{delete armedActions[key];rerender()},4000);
  rerender();
  return false;
}
function courtNameById(id){const c=courts.find(x=>x.id===id);return c?(isES()?c.name:c.nameEn):'#'+id}

// ---- cookie / storage consent
// Necessary storage (session cookie, booking in progress, this choice) needs no consent.
// The optional "preferences" category only covers remembering the language between visits.
const CONSENT_KEY='lapista_consent';
function readConsentCookie(){const m=document.cookie.match(/(?:^|; )lapista_consent=([^;]*)/);if(!m)return null;try{return JSON.parse(decodeURIComponent(m[1]))}catch(_){return null}}
let consentMemory=null;
function getConsent(){
  try{const v=JSON.parse(localStorage.getItem(CONSENT_KEY)||'null');if(v)return v}catch(_){}
  return readConsentCookie()||consentMemory;
}
function initialLang(){
  let l=null;
  try{l=localStorage.getItem('lapista_lang')||sessionStorage.getItem('lapista_lang')}catch(_){}
  if(l==='ES'||l==='EN') return l;
  return (navigator.language||'es').toLowerCase().indexOf('es')===0?'ES':'EN';
}
function storeLang(l){
  try{
    sessionStorage.setItem('lapista_lang',l);
    const c=getConsent();
    if(c&&c.prefs) localStorage.setItem('lapista_lang',l); else localStorage.removeItem('lapista_lang');
  }catch(_){}
}
function saveConsent(prefs){
  const rec={v:1,prefs:!!prefs,ts:Date.now()};
  consentMemory=rec;
  try{localStorage.setItem(CONSENT_KEY,JSON.stringify(rec))}catch(_){}
  try{document.cookie='lapista_consent='+encodeURIComponent(JSON.stringify(rec))+'; Max-Age=31536000; Path=/; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'')}catch(_){}
  storeLang(lang);
  const b=document.getElementById('cookie'); if(b) b.style.display='none';
}
function acceptAllCookies(){saveConsent(true);closeCookieSettings();toast(tr('Preferencias guardadas','Preferences saved'))}
function rejectCookies(){saveConsent(false);closeCookieSettings();toast(tr('Preferencias guardadas','Preferences saved'))}
function openCookieSettings(){
  const c=getConsent();
  document.getElementById('cookieModalBody').innerHTML=`
    <h3 class="auth-title" id="cookieModalTitle">${tr('Preferencias de cookies','Cookie preferences')}</h3>
    <p class="auth-note">${tr('No usamos cookies de publicidad ni de analítica. Elige qué quieres que recordemos.','We do not use advertising or analytics cookies. Choose what we may remember.')} <a href="cookies.html">${tr('Más información','More information')}</a></p>
    <div class="cookie-opt"><label><input type="checkbox" checked disabled> <span><strong>${tr('Necesarias','Necessary')}</strong><small>${tr('Mantienen tu sesión y tu reserva en curso. Siempre activas.','Keep you logged in and your booking in progress. Always on.')}</small></span></label></div>
    <div class="cookie-opt"><label><input type="checkbox" id="cPrefs" ${c&&c.prefs?'checked':''}> <span><strong>${tr('Preferencias','Preferences')}</strong><small>${tr('Recuerdan tu idioma entre visitas.','Remember your language between visits.')}</small></span></label></div>
    <div class="confirm__actions"><button class="btn btn--accent" onclick="saveCookieSettings()">${tr('GUARDAR PREFERENCIAS','SAVE PREFERENCES')}</button><button class="btn btn--ghost" onclick="acceptAllCookies()">${tr('ACEPTAR TODAS','ACCEPT ALL')}</button></div>`;
  showModal('cookieModal');
}
function closeCookieSettings(){hideModal('cookieModal')}
function saveCookieSettings(){const on=!!document.getElementById('cPrefs')?.checked;saveConsent(on);closeCookieSettings();toast(tr('Preferencias guardadas','Preferences saved'))}

// DATA
const courtTypes = [
  {key:'clay',titleEs:'Tierra batida – exterior',titleEn:'Clay – Outdoor',countEs:'6 PISTAS',countEn:'6 COURTS',descEs:'Juego lento y buen tacto. Tierra batida, bote alto e intercambios largos.',descEn:'A slower game with a soft feel. Clay, a high bounce and longer rallies.',price:'22 €',priceEn:'€22',img:'https://caliclay.net/cdn/shop/articles/tennis-court-by-caliclay_1200x.jpg?v=1629869430'},
  {key:'hard',titleEs:'Pista dura – exterior',titleEn:'Hard – Outdoor',countEs:'6 PISTAS',countEn:'6 COURTS',descEs:'Rápida y precisa, bajo el sol. Superficie acrílica con amortiguación.',descEn:'Fast and true in the sun. Acrylic hard court with cushioning.',price:'22 €',priceEn:'€22',img:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTC2XPL-RsuF_CUg8d_GLWNxpzF4eczb_pxGG4MpIQnmJzOoxKlNUTIn_U&s=10'},
  {key:'indoorClay',titleEs:'Tierra batida – cubierta',titleEn:'Clay – Indoor',countEs:'6 PISTAS',countEn:'6 COURTS',descEs:'Tierra batida a cubierto: juega sobre arcilla todo el año, con lluvia o sol.',descEn:'Clay under cover: play on clay all year round, rain or shine.',price:'25 €',priceEn:'€25',img:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRergVxNXXE4GD8mOt5V4d2nCqhVPIv68vgduMcPFcKFQIAOrG4uIESN6I2&s=10'},
  {key:'indoorHard',titleEs:'Pista dura – cubierta',titleEn:'Hard – Indoor',countEs:'6 PISTAS',countEn:'6 COURTS',descEs:'Espacio cubierto, climatizado e iluminado para jugar por la tarde.',descEn:'Climate-controlled indoor courts lit for evening play.',price:'desde 29 €',priceEn:'from €29',img:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcToZEFR7IYDf8Z4kbA-_i88VPU0G2uXu0POheGobY47PTEZq1K1_TMKiFom&s=10'},
  {key:'premium',titleEs:'Pista premium – cubierta',titleEn:'Premium – Indoor',countEs:'2 PISTAS',countEn:'2 COURTS',descEs:'Dos pistas cubiertas de gama premium, una de tierra batida y otra dura, para entrenar y jugar.',descEn:'Two premium indoor courts, one clay and one hard, for practice and match play.',price:'desde 29 €',priceEn:'from €29',img:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRH5_C5SoYTkTFVNuzXx7DH-BcDmWel1oPqwwM-0Plyfr8a3u_AwQso_Q&s=10'},
  {key:'center',titleEs:'Pista Central',titleEn:'Center Court',countEs:'1 PISTA',countEn:'1 COURT',descEs:'Pista de exhibición – 320 asientos, iluminación de retransmisión.',descEn:'Show court – 320 seats, broadcast lighting.',price:'desde 35 €',priceEn:'from €35',img:'https://images.unsplash.com/photo-1638444889769-ae6d9369e61d?auto=format&fit=crop&q=80&w=1000'},
];

// Booking surface options – derived from the existing `courts` data, no new courts.
// Each option resolves to a pool of compatible courts; impossible combinations are never shown.
// Names are the canonical unified court type names used everywhere on the site:
//   Clay - Outdoor / Hard - Outdoor / Clay - Indoor / Hard - Indoor / Premium - Indoor / Center Court
const surfaceOptions=[
  {key:'clay',       es:'Tierra batida - exterior', en:'Clay - Outdoor',       match:c=>!c.indoor&&!c.premium&&!c.center&&c.surfaceEn==='Clay'},
  {key:'hard',       es:'Pista dura - exterior',   en:'Hard - Outdoor',       match:c=>!c.indoor&&!c.premium&&!c.center&&c.surfaceEn==='Hard'},
  {key:'indoorClay', es:'Tierra batida - cubierta', en:'Clay - Indoor',        match:c=>c.indoor&&!c.premium&&!c.center&&c.surfaceEn==='Clay'},
  {key:'indoorHard', es:'Pista dura - cubierta',   en:'Hard - Indoor',        match:c=>c.indoor&&!c.premium&&!c.center&&c.surfaceEn==='Hard'},
  {key:'premium',    es:'Pista premium - cubierta',en:'Premium - Indoor',     match:c=>!!c.premium&&!c.center},
  {key:'center',     es:'Pista central',     en:'Center Court',         match:c=>!!c.center},
];
function surfaceOption(key){return surfaceOptions.find(s=>s.key===key)||null}
function surfaceLabel(key){const o=surfaceOption(key);return o?(isES()?o.es:o.en):''}
function getCourtsForSurface(key){const o=surfaceOption(key);return o?courts.filter(o.match):[]}
function surfaceKeyForCourt(c){
  if(!c) return '';
  const o=surfaceOptions.find(o=>o.match(c));
  return o?o.key:'';
}
// Canonical single court-type name for a court record.
function courtTypeLabel(c){
  if(!c) return {en:'',es:''};
  if(c.center) return {en:'Center Court',es:'Pista central'};
  if(c.premium) return {en:'Premium - Indoor',es:'Pista premium - cubierta'};
  if(c.indoor) return c.surfaceEn==='Clay'?{en:'Clay - Indoor',es:'Tierra batida - cubierta'}:{en:'Hard - Indoor',es:'Pista dura - cubierta'};
  if(c.surfaceEn==='Clay') return {en:'Clay - Outdoor',es:'Tierra batida - exterior'};
  return {en:'Hard - Outdoor',es:'Pista dura - exterior'};
}

// --- durations & opening hours -------------------------------------------------
function durationLabel(min){
  const h=Math.floor(min/60), m=min%60;
  if(isES()){
    if(h===0) return m+' minutos';
    if(m===0) return h===1?'1 hora':h+' horas';
    return (h===1?'1 hora':h+' horas')+' y '+m+' minutos';
  }
  if(h===0) return m+' minutes';
  if(m===0) return h===1?'1 hour':h+' hours';
  return (h===1?'1 hour':h+' hours')+' '+m+' minutes';
}
const TRAINING_TYPES={
  private:{es:'Clase privada',en:'Private 1-on-1'},
  group:{es:'Sesión grupal',en:'Group session'},
  junior:{es:'Academia junior',en:'Junior academy'},
  performance:{es:'Rendimiento',en:'Performance'},
  beginner:{es:'Iniciación',en:'Beginner'},
  match:{es:'Preparación partido',en:'Match preparation'}
};
function trainingTypeLabel(v){
  return parseTraining(v).map(k=>{const t=TRAINING_TYPES[k];return t?(isES()?t.es:t.en):k}).join(' + ');
}
// Local Date for a booking start; "24:00" rolls over to 00:00 of the next day.
function bookingStartDate(iso,time){
  const [y,m,d]=String(iso).split('-').map(Number), h=timeToH(time);
  return new Date(y,m-1,d,Math.floor(h+1e-9),Math.round((h-Math.floor(h+1e-9))*60));
}
// End of a session: { endDisplay: 'HH:MM', endDateStr: ISO date if it ends on a later day, else null }
function calcEndTime(time,durMin,iso){
  const end=timeToH(time)+(durMin||60)/60;
  if(end<=24+1e-9) return {endDisplay:end>=24-1e-9?CLOSING_TIME:hToTime(end),endDateStr:null};
  const next=bookingStartDate(iso,'00:00'); next.setDate(next.getDate()+1);
  return {endDisplay:hToTime(end-24),endDateStr:dateToIso(next)};
}
// ---------------------------------------------------------------------------
// DATE PICKER – shared component used by every booking date field.
// Supports calendar selection and manual DD/MM/YYYY entry, synchronized.
// ---------------------------------------------------------------------------
function formatDisplayDate(iso){ // YYYY-MM-DD → DD/MM/YYYY
  if(!iso) return '';
  const m=String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!m) return iso;
  return `${m[3]}/${m[2]}/${m[1]}`;
}
// Local calendar date as YYYY-MM-DD. toISOString() converts to UTC and can
// shift the day by one in positive timezones.
function dateToIso(d){
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function parseDisplayDate(str){ // DD/MM/YYYY → YYYY-MM-DD or null
  if(!str) return null;
  const m=String(str).trim().match(/^(\d{1,2})[\/.\- ](\d{1,2})[\/.\- ](\d{4})$/);
  if(!m) return null;
  const d=parseInt(m[1],10), mo=parseInt(m[2],10), y=parseInt(m[3],10);
  const date=new Date(y,mo-1,d);
  if(date.getFullYear()!==y||date.getMonth()+1!==mo||date.getDate()!==d) return null;
  // permitted booking range: today to +90 days
  const today=new Date(); today.setHours(0,0,0,0);
  const max=new Date(today); max.setDate(max.getDate()+90);
  if(date<today||date>max) return null;
  return `${y}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
}
function isValidBookingDate(iso){
  const match=String(iso||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(!match) return false;
  const [y,m,d]=match.slice(1).map(Number);
  const parsed=new Date(y,m-1,d);
  if(parsed.getFullYear()!==y||parsed.getMonth()+1!==m||parsed.getDate()!==d) return false;
  const today=new Date(); today.setHours(0,0,0,0);
  const max=new Date(today); max.setDate(max.getDate()+90);
  parsed.setHours(0,0,0,0);
  return parsed>=today&&parsed<=max;
}
// Calendar popup state
let datePickerState={target:null,onSelect:null,view:null};
function closeDatePicker(){
  const el=document.getElementById('datePickerPopup');
  if(el) el.remove();
  if(datePickerState.outside){document.removeEventListener('mousedown',datePickerState.outside);}
  datePickerState={target:null,onSelect:null,view:null,outside:null};
}
function renderDatePicker(target,onSelect,viewDate){
  const keepView=viewDate||datePickerState.view||new Date();
  closeDatePicker();
  datePickerState={target,onSelect,view:new Date(keepView.getFullYear(),keepView.getMonth(),1),outside:null};
  const view=datePickerState.view;
  const y=view.getFullYear(), m=view.getMonth();
  const firstDay=new Date(y,m,1).getDay(); // 0=Sun
  const daysInMonth=new Date(y,m+1,0).getDate();
  const today=new Date(); today.setHours(0,0,0,0);
  const selectedIso=target.value? (target.value.match(/^\d{4}-\d{2}-\d{2}$/) ? target.value : parseDisplayDate(target.value)) : '';
  const monthNamesES=['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
  const monthNamesEN=['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'];
  const dayNamesES=['LU','MA','MI','JU','VI','SÁ','DO'];
  const dayNamesEN=['MO','TU','WE','TH','FR','SA','SU'];
  const dn=isES()?dayNamesES:dayNamesEN;
  const mn=isES()?monthNamesES:monthNamesEN;
  const prevMonth=m===0?new Date(y-1,11,1):new Date(y,m-1,1);
  const nextMonth=m===11?new Date(y+1,0,1):new Date(y,m+1,1);
  const header=isES()?'Seleccionar fecha':'Select date';
  const prevL=isES()?'–':'–';
  const nextL=isES()?'–':'–';
  let html=`
    <div class="date-picker-popup" id="datePickerPopup">
      <div class="date-picker__header">
        <button class="date-picker__nav" onclick="datePickerNav(-1)">${prevL}</button>
        <strong class="date-picker__month">${mn[m]} ${y}</strong>
        <button class="date-picker__nav" onclick="datePickerNav(1)">${nextL}</button>
      </div>
      <div class="date-picker__grid">
        ${dn.map(d=>`<div class="date-picker__weekday">${d}</div>`).join('')}
        ${(()=>{
          let cells='';
          for(let i=0;i<firstDay;i++) cells+='<div class="date-picker__day empty"></div>';
          for(let d=1;d<=daysInMonth;d++){
            const iso=`${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
            const dateObj=new Date(y,m,d); dateObj.setHours(0,0,0,0);
            const isToday=dateObj.getTime()===today.getTime();
            const isSelected=iso===selectedIso;
            const inRange=isValidBookingDate(iso);
            const cls=['date-picker__day', isToday?'today':'', isSelected?'selected':'', inRange?'':'disabled'].join(' ').trim();
            cells+=inRange?`<div class="${cls}" onclick="datePickerSelect('${iso}')">${d}</div>`:`<div class="${cls}">${d}</div>`;
          }
          return cells;
        })()}
      </div>
      <div class="date-picker__footer">
        <span class="date-picker__hint">${isES()?'Formato DD/MM/AAAA':'Format DD/MM/YYYY'}</span>
        <button class="date-picker__close" onclick="closeDatePicker()">${isES()?'Cerrar':'Close'}</button>
      </div>
    </div>`;
  // Reuse the existing wrapper created by attachDatePicker. Re-wrapping on every
  // month change used to push the form layout around.
  let wrapper=target.parentNode;
  if(!wrapper||!wrapper.classList||!wrapper.classList.contains('date-field-wrap')){
    wrapper=document.createElement('div');
    wrapper.className='date-field-wrap';
    wrapper.style.position='relative';
    wrapper.style.display='inline-block';
    target.parentNode.insertBefore(wrapper,target);
    wrapper.appendChild(target);
  }
  const popup=document.createElement('div');
  popup.id='datePickerPopup';
  popup.className='date-picker-popup';
  // Fixed positioning keeps the calendar a true overlay: it never changes the
  // form's size, position or scrollbars.
  popup.style.position='fixed';
  popup.style.zIndex='1200';
  popup.innerHTML=html.replace(/^<div class="date-picker-popup" id="datePickerPopup">/,'').replace(/<\/div>$/,'');
  document.body.appendChild(popup);
  const rect=target.getBoundingClientRect();
  const pw=popup.offsetWidth, ph=popup.offsetHeight;
  let top=rect.bottom+6;
  if(top+ph>window.innerHeight-8) top=Math.max(8,rect.top-ph-6);
  const left=Math.max(8,Math.min(rect.left,window.innerWidth-pw-8));
  popup.style.top=top+'px';
  popup.style.left=left+'px';
  // close when clicking outside both the field and the calendar
  setTimeout(()=>{
    const closeOnOutside=function(e){
      if(!wrapper.contains(e.target)&&!popup.contains(e.target)){closeDatePicker();}
    };
    datePickerState.outside=closeOnOutside;
    document.addEventListener('mousedown',closeOnOutside);
  },50);
}
function datePickerNav(delta){
  const v=datePickerState.view||new Date();
  const next=new Date(v.getFullYear(),v.getMonth()+delta,1);
  renderDatePicker(datePickerState.target,datePickerState.onSelect,next);
}
function datePickerSelect(iso){
  if(!isValidBookingDate(iso)) return;
  const target=datePickerState.target;
  target.value=iso; // internal ISO
  if(datePickerState.onSelect) datePickerState.onSelect(iso);
  closeDatePicker();
}
// Attach calendar icon to a date input: converts <input type="date"> to a
// text field (DD/MM/YYYY) with a clickable calendar icon, syncs both ways.
function attachDatePicker(inputEl,onChange){
  if(inputEl.dataset.datePickerAttached) return;
  inputEl.dataset.datePickerAttached='1';
  const container=document.createElement('span');
  container.className='date-field-wrap';
  container.style.position='relative';
  container.style.display='inline-flex';
  container.style.alignItems='center';
  inputEl.parentNode.insertBefore(container,inputEl);
  container.appendChild(inputEl);
  // switch to text input for manual DD/MM/YYYY
  const textInput=document.createElement('input');
  textInput.type='text';
  textInput.id=inputEl.id+'-text';
  textInput.placeholder=isES()?'DD/MM/AAAA':'DD/MM/YYYY';
  textInput.value=formatDisplayDate(inputEl.value);
  textInput.className=inputEl.className;
  textInput.style.width='100%';
  textInput.style.padding='10px';
  textInput.style.background='var(--surface-table)';
  textInput.style.border='1px solid '+ (inputEl.value?'var(--accent)':'var(--line)');
  textInput.style.color='white';
  textInput.style.fontSize='13px';
  textInput.style.borderRadius='var(--radius)';
  inputEl.style.display='none';
  container.appendChild(textInput);
  const icon=document.createElement('button');
  icon.type='button';
  icon.className='date-picker-icon';icon.setAttribute('aria-label',tr('Elegir fecha','Pick a date'));
  icon.innerHTML='<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" viewBox="0 0 24 24"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
  icon.style.background='transparent';
  icon.style.border='none';
  icon.style.color='var(--muted)';
  icon.style.cursor='pointer';
  icon.style.padding='6px';
  icon.style.marginLeft='8px';
  icon.onclick=(e)=>{e.preventDefault();e.stopPropagation();if(document.getElementById('datePickerPopup')&&datePickerState.target===textInput){closeDatePicker();return;}renderDatePicker(textInput,(iso)=>{delete textInput.dataset.invalidDate;textInput.setAttribute('aria-invalid','false');textInput.value=formatDisplayDate(iso);inputEl.value=iso;if(typeof onChange==='function') onChange(iso);else if(typeof qbSet==='function') qbSet('date',iso);});};
  container.appendChild(icon);
  // manual entry: digits only, auto-slashes, applied as soon as 8 digits are typed
  textInput.inputMode='numeric'; textInput.maxLength=10; textInput.autocomplete='off';
  const commit=(final)=>{
    const iso=parseDisplayDate(textInput.value);
    if(iso){ delete textInput.dataset.invalidDate;textInput.setAttribute('aria-invalid','false');inputEl.value=iso; textInput.value=formatDisplayDate(iso); textInput.style.borderColor='var(--accent)'; if(typeof onChange==='function') onChange(iso);else if(typeof qbSet==='function') qbSet('date',iso); return; }
    inputEl.value=''; textInput.dataset.invalidDate='1';textInput.setAttribute('aria-invalid','true');textInput.style.borderColor='var(--accent2)';
    if(typeof onChange==='function') onChange(''); else if(typeof qbSet==='function') qbSet('date','');
    if(final) toast(isES()?'Introduce una fecha válida (hoy a 90 días).':'Enter a valid date (today to 90 days).');
  };
  textInput.addEventListener('input',()=>{
    const d=textInput.value.replace(/\D/g,'').slice(0,8);
    textInput.value=d.length>4?d.slice(0,2)+'/'+d.slice(2,4)+'/'+d.slice(4):d.length>2?d.slice(0,2)+'/'+d.slice(2):d;
    if(d.length===8) commit(false); else { delete textInput.dataset.invalidDate; textInput.setAttribute('aria-invalid','false'); }
  });
  textInput.onchange=()=>{ if(textInput.value) commit(true); };
  textInput.onfocus=()=>{ textInput.style.borderColor='var(--accent)'; };
  textInput.onblur=()=>{ const iso=parseDisplayDate(textInput.value); textInput.style.borderColor=textInput.dataset.invalidDate==='1'?'var(--accent2)':'var(--line)'; if(iso&&isValidBookingDate(iso)) textInput.setAttribute('aria-invalid','false'); };
  // sync when programmatic change happens
  const origOnChange=inputEl.onchange;
  inputEl.onchange=(e)=>{ textInput.value=formatDisplayDate(inputEl.value); textInput.style.borderColor=inputEl.value?'var(--accent)':'var(--line)'; if(origOnChange)origOnChange(e); };
}
// Start times include 24:00. The final slot is an explicit overnight start;
// court availability checks include bookings on the adjoining calendar day.
// Start times that exist in the day but cannot hold `durMin` before the 24:00 closing (shown disabled, never silently hidden)
function lateStartTimes(durMin){return bookingStartTimes(30).filter(t=>!isClosingTime(t)&&!fitsOpeningHours(t,durMin))}
function lateStartsHtml(durMin,coachStyle){
  const late=lateStartTimes(durMin); if(!late.length) return '';
  const why=isES()?'No cabe antes del cierre (24:00)':'Does not fit before closing (24:00)';
  const note=`<p class="slot-note">${isES()?`Con ${durationLabel(durMin)} la última hora de inicio es las ${hToTime(CLOSE_HOUR-durMin/60)}: el club cierra a las 24:00. Las horas siguientes aparecen desactivadas.`:`With ${durationLabel(durMin)} the last start time is ${hToTime(CLOSE_HOUR-durMin/60)}: the club closes at 24:00. Later times are shown disabled.`}</p>`;
  return {note,html:late.map(t=>coachStyle?`<div class="coach-slot unavailable is-disabled" title="${why}"><span>${t}</span></div>`:`<div class="slot is-disabled" title="${why}" aria-disabled="true">${t}</div>`).join('')};
}
function bookingStartTimes(durMin,stepMin=30){
  const dur=(durMin||60)/60, out=[], step=stepMin/60;
  for(let t=OPEN_HOUR;t<CLOSE_HOUR-1e-9;t+=step) out.push(hToTime(Math.round(t*100)/100));
  out.push(CLOSING_TIME);
  return out;
}


// ---- input restrictions: only realistic characters can be typed
const NAME_BAD=/[^\p{L}\p{M}' .\-]/gu, PHONE_BAD=/[^\d+()\- ]/g;
document.addEventListener('input',e=>{
  const el=e.target; if(!el||!el.id) return;
  const id=el.id; let v=el.value, n=v;
  if(id==='aName'||id==='contactName'||id==='payName'||id==='profName') n=v.replace(NAME_BAD,'').replace(/\s{2,}/g,' ').slice(0,60);
  else if(id==='contactPhone'||id==='profPhone') n=v.replace(PHONE_BAD,'').slice(0,20);
  else if(id==='aEmail'||id==='contactEmail') n=v.replace(/[\s,;<>"'()\\]/g,'').slice(0,100);
  else if(id==='contactMessage') n=v.slice(0,1000);
  if(n!==v) el.value=n;
});
function isRealName(v){return /^\p{L}[\p{L}\p{M}' .\-]{1,59}$/u.test((v||'').trim())}
function isRealPhone(v){const d=(v||'').replace(/\D/g,'');return d.length>=9&&d.length<=15}

// ---------------------------------------------------------------- PAYMENT
// Payment is SIMULATED: no payment provider is connected. Card details are validated
// in the browser only and are never stored, logged or sent anywhere.
const DECLINE_TEST_CARD='4000000000000002';
const PROCESSING_MS=1400;
let paymentBusy=false;
function fmtEur(n){return '€'+(Number.isInteger(n)?n:n.toFixed(2))}
function setPayMode(m){
  if(paymentBusy||!PAY_MODES.includes(m)) return;
  bookingState.pay=m;
  renderBooking();
}
function setPayMethod(m){
  if(paymentBusy||!PAY_METHODS.includes(m)) return;
  bookingState.payMethod=m;
  renderBooking();
}
function payMethodButtons(current){
  const cur=PAY_METHODS.includes(current)?current:'card';
  const labels=[['card',isES()?'Tarjeta':'Card'],['apple','Apple Pay'],['google','Google Pay']];
  return labels.map(([k,l])=>`<button type="button" role="radio" aria-checked="${cur===k}" class="pay-method${cur===k?' active':''}" onclick="setPayMethod('${k}')">${l}</button>`).join('');
}
function fmtCardNumber(el){el.value=el.value.replace(/\D/g,'').slice(0,19).replace(/(\d{4})(?=\d)/g,'$1 ')}
function fmtCardExp(el){let v=el.value.replace(/\D/g,'').slice(0,4);if(v.length>=3)v=v.slice(0,2)+'/'+v.slice(2);el.value=v}
function fmtCardCvc(el){el.value=el.value.replace(/\D/g,'').slice(0,4)}
function luhnOk(d){
  let sum=0,alt=false;
  for(let i=d.length-1;i>=0;i--){let n=+d[i];if(alt){n*=2;if(n>9)n-=9}sum+=n;alt=!alt}
  return d.length>=13&&sum%10===0;
}
function validateCard(){
  const val=id=>(document.getElementById(id)?.value||'').trim();
  const digits=val('payNumber').replace(/\D/g,'');
  const errors={};
  if(val('payName').length<2) errors.name=isES()?'Introduce el nombre del titular':'Enter the cardholder name';
  if(digits.length<13||digits.length>19||!luhnOk(digits)) errors.number=isES()?'Número de tarjeta no válido':'Invalid card number';
  const m=/^(\d{2})\/(\d{2})$/.exec(val('payExp'));
  const mm=m?+m[1]:0, yy=m?2000+ +m[2]:0, now=new Date();
  if(!m||mm<1||mm>12||new Date(yy,mm,1)<=new Date(now.getFullYear(),now.getMonth(),1)) errors.exp=isES()?'Fecha de caducidad no válida':'Invalid expiry date';
  if(!/^\d{3,4}$/.test(val('payCvc'))) errors.cvc=isES()?'CVC no válido':'Invalid CVC';
  return {ok:Object.keys(errors).length===0,errors,digits};
}
function showCardErrors(errors){
  [['name','payName','payErrName'],['number','payNumber','payErrNumber'],['exp','payExp','payErrExp'],['cvc','payCvc','payErrCvc']].forEach(([k,inp,err])=>{
    const i=document.getElementById(inp), e=document.getElementById(err);
    if(i) i.setAttribute('aria-invalid',errors[k]?'true':'false');
    if(e) e.textContent=errors[k]||'';
  });
  const first=['payName','payNumber','payExp','payCvc'].find((id,n)=>errors[['name','number','exp','cvc'][n]]);
  if(first) document.getElementById(first)?.focus();
}
function showPayError(msg){const e=document.getElementById('payFormError');if(e)e.textContent=msg||''}
function setPaymentBusy(busy){
  paymentBusy=busy;
  const b=document.getElementById('payConfirmBtn');
  if(b){
    b.disabled=busy;
    b.classList.toggle('is-loading',busy);
    if(busy){b.dataset.label=b.textContent;b.textContent=isES()?'PROCESANDO…':'PROCESSING…'}
    else if(b.dataset.label){b.textContent=b.dataset.label}
  }
  document.querySelectorAll('#bookingBody .pay-option,#bookingBody .pay-method').forEach(x=>x.disabled=busy);
}
function paymentStateLabel(b){
  const st=b.payment?b.payment.state:'paid';
  const es={paid:'Pagado',deposit:'Señal pagada',onsite:'Pago en el club'};
  const en={paid:'Paid',deposit:'Deposit paid',onsite:'Pay at the club'};
  return (isES()?es:en)[st]||'';
}
function paymentMethodLabel(p){
  if(!p||p.method==='onsite') return isES()?'En el club':'At the club';
  if(p.method==='apple') return 'Apple Pay';
  if(p.method==='google') return 'Google Pay';
  return (isES()?'Tarjeta':'Card')+(p.last4?' •••• '+p.last4:'');
}

let coachBookings=[]; // coach sessions are ordinary bookings (see bookings[].coach)

// AI-generated schedule: deterministic per coach, driven by the shared occupancy
// occupancy generator so every interface sees the same availability.
function getCoachDaySchedule(coachIdx, dateStr){
  const coach=coaches[coachIdx]; if(!coach) return null;
  const d=new Date(dateStr+'T00:00:00'); const dow=d.getDay(); // 0=Sun
  const dayNum=dow===0?7:dow; // 1=Mon..7=Sun
  if(!coach.schedule.days.includes(dayNum)) return {status:'unavailable',slots:[]};
  const slots=[];
  const {start,end,breaks}=coach.schedule;
  // real bookings take priority over background occupancy
  const realBooked=(coachBookings||[]).filter(cb=>cb.coachIdx===coachIdx&&cb.date===dateStr)
    .concat((bookings||[]).filter(b=>b.coach===coach.name&&b.date===dateStr).map(b=>({coachIdx,date:dateStr,time:b.time,duration:b.duration})));
  const bgBooked=getOccupancy().coachBookings.filter(cb=>cb.coachIdx===coachIdx&&cb.date===dateStr);
  const allBooked=realBooked.concat(bgBooked);
  const isTaken=(h)=>allBooked.some(cb=>{
    const f=timeToH(cb.time);
    const t=f+(parseInt(cb.duration,10)||60)/60;
    return h>=f-1e-9&&h<t-1e-9;
  });
  for(let h=start;h<end;h+=0.5){
    const isBreak=breaks.some(b=>h>=b[0]&&h<b[1]);
    let status;
    if(isBreak) status='break';
    else if(isTaken(h)) status='booked';
    else status='available';
    slots.push({time:`${String(Math.floor(h)).padStart(2,'0')}:${String(h%1?30:0).padStart(2,'0')}`,h,status});
  }
  return {status:'working',slots};
}
function getCoachNextAvailable(coachIdx){
  const today=new Date();
  for(let i=0;i<14;i++){
    const d=new Date(today); d.setDate(d.getDate()+i);
    const ds=dateToIso(d);
    const sched=getCoachDaySchedule(coachIdx,ds);
    if(sched&&sched.status==='working'){
      const free=sched.slots.find(s=>s.status==='available'&&isCourtAvailableAt(ds,s.time,60));
      if(free) return {date:ds,time:free.time,label:i===0?(isES()?'Hoy':'Today'):i===1?(isES()?'Mañana':'Tomorrow'):ds};
    }
  }
  return null;
}
// Compact availability ranges for coach cards (next 3 days)
function getCoachCompactAvailability(coachIdx){
  const today=new Date();
  const days=[];
  const dayNamesES=['HOY','MAÑANA','PASADO MAÑANA'];
  const dayNamesEN=['TODAY','TOMORROW','DAY AFTER TOMORROW'];
  for(let i=0;i<3;i++){
    const d=new Date(today); d.setDate(d.getDate()+i);
    const ds=dateToIso(d);
    const sched=getCoachDaySchedule(coachIdx,ds);
    if(!sched||sched.status!=='working'){days.push({label:isES()?dayNamesES[i]:dayNamesEN[i],ranges:[]});continue;}
    // group consecutive available slots into ranges
    const ranges=[]; let start=null; let prevEnd=null;
    const formatHour=h=>`${String(Math.floor(h+1e-9)).padStart(2,'0')}:${Math.abs(h-Math.floor(h)-0.5)<1e-9?'30':'00'}`;
    sched.slots.forEach(s=>{
      if(s.status==='available'){
        if(!start) start=s.time;
        prevEnd=s.h+0.5;
      } else {
        if(start){ranges.push(start+' – '+formatHour(prevEnd)); start=null; prevEnd=null;}
      }
    });
    if(start) ranges.push(start+' – '+formatHour(prevEnd));
    days.push({label:isES()?dayNamesES[i]:dayNamesEN[i],ranges});
  }
  return days;
}
// Full 7-day schedule for coach profile
function getCoachWeekSchedule(coachIdx){
  const today=new Date();
  const days=[];
  const dayNamesES=['LUNES','MARTES','MIÉRCOLES','JUEVES','VIERNES','SÁBADO','DOMINGO'];
  const dayNamesEN=['MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY','SUNDAY'];
  for(let i=0;i<7;i++){
    const d=new Date(today); d.setDate(d.getDate()+i);
    const ds=dateToIso(d);
    const sched=getCoachDaySchedule(coachIdx,ds);
    if(!sched||sched.status!=='working'){days.push({date:ds,label:isES()?dayNamesES[i]:dayNamesEN[i],status:'unavailable',slots:[]});continue;}
    days.push({date:ds,label:isES()?dayNamesES[i]:dayNamesEN[i],status:'working',slots:sched.slots});
  }
  return days;
}
// Coach availability must be CONTINUOUS for the whole session.
// A booking is only possible if every hour the session touches is a real,
// `available` slot of the coach – a break, a taken slot or time outside the
// coach's working hours all block it.
function coachSlotStatusAt(sched,h){
  const s=sched.slots.find(x=>Math.abs(x.h-h)<1e-9);
  return s?s.status:null; // null = outside the coach's schedule
}
function isCoachFreeContinuous(sched,time,durMin){
  if(isClosingTime(time)) return false;  // no session can start at closing time
  if(!sched||sched.status!=='working') return false;
  const start=timeToH(time), end=start+(durMin||60)/60;
  const from=Math.floor(start+1e-9), to=Math.ceil(end-1e-9);
  for(let h=from;h<to;h++){ if(coachSlotStatusAt(sched,h)!=='available') return false; }
  return end<=CLOSE_HOUR+1e-9 && start>=OPEN_HOUR-1e-9;
}
// Check if coach is available at specific date/time/duration
function isCoachAvailableAt(coachIdx,date,time,durMin){
  return isCoachFreeContinuous(getCoachDaySchedule(coachIdx,date),time,durMin);
}
// Get available coaches for a specific date/time/duration/training types (AND logic)
function getAvailableCoaches(date,time,durMin,types,pool){
  return coaches.map((c,idx)=>({coach:c,idx})).filter(({coach,idx})=>{
    if(types&&types.length>0&&!types.every(t=>coach.cats.includes(t))) return false;
    if(!isCoachAvailableAt(idx,date,time,durMin)) return false;
    return isCourtAvailableAt(date,time,durMin,pool);
  });
}
// ---------------------------------------------------------------------------
// SIMULATED OCCUPANCY – decorative layer (see SIMULATED_OCCUPANCY flag)
// Generates once, stores in localStorage, stable between reloads.
// Real confirmed bookings always take priority over background data.
// Replaceable with real backend data later.
// ---------------------------------------------------------------------------
const OCCUPANCY_KEY='lapista_occupancy';
const OCCUPANCY_PERIOD_DAYS=30;
// Set to false to show only real bookings (no decorative "busy club" slots).
const SIMULATED_OCCUPANCY=true;
function simpleRandom(seed){
  let s=seed>>>0;
  return ()=>{
    s=(s*1664525+1013904223)%4294967296;
    return s/4294967296;
  };
}
function generateOccupancy(){
  const today=new Date(); today.setHours(0,0,0,0);
  const courtBookings=[]; // {courtId,date,time,duration,reason?}
  const coachBookings=[]; // {coachIdx,date,time,duration}
  const courtRand=simpleRandom(1001);
  const coachRand=simpleRandom(2002);
  const durs=[60,90,120,150,180,210,240];
  const cDurs=[60,90,120];
  // --- Courts ---
  courts.forEach(c=>{
    for(let d=0;d<OCCUPANCY_PERIOD_DAYS;d++){
      const day=new Date(today); day.setDate(day.getDate()+d);
      const ds=dateToIso(day);
      const dow=day.getDay();
      const baseOcc=(dow===6||dow===0)?0.55:0.30;
      if(courtRand()<baseOcc){
        const nBookings=1+Math.floor(courtRand()*3);
        let cursor=8;
        for(let b=0;b<nBookings&&cursor<23.5;b++){
          const dur=durs[Math.floor(courtRand()*durs.length)];
          const maxStart=24-dur/60;
          if(maxStart<=cursor) break;
          const startH=cursor+Math.floor(courtRand()*(maxStart-cursor)*2)/2;
          const time=hToTime(startH);
          courtBookings.push({courtId:c.id,date:ds,time,duration:dur});
          cursor=startH+dur/60+0.25;
        }
      }
      // rare maintenance closure
      if(courtRand()<0.04){
        courtBookings.push({courtId:c.id,date:ds,time:'14:00',duration:120,reason:'maintenance'});
      }
    }
  });
  // --- Coaches ---
  coaches.forEach((c,ci)=>{
    for(let d=0;d<OCCUPANCY_PERIOD_DAYS;d++){
      const day=new Date(today); day.setDate(day.getDate()+d);
      const ds=dateToIso(day);
      const dow=day.getDay();
      const dayNum=dow===0?7:dow;
      if(!c.schedule.days.includes(dayNum)) continue;
      if(coachRand()<0.12) continue; // occasional day off
      const nSessions=Math.floor(coachRand()*3);
      let cursor=c.schedule.start;
      for(let s=0;s<nSessions&&cursor<c.schedule.end-0.5;s++){
        const dur=cDurs[Math.floor(coachRand()*cDurs.length)];
        const time=hToTime(cursor);
        coachBookings.push({coachIdx:ci,date:ds,time,duration:dur});
        cursor=cursor+dur/60+0.5;
      }
    }
  });
  return {generatedAt:Date.now(),periodDays:OCCUPANCY_PERIOD_DAYS,courtBookings,coachBookings};
}
function getOccupancy(){
  if(!SIMULATED_OCCUPANCY) return {generatedAt:Date.now(),periodDays:0,courtBookings:[],coachBookings:[]};
  let schedule=null;
  try{schedule=JSON.parse(sessionStorage.getItem(OCCUPANCY_KEY)||'null');}catch(e){}
  const expired=!schedule?.generatedAt||Date.now()-schedule.generatedAt>OCCUPANCY_PERIOD_DAYS*24*60*60*1000;
  if(!schedule||!schedule.courtBookings||expired){
    schedule=generateOccupancy();
    try{sessionStorage.setItem(OCCUPANCY_KEY,JSON.stringify(schedule))}catch(e){}
  }
  return schedule;
}
// ---------------------------------------------------------------------------
// CENTRAL AVAILABILITY – single source of truth for court availability.
// Homepage, top booking, coach flow and checkout all read / validate through
// these helpers; no interface keeps its own contradictory copy.
// ---------------------------------------------------------------------------
const UNREASON={
  booked:{es:'Reservada',en:'Booked'},
  maintenance:{es:'Mantenimiento',en:'Maintenance'},
  private_event:{es:'Evento privado',en:'Private event'},
  training:{es:'Sesión reservada',en:'Reserved training'},
};
// Manually configured unavailable periods (later replaceable by a real backend).
const MANUAL_UNAVAILABLE=[
  {courtId:2, date:'2026-10-07', from:'14:00', to:'16:00', reason:'maintenance'},
  {courtId:2, date:'2026-10-08', from:'09:00', to:'10:00', reason:'private_event'},
  {courtId:5, date:'2026-10-06', from:'13:00', to:'15:00', reason:'training'},
];
function getCourtUnavailability(courtId,date){
  const list=[];
  // 1. Real confirmed bookings take priority
  bookings.forEach(b=>{
    if(b.courtId===courtId&&b.date===date) list.push({date:b.date,from:b.time,to:timeToH(b.time)+(b.duration||60)/60,reason:'booked'});
  });
  // 2. Real confirmed coach bookings that use a court
  (coachBookings||[]).forEach(cb=>{
    if(cb.courtId&&cb.courtId===courtId&&cb.date===date) list.push({date:cb.date,from:cb.time,to:timeToH(cb.time)+(cb.duration||60)/60,reason:'training'});
  });
  // 3. Generated background occupancy (never overwrites real bookings)
  getOccupancy().courtBookings.filter(cb=>cb.courtId===courtId&&cb.date===date).forEach(cb=>{
    list.push({date:cb.date,from:cb.time,to:timeToH(cb.time)+(cb.duration||60)/60,reason:cb.reason||'booked'});
  });
  // 4. Manually configured unavailable periods
  MANUAL_UNAVAILABLE.forEach(u=>{ if(u.courtId===courtId&&u.date===date) list.push({date:u.date,from:u.from,to:u.to,reason:u.reason}); });
  return list;
}
function addBookingDays(date,offset){
  const d=new Date(`${date}T00:00:00`); d.setDate(d.getDate()+offset); return dateToIso(d);
}
function civilMinute(date,hours){
  const [y,m,d]=date.split('-').map(Number);
  return Date.UTC(y,m-1,d)/60000+hours*60;
}
function intervalOverlapsBooking(iv,date,startMinute,endMinute){
  const from=civilMinute(iv.date||date,timeToH(iv.from));
  const to=civilMinute(iv.date||date,typeof iv.to==='number'?iv.to:timeToH(iv.to));
  return startMinute<to&&endMinute>from;
}
function isCourtBusy(courtId,date,time,durMin){
  const start=civilMinute(date,timeToH(time));
  const end=start+(durMin||60);
  return [-1,0,1].some(offset=>{
    const day=addBookingDays(date,offset);
    return getCourtUnavailability(courtId,day).some(iv=>intervalOverlapsBooking(iv,day,start,end));
  });
}
function isCourtFree(courtId,date,time,durMin){
  // false when the session overlaps an existing booking / manual unavailability
  return !isCourtBusy(courtId,date,time,durMin);
}
function isCourtAvailableAt(date,time,durMin,pool){
  // true when at least one court of `pool` (default: all courts) is free for the full duration
  return (pool||courts).some(c=>isCourtFree(c.id,date,time,durMin));
}
function getCourtUnavailableReason(courtId,date,time,durMin){
  const start=civilMinute(date,timeToH(time)), end=start+(durMin||60);
  const hit=[-1,0,1].flatMap(offset=>{const day=addBookingDays(date,offset);return getCourtUnavailability(courtId,day);}).find(iv=>intervalOverlapsBooking(iv,iv.date||date,start,end));
  if(hit) return UNREASON[hit.reason]||UNREASON.booked;
  return null;
}
const events = [
  {titleEs:'Campeonato del club',titleEn:'Club Championships',categoryEs:'Torneo',categoryEn:'Tournament',img:'https://pp.userapi.com/c845521/v845521944/92952/Rr7hM01YuOw.jpg',descEs:'Una propuesta de competición individual y dobles para jugadores del club.',descEn:'A proposed singles and doubles competition for club players.'},
  {titleEs:'Dobles sociales',titleEn:'Social Doubles',categoryEs:'Encuentro social',categoryEn:'Social play',img:'https://images.unsplash.com/photo-1595435934249-5df7ed86e1c0?q=80&w=600&auto=format&fit=crop',descEs:'Una propuesta de partidos amistosos con rotación de parejas y niveles.',descEn:'A proposed friendly session with rotating partners and levels.'},
  {titleEs:'Jornada junior',titleEn:'Junior Tennis Day',categoryEs:'Academia junior',categoryEn:'Junior academy',img:'https://images.unsplash.com/photo-1643236948797-3e9ea9e56f69?auto=format&fit=crop&q=80&w=1000',descEs:'Una propuesta de juegos y ejercicios técnicos para jóvenes jugadores.',descEn:'A proposed day of games and technical drills for young players.'},
  {titleEs:'Clínica de tierra batida',titleEn:'Clay Court Clinic',categoryEs:'Entrenamiento',categoryEn:'Coaching',img:'https://images.unsplash.com/photo-1622279457486-62dcc4a431d6?q=80&w=600&auto=format&fit=crop',descEs:'Una propuesta de sesión técnica sobre desplazamientos y construcción del punto.',descEn:'A proposed coaching session on movement and building the point.'},
];
const reviewsData = [
  {name:'Alex',nameEn:'Alex',rating:5,textEs:'El club más bonito donde he jugado. Silencio, luz, tierra perfecta.',textEn:'The most beautiful club I have played at. Silence, light, perfect clay.'},
  {name:'Marie',nameEn:'Marie',rating:5,textEs:'Como un hotel para el tenis. Reservé en 20 segundos.',textEn:'Like a hotel for tennis. Booking took 20 seconds.'},
  {name:'Jonas',nameEn:'Jonas',rating:5,textEs:'Las pistas indoor son impecables. La iluminación es excelente.',textEn:'Indoor hard courts are immaculate. Lighting is superb.'},
  {name:'Sofía',nameEn:'Sofia',rating:5,textEs:'A mi hija le encanta la academia junior. Entrenadores pacientes y precisos.',textEn:'My daughter loves the Junior Academy. Coaches are patient and precise.'},
  {name:'David',nameEn:'David',rating:4,textEs:'La pista central es una experiencia. Merece el premium.',textEn:'Center court is an experience. Worth the premium.'},
  {name:'Lucía',nameEn:'Lucía',rating:5,textEs:'El café después del partido es mi ritual. Lujo silencioso.',textEn:'Café after match is my ritual. Quiet luxury indeed.'},
  {name:'Thomas',nameEn:'Thomas',rating:5,textEs:'Material muy cuidado. Nada de plástico innecesario.',textEn:'Equipment is well curated. No plastic junk.'},
  {name:'Emma',nameEn:'Emma',rating:5,textEs:'Reserva perfecta, entrada con QR, sin colas.',textEn:'Seamless booking, QR entry, no queues.'},
  {name:'Hugo',nameEn:'Hugo',rating:4,textEs:'Gran combinación de tierra y dura. Alterno cada semana.',textEn:'Great mix of clay and hard. I alternate weekly.'},
  {name:'Nina',nameEn:'Nina',rating:5,textEs:'Solo por la arquitectura ya merece la visita.',textEn:'Architecture alone is worth the visit.'},
  {name:'Omar',nameEn:'Omar',rating:5,textEs:'Jugué a las 22:00 – luces perfectas, aún con calor.',textEn:'Played at 22:00 – perfect lights, still warm.'},
  {name:'Clara',nameEn:'Clara',rating:5,textEs:'La membresía se amortiza en tres visitas.',textEn:'Membership pays for itself in three visits.'},
  {name:'Ethan',nameEn:'Ethan',rating:5,textEs:'Se siente privado, sin aglomeraciones. Justo lo que buscaba.',textEn:'Feels private, not crowded. Exactly what I wanted.'},
  {name:'Lea',nameEn:'Lea',rating:4,textEs:'Con Elena mejoré el saque en dos sesiones.',textEn:'Coaching with Elena improved my serve in two sessions.'},
  {name:'Marta',nameEn:'Marta',rating:5,textEs:'Seguro, limpio y bonito – traigo amigos cada semana.',textEn:'Safe, clean, beautiful – I bring friends every week.'},
  {name:'Paul',nameEn:'Paul',rating:5,textEs:'La opción de señal es muy flexible.',textEn:'Deposit option is clever. Very flexible.'},
  {name:'Sara',nameEn:'Sara',rating:5,textEs:'Las pistas son impecables y el ambiente muy tranquilo. Sin música alta.',textEn:'The courts are immaculate and the atmosphere very calm. No loud music.'},
  {name:'Ken',nameEn:'Ken',rating:5,textEs:'El sistema de reservas está al nivel de un hotel de lujo.',textEn:'Booking engine is as good as any luxury hotel.'},
  {name:'Anna',nameEn:'Anna',rating:5,textEs:'El personal recuerda tu nombre. No es común.',textEn:'Staff remember your name. Rare.'},
  {name:'Mark',nameEn:'Mark',rating:4,textEs:'Un poco premium pero se nota en la pista.',textEn:'A little premium but you feel it on court.'},
];

// demand mock data - typical occupancy per day (easily replaceable with real backend)
const demandData = {
  mon: { high:'19:00 – 21:00', low:'08:00 – 11:00', slots:[{t:'08:00',v:18},{t:'10:00',v:28},{t:'13:00',v:38},{t:'17:00',v:72},{t:'19:00',v:92},{t:'21:00',v:68}]},
  tue: { high:'18:00 – 20:00', low:'08:00 – 10:00', slots:[{t:'08:00',v:15},{t:'10:00',v:32},{t:'13:00',v:42},{t:'17:00',v:65},{t:'19:00',v:88},{t:'21:00',v:62}]},
  wed: { high:'19:00 – 21:00', low:'08:00 – 11:00', slots:[{t:'08:00',v:20},{t:'10:00',v:30},{t:'13:00',v:48},{t:'17:00',v:70},{t:'19:00',v:95},{t:'21:00',v:72}]},
  thu: { high:'19:00 – 21:00', low:'08:00 – 11:00', slots:[{t:'08:00',v:22},{t:'10:00',v:34},{t:'13:00',v:45},{t:'17:00',v:78},{t:'19:00',v:90},{t:'21:00',v:66}]},
  fri: { high:'18:00 – 21:00', low:'09:00 – 12:00', slots:[{t:'08:00',v:25},{t:'10:00',v:40},{t:'13:00',v:55},{t:'17:00',v:80},{t:'19:00',v:88},{t:'21:00',v:75}]},
  sat: { high:'10:00 – 14:00', low:'19:00 – 22:00', slots:[{t:'08:00',v:45},{t:'10:00',v:92},{t:'13:00',v:85},{t:'17:00',v:68},{t:'19:00',v:38},{t:'21:00',v:22}]},
  sun: { high:'10:00 – 13:00', low:'17:00 – 21:00', slots:[{t:'08:00',v:38},{t:'10:00',v:78},{t:'13:00',v:70},{t:'17:00',v:45},{t:'19:00',v:28},{t:'21:00',v:18}]},
};
let selectedDemandDay='mon';
let currentCoachFilter='all';

// i18n dictionary for static UI
const i18n = {
  ES: {
    'admin.dashboard':'Panel','admin.users':'Usuarios','admin.messages':'Mensajes','admin.pricing':'Precios','nav.home':'Inicio','nav.booking':'Reservar','nav.occupancy':'Ocupación','nav.contact':'Contacto','nav.courts':'Pistas','nav.coaching':'Entrenadores','nav.membership':'Membresías','nav.club':'El Club','nav.events':'Eventos','nav.login':'Iniciar sesión','nav.book':'Reservar','booking.new':'NUEVA RESERVA',
    'hero.line1':'LA','hero.line1b':'PISTA','hero.line2':'TU JUEGO','hero.sub':'Tenis premium en Godella – tierra batida, pista dura e indoor<br>abierto a diario 08:00 – 24:00','hero.cta1':'RESERVAR PISTA','hero.cta2':'DESCUBRIR EL CLUB','hero.hours':'08:00 – 24:00 · ABIERTO TODOS LOS DÍAS',
    'sections.club':'EL CLUB','sections.courts':'PISTAS','sections.booking':'RESERVA','sections.coaching':'ENTRENAMIENTO','sections.membership':'MEMBRESÍA','sections.events':'EVENTOS Y TORNEOS','sections.reviews':'OPINIONES','sections.location':'UBICACIÓN',
    'intro.headline':'Tenis,<br><em>sin</em><br>distracciones','intro.lead':'Un destino de tenis premium diseñado en torno al juego, las personas y la luz. Arquitectura, silencio y precisión – para que solo escuches la pelota.','intro.body':'Veintisiete pistas entre piedra, hormigón, palmeras y luz cálida al atardecer. Sin ruido. Sin artificios. Solo la pista, la red y tu ritmo. LA PISTA está hecha para quienes valoran el enfoque, la belleza y el tiempo bien empleado.','membership.period':'/mes',
    'stats.courts':'pistas','stats.hours':'horas al día',
    'courts.headline':'Veintisiete<br>formas de <em>jugar</em>','courts.countLabel':'Pistas','courts.desc':'De la tierra batida al aire libre bajo palmeras al indoor premium con iluminación profesional. Cada pista está calibrada para ritmo, bote y silencio.',
    'booking.find':'Encuentra tu pista','booking.check':'Consulta la disponibilidad y reserva tu pista en menos de un minuto.',
    'form.date':'Fecha','form.surface':'Superficie','form.courtType':'Tipo de pista','form.time':'Hora','form.duration':'Duración','form.selectTime':'Elige hora','form.selectDuration':'Elige duración','form.selectSurface':'Elige superficie','form.selectCourtType':'Elige tipo','form.clay':'Tierra batida','form.hard':'Pista dura','form.outdoor':'Exterior','form.indoor':'Cubierta','form.premium':'Premium','form.center':'Pista central','form.bookCourt':'RESERVAR PISTA','form.courtNumber':'Número de pista','form.selectCourt':'Elige pista','form.typeClay':'Tierra batida - exterior','form.typeHard':'Pista dura - exterior','form.typeIndoorClay':'Tierra batida - cubierta','form.typeIndoorHard':'Pista dura - cubierta','form.typePremium':'Premium - cubierta','form.typeCenter':'Pista central',
    'courts.showAll':'MOSTRAR TODO','courts.showLess':'MOSTRAR MENOS','courts.filterClay':'Tierra batida - exterior','courts.filterHard':'Pista dura - exterior','courts.filterHardIndoor':'Pista dura - cubierta','courts.filterPremium':'Premium - cubierta','courts.filterCenter':'Pista central',
    'coaching.discount':'Cuanto más larga la sesión, más barata cada hora adicional: −11 % por hora.','coaching.headline':'Juega<br><em>mejor</em>','coaching.body':'Entrenamiento individual, en grupo, junior y de rendimiento. Doce entrenadores que hablan ocho idiomas y trabajan con claridad, técnica y calma.','coaching.book':'RESERVAR ENTRENADOR',
    'coach.filterAll':'TODOS','coach.private':'Clases privadas','coach.group':'Grupos','coach.junior':'Academia junior','coach.performance':'Rendimiento','coach.beginner':'Iniciación','coach.match':'Preparación para partidos','coach.demoNote':'Disponibilidad habitual del entrenador. La reserva confirma la hora exacta.','coach.bookBtn':'RESERVAR ENTRENADOR','coach.bookTitle':'RESERVAR ENTRENADOR','coach.trainingType':'Tipo de entrenamiento','coach.moreInfo':'MÁS INFORMACIÓN','coach.stepCourt':'Pista',
    'demand.label':'DISPONIBILIDAD HABITUAL','demand.title':'Ocupación<br><em>por día</em>','demand.sub':'Ocupación habitual por franja horaria. La disponibilidad exacta se muestra al reservar.','demand.high':'ALTA DEMANDA','demand.low':'BAJA DEMANDA','demand.typical':'Disponibilidad habitual',
    'day.mon':'LUNES','day.tue':'MARTES','day.wed':'MIÉRCOLES','day.thu':'JUEVES','day.fri':'VIERNES','day.sat':'SÁBADO','day.sun':'DOMINGO',
    'facilities.hero':'Un club hecho para el juego<br><em>y para las personas</em>','facility.imageAlt':'Vista aérea de varias pistas de tenis','fac.courts':'Pista central','fac.courtsD':'Aforo de 320 personas e iluminación para retransmisiones.','fac.lockers':'Vestuarios','fac.lockersD':'Duchas, toallas y taquillas para cambiarte y prepararte.','fac.loungeD':'Café, zumos naturales, comidas ligeras, copa tras el partido.','fac.academy':'Academia','fac.academyD':'Entrenamiento para todos los niveles y edades.','fac.parkingD':'Parking cubierto y Wi-Fi de alta velocidad en todo el club.',
    'membership.headline':'Forma parte<br><em>del club</em>','mem.popular':'MÁS ELEGIDO','mem.e1':'Prioridad en reservas','mem.e2':'Tarifa de socio en todas las pistas','mem.e4':'Eventos de la comunidad',
    'contact.title':'Contacto','contact.name':'Nombre','contact.email':'Correo electrónico','contact.phone':'Teléfono','contact.message':'Mensaje','contact.send':'ENVIAR MENSAJE','contact.topic':'Motivo de contacto','contact.topicGeneral':'Consulta general','contact.topicBooking':'Reserva de pista','contact.topicCoaching':'Entrenamiento','contact.topicMembership':'Membresía','contact.topicEvents':'Eventos',
    'dur.30':'30 minutos','dur.60':'1 hora','dur.90':'1 hora y 30 minutos','dur.120':'2 horas','dur.150':'2 horas y 30 minutos','dur.180':'3 horas','dur.210':'3 horas y 30 minutos','dur.240':'4 horas',
    'cta.headline':'Tu pista te<br><em>espera</em>','cta.sub':'Elige entre 27 pistas, consulta los horarios y reserva en línea.','cta.btn':'RESERVAR PISTA','cta.meta':'Reserva en línea · Pago en el club o por adelantado',
    'footer.privacy':'Privacidad','footer.terms':'Términos','footer.cancel':'Política de cancelación','footer.cookies':'Cookies',
    'booking.modalTitle':'RESERVAR PISTA','steps.date':'Fecha','steps.time':'Hora','steps.duration':'Duración','steps.surface':'Tipo de pista','steps.courtType':'Tipo de pista','steps.court':'Número de pista','steps.pay':'Pago','steps.coach':'Entrenador','steps.trainingType':'Tipo de sesión','booking.courtOnly':'SOLO PISTA','booking.courtCoach':'PISTA + COACH','booking.courtOnlyDesc':'Reserva una pista sin entrenador.','booking.courtCoachDesc':'Reserva pista y añade entrenador.','booking.bookWithCoach':'RESERVAR CON ENTRENADOR',
    'admin.bookings':'Reservas','dash.overview':'Resumen','dash.bookings':'Mis reservas','dash.coaching':'Entrenamiento','dash.membership':'Membresía','dash.payments':'Pagos','dash.profile':'Perfil','dash.logout':'Cerrar sesión',
    'cookie.text':'Solo usamos las cookies necesarias para tu sesión y, si lo aceptas, recordamos tu idioma.','cookie.link':'Más información','cookie.necessary':'Solo necesarias','cookie.accept':'Aceptar todas','cookie.settings':'Configurar','reviews.pause':'Pausa',
    'address.hero':'CARRER TORRES DE QUART, 1 – 46110 GODELLA, VALENCIA','address.location':'Carrer Torres de Quart, 1<br>46110 Godella, Valencia<br>España','address.mapMeta':'Carrer Torres de Quart, 1, 46110 Godella, Valencia','address.footer':'Carrer Torres de Quart, 1, 46110 Godella, Valencia, España<br>© 2026 LA PISTA Tennis Club',
  },
  EN: {
    'admin.dashboard':'Dashboard','admin.users':'Users','admin.messages':'Messages','admin.pricing':'Pricing','nav.home':'Home','nav.booking':'Booking','nav.occupancy':'Occupancy','nav.contact':'Contact','nav.courts':'Courts','nav.coaching':'Coaches','nav.membership':'Membership','nav.club':'The Club','nav.events':'Events','nav.login':'Log in','nav.book':'BOOK NOW','booking.new':'NEW BOOKING',
    'hero.line1':'LA','hero.line1b':'PISTA','hero.line2':'YOUR GAME','hero.sub':'Premium tennis in Godella – clay, hard & indoor courts<br>open daily 08:00 – 24:00','hero.cta1':'BOOK A COURT','hero.cta2':'DISCOVER THE CLUB','hero.hours':'08:00 – 24:00 · OPEN EVERY DAY',
    'sections.club':'THE CLUB','sections.courts':'COURTS','sections.booking':'BOOKING','sections.coaching':'COACHING','sections.membership':'MEMBERSHIP','sections.events':'EVENTS & TOURNAMENTS','sections.reviews':'REVIEWS','sections.location':'LOCATION',
    'intro.headline':'Tennis,<br><em>without</em><br>distraction','intro.lead':'A premium tennis destination designed around the game, the people and light. Architecture, silence and precision – so you only hear the ball.','intro.body':'Twenty-seven courts set among stone, concrete, palms and warm evening light. No clutter. No noise. Just the court, the net and your rhythm. LA PISTA is built for players who value focus, beauty and time well spent.','membership.period':'/month',
    'stats.courts':'courts','stats.hours':'hours a day',
    'courts.headline':'Twenty-seven<br>ways to <em>play</em>','courts.countLabel':'Courts','courts.desc':'From outdoor clay under palms to premium indoor hard with professional lighting. Each court is calibrated for pace, bounce and silence.',
    'booking.find':'Find your court','booking.check':'Check availability and book your court in under a minute.',
    'form.date':'Date','form.surface':'Surface','form.courtType':'Court type','form.time':'Time','form.duration':'Duration','form.selectTime':'Choose time','form.selectDuration':'Choose duration','form.selectSurface':'Choose surface','form.selectCourtType':'Choose type','form.clay':'Clay - Outdoor','form.hard':'Hard - Outdoor','form.outdoor':'Outdoor','form.indoor':'Hard - Indoor','form.premium':'Premium - Indoor','form.center':'Center Court','form.bookCourt':'BOOK A COURT','form.courtNumber':'Court number','form.selectCourt':'Choose a court','form.typeClay':'Clay - Outdoor','form.typeHard':'Hard - Outdoor','form.typeIndoorClay':'Clay - Indoor','form.typeIndoorHard':'Hard - Indoor','form.typePremium':'Premium - Indoor','form.typeCenter':'Center Court',
    'courts.showAll':'SHOW ALL','courts.showLess':'SHOW LESS','courts.filterClay':'Clay - Outdoor','courts.filterHard':'Hard - Outdoor','courts.filterHardIndoor':'Hard - Indoor','courts.filterPremium':'Premium - Indoor','courts.filterCenter':'Center Court',
    'coaching.discount':'The longer the session, the cheaper each extra hour: 11% off per hour.','coaching.headline':'Play<br><em>better</em>','coaching.body':'Individual, group, junior and performance coaching. Twelve coaches across eight languages, with a shared focus on clear instruction, sound technique and calm.','coaching.book':'BOOK A COACH',
    'coach.filterAll':'ALL','coach.private':'Private','coach.group':'Group','coach.junior':'Junior Academy','coach.performance':'Performance','coach.beginner':'Beginner','coach.match':'Match Preparation','coach.demoNote':'Usual coach availability. Your booking confirms the exact time.','coach.bookBtn':'BOOK COACH','coach.bookTitle':'BOOK COACH','coach.trainingType':'Training type','coach.moreInfo':'MORE INFORMATION','coach.stepCourt':'Court',
    'demand.label':'TYPICAL AVAILABILITY','demand.title':'Occupancy<br><em>by day</em>','demand.sub':'Typical occupancy by time of day. Exact availability is shown when you book.','demand.high':'HIGH DEMAND','demand.low':'LOW DEMAND','demand.typical':'Typical availability',
    'day.mon':'MONDAY','day.tue':'TUESDAY','day.wed':'WEDNESDAY','day.thu':'THURSDAY','day.fri':'FRIDAY','day.sat':'SATURDAY','day.sun':'SUNDAY',
    'facilities.hero':'A club made for the game<br><em>and the people</em>','facility.imageAlt':'Aerial view of several tennis courts','fac.courts':'Center court','fac.courtsD':'320 seats and lighting prepared for broadcasts.','fac.lockers':'Changing rooms','fac.lockersD':'Showers, towels and lockers to get ready before or after play.','fac.loungeD':'Coffee, fresh juice, light meals, post-match drinks.','fac.academy':'Academy','fac.academyD':'Coaching for every level, every age.','fac.parkingD':'Covered parking, high-speed Wi-Fi throughout.',
    'membership.headline':'Be part<br><em>of the club</em>','mem.popular':'MOST CHOSEN','mem.e1':'Booking priority','mem.e2':'Member pricing on all courts','mem.e4':'Community events',
    'contact.title':'Contact','contact.name':'Name','contact.email':'Email','contact.phone':'Phone','contact.message':'Message','contact.send':'SEND MESSAGE','contact.topic':'Enquiry type','contact.topicGeneral':'General enquiry','contact.topicBooking':'Court booking','contact.topicCoaching':'Coaching','contact.topicMembership':'Membership','contact.topicEvents':'Events',
    'dur.30':'30 minutes','dur.60':'1 hour','dur.90':'1 hour 30 minutes','dur.120':'2 hours','dur.150':'2 hours 30 minutes','dur.180':'3 hours','dur.210':'3 hours 30 minutes','dur.240':'4 hours',
    'cta.headline':'Your court is<br><em>waiting</em>','cta.sub':'Choose from 27 courts, check the times and book online.','cta.btn':'BOOK A COURT','cta.meta':'Book online · Pay at the club or in advance',
    'footer.privacy':'Privacy','footer.terms':'Terms','footer.cancel':'Cancellation policy','footer.cookies':'Cookies',
    'booking.modalTitle':'BOOK A COURT','steps.date':'Date','steps.time':'Time','steps.duration':'Duration','steps.surface':'Court type','steps.courtType':'Court type','steps.court':'Court number','steps.pay':'Pay','steps.coach':'Coach','steps.trainingType':'Training type','booking.courtOnly':'COURT ONLY','booking.courtCoach':'COURT + COACH','booking.courtOnlyDesc':'Book a court without a coach.','booking.courtCoachDesc':'Book a court and add a coach to the same session.','booking.bookWithCoach':'BOOK WITH A COACH',
    'admin.bookings':'Bookings','dash.overview':'Overview','dash.bookings':'My Bookings','dash.coaching':'Coaching','dash.membership':'Membership','dash.payments':'Payments','dash.profile':'Profile','dash.logout':'Log out',
    'cookie.text':'We only use the cookies needed for your session and, if you accept, remember your language.','cookie.link':'More information','cookie.necessary':'Necessary only','cookie.accept':'Accept all','cookie.settings':'Settings','reviews.pause':'Pause',
    'address.hero':'CARRER TORRES DE QUART, 1 – 46110 GODELLA, VALENCIA','address.location':'Carrer Torres de Quart, 1<br>46110 Godella, Valencia<br>Spain','address.mapMeta':'Carrer Torres de Quart, 1, 46110 Godella, Valencia','address.footer':'Carrer Torres de Quart, 1, 46110 Godella, Valencia, Spain<br>© 2026 LA PISTA Tennis Club',
  }
};
Object.assign(i18n.ES,{
  'courts.hint':'Selecciona una categoría para reservar. Las 27 pistas siguen disponibles en el sistema de reservas.',
  'courts.bookType':'RESERVAR ESTE TIPO →',
  'mem.c1':'Reserva prioritaria + 7 días','mem.c2':'Mejor tarifa en pista','mem.c3':'20% de descuento en entrenamiento','mem.c4':'Acceso indoor premium','mem.c5':'Sociales mensuales',
  'mem.p1':'Todo lo de Club','mem.p2':'30% en entrenamiento','mem.p3':'Prioridad pista central','mem.p4':'Inscripción a torneos incluida',
  'mem.joinEssential':'UNIRSE A ESSENTIAL','mem.joinClub':'UNIRSE A CLUB','mem.joinPerformance':'UNIRSE A PERFORMANCE',
  'fac.parking':'Parking & Wi-Fi',
  'address.daily':'a diario',
  'address.mapNote':'Fácil acceso desde Valencia',
  'footer.club':'Club','footer.info':'Info','footer.connect':'Contacto',
  'cta.headline':'La pista te<br><em>espera</em>',
  'coach.contact':'CONTACTAR CON EL ENTRENADOR','coach.contactTitle':'CONTACTO DEL ENTRENADOR','coach.phone':'Teléfono','coach.email':'Correo electrónico','coach.unavailable':'No disponible',
  'coach.bookSession':'RESERVAR UNA SESIÓN',
  'coach.noAvailable':'No hay entrenadores disponibles para esta hora.','coach.viewAll':'VER TODOS LOS ENTRENADORES','coach.contactOne':'SOLICITAR UN ENTRENADOR'
});
Object.assign(i18n.EN,{
  'courts.hint':'Choose a category to book. All 27 courts remain available in the booking system.',
  'courts.bookType':'BOOK THIS TYPE →',
  'mem.c1':'Priority booking + 7 days','mem.c2':'Best court rate','mem.c3':'20% off coaching','mem.c4':'Premium indoor access','mem.c5':'Monthly socials',
  'mem.p1':'Everything in Club','mem.p2':'30% off coaching','mem.p3':'Center court priority','mem.p4':'Tournament entry included',
  'mem.joinEssential':'JOIN ESSENTIAL','mem.joinClub':'JOIN CLUB','mem.joinPerformance':'JOIN PERFORMANCE',
  'fac.parking':'Parking & Wi-Fi',
  'address.daily':'daily',
  'address.mapNote':'Easy access from Valencia',
  'footer.club':'Club','footer.info':'Info','footer.connect':'Contact',
  'cta.headline':'The court is<br><em>waiting</em>',
    'coach.contact':'CONTACT COACH','coach.contactTitle':'COACH CONTACT','coach.phone':'Phone','coach.email':'Email','coach.unavailable':'Not available',
  'coach.bookSession':'BOOK A SESSION',
  'coach.noAvailable':'No coaches available for this time.','coach.viewAll':'VIEW ALL COACHES','coach.contactOne':'REQUEST A COACH'
});

function safeParse(key,fallback){try{const v=JSON.parse(localStorage.getItem(key)||'null');return v==null?fallback:v;}catch(e){return fallback;}}
let currentUser = null;      // set from /api/me; the session itself lives in an HttpOnly cookie
let rawBookings = [];        // as returned by the server (own bookings in full, others as busy slots only)
let bookings = [];           // rawBookings with localized court names; also what availability checks read
let lang = initialLang();
function createBookingState(){
  return {step:1,mode:'court',date:'',time:'',duration:'',surface:'',court:null,pay:'full',payMethod:'card',addons:[],coach:null,coachIdx:null,trainingType:'',returnTo:null};
}
function loadBookingState(){
  try{
    const saved=JSON.parse(sessionStorage.getItem('lapista_booking_session')||'null');
    if(!saved||typeof saved!=='object') return createBookingState();
    const state={...createBookingState(),...saved};
    state.court=courts.find(c=>c.id===Number(saved.courtId))||null;
    state.coach=saved.coachIdx!=null&&Number.isInteger(Number(saved.coachIdx))?coaches[Number(saved.coachIdx)]||null:null;
    return state;
  }catch(_){return createBookingState()}
}
function persistBookingState(){
  try{sessionStorage.setItem('lapista_booking_session',JSON.stringify({...bookingState,courtId:bookingState.court?.id||null,coach:null,court:null}))}catch(_){}
}
let bookingState = loadBookingState();
let reviewIndex=0;
let reviewTimer=null;

// Remote photos can disappear: hide a broken image instead of showing a browser error icon (the card keeps its dark background).
document.addEventListener('error',e=>{const t=e.target;if(t&&t.tagName==='IMG')t.classList.add('img-failed')},true);
const $ = s=>document.querySelector(s);
let lastFocusedElement=null;
function refreshModalState(){
  const open=!!document.querySelector('.modal.open');
  document.body.classList.toggle('modal-open',open);
  if(!open&&lastFocusedElement){
    try{lastFocusedElement.focus({preventScroll:true});}catch(e){}
    lastFocusedElement=null;
  }
}
function showModal(id){
  const el=document.getElementById(id); if(!el) return;
  if(!document.querySelector('.modal.open')) lastFocusedElement=document.activeElement;
  el.classList.add('open');
  el.setAttribute('aria-hidden','false');
  const panel=el.querySelector('.modal__panel');
  if(panel){
    panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');
    if(!panel.hasAttribute('aria-labelledby')){
      const L={bookingModal:['Reservar pista','Book a court'],authModal:['Cuenta','Account'],dashModal:['Mi cuenta','My account'],adminModal:['Administración','Administration'],coachProfileModal:['Perfil del entrenador','Coach profile'],coachContactModal:['Contacto del entrenador','Coach contact']};
      const l=L[id]; if(l) panel.setAttribute('aria-label',tr(l[0],l[1]));
    }
  }
  refreshModalState();
  const close=el.querySelector('.modal__close');
  if(close){
    close.setAttribute('aria-label',isES()?'Cerrar ventana':'Close dialog');
    setTimeout(()=>{try{close.focus({preventScroll:true});}catch(e){}},30);
  }
}
function hideModal(id){
  const el=document.getElementById(id); if(!el) return;
  el.classList.remove('open');
  el.setAttribute('aria-hidden','true');
  refreshModalState();
}
const MODAL_CLOSERS={
  coachContactModal:()=>closeCoachContact(),
  coachProfileModal:()=>closeCoachProfile(),
  adminModal:()=>closeAdmin(),
  dashModal:()=>closeDash(),
  authModal:()=>closeAuth(),
  cookieModal:()=>closeCookieSettings(),
  bookingModal:()=>closeBooking()
};
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    if(document.getElementById('datePickerPopup')){e.preventDefault();closeDatePicker();return;}
    const openModals=document.querySelectorAll('.modal.open');
    const top=openModals[openModals.length-1];
    if(top&&MODAL_CLOSERS[top.id]){e.preventDefault();MODAL_CLOSERS[top.id]();}
    return;
  }
  if(e.key==='Tab'){
    const openModals=document.querySelectorAll('.modal.open');
    const top=openModals[openModals.length-1];
    if(!top) return;
    const focusables=top.querySelectorAll('button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])');
    if(!focusables.length) return;
    const first=focusables[0], last=focusables[focusables.length-1];
    if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  }
});
function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(toast._t);toast._t=setTimeout(()=>t.classList.remove('show'),Math.max(2600,String(m).length*55))}
function hydrateBookings(){
  bookings=rawBookings.map(b=>{
    const c=courts.find(x=>x.id===b.courtId);
    return {...b,court:c?(isES()?c.name:c.nameEn):'',surface:c?(isES()?c.surface:c.surfaceEn):'',type:c?(isES()?c.type:c.typeEn):''};
  });
}
async function loadBookings(){
  try{const r=await api('GET','/api/bookings');rawBookings=r.bookings;hydrateBookings()}catch(_){/* keep last known */}
  if(typeof syncQuickBookUI==='function') syncQuickBookUI();
  const bm=document.getElementById('bookingModal');
  if(bm&&bm.classList.contains('open')&&!bookingConfirmation&&!paymentBusy) renderBooking();
}
async function initSession(){
  ['lapista_user','lapista_bookings','lapista_coach_bookings'].forEach(k=>{try{localStorage.removeItem(k)}catch(_){}});
  try{currentUser=(await api('GET','/api/me')).user}catch(_){currentUser=null}
  updateAuthUI();
  await loadBookings();
  setInterval(async()=>{if(document.hidden) return;if(currentUser){try{const u=(await api('GET','/api/me')).user;if(u&&(u.membership!==currentUser.membership||u.membershipRequest!==currentUser.membershipRequest)){currentUser=u;updateAuthUI()}}catch(_){}}loadBookings()},60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) loadBookings()});
}
function isES(){return lang==='ES'}

function applyTranslations(){
  document.documentElement.lang = isES()?'es':'en';
  document.title = isES()?'LA PISTA – Tenis premium en Godella':'LA PISTA – Premium Tennis in Godella';
  document.querySelector('meta[name="description"]').setAttribute('content', isES()?'LA PISTA es un club de tenis premium en Godella. 27 pistas – tierra batida, pista dura, indoor y pista central. Reserva tu pista 08:00–24:00.':'LA PISTA is a premium tennis destination in Valencia. 23 courts – clay, hard, indoor, center court. Book your court 08:00–24:00.');
  document.querySelectorAll('[data-i18n]').forEach(el=>{
    const k=el.getAttribute('data-i18n');
    const v=i18n[lang][k];
    if(v) el.innerHTML=v;
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach(el=>{
    const k=el.getAttribute('data-i18n-placeholder');
    const v=i18n[lang][k];
    if(v) el.placeholder=v;
  });
  document.querySelectorAll('[data-i18n-aria]').forEach(el=>{
    const k=el.getAttribute('data-i18n-aria');
    const v=i18n[lang][k];
    if(v) el.setAttribute('aria-label',v);
  });
  document.querySelectorAll('[data-i18n-alt]').forEach(el=>{
    const k=el.getAttribute('data-i18n-alt');
    const v=i18n[lang][k];
    if(v) el.setAttribute('alt',v);
  });
  // date picker text inputs: keep placeholder in sync with language
  document.querySelectorAll('input[type="text"][id$="-text"]').forEach(el=>{
    el.placeholder='DD/MM/YYYY';
  });
  $('#langSwitch').textContent = isES()?'ES / EN':'EN / ES';
  const mobileLangSwitch=$('#mobileLangSwitch');
  if(mobileLangSwitch){mobileLangSwitch.textContent=isES()?'ES / EN':'EN / ES';mobileLangSwitch.setAttribute('aria-label',isES()?'Cambiar idioma':'Change language');}
  hydrateBookings();
  // re-render dynamic sections
  renderCourtTypes();renderCourts(currentCourtFilter);renderCoaches(currentCoachFilter);renderEvents();renderAvailabilityPreview();renderReview(true);renderDemand();renderMembership();
  syncQuickBookUI();
  updateAuthUI();
  // keep any open dialog in sync with the language switch
  const bm=$('#bookingModal'); if(bm&&bm.classList.contains('open')) renderBooking();
  const cpm=$('#coachProfileModal'); if(cpm&&cpm.classList.contains('open')&&currentCoachProfileIdx!=null) openCoachProfile(currentCoachProfileIdx);
  const ccm=$('#coachContactModal'); if(ccm&&ccm.classList.contains('open')&&currentCoachContactIdx!=null) openCoachContact(currentCoachContactIdx);
  const am=$('#authModal'); if(am&&am.classList.contains('open')) renderAuth(currentAuthMode);
  const dm=$('#dashModal'); if(dm&&dm.classList.contains('open')&&currentUser) renderDash(currentDashTab);
  const adm=$('#adminModal'); if(adm&&adm.classList.contains('open')&&currentUser&&currentUser.role==='admin') renderAdmin(currentAdminTab);
}

function courtTypeFromPrice(key){
  const o=surfaceOptions.find(x=>x.key===key); const l=o?courts.filter(o.match):[];
  if(!l.length) return '';
  const min=Math.min(...l.map(c=>c.price)), max=Math.max(...l.map(c=>c.price));
  return min===max?`€${min} / h`:(isES()?`desde ${min} €`:`from €${min}`);
}
function renderCourtTypes(){
  const el=$('#courtTypes'); if(!el) return;
  const groups=[
    {es:'Al aire libre',en:'Open air',keys:['clay','hard']},
    {es:'Cubiertas',en:'Indoor',keys:['indoorClay','indoorHard']},
    {es:'Premium y central',en:'Signature',keys:['premium','center']}
  ];
  const card=c=>`
    <div class="court-type-card" role="button" tabindex="0" onclick="startCategoryBooking('${c.key}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();startCategoryBooking('${c.key}')}">
      <img src="${c.img}" alt="${isES()?c.titleEs:c.titleEn}" loading="lazy">
      <div class="court-type-card__body">
        <h4>${isES()?c.titleEs:c.titleEn}</h4>
        <p>${isES()?c.descEs:c.descEn}</p>
        <div class="meta"><span>${isES()?c.countEs:c.countEn}</span><span>${courtTypeFromPrice(c.key)}</span></div>
        <div class="court-type-card__cta">${isES()?'RESERVAR ESTE TIPO →':'BOOK THIS TYPE →'}</div>
      </div>
    </div>`;
  el.innerHTML=groups.map(g=>`<div class="court-group"><div class="court-group__label">${isES()?g.es:g.en}</div><div class="court-group__row">${g.keys.map(k=>courtTypes.find(c=>c.key===k)).filter(Boolean).map(card).join('')}</div></div>`).join('');
}
// A category card is a shortcut into the one central booking flow.
function startCategoryBooking(key){
  if(!surfaceOptions.some(o=>o.key===key)) return;
  openBooking('court');
  bookingState.surface=key;
  bookingState.court=null;
  bookingStep=stepOf('date');
  renderBooking();
}
let currentCourtFilter=null;
let courtsShowAllOpen=false;
const COURTS_PREVIEW_COUNT=6;
function courtTypeFilterKey(c){
  if(c.center) return 'center';
  if(c.premium) return 'premium';
  if(c.indoor) return c.surfaceEn==='Clay'?'clayIndoor':'hardIndoor';
  if(c.surfaceEn==='Clay') return 'clay';
  return 'hard';
}
function renderCourts(filter=null){
  currentCourtFilter=filter;
  const grid=$('#courtsGrid'); if(!grid) return;
  const filtered=courts.filter(c=>!filter||courtTypeFilterKey(c)===filter);
  // Status reference date: today unless a booking date has been chosen in the
  // quick-book block (so the cards reflect the same date the user is booking).
  const refDate=bookingState.date||dateToIso(new Date());
  // Always show all courts – no need for a separate "ALL 23" button.
  // Courts are displayed in a responsive grid: first 3 fully visible,
  // next 3 below, then fade into the background.
  const visible = filtered;
  grid.innerHTML = visible.map(c=>{
    const name=isES()?c.name:c.nameEn;
    const tl=courtTypeLabel(c);
    const typ=isES()?tl.es:tl.en;
    const badge = c.premium?'Premium':c.center?'Center Court':(isES()?'Estándar':'Standard');
    // Connected to the central availability system: check if a representative
    // slot (14:00) is free on the reference date. This reflects real-time
    // availability – courts fully booked at that time show UNAVAILABLE.
    const statusFree=isCourtFree(c.id,refDate,'14:00',60);
    const status=statusFree?'available':'unavailable';
    const statusText=isES()?(status==='available'?'DISPONIBLE':'NO DISPONIBLE'):(status==='available'?'AVAILABLE':'UNAVAILABLE');
    const statusCls=status==='available'?'available':'unavailable';
    return `
    <div class="court-card" onclick="selectCourt(${c.id})">
      <img src="${c.img}" alt="${name}">
      <div class="court-card__body">
        <h4>${name} – ${typ}</h4>
        <p>${badge}</p>
        <div class="court-card__foot">
          <span class="price">€${c.price}<span> / 60min</span></span>
          <span class="status ${statusCls}">${statusText}</span>
        </div>
      </div>
    </div>`;
  }).join('');
  // No "SHOW ALL / SHOW LESS" button – all courts are always visible.
  const wrap=$('#courtsShowAllWrap'); const btn=$('#courtsShowAllBtn');
  if(wrap) wrap.style.display='none';
  if(btn){ btn.style.display='none'; }
  if(grid) grid.classList.remove('courts-grid--preview');
}
function toggleCourtsShowAll(){
  // Kept for backward compatibility but does nothing now
}
let selectedCoachTypes=[];
function renderCoaches(filter='all'){
  const grid=$('#coachesGrid'); if(!grid) return;
  let filtered;
  if(filter==='all'&&selectedCoachTypes.length===0){
    filtered=coaches;
  } else if(filter!=='all'){
    filtered=coaches.filter(c=>selectedCoachTypes.length?selectedCoachTypes.every(t=>c.cats.includes(t)):c.cats.includes(filter));
  } else {
    // AND logic: a coach must hold EVERY selected category
    filtered=coaches.filter(c=>selectedCoachTypes.every(t=>c.cats.includes(t)));
  }
  grid.style.opacity='0';
  setTimeout(()=>{
    if(filtered.length===0){
      grid.innerHTML = `<p style="grid-column:1/-1;text-align:center;color:var(--muted);padding:24px" data-i18n="coach.empty">${isES()?'No hay entrenadores en esta categoría.':'No coaches in this category.'}</p>`;
    } else {
      grid.innerHTML = filtered.map((c,ci)=>{
        const realIdx=coaches.indexOf(c);
        const compact=getCoachCompactAvailability(realIdx);
        const compactHtml=compact.map(d=>`
          <div class="coach-avail-row">
            <span class="coach-avail-day">${d.label}</span>
            <span class="coach-avail-ranges">${d.ranges.length?d.ranges.map(r=>`<span class="rng">${r}</span>`).join(''):`<span class="rng rng--off">${isES()?'No disponible':'Unavailable'}</span>`}</span>
          </div>`).join('');
        return `
        <div class="coach-card" onclick="openCoachProfile(${realIdx})">
          <div class="coach-card__media"><img src="${c.img}" alt="${c.name}" loading="lazy"><span class="coach-card__price">€${c.price}<small>/h</small></span></div>
          <div class="coach-card__body">
            <h4>${c.name}</h4><small class="coach-card__role">${isES()?c.roleEs:c.roleEn} – ${isES()?c.specEs:c.specEn}</small>
            <div class="coach-meta"><span>${c.lang}</span></div>
            <div class="coach-avail">${compactHtml}</div>
            <button class="coach-contact" onclick="openCoachContact(${realIdx});event.stopPropagation()">${isES()?'CONTACTAR CON EL ENTRENADOR':'CONTACT COACH'}</button>
            <button class="coach-more-info" onclick="openCoachProfile(${realIdx});event.stopPropagation()">${isES()?'MÁS INFORMACIÓN':'MORE INFORMATION'}</button>
          </div>
        </div>`;
      }).join('');
    }
    grid.style.opacity='1';
    grid.style.transition='opacity .35s ease';
  },120);
}

// Coach profile modal with 7-day schedule
let currentCoachProfileIdx=null;
let coachPick=null;
let currentCoachContactIdx=null;
function coachContactDetailsMarkup(c){
  return `<div class="coach-contact-rows" aria-label="${tr('Datos de contacto','Contact details')}"><small class="coach-contact-note">${tr('Las sesiones se gestionan a través del club.','Sessions are managed through the club.')}</small>
    <div class="coach-contact-row"><span>${tr('TELÉFONO','PHONE')}</span><a href="tel:+34961004700">+34 96 100 47 00</a></div>
    <div class="coach-contact-row"><span>${tr('CORREO','EMAIL')}</span><a href="mailto:${esc(c.email)}?subject=${encodeURIComponent(tr('Clase con ','Lesson with ')+c.name)}">${esc(c.email)}</a></div>
  </div>`;
}
function openCoachProfile(idx){
  const c=coaches[idx]; if(!c) return;
  if(!coachPick||coachPick.idx!==idx) coachPick=null;
  currentCoachProfileIdx=idx;
  const next=getCoachNextAvailable(idx);
  const nextLabel=next?`${next.label} · ${next.time}`:(isES()?'No disponible':'Unavailable');
  const catLabels={private:isES()?'Privado':'Private',group:isES()?'Grupo':'Group',junior:isES()?'Junior':'Junior',performance:isES()?'Rendimiento':'Performance',beginner:isES()?'Iniciación':'Beginner',match:isES()?'Match Prep':'Match Prep'};
  const week=getCoachWeekSchedule(idx);
  const statusLabel={available:isES()?'Disponible':'Available',booked:isES()?'Reservado':'Booked',break:isES()?'Pausa':'Break',unavailable:isES()?'No disponible':'Unavailable'};
  const weekHtml=week.map(d=>{
    if(d.status==='unavailable') return `<div class="coach-week-row"><span class="coach-week-day">${d.label}</span><span class="coach-week-unavail">${isES()?'No disponible':'Unavailable'}</span></div>`;
    const slotsHtml=d.slots.map(s=>{
      const canBook=s.status==='available'&&fitsOpeningHours(s.time,30)&&bookingStartDate(d.date,s.time)>new Date()&&getCourtsAvailableAt(d.date,s.time,30);
      const st=canBook?'available':(s.status==='available'?'unavailable':s.status);
      return `<div class="coach-slot ${st} ${coachPick&&coachPick.idx===idx&&coachPick.date===d.date&&coachPick.time===s.time?'selected':''}" data-date="${d.date}" data-time="${s.time}" onclick="${canBook?`pickCoachSlotFromWeek(${idx},'${d.date}','${s.time}')`:''}">
        <span>${s.time}</span><span class="slot-status ${st}">${statusLabel[st]}</span>
      </div>`;
    }).join('');
    return `<div class="coach-week-row"><span class="coach-week-day">${d.label}</span><div class="coach-week-slots">${slotsHtml}</div></div>`;
  }).join('');
  $('#coachProfileBody').innerHTML=`
    <div class="coach-profile">
      <img class="coach-profile__img" src="${c.img}" alt="${c.name}">
      <div class="coach-profile__info">
        <h3>${c.name}</h3>
        <div class="role">${isES()?c.roleEs:c.roleEn} – ${isES()?c.specEs:c.specEn}</div>
        <div class="coach-profile__tags">${c.cats.map(cat=>`<span>${catLabels[cat]||cat}</span>`).join('')}</div>
        <p class="coach-profile__desc">${isES()?c.descEs:c.descEn}</p>
        <div class="coach-profile__meta">
          <span>${isES()?'Idiomas:':'Languages:'} ${c.lang}</span>
          <span>${isES()?'Experiencia:':'Experience:'} ${isES()?c.exp:c.expEn}</span>
          <span>€${c.price}/h</span>
        </div>
        ${coachContactDetailsMarkup(c)}
        <div class="coach-profile__next">${isES()?'Próxima disponibilidad:':'Next available:'} <strong>${nextLabel}</strong></div>
        <div class="coach-week">
          <div class="label" style="margin:16px 0 8px">${isES()?'DISPONIBILIDAD SEMANAL':'WEEKLY AVAILABILITY'}</div>
          <div style="max-height:280px;overflow:auto">${weekHtml}</div>
        </div>
        <div class="coach-pick" id="coachPick" aria-live="polite"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px">
          <button class="btn btn--accent" onclick="startCoachBooking(${idx})">${isES()?'RESERVAR ENTRENADOR':'BOOK COACH'}</button>
          <button class="btn btn--ghost" onclick="openCoachContact(${idx})">${isES()?'CONTACTAR CON EL ENTRENADOR':'CONTACT COACH'}</button>
        </div>
      </div>
    </div>`;
  showModal('coachProfileModal');
}
function closeCoachProfile(){hideModal('coachProfileModal')}
function openCoachContact(idx){
  const c=coaches[idx]; if(!c) return;
  currentCoachContactIdx=idx;
  $('#coachContactBody').innerHTML=`
    <div class="coach-contact-card">
      <img src="${c.img}" alt="${c.name}" loading="lazy">
      <div>
        <div class="label">${isES()?'CONTACTO DEL ENTRENADOR':'COACH CONTACT'}</div>
        <h3 id="coachContactName">${c.name}</h3>
        <div class="role">${isES()?c.roleEs:c.roleEn} – ${isES()?c.specEs:c.specEn}</div>
      </div>
      ${coachContactDetailsMarkup(c)}
      <div class="coach-contact-actions">
        <button class="btn btn--accent" onclick="closeCoachContact();startCoachBooking(${idx})">${i18n[lang]['coach.bookSession']}</button>
      </div>
    </div>`;
  showModal('coachContactModal');
}
function closeCoachContact(){hideModal('coachContactModal');}
function getCourtsAvailableAt(date,time,dur){return courts.some(c=>isCourtFree(c.id,date,time,dur))}
function coachPickCourts(p,dur){return courts.filter(c=>isCourtFree(c.id,p.date,p.time,dur))}
function coachPickDurations(p){
  return DURATIONS.filter(d=>fitsOpeningHours(p.time,d)&&isCoachAvailableAt(p.idx,p.date,p.time,d)&&coachPickCourts(p,d).length>0);
}
function pickCoachSlotFromWeek(idx,date,time){
  coachPick={idx,date,time,duration:null,courtId:null};
  const opts=coachPickDurations(coachPick);
  coachPick.duration=opts.includes(60)?60:(opts[0]||null);
  document.querySelectorAll('#coachProfileBody .coach-slot').forEach(el=>el.classList.toggle('selected',el.dataset.date===date&&el.dataset.time===time));
  renderCoachPick(true);
}
function setCoachPickDuration(d){
  if(!coachPick) return;
  coachPick.duration=d;
  if(coachPick.courtId&&!isCourtFree(coachPick.courtId,coachPick.date,coachPick.time,d)) coachPick.courtId=null;
  renderCoachPick(false);
}
function setCoachPickCourt(id){if(coachPick){coachPick.courtId=id;renderCoachPick(false)}}
function renderCoachPick(scroll){
  const box=document.getElementById('coachPick'); if(!box||!coachPick) return;
  const p=coachPick, c=coaches[p.idx], opts=coachPickDurations(p);
  if(!opts.length){box.innerHTML=`<p class="coach-pick__empty">${tr('Este horario ya no tiene pistas libres.','This time no longer has a free court.')}</p>`;return}
  if(!opts.includes(p.duration)) p.duration=opts[0];
  const free=coachPickCourts(p,p.duration);
  if(p.courtId&&!free.some(x=>x.id===p.courtId)) p.courtId=null;
  const durLabel=d=>d%60===0?(d/60)+' h':(d/60).toFixed(1).replace('.',',')+' h';
  const courtBtns=surfaceOptions.map(o=>{
    const list=free.filter(o.match); if(!list.length) return '';
    return `<div class="coach-pick__group"><span>${esc(isES()?o.es:o.en)}</span>${list.map(x=>`<button type="button" class="chip ${p.courtId===x.id?'active':''}" onclick="setCoachPickCourt(${x.id})">${esc(isES()?x.name:x.nameEn)} · €${x.price}/h</button>`).join('')}</div>`;
  }).join('');
  const court=free.find(x=>x.id===p.courtId);
  const total=court?Math.round(court.price*p.duration/60)+coachCost(c.price,p.duration):null;
  box.innerHTML=`<div class="label">${tr('TU SESIÓN','YOUR SESSION')} – ${formatDisplayDate(p.date)} · ${p.time}</div>
    <div class="coach-pick__row"><span>${tr('Duración','Duration')}</span><div>${opts.map(d=>`<button type="button" class="chip ${p.duration===d?'active':''}" onclick="setCoachPickDuration(${d})">${durLabel(d)}</button>`).join('')}</div></div>
    <div class="coach-pick__row coach-pick__row--courts"><span>${tr('Pista','Court')}</span><div>${courtBtns}</div></div>
    <div class="coach-pick__total">${court?`${tr('Total estimado','Estimated total')}: <strong>€${total}</strong> <small>(${tr('pista','court')} €${Math.round(court.price*p.duration/60)} + ${tr('entrenador','coach')} €${coachCost(c.price,p.duration)})</small>`:tr('Elige una pista para ver el total.','Choose a court to see the total.')}</div>
    <p class="coach-pick__hint">${coachDiscountNote()}</p>
    <button class="btn btn--accent" type="button" ${court?'':'disabled'} onclick="confirmCoachPick()">${tr('CONTINUAR A LA RESERVA','CONTINUE TO BOOKING')}</button>`;
  if(scroll) box.scrollIntoView({block:'nearest',behavior:'smooth'});
}
const coachDiscountNote=()=>tr('Descuento en el entrenador: −11 % por cada hora adicional.','Coaching discount: 11% off with every additional hour.');
function confirmCoachPick(){
  const p=coachPick; if(!p||!p.courtId) return;
  const c=courts.find(x=>x.id===p.courtId), coach=coaches[p.idx];
  closeCoachProfile();
  openBooking('court+coach');
  Object.assign(bookingState,{coach,coachIdx:p.idx,date:p.date,time:p.time,duration:String(p.duration),court:c,surface:surfaceKeyForCourt(c)});
  bookingState.trainingType='';
  coachPick=null;
  const next=['date','time','duration','surface','court','coach','training'].find(n=>!isStepComplete(n));
  bookingStep=next?stepOf(next):stepOf('checkout');
  renderBooking();
}
function startCoachBooking(idx){
  closeCoachProfile();
  openBooking('court+coach');
  bookingState.coach=coaches[idx]||null;
  bookingState.coachIdx=coaches[idx]?idx:null;
  if(bookingState.coach&&!trainingValid(bookingState.trainingType,bookingState.coach.cats)) bookingState.trainingType='';
  clearInvalidCourt();
  const next=['date','time','duration','surface','court','coach','training'].find(n=>!isStepComplete(n));
  bookingStep=next?stepOf(next):stepOf('checkout');
  renderBooking();
}
// ---------------------------------------------------------------------------
// SMART COACH BOOKING HELPERS
// Calculate available times, durations and courts for coach training sessions.
// ---------------------------------------------------------------------------

function timeGroupLabel(h){
  if(h<12) return isES()?'Mañana':'Morning';
  if(h<18) return isES()?'Tarde':'Afternoon';
  return isES()?'Noche':'Evening';
}
// Get bookable start times for a coach on a date.
// A time is bookable if the coach is available for at least 1 hour and
// at least one compatible court is free for that same hour.
// Times are grouped by Morning / Afternoon / Evening for display.
function renderEvents(){
  $('#eventsGrid').innerHTML = events.map(e=>`
    <div class="event-card">
      <img src="${e.img}" alt="${isES()?e.titleEs:e.titleEn}" loading="lazy">
      <div class="event-card__body">
        <div class="label event-card__status">${isES()?'PRÓXIMAMENTE · FECHA POR CONFIRMAR':'COMING SOON · DATE TO BE CONFIRMED'}</div>
        <h4>${isES()?e.titleEs:e.titleEn}</h4><p>${isES()?e.descEs:e.descEn}</p>
        <div class="event-meta"><span>${isES()?e.categoryEs:e.categoryEn}</span></div>
      </div>
    </div>`).join('');
}
// The main-page BOOKING block no longer shows an Available / Unavailable time list.
// Availability is still computed internally, it is simply not rendered here.
function renderAvailabilityPreview(){
  const el=$('#availabilityPreview');
  if(el) el.innerHTML='';
}
function renderReviewCounter(){
  const p=n=>String(n).padStart(2,'0');
  const el=$('#reviewDots'); if(el) el.innerHTML=`<b>${p(reviewIndex+1)}</b><i></i><span>${p(reviewsData.length)}</span>`;
}
function renderReview(immediate=false){
  const r=reviewsData[reviewIndex];
  const card=$('#reviewCard');
  const text=isES()?r.textEs:r.textEn;
  const name=isES()?r.name:r.nameEn;
  if(immediate||window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    card.className='review-card show';
    card.innerHTML = `<div class="stars">${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</div><blockquote>${text}</blockquote><cite data-i="${esc(name).charAt(0)}">${name}</cite>`;
    renderReviewCounter();
    return;
  }
  card.classList.remove('show');card.classList.add('exit');
  setTimeout(()=>{
    card.innerHTML = `<div class="stars">${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</div><blockquote>${text}</blockquote><cite data-i="${esc(name).charAt(0)}">${name}</cite>`;
    card.classList.remove('exit');card.classList.add('enter');
    requestAnimationFrame(()=>{ card.classList.remove('enter');card.classList.add('show');});
    renderReviewCounter();
  },300);
}
function nextReview(){ reviewIndex=(reviewIndex+1)%reviewsData.length; renderReview(); }
function prevReview(){ reviewIndex=(reviewIndex-1+reviewsData.length)%reviewsData.length; renderReview(); }

function renderDemand(){
  const daysEl=$('#demandDays'); const panel=$('#demandPanel');
  if(!daysEl||!panel) return;
  const dayKeys=['mon','tue','wed','thu','fri','sat','sun'];
  const dayLabelsES=['LUNES','MARTES','MIÉRCOLES','JUEVES','VIERNES','SÁBADO','DOMINGO'];
  const dayLabelsEN=['MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY','SUNDAY'];
  const labels=isES()?dayLabelsES:dayLabelsEN;
  daysEl.innerHTML = dayKeys.map((k,i)=>`<button class="chip ${selectedDemandDay===k?'active':''}" data-day="${k}" onclick="selectDemandDay('${k}')">${labels[i]}</button>`).join('');
  const d=demandData[selectedDemandDay];
  const highLabel=isES()?'ALTA DEMANDA':'HIGH DEMAND';
  const lowLabel=isES()?'BAJA DEMANDA':'LOW DEMAND';
  const typical=isES()?'Disponibilidad habitual':'Typical availability';
  panel.innerHTML = `
    <div class="demand-info">
      <div class="demand-badge"><span class="label" style="color:var(--accent-light);margin:0">${typical}</span></div>
      <div class="demand-highlow">
        <div><strong style="color:var(--accent-light);font-size:11px;letter-spacing:.12em">${highLabel}</strong><div style="font-family:'Cormorant Garamond',serif;font-size:22px">${d.high}</div></div>
        <div><strong style="color:var(--muted);font-size:11px;letter-spacing:.12em">${lowLabel}</strong><div style="font-family:'Cormorant Garamond',serif;font-size:22px">${d.low}</div></div>
      </div>
      <div class="demand-timeline">
        ${d.slots.map(s=>{
          const pct=s.v;
          return `<div class="demand-row"><span>${s.t}</span><span class="demand-bar" style="--fill:${pct}%"><i style="width:${pct}%"></i></span><span>${pct}%</span></div>`;
        }).join('')}
      </div>
    </div>`;
}
function selectDemandDay(day){ selectedDemandDay=day; renderDemand(); }

// ---------------------------------------------------------------------------
// Homepage quick book.
// It is the SAME booking system as the modal: the controls below are bound to
// `bookingState` directly, and they reuse bookingStartTimes(), DURATIONS,
// surfaceOptions, getCourtsForSurface() and isCourtFree(). No second logic here.
// ---------------------------------------------------------------------------
function isQuickBookReady(){
  const dur=parseInt(bookingState.duration,10);
  return !!(isValidBookingDate(bookingState.date)&&bookingState.time&&DURATIONS.includes(dur)&&fitsOpeningHours(bookingState.time,dur)&&bookingState.surface&&bookingState.court&&surfaceKeyForCourt(bookingState.court)===bookingState.surface&&isCourtFree(bookingState.court.id,bookingState.date,bookingState.time,dur));
}
function pickQuickBookValues(){
  return {date:bookingState.date,time:bookingState.time,duration:bookingState.duration,
          surface:bookingState.surface,court:bookingState.court};
}
function applyQuickBookValues(v){
  Object.assign(bookingState,{date:v.date,time:v.time,duration:v.duration,surface:v.surface,court:v.court});
}
function quickBookTimeOptions(){
  const dur=parseInt(bookingState.duration)||60;
  if(!bookingState.date) return bookingStartTimes(dur);
  return bookingStartTimes(dur).filter(t=>isCourtAvailableAt(bookingState.date,t,dur,bookingState.surface?getCourtsForSurface(bookingState.surface):null));
}
function quickBookCourtOptions(){
  const pool=getCourtsForSurface(bookingState.surface);
  if(!bookingState.date||!bookingState.time) return pool;
  const dur=parseInt(bookingState.duration)||60;
  return pool.filter(c=>isCourtFree(c.id,bookingState.date,bookingState.time,dur));
}
function fillSelect(sel,options,value,placeholder){
  if(!sel) return;
  const keep=options.some(o=>String(o.v)===String(value))?value:'';
  sel.innerHTML=`<option value="">${placeholder}</option>`+options.map(o=>`<option value="${o.v}"${String(o.v)===String(keep)?' selected':''}>${o.l}</option>`).join('');
  sel.value=keep;
  sel.classList.toggle('is-set',!!keep);
}
function syncQuickBookUI(){
  persistBookingState();
  clearInvalidCourt();
  const timeSel=$('#qbTime'), courtSel=$('#qbCourt'), typeSel=$('#qbCourtType');
  // Time – identical picker to the modal, driven by the chosen duration
  const times=quickBookTimeOptions();
  if(bookingState.time&&!times.includes(bookingState.time)) bookingState.time='';
  fillSelect(timeSel,times.map(t=>({v:t,l:t})),bookingState.time,i18n[lang]['form.selectTime']);
  // Duration – same options as the modal
  const durSel=$('#qbDuration');
  if(durSel){
    durSel.value=bookingState.duration||'';
    durSel.classList.toggle('is-set',!!bookingState.duration);
  }
  // Court Type – one unified choice
  if(typeSel){
    typeSel.value=bookingState.surface||'';
    typeSel.classList.toggle('is-set',!!bookingState.surface);
  }
  // Court Number – only courts matching the chosen type and free for the session
  const list=quickBookCourtOptions();
  if(bookingState.court&&!list.some(c=>c.id===bookingState.court.id)) bookingState.court=null;
  fillSelect(courtSel,list.map(c=>({v:c.id,l:isES()?c.name:c.nameEn})),bookingState.court?bookingState.court.id:'',i18n[lang]['form.selectCourt']);
  // Date
  const dateInput=$('#qbDate');
  if(dateInput){
    dateInput.value=bookingState.date||'';
    dateInput.classList.toggle('is-set',!!bookingState.date);
  }
  const dateText=document.getElementById('qbDate-text');
  if(dateText&&document.activeElement!==dateText&&dateText.dataset.invalidDate!=='1'){
    dateText.value=formatDisplayDate(bookingState.date);
    dateText.classList.toggle('is-set',!!bookingState.date);
  }
  // Continue only once every required value is chosen
  const btn=$('#qbBookBtn');
  if(btn){
    const ready=isQuickBookReady();
    btn.disabled=!ready;
    btn.style.opacity=ready?'1':'0.45';
    btn.style.cursor=ready?'pointer':'not-allowed';
    const hint=document.getElementById('qbHint');
    if(hint){
      const missing=[];
      if(!isValidBookingDate(bookingState.date)) missing.push(tr('fecha','date'));
      if(!bookingState.time) missing.push(tr('hora','time'));
      if(!DURATIONS.includes(parseInt(bookingState.duration,10))) missing.push(tr('duración','duration'));
      if(!bookingState.surface) missing.push(tr('tipo de pista','court type'));
      else if(!bookingState.court) missing.push(tr('número de pista','court number'));
      hint.textContent=ready?'':tr('Para continuar, elige: ','To continue, choose: ')+missing.join(', ')+'.';
    }
  }
}
function qbSet(field,value){
  if(field==='date') bookingState.date=value;
  if(field==='time') bookingState.time=value;
  if(field==='duration'){
    bookingState.duration=value;
    // a shorter/longer session can invalidate the time already chosen
    const times=quickBookTimeOptions();
    if(bookingState.time&&!times.includes(bookingState.time)) bookingState.time='';
  }
  if(field==='surface'){ bookingState.surface=value; bookingState.court=null; }
  if(field==='court') bookingState.court=courts.find(c=>c.id===Number(value))||null;
  clearInvalidCourt();
  syncQuickBookUI();
  renderCourts(currentCourtFilter);
}
function handleQuickBook(){
  if(!isQuickBookReady()){
    toast(isES()?'Completa los campos obligatorios':'Please complete all required fields');
    return;
  }
  const keep=pickQuickBookValues();
  openBooking();                  // starts a clean session–
  applyQuickBookValues(keep);     // –then hands over the homepage selection
  bookingMode='court';
  document.querySelectorAll('.booking-type-card').forEach(c=>c.classList.toggle('active',c.dataset.bt==='court'));
  bookingStep=stepOf('checkout');
  renderBooking();
  syncQuickBookUI();
}
function quickBookWithCoach(){
  const keep=pickQuickBookValues();
  openBooking('court+coach');
  applyQuickBookValues(keep);
  clearInvalidCourt();
  bookingState.returnTo={mode:'court',step:BOOKING_FLOWS.court.length};
  document.querySelectorAll('.booking-type-card').forEach(c=>c.classList.toggle('active',c.dataset.bt==='court+coach'));
  // Inherit every court value already chosen on the homepage. Only coach and
  // training type are still missing; otherwise continue at the first gap.
  const order=['date','time','duration','surface','court'];
  const missing=order.find(n=>!isStepComplete(n));
  bookingStep=missing?stepOf(missing):stepOf('coach');
  renderBooking();
  syncQuickBookUI();
  toast(missing
    ? (isES()?'Completa los datos de la pista para añadir un entrenador':'Complete the court details to add a coach')
    : (isES()?'Pista seleccionada – elige entrenador':'Court selected – choose a coach'));
}
function surfaceKeyFromQuickBook(surface,courtType){
  if(courtType==='center') return 'center';
  if(courtType==='premium') return 'premium';
  if(courtType==='indoor') return surface==='Clay'?'indoorClay':'indoorHard';
  return surface==='Hard'?'hard':'clay';
}
function findCourtForSelection(surface, courtType){
  // kept for compatibility: surface (Clay/Hard) + courtType -> one of the surface options
  return getCourtsForSurface(surfaceKeyFromQuickBook(surface,courtType))[0]||courts[0];
}

let bookingMode='court'; // 'court' or 'court+coach'
let bookingStep=1; // current step in the flow
let bookingConfirmation=null; // set after a successful booking: shows the confirmation screen
// Single source of truth for both flows: label key + logical step name.
const BOOKING_FLOWS={
  court:[
    ['steps.date','date'],['steps.time','time'],['steps.duration','duration'],
    ['steps.surface','surface'],['steps.court','court'],['steps.pay','checkout']
  ],
  'court+coach':[
    ['steps.date','date'],['steps.time','time'],['steps.duration','duration'],
    ['steps.surface','surface'],['steps.court','court'],
    ['steps.coach','coach'],['steps.trainingType','training'],['steps.pay','checkout']
  ]
};
function activeFlow(){return BOOKING_FLOWS[bookingMode==='court+coach'?'court+coach':'court']}
function stepOf(name){
  const i=activeFlow().findIndex(s=>s[1]===name);
  return i<0?1:i+1;
}
// Is the required value of a step already chosen? Drives the disabled state of Continue.
function isStepComplete(name){
  const v=bookingState;
  switch(name){
    case 'coach':     return v.coachIdx!=null && (!(v.date&&v.time&&v.duration) || isCoachAvailableAt(v.coachIdx,v.date,v.time,parseInt(v.duration)||60));
    case 'training':  return trainingValid(v.trainingType,v.coach?.cats||[]);
    case 'date':      return isValidBookingDate(v.date);
    case 'time':      return !!v.time;
    case 'duration':  return !!v.duration;
    case 'surface':   return !!v.surface;
    case 'court':     return !!v.court&&surfaceKeyForCourt(v.court)===v.surface&&(!(v.date&&v.time&&v.duration)||isCourtFree(v.court.id,v.date,v.time,parseInt(v.duration,10)));
    default:          return true;
  }
}
function setBookingType(mode){
  bookingMode=mode;
  bookingState.mode=mode;
  document.querySelectorAll('.booking-type-card').forEach(c=>c.classList.toggle('active',c.dataset.bt===mode));
  // a new type selection always restarts the selection step for that flow
  bookingState.coach=null; bookingState.coachIdx=null; bookingState.trainingType='';
  bookingStep=1; // Date (court only) / Select Coach (court + coach)
  renderBooking();
}
function resetBookingState(){
  bookingState=createBookingState();
  try{sessionStorage.removeItem('lapista_booking_session')}catch(_){}
  bookingMode='court';
  bookingStep=1;
  document.querySelectorAll('.booking-type-card').forEach(c=>c.classList.toggle('active',c.dataset.bt==='court'));
  // the homepage block mirrors the same state, so it clears with the session
  if(typeof syncQuickBookUI==='function') syncQuickBookUI();
}
function startNewBooking(){
  clearBookingConfirmation();
  resetBookingState();
  bookingMode='court';
  bookingStep=1;
  showModal('bookingModal');
  renderBooking();
}
function openBooking(mode){
  clearBookingConfirmation();
  bookingMode=mode||bookingState.mode||(bookingState.coachIdx!=null?'court+coach':'court');
  bookingState.mode=bookingMode;
  clearInvalidCourt();
  document.querySelectorAll('.booking-type-card').forEach(c=>c.classList.toggle('active',c.dataset.bt===bookingMode));
  const required=bookingMode==='court+coach'?['date','time','duration','surface','court','coach','training']:['date','time','duration','surface','court'];
  const next=required.find(n=>!isStepComplete(n));
  bookingStep=next?stepOf(next):stepOf('checkout');
  showModal('bookingModal');
  renderBooking();
}
function closeBooking(){ hideModal('bookingModal'); clearBookingConfirmation(); setPaymentBusy(false); }
function renderBooking(){
  if(bookingConfirmation){renderBookingConfirmation();return}
  bookingState.mode=bookingMode;
  bookingState.step=bookingStep;
  persistBookingState();
  const flow=activeFlow();
  const maxStep=flow.length;
  $('#stepBarFill').style.width=Math.round(bookingStep/maxStep*100)+'%';
  // the step indicator follows the active flow
  // court only:  Date → Time → Duration → Surface → Court → Checkout
  // court+coach: Coach → Training Type → Date → Time → Duration → Surface → Court → Checkout
  const stepsEl=$('#bookingSteps');
  if(stepsEl) stepsEl.innerHTML=flow.map((s,i)=>`<span class="step ${i+1===bookingStep?'active':''}">${i+1} <span data-i18n="${s[0]}">${(i18n[lang]&&i18n[lang][s[0]])||''}</span></span>`).join('');
  const coach=bookingMode==='court+coach';
  const stepName=flow[Math.min(bookingStep,flow.length)-1][1];
  // Continue stays disabled until the required value of the current step is picked
  const canContinue=isStepComplete(stepName);
  const tNext=isES()?'SIGUIENTE →':'NEXT →';
  const tBack=isES()?'ATRÁS':'BACK';
  const backToCourt=coach&&bookingState.returnTo&&bookingState.returnTo.kind!=='coachProfile'?`<button class="btn btn--ghost" onclick="backToCourtBooking()">${isES()?'VOLVER A LA RESERVA DE PISTA':'BACK TO COURT BOOKING'}</button>`:'';
  const navBtns=`<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn--ghost" onclick="bookingPrev()">${tBack}</button>${backToCourt}<button class="btn btn--accent"${canContinue?'':' disabled'} onclick="bookingNext()">${tNext}</button></div>`;
  const navBtnsFirst=`<div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">${backToCourt}<button class="btn btn--accent"${canContinue?'':' disabled'} onclick="bookingNext()">${tNext}</button></div>`;
  const labelDate=isES()?'FECHA':'DATE';
  const labelTime=isES()?'HORA':'TIME';
  const labelDur=isES()?'DURACIÓN':'DURATION';
  const labelCourtNum=isES()?'NÚMERO DE PISTA':'COURT NUMBER';
  const labelCoach=isES()?'ENTRENADOR':'COACH';
  const labelType=isES()?'TIPO DE ENTRENAMIENTO':'TRAINING TYPE';

  let h='';
  const dur=parseInt(bookingState.duration)||60;
  // courts compatible with the chosen surface – impossible combinations are never offered
  const pool=getCourtsForSurface(bookingState.surface);

  // ---------------------------------------------------------------- step bodies
  const stepDate=()=>`<h3>${labelDate}</h3><p style="color:var(--muted);font-size:12px">${isES()?'Elige el día de tu reserva.':'Choose your booking date.'}</p>
    <input type="date" id="bDate" value="${bookingState.date}" style="margin:12px 0;padding:10px;background:var(--surface-table);border:1px solid ${bookingState.date?'var(--accent)':'var(--line)'};color:white;width:100%">
    ${navBtns}`;
  const stepDuration=()=>{
    const hint=bookingState.duration==='240'?`<p style="font-size:11px;color:var(--muted);margin:10px 0 0;border-top:1px solid var(--line);padding-top:10px">${isES()?'Si desea reservar por más de 4 horas, póngase en contacto con nosotros.':'If you would like to book for more than 4 hours, please contact us.'}</p>`:'';
    const courtPool=bookingState.surface?getCourtsForSurface(bookingState.surface):null;
    const options=DURATIONS.map(v=>{
      let ok=true, why='';
      if(bookingState.date&&bookingState.time){
        const hoursOk=fitsOpeningHours(bookingState.time,v);
        const courtOk=hoursOk&&isCourtAvailableAt(bookingState.date,bookingState.time,v,courtPool);
        const coachOk=!coach||bookingState.coachIdx==null||isCoachAvailableAt(bookingState.coachIdx,bookingState.date,bookingState.time,v);
        ok=hoursOk&&courtOk&&coachOk;
        if(!hoursOk) why=isES()?'No cabe antes del cierre':'Does not fit before closing';
        else if(!courtOk) why=isES()?'Sin pista libre':'No court free';
        else if(!coachOk) why=isES()?'Entrenador ocupado':'Coach busy';
      }
      const selected=String(bookingState.duration)===String(v);
      return `<button class="slot ${selected?'selected':''} ${ok?'':'is-disabled'}" ${ok?`onclick="pickDuration('${v}')"`:'disabled'} title="${why}">${durationLabel(v)}${why?`<span class="slot-reason">${why}</span>`:''}</button>`;
    }).join('');
    return `<h3>${labelDur}</h3><p style="color:var(--muted);font-size:12px">${isES()?'Seleccione la duración de la sesión. Las opciones no disponibles aparecen desactivadas.':'Select how long your session lasts. Unavailable options are disabled.'}</p>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0">
      ${options}
    </div>
    ${coach?`<p class="coach-discount-note">${coachDiscountNote()}</p>`:''}
    ${hint}
    ${navBtns}`;
  };
  // Court Type – one single unified choice (no separate surface / open-indoor steps)
  const stepSurface=()=>`<h3>${isES()?'TIPO DE PISTA':'COURT TYPE'}</h3><p style="color:var(--muted);font-size:12px">${isES()?'Elija el tipo de pista.':'Choose the court type.'}</p>
    <div class="coach-type-grid" style="margin:12px 0">
      ${surfaceOptions.map(o=>`<button class="slot surface-option ${bookingState.surface===o.key?'selected':''}" onclick="pickSurface('${o.key}')">${isES()?o.es:o.en}</button>`).join('')}
    </div>
    ${navBtns}`;
  // Court Number – only compatible AND free courts, each one selectable
  const stepCourt=()=>{
    if(!bookingState.surface){
      return `<h3>${labelCourtNum}</h3><p style="color:var(--muted);font-size:12px">${isES()?'Elija antes el tipo de pista.':'Choose the court type first.'}</p>
        <div style="margin-top:16px"><button class="btn btn--accent" onclick="bookingPrev()">${tBack}</button></div>`;
    }
    if(pool.length===0){
      return `<h3>${labelCourtNum}</h3><p style="color:var(--muted);font-size:12px">${isES()?'No hay pistas compatibles con esa opción.':'No courts match that option.'}</p>
        <div style="margin-top:16px"><button class="btn btn--ghost" onclick="bookingPrev()">${tBack}</button></div>`;
    }
    const timed=!!(bookingState.date&&bookingState.time);
    const free=timed?pool.filter(c=>isCourtFree(c.id,bookingState.date,bookingState.time,dur)):pool.slice();
    if(timed&&free.length===0){
      return `<h3>${labelCourtNum}</h3>
        <p style="color:var(--muted);font-size:12px">${isES()?`No queda ninguna pista libre: ${surfaceLabel(bookingState.surface)} – ${bookingState.date} · ${bookingState.time} (${durationLabel(dur)}).`:`No court left free: ${surfaceLabel(bookingState.surface)} – ${bookingState.date} · ${bookingState.time} (${durationLabel(dur)}).`}</p>
        <div class="dash-card" style="margin-top:12px"><div class="label">${surfaceLabel(bookingState.surface)}</div><div style="color:var(--muted);font-size:12px">${isES()?'Ninguna pista de este tipo está libre durante toda la sesión. Cambie el tipo de pista, la hora o la duración.':'No court of this type is free for the whole session. Change the court type, the time or the duration.'}</div></div>
        <div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn--ghost" onclick="goToStepName('time')">${isES()?'CAMBIAR HORA':'CHANGE TIME'}</button>
          <button class="btn btn--ghost" onclick="goToStepName('duration')">${isES()?'CAMBIAR DURACIÓN':'CHANGE DURATION'}</button>
          <button class="btn btn--accent" onclick="goToStepName('surface')">${isES()?'CAMBIAR TIPO DE PISTA':'CHANGE COURT TYPE'}</button>
        </div>`;
    }
    const rows=free.map(c=>{
      const sel=bookingState.court&&bookingState.court.id===c.id;
      const tName=isES()?courtTypeLabel(c).es:courtTypeLabel(c).en;
      const sName=isES()?c.surface:c.surfaceEn;
      return `<div class="coach-slot available ${sel?'selected':''}" onclick="pickCourt(${c.id})">
        <span><strong>${isES()?c.name:c.nameEn}</strong> – ${sName} · ${tName}</span>
        <span class="slot-status available">€${c.price}</span>
      </div>`;
    }).join('');
    const head=timed
      ? `<p style="color:var(--muted);font-size:12px">${isES()?`${free.length} de ${pool.length} pistas libres · ${bookingState.date} · ${bookingState.time} – ${durationLabel(dur)}`:`${free.length} of ${pool.length} courts free · ${bookingState.date} · ${bookingState.time} – ${durationLabel(dur)}`}</p>`
      : `<p style="color:var(--muted);font-size:12px">${isES()?`${pool.length} pistas de tipo ${surfaceLabel(bookingState.surface)}. Elija una.`:`${pool.length} courts of type ${surfaceLabel(bookingState.surface)}. Choose one.`}</p>`;
    return `<h3>${labelCourtNum}</h3>${head}
      <div style="display:grid;gap:8px;margin:12px 0;max-height:300px;overflow:auto">${rows}</div>
      ${navBtns}`;
  };
  // Time – court only. Only bookable start times are listed, no availability labels.
  const stepTime=()=>{
    const pool2=bookingState.surface?getCourtsForSurface(bookingState.surface):null;
    const timed=!!(bookingState.date);
    const times=timed?bookingStartTimes(dur).filter(t=>isCourtAvailableAt(bookingState.date,t,dur,pool2)):bookingStartTimes(dur);    if(timed&&times.length===0){
      return `<h3>${labelTime}</h3><p style="color:var(--muted);font-size:12px">${isES()?`No quedan pistas libres durante ${durationLabel(dur)} a partir de esas horas.`:`No courts stay free for ${durationLabel(dur)} from those start times.`}</p>
        <div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn--ghost" onclick="goToStepName('duration')">${isES()?'CAMBIAR DURACIÓN':'CHANGE DURATION'}</button>
          <button class="btn btn--accent" onclick="goToStepName('date')">${isES()?'CAMBIAR FECHA':'CHANGE DATE'}</button>
        </div>`;
    }
    const late=lateStartsHtml(dur,false);
    const closing=times.filter(isClosingTime), regular=times.filter(t=>!isClosingTime(t));
    const slots=regular.map(t=>`<div class="slot ${bookingState.time===t?'selected available':'available'}" onclick="pickTime('${t}')">${t}</div>`).join('')+(late?late.html:'')+closing.map(t=>`<div class="slot ${bookingState.time===t?'selected available':'available'}" onclick="pickTime('${t}')">${t}</div>`).join('');
    return `<h3>${labelTime}</h3><p style="color:var(--muted);font-size:12px">${isES()?`Elija la hora de inicio. Puedes reservar a cualquier hora y la sesión puede prolongarse más allá de la medianoche.`:`Choose a start time. You can book at any hour and a session may run past midnight.`}${bookingMode==='court+coach'?` ${isES()?'Después elegirá entrenador.':'You will choose a coach next.'}`:''}</p>
      <div class="slot-grid" style="margin:12px 0">${slots}</div>${late?late.note:''}
      ${navBtns}`;
  };
  // Time – coach aware. Only continuous, bookable start times are listed.
  const stepCoachTime=()=>{
    const coachIdx=bookingState.coachIdx;
    const sched=coachIdx!=null?getCoachDaySchedule(coachIdx,bookingState.date):null;
    const checkPool=bookingState.surface?getCourtsForSurface(bookingState.surface):null;
    const name=bookingState.coach?bookingState.coach.name:'';
    if(!sched||sched.status!=='working'){
      return `<h3>${labelTime}</h3><p style="color:var(--muted);padding:16px 0">${isES()?`${name} no trabaja este día. Elija otra fecha o cambie de entrenador.`:`${name} does not work on this day. Choose another date or a different coach.`}</p>
        <div style="display:flex;gap:8px"><button class="btn btn--ghost" onclick="goToStepName('date')">${isES()?'CAMBIAR FECHA':'CHANGE DATE'}</button><button class="btn btn--ghost" onclick="goToStepName('coach')">${isES()?'CAMBIAR ENTRENADOR':'CHANGE COACH'}</button><button class="btn btn--accent" onclick="contactAboutBooking()">${isES()?'SOLICITAR UN ENTRENADOR':'REQUEST A COACH'}</button></div>`;
    }
    const times=bookingStartTimes(dur).filter(t=>isCoachFreeContinuous(sched,t,dur)&&isCourtAvailableAt(bookingState.date,t,dur,checkPool));
    if(times.length===0){
      return `<h3>${labelTime}</h3>
        <p style="color:var(--muted);font-size:12px">${isES()?`${name} no tiene ninguna hora libre de forma continua durante ${durationLabel(dur)} en esta fecha.`:`${name} has no continuous free stretch of ${durationLabel(dur)} on this date.`}</p>
        <div class="dash-card" style="margin-top:12px"><div class="label">${durationLabel(dur)}</div><div style="color:var(--muted);font-size:12px">${isES()?'La sesión debe ser continua: una pausa, una reserva o el cierre a las 24:00 la bloquean. Cambie la fecha, la duración o el entrenador.':'The session must be continuous: a break, another booking or closing at 24:00 blocks it. Change the date, the duration or the coach.'}</div></div>
        <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
          <button class="btn btn--ghost" onclick="goToStepName('date')">${isES()?'CAMBIAR FECHA':'CHANGE DATE'}</button>
          <button class="btn btn--ghost" onclick="goToStepName('duration')">${isES()?'CAMBIAR DURACIÓN':'CHANGE DURATION'}</button>
          <button class="btn btn--ghost" onclick="goToStepName('surface')">${isES()?'CAMBIAR TIPO DE PISTA':'CHANGE COURT TYPE'}</button>
          <button class="btn btn--ghost" onclick="goToStepName('coach')">${isES()?'CAMBIAR ENTRENADOR':'CHANGE COACH'}</button>
          <button class="btn btn--accent" onclick="contactAboutBooking()">${isES()?'SOLICITAR UN ENTRENADOR':'REQUEST A COACH'}</button>
        </div>`;
    }
    const lateC=lateStartsHtml(dur,true);
    const slots=times.filter(t=>!isClosingTime(t)).map(t=>`<div class="coach-slot available ${bookingState.time===t?'selected':''}" onclick="pickTime('${t}')"><span>${t}</span></div>`).join('')+(lateC?lateC.html:'')+times.filter(isClosingTime).map(t=>`<div class="coach-slot available ${bookingState.time===t?'selected':''}" onclick="pickTime('${t}')"><span>${t}</span></div>`).join('');
    return `<h3>${labelTime}</h3><p style="color:var(--muted);font-size:12px">${isES()?`Elija la hora de inicio. ${name} necesita ${durationLabel(dur)} seguidas.`:`Choose a start time. ${name} needs ${durationLabel(dur)} in a row.`}</p>
      <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;max-height:280px;overflow:auto;margin:12px 0">${slots}</div>${lateC?lateC.note:''}
      ${navBtns}`;
  };
  // Coach selection – full cards, no coach is ever auto-selected
  const stepCoach=()=>{
    const catLabels={private:isES()?'Privado':'Private',group:isES()?'Grupo':'Group',junior:isES()?'Junior':'Junior',performance:isES()?'Rendimiento':'Performance',beginner:isES()?'Iniciación':'Beginner',match:isES()?'Match Prep':'Match Prep'};
    const filtered=selectedCoachTypes.length?coaches.filter(c=>selectedCoachTypes.every(t=>c.cats.includes(t))):coaches;
    const pickL=isES()?'SELECCIONAR':'SELECT COACH';
    const freeL=isES()?'Libre':'Free';
    const busyL=isES()?'Ocupado':'Booked';
    // if a date + time are already fixed, verify each coach against them
    const fixedSlot=!!(bookingState.date&&bookingState.time);
    const freeList={};
    const selectedCourtPool=bookingState.court?[bookingState.court]:undefined;
    if(fixedSlot) getAvailableCoaches(bookingState.date,bookingState.time,dur,selectedCoachTypes,selectedCourtPool).forEach(o=>{freeList[o.idx]=true});
    const cards=filtered.map(c=>{
      const idx=coaches.indexOf(c);
      const free=!fixedSlot||!!freeList[idx];
      const next=getCoachNextAvailable(idx);
      const nextLabel=next?`${next.label} · ${next.time}`:(isES()?'No disponible':'Unavailable');
      const cls=free?'available':'booked';
      const picked=bookingState.coachIdx===idx;
      const btnLabel=picked?(isES()?'SELECCIONADO':'SELECTED'):pickL;
      const btnCls=picked?'btn btn--accent btn--small':'btn btn--ghost btn--small';
      return `<div class="coach-card${picked?' selected':''}" style="cursor:default">
        <img src="${c.img}" alt="${c.name}" loading="lazy">
        <div class="coach-card__body">
          <h4>${c.name}</h4><small>${isES()?c.roleEs:c.roleEn} – ${isES()?c.specEs:c.specEn}</small>
          <div class="coach-profile__tags" style="margin:8px 0">${c.cats.map(cat=>`<span>${catLabels[cat]||cat}</span>`).join('')}</div>
          <div class="coach-meta"><span>${c.lang}</span><span>${isES()?c.exp:c.expEn}</span><span>€${c.price}/h</span></div>
          <div class="coach-profile__next">${isES()?'Próxima disponibilidad:':'Next available:'} <strong>${nextLabel}</strong></div>
          ${fixedSlot?`<div class="slot-status ${cls}" style="margin-top:8px">${free?freeL:busyL}</div>`:''}
          <div style="margin-top:10px"><button class="${btnCls}" style="${free||picked?'':'opacity:.45'}"${free?` onclick="selectCoachForBooking(${idx})"`:''}>${btnLabel}</button></div>
        </div>
      </div>`;
    }).join('');
    const freeCount=fixedSlot?Object.keys(freeList).length:coaches.length;
    let warn='';
    if(fixedSlot&&freeCount===0){
      warn=`<div class="dash-card" style="margin:0 0 12px">
        <div class="label">${isES()?'Sin entrenadores disponibles':'No coaches available'}</div>
        <div style="color:var(--muted);font-size:12px">${isES()?`Ningún entrenador tiene hueco libre ${durationLabel(dur)} el ${bookingState.date} a las ${bookingState.time}.`:`No coach has a free ${durationLabel(dur)} slot on ${bookingState.date} at ${bookingState.time}.`}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          <button class="btn btn--ghost btn--small" onclick="viewAllCoaches()">${isES()?'VER TODOS LOS ENTRENADORES':'VIEW ALL COACHES'}</button>
          <button class="btn btn--accent btn--small" onclick="contactAboutBooking()">${isES()?'SOLICITAR UN ENTRENADOR':'REQUEST A COACH'}</button>
        </div>
      </div>`;
    } else if(fixedSlot&&bookingState.coachIdx!=null&&!freeList[bookingState.coachIdx]){
      warn=`<div class="dash-card" style="margin:0 0 12px"><div class="label">${isES()?'Entrenador no disponible':'Coach unavailable'}</div><div style="color:var(--muted);font-size:12px">${isES()?`${bookingState.coach.name} no está libre ${durationLabel(dur)} a esa hora. Elija otro entrenador.`:`${bookingState.coach.name} is not free for ${durationLabel(dur)} at that time. Choose another coach.`}</div></div>`;
    }
    const note=warn||(fixedSlot
      ? `<p style="color:var(--muted);font-size:12px;margin:0 0 10px">${isES()?`Comprobando disponibilidad para ${bookingState.date} · ${bookingState.time} (${durationLabel(dur)})`:`Checking availability for ${bookingState.date} · ${bookingState.time} (${durationLabel(dur)})`}</p>`
      : `<p style="color:var(--muted);font-size:12px">${isES()?'Elige tu entrenador.':'Choose your coach.'}</p>`);
    return `<h3>${labelCoach}</h3>${note}
      <div class="coach-type-grid" style="margin:12px 0">${['private','group','junior','performance','beginner','match'].map(cat=>`<button class="slot ${selectedCoachTypes.includes(cat)?'selected':''}" onclick="toggleCoachTypeFilter('${cat}')">${catLabels[cat]}</button>`).join('')}</div>
      <div class="coaches-grid">${cards||`<p style="color:var(--muted)">${isES()?'No hay entrenadores en esta categoría.':'No coaches in this category.'}</p>`}</div>
      ${navBtnsFirst}`;
  };
  const stepTraining=()=>{
    const T={
      private:{ic:'<circle cx="12" cy="8" r="3.2"/><path d="M5.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/>',es:'Clase privada',en:'Private 1-on-1',pEs:'1 jugador',pEn:'1 player',dEs:'Atención total del entrenador: técnica, táctica y ritmo a tu medida.',dEn:'Full attention from your coach: technique, tactics and pace tailored to you.'},
      group:{ic:'<circle cx="8" cy="9" r="2.6"/><circle cx="16.5" cy="9" r="2.6"/><path d="M2.5 19c.5-3 2.7-4.6 5.5-4.6M21.5 19c-.5-3-2.7-4.6-5.5-4.6M9 19c.4-2.8 1.6-4.2 3.5-4.2s3.1 1.4 3.5 4.2"/>',es:'Sesión grupal',en:'Group session',pEs:'2–4 jugadores',pEn:'2–4 players',dEs:'Entrena con amigos: ejercicios dinámicos, dobles y puntos en equipo.',dEn:'Train with friends: dynamic drills, doubles and team points.'},
      junior:{ic:'<path d="M12 3l2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.7z"/>',es:'Academia junior',en:'Junior academy',pEs:'Hasta 18 años',pEn:'Up to age 18',dEs:'Fundamentos, coordinación y diversión para jugadores en formación.',dEn:'Fundamentals, coordination and fun for developing players.'},
      performance:{ic:'<path d="M3 17l5-6 4 3 5-8 4 5"/><path d="M3 21h18"/>',es:'Rendimiento',en:'Performance',pEs:'Nivel competición',pEn:'Competitive level',dEs:'Planificación, vídeo y condición física para mejorar en torneos.',dEn:'Planning, video and conditioning to improve in tournaments.'},
      beginner:{ic:'<path d="M12 21V9"/><path d="M12 13c-3.5 0-6-2.5-6-6 3.5 0 6 2.5 6 6zM12 15c0-3 2.2-5.2 6-5.2 0 3.2-2.4 5.2-6 5.2z"/>',es:'Iniciación',en:'Beginner',pEs:'Sin experiencia',pEn:'No experience needed',dEs:'Primeros golpes, reglas y juego cómodo desde el primer día.',dEn:'First strokes, rules and relaxed play from day one.'},
      match:{ic:'<circle cx="12" cy="12" r="8.5"/><path d="M4 9c4 1 7 4 8 11M20 15c-4-1-7-4-8-11"/>',es:'Preparación de partido',en:'Match preparation',pEs:'1–2 jugadores',pEn:'1–2 players',dEs:'Estrategia, situaciones de punto y puntos de presión antes de competir.',dEn:'Strategy, point patterns and pressure points before you compete.'}
    };
    const avail=Object.keys(T).filter(v=>bookingState.coach?.cats?.includes(v));
    const coachName=bookingState.coach?esc(bookingState.coach.name):'';
    const cards=avail.map(v=>{
      const t=T[v], sel=parseTraining(bookingState.trainingType).includes(v);
      return `<button type="button" role="checkbox" aria-checked="${sel}" class="train-card ${sel?'selected':''}" onclick="pickTrainingType('${v}')">
        <span class="train-card__ic"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${t.ic}</svg></span>
        <span class="train-card__body"><strong>${isES()?t.es:t.en}</strong><em>${isES()?t.pEs:t.pEn}</em><small>${isES()?t.dEs:t.dEn}</small></span>
        <span class="train-card__check" aria-hidden="true">${sel?'✓':''}</span>
      </button>`;
    }).join('');
    return `<h3>${labelType}</h3>
      <p style="color:var(--muted);font-size:13px;margin:0 0 4px">${isES()?`¿Qué tipo de sesión quieres con <strong>${coachName}</strong>?`:`What kind of session do you want with <strong>${coachName}</strong>?`}</p>
      <p style="color:var(--muted);font-size:12px;margin:0 0 14px">${isES()?'Puedes elegir varios formatos, pero no combinar sesión grupal con individual. El precio no cambia según el formato.':'You can pick several formats, but group and one-to-one cannot be combined. The price does not change with the format.'}</p>
      <div class="train-grid" role="group" aria-label="${labelType}">${cards}</div>
      ${navBtns}`;
  };
  // shared checkout
  const stepCheckout=()=>{
    if(!bookingState.court){
      return `<h3>${isES()?'PAGO':'PAYMENT'}</h3>
        <p style="color:var(--muted);font-size:12px">${isES()?'Elija una pista antes de continuar.':'Choose a court before continuing.'}</p>
        <div style="margin-top:12px;display:flex;gap:8px"><button class="btn btn--ghost" onclick="bookingPrev()">${tBack}</button><button class="btn btn--accent" onclick="goToStepName('court')">${isES()?'ELEGIR PISTA':'CHOOSE COURT'}</button></div>`;
    }
    const price=bookingState.court.price;
    const durFactor=(parseInt(bookingState.duration)||60)/60;
    const priced=bookingPrice(bookingState.court,bookingState.coach,parseInt(bookingState.duration)||60,currentUser&&currentUser.membership);
    const courtTotal=priced.courtTotal, coachTotal=priced.coachTotal, total=priced.total;
            const amt=payAmounts(total,bookingState.pay);
    const walletName=bookingState.payMethod==='apple'?'Apple Pay':'Google Pay';
    const tConfirm=amt.payNow>0
      ?(isES()?`PAGAR ${fmtEur(amt.payNow)}${bookingState.payMethod==='card'?'':' CON '+walletName.toUpperCase()} →`:`PAY ${fmtEur(amt.payNow)}${bookingState.payMethod==='card'?'':' WITH '+walletName.toUpperCase()} →`)
      :(isES()?'CONFIRMAR RESERVA →':'CONFIRM BOOKING →');
    const tNeedAcc=isES()?'Necesitas una cuenta para confirmar tu reserva.':'You need an account to confirm your booking.';
    const tLogin=isES()?'Inicia sesión':'Log in';
    const tPayment=isES()?'Pago':'Payment';
    const courtName=bookingState.court?(isES()?bookingState.court.name:bookingState.court.nameEn):'';
    const courtSurf=bookingState.court?(isES()?bookingState.court.surface:bookingState.court.surfaceEn):'';
    const courtTypeL=bookingState.court?courtTypeLabel(bookingState.court)[isES()?'es':'en']:surfaceLabel(bookingState.surface);
    const tCancel=isES()?'Cancelación gratuita hasta 12h antes. Dentro de 12h – sin reembolso. No presentado – sin reembolso.':'Free cancellation up to 12h before. Within 12h – no refund. No-show – no refund.';
    const endC=calcEndTime(bookingState.time,dur,bookingState.date);
    const summaryDate=endC.endDateStr?`${formatDisplayDate(bookingState.date)} → ${formatDisplayDate(endC.endDateStr)}`:formatDisplayDate(bookingState.date);
    const summary=`<div class="dash-card">
      <div><strong>${courtName}</strong> – ${courtTypeL}</div>
      <div style="color:var(--muted);font-size:12px;margin-top:4px">${summaryDate} · ${bookingState.time} → ${endC.endDisplay} · ${durationLabel(dur)}</div>
      ${bookingState.coach?`<div style="color:var(--muted);font-size:12px;margin-top:4px">${isES()?'Entrenador':'Coach'}: <strong style="color:var(--text)">${bookingState.coach.name}</strong> · ${isES()?'Sesión':'Session'}: ${trainingTypeLabel(bookingState.trainingType)||'–'}</div>`:''}
      <div style="margin-top:8px;font-size:14px">${isES()?'Pista':'Court'} €${courtTotal}${coachTotal?` · ${isES()?'Entrenador':'Coach'} €${coachTotal}`:''} = <strong style="font-size:18px;font-family:'Cormorant Garamond',serif">€${total}</strong></div>
      ${(bookingState.coach&&(parseInt(bookingState.duration)||60)>60&&Math.round(bookingState.coach.price*(parseInt(bookingState.duration)||60)/60)>priced.coachBase)?`<div class="coach-discount-note">${tr('Descuento por duración del entrenador','Coaching duration discount')}: −€${Math.round(bookingState.coach.price*(parseInt(bookingState.duration)||60)/60)-priced.coachBase}</div>`:''}
      ${priced.discount>0?`<div style="margin-top:6px;font-size:12px;color:var(--accent-light)">${isES()?'Descuento socio '+currentUser.membership:currentUser.membership+' member discount'}: −€${priced.discount}</div>`:''}
    </div>`;
    const aFull=payAmounts(total,'full'), aDep=payAmounts(total,'deposit');
    const opt=(mode,title,sub,amount)=>`<button type="button" role="radio" aria-checked="${bookingState.pay===mode}" class="pay-option${bookingState.pay===mode?' active':''}" onclick="setPayMode('${mode}')"><span class="pay-option__title">${title}</span><strong>${amount}</strong><small>${sub}</small></button>`;
    const options=`<div class="pay-options" role="radiogroup" aria-label="${isES()?'Forma de pago':'Payment option'}">
      ${opt('full',isES()?'Pago completo':'Pay in full',isES()?'Nada que pagar en el club':'Nothing to pay at the club',fmtEur(aFull.payNow))}
      ${opt('deposit',isES()?'Señal del 30%':'30% deposit',(isES()?'Resto en el club: ':'Rest at the club: ')+fmtEur(aDep.due),fmtEur(aDep.payNow))}
      ${opt('onsite',isES()?'Pagar en el club':'Pay at the club',isES()?'Sin pago ahora':'Nothing to pay now','€0')}
    </div>`;
    let payBody;
    if(amt.payNow>0){
      const card=bookingState.payMethod==='card'?`<div class="pay-card">
        <label class="pay-field"><span>${isES()?'Titular de la tarjeta':'Name on card'}</span><input id="payName" autocomplete="cc-name" value="${currentUser?String(currentUser.name).replace(/"/g,'&quot;'):''}" aria-describedby="payErrName"><small class="pay-field__error" id="payErrName" role="alert"></small></label>
        <label class="pay-field"><span>${isES()?'Número de tarjeta':'Card number'}</span><input id="payNumber" inputmode="numeric" autocomplete="cc-number" placeholder="1234 5678 9012 3456" oninput="fmtCardNumber(this)" aria-describedby="payErrNumber"><small class="pay-field__error" id="payErrNumber" role="alert"></small></label>
        <div class="pay-card__row">
          <label class="pay-field"><span>${isES()?'Caducidad':'Expiry'}</span><input id="payExp" inputmode="numeric" autocomplete="cc-exp" placeholder="MM/AA" oninput="fmtCardExp(this)" aria-describedby="payErrExp"><small class="pay-field__error" id="payErrExp" role="alert"></small></label>
          <label class="pay-field"><span>CVC</span><input id="payCvc" inputmode="numeric" autocomplete="cc-csc" placeholder="123" oninput="fmtCardCvc(this)" aria-describedby="payErrCvc"><small class="pay-field__error" id="payErrCvc" role="alert"></small></label>
        </div>
      </div>`:`<p class="pay-wallet">${isES()?'Confirmarás el pago con '+walletName+' en el siguiente paso.':'You will confirm the payment with '+walletName+' in the next step.'}</p>`;
      payBody=`<div class="pay-methods" role="radiogroup" aria-label="${isES()?'Método de pago':'Payment method'}">${payMethodButtons(bookingState.payMethod)}</div>${card}`;
    } else {
      payBody=`<p class="pay-info">${isES()?'Tu pista queda reservada. Paga en recepción antes de jugar. Cancelación gratuita hasta 12 h antes.':'Your court is reserved. Pay at reception before you play. Free cancellation up to 12h before.'}</p>`;
    }
    const pay=`${options}${payBody}
    <p class="pay-error" id="payFormError" role="alert"></p>
    <div class="pay-total"><span>${isES()?'A pagar ahora':'Due now'}</span><strong>${fmtEur(amt.payNow)}</strong><span>${isES()?'En el club':'At the club'}</span><strong>${fmtEur(amt.due)}</strong></div>
    <p style="font-size:11px;color:var(--muted);margin-top:12px;border-top:1px solid var(--line);padding-top:10px">${tCancel}</p>
    ${!currentUser?`<p style="margin-top:12px;color:var(--accent-light);font-size:12px">${tNeedAcc} <a href="#" onclick="openAuth();return false" style="text-decoration:underline">${tLogin}</a></p>`:''}`;
    const wantCoach=isES()?'¿Quieres un entrenador para esta sesión?':'Want a coach for this session?';
    const bookWithCoach=isES()?'RESERVAR CON ENTRENADOR':'BOOK WITH A COACH';
    const addCoach=bookingState.coach?'':`<div class="coach-suggest" style="margin-top:12px"><p style="font-size:12px;color:var(--muted);margin-bottom:8px">${wantCoach}</p><div style="display:flex;gap:8px"><button class="btn btn--ghost btn--small" onclick="startCoachFlow()">${bookWithCoach}</button></div></div>`;
    const contactNote=bookingState.coach?`<p class="contact-note">${isES()?'El entrenador se pondrá en contacto contigo para concretar los detalles de la sesión.':'Your coach will contact you to confirm the details of the session.'}</p>`:`<p class="contact-note">${isES()?'Nos pondremos en contacto contigo para concretar los detalles de tu reserva.':'We will contact you to confirm the details of your booking.'}</p>`;
    return `<h3>${tPayment}</h3>
      ${summary}
      ${addCoach}
      ${contactNote}
      ${pay}
      <div style="margin-top:16px;display:flex;gap:8px"><button class="btn btn--ghost" onclick="bookingPrev()">${tBack}</button><button class="btn btn--accent" id="payConfirmBtn" onclick="confirmBooking()">${tConfirm}</button></div>`;
  };

  // ---------------------------------------------------------------- flow routing
  if(!coach){
    // COURT ONLY: Date → Time → Duration → Court Type → Court Number → Checkout
    h = [stepDate,stepTime,stepDuration,stepSurface,stepCourt,stepCheckout][bookingStep-1]();
  } else {
    // COURT + COACH: Date → Time → Duration → Court Type → Court Number → Coach → Training Type → Checkout
    h = [stepDate,stepTime,stepDuration,stepSurface,stepCourt,stepCoach,stepTraining,stepCheckout][bookingStep-1]();
  }
  const panelEl=document.querySelector('#bookingModal .modal__panel');
  const keepTop=(panelEl&&window.__lastBookingRender===bookingStep+'|'+bookingMode)?panelEl.scrollTop:0;
  $('#bookingBody').innerHTML=h;
  if(panelEl) panelEl.scrollTop=keepTop; // re-rendering the same step (e.g. picking a coach) must not jump to the top
  window.__lastBookingRender=bookingStep+'|'+bookingMode;
  if($('#bDate')){
    $('#bDate').addEventListener('change',e=>{
      bookingState.date=e.target.value;
      clearInvalidCourt();
      // selected state + enable Continue without a full re-render
      e.target.style.borderColor=e.target.value?'var(--accent)':'var(--line)';
      const cur=activeFlow()[Math.min(bookingStep,activeFlow().length)-1][1];
      const nb=$('#bookingBody button.btn--accent[onclick="bookingNext()"]');
      if(nb) nb.disabled=!isStepComplete(cur);
    });
    attachDatePicker($('#bDate'),(iso)=>{
      bookingState.date=iso;clearInvalidCourt();
      if(iso){renderBooking();return}
      persistBookingState();
      const next=$('#bookingBody button.btn--accent[onclick="bookingNext()"]');
      if(next) next.disabled=!isStepComplete('date');
      syncQuickBookUI();
    });
  }
  syncQuickBookUI();
}
function clearInvalidCourt(){
  // a chosen court that no longer matches the surface/date/time must not stay selected
  if(bookingState.court&&!getCourtsForSurface(bookingState.surface).some(c=>c.id===bookingState.court.id)){
    bookingState.court=null;
  }
  if(bookingState.court&&bookingState.date&&bookingState.time&&bookingState.duration&&
     !isCourtFree(bookingState.court.id,bookingState.date,bookingState.time,parseInt(bookingState.duration,10))){
    bookingState.court=null;
    toast(isES()?'La pista seleccionada ya no está disponible. Elija otra.':'The selected court is no longer available. Choose another one.');
  }
  if(bookingState.coachIdx!=null&&bookingState.date&&bookingState.time&&bookingState.duration&&
     !isCoachAvailableAt(bookingState.coachIdx,bookingState.date,bookingState.time,parseInt(bookingState.duration,10))){
    bookingState.coach=null;bookingState.coachIdx=null;bookingState.trainingType='';
    toast(isES()?'El entrenador seleccionado ya no está disponible. Elija otro.':'The selected coach is no longer available. Choose another one.');
  }
}
function goToStep(n){
  bookingStep=Math.max(1,Math.min(activeFlow().length,n));
  renderBooking();
}
function goToStepName(name){goToStep(stepOf(name))}
function toggleCoachTypeFilter(cat){
  const idx=selectedCoachTypes.indexOf(cat);
  if(idx>=0) selectedCoachTypes.splice(idx,1); else selectedCoachTypes.push(cat);
  renderBooking();
}
// Add a coach to an in-progress court booking.
// Date / Time / Duration / Court Type / Court Number are deliberately kept –
// only the coach-related fields are reset, plus the point we can return to.
function startCoachFlow(){
  // remember the exact court-booking step so BACK lands where the user left off
  if(!bookingState.returnTo) bookingState.returnTo={mode:bookingMode,step:bookingStep};
  enterCoachSelection();
}
// Leave coach selection and go back to the court booking, keeping every chosen value.
function backToCourtBooking(){
  bookingMode='court';
  bookingState.mode='court';
  document.querySelectorAll('.booking-type-card').forEach(c=>c.classList.toggle('active',c.dataset.bt==='court'));
  bookingState.coach=null; bookingState.coachIdx=null; bookingState.trainingType='';
  bookingState.returnTo=null;
  bookingStep=stepOf('checkout');
  renderBooking();
}
function enterCoachSelection(){
  bookingMode='court+coach';
  bookingState.mode='court+coach';
  bookingState.coach=null; bookingState.coachIdx=null; bookingState.trainingType='';
  document.querySelectorAll('.booking-type-card').forEach(c=>c.classList.toggle('active',c.dataset.bt==='court+coach'));
  // date / time / duration / court type / court number are already chosen
  bookingStep=stepOf('coach');
  renderBooking();
}
function bookingNext(){
  const maxStep=activeFlow().length;
  const durNow=parseInt(bookingState.duration)||60;
  if(bookingMode==='court'){
    if(bookingStep===1 && !isValidBookingDate(bookingState.date)){toast(isES()?'Seleccione una fecha válida':'Select a valid date');return}
    if(bookingStep===2 && !bookingState.time){toast(isES()?'Seleccione una hora':'Select a time');return}
    if(bookingStep===3 && !bookingState.duration){toast(isES()?'Seleccione la duración':'Select the duration');return}
    if(bookingStep===4 && !bookingState.surface){toast(isES()?'Seleccione el tipo de pista':'Select the court type');return}
    if(bookingStep===5 && !bookingState.court){toast(isES()?'Seleccione una pista':'Select a court');return}
  } else {
    if(bookingStep===1 && !isValidBookingDate(bookingState.date)){toast(isES()?'Seleccione una fecha válida':'Select a valid date');return}
    if(bookingStep===2 && !bookingState.time){toast(isES()?'Seleccione una hora':'Select a time');return}
    if(bookingStep===3 && !bookingState.duration){toast(isES()?'Seleccione la duración':'Select the duration');return}
    if(bookingStep===4 && !bookingState.surface){toast(isES()?'Seleccione el tipo de pista':'Select the court type');return}
    if(bookingStep===5 && !bookingState.court){toast(isES()?'Seleccione una pista':'Select a court');return}
    if(bookingStep===6 && bookingState.coachIdx==null){toast(isES()?'Seleccione un entrenador':'Select a coach');return}
    if(bookingStep===7 && !bookingState.trainingType){toast(isES()?'Seleccione el tipo de sesión':'Select the session type');return}
  }
  // the chosen time must still fit the chosen duration, continuously and inside opening hours
  if(bookingState.time && bookingState.duration){
    if(bookingStep>=stepOf('duration')){
      const dNow=parseInt(bookingState.duration)||60;
      const pool=bookingState.surface?getCourtsForSurface(bookingState.surface):null;
      const hoursOk=fitsOpeningHours(bookingState.time,dNow);
      const timeOk=hoursOk&&isCourtAvailableAt(bookingState.date,bookingState.time,dNow,pool);
      const coachOk=bookingMode==='court+coach'&&bookingState.coachIdx!=null
        ? isCoachAvailableAt(bookingState.coachIdx,bookingState.date,bookingState.time,dNow) : true;
      if(!timeOk||!coachOk){
        bookingStep=stepOf('time');
        toast(isES()
          ? (hoursOk
            ? `No hay disponibilidad continua durante ${durationLabel(dNow)} a las ${bookingState.time}. Elija otra hora.`
            : `El club cierra a las 24:00: ${durationLabel(dNow)} desde las ${bookingState.time} no caben. Elija otra hora.`)
          : (hoursOk
            ? `No continuous availability for ${durationLabel(dNow)} at ${bookingState.time}. Choose another time.`
            : `The club closes at 24:00: ${durationLabel(dNow)} from ${bookingState.time} does not fit. Choose another time.`));
        renderBooking();return;
      }
    }
  }
  bookingStep=Math.min(maxStep,bookingStep+1);renderBooking();
}
function bookingPrev(){
  bookingStep=Math.max(1,bookingStep-1);renderBooking();
}
function pickCourt(id){bookingState.court=courts.find(c=>c.id===id);renderBooking()}
function pickTime(t){bookingState.time=t;clearInvalidCourt();renderBooking()}
function pickDuration(v){bookingState.duration=v;clearInvalidCourt();renderBooking()}
function pickSurface(v){bookingState.surface=v;clearInvalidCourt();renderBooking()}
function pickTrainingType(v){
  let l=parseTraining(bookingState.trainingType);
  if(l.includes(v)) l=l.filter(x=>x!==v);
  else{
    const dropped=l.filter(x=>trainingConflict(x,v));
    l=l.filter(x=>!trainingConflict(x,v)); l.push(v);
    if(dropped.length) toast(isES()?'Las sesiones grupales e individuales no se pueden combinar':'Group and one-to-one sessions cannot be combined');
  }
  bookingState.trainingType=l.join(',');renderBooking()
}
function selectCourt(id){
  openBooking();
  bookingMode='court';
  const c=courts.find(x=>x.id===id);
  bookingState.court=c;
  bookingState.surface=surfaceKeyForCourt(c);
  bookingStep=2;
  renderBooking();
}
function confirmBooking(){
  if(paymentBusy) return;
  if(!currentUser){openAuth();toast(isES()?'Inicia sesión para confirmar tu reserva':'Please log in to confirm your booking');return}
  const cDur=parseInt(bookingState.duration)||60;
  if(!bookingState.court||!bookingState.date||!bookingState.time||!bookingState.duration||!bookingState.surface||!DURATIONS.includes(cDur)||!isValidBookingDate(bookingState.date)||surfaceKeyForCourt(bookingState.court)!==bookingState.surface){
    toast(isES()?'Completa todos los datos de la reserva':'Please complete every booking field');return;
  }
  if(!fitsOpeningHours(bookingState.time,cDur)){
    goToStepName('time');
    toast(isES()?`El club cierra a las 24:00: la sesión no cabe desde las ${bookingState.time}. Elija otra hora.`
               :`The club closes at 24:00: the session does not fit from ${bookingState.time}. Choose another time.`);
    return;
  }
  if(!isCourtFree(bookingState.court.id,bookingState.date,bookingState.time,cDur)){
    goToStepName('court');
    toast(isES()?'Esa pista acaba de ocuparse para toda la sesión. Elija otra.':'That court was just taken for the whole session. Choose another one.');
    return;
  }
  if(bookingState.coachIdx!=null&&(!trainingValid(bookingState.trainingType,bookingState.coach?.cats||[])||!isCoachAvailableAt(bookingState.coachIdx,bookingState.date,bookingState.time,cDur))){
    goToStepName('time');
    toast(isES()?'El entrenador ya no está libre para toda esa sesión. Elija otra hora.':'The coach is no longer free for that whole session. Choose another time.');
    return;
  }
  const durFactor=cDur/60;
  const priced=bookingPrice(bookingState.court,bookingState.coach,cDur,currentUser&&currentUser.membership);
  const courtTotal=priced.courtTotal, coachTotal=priced.coachTotal, total=priced.total;
  const amounts=payAmounts(total,bookingState.pay);
  const method=amounts.payNow>0?(PAY_METHODS.includes(bookingState.payMethod)?bookingState.payMethod:'card'):'onsite';
  let last4=null, declined=false;
  if(method==='card'){
    const v=validateCard();
    showCardErrors(v.errors);
    if(!v.ok) return;
    last4=v.digits.slice(-4);
    declined=v.digits===DECLINE_TEST_CARD;
  }
  showPayError('');
  const finish=()=>{
    if(declined){
      setPaymentBusy(false);
      showPayError(isES()?'La tarjeta ha sido rechazada. Prueba con otra tarjeta u otra forma de pago.':'Your card was declined. Try another card or another payment option.');
      return;
    }
    completeBooking({cDur,courtTotal,coachTotal,total,amounts,method,last4});
  };
  if(amounts.payNow>0){setPaymentBusy(true);setTimeout(finish,PROCESSING_MS)}
  else finish();
}
function bookingErrorMessage(e){return apiMessage(e)}
async function completeBooking(c){
  const payload={courtId:bookingState.court.id,date:bookingState.date,time:bookingState.time,duration:c.cDur,
    pay:{mode:c.amounts.mode,method:c.method,last4:c.last4}};
  if(bookingState.coachIdx!=null){payload.coachIdx=bookingState.coachIdx;payload.training=bookingState.trainingType}
  try{
    const r=await api('POST','/api/bookings',payload);
    rawBookings.push(r.booking);hydrateBookings();
    const rec=bookings.find(x=>x.reference===r.booking.reference);
    resetBookingState();
    paymentBusy=false;
    bookingConfirmation=rec;
    renderBooking();
  }catch(e){
    setPaymentBusy(false);
    if(e.status===401){
      currentUser=null;updateAuthUI();
      openAuth('login',tr('Tu sesión ha caducado. Inicia sesión para continuar.','Your session expired. Log in to continue.'));
      return;
    }
    if(['court_taken','coach_taken','coach_unavailable','in_the_past','outside_hours'].includes(e.code)){
      await loadBookings();
      toast(bookingErrorMessage(e));
      goToStepName(e.code.startsWith('coach')||e.code==='in_the_past'||e.code==='outside_hours'?'time':'court');
      return;
    }
    showPayError(bookingErrorMessage(e));
  }
}
function clearBookingConfirmation(){
  bookingConfirmation=null;
  const m=document.getElementById('bookingModal'); if(m) m.classList.remove('booking-confirmed');
}
function renderBookingConfirmation(){
  const b=bookingConfirmation; if(!b) return;
  const m=document.getElementById('bookingModal'); if(m) m.classList.add('booking-confirmed');
  const p=b.payment||{state:'paid',method:'card',paid:b.total,due:0};
  const row=(k,v)=>`<div class="confirm-row"><span>${k}</span><strong>${v}</strong></div>`;
  const when=`${formatDisplayDate(b.date)} · ${b.time} · ${durationLabel(b.duration)}`;
  const dueLine=p.due>0?`<p class="pay-info">${isES()?`Pagarás ${fmtEur(p.due)} en recepción antes de jugar.`:`You will pay ${fmtEur(p.due)} at reception before you play.`}</p>`:'';
  $('#bookingBody').innerHTML=`<div class="confirm">
    <div class="confirm__icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
    <h3 id="confirmTitle" tabindex="-1">${isES()?'Reserva confirmada':'Booking confirmed'}</h3>
    <p class="confirm__ref">${isES()?'Referencia':'Reference'} <strong>${b.reference}</strong></p>
    <div class="dash-card">
      ${row(isES()?'Pista':'Court',`${b.court} – ${b.surface} / ${b.type}`)}
      ${row(isES()?'Fecha y hora':'Date & time',when)}
      ${b.coach?row(isES()?'Entrenador':'Coach',b.coach):''}
      ${row(isES()?'Total':'Total',fmtEur(b.total))}
    </div>
    <div class="dash-card">
      ${row(isES()?'Estado del pago':'Payment status',paymentStateLabel(b))}
      ${p.paid>0?row(isES()?'Pagado ahora':'Paid now',`${fmtEur(p.paid)} · ${paymentMethodLabel(p)}`):''}
      ${p.due>0?row(isES()?'Pendiente en el club':'Due at the club',fmtEur(p.due)):''}
    </div>
    ${dueLine}
    <p class="contact-note">${b.coach?(isES()?'El entrenador se pondrá en contacto contigo para concretar los detalles de la sesión.':'Your coach will contact you to confirm the details of the session.'):(isES()?'Nos pondremos en contacto contigo para concretar los detalles de tu reserva.':'We will contact you to confirm the details of your booking.')}</p>
    <div class="confirm__actions">
      <button class="btn btn--accent" onclick="closeBooking();openDash('bookings')">${isES()?'VER MIS RESERVAS':'VIEW MY BOOKINGS'}</button>
      <button class="btn btn--ghost" onclick="closeBooking()">${isES()?'CERRAR':'CLOSE'}</button>
    </div>
  </div>`;
  const t=document.getElementById('confirmTitle'); if(t) t.focus({preventScroll:true});
}
let currentAuthMode='login';
let pendingPlan=null;
function openAuth(mode='login',note){showModal('authModal');renderAuth(mode,note)}
function closeAuth(){hideModal('authModal')}
function authError(msg){const e=document.getElementById('authError');if(e)e.textContent=msg||''}
function setAuthBusy(busy){const b=document.getElementById('authSubmit');if(b){b.disabled=busy;b.classList.toggle('is-loading',busy)}}
function renderAuth(mode,note){
  currentAuthMode=mode;
  const noteHtml=note?`<p class="auth-note">${esc(note)}</p>`:'';
  let html;
  if(mode==='login'){
    html=`<h3 class="auth-title">${tr('Iniciar sesión','Log in')}</h3>${noteHtml}
    <form class="auth-form" onsubmit="doLogin();return false" novalidate>
      <label class="pay-field"><span>${tr('Correo electrónico','Email')}</span><input id="aEmail" type="email" autocomplete="email" required></label>
      <label class="pay-field"><span>${tr('Contraseña','Password')}</span><input id="aPass" type="password" autocomplete="current-password" required></label>
      <p class="pay-error" id="authError" role="alert"></p>
      <button class="btn btn--accent" id="authSubmit" type="submit">${tr('INICIAR SESIÓN','LOG IN')}</button>
      <button class="btn btn--ghost" type="button" onclick="renderAuth('register')">${tr('CREAR CUENTA','CREATE ACCOUNT')}</button>
      <button class="auth-link" type="button" onclick="renderAuth('forgot')">${tr('¿Has olvidado tu contraseña?','Forgot your password?')}</button>
    </form>`;
  }else if(mode==='register'){
    html=`<h3 class="auth-title">${tr('Crear cuenta','Create account')}</h3>${noteHtml}
    <form class="auth-form" onsubmit="doRegister();return false" novalidate>
      <label class="pay-field"><span>${tr('Nombre','Name')}</span><input id="aName" autocomplete="name" required></label>
      <label class="pay-field"><span>${tr('Correo electrónico','Email')}</span><input id="aEmail" type="email" autocomplete="email" required></label>
      <label class="pay-field"><span>${tr('Contraseña (mínimo 8 caracteres)','Password (at least 8 characters)')}</span><input id="aPass" type="password" autocomplete="new-password" minlength="8" required></label>
      <label class="auth-consent"><input type="checkbox" id="aConsent"> <span>${tr('Acepto la <a href="privacy.html" target="_blank" rel="noopener">política de privacidad</a> y las <a href="terms.html" target="_blank" rel="noopener">condiciones</a>.','I accept the <a href="privacy.html" target="_blank" rel="noopener">privacy policy</a> and the <a href="terms.html" target="_blank" rel="noopener">terms</a>.')}</span></label>
      <p class="pay-error" id="authError" role="alert"></p>
      <button class="btn btn--accent" id="authSubmit" type="submit">${tr('CREAR CUENTA','CREATE ACCOUNT')}</button>
      <button class="auth-link" type="button" onclick="renderAuth('login')">${tr('Ya tengo cuenta · Iniciar sesión','I already have an account · Log in')}</button>
    </form>`;
  }else if(mode==='reset'){
    html=`<h3 class="auth-title">${tr('Nueva contraseña','New password')}</h3>${noteHtml}
    <form class="auth-form" onsubmit="doResetPassword();return false" novalidate>
      <label class="pay-field"><span>${tr('Nueva contraseña (mínimo 8 caracteres)','New password (at least 8 characters)')}</span><input id="aPass" type="password" autocomplete="new-password" minlength="8" required></label>
      <p class="pay-error" id="authError" role="alert"></p>
      <button class="btn btn--accent" id="authSubmit" type="submit">${tr('GUARDAR CONTRASEÑA','SAVE PASSWORD')}</button>
    </form>`;
  }else{
    html=`<h3 class="auth-title">${tr('Restablecer contraseña','Reset password')}</h3>
    <p class="auth-note">${tr('Te enviaremos un enlace para crear una contraseña nueva.','We will email you a link to create a new password.')}</p>
    <form class="auth-form" onsubmit="doForgot();return false" novalidate>
      <label class="pay-field"><span>${tr('Correo electrónico','Email')}</span><input id="aEmail" type="email" autocomplete="email" required></label>
      <p class="pay-error" id="authError" role="alert"></p>
      <button class="btn btn--accent" id="authSubmit" type="submit">${tr('ENVIAR ENLACE','SEND LINK')}</button>
      <button class="btn btn--ghost" type="button" onclick="renderAuth('login')">${tr('VOLVER','BACK')}</button>
    </form>`;
  }
  $('#authBody').innerHTML=html;
  const first=document.querySelector('#authBody input');
  if(first) setTimeout(()=>first.focus({preventScroll:true}),40);
}
async function onAuthenticated(user,fromRegister){
  currentUser=user;
  await loadBookings();
  updateAuthUI();
  closeAuth();
  toast((fromRegister?tr('Cuenta creada. Bienvenido, ','Account created. Welcome, '):tr('Bienvenido, ','Welcome, '))+user.name);
  if(pendingPlan){const p=pendingPlan;pendingPlan=null;chooseMembership(p);return}
  if(user.role==='admin'&&!fromRegister) openAdmin();
}
async function doForgot(){
  const email=($('#aEmail')?.value||'').trim();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)){authError(apiMessage({code:'invalid_email'}));return}
  setAuthBusy(true);authError('');
  try{await api('POST','/api/password/forgot',{email});
    $('#authBody').innerHTML=`<h3 class="auth-title">${tr('Revisa tu correo','Check your email')}</h3><p class="auth-note">${tr('Si existe una cuenta con ese correo, te hemos enviado un enlace válido durante 1 hora.','If an account exists for that address, we have sent a link valid for 1 hour.')}</p><button class="btn btn--ghost" type="button" onclick="renderAuth('login')">${tr('VOLVER','BACK')}</button>`;
  }catch(e){authError(apiMessage(e))}
  finally{setAuthBusy(false)}
}
let pendingResetToken=null;
async function doResetPassword(){
  const password=$('#aPass')?.value||'';
  if(password.length<8){authError(apiMessage({code:'weak_password'}));return}
  setAuthBusy(true);authError('');
  try{const u=(await api('POST','/api/password/reset',{token:pendingResetToken,password})).user;pendingResetToken=null;
    await onAuthenticated(u,false);toast(tr('Contraseña actualizada.','Password updated.'))}
  catch(e){authError(apiMessage(e))}
  finally{setAuthBusy(false)}
}
async function handleEmailLinks(){
  const m=location.hash.match(/^#(reset|verify)=([\w-]{20,})$/); if(!m) return;
  history.replaceState(null,'',location.pathname+location.search);
  if(m[1]==='reset'){pendingResetToken=m[2];openAuth('reset');return}
  try{await api('POST','/api/email/verify',{token:m[2]});if(currentUser){currentUser.emailVerified=true;updateAuthUI()}toast(tr('Correo confirmado. ¡Gracias!','Email confirmed. Thank you!'))}
  catch(e){toast(apiMessage(e))}
}
async function doLogin(){
  const email=($('#aEmail')?.value||'').trim(), password=$('#aPass')?.value||'';
  if(!email||!password){authError(tr('Introduce tu correo y tu contraseña.','Enter your email and password.'));return}
  setAuthBusy(true);authError('');
  try{await onAuthenticated((await api('POST','/api/login',{email,password})).user,false)}
  catch(e){authError(apiMessage(e))}
  finally{setAuthBusy(false)}
}
async function doRegister(){
  const name=($('#aName')?.value||'').trim(), email=($('#aEmail')?.value||'').trim(), password=$('#aPass')?.value||'';
  if(!name||!email||!password){authError(tr('Completa todos los campos.','Please complete every field.'));return}
  if(!isRealName(name)){authError(tr('Introduce un nombre real (solo letras).','Enter a real name (letters only).'));return}
  if(password.length<8){authError(apiMessage({code:'weak_password'}));return}
  if(!$('#aConsent')?.checked){authError(apiMessage({code:'consent_required'}));return}
  setAuthBusy(true);authError('');
  try{await onAuthenticated((await api('POST','/api/register',{name,email,password,consent:true})).user,true)}
  catch(e){authError(apiMessage(e))}
  finally{setAuthBusy(false)}
}
function setMsg(id,msg,ok){const e=document.getElementById(id);if(e){e.textContent=msg||'';e.style.color=ok?'var(--accent-light)':''}}
async function saveProfile(){
  const name=($('#profName').value||'').trim(), phone=($('#profPhone').value||'').trim();
  if(!isRealName(name)){setMsg('profMsg',apiMessage({code:'invalid_name'}));return}
  if(phone&&!isRealPhone(phone)){setMsg('profMsg',apiMessage({code:'invalid_phone'}));return}
  try{currentUser=(await api('POST','/api/me/profile',{name,phone})).user;updateAuthUI();setMsg('profMsg',tr('Datos guardados.','Details saved.'),true)}
  catch(e){setMsg('profMsg',apiMessage(e))}
}
async function changePassword(){
  const current=$('#pwCurrent').value, password=$('#pwNew').value;
  if(!current){setMsg('pwMsg',tr('Introduce tu contraseña actual.','Enter your current password.'));return}
  if(password.length<8){setMsg('pwMsg',apiMessage({code:'weak_password'}));return}
  try{await api('POST','/api/me/password',{current,password});$('#pwCurrent').value='';$('#pwNew').value='';setMsg('pwMsg',tr('Contraseña actualizada. Se han cerrado las demás sesiones.','Password updated. Other sessions were signed out.'),true)}
  catch(e){setMsg('pwMsg',apiMessage(e))}
}
async function deleteAccount(){
  const password=$('#delPass').value;
  if(!password){setMsg('delMsg',tr('Introduce tu contraseña.','Enter your password.'));return}
  if(!confirmTwice('del',()=>renderDash('profile'))) return;
  try{await api('POST','/api/me/delete',{password});currentUser=null;await loadBookings();updateAuthUI();closeDash();toast(tr('Cuenta eliminada.','Account deleted.'))}
  catch(e){delete armedActions['del'];renderDash('profile');setMsg('delMsg',apiMessage(e))}
}
async function resendVerify(){try{await api('POST','/api/email/resend',{});toast(tr('Enlace enviado. Revisa tu correo.','Link sent. Check your email.'))}catch(e){toast(apiMessage(e))}}
async function logout(){
  try{await api('POST','/api/logout',{})}catch(_){}
  currentUser=null;pendingPlan=null;
  await loadBookings();
  updateAuthUI();closeDash();closeAdmin();
  toast(tr('Sesión cerrada','Logged out'));
}
function updateAuthUI(){
  if(typeof renderMembership==='function'&&document.getElementById('membershipGrid')) setTimeout(renderMembership,0);
  const btn=$('#loginBtn');
  if(btn){
    if(currentUser){btn.textContent=currentUser.name;btn.setAttribute('aria-label',tr('Mi cuenta','My account'));btn.onclick=()=>openDash('overview')}
    else{btn.textContent=tr('Iniciar sesión','Log in');btn.removeAttribute('aria-label');btn.onclick=()=>openAuth('login')}
  }
  const mb=$('#mobileLoginBtn');
  if(mb){mb.textContent=currentUser?tr('MI CUENTA','MY ACCOUNT'):tr('INICIAR SESIÓN','LOG IN');mb.onclick=()=>{$('#mobileNav').classList.remove('open');currentUser?openDash('overview'):openAuth('login')}}
  const adminLink=$('#dashAdminLink');
  if(adminLink) adminLink.hidden=!(currentUser&&currentUser.role==='admin');
  updateMembershipUI();
}
function updateMembershipUI(){
  document.querySelectorAll('.member-card button[data-plan]').forEach(btn=>{
    const key=btn.getAttribute('data-i18n');
    if(key&&i18n[lang][key]) btn.textContent=i18n[lang][key];
    btn.disabled=false;
    const plan=btn.dataset.plan;
    if(currentUser&&currentUser.membership===plan){btn.textContent=tr('TU PLAN ACTUAL','YOUR CURRENT PLAN');btn.disabled=true}
    else if(currentUser&&currentUser.membershipRequest===plan){btn.textContent=tr('SOLICITUD ENVIADA','REQUEST SENT');btn.disabled=true}
  });
}

// ---------------------------------------------------------------- MEMBERSHIP
const PLAN_PERKS={
  Essential:{es:['−15% en todas las pistas, siempre','Eventos para socios'],en:['15% off every court, always','Member-only events']},
  Club:{es:['−20% en pistas','−20% en entrenamiento','Eventos para socios','Sociales mensuales'],en:['20% off courts','20% off coaching','Member-only events','Monthly socials']},
  Performance:{es:['−25% en pistas','−30% en entrenamiento','Inscripción a torneos del club incluida','Todo lo de Club'],en:['25% off courts','30% off coaching','Club tournament entry included','Everything in Club']}
};
const finder={courtHours:8,coachHours:2,surface:'clay'};
function avgCourtPrice(key){const o=surfaceOptions.find(x=>x.key===key);const l=courts.filter(o.match);return l.length?l.reduce((a,c)=>a+c.price,0)/l.length:25}
function avgCoachPrice(){return coaches.reduce((a,c)=>a+c.price,0)/coaches.length}
function planMonthlyCost(plan){
  const m=MEMBERSHIPS[plan]||{fee:0,court:0,coach:0};
  return m.fee+finder.courtHours*avgCourtPrice(finder.surface)*(1-m.court/100)+finder.coachHours*avgCoachPrice()*(1-m.coach/100);
}
function bestPlan(){
  const base=planMonthlyCost(null);
  let best=null,bc=base;
  Object.keys(MEMBERSHIPS).forEach(p=>{const c=planMonthlyCost(p);if(c<bc-0.5){bc=c;best=p}});
  return {plan:best,cost:bc,base,saving:base-bc};
}
function planButtonState(plan){
  if(currentUser&&currentUser.membership===plan) return {label:tr('TU PLAN ACTUAL','YOUR CURRENT PLAN'),disabled:true,cls:'btn--ghost'};
  if(currentUser&&currentUser.membershipRequest===plan) return {label:tr('SOLICITUD ENVIADA','REQUEST SENT'),disabled:true,cls:'btn--ghost'};
  return {label:tr('UNIRSE A ','JOIN ')+plan.toUpperCase(),disabled:false,cls:plan==='Club'?'btn--accent':'btn--ghost'};
}
function renderMembership(){
  const fin=document.getElementById('memberFinder'), grid=document.getElementById('membershipGrid'), fine=document.getElementById('memberFine');
  if(!fin||!grid) return;
  const surfOpts=surfaceOptions.map(o=>`<option value="${o.key}" ${finder.surface===o.key?'selected':''}>${esc(isES()?o.es:o.en)} · €${Math.round(avgCourtPrice(o.key))}/h</option>`).join('');
  const res=bestPlan();
  const rows=[null,...Object.keys(MEMBERSHIPS)].map(p=>{
    const cost=planMonthlyCost(p), max=Math.max(res.base,planMonthlyCost('Essential'),planMonthlyCost('Club'),planMonthlyCost('Performance'),1);
    return `<div class="finder-row ${(res.plan||null)===p?'best':''}"><span class="finder-row__name">${p||tr('Sin membresía','No membership')}</span><div class="finder-bar"><i style="width:${Math.round(cost/max*100)}%"></i></div><strong>€${Math.round(cost)}</strong></div>`;
  }).join('');
  const verdict=res.plan
    ?tr(`Con tu uso, <strong>${res.plan}</strong> te sale a €${Math.round(res.cost)} al mes y ahorras <strong>€${Math.round(res.saving)}</strong> respecto a no ser socio.`,`With your usage, <strong>${res.plan}</strong> costs €${Math.round(res.cost)} a month and saves you <strong>€${Math.round(res.saving)}</strong> compared with no membership.`)
    :tr('Con tan poco uso, pagar por reserva sale mejor. Sube las horas para ver cuándo compensa ser socio.','At this level of play, paying per booking is cheaper. Raise the hours to see when membership pays off.');
  fin.innerHTML=`<div class="finder">
    <div class="finder__controls">
      <div class="label">${tr('CALCULA TU PLAN','FIND YOUR PLAN')}</div>
      <label class="finder-field"><span>${tr('Horas de pista al mes','Court hours per month')} <strong id="fcVal">${finder.courtHours}</strong></span><input type="range" min="0" max="40" step="1" value="${finder.courtHours}" id="fcRange" aria-label="${tr('Horas de pista al mes','Court hours per month')}"></label>
      <label class="finder-field"><span>${tr('Horas de entrenamiento al mes','Coaching hours per month')} <strong id="fkVal">${finder.coachHours}</strong></span><input type="range" min="0" max="16" step="1" value="${finder.coachHours}" id="fkRange" aria-label="${tr('Horas de entrenamiento al mes','Coaching hours per month')}"></label>
      <label class="finder-field"><span>${tr('Tipo de pista habitual','Usual court type')}</span><select id="fsSel">${surfOpts}</select></label>
    </div>
    <div class="finder__result"><div class="label">${tr('COSTE MENSUAL ESTIMADO','ESTIMATED MONTHLY COST')}</div>${rows}<p class="finder__verdict" aria-live="polite">${verdict}</p></div>
  </div>`;
  grid.innerHTML=Object.keys(MEMBERSHIPS).map(p=>{
    const m=MEMBERSHIPS[p], st=planButtonState(p), perks=PLAN_PERKS[p][isES()?'es':'en'];
    return `<div class="member-card ${p==='Club'?'featured':''} ${res.plan===p?'recommended':''}">
      ${p==='Club'?`<div class="badge">${tr('MÁS ELEGIDO','MOST POPULAR')}</div>`:''}${res.plan===p?`<div class="badge badge--rec">${tr('IDEAL PARA TI','BEST FOR YOU')}</div>`:''}
      <div class="member-card__top"><span>${p.toUpperCase()}</span><strong>€${m.fee}<span>${tr('/mes','/mo')}</span></strong></div>
      <div class="member-card__disc"><b>−${m.court}%</b> ${tr('pistas','courts')}${m.coach?` · <b>−${m.coach}%</b> ${tr('entrenamiento','coaching')}`:''}</div>
      <ul>${perks.map(x=>`<li>${x}</li>`).join('')}</ul>
      <button class="btn ${st.cls}" data-plan="${p}" ${st.disabled?'disabled':`onclick="chooseMembership('${p}')"`}>${st.label}</button>
    </div>`;
  }).join('');
  if(fine) fine.textContent=tr('Cuota mensual sin permanencia. El descuento se aplica automáticamente a tus reservas en cuanto el club confirma tu plan. El pago de la cuota se realiza en el club.','Monthly fee, no lock-in. The discount applies automatically to your bookings as soon as the club confirms your plan. The fee is paid at the club.');
  const bind=(id,key,out)=>{const el=document.getElementById(id);if(el)el.addEventListener('input',()=>{finder[key]=Number(el.value);const v=document.getElementById(out);if(v)v.textContent=el.value;renderMembershipResult()})};
  bind('fcRange','courtHours','fcVal');bind('fkRange','coachHours','fkVal');
  const sel=document.getElementById('fsSel');if(sel)sel.addEventListener('change',()=>{finder.surface=sel.value;renderMembershipResult()});
}
// Re-render only the result + recommendation badges so sliders keep focus while dragging.
function renderMembershipResult(){
  const res=bestPlan();
  const box=document.querySelector('.finder__result'); if(!box) return;
  const max=Math.max(res.base,planMonthlyCost('Essential'),planMonthlyCost('Club'),planMonthlyCost('Performance'),1);
  box.querySelectorAll('.finder-row').forEach((row,i)=>{
    const p=i===0?null:Object.keys(MEMBERSHIPS)[i-1], cost=planMonthlyCost(p);
    row.classList.toggle('best',(res.plan||null)===p);
    row.querySelector('i').style.width=Math.round(cost/max*100)+'%';
    row.querySelector('strong').textContent='€'+Math.round(cost);
  });
  const v=box.querySelector('.finder__verdict');
  if(v) v.innerHTML=res.plan
    ?tr(`Con tu uso, <strong>${res.plan}</strong> te sale a €${Math.round(res.cost)} al mes y ahorras <strong>€${Math.round(res.saving)}</strong> respecto a no ser socio.`,`With your usage, <strong>${res.plan}</strong> costs €${Math.round(res.cost)} a month and saves you <strong>€${Math.round(res.saving)}</strong> compared with no membership.`)
    :tr('Con tan poco uso, pagar por reserva sale mejor. Sube las horas para ver cuándo compensa ser socio.','At this level of play, paying per booking is cheaper. Raise the hours to see when membership pays off.');
  document.querySelectorAll('#membershipGrid .member-card').forEach((card,i)=>{
    const p=Object.keys(MEMBERSHIPS)[i], on=res.plan===p;
    card.classList.toggle('recommended',on);
    const rec=card.querySelector('.badge--rec');
    if(on&&!rec){const b=document.createElement('div');b.className='badge badge--rec';b.textContent=tr('IDEAL PARA TI','BEST FOR YOU');card.prepend(b)}
    if(!on&&rec) rec.remove();
  });
}

async function chooseMembership(plan){
  if(!currentUser){pendingPlan=plan;openAuth('register',tr('Crea una cuenta para solicitar tu membresía.','Create an account to request your membership.'));return}
  try{
    currentUser=(await api('POST','/api/membership',{plan})).user;
    updateAuthUI();renderMembership();
    toast(tr(`Solicitud de ${plan} enviada. El club la confirmará y el pago se realiza en el club.`,`${plan} request sent. The club will confirm it and payment is made at the club.`));
    if(document.getElementById('dashModal').classList.contains('open')) renderDash(currentDashTab);
  }catch(e){toast(apiMessage(e))}
}

let currentDashTab='overview';
function openDash(tab='overview'){
  if(!currentUser){openAuth('login');return}
  showModal('dashModal');
  currentDashTab=tab;
  document.querySelectorAll('[data-dash]').forEach(b=>b.classList.toggle('active',b.dataset.dash===tab));
  renderDash(tab);
}
function closeDash(){hideModal('dashModal')}
function myBookingsList(){
  return currentUser?bookings.filter(b=>b.user&&b.user===currentUser.email):[];
}
function sortedByStart(list){return list.slice().sort((a,b)=>bookingStartDate(a.date,a.time)-bookingStartDate(b.date,b.time))}
function isUpcoming(b){return bookingStartDate(b.date,b.time).getTime()+(b.duration||60)*60000>Date.now()}
function dashBookingRow(b){
  const armed=!!armedActions['c:'+b.reference];
  const cancelBtn=isUpcoming(b)?`<button class="btn btn--ghost btn--small" onclick="cancelBooking('${esc(b.reference)}')">${armed?tr('¿CONFIRMAR?','CONFIRM?'):tr('Cancelar','Cancel')}</button>`:'';
  return `<div class="dash-card booking-row"><div><strong>${esc(b.court)}</strong> – ${esc(b.surface)} / ${esc(b.type)}${b.coach?` · ${esc(b.coach)}`:''}<br><small>${formatDisplayDate(b.date)} · ${esc(b.time)} · ${durationLabel(b.duration)} · ${fmtEur(b.total)} · ${esc(b.reference)} · ${paymentStateLabel(b)}</small></div><div class="booking-row__actions"><button class="btn btn--ghost btn--small" onclick="viewBooking('${esc(b.reference)}')">${tr('Ver','View')}</button>${cancelBtn}</div></div>`;
}
function membershipSummary(){
  if(!currentUser) return '';
  if(currentUser.membership) return `<strong>${esc(currentUser.membership)}</strong><p class="dash-sub">${tr('Plan activo','Active plan')}</p>`;
  if(currentUser.membershipRequest) return `<strong>${esc(currentUser.membershipRequest)}</strong><p class="dash-sub">${tr('Solicitud pendiente de confirmación','Request awaiting confirmation')}</p>`;
  return `<strong>${tr('Sin membresía','No membership')}</strong><p class="dash-sub"><a href="#membership" onclick="closeDash()">${tr('Ver planes','See plans')}</a></p>`;
}
function renderDash(tab){
  if(!currentUser){closeDash();return}
  currentDashTab=tab;
  document.querySelectorAll('[data-dash]').forEach(x=>x.classList.toggle('active',x.dataset.dash===tab));
  const mine=sortedByStart(myBookingsList());
  const upcoming=mine.filter(isUpcoming);
  let h='';
  if(tab==='overview'){
    const next=upcoming[0];
    const byCourt={};mine.forEach(b=>{byCourt[b.courtId]=(byCourt[b.courtId]||0)+1});
    const topId=Object.keys(byCourt).sort((a,b)=>byCourt[b]-byCourt[a])[0];
    h=`<h3>${tr('Resumen','Overview')}</h3>
      <div class="dash-grid">
        <div class="dash-card"><div class="label">${tr('Próxima reserva','Next booking')}</div>${next?`<strong>${formatDisplayDate(next.date)} · ${esc(next.time)}</strong><p class="dash-sub">${esc(next.court)} – ${esc(next.surface)}</p>`:`<strong>${tr('Sin próximas reservas','No upcoming bookings')}</strong><p class="dash-sub"><a href="#" onclick="closeDash();openBooking();return false">${tr('Reservar una pista','Book a court')}</a></p>`}</div>
        <div class="dash-card"><div class="label">${tr('Membresía','Membership')}</div>${membershipSummary()}</div>
      </div>
      ${topId?`<div class="dash-card"><div class="label">${tr('Pista favorita','Favorite court')}</div><strong>${esc(courtNameById(Number(topId)))}</strong></div>`:''}`;
  }else if(tab==='bookings'){
    h=`<h3>${tr('Mis reservas','My bookings')} – ${upcoming.length}</h3>${mine.length?mine.map(dashBookingRow).join(''):`<p class="dash-sub">${tr('Aún no tienes reservas.','You have no bookings yet.')}</p><button class="btn btn--accent" onclick="closeDash();openBooking()">${tr('RESERVAR PISTA','BOOK A COURT')}</button>`}`;
  }else if(tab==='coaching'){
    const sessions=mine.filter(b=>b.coach);
    h=`<h3>${tr('Entrenamiento','Coaching')}</h3>${sessions.length?sessions.map(dashBookingRow).join(''):`<p class="dash-sub">${tr('Aún no tienes sesiones con entrenador. Reserva una desde la sección Entrenamiento.','No coaching sessions yet. Book one from the Coaching section.')}</p><button class="btn btn--accent" onclick="closeDash();location.href='#coaching'">${tr('VER ENTRENADORES','EXPLORE COACHES')}</button>`}`;
  }else if(tab==='membership'){
    const plans=['Essential','Club','Performance'];
    h=`<h3>${tr('Membresía','Membership')}</h3><div class="dash-card">${membershipSummary()}</div>
      <div class="dash-card"><div class="label">${tr('Solicitar un plan','Request a plan')}</div><div class="plan-buttons">${plans.map(p=>`<button class="btn btn--ghost btn--small" ${currentUser.membership===p||currentUser.membershipRequest===p?'disabled':''} onclick="chooseMembership('${p}')">${p}</button>`).join('')}</div><p class="dash-sub">${tr('El club confirma tu plan y el pago se realiza en el club.','The club confirms your plan and payment is made at the club.')}</p></div>`;
  }else if(tab==='payments'){
    h=`<h3>${tr('Pagos','Payments')}</h3>${mine.length?mine.map(b=>{const p=b.payment;const parts=[p.paid>0?`${tr('Pagado','Paid')} ${fmtEur(p.paid)} · ${paymentMethodLabel(p)}`:'',p.due>0?`${tr('Pendiente en el club','Due at the club')} ${fmtEur(p.due)}`:''].filter(Boolean).join(' · ');return `<div class="dash-card"><div class="booking-row"><span>${esc(b.reference)}</span><strong>${paymentStateLabel(b)}</strong></div><small class="dash-sub">${parts}</small></div>`}).join(''):`<p class="dash-sub">${tr('Sin pagos todavía.','No payments yet.')}</p>`}`;
  }else{
    h=`<h3>${tr('Perfil','Profile')}</h3><div class="dash-card"><div class="label">${tr('Nombre','Name')}</div><strong>${esc(currentUser.name)}</strong></div><div class="dash-card"><div class="label">${tr('Correo electrónico','Email')}</div><strong>${esc(currentUser.email)}</strong>
      <p class="dash-sub">${currentUser.emailVerified?tr('Correo confirmado','Email confirmed'):`${tr('Correo sin confirmar.','Email not confirmed.')} <a href="#" onclick="resendVerify();return false">${tr('Reenviar enlace','Resend link')}</a>`}</p></div>
      <form class="dash-card auth-form" onsubmit="saveProfile();return false" novalidate>
        <div class="label">${tr('Datos personales','Personal details')}</div>
        <label class="pay-field"><span>${tr('Nombre','Name')}</span><input id="profName" autocomplete="name" value="${esc(currentUser.name)}"></label>
        <label class="pay-field"><span>${tr('Teléfono (opcional)','Phone (optional)')}</span><input id="profPhone" type="tel" inputmode="tel" autocomplete="tel" value="${esc(currentUser.phone||'')}"></label>
        <p class="pay-error" id="profMsg" role="status"></p>
        <button class="btn btn--accent btn--small" type="submit">${tr('GUARDAR','SAVE')}</button>
      </form>
      <form class="dash-card auth-form" onsubmit="changePassword();return false" novalidate>
        <div class="label">${tr('Cambiar contraseña','Change password')}</div>
        <label class="pay-field"><span>${tr('Contraseña actual','Current password')}</span><input id="pwCurrent" type="password" autocomplete="current-password"></label>
        <label class="pay-field"><span>${tr('Nueva contraseña (mínimo 8 caracteres)','New password (at least 8 characters)')}</span><input id="pwNew" type="password" autocomplete="new-password" minlength="8"></label>
        <p class="pay-error" id="pwMsg" role="status"></p>
        <button class="btn btn--ghost btn--small" type="submit">${tr('ACTUALIZAR','UPDATE')}</button>
      </form>
      ${currentUser.role==='admin'?'':`<form class="dash-card auth-form" onsubmit="deleteAccount();return false" novalidate>
        <div class="label">${tr('Eliminar cuenta','Delete account')}</div>
        <p class="dash-sub">${tr('Se borrarán tu cuenta, tu historial de reservas y tus solicitudes. No se puede deshacer.','Your account, booking history and requests will be erased. This cannot be undone.')}</p>
        <label class="pay-field"><span>${tr('Confirma con tu contraseña','Confirm with your password')}</span><input id="delPass" type="password" autocomplete="current-password"></label>
        <p class="pay-error" id="delMsg" role="alert"></p>
        <button class="btn btn--ghost btn--small" type="submit">${armedActions['del']?tr('¿SEGURO? PULSA DE NUEVO','SURE? CLICK AGAIN'):tr('ELIMINAR MI CUENTA','DELETE MY ACCOUNT')}</button>
      </form>`}`;
  }
  $('#dashMain').innerHTML=h;
}
function viewBooking(ref){
  const b=bookings.find(x=>x.reference===ref); if(!b) return;
  closeDash();
  bookingConfirmation=b;
  showModal('bookingModal');
  renderBooking();
}
async function cancelBooking(ref){
  if(!confirmTwice('c:'+ref,()=>{if(document.getElementById('dashModal').classList.contains('open')) renderDash(currentDashTab)})) return;
  try{
    const r=await api('POST','/api/bookings/'+encodeURIComponent(ref)+'/cancel',{});
    await loadBookings();
    toast(r.refund>0
      ?tr(`Reserva cancelada. Reembolso de ${fmtEur(r.refund)} en 5-10 días hábiles.`,`Booking cancelled. ${fmtEur(r.refund)} refund in 5-10 business days.`)
      :(r.paid>0?tr('Reserva cancelada dentro de las 12 h: sin reembolso.','Cancelled within 12h: no refund.'):tr('Reserva cancelada.','Booking cancelled.')));
  }catch(e){toast(apiMessage(e));await loadBookings()}
  if(document.getElementById('dashModal').classList.contains('open')) renderDash(currentDashTab);
}

let currentAdminTab='dashboard';
function openAdmin(){
  if(!currentUser||currentUser.role!=='admin'){toast(tr('Acceso reservado a administradores','Admin access only'));return}
  showModal('adminModal');renderAdmin('dashboard');
}
function closeAdmin(){hideModal('adminModal')}
function adminBookingRow(b){
  const armed=!!armedActions['a:'+b.reference];
  const cancelled=b.status==='cancelled';
  const btn=cancelled?`<span class="dash-sub">${tr('Cancelada','Cancelled')}</span>`:`<button class="btn btn--ghost btn--small" onclick="adminCancel('${esc(b.reference)}')">${armed?tr('¿CONFIRMAR?','CONFIRM?'):tr('Cancelar','Cancel')}</button>`;
  return `<div class="dash-card booking-row"><div><strong>${esc(b.reference)}</strong> – ${esc(courtNameById(b.courtId))}${b.coach?` + ${esc(b.coach)}`:''}<br><small>${formatDisplayDate(b.date)} ${esc(b.time)} · ${durationLabel(b.duration)} · ${esc(b.userName||'')} (${esc(b.user||'')}) · ${fmtEur(b.total)} · ${paymentStateLabel(b)}</small></div><div class="booking-row__actions">${btn}</div></div>`;
}
async function adminCancel(ref){
  if(!confirmTwice('a:'+ref,()=>renderAdmin(currentAdminTab))) return;
  try{await api('POST','/api/bookings/'+encodeURIComponent(ref)+'/cancel',{});toast(tr('Reserva cancelada y reembolsada','Booking cancelled and refunded'));await loadBookings()}
  catch(e){toast(apiMessage(e))}
  renderAdmin(currentAdminTab);
}
async function adminSetPlan(id,plan){
  try{await api('POST','/api/admin/users/'+Number(id)+'/membership',{plan});toast(tr('Membresía actualizada','Membership updated'))}
  catch(e){toast(apiMessage(e))}
  renderAdmin('users');
}

// ---- admin: courts with live status and bookings ----------------------------
let adminCourtFilter='all';
function bookingWindow(b){
  const [y,m,d]=String(b.date).split('-').map(Number);
  const [hh,mm]=String(b.time).split(':').map(Number);
  const start=new Date(y,(m||1)-1,d||1,hh||0,mm||0,0,0);
  return {start,end:new Date(start.getTime()+(parseInt(b.duration)||60)*60000)};
}
function clockOf(dt){return String(dt.getHours()).padStart(2,'0')+':'+String(dt.getMinutes()).padStart(2,'0')}
function setAdminCourtFilter(f){adminCourtFilter=f;renderAdmin('courts')}
function renderAdminCourts(bk){
  const now=new Date();
  const info=courts.map(c=>{
    const list=bk.filter(b=>b.courtId===c.id).map(b=>({b,...bookingWindow(b)})).filter(x=>x.end>now).sort((p,q)=>p.start-q.start);
    const current=list.find(x=>x.start<=now&&now<x.end)||null;
    return {c,list,current};
  });
  const nBusy=info.filter(i=>i.current).length, nBooked=info.filter(i=>i.list.length).length;
  const chips=[['all',tr('Todas','All'),courts.length],['busy',tr('Ocupadas ahora','Busy now'),nBusy],['free',tr('Libres ahora','Free now'),courts.length-nBusy],['booked',tr('Con reservas','With bookings'),nBooked]]
    .map(([k,l,n])=>`<button type="button" class="chip ${adminCourtFilter===k?'active':''}" onclick="setAdminCourtFilter('${k}')">${l} · ${n}</button>`).join('');
  const shown=info.filter(i=>adminCourtFilter==='busy'?i.current:adminCourtFilter==='free'?!i.current:adminCourtFilter==='booked'?i.list.length:true);
  const rows=shown.map(({c,list,current})=>{
    const tl=courtTypeLabel(c);
    const status=current
      ?`<span class="court-status court-status--busy">${tr('Ocupada ahora','Busy now')} · ${tr('hasta','until')} ${clockOf(current.end)}</span>`
      :`<span class="court-status court-status--free">${tr('Libre ahora','Free now')}</span>`;
    const next=list.filter(x=>x!==current);
    const sched=list.length
      ?`<ul class="court-sched">${list.slice(0,6).map(x=>`<li><strong>${formatDisplayDate(x.b.date)}</strong> ${clockOf(x.start)}–${clockOf(x.end)} <span class="dash-sub">${esc(x.b.reference)}${x.b.userName?' · '+esc(x.b.userName):''}</span></li>`).join('')}${list.length>6?`<li class="dash-sub">+${list.length-6} ${tr('más','more')}</li>`:''}</ul>`
      :`<p class="dash-sub court-nobook">${tr('Sin reservas próximas','No upcoming bookings')}</p>`;
    return `<div class="dash-card court-admin"><div class="booking-row"><div><strong>${esc(isES()?c.name:c.nameEn)}</strong> <span class="dash-sub">– ${esc(isES()?tl.es:tl.en)} · €${c.price}/h</span></div>${status}</div>${sched}</div>`;
  }).join('');
  return `<h3>${tr('Pistas','Courts')} – ${courts.length}</h3><div class="admin-filters">${chips}</div><div class="admin-scroll">${rows||`<p class="dash-sub">${tr('Ninguna pista coincide.','No courts match.')}</p>`}</div>`;
}
async function renderAdmin(tab){
  currentAdminTab=tab;
  document.querySelectorAll('[data-adash]').forEach(b=>b.classList.toggle('active',b.dataset.adash===tab));
  const main=$('#adminMain');
  main.innerHTML=`<p class="dash-sub">${tr('Cargando…','Loading…')}</p>`;
  let h='';
  try{
    if(tab==='dashboard'){
      const [o,bk]=await Promise.all([api('GET','/api/admin/overview'),api('GET','/api/admin/bookings')]);
      const up=bk.bookings.filter(b=>b.status==='confirmed'&&isUpcoming(b)).reverse().slice(0,8);
      const card=(l,v)=>`<div class="dash-card"><div class="label">${l}</div><strong>${v}</strong></div>`;
      h=`<h3>Dashboard</h3><div class="dash-grid dash-grid--3">
        ${card(tr('Reservas hoy','Bookings today'),o.bookingsToday)}${card(tr('Reservas próximas','Upcoming bookings'),o.bookingsUpcoming)}${card(tr('Ingresos cobrados','Collected revenue'),fmtEur(o.revenue))}
        ${card(tr('Pendiente de cobro en el club','Due at the club'),fmtEur(o.dueAtClub))}${card(tr('Usuarios','Users'),o.users)}${card(tr('Solicitudes de membresía','Membership requests'),o.openRequests)}
      </div><h4 class="admin-h">${tr('Próximas reservas','Next bookings')}</h4>${up.length?up.map(adminBookingRow).join(''):`<p class="dash-sub">${tr('Sin reservas próximas.','No upcoming bookings.')}</p>`}
      <button class="btn btn--ghost" onclick="closeAdmin();openBooking()">+ ${tr('Crear reserva','Create booking')}</button>`;
    }else if(tab==='bookings'){
      const bk=(await api('GET','/api/admin/bookings')).bookings;
      h=`<h3>${tr('Reservas','Bookings')} – ${bk.length}</h3>${bk.length?bk.map(adminBookingRow).join(''):`<p class="dash-sub">${tr('Aún no hay reservas.','No bookings yet.')}</p>`}`;
    }else if(tab==='users'){
      const us=(await api('GET','/api/admin/users')).users;
      h=`<h3>${tr('Usuarios','Users')} – ${us.length}</h3>${us.map(u=>`<div class="dash-card booking-row"><div><strong>${esc(u.name)}</strong> ${u.role==='admin'?'<span class="badge-inline">admin</span>':''}<br><small>${esc(u.email)} · ${u.bookings} ${tr('reservas','bookings')} · ${u.membership?esc(u.membership):tr('sin membresía','no membership')}${u.request?` · <b>${tr('solicita','requests')} ${esc(u.request)}</b>`:''}</small></div>
        <div class="booking-row__actions">${u.request?`<button class="btn btn--ghost btn--small" onclick="adminSetPlan(${u.id},'${esc(u.request)}')">${tr('Aprobar','Approve')}</button>`:''}${u.membership?`<button class="btn btn--ghost btn--small" onclick="adminSetPlan(${u.id},null)">${tr('Quitar plan','Remove plan')}</button>`:''}</div></div>`).join('')}`;
    }else if(tab==='messages'){
      const ms=(await api('GET','/api/admin/messages')).messages;
      h=`<h3>${tr('Mensajes','Messages')} – ${ms.length}</h3>${ms.length?ms.map(m=>`<div class="dash-card"><strong>${esc(m.name)}</strong> · <a href="mailto:${esc(m.email)}">${esc(m.email)}</a>${m.phone?` · ${esc(m.phone)}`:''}<br><small class="dash-sub">${esc(m.topic)} · ${esc(m.created_at.slice(0,16).replace('T',' '))}</small><p class="msg-body">${esc(m.message)}</p></div>`).join(''):`<p class="dash-sub">${tr('Sin mensajes.','No messages.')}</p>`}`;
    }else if(tab==='courts'){
      const bk=(await api('GET','/api/admin/bookings')).bookings.filter(x=>x.status!=='cancelled');
      h=renderAdminCourts(bk);
    }else{
      const groups=surfaceOptions.map(o=>{const list=courts.filter(o.match);return list.length?`<div class="dash-card booking-row"><span>${esc(isES()?o.es:o.en)} (${list.length})</span><span>€${list[0].price}</span></div>`:''}).join('');
      h=`<h3>${tr('Precios por hora','Hourly prices')}</h3><p class="dash-sub">${tr('Precio por hora','Price per hour')}</p>${groups}`;
    }
  }catch(e){
    if(e.status===401||e.status===403){closeAdmin();toast(apiMessage(e));return}
    h=`<p class="pay-error">${apiMessage(e)}</p>`;
  }
  main.innerHTML=h;
}

document.addEventListener('DOMContentLoaded',()=>{
  applyTranslations();
  initSession().then(handleEmailLinks);
  window.addEventListener('hashchange',handleEmailLinks);
  const d=new Date(); const todayIso=dateToIso(d); const qd=$('#qbDate');
  if(qd){ qd.value=todayIso; qd.min=todayIso; if(!bookingState.date) bookingState.date=todayIso; }
  // coach category filters (multi-select)
  document.querySelectorAll('#coachFilters .chip').forEach(ch=>ch.addEventListener('click',()=>{
    const f=ch.dataset.coachFilter;
    if(f==='all'){
      selectedCoachTypes=[];
      document.querySelectorAll('#coachFilters .chip').forEach(x=>x.classList.remove('active'));ch.classList.add('active');
    } else {
      const allChip=document.querySelector('#coachFilters .chip[data-coach-filter="all"]');
      if(allChip) allChip.classList.remove('active');
      const idx=selectedCoachTypes.indexOf(f);
      if(idx>=0){selectedCoachTypes.splice(idx,1);ch.classList.remove('active');}
      else{selectedCoachTypes.push(f);ch.classList.add('active');}
      if(selectedCoachTypes.length===0&&allChip) allChip.classList.add('active');
    }
    renderCoaches('all');
  }));
  // homepage quick book: bound to bookingState through qbSet()
  renderDemand();
  syncQuickBookUI();
  attachDatePicker($('#qbDate'));
  syncQuickBookUI();
  const nr=$('#nextReview'), pr=$('#prevReview');
  if(nr) nr.onclick=()=>{ nextReview(); resetReviewTimer(); };
  if(pr) pr.onclick=()=>{ prevReview(); resetReviewTimer(); };
  resetReviewTimer();initReviewControls();
  const hdrEl=$('#header'), progEl=$('#scrollProgress'), bgEl=$('#heroBg');
  let scrollTick=false;
  const onScroll=()=>{
    scrollTick=false;
    const sc=window.scrollY; hdrEl.classList.toggle('scrolled',sc>20);
    const max=document.documentElement.scrollHeight-window.innerHeight;
    if(progEl) progEl.style.width=(max>0?sc/max*100:0)+'%';
    if(bgEl&&sc<window.innerHeight*1.2) bgEl.style.transform=`scale(${1.05+sc*0.0001}) translateY(${sc*0.12}px)`;
  };
  window.addEventListener('scroll',()=>{if(!scrollTick){scrollTick=true;requestAnimationFrame(onScroll)}},{passive:true});
  onScroll();
  const cur=$('#cursor'); if(cur&&window.matchMedia('(pointer:fine)').matches&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
    let mx=0,my=0,cx=0,cy=0;
    window.addEventListener('mousemove',e=>{mx=e.clientX;my=e.clientY;cur.style.left=mx+'px';cur.style.top=my+'px'});
    const ring=cur.querySelector('.cursor-ring'); let running=false;
    function loop(){cx+=(mx-cx)*0.15;cy+=(my-cy)*0.15;if(ring) ring.style.transform=`translate(-50%,-50%) translate(${cx-mx}px,${cy-my}px)`;
      if(Math.abs(mx-cx)>0.3||Math.abs(my-cy)>0.3) requestAnimationFrame(loop); else running=false}
    window.addEventListener('mousemove',()=>{if(!running){running=true;requestAnimationFrame(loop)}});
    document.querySelectorAll('a,button,.court-card').forEach(el=>{el.addEventListener('mouseenter',()=>cur.classList.add('hover'));el.addEventListener('mouseleave',()=>cur.classList.remove('hover'))});
  }
  const switchLanguage=()=>{
    lang=isES()?'EN':'ES';storeLang(lang);
    applyTranslations();
    toast(isES()?'Idioma: Español':'Language: English');
  };
  $('#langSwitch').onclick=switchLanguage;
  const mobileLangSwitch=$('#mobileLangSwitch'); if(mobileLangSwitch) mobileLangSwitch.onclick=switchLanguage;
  const burger=$('#burger'); if(burger) burger.onclick=()=>$('#mobileNav').classList.toggle('open');
  document.querySelectorAll('#mobileNav a').forEach(a=>a.addEventListener('click',()=>$('#mobileNav').classList.remove('open')));
  const loginBtn=$('#loginBtn'); if(loginBtn) loginBtn.onclick=()=> currentUser?openDash('overview'):openAuth('login');
  const headerBook=$('#headerBook'); if(headerBook) headerBook.onclick=()=>openBooking();
  // court+coach mode toggle in booking modal
  document.querySelectorAll('[data-dash]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('[data-dash]').forEach(x=>x.classList.remove('active'));b.classList.add('active');renderDash(b.dataset.dash)}));
  document.querySelectorAll('[data-adash]').forEach(b=>b.addEventListener('click',()=>renderAdmin(b.dataset.adash)));
  if(!getConsent()){
    // shown once per browser tab: a refresh must not bring it back, and a stored choice hides it for good
    let seen=false; try{seen=sessionStorage.getItem('lapista_cookie_seen')==='1'}catch(_){}
    if(!seen) setTimeout(()=>{const c=$('#cookie'); if(c&&!getConsent()){c.style.display='flex';try{sessionStorage.setItem('lapista_cookie_seen','1')}catch(_){}}},800);
  }
  // ensure review card initial state
  const rc=$('#reviewCard'); if(rc) rc.classList.add('show');
});

let reviewPausedByUser=false, reviewPausedByHover=false;
function resetReviewTimer(){
  if(reviewTimer) clearInterval(reviewTimer);
  if(window.matchMedia('(prefers-reduced-motion: reduce)').matches){reviewTimer=null;return;}
  reviewTimer=setInterval(()=>{if(!reviewPausedByUser&&!reviewPausedByHover&&!document.hidden) nextReview()},6000);
}
function initReviewControls(){
  const stage=document.getElementById('reviewStage'), btn=document.getElementById('reviewPause');
  if(stage){
    ['mouseenter','focusin'].forEach(ev=>stage.addEventListener(ev,()=>{reviewPausedByHover=true}));
    ['mouseleave','focusout'].forEach(ev=>stage.addEventListener(ev,()=>{reviewPausedByHover=false}));
  }
  if(btn) btn.addEventListener('click',()=>{
    reviewPausedByUser=!reviewPausedByUser;
    btn.setAttribute('aria-pressed',String(reviewPausedByUser));
    btn.textContent=reviewPausedByUser?tr('Reanudar','Resume'):tr('Pausa','Pause');
  });
}

// Generic "BOOK COACH" entry point (coaches section).
// Opens the unified coach booking flow at step 1 – the user picks the coach.
// No coach is auto-selected, no coach is remembered from a previous session.
function openCoachBooking(){
  openBooking('court+coach');
  const next=['date','time','duration','surface','court','coach','training'].find(n=>!isStepComplete(n));
  bookingStep=next?stepOf(next):stepOf('checkout');
  renderBooking();
}
function contactStatus(msg,isError){
  const s=document.getElementById('contactStatus');
  if(!s) return;
  s.textContent=msg||'';
  s.className='contact-status'+(msg?(isError?' is-error':' is-ok'):'');
}
async function submitContact(){
  const f=document.getElementById('contactForm');
  if(f&&!f.checkValidity()){
    if(f.reportValidity) f.reportValidity();
    contactStatus(tr('Completa tu nombre y un correo electrónico válido.','Please enter your name and a valid email.'),true);
    return;
  }
  if(!isRealName(document.getElementById('contactName').value)){contactStatus(tr('Introduce un nombre real (solo letras).','Enter a real name (letters only).'),true);return}
  const ph=document.getElementById('contactPhone').value.trim();
  if(ph&&!isRealPhone(ph)){contactStatus(tr('Introduce un teléfono válido (9–15 dígitos).','Enter a valid phone number (9–15 digits).'),true);return}
  const btn=f&&f.querySelector('button[type="submit"]');
  if(btn) btn.disabled=true;
  contactStatus('');
  try{
    await api('POST','/api/contact',{
      name:document.getElementById('contactName').value.trim(),
      email:document.getElementById('contactEmail').value.trim(),
      phone:document.getElementById('contactPhone').value.trim(),
      topic:document.getElementById('contactTopic').value,
      message:document.getElementById('contactMessage').value.trim(),
      website:(document.getElementById('contactWebsite')||{}).value||''
    });
    f.reset();
    contactStatus(tr('Mensaje enviado. Te responderemos en menos de 24 horas.','Message sent. We will reply within 24 hours.'),false);
  }catch(e){contactStatus(apiMessage(e),true)}
  finally{if(btn) btn.disabled=false}
}

// Add coach to court booking (step 5.5)
function renderCoachSuggestion(){
  if(bookingMode!=='court+coach') return '';
  const courtPool=bookingState.court?[bookingState.court]:undefined;
  const avail=getAvailableCoaches(bookingState.date,bookingState.time,parseInt(bookingState.duration)||60,selectedCoachTypes,courtPool);
  const noCoaches=isES()?'No hay entrenadores disponibles para esta hora.':'No coaches available for this time.';
  const title=isES()?'Entrenadores disponibles para tu sesión':'Available coaches for your session';
  const addLabel=isES()?'AÑADIR ENTRENADOR':'ADD COACH';
  const skipLabel=isES()?'Solo pista':'Court only';
  if(avail.length===0){
    return `<div class="coach-suggest"><div class="label" style="color:var(--accent-light);margin:0 0 8px">${title}</div><p style="color:var(--muted);font-size:12px">${noCoaches}</p><button class="btn btn--ghost btn--small" onclick="bookingMode='court';renderBooking()">${skipLabel}</button></div>`;
  }
  const cards=avail.slice(0,3).map(({coach,idx})=>`
    <div class="coach-slot ${bookingState.coachIdx===idx?'selected':''}" onclick="selectCoachForBooking(${idx})">
      <span><strong>${coach.name}</strong> – ${isES()?coach.roleEs:coach.roleEn}</span>
      <span class="slot-status available">€${coach.price}/h</span>
    </div>`).join('');
  return `<div class="coach-suggest"><div class="label" style="color:var(--accent-light);margin:0 0 8px">${title} · ${avail.length}</div>${cards}<div style="display:flex;gap:8px;margin-top:8px"><button class="btn btn--ghost btn--small" onclick="bookingMode='court';renderBooking()">${skipLabel}</button></div></div>`;
}
function selectCoachForBooking(idx){
  if(bookingState.coachIdx!==idx) bookingState.trainingType='';
  bookingState.coachIdx=idx;
  bookingState.coach=coaches[idx];
  renderBooking();
}
function viewAllCoaches(){
  selectedCoachTypes=[];
  document.querySelectorAll('#coachFilters .chip').forEach(x=>x.classList.remove('active'));
  const all=document.querySelector('#coachFilters .chip[data-coach-filter="all"]');
  if(all) all.classList.add('active');
  renderCoaches('all');
  closeBooking();
  const sec=document.getElementById('coaching');
  if(sec) sec.scrollIntoView({behavior:'smooth'});
  toast(isES()?'Mostrando todos los entrenadores':'Showing all coaches');
}
function contactAboutBooking(){
  const parts=[];
  if(bookingState.date) parts.push(formatDisplayDate(bookingState.date));
  if(bookingState.time) parts.push(bookingState.time);
  if(bookingState.duration) parts.push(durationLabel(parseInt(bookingState.duration,10)));
  if(bookingState.surface) parts.push(surfaceLabel(bookingState.surface));
  if(bookingState.court) parts.push(isES()?bookingState.court.name:bookingState.court.nameEn);
  const details=parts.join(' · ');
  closeBooking();
  prefillContact({topic:'coaching',message:isES()
    ? 'Hola, quiero solicitar un entrenador para '+details+'. ¿Podéis asignarme uno?'
    : 'Hello, I would like to request a coach for '+details+'. Could you assign one to me?'});
}
function prefillContact(opts){
  const o=opts||{};
  const wrap=document.getElementById('contactFormWrap');
  if(wrap) wrap.style.display='block';
  const sel=document.getElementById('contactTopic');
  if(sel&&o.topic) sel.value=o.topic;
  const ta=document.getElementById('contactMessage');
  if(ta&&o.message) ta.value=o.message;
  const n=document.getElementById('contactName');
  if(n&&o.name) n.value=o.name;
  const loc=document.getElementById('location');
  if(loc) loc.scrollIntoView({behavior:'smooth',block:'center'});
  setTimeout(()=>{if(ta) ta.focus({preventScroll:true});},500);
  toast(isES()?'Formulario de contacto preparado':'Contact form ready');
}





