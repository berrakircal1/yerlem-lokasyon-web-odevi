import { useEffect, useRef, useState } from "react";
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
} from "@mui/material";
import L from "leaflet";
import "leaflet-draw";

const vehicles = [
  { id: 1, name: "Araç 1", position: [39.9208, 32.8541] as [number, number] },
  { id: 2, name: "Araç 2", position: [39.925, 32.84] as [number, number] },
  { id: 3, name: "Araç 3", position: [39.91, 32.86] as [number, number] },
  { id: 4, name: "Araç 4", position: [39.93, 32.87] as [number, number] },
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

function DrawControl({ vehicles, onPolygonCountChange }: any) {
  const map = useMap();

  useEffect(() => {
    const drawnItems = new L.FeatureGroup();
    map.addLayer(drawnItems);

    const drawControl = new L.Control.Draw({
      position: "topright",
      edit: { featureGroup: drawnItems, remove: true },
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

    map.on(L.Draw.Event.CREATED, (event: any) => {
      const layer = event.layer;
      drawnItems.clearLayers();
      drawnItems.addLayer(layer);

      const latlngs = layer.getLatLngs()[0];

      let count = 0;
      vehicles.forEach((v: any) => {
        const point = L.latLng(v.position[0], v.position[1]);
        if (isPointInPolygon(point, latlngs)) count++;
      });

      onPolygonCountChange(count);
    });

    map.on(L.Draw.Event.DELETED, () => {
      onPolygonCountChange(0);
    });

    return () => {
      map.removeControl(drawControl);
      map.removeLayer(drawnItems);
    };
  }, []);

  return null;
}

function MapFlyTo({ target }: any) {
  const map = useMap();

  useEffect(() => {
    if (target) {
      map.setView(target, 13);
    }
  }, [target]);

  return null;
}

export default function App() {
  const [isSatellite, setIsSatellite] = useState(false);
  const [polygonCount, setPolygonCount] = useState(0);
  const [search, setSearch] = useState("");
  const [target, setTarget] = useState<[number, number] | null>(null);
  const [searchPolygon, setSearchPolygon] = useState<any>(null);

  const handleSearch = async () => {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&polygon_geojson=1&q=${search}`
    );

    const data = await res.json();

    if (data.length > 0) {
      const lat = parseFloat(data[0].lat);
      const lon = parseFloat(data[0].lon);

      setTarget([lat, lon]);

      if (data[0].geojson?.type === "Polygon") {
        const coords = data[0].geojson.coordinates[0];
        const poly = coords.map((c: any) => [c[1], c[0]]);
        setSearchPolygon(poly);
      } else {
        setSearchPolygon(null);
      }
    }
  };

  return (
    <div style={{ height: "100vh" }}>
      <div style={{ position: "absolute", top: 16, left: 16, zIndex: 1000 }}>
        <Paper sx={{ p: 2 }}>
          <Typography>Yerlem Web Ödevi</Typography>

          <TextField
            size="small"
            placeholder="Bölge ara"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
            <Button onClick={handleSearch}>Ara</Button>
            <Button onClick={() => setIsSatellite(false)}>Standart</Button>
            <Button onClick={() => setIsSatellite(true)}>Uydu</Button>
          </Stack>

          <Typography>Toplam: {vehicles.length}</Typography>
          <Typography>Polygon: {polygonCount}</Typography>
        </Paper>
      </div>

      <MapContainer center={[39.92, 32.85]} zoom={12} style={{ height: "100%" }}>
        <TileLayer url={isSatellite ? satelliteLayer : standardLayer} />

        {vehicles.map((v) => (
          <Marker key={v.id} position={v.position} icon={markerIcon}>
            <Popup>{v.name}</Popup>
          </Marker>
        ))}

        <DrawControl
          vehicles={vehicles}
          onPolygonCountChange={setPolygonCount}
        />

        <MapFlyTo target={target} />

        {searchPolygon && (
          <Polygon positions={searchPolygon} pathOptions={{ color: "red" }} />
        )}
      </MapContainer>
    </div>
  );
}

function isPointInPolygon(point: any, vs: any) {
  let x = point.lat,
    y = point.lng,
    inside = false;

  for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
    let xi = vs[i].lat,
      yi = vs[i].lng;
    let xj = vs[j].lat,
      yj = vs[j].lng;

    let intersect =
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;

    if (intersect) inside = !inside;
  }

  return inside;
}