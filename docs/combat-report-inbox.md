# Combat report inbox and Orange Empire dispatch
The personal inbox keeps the latest 100 entries across its report categories.
Older entries roll out of this projection. Settlement rows, older reports used by
event history, and shared references are retained. Alliance visual references are
available to the sender and delivered recipients while they belong to that alliance.
Round views use the stored formations, losses, restorations and end-of-round counts.
Missing historical fields stay unavailable.

An Orange Empire army first allocates its population across available roles,
weighted by the square root of the population available for each role. If the
result falls short of the exact dispatch limit, a bounded fill tries to retain the
role mix. The original exact-population solver remains available when that mix is
infeasible. The previous fallback solved the whole army in inventory iteration
order and could concentrate most of the dispatch in the earliest eligible types.
The scheduler still uses the commander's practiced formation, existing rotation
and Emperor fallback. If the Emperor also cannot field exactly 50,000 weighted
population, the slot is skipped. No troops are added to inventory.
