import { type CarParkChanged, type LatLon, MIK_MAIN_BUILDING, type OccupancyUpdated, statusFor } from '@pecsipark/contracts';
import { log } from '@pecsipark/service-kit';
import { defineModule } from '../layers';
import { bucketSamples } from './history';
import { type Candidate, rankCarParks } from './ranking';
import { computeTrend, type Sample, TREND_WINDOW_MINUTES } from './trend';

type Known = { id: string; name: string; lat: number; lon: number; capacity: number; occupied: number; closed: boolean };

export const finderModule = defineModule(({ db, now, config }) => {
	const known = new Map<string, Known>();
	/** Recent samples per car park (the trend window), kept in memory so ranking needs no query. */
	const recent = new Map<string, Sample[]>();
	const lastSampleAt = new Map<string, { at: number; status: string }>();

	async function load() {
		known.clear();
		recent.clear();
		for (const row of await db().orm.public.KnownCarPark.all()) known.set(row.id, row);
		const since = new Date(now().getTime() - TREND_WINDOW_MINUTES * 60_000);
		const rows = await db()
			.orm.public.OccupancySample.where((s) => s.at.gte(since))
			.orderBy((s) => s.at.asc())
			.all();
		for (const row of rows) remember(row.carParkId, { free: row.free, at: row.at });
	}

	function remember(carParkId: string, sample: Sample) {
		const list = recent.get(carParkId) ?? [];
		list.push(sample);
		const cutoff = sample.at.getTime() - TREND_WINDOW_MINUTES * 60_000;
		while (list.length && list[0]!.at.getTime() < cutoff) list.shift();
		recent.set(carParkId, list);
	}

	async function onCarParkChanged(e: CarParkChanged) {
		const existing = known.get(e.carParkId);
		const next: Known = {
			id: e.carParkId,
			name: e.name,
			lat: e.lat,
			lon: e.lon,
			capacity: e.capacity,
			closed: e.closed,
			occupied: existing?.occupied ?? 0
		};
		known.set(e.carParkId, next);
		await db().orm.public.KnownCarPark.upsert({
			create: next,
			update: { name: next.name, lat: next.lat, lon: next.lon, capacity: next.capacity, closed: next.closed }
		});
	}

	async function onOccupancyUpdated(e: OccupancyUpdated) {
		const cp = known.get(e.carParkId);
		if (!cp) {
			log.warn(`occupancy for unknown car park ${e.carParkId}; waiting for its carpark.changed`);
			return;
		}
		cp.occupied = e.occupied;
		cp.capacity = e.capacity;
		cp.closed = e.closed;
		const at = new Date(e.at);
		remember(e.carParkId, { free: e.free, at });

		// Throttle the stored history, but never miss a status change (the colour on the map).
		const last = lastSampleAt.get(e.carParkId);
		const due = !last || at.getTime() - last.at >= config.sampleIntervalSeconds * 1000 || last.status !== e.status;
		if (!due) return;
		lastSampleAt.set(e.carParkId, { at: at.getTime(), status: e.status });
		await db().orm.public.OccupancySample.create({
			carParkId: e.carParkId,
			occupied: e.occupied,
			capacity: e.capacity,
			free: e.free,
			at
		});
		await db().orm.public.KnownCarPark.where({ id: e.carParkId }).update({ occupied: e.occupied, capacity: e.capacity, closed: e.closed });
	}

	function trendOf(cp: Known) {
		const free = Math.max(0, cp.capacity - cp.occupied);
		return computeTrend(recent.get(cp.id) ?? [], { free, at: now() }, cp.capacity);
	}

	function candidates(): Candidate[] {
		return [...known.values()].map((cp) => ({ ...cp, trend: trendOf(cp) }));
	}

	function recommend(from: LatLon = MIK_MAIN_BUILDING, etaMinutes = 0) {
		return rankCarParks(candidates(), from, etaMinutes);
	}

	/** Every car park with its trend (the list view and the map arrows). */
	function trends() {
		return [...known.values()].map((cp) => ({
			id: cp.id,
			status: statusFor(cp.capacity, cp.occupied, cp.closed),
			trend: trendOf(cp)
		}));
	}

	async function history(carParkId: string | null, hours: number, bucketMinutes: number) {
		const since = new Date(now().getTime() - hours * 3_600_000);
		const query = db().orm.public.OccupancySample.where((s) => s.at.gte(since));
		const rows = await (carParkId ? query.where({ carParkId }) : query).orderBy((s) => s.at.asc()).all();
		if (carParkId) return bucketSamples(rows, bucketMinutes);
		// All car parks together: sum the latest value of each car park in every bucket.
		const perPark = new Map<string, typeof rows>();
		for (const r of rows) perPark.set(r.carParkId, [...(perPark.get(r.carParkId) ?? []), r]);
		const merged = new Map<string, { at: string; free: number; occupied: number; capacity: number }>();
		for (const list of perPark.values()) {
			for (const p of bucketSamples(list, bucketMinutes)) {
				const m = merged.get(p.at) ?? { at: p.at, free: 0, occupied: 0, capacity: 0 };
				m.free += p.free;
				m.occupied += p.occupied;
				m.capacity += p.capacity;
				merged.set(p.at, m);
			}
		}
		return [...merged.values()].sort((a, b) => a.at.localeCompare(b.at));
	}

	async function prune() {
		const cutoff = new Date(now().getTime() - config.historyDays * 86_400_000);
		await db().orm.public.OccupancySample.where((s) => s.at.lt(cutoff)).deleteAll();
	}

	return { load, onCarParkChanged, onOccupancyUpdated, recommend, trends, history, prune };
});
