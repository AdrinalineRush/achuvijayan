// The homepage's traffic reporting: privacy box, page counter, private visit alert and direct contact taps.
// visit-source.js decides whether a visit may be counted. Without it, nothing here reports anything.
(() => {
  const visit=window.visitSource;
  if (!visit) return;
  const endpoint='https://rl-visit-alerts.achuvijayan.workers.dev/visit';
  const tab='rl-visit-alerts-tab-v1';
  function setup() {
    const el=document.createElement('details');
    el.style.cssText='color:var(--muted,#8f8c84);font:12px/1.5 system-ui,sans-serif;padding:12px 20px;max-width:60em;margin:auto;';
    el.setAttribute('aria-label','Traffic privacy');
    const summary=document.createElement('summary');
    summary.textContent='Traffic privacy';
    el.append(summary);
    const para=document.createElement('p');
    para.textContent='This site counts page views, first visits per tab and taps on the email and WhatsApp links. Cloudflare estimates country and city from the connection. A private Telegram alert can include the page, visit time, approximate location and broad browser or device categories. This tab remembers how you arrived, such as Google or LinkedIn, for up to 30 minutes. A link to RenderLogic passes on that word and how many minutes ago you arrived, and RenderLogic saves the word with a brief or enquiry you send. As you reach the commercials, music videos and trailers, this page loads their pictures and muted previews from YouTube. With reduced motion or data saving on, only the pictures load. The box below does not change that. The reporting system does not retain IP addresses or full browser identifiers, and does not identify you. Browser privacy signals are respected. Turning reporting off works straight away, in every tab you have open here.';
    el.append(para);
    const label=document.createElement('label'), checkbox=document.createElement('input');
    checkbox.type='checkbox';checkbox.dataset.privacy='';
    label.append(checkbox,' Disable traffic reporting on this browser');
    el.append(label);
    document.body.append(el);
    visit.current(); // Shows the present choice in the box.
  }
  function record() {
    if (!visit.counts() || document.visibilityState!=='visible') return;
    let firstInTab;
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
  function loadPageCounter() {
    if (!visit.counts()) return;
    window.vaq=window.vaq||[];
    window.vaq.push(['beforeSend',event=>visit.optedOut()?null:{...event,url:location.origin+location.pathname}]);
    const script=document.createElement('script');
    script.async=true;
    script.src='/_vercel/insights/script.js';
    document.head.append(script);
  }
  // The homepage's direct contact routes. Partnership pages and guides count their own.
  document.addEventListener('click',event=>{
    const link=event.target.closest?.('a[href]');
    if (link?.protocol==='mailto:') visit.count('homeEmails');
    else if (link?.hostname==='wa.me') visit.count('homeWhatsapp');
  },true);
  function ready() {
    setup();
    loadPageCounter();
    if(document.visibilityState==='visible') return record();
    function visible(){if(document.visibilityState==='visible'){document.removeEventListener('visibilitychange',visible);record();}}
    document.addEventListener('visibilitychange',visible);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});else ready();
})();
