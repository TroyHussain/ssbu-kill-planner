// CeruLedgetrapping: which moves the table shows, the three DI cases, and the knockback needed to kill in each.
// Physics and formula come from killplanner-core.js. Used by the page and by tools/build_ceruledgetrapping_table.py,
// so the shipped table and live results can't drift apart.
var CeruCore = (function () {
	'use strict';
	const Core = KPCore;
	const VERSION = 'ceru-4';        // bump when the moves, DI cases or default spot change, then rebuild the table
	const DEFAULT_D = 1;             // units from the ledge

	const M = KP_DATA.lucario;
	const { VARIANTS, CLASSES } = Core.makeSet(Core.VARIANTS.concat([
		{ id: 'sphere', label: 'Aura Sphere (full charge)', move: M.sphere },
		{ id: 'palm', label: 'Force Palm (grab)', move: M.palm, ahead: M.palm.ahead },
		{ id: 'fsmash', label: 'Fsmash (uncharged)', move: M.fsmash },
		{ id: 'usmash', label: 'Usmash (uncharged)', move: M.usmash },
		{ id: 'dsmash', label: 'Dsmash (uncharged)', move: M.dsmash },
		{ id: 'nairFH', label: 'Nair (strong hit, full hop)', move: M.nair },
		{ id: 'nairSH', label: 'Nair (strong hit, short hop)', move: M.nair, sh: true },
		{ id: 'counter', label: 'Double Team', move: M.counter }
	]));
	const variant = id => VARIANTS.find(v => v.id === id);
	// Table rows, top to bottom. A row with two variants shows them as a pair (full hop / short hop).
	const hops = { hop: 'FH / SH', says: ['full hop', 'short hop'] };
	const ROWS = [
		{ move: 'Bair', ids: ['bairFH', 'bairSH'], ...hops },
		{ move: 'Aura Sphere', ids: ['sphere'] },
		{ move: 'Force Palm', ids: ['palm'] },
		{ move: 'Upair', hop: 'SH', ids: ['uairSH'], says: ['short hop'], group: 'top' },
		{ move: 'Upair', hop: 'FH', ids: ['uairFH'], says: ['full hop'], group: 'mid' },
		{ move: 'Upair', hop: 'DJ', ids: ['uairDJ'], says: ['double jump'], group: 'end' },
		{ move: 'Ftilt', ids: ['ftilt'] },
		{ move: 'Dash attack', ids: ['dash'] },
		{ move: 'Dair', ids: ['dairFH', 'dairSH'], ...hops },
		{ move: 'Uptilt', ids: ['utilt'] },
		{ move: 'Nair', ids: ['nairFH', 'nairSH'], ...hops },
		{ move: 'Counter', ids: ['counter'] },
		{ move: 'Fsmash', ids: ['fsmash'] },
		{ move: 'Upsmash', ids: ['usmash'] },
		{ move: 'Downsmash', ids: ['dsmash'] }
	];
	const COMBOS = [...new Set(ROWS.flatMap(r => r.ids.map(id => variant(id).combo)))];
	const CLASS_KEYS = [...new Set(COMBOS.map(c => c.split('@')[0]))];

	// DI cases. 'o' DI out: stick held straight away from the stage during the launch.
	// 'n' no DI. 'b' optimal DI: best survival stick. In all three the opponent drifts back once hitstun ends.
	const MODES = ['o', 'n', 'b'];
	const OUT_STICK = Core.S1.find(s => s.y === 0 && s.x > 0);

	// Flight tables for one opponent (independent of stage and distance). jobs: small steps, so a page can spread
	// them over several frames.
	function flights(opp) {
		const a = Core.character(opp), env = {}, jobs = [];
		for (const ck of CLASS_KEYS) {
			const cls = CLASSES[ck], e = env[ck] = { o: null, n: null, b: [] };
			jobs.push(() => { e.n = Core.envelope(cls, Core.S5[0], a, Core.MODEL.n); e.o = Core.envelope(cls, OUT_STICK, a, Core.MODEL.n); });
			Core.S5.forEach((s, i) => jobs.push(() => { e.b[i] = Core.envelope(cls, s, a, Core.MODEL.b); }));
		}
		return { a, env, jobs };
	}
	// Knockback from which the launch always kills; needs the opponent's finished flight tables
	function killKB(fl, stageName, combo, d, mode) {
		const st = Core.stage(stageName), [ck, h, ahead] = combo.split(/[@+]/), cls = CLASSES[ck], e = fl.env[ck];
		const stands = st.ledgeX - d, x0 = stands + (+ahead || 0), y0 = st.floorY(stands) + +h;
		if (mode === 'o') return Core.exactKB(cls, OUT_STICK, fl.a, x0, y0, st.blast, Core.estimateKB(e.o, x0, y0, st.blast), Core.MODEL.n);
		return Core.kbStar(cls, mode === 'n' ? [e.n] : e.b, fl.a, x0, y0, st.blast, mode);
	}
	// Works through what the page wants: { opp, stage, d, reach }. The distance on screen comes first, then with a reach
	// the others, nearest first. known(want, d) says what to skip; found(want, d, kb) gets { combo+mode: kb }.
	// Flights are simulated once per opponent (a fraction of a second); after that any distance is a few ms.
	function solver(known, found) {
		let want = null, work = null, fl = null, flOpp = null;
		function next() {
			if (!known(want, want.d)) return want.d;
			for (let i = 1; i <= want.reach; i++) for (const d of [want.d + i, want.d - i]) if (d >= 0 && d <= want.reach && !known(want, d)) return d;
			return -1;
		}
		function* solve() {
			if (flOpp !== want.opp) { fl = flights(want.opp); flOpp = want.opp; }
			while (fl.jobs.length) { fl.jobs.shift()(); yield; }
			for (let d; (d = next()) >= 0;) {
				const kb = {};
				for (const c of COMBOS) for (const m of MODES) { kb[c + m] = killKB(fl, want.stage, c, d, m); yield; }
				found(want, d, kb);
			}
		}
		return {
			// Returns whether there is anything to do
			ask(w) {
				// Half-finished work for another opponent or stage must not be saved under this one
				if (want && (want.opp !== w.opp || want.stage !== w.stage)) work = null;
				want = w;
				return next() >= 0;
			},
			// Works for about ms; returns whether any is left
			step(ms) {
				work = work || solve();
				const t0 = performance.now();
				do if (work.next().done) { work = null; return false; } while (performance.now() - t0 < ms);
				return true;
			}
		};
	}
	const percent = (id, L, kb, weight, stock) => Core.percentFor(variant(id), L, kb, weight, stock);
	const tableKey = () => [VERSION, Core.VERSION, KP_DATA.hash].join('|');

	return { VERSION, DEFAULT_D, ROWS, COMBOS, MODES, variant, flights, killKB, solver, percent, tableKey };
})();
