// CeruLedgetrapping: which moves the table shows, the three DI cases, and the knockback needed to kill in each.
// Physics and formula come from killplanner-core.js. Used by the page and by tools/build_ceruledgetrapping_table.py,
// so the shipped table and live results can't drift apart.
var CeruCore = (function () {
	'use strict';
	const Core = KPCore;
	const VERSION = 'ceru-1';        // bump when the moves, DI cases or default spot change, then rebuild the table
	const DEFAULT_D = 1;             // units from the ledge

	const variant = id => Core.VARIANTS.find(v => v.id === id);
	// Table rows, top to bottom. A row with two variants shows them as a pair (full hop / short hop).
	const ROWS = [
		{ move: 'Bair', hop: 'FH / SH', ids: ['bairFH', 'bairSH'], says: ['full hop', 'short hop'] },
		{ move: 'Upair', hop: 'SH', ids: ['uairSH'], says: ['short hop'], group: 'top' },
		{ move: 'Upair', hop: 'FH', ids: ['uairFH'], says: ['full hop'], group: 'mid' },
		{ move: 'Upair', hop: 'DJ', ids: ['uairDJ'], says: ['double jump'], group: 'end' },
		{ move: 'Ftilt', ids: ['ftilt'] },
		{ move: 'Dash attack', ids: ['dash'] },
		{ move: 'Dair', hop: 'FH / SH', ids: ['dairFH', 'dairSH'], says: ['full hop', 'short hop'] },
		{ move: 'Uptilt', ids: ['utilt'] }
	];
	const COMBOS = [...new Set(ROWS.flatMap(r => r.ids.map(id => variant(id).combo)))];
	const CLASS_KEYS = [...new Set(COMBOS.map(c => c.split('@')[0]))];

	// DI cases. 'o' DI out: stick held straight away from the stage during the launch, then nothing (as with no DI).
	// 'n' no DI. 'b' optimal DI: best survival stick, then holding back toward the stage after hitstun.
	const MODES = ['o', 'n', 'b'];
	const OUT_STICK = Core.S1.find(s => s.y === 0 && s.x > 0);

	// Flight tables for one opponent (independent of stage and distance). jobs: small steps, so a page can spread
	// them over several frames.
	function flights(opp) {
		const a = Core.character(opp), env = {}, jobs = [];
		for (const ck of CLASS_KEYS) {
			const cls = Core.CLASSES[ck], e = env[ck] = { o: null, n: null, b: [] };
			jobs.push(() => { e.n = Core.envelope(cls, Core.S5[0], a, Core.MODEL.n); e.o = Core.envelope(cls, OUT_STICK, a, Core.MODEL.n); });
			Core.S5.forEach((s, i) => jobs.push(() => { e.b[i] = Core.envelope(cls, s, a, Core.MODEL.b); }));
		}
		return { a, env, jobs };
	}
	// Knockback from which the launch always kills; needs the opponent's finished flight tables
	function killKB(fl, stageName, combo, d, mode) {
		const st = Core.stage(stageName), [ck, h] = combo.split('@'), cls = Core.CLASSES[ck], e = fl.env[ck];
		const x0 = st.ledgeX - d, y0 = st.floorY(x0) + +h;
		if (mode === 'o') return Core.exactKB(cls, OUT_STICK, fl.a, x0, y0, st.blast, Core.estimateKB(e.o, x0, y0, st.blast), Core.MODEL.n);
		return Core.kbStar(cls, mode === 'n' ? [e.n] : e.b, fl.a, x0, y0, st.blast, mode);
	}
	const percent = (id, L, kb, weight, stock) => Core.percentFor(variant(id), L, kb, weight, stock);
	const tableKey = () => [VERSION, Core.VERSION, KP_DATA.hash].join('|');

	return { VERSION, DEFAULT_D, ROWS, COMBOS, MODES, variant, flights, killKB, percent, tableKey };
})();
