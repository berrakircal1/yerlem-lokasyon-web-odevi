import { useEffect, useMemo, useState } from "react";
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
  Polygon,
} from "react-leaflet";
import {
  Paper,
  Button,
  Stack,
  Typography,
  TextField,
  Alert,
  CircularProgress,
  Divider,
} from "@mui/material";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-draw/dist/leaflet.draw.css";
import "leaflet-draw";

type LatLngTuple = [number, number];

type Vehicle = {
  id: number;
  name: string;
  position: LatLngTuple;
};

const vehicles: Vehicle[] = [
  { id: 1, name: "Araç 1", position: [39.9208, 32.8541] },
  { id: 2, name: "Araç 2", position: [39.925, 32.84] },
  { id: 3, name: "Araç 3", position: [39.91, 32.86] },
  { id: 4, name: "Araç 4", position: [39.93, 32.87] },
  { id: 5, name: "Araç 5", position: [39.918, 32.845] },
  { id: 6, name: "Araç 6", position: [39.934, 32.852] },
  { id: 7, name: "Araç 7", position: [39.915, 32.872] },
  { id: 8, name: "Araç 8", position: [39.928, 32.833] },
];

const standardLayer = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const satelliteLayer =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

const markerIcon = new L.Icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

type DrawControlProps = {
  onDrawnPolygonChange: (polygon: LatLngTuple[] | null) => void;
};

function DrawControl({ onDrawnPolygonChange }: DrawControlProps) {
  const map = useMap();

  useEffect(() => {
    const drawnItems = new L.FeatureGroup();
    map.addLayer(drawnItems);

    const drawControl = new L.Control.Draw({
      position: "topright",
      edit: {
        featureGroup: drawnItems,
        remove: true,
      },
      draw: {
        polygon: true,
        rectangle: false,
        circle: false,
        circlemarker: false,
        marker: false,
        polyline: false,
      },
    });

    map.addControl(drawControl);

    const handleCreated = (event: any) => {
      const layer = event.layer;
      drawnItems.clearLayers();
      drawnItems.addLayer(layer);

      const latlngs = layer.getLatLngs()[0] as L.LatLng[];
      const polygonCoords: LatLngTuple[] = latlngs.map((p) => [p.lat, p.lng]);

      onDrawnPolygonChange(polygonCoords);
    };

    const handleDeleted = () => {
      drawnItems.clearLayers();
      onDrawnPolygonChange(null);
    };

    map.on(L.Draw.Event.CREATED, handleCreated);
    map.on(L.Draw.Event.DELETED, handleDeleted);

    return () => {
      map.off(L.Draw.Event.CREATED, handleCreated);
      map.off(L.Draw.Event.DELETED, handleDeleted);
      map.removeControl(drawControl);
      map.removeLayer(drawnItems);
    };
  }, [map, onDrawnPolygonChange]);

  return null;
}

function MapFlyTo({ target }: { target: LatLngTuple | null }) {
  const map = useMap();

  useEffect(() => {
    if (target) {
      map.setView(target, 12);
    }
  }, [map, target]);

  return null;
}

function MapFitPolygon({ polygon }: { polygon: LatLngTuple[] | null }) {
  const map = useMap();

  useEffect(() => {
    if (!polygon || polygon.length === 0) return;

    const bounds = L.latLngBounds(polygon.map((p) => L.latLng(p[0], p[1])));
    map.fitBounds(bounds, { padding: [40, 40] });
  }, [map, polygon]);

  return null;
}

export default function App() {
  const [isSatellite, setIsSatellite] = useState(false);
  const [search, setSearch] = useState("");
  const [target, setTarget] = useState<LatLngTuple | null>(null);
  const [searchPolygon, setSearchPolygon] = useState<LatLngTuple[] | null>(null);
  const [drawnPolygon, setDrawnPolygon] = useState<LatLngTuple[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const selectedPolygon = useMemo(() => {
    return drawnPolygon || searchPolygon;
  }, [drawnPolygon, searchPolygon]);

  const polygonVehicleList = useMemo(() => {
    if (!selectedPolygon) return [];

    const latLngPolygon = selectedPolygon.map((p) => L.latLng(p[0], p[1]));

    return vehicles.filter((vehicle) => {
      const point = L.latLng(vehicle.position[0], vehicle.position[1]);
      return L.polygon(latLngPolygon).getBounds().contains(point);
    });
  }, [selectedPolygon]);

  const polygonCount = polygonVehicleList.length;

  const handleSearch = async () => {
    if (!search.trim()) {
      setError("Lütfen bir mahalle / ilçe / bölge adı girin.");
      return;
    }

    try {
      setLoading(true);
      setError("");
      setDrawnPolygon(null);

      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&polygon_geojson=1&q=${encodeURIComponent(
          search
        )}`
      );

      if (!res.ok) {
        throw new Error("Arama isteği başarısız oldu.");
      }

      const data = await res.json();

      if (!data || data.length === 0) {
        setSearchPolygon(null);
        setTarget(null);
        setError("Sonuç bulunamadı.");
        return;
      }

      const lat = parseFloat(data[0].lat);
      const lon = parseFloat(data[0].lon);

      setTarget([lat, lon]);

      if (data[0].geojson?.type === "Polygon") {
        const coords = data[0].geojson.coordinates[0];
        const polygon = coords.map(
          (c: [number, number]) => [c[1], c[0]] as LatLngTuple
        );
        setSearchPolygon(polygon);
      } else if (data[0].geojson?.type === "MultiPolygon") {
        const coords = data[0].geojson.coordinates[0][0];
        const polygon = coords.map(
          (c: [number, number]) => [c[1], c[0]] as LatLngTuple
        );
        setSearchPolygon(polygon);
      } else {
        setSearchPolygon(null);
        setError("Bu sonuç için polygon boundary bilgisi bulunamadı.");
      }
    } catch {
      setError("Arama sırasında bir hata oluştu.");
      setSearchPolygon(null);
      setTarget(null);
    } finally {
      setLoading(false);
    }
  };

  const handleClear = () => {
    setSearch("");
    setTarget([39.92, 32.85]);
    setSearchPolygon(null);
    setDrawnPolygon(null);
    setError("");
  };

  return (
    <div style={{ height: "100vh", width: "100%" }}>
      <div
        style={{
          position: "absolute",
          top: 16,
          left: 16,
          zIndex: 1000,
          width: 330,
        }}
      >
        <Paper sx={{ p: 2, borderRadius: 2 }}>
          <Typography variant="h5" sx={{ mb: 2 }}>
            Yerlem Web Ödevi
          </Typography>

          <TextField
            fullWidth
            size="small"
            placeholder="Bölge ara"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              if (error) setError("");
            }}
          />

          <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: "wrap" }}>
            <Button variant="contained" onClick={handleSearch}>
              Ara
            </Button>
            <Button variant="outlined" onClick={() => setIsSatellite(false)}>
              Standart
            </Button>
            <Button variant="outlined" onClick={() => setIsSatellite(true)}>
              Uydu
            </Button>
            <Button variant="text" color="error" onClick={handleClear}>
              Temizle
            </Button>
          </Stack>

          {loading && (
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 2 }}>
              <CircularProgress size={18} />
              <Typography variant="body2">Aranıyor...</Typography>
            </Stack>
          )}

          {!!error && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}

          <Divider sx={{ my: 2 }} />

          <Typography>Toplam araç: {vehicles.length}</Typography>
          <Typography>Polygon içindeki araç: {polygonCount}</Typography>

          {selectedPolygon && (
            <>
              <Typography sx={{ mt: 2, fontWeight: 700 }}>
                Polygon içindeki araçlar:
              </Typography>

              {polygonVehicleList.length > 0 ? (
                polygonVehicleList.map((vehicle) => (
                  <Typography key={vehicle.id} variant="body2">
                    - {vehicle.name}
                  </Typography>
                ))
              ) : (
                <Typography variant="body2">Araç bulunamadı.</Typography>
              )}
            </>
          )}
        </Paper>
      </div>

      <MapContainer
        center={[39.92, 32.85]}
        zoom={12}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer url={isSatellite ? satelliteLayer : standardLayer} />

        {vehicles.map((vehicle) => (
          <Marker key={vehicle.id} position={vehicle.position} icon={markerIcon}>
            <Popup>{vehicle.name}</Popup>
          </Marker>
        ))}

        <DrawControl onDrawnPolygonChange={setDrawnPolygon} />

        <MapFlyTo target={target} />
        <MapFitPolygon polygon={selectedPolygon} />

        {searchPolygon && (
          <Polygon
            positions={searchPolygon}
            pathOptions={{ color: "red", weight: 3, fillOpacity: 0.15 }}
          />
        )}

        {drawnPolygon && (
          <Polygon
            positions={drawnPolygon}
            pathOptions={{ color: "blue", weight: 3, fillOpacity: 0.15 }}
          />
        )}
      </MapContainer>
    </div>
  );
}

function isPointInPolygon(point: L.LatLng, polygon: L.LatLng[]) {
  const x = point.lng;
  const y = point.lat;
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng;
    const yi = polygon[i].lat;
    const xj = polygon[j].lng;
    const yj = polygon[j].lat;

    const intersect =
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / ((yj - yi) || Number.EPSILON) + xi;

    if (intersect) {
      inside = !inside;
    }
  }

  return inside;
}