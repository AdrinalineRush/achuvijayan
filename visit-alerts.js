(() => {
  const endpoint='https://rl-visit-alerts.achuvijayan.workers.dev/visit';
  const opt='rl-visit-alerts-opt-out';
  const queryOptOut=new URLSearchParams(location.search).get('counts')==='off';
  const tab='rl-visit-alerts-tab-v1';
  let firstInTab=false;
  function disabled() {
    if(queryOptOut || navigator.globalPrivacyControl===true || ['1','yes'].includes(String(navigator.doNotTrack || window.doNotTrack).toLowerCase())) return true;
    try{return localStorage.getItem(opt)==='1';}catch{return true;}
  }
  function setup() {
    const el=document.createElement('details');
    el.style.cssText='color:#777;font:12px/1.5 system-ui,sans-serif;padding:12px 20px;max-width:60em;margin:auto;';
    el.setAttribute('aria-label','Traffic privacy');
    const summary=document.createElement('summary');
    summary.textContent='Traffic privacy';
    el.append(summary);
    const para=document.createElement('p');
    para.textContent='This site counts page views and first visits per tab. Cloudflare estimates country and city from the connection. A private Telegram alert can include the page, visit time, approximate location and broad browser or device categories. The reporting system does not retain IP addresses or full browser identifiers, and does not identify you. Browser privacy signals are respected.';
    el.append(para);
    const label=document.createElement('label'), checkbox=document.createElement('input');
    checkbox.type='checkbox';checkbox.dataset.privacy='';checkbox.checked=disabled();
    if(queryOptOut || navigator.globalPrivacyControl===true || ['1','yes'].includes(String(navigator.doNotTrack || window.doNotTrack).toLowerCase())) checkbox.disabled=true;
    label.append(checkbox,' Disable traffic reporting on this browser');
    el.append(label);
    checkbox.addEventListener('change',()=>{try{if(checkbox.checked)localStorage.setItem(opt,'1');else localStorage.removeItem(opt);}catch{}});
    document.body.append(el);
  }
  function record() {
    if (disabled() || document.visibilityState!=='visible') return;
    try{
      firstInTab=sessionStorage.getItem(tab)!=='1';
      sessionStorage.setItem(tab,'1');
    }catch{return;}
    fetch(endpoint,{
      method:'POST',credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,
      headers:{'content-type':'text/plain;charset=UTF-8'},
      body:JSON.stringify({path:location.pathname,firstInTab})
    }).catch(()=>{});
  }
  function ready() {
    setup();
    if(document.visibilityState==='visible') return record();
    function visible(){if(document.visibilityState==='visible'){document.removeEventListener('visibilitychange',visible);record();}}
    document.addEventListener('visibilitychange',visible);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});else ready();
})();
