// Use names recorded with the defending side. Historical reports retain their own unit IDs.
export function alienUnitLabel(unit, names, language, fallback) {
  return names?.[unit]?.[language === "bg" ? 1 : 0] ?? fallback(unit);
}
