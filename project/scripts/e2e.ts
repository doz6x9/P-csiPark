/**
 * End-to-end check of the running system, through the web gateway only, the way a browser uses it.
 *
 *   docker compose up -d --build
 *   bun run e2e                      # E2E_BASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD can be overridden
 *
 * It signs up a fresh user, watches a car park, lets the admin close it, and expects the "closed" alert to arrive
 * on the user's live stream and in their alert list. Then it reopens the car park.
 */
import { createClient } from '@atom-forge/rpc';

const base = (process.env['E2E_BASE_URL'] ?? 'http://localhost:3000').replace(/\/$/, '');
const adminEmail = process.env['ADMIN_EMAIL'] ?? 'admin@pecsipark.local';
const adminPassword = process.env['ADMIN_PASSWORD'] ?? 'change-me-please';

type CarPark = { id: string; name: string; status: string; free: number; capacity: number; closed: boolean };

let failures = 0;
function check(ok: unknown, what: string) {
	console.log(`${ok ? '✓' : '✗'} ${what}`);
	if (!ok) failures++;
}

/** An RPC client with its own cookie jar, so the user and the admin are two separate browsers. */
function browser() {
	let cookie = '';
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const [api, cfg] = createClient<any>(`${base}/rpc`);
	cfg.$ = async (ctx: { request: { headers: Headers }; response?: Response }, next: () => Promise<void>) => {
		if (cookie) ctx.request.headers.set('cookie', cookie);
		await next();
		const set = ctx.response?.headers.get('set-cookie');
		if (set) cookie = set.split(';')[0]!;
	};
	return { api, cookie: () => cookie };
}

async function ok<T>(promise: Promise<{ isOK(): boolean; status: string; result?: unknown }>, what: string): Promise<T> {
	const res = await promise;
	check(res.isOK(), `${what}${res.isOK() ? '' : ` (${res.status})`}`);
	if (!res.isOK()) throw new Error(`stopped: ${what} failed`);
	return res.result as T;
}

/** Collects the Server-Sent Events of one browser. */
function listen(cookie: string) {
	const events: { event: string; data: unknown }[] = [];
	const controller = new AbortController();
	let opened = false;
	const done = (async () => {
		const res = await fetch(`${base}/events`, { headers: { cookie }, signal: controller.signal });
		opened = res.ok && (res.headers.get('content-type') ?? '').startsWith('text/event-stream');
		const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
		let buffer = '';
		for (;;) {
			const { value, done } = await reader.read();
			if (done) return;
			buffer += value;
			let end;
			while ((end = buffer.indexOf('\n\n')) >= 0) {
				const block = buffer.slice(0, end);
				buffer = buffer.slice(end + 2);
				const event = /^event: (.*)$/m.exec(block)?.[1];
				const data = /^data: (.*)$/m.exec(block)?.[1];
				if (event && data) events.push({ event, data: JSON.parse(data) });
			}
		}
	})().catch(() => {});
	return { events, opened: () => opened, stop: () => (controller.abort(), done) };
}

async function waitFor<T>(what: string, probe: () => T | undefined | Promise<T | undefined>, timeoutMs = 10_000) {
	const until = Date.now() + timeoutMs;
	while (Date.now() < until) {
		const value = await probe();
		if (value) return value;
		await Bun.sleep(250);
	}
	check(false, what);
	return undefined;
}

console.log(`PécsiPark end-to-end check against ${base}\n`);

const user = browser();
const admin = browser();

const carParks = await ok<CarPark[]>(user.api.parking.carParks.$query({}), 'anyone can list the car parks');
check(carParks.length >= 5, `${carParks.length} car parks are known`);
const target = carParks.find((cp) => cp.id === 'mik-main') ?? carParks[0]!;

const recommendations = await ok<{ carParkId: string }[]>(
	user.api.parking.recommend.$query({}),
	'the finder recommends car parks'
);
check(recommendations.length > 0, 'at least one recommendation');

const watchDenied = await user.api.watching.watch.$command({ carParkId: target.id, kind: 'free_again' });
check(!watchDenied.isOK(), 'watching needs a signed-in user');

const email = `e2e-${Date.now()}@example.com`;
await ok(user.api.auth.register.$command({ email, name: 'E2E user', password: 'e2e-password-1' }), 'a new user can sign up');
const me = await ok<{ email: string; isAdmin: boolean }>(user.api.auth.me.$query({}), 'the session cookie signs the user in');
check(me.email === email && !me.isAdmin, 'the user is a normal user');

const adminDenied = await user.api.admin.updateCarPark.$command({ id: target.id, closed: true });
check(!adminDenied.isOK(), 'a normal user cannot use the admin API');

await ok(user.api.watching.watch.$command({ carParkId: target.id, kind: 'free_again' }), `the user watches ${target.name}`);

const stream = listen(user.cookie());
// At night with the simulator at real speed no car may move for minutes, so only the connection is checked here;
// the events themselves are checked after the admin closes the car park.
if (await waitFor('the live stream opens', () => stream.opened())) check(true, 'the live stream opens');

await ok(admin.api.auth.login.$command({ email: adminEmail, password: adminPassword }), 'the admin signs in');
try {
	await ok(admin.api.admin.updateCarPark.$command({ id: target.id, closed: true }), `the admin closes ${target.name}`);

	const closed = await waitFor('the closed status reaches the live stream', () =>
		stream.events.find(
			(e) => e.event === 'occupancy' && (e.data as { carParkId: string; status: string }).carParkId === target.id &&
				(e.data as { status: string }).status === 'closed'
		)
	);
	if (closed) check(true, 'the closed status reaches the live stream');

	const alert = await waitFor('the user gets a "closed" alert on the live stream', () =>
		stream.events.find((e) => e.event === 'alert' && (e.data as { kind: string }).kind === 'closed')
	);
	if (alert) check(true, 'the user gets a "closed" alert on the live stream');

	const unread = await ok<{ unread: number }>(user.api.watching.unreadCount.$query({}), 'the unread count can be read');
	check(unread.unread >= 1, `the user has ${unread.unread} unread alert(s)`);
} finally {
	await admin.api.admin.updateCarPark.$command({ id: target.id, closed: false });
	console.log(`  (reopened ${target.name})`);
	await stream.stop();
}

await ok(user.api.auth.logout.$command({}), 'the user signs out');
const after = await user.api.auth.me.$query({});
check(after.isOK() && after.result === null, 'after signing out the session is gone');

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
