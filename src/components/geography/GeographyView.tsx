import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../lib/api.ts';
import { useToast } from '../../context/ToastContext.tsx';
import { AMLODA_IMAGES } from '../../assets/amlodaAssets.ts';
import { OfflineHouseholdMap } from './OfflineHouseholdMap.tsx';
import { GoogleHouseholdMap } from './GoogleHouseholdMap.tsx';
import type { PollingBooth } from '../../types/index.ts';

interface SectorGeo {
  id: string;
  name: string;
  coordinates: [number, number];
  unitsCount: number;
  volunteersCount: number;
  activeCampaigns: number;
  districts: {
    name: string;
    center: [number, number];
    units: number;
    volunteers: number;
  }[];
}

interface GeoData {
  villageName: string;
  gramPanchayat: string;
  totalHouseholds: number;
  totalPopulation: number;
  totalWards: number;
  states: SectorGeo[];
  totalUnits: number;
  totalDistricts: number;
  coverageScore: string;
}

type HeatmapMode = 'turnout' | 'coverage' | 'polling' | 'grievances';

export const GeographyView: React.FC = () => {
  const { showToast } = useToast();
  const [geoData, setGeoData] = useState<GeoData | null>(null);
  const [booths, setBooths] = useState<PollingBooth[]>([]);
  const [heatMode, setHeatMode] = useState<HeatmapMode>('turnout');
  const [mapMode, setMapMode] = useState<'google' | 'households' | 'heatmap'>('google');
  const [activeBooth, setActiveBooth] = useState<PollingBooth | null>(null);
  const [selectedSector, setSelectedSector] = useState<SectorGeo | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadGeo() {
      try {
        setLoading(true);
        const [data, ov] = await Promise.all([
          apiRequest<GeoData>('/api/geography'),
          apiRequest<{ booths: PollingBooth[] }>('/api/pms/overview'),
        ]);
        setGeoData(data);
        setBooths(ov.booths || []);
        if (ov.booths?.length) setActiveBooth(ov.booths[0]);
        if (data.states && data.states.length > 0) {
          setSelectedSector(data.states[1] || data.states[0]);
        }
      } catch (e: any) {
        showToast(e.message || 'Failed to load geographical data', 'error');
      } finally {
        setLoading(false);
      }
    }
    loadGeo();
  }, []);

  const getHeatTone = (b: PollingBooth) => {
    if (heatMode === 'turnout') {
      if (b.historical_turnout >= 74) return 'bg-[#1D4E3E] text-[#FFFEFB] dark:bg-[#2F6F58]';
      if (b.historical_turnout >= 63) return 'bg-[#B4691D]/85 text-[#FFFEFB] dark:bg-[#9A6324]';
      return 'bg-[#9E3B2B] text-[#FFFEFB] dark:bg-[#8E3526]';
    }
    if (heatMode === 'polling') {
      const pct = b.latest_turnout_pct || 0;
      if (pct >= 58) return 'bg-[#1D4E3E] text-[#FFFEFB] dark:bg-[#2F6F58]';
      if (pct >= 49) return 'bg-[#B4691D]/85 text-[#FFFEFB] dark:bg-[#9A6324]';
      return 'bg-[#9E3B2B] text-[#FFFEFB] dark:bg-[#8E3526]';
    }
    if (heatMode === 'coverage') {
      if ((b.vacant_pannas || 0) === 0) return 'bg-[#1D4E3E] text-[#FFFEFB] dark:bg-[#2F6F58]';
      return 'bg-[#9E3B2B] text-[#FFFEFB] dark:bg-[#8E3526]';
    }
    const g = b.open_grievances || 0;
    if (g === 0) return 'bg-[#1D4E3E] text-[#FFFEFB] dark:bg-[#2F6F58]';
    if (g === 1) return 'bg-[#B4691D]/85 text-[#FFFEFB] dark:bg-[#9A6324]';
    return 'bg-[#9E3B2B] text-[#FFFEFB] dark:bg-[#8E3526]';
  };

  const getHeatValue = (b: PollingBooth) => {
    if (heatMode === 'turnout') return `${b.historical_turnout}%`;
    if (heatMode === 'polling') return `${b.latest_turnout_pct || 0}%`;
    if (heatMode === 'coverage') return `${b.assigned_pannas}/${b.panna_count}`;
    return `${b.open_grievances || 0} open`;
  };

  const photoPlates = [
    { src: AMLODA_IMAGES.panchayatBhavan, label: 'Panchayat Bhavan · Ward 6' },
    { src: AMLODA_IMAGES.waterCanal, label: 'Irrigation Canal · Ward 10' },
    { src: AMLODA_IMAGES.solarLights, label: 'Solar Corridor · Ward 4' },
    { src: AMLODA_IMAGES.chaupalSabha, label: 'Banyan Chaupal · Ward 1' },
  ];

  return (
    <div className="px-5 sm:px-8 py-6 sm:py-8 space-y-7 max-w-[1340px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#DFD9CD] dark:border-[#2F2A24]">
        <div>
          <h2 className="font-display text-3xl font-medium tracking-[-0.015em]">
            Bhorda Booth #8 & Amloda Survey Map
          </h2>
          <p className="text-[13.5px] text-[#524C44] dark:text-[#B3AA9C] mt-1">
            Live Google Maps & offline GeoJSON covering Bhorda (141-Ahore, Jalore · 984 electors) and Amloda (Nagaur · 12 booths).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex border border-[#C9C0B0] dark:border-[#3E372F] text-[12px]">
            <button
              type="button"
              onClick={() => setMapMode('google')}
              className={`px-3 py-1.5 cursor-pointer transition-colors ${
                mapMode === 'google'
                  ? 'bg-[#1D4E3E] text-[#FFFEFB] dark:bg-[#52A888] dark:text-[#111916] font-medium'
                  : 'bg-[#FFFEFB] dark:bg-[#1C1A17]'
              }`}
            >
              Google Maps
            </button>
            <button
              type="button"
              onClick={() => setMapMode('households')}
              className={`px-3 py-1.5 cursor-pointer transition-colors border-l border-[#C9C0B0] dark:border-[#3E372F] ${
                mapMode === 'households'
                  ? 'bg-[#1D4E3E] text-[#FFFEFB] dark:bg-[#52A888] dark:text-[#111916] font-medium'
                  : 'bg-[#FFFEFB] dark:bg-[#1C1A17]'
              }`}
            >
              Offline Pins
            </button>
            <button
              type="button"
              onClick={() => setMapMode('heatmap')}
              className={`px-3 py-1.5 cursor-pointer transition-colors border-l border-[#C9C0B0] dark:border-[#3E372F] ${
                mapMode === 'heatmap'
                  ? 'bg-[#1D4E3E] text-[#FFFEFB] dark:bg-[#52A888] dark:text-[#111916] font-medium'
                  : 'bg-[#FFFEFB] dark:bg-[#1C1A17]'
              }`}
            >
              Booth Heatmap
            </button>
          </div>
          {mapMode === 'heatmap' && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
              {([
                ['turnout', 'Hist Turnout'],
                ['coverage', 'Panna Cover'],
                ['polling', 'Live Polling'],
                ['grievances', 'Grievances'],
              ] as [HeatmapMode, string][]).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setHeatMode(id)}
                  className={`px-2.5 py-1.5 border cursor-pointer transition-colors whitespace-nowrap ${
                    heatMode === id
                      ? 'bg-[#1F1D1A] border-[#1F1D1A] text-[#FFFEFB] dark:bg-[#F2ECE1] dark:border-[#F2ECE1] dark:text-[#141311] font-medium'
                      : 'border-[#C9C0B0] dark:border-[#3E372F] bg-[#FFFEFB] dark:bg-[#1C1A17]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Live Google Maps Platform View */}
      {mapMode === 'google' && (
        <GoogleHouseholdMap onSwitchOffline={() => setMapMode('households')} />
      )}

      {/* Offline Leaflet GeoJSON Household Map */}
      {mapMode === 'households' && <OfflineHouseholdMap />}

      {/* 12-Booth Health Heatmap Grid */}
      {mapMode === 'heatmap' && booths.length > 0 && (
        <section className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
            {booths.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setActiveBooth(b)}
                className={`p-3.5 text-left transition-transform hover:-translate-y-0.5 cursor-pointer ${getHeatTone(b)} ${
                  activeBooth?.id === b.id ? 'ring-2 ring-offset-2 ring-[#1F1D1A] dark:ring-[#F2ECE1] ring-offset-[#F6F3EC] dark:ring-offset-[#141311]' : ''
                }`}
              >
                <div className="flex items-center justify-between font-mono-num text-[10px] opacity-90">
                  <span>Booth #{b.booth_number}</span>
                  <span>W{b.ward_number}</span>
                </div>
                <p className="font-display text-2xl font-medium mt-1.5 leading-none">
                  {getHeatValue(b)}
                </p>
                <p className="text-[11px] truncate mt-1.5 opacity-95">{b.name}</p>
              </button>
            ))}
          </div>

          {activeBooth && (
            <div className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-[12.5px]">
              <div>
                <span className="font-mono-num text-[11px] text-[#9A5A12] dark:text-[#DDA052] mr-2">
                  BOOTH #{activeBooth.booth_number} · {activeBooth.shakti_kendra_name}
                </span>
                <strong className="font-display text-[17px] font-medium">{activeBooth.name}</strong>
                <span className="text-[#625C53] dark:text-[#A9A193] ml-2">({activeBooth.incharge_name})</span>
              </div>
              <div className="flex flex-wrap items-center gap-5 font-mono-num text-[11.5px]">
                <span>Pannas: <strong>{activeBooth.assigned_pannas}/{activeBooth.panna_count}</strong></span>
                <span>Hist: <strong>{activeBooth.historical_turnout}%</strong></span>
                <span>Live: <strong>{activeBooth.latest_turnout_pct || 0}%</strong></span>
                <span>Pending Labharthi: <strong>{activeBooth.pending_beneficiaries || 0}</strong></span>
                <span>Issues: <strong>{activeBooth.open_grievances || 0}</strong></span>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Main Split: Printed Cartographic Sheet + Hairline Sector Ledger */}
      {mapMode === 'heatmap' && (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#C9C0B0] dark:border-[#3E372F] p-4 sm:p-5">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#EDE8DC] dark:border-[#2A251F]">
              <span className="font-mono-num text-[10.5px] uppercase tracking-[0.14em] text-[#625C53] dark:text-[#A9A193]">
                Territorial Projection · Not to Scale
              </span>
              <span className="text-[11.5px] text-[#625C53] dark:text-[#A9A193]">
                Select any sector to inspect
              </span>
            </div>

            <div className="w-full bg-[#F2ECE0] dark:bg-[#161412] border border-[#DFD9CD] dark:border-[#2F2A24] p-2 sm:p-3 relative">
              <svg
                viewBox="0 0 600 400"
                className="w-full h-auto max-h-[400px] select-none"
                role="img"
                aria-label="Interactive 12-ward survey map of Amloda village"
              >
                <defs>
                  <pattern
                    id="survey_grid"
                    width="24"
                    height="24"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M 24 0 L 0 0 0 24"
                      fill="none"
                      stroke="currentColor"
                      className="text-[#DDD4C1] dark:text-[#2A2620]"
                      strokeWidth="0.6"
                    />
                  </pattern>
                </defs>
                <rect width="600" height="400" fill="url(#survey_grid)" />

                {/* Minimal Printed Compass Rose */}
                <g transform="translate(556, 48)" className="text-[#625C53] dark:text-[#A9A193]">
                  <circle cx="0" cy="0" r="18" fill="none" stroke="currentColor" strokeWidth="0.8" />
                  <path d="M 0 -15 L 3 0 L 0 15 L -3 0 Z" fill="currentColor" opacity="0.2" />
                  <path d="M 0 -15 L 2.5 -2 L 0 0 L -2.5 -2 Z" fill="currentColor" />
                  <text x="0" y="-22" textAnchor="middle" fill="currentColor" fontSize="9" fontFamily="IBM Plex Mono, monospace">
                    N
                  </text>
                </g>

                {/* Irrigation Canal Across South */}
                <path
                  d="M 20 335 Q 250 308, 420 328 T 580 318"
                  fill="none"
                  stroke="#3E6B7E"
                  strokeWidth="10"
                  strokeLinecap="round"
                  opacity="0.28"
                />
                <path
                  d="M 20 335 Q 250 308, 420 328 T 580 318"
                  fill="none"
                  stroke="#2C5D72"
                  strokeWidth="2.5"
                  strokeDasharray="6 4"
                  strokeLinecap="round"
                  opacity="0.7"
                />
                <text
                  x="315"
                  y="343"
                  className="fill-[#2C5D72] dark:fill-[#7EB2C4] text-[10px]"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  Amloda Irrigation Canal (नहर)
                </text>

                {/* Main Village Road Cross */}
                <path
                  d="M 290 28 L 304 384"
                  fill="none"
                  stroke="currentColor"
                  className="text-[#D2C7B2] dark:text-[#3A342C]"
                  strokeWidth="7"
                />
                <path
                  d="M 36 184 L 564 192"
                  fill="none"
                  stroke="currentColor"
                  className="text-[#D2C7B2] dark:text-[#3A342C]"
                  strokeWidth="7"
                />

                {/* North Sector (Wards 1-4) */}
                <g
                  onClick={() => geoData?.states[0] && setSelectedSector(geoData.states[0])}
                  className="cursor-pointer"
                >
                  <path
                    d="M 56 48 L 526 44 L 512 168 L 66 168 Z"
                    className={`transition-colors duration-200 ${
                      selectedSector?.id === 'sector-north'
                        ? 'fill-[#1D4E3E]/18 stroke-[#1D4E3E] dark:fill-[#52A888]/20 dark:stroke-[#52A888]'
                        : 'fill-[#FFFEFB]/55 dark:fill-[#1F1C18]/70 stroke-[#B9AE9A] dark:stroke-[#423B32] hover:fill-[#1D4E3E]/10'
                    }`}
                    strokeWidth={selectedSector?.id === 'sector-north' ? 1.8 : 1}
                  />
                  <circle cx="164" cy="96" r="5.5" className="fill-[#1D4E3E] dark:fill-[#52A888]" />
                  <text
                    x="164"
                    y="80"
                    textAnchor="middle"
                    className="fill-[#1F1D1A] dark:fill-[#F2ECE1] text-[12px] font-medium"
                    fontFamily="Fraunces, Georgia, serif"
                  >
                    Govt Senior Secondary School
                  </text>
                  <text
                    x="164"
                    y="116"
                    textAnchor="middle"
                    className="fill-[#625C53] dark:fill-[#A9A193] text-[9.5px]"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    Wards 1–2 · Library & Field
                  </text>

                  <circle cx="412" cy="102" r="5.5" className="fill-[#1D4E3E] dark:fill-[#52A888]" />
                  <text
                    x="412"
                    y="86"
                    textAnchor="middle"
                    className="fill-[#1F1D1A] dark:fill-[#F2ECE1] text-[12px] font-medium"
                    fontFamily="Fraunces, Georgia, serif"
                  >
                    Health Sub-Center (स्वास्थ्य केंद्र)
                  </text>
                  <text
                    x="412"
                    y="122"
                    textAnchor="middle"
                    className="fill-[#625C53] dark:fill-[#A9A193] text-[9.5px]"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    Wards 3–4 · Clinic & Care
                  </text>
                </g>

                {/* Central Sector (Wards 5-8) */}
                <g
                  onClick={() => geoData?.states[1] && setSelectedSector(geoData.states[1])}
                  className="cursor-pointer"
                >
                  <path
                    d="M 66 190 L 512 190 L 504 298 L 66 298 Z"
                    className={`transition-colors duration-200 ${
                      selectedSector?.id === 'sector-central'
                        ? 'fill-[#9A5A12]/16 stroke-[#9A5A12] dark:fill-[#DDA052]/18 dark:stroke-[#DDA052]'
                        : 'fill-[#FFFEFB]/55 dark:fill-[#1F1C18]/70 stroke-[#B9AE9A] dark:stroke-[#423B32] hover:fill-[#9A5A12]/10'
                    }`}
                    strokeWidth={selectedSector?.id === 'sector-central' ? 1.8 : 1}
                  />
                  <circle cx="204" cy="242" r="6" className="fill-[#9A5A12] dark:fill-[#DDA052]" />
                  <text
                    x="204"
                    y="226"
                    textAnchor="middle"
                    className="fill-[#1F1D1A] dark:fill-[#F2ECE1] text-[12.5px] font-medium"
                    fontFamily="Fraunces, Georgia, serif"
                  >
                    Panchayat Bhavan & Chaupal
                  </text>
                  <text
                    x="204"
                    y="262"
                    textAnchor="middle"
                    className="fill-[#625C53] dark:fill-[#A9A193] text-[9.5px]"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    Wards 5–6 · Sabha Ground
                  </text>

                  <circle cx="422" cy="242" r="6" className="fill-[#2C5D72] dark:fill-[#7EB2C4]" />
                  <text
                    x="422"
                    y="226"
                    textAnchor="middle"
                    className="fill-[#1F1D1A] dark:fill-[#F2ECE1] text-[12.5px] font-medium"
                    fontFamily="Fraunces, Georgia, serif"
                  >
                    5,000L RO Water Plant
                  </text>
                  <text
                    x="422"
                    y="262"
                    textAnchor="middle"
                    className="fill-[#625C53] dark:fill-[#A9A193] text-[9.5px]"
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    Wards 7–8 · Filtration Hub
                  </text>
                </g>

                {/* South Sector (Wards 9-12) */}
                <g
                  onClick={() => geoData?.states[2] && setSelectedSector(geoData.states[2])}
                  className="cursor-pointer"
                >
                  <path
                    d="M 66 312 L 504 312 L 496 382 L 58 382 Z"
                    className={`transition-colors duration-200 ${
                      selectedSector?.id === 'sector-south'
                        ? 'fill-[#2C5D72]/16 stroke-[#2C5D72] dark:fill-[#7EB2C4]/18 dark:stroke-[#7EB2C4]'
                        : 'fill-[#FFFEFB]/55 dark:fill-[#1F1C18]/70 stroke-[#B9AE9A] dark:stroke-[#423B32] hover:fill-[#2C5D72]/10'
                    }`}
                    strokeWidth={selectedSector?.id === 'sector-south' ? 1.8 : 1}
                  />
                  <circle cx="172" cy="358" r="5" className="fill-[#2C5D72] dark:fill-[#7EB2C4]" />
                  <text
                    x="172"
                    y="347"
                    textAnchor="middle"
                    className="fill-[#1F1D1A] dark:fill-[#F2ECE1] text-[11px] font-medium"
                    fontFamily="Fraunces, Georgia, serif"
                  >
                    Canal Sluice Gate
                  </text>

                  <circle cx="410" cy="358" r="5" className="fill-[#1D4E3E] dark:fill-[#52A888]" />
                  <text
                    x="410"
                    y="347"
                    textAnchor="middle"
                    className="fill-[#1F1D1A] dark:fill-[#F2ECE1] text-[11px] font-medium"
                    fontFamily="Fraunces, Georgia, serif"
                  >
                    Kisan Mandi & Farmlands
                  </text>
                </g>
              </svg>
            </div>

            {/* Printed Legend */}
            <div className="flex flex-wrap items-center justify-between gap-4 pt-3 mt-2 text-[11.5px] text-[#625C53] dark:text-[#A9A193]">
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 bg-[#1D4E3E] dark:bg-[#52A888] inline-block" />
                North · School & Health
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 bg-[#9A5A12] dark:bg-[#DDA052] inline-block" />
                Central · Chaupal & RO Plant
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-2.5 h-2.5 bg-[#2C5D72] dark:bg-[#7EB2C4] inline-block" />
                South · Canal & Mandi
              </span>
            </div>
          </div>

          {/* 4-Plate Field Photography Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {photoPlates.map((plate) => (
              <div
                key={plate.label}
                className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] p-1.5 group"
              >
                <div className="aspect-[4/3] overflow-hidden bg-[#E5DEC9] dark:bg-[#26221D]">
                  <img
                    src={plate.src}
                    alt={plate.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06]"
                  />
                </div>
                <p className="font-mono-num text-[9.5px] text-[#625C53] dark:text-[#A9A193] px-0.5 pt-1.5 truncate">
                  {plate.label}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Right Sector Folio */}
        <div className="lg:col-span-5">
          {loading ? (
            <div className="p-10 text-center text-[12.5px] text-[#857D71] border-y border-[#DFD9CD] dark:border-[#2F2A24]">
              Loading ward survey data…
            </div>
          ) : selectedSector ? (
            <div className="bg-[#FFFEFB] dark:bg-[#1C1A17] border border-[#DFD9CD] dark:border-[#2F2A24] p-6 space-y-6">
              <div className="pb-4 border-b border-[#1F1D1A] dark:border-[#F2ECE1]">
                <p className="font-mono-num text-[10px] uppercase tracking-[0.16em] text-[#9A5A12] dark:text-[#DDA052]">
                  Selected Sector
                </p>
                <h3 className="font-display text-2xl font-medium mt-1">
                  {selectedSector.name}
                </h3>
              </div>

              <div className="grid grid-cols-3 divide-x divide-[#EDE8DC] dark:divide-[#2A251F] border-y border-[#EDE8DC] dark:border-[#2A251F] py-3.5 text-center">
                <div>
                  <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#625C53] dark:text-[#A9A193] block">
                    Units
                  </span>
                  <span className="font-display text-2xl font-medium block mt-0.5">
                    {selectedSector.unitsCount}
                  </span>
                </div>
                <div>
                  <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#625C53] dark:text-[#A9A193] block">
                    Sevaks
                  </span>
                  <span className="font-display text-2xl font-medium text-[#1D4E3E] dark:text-[#52A888] block mt-0.5">
                    {selectedSector.volunteersCount}
                  </span>
                </div>
                <div>
                  <span className="font-mono-num text-[10px] uppercase tracking-[0.1em] text-[#625C53] dark:text-[#A9A193] block">
                    Projects
                  </span>
                  <span className="font-display text-2xl font-medium block mt-0.5">
                    {selectedSector.activeCampaigns}
                  </span>
                </div>
              </div>

              <div>
                <h4 className="font-mono-num text-[10.5px] uppercase tracking-[0.14em] text-[#625C53] dark:text-[#A9A193] mb-2">
                  Constituent Wards & Centers
                </h4>
                <div className="divide-y divide-[#EDE8DC] dark:divide-[#2A251F] border-t border-[#EDE8DC] dark:border-[#2A251F]">
                  {selectedSector.districts?.map((d) => (
                    <div
                      key={d.name}
                      className="py-3 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium text-[#1F1D1A] dark:text-[#F2ECE1]">
                          {d.name}
                        </p>
                        <p className="text-[11.5px] text-[#625C53] dark:text-[#A9A193]">
                          {d.units} ward committee desk
                        </p>
                      </div>
                      <span className="font-mono-num text-[12px] text-[#1D4E3E] dark:text-[#52A888] whitespace-nowrap shrink-0">
                        {d.volunteers} sevaks
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-[#DFD9CD] dark:border-[#2F2A24] space-y-2.5 text-[12.5px]">
                <h4 className="font-mono-num text-[10.5px] uppercase tracking-[0.14em] text-[#625C53] dark:text-[#A9A193]">
                  Citizen Priority Readout
                </h4>
                <div className="flex justify-between">
                  <span className="text-[#524C44] dark:text-[#B3AA9C]">Clean RO Drinking Water</span>
                  <span className="font-mono-num font-semibold text-[#1D4E3E] dark:text-[#52A888]">94%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#524C44] dark:text-[#B3AA9C]">Solar Street Lighting</span>
                  <span className="font-mono-num font-semibold text-[#9A5A12] dark:text-[#DDA052]">82%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#524C44] dark:text-[#B3AA9C]">Concrete Road & Drainage</span>
                  <span className="font-mono-num font-semibold text-[#1F1D1A] dark:text-[#F2ECE1]">78%</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-12 text-center text-[13px] text-[#625C53] border-y border-[#DFD9CD] dark:border-[#2F2A24]">
              Select a ward sector on the map to inspect its roster and priorities.
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
};
