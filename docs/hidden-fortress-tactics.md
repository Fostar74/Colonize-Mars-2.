# Hidden Fortress tactical combat

Each attempt snapshots the existing temporary army, the fixed obstacle garrison, military upgrades, commander protocols and equipped items. Players choose a surviving group that has yet to act this round and a living enemy in range. The server resolves the chosen attack and the garrison's response. Each group acts once per round. If one side runs out of eligible groups, the other can finish its remaining attacks. Orange Empire commanders use the same rules with automated choices.

Unit profiles, flat equipment modifiers, attack and health multipliers, evasion and desertion come from the shared combat formulas. A group retains partial damage from one attack to the next. This makes concentrating fire meaningful even when an individual hit inflicts no casualties. Regeneration applies to eligible losses at the end of a round while both sides remain in battle. A side loses when all of its groups are eliminated, or the player fails to clear the garrison in 80 rounds.

Starting reserves one attempt for that UTC day. A signed-in player can resume from the last confirmed version, including after midnight, while the same weekly season is open. Stale or duplicate turns never fire a second shot. At Monday 00:00 UTC, unfinished battles are recorded as defeats before weekly rewards are settled. Completed reports from before the tactical update retain their original data.

## Equal-army rules (version 2)

New battles deploy 100 of each ground unit on both sides. The garrison uses fixed upgrades of levels 1–9 by obstacle tier, with two extra levels for bosses. The fixed attack modifier is −24% to 0% by tier, plus five percentage points for bosses. The fixed life modifier is −18% to 0%, also with a five-point boss bonus. Garrison boots give 2% to 20% by tier, plus six points for bosses. Its gloves suppress 0% to 12%, plus four points for bosses.

Boots and gloves use the Labyrinth's forge conversion of one item level per percentage point, capped at 50. For the Fortress, subtract opposing glove percentage points from the side's boot percentage, with a minimum of zero. Once per round, restore up to the resulting percentage of the selected group's snapshot maximum HP, rounded down and capped by damage taken. For example, 20% boots against 8% gloves restores up to 720 HP to a group with 6,000 maximum HP. Count is the ceiling of remaining group HP divided by HP per individual unit, so a partially healthy troop remains present. Players pick their group while the AI picks its group's lowest absolute remaining HP. When a side still has troops, its fallen groups are eligible. Terminal battles cannot heal.

Version 2 replaces the old automatic casualty-fraction recovery in this mode with the boots-versus-gloves action. The old Combat Recovery percentage is not added a second time. Active version 1 battles retain their saved garrison, profile and original recovery. Completed reports keep their original data.
