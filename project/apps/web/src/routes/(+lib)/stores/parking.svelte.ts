import type { AlertCreated, CarParkChanged, CarParkView, OccupancyUpdated } from '@pecsipark/contracts';
import { api } from '#lib/api';
import type { Trend } from '../status';

const CACHE_KEY = 'pecsipark.parking.v1';

type Cached = { carParks: CarParkView[]; trends: Record<string, Trend>; savedAt: string };

export type Connection = 'connecting' | 'live' | 'offline';

/**
 * The live parking state of the whole app: loaded once over RPC, then kept current by the SSE stream. The last state
 * is saved in localStorage, so the installed PWA can open with it when there is no network.
 */
class ParkingState {
	carParks = $state<CarParkView[]>([]);
	trends = $state<Record<string, Trend>>({});
	connection = $state<Connection>('connecting');
	lastUpdated = $state<string | null>(null);
	/** True while the data shown came from the offline cache. */
	fromCache = $state(false);
	loaded = $state(false);

	private source: EventSource | null = null;
	private alertListeners = new Set<(alert: AlertCreated) => void>();
	private changeListeners = new Set<() => void>();
	private trendTimer: ReturnType<typeof setInterval> | null = null;

	byId(id: string) {
		return this.carParks.find((c) => c.id === id);
	}

	get totals() {
		const open = this.carParks.filter((c) => !c.closed);
		return {
			free: open.reduce((sum, c) => sum + c.free, 0),
			capacity: open.reduce((sum, c) => sum + c.capacity, 0)
		};
	}

	async load() {
		try {
			const res = await api.parking.carParks.$query({});
			if (res.isOK()) {
				this.carParks = res.result as CarParkView[];
				this.lastUpdated = new Date().toISOString();
				this.fromCache = false;
				this.save();
			} else this.restore();
		} catch {
			this.restore();
		}
		this.loaded = true;
		await this.loadTrends();
	}

	async loadTrends() {
		try {
			const res = await api.parking.trends.$query({});
			if (!res.isOK()) return;
			const next: Record<string, Trend> = {};
			for (const t of res.result as { id: string; trend: Trend }[]) next[t.id] = t.trend;
			this.trends = next;
			this.save();
		} catch {
			/* offline: keep the last trends */
		}
	}

	/** Opens the live stream (and refreshes the trends every 30 s). Safe to call more than once. */
	connect() {
		if (this.source || typeof EventSource === 'undefined') return;
		const source = new EventSource('/events');
		this.source = source;
		this.connection = 'connecting';
		source.addEventListener('ready', () => {
			const wasOffline = this.connection === 'offline' || this.fromCache;
			this.connection = 'live';
			// After a reconnect, events may have been missed: reload the full state once.
			if (wasOffline) void this.load();
		});
		source.addEventListener('degraded', () => (this.connection = 'offline'));
		source.addEventListener('occupancy', (e) => this.applyOccupancy(JSON.parse((e as MessageEvent).data)));
		source.addEventListener('carpark', (e) => this.applyCarPark(JSON.parse((e as MessageEvent).data)));
		source.addEventListener('alert', (e) => {
			const alert = JSON.parse((e as MessageEvent).data) as AlertCreated;
			for (const listener of this.alertListeners) listener(alert);
		});
		source.onerror = () => {
			this.connection = 'offline';
		};
		this.trendTimer ??= setInterval(() => void this.loadTrends(), 30_000);
	}

	disconnect() {
		this.source?.close();
		this.source = null;
		if (this.trendTimer) clearInterval(this.trendTimer);
		this.trendTimer = null;
	}

	/** Re-opens the stream, so it carries the new session's alerts after signing in or out. */
	reconnect() {
		this.disconnect();
		this.connect();
	}

	onAlert(listener: (alert: AlertCreated) => void) {
		this.alertListeners.add(listener);
		return () => this.alertListeners.delete(listener);
	}

	/** Called after any change of the car parks (used to refresh a recommendation). */
	onChange(listener: () => void) {
		this.changeListeners.add(listener);
		return () => this.changeListeners.delete(listener);
	}

	applyOccupancy(e: OccupancyUpdated) {
		const cp = this.byId(e.carParkId);
		if (!cp) return;
		cp.occupied = e.occupied;
		cp.capacity = e.capacity;
		cp.free = e.free;
		cp.closed = e.closed;
		cp.status = e.status;
		cp.updatedAt = e.at;
		this.touched();
	}

	applyCarPark(e: CarParkChanged) {
		const cp = this.byId(e.carParkId);
		if (!cp) {
			void this.load();
			return;
		}
		cp.name = e.name;
		cp.capacity = e.capacity;
		cp.closed = e.closed;
		this.touched();
	}

	private touched() {
		this.lastUpdated = new Date().toISOString();
		this.fromCache = false;
		this.saveSoon();
		for (const listener of this.changeListeners) listener();
	}

	private saveTimer: ReturnType<typeof setTimeout> | null = null;
	private saveSoon() {
		this.saveTimer ??= setTimeout(() => {
			this.saveTimer = null;
			this.save();
		}, 2000);
	}

	private save() {
		try {
			const data: Cached = {
				carParks: $state.snapshot(this.carParks),
				trends: $state.snapshot(this.trends),
				savedAt: this.lastUpdated ?? new Date().toISOString()
			};
			localStorage.setItem(CACHE_KEY, JSON.stringify(data));
		} catch {
			/* storage full or disabled */
		}
	}

	private restore() {
		try {
			const raw = localStorage.getItem(CACHE_KEY);
			if (!raw) return;
			const data = JSON.parse(raw) as Cached;
			this.carParks = data.carParks;
			this.trends = data.trends;
			this.lastUpdated = data.savedAt;
			this.fromCache = true;
			this.connection = 'offline';
		} catch {
			/* corrupt cache: ignore */
		}
	}
}

export const parking = new ParkingState();
