const assignableAllianceRoles = Object.freeze(["Member","Co-Leader","Treasurer","Diplomat","General","Strategist"]);

function canManageAlliance(role) {
  return role==="Leader" || role==="Co-Leader";
}

function canManageMember(actorRole,targetRole) {
  return canManageAlliance(actorRole) && targetRole!=="Leader" &&
    (targetRole!=="Co-Leader" || actorRole==="Leader");
}

function canAssignAllianceRole(actorRole,targetRole,nextRole) {
  return canManageMember(actorRole,targetRole) && assignableAllianceRoles.includes(nextRole) &&
    (nextRole!=="Co-Leader" || actorRole==="Leader");
}

module.exports={assignableAllianceRoles,canManageAlliance,canManageMember,canAssignAllianceRole};
