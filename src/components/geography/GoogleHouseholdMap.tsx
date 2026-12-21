import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  InfoWindow,
  useMap,
} from '@vis.gl/react-google-maps';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../../context/ToastContext.tsx';
import type { HouseholdPin, VoterPin } from './OfflineHouseholdMap.tsx';
import { Check, MapPin, FileText, Search, Users, Home } from 'lucide-react';

type LayerFilter =
  | 'all'
  | 'Supporter'
  | 'Undecided'
  | 'Opponent'
  | 'Active'
  | 'Migrated'
  | 'youth';

type VillageScope = 'bhorda' | 'amloda' | 'all';
type PinMode = 'voters' | 'households';

const MAP_TYPES = ['roadmap', 'hybrid', 'satellite', 'terrain'] as const;
type MapTypeOption = (typeof MAP_TYPES)[number];

const NAGAUR_AMLODA_CENTER = { lat: 27.1978, lng: 73.7392 };
const BHORDA_CENTER = { lat: 25.67638, lng: 72.75397 };
const BHORDA_PDF_URL =
  '/assets/aistudio/2026-EROLLGEN-S20-141-SIR-FinalRoll-Revision1-HIN-8-WI_8ac7f46b.pdf';

function sentimentColor(sentiment: string, status?: string): string {
  if (status === 'Migrated' || status === 'Deceased') return '#7A7267';
  if (sentiment === 'Supporter') return '#1D4E3E';
  if (sentiment === 'Opponent') return '#9E3B2B';
  return '#B4691D';
}

interface FocusTarget {
  lat: number;
  lng: number;
  zoom: number;
  seq: number;
}

const MapCameraController: React.FC<{
  scope: VillageScope;
  focusTarget: FocusTarget | null;
  pins: { lat: number; lng: number }[];
}> = ({ scope, focusTarget, pins }) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    if (scope === 'bhorda') {
      map.panTo(BHORDA_CENTER);
      map.setZoom(16);
      return;
    }
    if (scope === 'amloda') {
      map.panTo(NAGAUR_AMLODA_CENTER);
      map.setZoom(15);
      return;
    }
    if (pins.length > 0) {
      let north = -90;
      let south = 90;
      let east = -180;
      let west = 180;
      for (const p of pins) {
        if (p.lat > north) north = p.lat;
        if (p.lat < south) south = p.lat;
        if (p.lng > east) east = p.lng;
        if (p.lng < west) west = p.lng;
      }
      map.fitBounds({ north, south, east, west }, 48);
    }
  }, [map, scope]);

  useEffect(() => {
    if (!map || !focusTarget) return;
    map.panTo({ lat: focusTarget.lat, lng: focusTarget.lng });
    map.setZoom(focusTarget.zoom);
  }, [map, focusTarget?.seq]);

  return null;
};

interface NativePinsLayerProps {
  mode: PinMode;
  households: HouseholdPin[];
  voters: VoterPin[];
  selectedId: string | null;
  draggable: boolean;
  onSelectHouse: (h: HouseholdPin) => void;
  onSelectVoter: (v: VoterPin) => void;
  onDragHouseEnd: (h: HouseholdPin, lat: number, lng: number) => void;
}

// Uses native google.maps.Marker with optimized canvas sprites so 1,050+ voter pins render smoothly at 60 FPS
const NativePinsLayer: React.FC<NativePinsLayerProps> = ({
  mode,
  households,
  voters,
  selectedId,
  draggable,
  onSelectHouse,
  onSelectVoter,
  onDragHouseEnd,
}) => {
  const map = useMap();
  const markersRef = useRef<any[]>([]);

  useEffect(() => {
    if (!map) return;
    const gmaps = (window as any).google?.maps;
    if (!gmaps) return;

    // Clear previous markers
    for (const m of markersRef.current) m.setMap(null);
    markersRef.current = [];

    if (mode === 'households') {
      for (const h of households) {
        const isSel = h.id === selectedId;
        const fill = sentimentColor(h.dominant_sentiment);
        const marker = new gmaps.Marker({
          map,
          position: { lat: h.lat, lng: h.lng },
          title: `House ${h.house_no} — ${h.family_head_name} (${h.active_voters} active)`,
          draggable,
          zIndex: isSel ? 999 : 10,
          icon: {
            path: gmaps.SymbolPath.CIRCLE,
            fillColor: fill,
            fillOpacity: 0.94,
            strokeColor: h.geo_verified ? '#FFFEFB' : '#1F1D1A',
            strokeWeight: isSel ? 3 : h.geo_verified ? 2 : 1.4,
            scale: isSel ? 9.5 : Math.min(8.5, 4.8 + Math.sqrt(h.total_voters) * 0.95),
          },
        });
        marker.addListener('click', () => onSelectHouse(h));
        if (draggable) {
          marker.addListener('dragend', (e: any) => {
            if (!e?.latLng) return;
            onDragHouseEnd(h, e.latLng.lat(), e.latLng.lng());
          });
        }
        markersRef.current.push(marker);
      }
    } else {
      for (const v of voters) {
        const isSel = v.id === selectedId;
        const fill =
          v.voter_status !== 'Active'
            ? '#7A7267'
            : v.gender === 'Female'
            ? '#9A3D61'
            : v.sentiment === 'Supporter'
            ? '#1D4E3E'
            : v.sentiment === 'Opponent'
            ? '#9E3B2B'
            : '#1D5B78';
        const marker = new gmaps.Marker({
          map,
          position: { lat: v.lat, lng: v.lng },
          title: `#${v.serial_no ?? '—'} ${v.full_name} (${v.epic_no}) · H.${v.house_no}`,
          optimized: !isSel,
          zIndex: isSel ? 999 : 5,
          icon: {
            path: gmaps.SymbolPath.CIRCLE,
            fillColor: fill,
            fillOpacity: v.voter_status === 'Active' ? 0.92 : 0.65,
            strokeColor: isSel ? '#F7D060' : '#FFFEFB',
            strokeWeight: isSel ? 2.8 : 0.9,
            scale: isSel ? 8.5 : 4.2,
          },
        });
        marker.addListener('click', () => onSelectVoter(v));
        markersRef.current.push(marker);
      }
    }

    return () => {
      for (const m of markersRef.current) m.setMap(null);
      markersRef.current = [];
    };
  }, [map, mode, households, voters, selectedId, draggable]);

  return null;
};

export const GoogleHouseholdMap: React.FC<{ onSwitchOffline?: () => void }> = ({
  onSwitchOffline,
}) => {
  const { showToast } = useToast();
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  const [households, setHouseholds] = useState<HouseholdPin[]>([]);
  const [voters, setVoters] = useState<VoterPin[]>([]);
  const [pinMode, setPinMode] = useState<PinMode>('voters');
  const [villageScope, setVillageScope] = useState<VillageScope>('bhorda');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [layerFilter, setLayerFilter] = useState<LayerFilter>('all');
  const [search, setSearch] = useState('');
  const [selectedHouse, setSelectedHouse] = useState<HouseholdPin | null>(null);
  const [selectedVoter, setSelectedVoter] = useState<VoterPin | null>(null);
  const [infoPos, setInfoPos] = useState<{ lat: number; lng: number } | null>(null);
  const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(null);
  const [dragMode, setDragMode] = useState(true);
  const [mapType, setMapType] = useState<MapTypeOption>('hybrid');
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
        const firstVoter = voterData.find((v) => v.booth_number === 8) || voterData[0] || null;
        if (firstVoter) setSelectedVoter(firstVoter);
        const firstHouse = hhData.find((h) => h.booth_number === 8) || hhData[0] || null;
        if (firstHouse) setSelectedHouse(firstHouse);
      } catch (e: any) {
        showToast(e.message || 'Failed to load mapped voters', 'error');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const scopedHouseholds = useMemo(
    () =>
      households.filter((h) =>
        villageScope === 'bhorda' ? h.booth_number === 8 : villageScope === 'amloda' ? h.booth_number !== 8 : true
      ),
    [households, villageScope]
  );

  const scopedVoters = useMemo(
    () =>
      voters.filter((v) =>
        villageScope === 'bhorda' ? v.booth_number === 8 : villageScope === 'amloda' ? v.booth_number !== 8 : true
      ),
    [voters, villageScope]
  );

  const sectionOptions = useMemo(() => {
    const s = new Set<string>();
    for (const v of scopedVoters) if (v.mohalla) s.add(v.mohalla);
    return Array.from(s);
  }, [scopedVoters]);

  const query = search.trim().toLowerCase();

  const visibleHouseholds = useMemo(
    () =>
      scopedHouseholds.filter((h) => {
        if (sectionFilter !== 'all' && h.mohalla !== sectionFilter) return false;
        if (layerFilter === 'youth' && !h.has_first_time_voter) return false;
        if (layerFilter === 'Supporter' && h.dominant_sentiment !== 'Supporter') return false;
        if (layerFilter === 'Undecided' && h.dominant_sentiment !== 'Undecided') return false;
        if (layerFilter === 'Opponent' && h.dominant_sentiment !== 'Opponent') return false;
        if (query) {
          const hit =
            h.house_no.toLowerCase().includes(query) ||
            (h.family_head_name || '').toLowerCase().includes(query) ||
            (h.mohalla || '').toLowerCase().includes(query) ||
            (h.members || []).some(
              (m) =>
                (m.full_name || '').toLowerCase().includes(query) ||
                (m.epic_no || '').toLowerCase().includes(query)
            );
          if (!hit) return false;
        }
        return true;
      }),
    [scopedHouseholds, sectionFilter, layerFilter, query]
  );

  const visibleVoters = useMemo(
    () =>
      scopedVoters.filter((v) => {
        if (sectionFilter !== 'all' && v.mohalla !== sectionFilter) return false;
        if (layerFilter === 'youth' && !(v.age >= 18 && v.age <= 21)) return false;
        if (layerFilter === 'Active' && v.voter_status !== 'Active') return false;
        if (layerFilter === 'Migrated' && v.voter_status === 'Active') return false;
        if (layerFilter === 'Supporter' && v.sentiment !== 'Supporter') return false;
        if (layerFilter === 'Undecided' && v.sentiment !== 'Undecided') return false;
        if (layerFilter === 'Opponent' && v.sentiment !== 'Opponent') return false;
        if (query) {
          const hit =
            (v.full_name || '').toLowerCase().includes(query) ||
            (v.guardian_name || '').toLowerCase().includes(query) ||
            (v.epic_no || '').toLowerCase().includes(query) ||
            (v.house_no || '').toLowerCase().includes(query) ||
            String(v.serial_no || '') === query;
          if (!hit) return false;
        }
        return true;
      }),
    [scopedVoters, sectionFilter, layerFilter, query]
  );

  const bhordaVoterCount = voters.filter((v) => v.booth_number === 8).length;
  const amlodaVoterCount = voters.filter((v) => v.booth_number !== 8).length;

  const handleScopeChange = (next: VillageScope) => {
    setVillageScope(next);
    setSectionFilter('all');
    setInfoPos(null);
    setSearch('');
  };

  const handleDragHouseEnd = async (h: HouseholdPin, rawLat: number, rawLng: number) => {
    const lat = Number(rawLat.toFixed(6));
    const lng = Number(rawLng.toFixed(6));
    try {
      await apiRequest(`/api/pms/households/${h.id}/location`, {
        method: 'PUT',
        body: JSON.stringify({ lat, lng }),
      });
      const updated = await apiRequest<VoterPin[]>('/api/pms/voter-pins');
      setVoters(updated);
      setHouseholds((prev) =>
        prev.map((item) => (item.id === h.id ? { ...item, lat, lng, geo_verified: 1 } : item))
      );
      setSelectedHouse({ ...h, lat, lng, geo_verified: 1 });
      showToast(`Saved verified roof pin for House ${h.house_no}`, 'success');
    } catch (err: any) {
      showToast(err.message || 'Coordinates must stay within Rajasthan bounds', 'error');
    }
  };

  const focusOnVoter = (v: VoterPin) => {
    setSelectedVoter(v);
    setPinMode('voters');
    setInfoPos({ lat: v.lat, lng: v.lng });
    setFocusTarget({ lat: v.lat, lng: v.lng, zoom: 19, seq: Date.now() });
  };

  const focusOnHouse = (h: HouseholdPin) => {
    setSelectedHouse(h);
    setPinMode('households');
    setInfoPos({ lat: h.lat, lng: h.lng });
    setFocusTarget({ lat: h.lat, lng: h.lng, zoom: 18, seq: Date.now() });
  };

  if (!apiKey) {
    return (
      <div className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] p-8 text-center space-y-3">
        <p className="font-display text-xl font-medium">Google Maps API key not configured</p>
        {onSwitchOffline && (
          <button
            type="button"
            onClick={onSwitchOffline}
            className="px-4 py-2 bg-[#1D4E3E] text-[#FFFEFB] text-[12.5px] font-medium cursor-pointer"
          >
            Open Offline GeoJSON Map
          </button>
        )}
      </div>
    );
  }

  return (
    <section className="space-y-4">
      {/* Top Bar: Village Switcher + Pin Mode + PDF Link */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
          {([
            ['bhorda', `Bhorda Booth #8 (${bhordaVoterCount} voters)`],
            ['amloda', `Amloda · Nagaur (${amlodaVoterCount} voters)`],
            ['all', `All (${voters.length})`],
          ] as [VillageScope, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => handleScopeChange(id)}
              className={`px-3 py-1.5 border cursor-pointer transition-colors ${
                villageScope === id
                  ? 'bg-[#1D4E3E] border-[#1D4E3E] text-[#FFFEFB] dark:bg-[#52A888] dark:border-[#52A888] dark:text-[#111916] font-medium'
                  : 'border-[#C9C0B0] dark:border-[#3E372F]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex border border-[#C9C0B0] dark:border-[#3E372F] text-[12px]">
            <button
              type="button"
              onClick={() => { setPinMode('voters'); setInfoPos(null); }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 cursor-pointer ${
                pinMode === 'voters'
                  ? 'bg-[#1F1D1A] text-[#FFFEFB] dark:bg-[#F2ECE1] dark:text-[#141311] font-medium'
                  : 'bg-[#FFFEFB] dark:bg-[#1C1A17]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Every Voter ({visibleVoters.length})
            </button>
            <button
              type="button"
              onClick={() => { setPinMode('households'); setInfoPos(null); }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 border-l border-[#C9C0B0] dark:border-[#3E372F] cursor-pointer ${
                pinMode === 'households'
                  ? 'bg-[#1F1D1A] text-[#FFFEFB] dark:bg-[#F2ECE1] dark:text-[#141311] font-medium'
                  : 'bg-[#FFFEFB] dark:bg-[#1C1A17]'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              By Home ({visibleHouseholds.length})
            </button>
          </div>
          <a
            href={BHORDA_PDF_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#9A5A12] dark:text-[#DDA052] underline"
          >
            <FileText className="w-3.5 h-3.5" />
            Source PDF
          </a>
        </div>
      </div>

      {/* Search, Section Filter, Map Type & Drag Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 text-[12px]">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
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
            onChange={(e) => {
              const val = e.target.value;
              setSectionFilter(val);
              if (val !== 'all') {
                const match = scopedHouseholds.find((h) => h.mohalla === val);
                if (match) setFocusTarget({ lat: match.lat, lng: match.lng, zoom: 17, seq: Date.now() });
              }
            }}
            className="px-2.5 py-1.5 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] max-w-[240px]"
          >
            <option value="all">All sections / mohallas</option>
            {sectionOptions.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={layerFilter}
            onChange={(e) => setLayerFilter(e.target.value as LayerFilter)}
            className="px-2.5 py-1.5 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F]"
          >
            <option value="all">All statuses</option>
            <option value="Active">Active only</option>
            <option value="Migrated">Deleted / Migrated</option>
            <option value="youth">First-time (18–21)</option>
            <option value="Supporter">Supporter</option>
            <option value="Undecided">Undecided</option>
            <option value="Opponent">Opponent</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex border border-[#C9C0B0] dark:border-[#3E372F]">
            {MAP_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setMapType(t)}
                className={`px-2 py-1 capitalize cursor-pointer ${
                  mapType === t
                    ? 'bg-[#1D4E3E] text-[#FFFEFB] dark:bg-[#52A888] dark:text-[#111916] font-medium'
                    : 'bg-[#FFFEFB] dark:bg-[#1C1A17]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          {pinMode === 'households' && (
            <label className="inline-flex items-center gap-1.5 text-[#524C44] dark:text-[#B3AA9C] cursor-pointer">
              <input
                type="checkbox"
                checked={dragMode}
                onChange={(e) => setDragMode(e.target.checked)}
              />
              Drag homes
            </label>
          )}
        </div>
      </div>

      {/* Map + Detail Folio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] p-2">
          <div className="w-full h-[500px] bg-[#EDE8DC] dark:bg-[#181613]">
            <APIProvider apiKey={apiKey} language="en" region="IN">
              <GoogleMap
                mapId="DEMO_MAP_ID"
                defaultCenter={BHORDA_CENTER}
                defaultZoom={16}
                mapTypeId={mapType}
                gestureHandling="greedy"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                className="w-full h-full"
              >
                <MapCameraController
                  scope={villageScope}
                  focusTarget={focusTarget}
                  pins={pinMode === 'voters' ? visibleVoters : visibleHouseholds}
                />
                <NativePinsLayer
                  mode={pinMode}
                  households={visibleHouseholds}
                  voters={visibleVoters}
                  selectedId={pinMode === 'voters' ? selectedVoter?.id || null : selectedHouse?.id || null}
                  draggable={dragMode}
                  onSelectHouse={(h) => {
                    setSelectedHouse(h);
                    setInfoPos({ lat: h.lat, lng: h.lng });
                  }}
                  onSelectVoter={(v) => {
                    setSelectedVoter(v);
                    setInfoPos({ lat: v.lat, lng: v.lng });
                  }}
                  onDragHouseEnd={handleDragHouseEnd}
                />
                {infoPos && pinMode === 'voters' && selectedVoter && (
                  <InfoWindow
                    position={infoPos}
                    onCloseClick={() => setInfoPos(null)}
                    maxWidth={240}
                  >
                    <div className="text-[#1F1D1A] text-[12px] space-y-0.5 pr-2">
                      <p className="font-semibold">
                        #{selectedVoter.serial_no ?? '—'} {selectedVoter.full_name}
                      </p>
                      <p className="text-[#524C44] text-[11px]">
                        {selectedVoter.guardian_name || '—'} · {selectedVoter.age}y {selectedVoter.gender[0]}
                      </p>
                      <p className="font-mono-num text-[11px] text-[#1D4E3E]">{selectedVoter.epic_no}</p>
                      <p className="text-[#625C53] text-[11px]">
                        House {selectedVoter.house_no} · {selectedVoter.mohalla}
                      </p>
                    </div>
                  </InfoWindow>
                )}
                {infoPos && pinMode === 'households' && selectedHouse && (
                  <InfoWindow
                    position={infoPos}
                    onCloseClick={() => setInfoPos(null)}
                    maxWidth={250}
                  >
                    <div className="text-[#1F1D1A] text-[12px] space-y-0.5 pr-2">
                      <p className="font-semibold">
                        House {selectedHouse.house_no} · Booth #{selectedHouse.booth_number}
                      </p>
                      <p className="font-medium">{selectedHouse.family_head_name}</p>
                      <p className="text-[#625C53] text-[11px]">
                        {selectedHouse.mohalla} · {selectedHouse.total_voters} voter(s)
                      </p>
                    </div>
                  </InfoWindow>
                )}
              </GoogleMap>
            </APIProvider>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-2 text-[11.5px] text-[#625C53] dark:text-[#A9A193] font-mono-num">
            <span>
              {pinMode === 'voters'
                ? `Every Voter Mode · Showing ${visibleVoters.length} of ${scopedVoters.length} voters (Blue=M, Rose=F, Grey=Deleted)`
                : `Household Mode · Showing ${visibleHouseholds.length} of ${scopedHouseholds.length} homes`}
            </span>
            <span>
              {villageScope === 'bhorda' ? 'Bhorda 141-Ahore (PIN 307029)' : villageScope === 'amloda' ? 'Amloda, Nagaur' : 'Rajasthan'}
            </span>
          </div>
        </div>

        {/* Right Detail Folio */}
        <div className="lg:col-span-4 bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] p-5 space-y-4 max-h-[540px] overflow-y-auto">
          {loading ? (
            <p className="text-[12.5px] text-[#625C53] py-6 text-center">Loading all mapped voters…</p>
          ) : pinMode === 'voters' && selectedVoter ? (
            <>
              <div className="pb-3 border-b border-[#EDE8DC] dark:border-[#2A251F]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193]">
                    Booth #{selectedVoter.booth_number} · Sr. #{selectedVoter.serial_no ?? '—'}
                  </span>
                  <span className="font-mono-num text-[11px] font-medium text-[#1D4E3E] dark:text-[#52A888]">
                    {selectedVoter.voter_status}
                  </span>
                </div>
                <h3 className="font-display text-2xl font-medium mt-1">
                  {selectedVoter.full_name}
                </h3>
                <p className="text-[13px] text-[#524C44] dark:text-[#B3AA9C]">
                  Guardian: {selectedVoter.guardian_name || '—'}
                </p>
              </div>

              <div className="space-y-1.5 text-[12.5px]">
                <div className="flex justify-between">
                  <span className="text-[#625C53] dark:text-[#A9A193]">EPIC ID</span>
                  <span className="font-mono-num font-medium">{selectedVoter.epic_no}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#625C53] dark:text-[#A9A193]">Age / Gender</span>
                  <span className="font-mono-num">{selectedVoter.age} / {selectedVoter.gender}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#625C53] dark:text-[#A9A193]">House No.</span>
                  <span className="font-mono-num">{selectedVoter.house_no}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#625C53] dark:text-[#A9A193] shrink-0">Section</span>
                  <span className="text-right">{selectedVoter.mohalla}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#625C53] dark:text-[#A9A193]">Coordinates</span>
                  <span className="font-mono-num text-[11px]">
                    {selectedVoter.lat.toFixed(5)}, {selectedVoter.lng.toFixed(5)}
                  </span>
                </div>
                {selectedVoter.notes && (
                  <p className="text-[11.5px] text-[#9A5A12] dark:text-[#DDA052] pt-1">
                    {selectedVoter.notes}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  const hh = households.find((h) => h.id === selectedVoter.household_id);
                  if (hh) focusOnHouse(hh);
                }}
                className="w-full py-2 border border-[#1D4E3E] dark:border-[#52A888] text-[#1D4E3E] dark:text-[#52A888] text-[12px] font-medium cursor-pointer"
              >
                Show Full House {selectedVoter.house_no} & Move Roof Pin
              </button>

              {query && visibleVoters.length > 0 && (
                <div className="pt-2 border-t border-[#EDE8DC] dark:border-[#2A251F] space-y-1.5">
                  <p className="text-[11px] font-mono-num text-[#625C53]">
                    Search matches ({visibleVoters.length})
                  </p>
                  <div className="divide-y divide-[#EDE8DC] dark:divide-[#2A251F] max-h-48 overflow-y-auto">
                    {visibleVoters.slice(0, 25).map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => focusOnVoter(v)}
                        className="w-full py-1.5 text-left text-[12px] hover:bg-[#F6F3EC] dark:hover:bg-[#141311] cursor-pointer"
                      >
                        <span className="font-medium">#{v.serial_no} {v.full_name}</span>{' '}
                        <span className="font-mono-num text-[11px] text-[#625C53]">H.{v.house_no}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : selectedHouse ? (
            <>
              <div className="pb-3 border-b border-[#EDE8DC] dark:border-[#2A251F]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num text-[11px] text-[#625C53] dark:text-[#A9A193]">
                    Booth #{selectedHouse.booth_number} · Ward {selectedHouse.ward_id}
                  </span>
                  {selectedHouse.geo_verified ? (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#1D4E3E] dark:text-[#52A888] font-medium">
                      <Check className="w-3 h-3" /> Verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#9A5A12] dark:text-[#DDA052]">
                      <MapPin className="w-3 h-3" /> Estimated
                    </span>
                  )}
                </div>
                <h3 className="font-display text-2xl font-medium mt-1">
                  House {selectedHouse.house_no}
                </h3>
                <p className="text-[13px] font-medium">{selectedHouse.family_head_name}</p>
                <p className="text-[12px] text-[#625C53] dark:text-[#A9A193]">{selectedHouse.mohalla}</p>
              </div>

              <div className="space-y-1.5 text-[12px]">
                <p className="font-mono-num text-[11px] text-[#625C53]">
                  All voters at this home ({(selectedHouse.members || []).length})
                </p>
                <div className="divide-y divide-[#EDE8DC] dark:divide-[#2A251F] border-t border-[#EDE8DC] dark:border-[#2A251F]">
                  {(selectedHouse.members || []).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        const vp = voters.find((v) => v.id === m.id);
                        if (vp) focusOnVoter(vp);
                      }}
                      className="w-full py-2 flex items-center justify-between gap-2 text-left hover:bg-[#F6F3EC] dark:hover:bg-[#141311] cursor-pointer"
                    >
                      <div>
                        <span className="font-medium block">{m.full_name}</span>
                        <span className="text-[11px] text-[#625C53]">{m.age}y · {m.gender} · {m.voter_status}</span>
                      </div>
                      <span className="font-mono-num text-[10.5px] text-[#1D4E3E] dark:text-[#52A888]">Pin</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <p className="text-[12.5px] text-[#625C53] py-8 text-center">
              Click any pin on the map to inspect the voter or household.
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
