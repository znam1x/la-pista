(function(){
  var lang='ES';
  try{lang=localStorage.getItem('lapista_lang')||sessionStorage.getItem('lapista_lang')||((navigator.language||'es').toLowerCase().indexOf('es')===0?'ES':'EN')}catch(e){}
  function apply(){
    document.documentElement.lang=lang==='ES'?'es':'en';
    document.title=document.title.replace(/ – LA PISTA$/,'')+' – LA PISTA';
    var b=document.getElementById('legalLang');if(b)b.textContent=lang==='ES'?'ES / EN':'EN / ES';
  }
  var btn=document.getElementById('legalLang');
  if(btn)btn.addEventListener('click',function(){
    lang=lang==='ES'?'EN':'ES';
    try{sessionStorage.setItem('lapista_lang',lang);if(localStorage.getItem('lapista_lang'))localStorage.setItem('lapista_lang',lang)}catch(e){}
    apply();
  });
  apply();
})();
