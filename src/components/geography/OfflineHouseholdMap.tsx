import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../../context/ToastContext.tsx';
import { Check, MapPin, Search, Users, Home } from 'lucide-react';

export interface HouseholdMember {
  id: string;
  household_id: string;
  full_name: string;
  age: number;
  gender: string;
  sentiment: string;
  voter_status: string;
  epic_no?: string;
}

export interface HouseholdPin {
  id: string;
  booth_id: string;
  booth_number: number;
  booth_name: string;
  ward_id: number;
  house_no: string;
  mohalla: string;
  lat: number;
  lng: number;
  geo_verified: number;
  family_head_name: string;
  total_voters: number;
  active_voters: number;
  supporters: number;
  undecided: number;
  opponents: number;
  dominant_sentiment: 'Supporter' | 'Undecided' | 'Opponent';
  unreached_labharthi: number;
  open_grievances: number;
  has_first_time_voter: boolean;
  members?: HouseholdMember[];
}

export interface VoterPin {
  id: string;
  household_id: string;
  booth_id: string;
  booth_number: number;
  booth_name: string;
  ward_number: number;
  serial_no: number | null;
  epic_no: string;
  full_name: string;
  guardian_name: string;
  house_no: string;
  mohalla: string;
  age: number;
  gender: string;
  voter_status: string;
  sentiment: string;
  voted_today: number;
  geo_verified: number;
  notes?: string | null;
  lat: number;
  lng: number;
  house_lat: number;
  house_lng: number;
}

type VillageScope = 'bhorda' | 'amloda';
type PinMode = 'voters' | 'households';

function houseColor(h: HouseholdPin): string {
  if (h.dominant_sentiment === 'Supporter') return '#1D4E3E';
  if (h.dominant_sentiment === 'Opponent') return '#9E3B2B';
  return '#B4691D';
}

export const OfflineHouseholdMap: React.FC = () => {
  const { showToast } = useToast();
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const geoLayerRef = useRef<L.GeoJSON | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const canvasRendererRef = useRef<L.Canvas | null>(null);

  const [households, setHouseholds] = useState<HouseholdPin[]>([]);
  const [voters, setVoters] = useState<VoterPin[]>([]);
  const [pinMode, setPinMode] = useState<PinMode>('voters');
  const [villageScope, setVillageScope] = useState<VillageScope>('bhorda');
  const [sectionFilter, setSectionFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedHouse, setSelectedHouse] = useState<HouseholdPin | null>(null);
  const [selectedVoter, setSelectedVoter] = useState<VoterPin | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const [hhData, voterData] = await Promise.all([
          apiRequest<HouseholdPin[]>('/api/pms/households'),
          apiRequest<VoterPin[]>('/api/pms/voter-pins'),
        ]);
        setHouseholds(hhData);
        setVoters(voterData);
        setSelectedVoter(voterData.find((v) => v.booth_number === 8) || voterData[0] || null);
        setSelectedHouse(hhData.find((h) => h.booth_number === 8) || hhData[0] || null);
      } catch (e: any) {
        showToast(e.message || 'Failed to load offline map pins', 'error');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // Initialize strictly offline Leaflet map with canvas renderer for 1,000+ smooth voter dots
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const renderer = L.canvas({ padding: 0.5 });
    canvasRendererRef.current = renderer;

    const map = L.map(mapElRef.current, {
      center: [25.67638, 72.75397],
      zoom: 16,
      minZoom: 13,
      maxZoom: 20,
      attributionControl: false,
      zoomControl: true,
      preferCanvas: true,
    });
    mapRef.current = map;
    markersLayerRef.current = L.layerGroup().addTo(map);

    return () => {
      map.remove();
      mapRef.current = null;
      geoLayerRef.current = null;
      markersLayerRef.current = null;
      canvasRendererRef.current = null;
    };
  }, []);

  // Load village GeoJSON boundary file when scope changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (geoLayerRef.current) {
      map.removeLayer(geoLayerRef.current);
      geoLayerRef.current = null;
    }

    const file = villageScope === 'bhorda' ? '/data/bhorda-geo.geojson' : '/data/amloda-geo.geojson';
    fetch(file)
      .then((r) => r.json())
      .then((geojson) => {
        if (!mapRef.current) return;
        const geoLayer = L.geoJSON(geojson, {
          style: (feature) => {
            const kind = feature?.properties?.kind;
            if (kind === 'boundary' || kind === 'village_boundary') {
              return { color: '#524C44', weight: 1.8, dashArray: '5 4', fillColor: '#EDE8DC', fillOpacity: 0.3 };
            }
            if (kind === 'sector') {
              return { color: '#1D4E3E', weight: 1, fillColor: '#1D4E3E', fillOpacity: 0.06 };
            }
            if (kind === 'canal') return { color: '#2C5D72', weight: 4, opacity: 0.65 };
            if (kind === 'road') return { color: '#B9AE9A', weight: 3.5, opacity: 0.85 };
            return { color: '#857D71', weight: 1 };
          },
          pointToLayer: (feature, latlng) => {
            if (feature?.properties?.kind === 'landmark') {
              const icon = L.divIcon({
                className: '',
                html: `<div style="background:#FFFEFB;border:1px solid #625C53;padding:1px 5px;font-size:9.5px;font-family:'IBM Plex Mono',monospace;white-space:nowrap;color:#1F1D1A;">${feature.properties.name}</div>`,
                iconSize: [0, 0],
                iconAnchor: [40, -6],
              });
              return L.marker(latlng, { icon, interactive: false });
            }
            return L.circleMarker(latlng, { radius: 3 });
          },
        }).addTo(map);
        geoLayerRef.current = geoLayer;
        const bounds = geoLayer.getBounds();
        if (bounds.isValid()) map.fitBounds(bounds, { padding: [24, 24] });
      })
      .catch(() => showToast('Local GeoJSON boundary file could not be read', 'error'));
  }, [villageScope]);

  const scopedHouseholds = useMemo(
    () => households.filter((h) => (villageScope === 'bhorda' ? h.booth_number === 8 : h.booth_number !== 8)),
    [households, villageScope]
  );

  const scopedVoters = useMemo(
    () => voters.filter((v) => (villageScope === 'bhorda' ? v.booth_number === 8 : v.booth_number !== 8)),
    [voters, villageScope]
  );

  const sectionOptions = useMemo(() => {
    const s = new Set<string>();
    for (const v of scopedVoters) if (v.mohalla) s.add(v.mohalla);
    return Array.from(s);
  }, [scopedVoters]);

  const query = search.trim().toLowerCase();

  const visibleVoters = useMemo(
    () =>
      scopedVoters.filter((v) => {
        if (sectionFilter !== 'all' && v.mohalla !== sectionFilter) return false;
        if (query) {
          return (
            (v.full_name || '').toLowerCase().includes(query) ||
            (v.guardian_name || '').toLowerCase().includes(query) ||
            (v.epic_no || '').toLowerCase().includes(query) ||
            (v.house_no || '').toLowerCase().includes(query) ||
            String(v.serial_no || '') === query
          );
        }
        return true;
      }),
    [scopedVoters, sectionFilter, query]
  );

  const visibleHouseholds = useMemo(
    () =>
      scopedHouseholds.filter((h) => {
        if (sectionFilter !== 'all' && h.mohalla !== sectionFilter) return false;
        if (query) {
          return (
            h.house_no.toLowerCase().includes(query) ||
            (h.family_head_name || '').toLowerCase().includes(query) ||
            (h.members || []).some((m) => (m.full_name || '').toLowerCase().includes(query))
          );
        }
        return true;
      }),
    [scopedHouseholds, sectionFilter, query]
  );

  // Plot all visible dots smoothly on the canvas layer
  useEffect(() => {
    const group = markersLayerRef.current;
    const renderer = canvasRendererRef.current;
    if (!group || !renderer) return;
    group.clearLayers();

    if (pinMode === 'voters') {
      for (const v of visibleVoters) {
        const isSel = selectedVoter?.id === v.id;
        const fill =
          v.voter_status !== 'Active'
            ? '#7A7267'
            : v.gender === 'Female'
            ? '#9A3D61'
            : '#1D5B78';
        const dot = L.circleMarker([v.lat, v.lng], {
          renderer,
          radius: isSel ? 7 : 3.6,
          fillColor: fill,
          fillOpacity: v.voter_status === 'Active' ? 0.9 : 0.55,
          color: isSel ? '#F7D060' : '#FFFEFB',
          weight: isSel ? 2.5 : 0.7,
        });
        dot.bindTooltip(`#${v.serial_no ?? '—'} ${v.full_name} (${v.house_no})`, { direction: 'top' });
        dot.on('click', () => setSelectedVoter(v));
        dot.addTo(group);
      }
    } else {
      for (const h of visibleHouseholds) {
        const isSel = selectedHouse?.id === h.id;
        const dot = L.circleMarker([h.lat, h.lng], {
          renderer,
          radius: isSel ? 9 : Math.min(8, 4.5 + Math.sqrt(h.total_voters) * 0.9),
          fillColor: houseColor(h),
          fillOpacity: 0.92,
          color: h.geo_verified ? '#FFFEFB' : '#1F1D1A',
          weight: isSel ? 2.6 : 1.2,
        });
        dot.bindTooltip(`House ${h.house_no} — ${h.family_head_name} (${h.total_voters})`, { direction: 'top' });
        dot.on('click', () => setSelectedHouse(h));
        dot.addTo(group);
      }
    }
  }, [pinMode, visibleVoters, visibleHouseholds, selectedVoter?.id, selectedHouse?.id]);

  const bhordaVoterCount = voters.filter((v) => v.booth_number === 8).length;
  const amlodaVoterCount = voters.filter((v) => v.booth_number !== 8).length;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] px-4 py-2.5 text-[12px]">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => { setVillageScope('bhorda'); setSectionFilter('all'); }}
            className={`px-3 py-1.5 border cursor-pointer ${
              villageScope === 'bhorda'
                ? 'bg-[#1D4E3E] border-[#1D4E3E] text-[#FFFEFB] font-medium'
                : 'border-[#C9C0B0] dark:border-[#3E372F]'
            }`}
          >
            Bhorda Booth #8 ({bhordaVoterCount})
          </button>
          <button
            type="button"
            onClick={() => { setVillageScope('amloda'); setSectionFilter('all'); }}
            className={`px-3 py-1.5 border cursor-pointer ${
              villageScope === 'amloda'
                ? 'bg-[#1D4E3E] border-[#1D4E3E] text-[#FFFEFB] font-medium'
                : 'border-[#C9C0B0] dark:border-[#3E372F]'
            }`}
          >
            Amloda · Nagaur ({amlodaVoterCount})
          </button>
        </div>

        <div className="flex border border-[#C9C0B0] dark:border-[#3E372F]">
          <button
            type="button"
            onClick={() => setPinMode('voters')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 cursor-pointer ${
              pinMode === 'voters' ? 'bg-[#1F1D1A] text-[#FFFEFB] font-medium' : ''
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Every Voter ({visibleVoters.length})
          </button>
          <button
            type="button"
            onClick={() => setPinMode('households')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 border-l border-[#C9C0B0] dark:border-[#3E372F] cursor-pointer ${
              pinMode === 'households' ? 'bg-[#1F1D1A] text-[#FFFEFB] font-medium' : ''
            }`}
          >
            <Home className="w-3.5 h-3.5" />
            By Home ({visibleHouseholds.length})
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[12px]">
        <div className="relative flex-1 min-w-[200px] max-w-[300px]">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#625C53]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search voter name, EPIC, Sr #, House #…"
            className="w-full pl-8 pr-3 py-1.5 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F]"
          />
        </div>
        <select
          value={sectionFilter}
          onChange={(e) => setSectionFilter(e.target.value)}
          className="px-2.5 py-1.5 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F]"
        >
          <option value="all">All sections / mohallas</option>
          {sectionOptions.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] p-2">
          <div
            ref={mapElRef}
            className="w-full h-[460px] bg-[#F2ECE0] dark:bg-[#181613] z-0"
            aria-label="Offline GeoJSON Map showing every mapped voter"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-2 text-[11.5px] text-[#625C53] dark:text-[#A9A193] font-mono-num">
            <span>Offline Canvas GeoJSON · Zero External Tiles</span>
            <span>
              {pinMode === 'voters'
                ? `${visibleVoters.length} of ${scopedVoters.length} voters`
                : `${visibleHouseholds.length} of ${scopedHouseholds.length} homes`}
            </span>
          </div>
        </div>

        <div className="lg:col-span-4 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] p-5 space-y-4 max-h-[500px] overflow-y-auto">
          {loading ? (
            <p className="text-[12.5px] text-[#625C53] py-6 text-center">Loading voters…</p>
          ) : pinMode === 'voters' && selectedVoter ? (
            <>
              <div className="pb-3 border-b border-[#EDE8DC] dark:border-[#2A251F]">
                <span className="font-mono-num text-[11px] text-[#625C53]">
                  Booth #{selectedVoter.booth_number} · Sr. #{selectedVoter.serial_no ?? '—'}
                </span>
                <h3 className="font-display text-2xl font-medium mt-1">{selectedVoter.full_name}</h3>
                <p className="text-[13px] text-[#524C44] dark:text-[#B3AA9C]">
                  {selectedVoter.guardian_name || '—'} · {selectedVoter.age}y {selectedVoter.gender}
                </p>
              </div>
              <div className="space-y-1.5 text-[12.5px]">
                <div className="flex justify-between">
                  <span className="text-[#625C53]">EPIC ID</span>
                  <span className="font-mono-num font-medium">{selectedVoter.epic_no}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#625C53]">House No.</span>
                  <span className="font-mono-num">{selectedVoter.house_no}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#625C53] shrink-0">Section</span>
                  <span className="text-right">{selectedVoter.mohalla}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#625C53]">Status</span>
                  <span className="font-mono-num">{selectedVoter.voter_status}</span>
                </div>
              </div>
            </>
          ) : selectedHouse ? (
            <>
              <div className="pb-3 border-b border-[#EDE8DC] dark:border-[#2A251F]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num text-[11px] text-[#625C53]">
                    Booth #{selectedHouse.booth_number} · Ward {selectedHouse.ward_id}
                  </span>
                  {selectedHouse.geo_verified ? (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#1D4E3E] font-medium">
                      <Check className="w-3 h-3" /> Verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#9A5A12]">
                      <MapPin className="w-3 h-3" /> Estimated
                    </span>
                  )}
                </div>
                <h3 className="font-display text-2xl font-medium mt-1">
                  House {selectedHouse.house_no}
                </h3>
                <p className="text-[13px] font-medium">{selectedHouse.family_head_name}</p>
                <p className="text-[12px] text-[#625C53]">{selectedHouse.mohalla}</p>
              </div>
              <div className="divide-y divide-[#EDE8DC] dark:divide-[#2A251F] text-[12px]">
                {(selectedHouse.members || []).map((m) => (
                  <div key={m.id} className="py-1.5 flex justify-between gap-2">
                    <span className="font-medium">{m.full_name}</span>
                    <span className="font-mono-num text-[11px] text-[#625C53]">{m.age}y {m.gender[0]}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="text-[12.5px] text-[#625C53] py-8 text-center">
              Click any dot to inspect the voter or household.
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
