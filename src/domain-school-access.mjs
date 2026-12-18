// Narae Domain local adapter. Third-party school sites are not proxied.
// The trusted regional directory comes from the installed portal package.
export function schoolOrigins(regional, profile, options, portalUrl = profile.portalUrl) {
  const systems = options.systems === undefined ? [] : options.systems;
  if (!Array.isArray(systems) || systems.some(s => !['edufine', 'neis'].includes(s)) ||
      new Set(systems).size !== systems.length ||
      (options.allow_local_access !== undefined && typeof options.allow_local_access !== 'boolean'))
    throw new Error('업무 시스템과 로컬 연결 설정을 확인하세요.');
  if ((options.allow_local_access ?? profile.autoAllowLocalAccess) !== true) return [];
  const trusted = regional.resolve(profile.region);
  const origin = (value, reference) => {
    const u = new URL(value);
    if (u.protocol !== 'https:' || u.username || u.password || u.origin !== new URL(reference).origin)
      throw new Error('선택한 교육청의 등록된 HTTPS 출처만 사용할 수 있습니다.');
    return u.origin;
  };
  const main = origin(profile.portalUrl, trusted.portalUrl);
  origin(portalUrl, trusted.portalUrl);
  return [...new Set([main, ...systems.map(key =>
    origin(profile[key + 'Url'], trusted[key + 'Url']))])];
}

export async function prepareSchoolAccess(browser, origins) {
  if (!origins.length) return;
  if (browser.attached || browser.policy || !browser.context?.grantPermissions)
    throw new Error('전용 업무 브라우저에서만 로컬 연결을 허용할 수 있습니다.');
  for (const origin of origins)
    await browser.context.grantPermissions(['local-network-access'], {origin});
  // Preserve only this explicit scope on a replacement isolated context.
  browser.schoolAccess = [...origins];
}
