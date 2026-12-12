// Use names recorded with the defending side. Historical reports retain their own unit IDs.
export function alienUnitLabel(unit, names, language, fallback) {
  const name=names?.[unit]?.[language==="bg"?1:0];
  return language==="ru"?fallback(name??unit):name??fallback(unit);
}
