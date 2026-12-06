const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { chmodSync, mkdtempSync, readdirSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const { chromium } = require('/usr/local/lib/node_modules/playwright');

async function checkServer(dir, binary, args, port, body) {
  const child = spawn(binary, args, { cwd: dir, stdio: 'inherit' });
  let error;
  const closed = new Promise((resolve) => {
    child.once('error', (cause) => { error = cause; });
    child.once('close', resolve);
  });
  const url = `http://127.0.0.1:${port}/`;
  try {
    let response;
    for (let attempt = 0; attempt < 50; attempt++) {
      if (error) throw error;
      assert.equal(child.exitCode, null, `${binary} exited before serving`);
      try { response = await fetch(url, { signal: AbortSignal.timeout(300) }); }
      catch { await sleep(100); continue; } // Only retry while starting.
      break;
    }
    assert.ok(response, `${binary} never answered ${url}`);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), body);
    console.log(`${binary}: HTTP 200, exact response body`);
  } finally {
    child.kill('SIGTERM');
    const killTimer = setTimeout(() => child.kill('SIGKILL'), 2_000);
    await closed;
    clearTimeout(killTimer);
  }
}

(async () => {
  // Contents guard: this image ships the Chromium headless shell only. A full
  // Chromium/Chrome for Testing tree would add the proprietary Widevine module
  // and its redistribution restriction, so its presence is a build defect.
  const browsers = process.env.PLAYWRIGHT_BROWSERS_PATH || '/ms-playwright';
  const installed = readdirSync(browsers);
  assert.ok(
    installed.some((name) => /^chromium_headless_shell-\d+$/.test(name)),
    `headless shell missing under ${browsers}: ${installed.join(', ')}`
  );
  assert.ok(
    !installed.some((name) => /^chromium-\d+$/.test(name)),
    `full chromium must not be installed: ${installed.join(', ')}`
  );
  console.log(`Browser tree: ${installed.sort().join(', ')}`);

  const dir = mkdtempSync(join(tmpdir(), 'ci-browser-'));
  try {
    chmodSync(dir, 0o755); // The nginx worker drops privileges.
    writeFileSync(join(dir, 'index.html'), 'nginx smoke');
    const nginxConf = join(dir, 'nginx.conf');
    writeFileSync(nginxConf, `pid ${dir}/nginx.pid;
error_log stderr;
events {}
http { access_log off; server { listen 127.0.0.1:18080; root ${dir}; } }
`);
    await checkServer(dir, 'nginx', ['-p', `${dir}/`, '-c', nginxConf, '-g', 'daemon off;'], 18080, 'nginx smoke');
    const caddyConf = join(dir, 'Caddyfile');
    writeFileSync(caddyConf, '{\n  admin off\n  auto_https off\n}\nhttp://127.0.0.1:18081 {\n  respond "caddy smoke"\n}\n');
    await checkServer(dir, 'caddy', ['run', '--config', caddyConf, '--adapter', 'caddyfile'], 18081, 'caddy smoke');
    const browser = await chromium.launch({ timeout: 15_000 });
    try {
      const page = await browser.newPage();
      await page.goto('data:text/html,<title>offline smoke</title>', { timeout: 5_000 });
      assert.equal(await page.title(), 'offline smoke');
      console.log(`Chromium headless shell ${browser.version()}: page assertion passed`);
    } finally { await browser.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
