// LA PISTA security regression suite. Run against a THROWAWAY server:
//   TRUST_PROXY=1 PORT=8300 DATA_DIR=./tmp-sec-data ADMIN_PASSWORD='Adm1n-Test-Passw0rd!' npm start   (in one terminal)
//   node security-test.js 8300 ./tmp-sec-data                                                           (in another)
// Security attack suite (runs against a throwaway server + throwaway data dir)
const http=require('http'),fs=require('fs'),path=require('path');
const PORT=process.argv[2]||'8300',DATA=process.argv[3]||'/tmp/sec-data',ADMIN_PW='Adm1n-Test-Passw0rd!';
let pass=0,fail=0;const results=[];
const T=(ok,name,detail='')=>{ok?pass++:fail++;results.push((ok?'PASS ':'FAIL ')+name+(detail?'  ['+detail+']':''));};
function req(method,p,{body,headers={},cookie,raw}={}){return new Promise((res,rej)=>{
 const data=body===undefined?null:(raw?body:JSON.stringify(body));
 const h={...(data!==null?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(data)}:{}),...(cookie?{Cookie:cookie}:{}),...headers};
 const r=http.request({host:'127.0.0.1',port:PORT,method,path:p,headers:h},(rs)=>{let b='';rs.on('data',c=>b+=c);rs.on('end',()=>{let j=null;try{j=JSON.parse(b)}catch{};res({status:rs.statusCode,headers:rs.headers,text:b,json:j,cookie:(rs.headers['set-cookie']||[]).map(c=>c.split(';')[0]).find(c=>c.startsWith('lp_session='))})});});
 r.on('error',rej);if(data!==null)r.write(data);r.end();});}
const XF={'X-Forwarded-For':'203.0.113.7'};
const iso=(d)=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const future=(n)=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)};
const outbox=()=>{try{return fs.readdirSync(path.join(DATA,'outbox')).sort().map(f=>fs.readFileSync(path.join(DATA,'outbox',f),'utf8'))}catch{return[]}};
let ipn=0;async function reg(email,name='Ana Lopez',pw='Str0ng-Pass-Word-1'){return req('POST','/api/register',{body:{name,email,password:pw,consent:true},headers:{'X-Forwarded-For':'172.16.0.'+(++ipn)}})}
(async()=>{
// ---- A. Host header poisoning in reset email
const v=await reg('victim@test.es');
await req('POST','/api/password/forgot',{body:{email:'victim@test.es'},headers:{Host:'evil.example'}});
await new Promise(r=>setTimeout(r,300));
const mails=outbox().filter(m=>/Restablecer|Reset/i.test(m));
T(!mails.some(m=>m.includes('evil.example')),'A1 password-reset link not poisoned by forged Host header',mails.length?'link host checked':'no mail');
// ---- B. recipient injection via email syntax
const inj=await reg('a<victim2@evil.co>');
T(inj.status===400,'B1 register rejects angle brackets in email',inj.status);
const inj2=await reg('a"b@c.co');T(inj2.status===400,'B2 register rejects quotes in email',inj2.status);
const inj3=await reg('a,b@c.co');T(inj3.status===400,'B3 register rejects comma in email',inj3.status);
// ---- C/D. malformed encodings must not 500
let r=await req('GET','/api/me',{cookie:'lp_session=%E0%A4%A'});T(r.status<500,'C1 malformed cookie does not cause 500',r.status);
r=await req('POST','/api/bookings/%E0%A4%A/cancel',{body:{}});T(r.status<500,'D1 malformed path encoding does not cause 500',r.status);
// ---- F. SQL injection probes
for(const p of ["' OR '1'='1","'; DROP TABLE users;--","\" OR 1=1 --"]){
 r=await req('POST','/api/login',{body:{email:p,password:p},headers:XF});T(r.status===401||r.status===429,'F1 SQLi login probe rejected',r.status);}
r=await req('POST','/api/bookings/'+encodeURIComponent("x' OR '1'='1")+'/cancel',{body:{}});T(r.status===401,'F2 SQLi in cancel ref (unauth) 401',r.status);
const users=await req('POST','/api/login',{body:{email:'victim@test.es',password:'Str0ng-Pass-Word-1'}});T(users.status===200,'F3 users table intact after SQLi probes',users.status);
// ---- G. CSRF / cross-origin
let sess=users.cookie;
r=await req('POST','/api/me/profile',{body:{name:'Hacked Name'},cookie:sess,headers:{Origin:'http://evil.example'}});T(r.status===403,'G1 cross-origin POST blocked (Origin)',r.status);
r=await req('POST','/api/me/profile',{raw:true,body:'{"name":"Hacked Name"}',cookie:sess,headers:{'Content-Type':'text/plain'}});T(r.status===415,'G2 text/plain form-style POST rejected',r.status);
r=await req('POST','/api/me/profile',{raw:true,body:'name=Hacked',cookie:sess,headers:{'Content-Type':'application/x-www-form-urlencoded'}});T(r.status===415,'G3 urlencoded POST rejected',r.status);
r=await req('POST','/api/me/profile',{body:{name:'Hacked Name'},cookie:sess,headers:{'Sec-Fetch-Site':'cross-site'}});T(r.status===403,'G4 cross-site Sec-Fetch-Site POST blocked',r.status);
r=await req('OPTIONS','/api/me',{headers:{Origin:'http://evil.example','Access-Control-Request-Method':'GET'}});T(!r.headers['access-control-allow-origin'],'G5 no permissive CORS headers',r.headers['access-control-allow-origin']||'none');
// ---- H. authz / IDOR
for(const p of ['/api/admin/overview','/api/admin/users','/api/admin/messages','/api/admin/bookings']){r=await req('GET',p);T(r.status===401,'H1 '+p+' unauthenticated 401',r.status);r=await req('GET',p,{cookie:sess});T(r.status===403,'H2 '+p+' as normal user 403',r.status);}
r=await req('POST','/api/admin/users/1/membership',{body:{plan:'Performance'},cookie:sess});T(r.status===403,'H3 user cannot grant membership',r.status);
// ---- I. mass assignment
const ma=await req('POST','/api/register',{headers:{'X-Forwarded-For':'172.16.9.9'},body:{name:'Mallory Roe',email:'mal@test.es',password:'Str0ng-Pass-Word-1',consent:true,role:'admin',membership:'Performance',email_verified_at:'2020'}});
T(ma.json&&ma.json.user&&ma.json.user.role!=='admin'&&!ma.json.user.membership&&!ma.json.user.emailVerified,'I1 register ignores role/membership/verified fields');
r=await req('POST','/api/me/profile',{body:{name:'Mallory Roe',role:'admin',membership:'Club'},cookie:ma.cookie});T(r.json&&r.json.user.role!=='admin'&&!r.json.user.membership,'I2 profile ignores role/membership');
// ---- bookings: IDOR cancel
const base={courtId:1,date:future(3),time:'10:00',duration:60,pay:{mode:'onsite'}};
const b1=await req('POST','/api/bookings',{body:base,cookie:sess});T(b1.status===201,'bk0 victim booking created',b1.status+' '+(b1.json&&b1.json.message||''));
const ref=b1.json&&b1.json.booking&&b1.json.booking.reference;
r=await req('POST','/api/bookings/'+ref+'/cancel',{body:{},cookie:ma.cookie});T(r.status===404,'H4 IDOR: other user cannot cancel booking',r.status);
r=await req('GET','/api/bookings',{cookie:ma.cookie});T(!/victim@test/.test(r.text)&&!/LAPISTA-/.test(r.text),'H5 other users bookings anonymised in list');
// ---- input validation
const bad=[['neg duration',{...base,duration:-60}],['huge duration',{...base,duration:100000}],['string court',{...base,courtId:'1; DROP'}],['bad date',{...base,date:'2026-13-45'}],['xss date',{...base,date:'<script>'}],['past',{...base,date:'2020-01-01'}],['array body fields',{...base,courtId:[1]}],['bad coach',{...base,coachIdx:999,training:'private'}],['bad training',{...base,coachIdx:0,training:'<img src=x onerror=1>'}],['bad pay mode',{...base,pay:{mode:'free'}}],['bad method',{...base,pay:{mode:'full',method:'bitcoin',last4:'1234'}}],['card w/o last4',{...base,pay:{mode:'full',method:'card'}}],['card number as last4',{...base,pay:{mode:'full',method:'card',last4:'4242424242424242'}}]];
for(const [n,b] of bad){r=await req('POST','/api/bookings',{body:{...b,time:b.time||'10:00'},cookie:sess});T(r.status>=400&&r.status<500,'V1 booking rejects: '+n,r.status);}
r=await req('POST','/api/bookings',{body:{...base,date:future(4),price:1,total:0.01,courtTotal:0,pay:{mode:'full',method:'card',last4:'4242',amount:0}},cookie:sess});
T(r.status===201&&r.json.booking.total===22,'V2 client-supplied price ignored (server price 22)',r.json&&r.json.booking&&r.json.booking.total);
r=await req('POST','/api/bookings',{body:base,cookie:sess});T(r.status===409,'V3 double booking same slot rejected',r.status);
// ---- name / contact validation and XSS
for(const n of ['<script>alert(1)</script>','Ana<img src=x onerror=alert(1)>','Robert\'); DROP TABLE users;--','Ana1234','Ana\u202eLopez']){r=await reg('x'+Math.random().toString(36).slice(2,8)+'@test.es',n);T(r.status===400,'X1 register rejects name payload: '+JSON.stringify(n).slice(0,30),r.status);}
r=await req('POST','/api/contact',{body:{name:'Ana Lopez',email:'a@test.es',topic:'<x>',message:'<script>alert(1)</script>'}});T(r.status===201,'X2 contact accepts text (escaped on output) / topic whitelisted',r.status);
// ---- J. bruteforce
let blocked=false;for(let i=0;i<30;i++){r=await req('POST','/api/login',{body:{email:'victim@test.es',password:'wrong'+i}});if(r.status===429){blocked=true;break;}}T(blocked,'J1 login brute force rate-limited');
r=await req('POST','/api/login',{body:{email:'victim@test.es',password:'Str0ng-Pass-Word-1'}});T(r.status===429,'J2 correct password also locked during brute-force window',r.status);
// contact spam
let cb=false;for(let i=0;i<12;i++){r=await req('POST','/api/contact',{body:{name:'Spam Bot',email:'s@test.es',topic:'general',message:'buy now '+i}});if(r.status===429){cb=true;break;}}T(cb,'J3 contact form flood rate-limited');
r=await req('POST','/api/contact',{body:{name:'Spam Bot',email:'s2@test.es',topic:'general',message:'honeypot',website:'http://spam.example'}});T(r.status===429||r.status===201&&r.json.ok===true,'J4 honeypot request handled silently (no error leak)',r.status);
// ---- L. body handling
r=await req('POST','/api/contact',{raw:true,body:'{"a":"'+'x'.repeat(30000)+'"}'});T(r.status===413,'L1 oversized body 413',r.status);
r=await req('POST','/api/login',{raw:true,body:'{bad json'});T(r.status===400||r.status===429,'L2 invalid JSON 400',r.status);
r=await req('POST','/api/register',{raw:true,body:'{"__proto__":{"role":"admin"},"name":"Zed Zed","email":"zed@test.es","password":"Str0ng-Pass-Word-1","consent":true}'});T(r.status!==500,'L3 __proto__ payload no 500',r.status);
// ---- M. static file exposure
for(const p of ['/data/lapista.db','/data/lapista.db-wal','/.env','/.env.example','/api.js','/server.js','/db.js','/mailer.js','/package.json','/README.md','/../etc/passwd','/%2e%2e/etc/passwd','/assets/../server.js','/data/outbox/','/audit.js','/app.before-backend.js','/.git/config']){r=await req('GET',p);T(r.status===404||r.status===400,'M1 not exposed: '+p,r.status);}
// ---- N. headers
r=await req('GET','/');const H=r.headers;
T(!!H['content-security-policy']&&!/script-src[^;]*unsafe-inline/.test(H['content-security-policy'].replace(/script-src-attr[^;]*/,'')),'N1 CSP present, script-src without unsafe-inline');
T(H['x-content-type-options']==='nosniff','N2 nosniff');T(H['x-frame-options']==='DENY'&&/frame-ancestors 'none'/.test(H['content-security-policy']),'N3 clickjacking protection');
T(!!H['referrer-policy'],'N4 Referrer-Policy');T(!!H['permissions-policy'],'N5 Permissions-Policy');
T(!!H['cross-origin-opener-policy'],'N6 COOP header');T(!!H['cross-origin-resource-policy'],'N7 CORP header');
T(!H['x-powered-by']&&!/node|express/i.test(H['server']||''),'N8 no framework/version disclosure',H['server']||'');
r=await req('GET','/',{headers:{'X-Forwarded-Proto':'https'}});T(!!r.headers['strict-transport-security'],'N9 HSTS sent when served over HTTPS (behind proxy)');
r=await req('GET','/api/me');T(/no-store/.test(r.headers['cache-control']||''),'N10 API responses not cacheable');
// ---- O. sessions
const l=await req('POST','/api/login',{body:{email:'mal@test.es',password:'Str0ng-Pass-Word-1'}});
T(/HttpOnly/i.test((l.headers['set-cookie']||[''])[0])&&/SameSite=Lax/i.test((l.headers['set-cookie']||[''])[0]),'O1 session cookie HttpOnly + SameSite');
T(l.cookie&&l.cookie.length>40,'O2 session token long/random',l.cookie&&l.cookie.length);
await req('POST','/api/logout',{body:{},cookie:l.cookie});r=await req('GET','/api/me',{cookie:l.cookie});T(r.json&&r.json.user===null,'O3 logout invalidates server-side session');
const l2=await req('POST','/api/login',{body:{email:'mal@test.es',password:'Str0ng-Pass-Word-1'}});const l3=await req('POST','/api/login',{body:{email:'mal@test.es',password:'Str0ng-Pass-Word-1'}});
r=await req('POST','/api/me/password',{body:{current:'Str0ng-Pass-Word-1',password:'An0ther-Strong-Pw-9'},cookie:l2.cookie});T(r.status===200,'O4 change password ok',r.status);
r=await req('GET','/api/me',{cookie:l3.cookie});T(r.json&&r.json.user===null,'O5 password change signs out other sessions');
// reset token single-use
await req('POST','/api/password/forgot',{body:{email:'mal@test.es'}});await new Promise(r=>setTimeout(r,300));
const rm=outbox().filter(m=>/To: mal@test.es/.test(m)&&/#reset=/.test(m)).pop();const tok=rm&&rm.match(/#reset=([\w-]+)/)[1];
r=await req('POST','/api/password/reset',{body:{token:tok,password:'Yet-An0ther-Pw-77'}});T(r.status===200,'O6 reset token works once',r.status);
r=await req('POST','/api/password/reset',{body:{token:tok,password:'Hijack-Pass-Word-1'}});T(r.status===400,'O7 reset token cannot be reused',r.status);
r=await req('POST','/api/password/reset',{body:{token:'x'.repeat(43),password:'Hijack-Pass-Word-1'}});T(r.status===400,'O8 random token rejected',r.status);
// ---- Q. password policy
for(const pw of ['12345678','password','qwertyui','aaaaaaaa','lapista123']){r=await reg('pw'+Math.random().toString(36).slice(2,7)+'@test.es','Ana Lopez',pw);T(r.status===400,'Q1 weak/common password rejected: '+pw,r.status);}
r=await reg('same@test.es','Ana Lopez','same@test.es');T(r.status===400,'Q2 password equal to email rejected',r.status);
// ---- K. slot hoarding
const hog=await reg('hog@test.es','Hog Hogg');let made=0;for(let i=0;i<40;i++){const rr=await req('POST','/api/bookings',{body:{courtId:2+(i%10),date:future(10+Math.floor(i/10)),time:'12:00',duration:60,pay:{mode:'onsite'}},cookie:hog.cookie});if(rr.status===201)made++;}
T(made<=10,'K1 one account cannot hoard unlimited upcoming slots',made+' created');
// ---- session cap
let cookies=[];for(let i=0;i<14;i++){const x=await req('POST','/api/login',{body:{email:'hog@test.es',password:'Str0ng-Pass-Word-1'},headers:{'X-Forwarded-For':'10.0.0.'+i}});if(x.cookie)cookies.push(x.cookie);}
const alive=[];for(const c of cookies){const x=await req('GET','/api/me',{cookie:c});if(x.json&&x.json.user)alive.push(c);}
T(alive.length<=10,'K2 number of simultaneous sessions per account capped',alive.length+' alive of '+cookies.length);
console.log(results.join('\n'));console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);
})().catch(e=>{console.log(results.join('\n'));console.error('SUITE ERROR',e);process.exit(1)});
