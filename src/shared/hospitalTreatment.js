const mobilizationSources = Object.freeze([
  "player-defense",
  "player-attack",
  "alien-base",
  "orange-empire-defense",
  "player-support",
]);
const manualTreatmentSources = Object.freeze([...mobilizationSources, "saturday-invasion"]);

function canStartHospitalTreatment(entry) {
  return entry.status === "waiting" && manualTreatmentSources.includes(entry.source);
}

module.exports = { mobilizationSources, manualTreatmentSources, canStartHospitalTreatment };
