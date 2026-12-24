// Works out kill knockback on its own thread, so the page keeps drawing. Asked for a spot, it answers with that one
// first, then the distances around it. The page falls back to doing this itself where workers aren't available.
importScripts(...['formulas', 'knockback', 'killplanner-data', 'killplanner-core', 'ceruledgetrapping-core']
	.map(name => name + '.js' + self.location.search));
const sent = new Set(), spot = (w, d) => [w.opp, w.stage, d].join('|');
let running = false;
const solver = CeruCore.solver(
	(w, d) => d === w.shipped || sent.has(spot(w, d)),
	(w, d, kb) => { sent.add(spot(w, d)); postMessage({ opp: w.opp, stage: w.stage, d, kb }); });
// Short turns let a newer request in
function turn() { running = solver.step(10); if (running) setTimeout(turn, 0); }
onmessage = e => { if (solver.ask(e.data) && !running) { running = true; turn(); } };
