// A browser that cannot reach the internet. The checks answer live addresses themselves. Anything that slips
// past them, such as an early connection, meets this trap on the same machine instead, and is written down.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
export async function launch(engine) {
  const pw = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const escaped = [];
  const trap = createServer((req, res) => { escaped.push(req.url); res.writeHead(502).end(); });
  trap.on('connect', (req, socket) => { escaped.push(req.url); socket.on('error', () => {}); socket.end('HTTP/1.1 502 Blocked\r\n\r\n'); });
  await new Promise(ready => trap.listen(0, '127.0.0.1', ready));
  const browser = await pw[engine].launch({proxy: {server: 'http://127.0.0.1:' + trap.address().port, bypass: '127.0.0.1,localhost'}});
  // A window closed while it is still loading or sending can let a request past the checks. WebKit even lets a
  // count through. Leaving every page first lets those requests finish here or stop.
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async options => {
    const context = await newContext(options), end = context.close.bind(context);
    context.close = async () => {
      await Promise.all(context.pages().map(page => {
        page.removeAllListeners('pageerror'); // A test's own setup script can fail on the blank page.
        return page.goto('about:blank').catch(() => {});
      }));
      await end();
    };
    return context;
  };
  // Prove the trap works before relying on it. This request reaches the trap and goes no further.
  const probe = await browser.newPage();
  await assert.rejects(probe.goto('https://example.com/', {timeout: 10000}));
  await probe.close();
  assert(escaped.some(url => url.includes('example.com')), 'the trap must see what the checks do not');
  escaped.length = 0;
  return {browser, async close() {
    await browser.close(); trap.close();
    // WebKit opens an empty connection to each page's own host early and never sends a request on it.
    const early = engine === 'webkit' ? ['www.achuvijayan.com', 'www.renderlogic.in', 'www.youtube-nocookie.com'] : [];
    assert.deepEqual([...new Set(escaped)].filter(url => !early.includes(url.replace(/:443$/, ''))), [], 'nothing else tried to leave this machine');
  }};
}
