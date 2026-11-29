# Alien Base combat

The [approved data tables](../src/shared/alienBaseCombatConfig.js) are the source of truth for all 20 levels. The file contains the complete inclusive garrison ranges, canonical combat IDs and both display languages, the category upgrade schedule, commander protocol tiers and the six Inferno Knight loadouts. The server validates the tables and their existing unit profiles on startup.

Each difficulty has one persistent garrison and equipment loadout shared across its map locations, matching the existing level-based Alien Base lifecycle. The SQLite table `alien_base_defenses` stores the rolled quantities and equipped items. Initial creation is idempotent. An attack resolves against that defense snapshot without depleting the map garrison. Scouts, the simulator and the map read the same saved quantities. When balancing ranges or loadouts in future, use an explicit migration if existing garrisons should be replaced.

Alien defenders use the standard unit profiles and category upgrades. Level 20 may read military upgrade Level 11 from the existing combat tables. In the combat stat formula, Level 1 is the base stat, and Level 11 applies the first ten upgrade entries. Inferno Knight items are generated at the listed level and applied directly using the common equipment effects. Player forging and equipment drops keep their existing rarity rules. Neural Command uses the shared desertion mechanic.

Completed battles retain their original combat trace, equipment and display names. New reports snapshot both knights and the defending military and commander bonuses. Old reports continue to use their original unit IDs and equipment snapshots. Orange Empire and the Saturday invasion retain their original garrison templates.
