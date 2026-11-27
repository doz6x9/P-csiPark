/** Local hour (fractional) and weekday of an instant in a time zone. */
export function localTime(instant: Date, timeZone: string): { hour: number; weekday: number } {
	const parts = new Intl.DateTimeFormat('en-GB', {
		timeZone,
		hourCycle: 'h23',
		hour: 'numeric',
		minute: 'numeric',
		second: 'numeric',
		weekday: 'short'
	}).formatToParts(instant);
	const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '0';
	const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
	return {
		hour: Number(get('hour')) + Number(get('minute')) / 60 + Number(get('second')) / 3600,
		weekday: weekdays.indexOf(get('weekday'))
	};
}

/**
 * The simulated clock: runs `speed` times faster than the real one. Changing the speed keeps the simulated time
 * continuous (it re-anchors at the current moment).
 */
export class SimClock {
	private anchorReal: number;
	private anchorSim: number;

	constructor(
		private readonly realNow: () => Date,
		public speed: number,
		start: Date = realNow()
	) {
		this.anchorReal = realNow().getTime();
		this.anchorSim = start.getTime();
	}

	now(): Date {
		return new Date(this.anchorSim + (this.realNow().getTime() - this.anchorReal) * this.speed);
	}

	setSpeed(speed: number) {
		this.reanchor(this.now());
		this.speed = speed;
	}

	set(sim: Date) {
		this.reanchor(sim);
	}

	private reanchor(sim: Date) {
		this.anchorReal = this.realNow().getTime();
		this.anchorSim = sim.getTime();
	}
}

/** The given hour of the instant's local day, as an instant (used for SIM_START_HOUR). */
export function atLocalHour(instant: Date, hour: number, timeZone: string): Date {
	const { hour: currentHour } = localTime(instant, timeZone);
	return new Date(instant.getTime() + (hour - currentHour) * 3_600_000);
}
