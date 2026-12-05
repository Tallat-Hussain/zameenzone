"use client";

import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Layers } from "lucide-react";

export interface MapMarkerItem {
  id: string;
  label: string;
  subLabel?: string;
  lat: number;
  lng: number;
  href?: string;
  color?: string;
}

export function MapSearchClient({
  centerLat = 30.6682,
  centerLng = 73.1114,
  zoom = 12,
  markers = [],
  polygonGeoJson,
  heightClass = "h-[420px]",
}: {
  centerLat?: number;
  centerLng?: number;
  zoom?: number;
  markers?: MapMarkerItem[];
  polygonGeoJson?: string | null;
  heightClass?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [layerMode, setLayerMode] = useState<"OSM" | "SATELLITE">("OSM");

  useEffect(() => {
    if (!containerRef.current) return;

    const style: maplibregl.StyleSpecification = {
      version: 8,
      sources: {
        osm: {
          type: "raster",
          tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
          tileSize: 256,
          attribution: "&copy; OpenStreetMap contributors",
        },
        satellite: {
          type: "raster",
          tiles: [
            "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          ],
          tileSize: 256,
          attribution: "Tiles &copy; Esri &amp; GIS Community",
        },
      },
      layers: [
        {
          id: "osm-layer",
          type: "raster",
          source: "osm",
          layout: { visibility: layerMode === "OSM" ? "visible" : "none" },
        },
        {
          id: "sat-layer",
          type: "raster",
          source: "satellite",
          layout: { visibility: layerMode === "SATELLITE" ? "visible" : "none" },
        },
      ],
    };

    const map = new maplibregl.Map({
      container: containerRef.current,
      style,
      center: [centerLng, centerLat],
      zoom,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");

    map.on("load", () => {
      if (polygonGeoJson) {
        try {
          const geom = JSON.parse(polygonGeoJson);
          map.addSource("search-poly", {
            type: "geojson",
            data: { type: "Feature", properties: {}, geometry: geom },
          });
          map.addLayer({
            id: "search-poly-fill",
            type: "fill",
            source: "search-poly",
            paint: { "fill-color": "#0B4F3E", "fill-opacity": 0.16 },
          });
          map.addLayer({
            id: "search-poly-line",
            type: "line",
            source: "search-poly",
            paint: { "line-color": "#C4872C", "line-width": 2.5 },
          });
        } catch {
          // ignore malformed geojson
        }
      }
    });

    for (const m of markers.slice(0, 120)) {
      const popupHtml = m.href
        ? `<div style="font-family:sans-serif;font-size:12px"><strong>${m.label}</strong>${m.subLabel ? `<div>${m.subLabel}</div>` : ""}<a href="${m.href}" style="color:#0B4F3E;font-weight:600">View Details →</a></div>`
        : `<div style="font-family:sans-serif;font-size:12px"><strong>${m.label}</strong>${m.subLabel ? `<div>${m.subLabel}</div>` : ""}</div>`;

      new maplibregl.Marker({ color: m.color ?? "#0B4F3E" })
        .setLngLat([m.lng, m.lat])
        .setPopup(new maplibregl.Popup({ offset: 18 }).setHTML(popupHtml))
        .addTo(map);
    }

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [centerLat, centerLng, zoom, markers, polygonGeoJson, layerMode]);

  return (
    <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div ref={containerRef} className={`w-full ${heightClass}`} />
      <div className="absolute top-3 start-3 z-10 flex gap-1.5 rounded-lg bg-white/95 p-1 shadow-md border border-slate-200">
        <button
          type="button"
          onClick={() => setLayerMode("OSM")}
          className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold cursor-pointer ${
            layerMode === "OSM" ? "bg-[#0B4F3E] text-white" : "text-slate-700 hover:bg-slate-100"
          }`}
        >
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          Street Map
        </button>
        <button
          type="button"
          onClick={() => setLayerMode("SATELLITE")}
          className={`rounded px-2.5 py-1 text-xs font-semibold cursor-pointer ${
            layerMode === "SATELLITE" ? "bg-[#0B4F3E] text-white" : "text-slate-700 hover:bg-slate-100"
          }`}
        >
          Satellite
        </button>
      </div>
      <div className="border-t border-slate-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900">
        Map boundaries &amp; pins are informational only and do not constitute legal ownership certification (BR-019). Attribution: &copy; OpenStreetMap contributors / Esri.
      </div>
    </div>
  );
}
