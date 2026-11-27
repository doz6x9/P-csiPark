export type LatLon = { lat: number; lon: number };

/** The main building of PTE MIK, Boszorkány út 2 (OpenStreetMap way 230188616). */
export const MIK_MAIN_BUILDING: LatLon = { lat: 46.08035, lon: 18.21281 };

const EARTH_RADIUS_M = 6_371_000;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance between two points in metres. */
export function distanceMeters(a: LatLon, b: LatLon): number {
	const dLat = toRad(b.lat - a.lat);
	const dLon = toRad(b.lon - a.lon);
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
	return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Streets are not straight lines: the walking route is roughly 30% longer than the straight distance. */
export const ROUTE_FACTOR = 1.3;
/** An average walking pace, in metres per minute (about 4.8 km/h). */
export const WALKING_SPEED_M_PER_MIN = 80;

/** Estimated walking time in whole minutes (at least 1). */
export function walkingMinutes(a: LatLon, b: LatLon): number {
	const minutes = (distanceMeters(a, b) * ROUTE_FACTOR) / WALKING_SPEED_M_PER_MIN;
	return Math.max(1, Math.round(minutes));
}
