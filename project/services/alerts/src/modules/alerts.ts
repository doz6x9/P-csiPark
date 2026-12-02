import type { CarParkChanged, CarParkStatus, OccupancyUpdated } from '@pecsipark/contracts';
import { defineModule } from '../layers';
import { alertForTransition, alertText, type WatchKind, watchKindsFor } from './rules';

export class UnknownCarPark extends Error {
	constructor(id: string) {
		super(`Car park "${id}" does not exist`);
	}
}

export const alertsModule = defineModule(({ db, bus, now, config }) => {
	const names = new Map<string, string>();
	const lastStatus = new Map<string, CarParkStatus>();
	/** When each user last got an alert of a kind for a car park (the cooldown). */
	const lastSent = new Map<string, number>();

	function onCarParkChanged(e: CarParkChanged) {
		names.set(e.carParkId, e.name);
	}

	async function onOccupancyUpdated(e: OccupancyUpdated) {
		const prev = lastStatus.get(e.carParkId);
		lastStatus.set(e.carParkId, e.status);
		const kind = alertForTransition(prev, e.status);
		if (!kind) return [];

		const watches = await db()
			.orm.public.Watch.where({ carParkId: e.carParkId })
			.where((w) => w.kind.in(watchKindsFor(kind)))
			.all();
		const users = [...new Set(watches.map((w) => w.userId))];
		const name = names.get(e.carParkId) ?? e.carParkId;
		const text = alertText(kind, name, e.free);
		const nowMs = now().getTime();
		const created = [];

		for (const userId of users) {
			const key = `${userId}|${e.carParkId}|${kind}`;
			const last = lastSent.get(key);
			// Closing and reopening are always sent; the others respect the cooldown.
			if (kind !== 'closed' && kind !== 'reopened' && last && nowMs - last < config.cooldownMinutes * 60_000) continue;
			lastSent.set(key, nowMs);
			const alert = await db().orm.public.Alert.create({ userId, carParkId: e.carParkId, kind, text });
			await bus.publish('alert.created', {
				alertId: alert.id,
				userId,
				carParkId: e.carParkId,
				kind,
				text,
				at: now().toISOString()
			});
			created.push(alert);
		}
		return created;
	}

	function carParkName(id: string) {
		return names.get(id) ?? null;
	}

	async function listWatches(userId: string) {
		const rows = await db()
			.orm.public.Watch.where({ userId })
			.orderBy((w) => w.createdAt.asc())
			.all();
		return rows.map((w) => ({ ...w, carParkName: carParkName(w.carParkId), createdAt: w.createdAt.toISOString() }));
	}

	async function addWatch(userId: string, carParkId: string, kind: WatchKind) {
		if (names.size > 0 && !names.has(carParkId)) throw new UnknownCarPark(carParkId);
		const existing = await db().orm.public.Watch.where({ userId, carParkId, kind }).first();
		const watch = existing ?? (await db().orm.public.Watch.create({ userId, carParkId, kind }));
		return { ...watch, carParkName: carParkName(carParkId), createdAt: watch.createdAt.toISOString() };
	}

	async function removeWatch(userId: string, watchId: string) {
		const removed = await db().orm.public.Watch.where({ id: watchId, userId }).deleteAndCount();
		return { removed };
	}

	async function listAlerts(userId: string, limit: number) {
		const rows = await db()
			.orm.public.Alert.where({ userId })
			.orderBy((a) => a.createdAt.desc())
			.limit(limit)
			.all();
		return rows.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() }));
	}

	async function unreadCount(userId: string) {
		const rows = await db().orm.public.Alert.where({ userId, read: false }).select('id').all();
		return rows.length;
	}

	async function markRead(userId: string, alertIds: string[] | null) {
		const query = db().orm.public.Alert.where({ userId, read: false });
		const scoped = alertIds ? query.where((a) => a.id.in(alertIds)) : query;
		await scoped.updateAll({ read: true });
		return { unread: await unreadCount(userId) };
	}

	return { onCarParkChanged, onOccupancyUpdated, listWatches, addWatch, removeWatch, listAlerts, unreadCount, markRead };
});
