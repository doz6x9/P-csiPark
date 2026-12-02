import { api } from '#lib/api';

export type Me = { id: string; name: string; email: string; isAdmin: boolean };
export type Watch = { id: string; carParkId: string; carParkName: string | null; kind: 'free_again' | 'almost_full' };

/** The signed-in user, their watches and the unread alert count. */
class SessionState {
	user = $state<Me | null>(null);
	loaded = $state(false);
	watches = $state<Watch[]>([]);
	unread = $state(0);

	async load() {
		try {
			const res = await api.auth.me.$query({});
			this.user = res.isOK() ? (res.result as Me | null) : null;
		} catch {
			/* offline: stay as we are */
		}
		this.loaded = true;
		if (this.user) await Promise.all([this.loadWatches(), this.loadUnread()]);
	}

	async loadWatches() {
		const res = await api.watching.watches.$query({});
		if (res.isOK()) this.watches = res.result as Watch[];
	}

	async loadUnread() {
		const res = await api.watching.unreadCount.$query({});
		if (res.isOK()) this.unread = (res.result as { unread: number }).unread;
	}

	watchOf(carParkId: string, kind: Watch['kind']) {
		return this.watches.find((w) => w.carParkId === carParkId && w.kind === kind);
	}

	async toggleWatch(carParkId: string, kind: Watch['kind']) {
		const existing = this.watchOf(carParkId, kind);
		const res = existing
			? await api.watching.unwatch.$command({ watchId: existing.id })
			: await api.watching.watch.$command({ carParkId, kind });
		if (res.isOK()) await this.loadWatches();
		return res;
	}

	signedIn(user: Me) {
		this.user = user;
		void this.loadWatches();
		void this.loadUnread();
	}

	signedOut() {
		this.user = null;
		this.watches = [];
		this.unread = 0;
	}
}

export const session = new SessionState();
