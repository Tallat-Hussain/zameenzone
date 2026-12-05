import * as turf from "@turf/turf";
import { GeoPoint, GeoRepository } from "../interfaces";

export class TurfGeoRepository implements GeoRepository {
  isPointInPolygon(point: GeoPoint, polygonGeoJson: string): boolean {
    try {
      const parsed = JSON.parse(polygonGeoJson);
      const pt = turf.point([point.lng, point.lat]);
      if (parsed.type === "Feature") {
        return turf.booleanPointInPolygon(pt, parsed);
      }
      if (parsed.type === "Polygon" || parsed.type === "MultiPolygon") {
        return turf.booleanPointInPolygon(pt, turf.feature(parsed));
      }
      return false;
    } catch {
      return false;
    }
  }

  distanceKm(a: GeoPoint, b: GeoPoint): number {
    return turf.distance([a.lng, a.lat], [b.lng, b.lat], { units: "kilometers" });
  }

  withinRadius(center: GeoPoint, candidate: GeoPoint, radiusKm: number): boolean {
    return this.distanceKm(center, candidate) <= radiusKm;
  }

  detectPolygonOverlap(polygonAGeoJson: string, polygonBGeoJson: string): boolean {
    try {
      const a = JSON.parse(polygonAGeoJson);
      const b = JSON.parse(polygonBGeoJson);
      const featA = a.type === "Feature" ? a : turf.feature(a);
      const featB = b.type === "Feature" ? b : turf.feature(b);
      return turf.booleanOverlap(featA, featB) || turf.booleanWithin(featA, featB) || turf.booleanWithin(featB, featA);
    } catch {
      return false;
    }
  }
}
