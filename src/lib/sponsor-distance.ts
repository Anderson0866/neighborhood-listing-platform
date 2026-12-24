import { NEARBY_RADIUS_MILES } from "./select-sponsor";

type Point = readonly [latitude: number, longitude: number];

// U.S. Census Bureau 2024 Gazetteer internal points for the class demo.
const zipPoints = new Map<string, Point>([
  ["90001", [33.973665, -118.249039]],
  ["90002", [33.948987, -118.24678]],
  ["94103", [37.772983, -122.411343]],
]);

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

export function nearestServiceDistanceMiles(
  propertyZip: string | null,
  serviceZips: readonly string[],
): number | undefined {
  const origin = propertyZip ? zipPoints.get(propertyZip) : undefined;
  if (!origin) return undefined;

  let nearest: number | undefined;
  for (const zip of serviceZips) {
    const destination = zipPoints.get(zip);
    if (!destination) continue;

    const lat1 = toRadians(origin[0]);
    const lat2 = toRadians(destination[0]);
    const deltaLon = toRadians(destination[1] - origin[1]);
    const a =
      Math.sin((lat2 - lat1) / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(deltaLon / 2) ** 2;
    const miles = 2 * 3958.8 * Math.asin(Math.min(1, Math.sqrt(a)));

    nearest = nearest === undefined ? miles : Math.min(nearest, miles);
  }

  return nearest;
}

export function eligibleServiceZipCodes(propertyZip: string): string[] {
  if (!/^[0-9]{5}$/.test(propertyZip)) return [];

  const eligible = [propertyZip];
  for (const zip of zipPoints.keys()) {
    if (zip === propertyZip) continue;

    const distance = nearestServiceDistanceMiles(propertyZip, [zip]);
    if (distance !== undefined && distance <= NEARBY_RADIUS_MILES) {
      eligible.push(zip);
    }
  }
  return eligible;
}
