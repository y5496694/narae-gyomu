import fs from 'node:fs';
import path from 'node:path';
import {chromium} from 'playwright-core';
import {browserPath, webUrl} from '../packages/narae_browser/src/browser.mjs';
import {APP, DATA, HOME, TMP, readJSON} from './paths.mjs';
import {run} from './process.mjs';

const origin = 'https://klef.cbe.go.kr';

// Check the installed association through the pack's own signature verifier.
// Never capture an external protocol URL or replay the browser's request.
async function verifyHandler() {
  const python = path.resolve(HOME, readJSON(path.join(HOME,'runtime.json')).python);
  const check = path.join(APP,'packages/narae_gyomoo_portal/skills/wxs-cli/scripts/wxs_launch.py');
  const result = await run(python, ['-I','-B','-c',
    "import json,runpy,sys; print(json.dumps(runpy.run_path(sys.argv[1])['registered_handler']()['signature']))",
    check], {timeout:25000});
  return result === 'Valid HANDYSOFT';
}

export async function allowWxs({settings, region, platform = process.platform, verify = verifyHandler}) {
  if (platform !== 'win32' || region !== '충북' || settings?.enabled !== true) return false;
  try { return (await verify()) === true; } catch { return false; }
}

export function wxsPreferences() {
  return {
    protocol_handler: {allowed_origin_protocol_pairs: {[origin]: {wxsclient: true}}},
    credentials_enable_service: false,
    profile: {password_manager_enabled: false}
  };
}

export async function configuredWxs() {
  const settings = readJSON(path.join(DATA,'data/wxs-auto-open.json'), {});
  if (settings.enabled !== true) return false;
  const {region} = readJSON(path.join(DATA,'data/school-profile.json'), {});
  return allowWxs({settings,region});
}

// Each launch gets its own empty directory. Only the opt-in survives a restart.
export async function startWxsBrowser(engine, {headed = false, acceptDownloads = false} = {}) {
  fs.mkdirSync(TMP, {recursive:true});
  const dir = fs.mkdtempSync(path.join(TMP,'wxs-browser-'));
  const remove = async () => {
    if (path.dirname(path.resolve(dir)) !== path.resolve(TMP) ||
        !/^wxs-browser-[a-z0-9]{6}$/i.test(path.basename(dir))) throw Error('Unexpected profile directory');
    await fs.promises.rm(dir,{recursive:true,force:true,maxRetries:8,retryDelay:150});
  };
  let context;
  try {
    fs.mkdirSync(path.join(dir,'Default'));
    fs.writeFileSync(path.join(dir,'Default','Preferences'),JSON.stringify(wxsPreferences()),{flag:'wx'});
    context = await chromium.launchPersistentContext(dir, {
      headless:!headed, executablePath:browserPath(), viewport:{width:1280,height:900},
      locale:'ko-KR', acceptDownloads, serviceWorkers:'block'
    });
    engine.context = context;
    engine.browser = context.browser();
    engine.browser.once('disconnected', () => {
      engine.wxsCleanup = remove().catch(() => { engine.errors.push('임시 WXS 브라우저 폴더 정리 실패'); });
    });
    context.setDefaultTimeout(12000);
    engine.pages = [];
    const watch = page => {
      engine.pages.push(page);
      page.on('framenavigated', frame => {
        if (frame === page.mainFrame() && page === engine.page) engine.invalidate();
      });
      page.on('pageerror', e => {
        engine.errors.push(e.message.slice(0,200));
        engine.errors = engine.errors.slice(-10);
      });
    };
    context.on('page',watch);
    for (const page of context.pages()) watch(page);
    await context.route('**/*', route => {
      const request = route.request();
      if (engine.policy && request.isNavigationRequest()) {
        try { webUrl(request.url(),engine.policy.hosts); } catch { return route.abort('blockedbyclient'); }
        if (!['GET','HEAD'].includes(request.method())) return route.abort('blockedbyclient');
      }
      return route.continue();
    });
    engine.page = engine.pages[0] || await context.newPage();
    engine.frame = null;
    engine.invalidate();
    return {browser:'chromium',headless:!headed,isolated:true,wxsAutoOpen:true};
  } catch (error) {
    await context?.close().catch(()=>{});
    await (engine.wxsCleanup || remove());
    throw error;
  }
}

export async function portalOptions(browser, cfg, args) {
  if (!browser.wxsAutoOpen || browser.attached || cfg.region !== '충북') return args;
  if ((args.allow_local_access ?? cfg.autoAllowLocalAccess) !== true) return args;
  const targets = [cfg.portalUrl,...(args.systems || []).map(s => s === 'neis' ? cfg.neisUrl : cfg.edufineUrl)];
  const origins = targets.map(value => {
    const url = new URL(value);
    if (url.username || url.password ||
        !['https://cbe.eduptl.kr','https://cbe.neis.go.kr',origin].includes(url.origin))
      throw Error('충북 업무 사이트 주소를 확인하세요.');
    return url.origin;
  });
  for (const site of new Set(origins))
    await browser.context.grantPermissions(['local-network-access'], {origin:site});
  // Native Chrome owns the single handoff. Do not install a second launcher.
  return {...args,allow_local_access:false};
}
