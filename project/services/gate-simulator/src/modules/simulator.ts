import { log } from '@pecsipark/service-kit';
import type { CarParkChanged, OccupancyUpdated } from '@pecsipark/contracts';
import { defineModule } from '../layers';
import { atLocalHour, localTime, SimClock } from './clock';
import { attractiveness, demandShare } from './demand';
import { planTick, type SimCarPark } from './planner';

export const simulatorModule = defineModule(({ config, bus, now, random }) => {
	const start = config.startHour === null ? now() : atLocalHour(now(), config.startHour, config.timeZone);
	const clock = new SimClock(now, config.speed, start);
	const carParks = new Map<string, SimCarPark>();
	let lastTick = clock.now();
	let timer: ReturnType<typeof setInterval> | null = null;
	let eventsSent = 0;

	function onCarParkChanged(e: CarParkChanged) {
		const existing = carParks.get(e.carParkId);
		carParks.set(e.carParkId, {
			id: e.carParkId,
			capacity: e.capacity,
			closed: e.closed,
			occupied: existing?.occupied ?? 0,
			attractiveness: attractiveness({ lat: e.lat, lon: e.lon })
		});
	}

	/** The Car Park Service's count is the truth: the simulator follows it after every change. */
	function onOccupancyUpdated(e: OccupancyUpdated) {
		const cp = carParks.get(e.carParkId);
		if (!cp) return;
		cp.occupied = e.occupied;
		cp.capacity = e.capacity;
		cp.closed = e.closed;
	}

	/** One step of the simulation: plans the moves for the simulated time since the last tick and publishes them. */
	async function tick() {
		const simNow = clock.now();
		const seconds = (simNow.getTime() - lastTick.getTime()) / 1000;
		lastTick = simNow;
		if (seconds <= 0 || carParks.size === 0) return [];
		const { hour, weekday } = localTime(simNow, config.timeZone);
		const moves = planTick([...carParks.values()], demandShare(hour, weekday), seconds, random);
		for (const move of moves) {
			const cp = carParks.get(move.carParkId)!;
			// Optimistic local count, so the next tick does not plan the same cars again before the update arrives.
			cp.occupied += move.kind === 'entered' ? 1 : -1;
			await bus.publish(move.kind === 'entered' ? 'gate.entered' : 'gate.exited', {
				carParkId: move.carParkId,
				at: now().toISOString()
			});
		}
		eventsSent += moves.length;
		return moves;
	}

	function startTimer() {
		if (timer) return;
		timer = setInterval(() => {
			tick().catch((error) => log.error('tick failed', error));
		}, config.tickMs);
	}

	function stopTimer() {
		if (timer) clearInterval(timer);
		timer = null;
	}

	function setSpeed(speed: number) {
		clock.setSpeed(speed);
		lastTick = clock.now();
	}

	function setHour(hour: number) {
		clock.set(atLocalHour(clock.now(), hour, config.timeZone));
		lastTick = clock.now();
	}

	function status() {
		const simNow = clock.now();
		const { hour, weekday } = localTime(simNow, config.timeZone);
		return {
			running: timer !== null && clock.speed > 0,
			speed: clock.speed,
			simulatedTime: simNow.toISOString(),
			demand: Math.round(demandShare(hour, weekday) * 100) / 100,
			eventsSent,
			carParks: [...carParks.values()].map(({ id, occupied, capacity, closed }) => ({ id, occupied, capacity, closed }))
		};
	}

	return { onCarParkChanged, onOccupancyUpdated, tick, startTimer, stopTimer, setSpeed, setHour, status };
});
