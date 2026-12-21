// Documentary photography & editorial archive for Amloda Village (अमलोदा)
import type { NavTab } from '../components/layout/Sidebar.tsx';

export const AMLODA_IMAGES = {
  hero: '/src/assets/images/amloda_village_hero_1794206970086.jpg',
  panchayatBhavan: '/src/assets/images/amloda_panchayat_bhavan_1794206971250.jpg',
  waterCanal: '/src/assets/images/amloda_water_canal_1794206970628.jpg',
  solarLights: '/src/assets/images/amloda_solar_lights_1797781808619.jpg',
  schoolLab: '/src/assets/images/amloda_school_lab_1797781807595.jpg',
  chaupalSabha: '/src/assets/images/amloda_chaupal_sabha_1797781810383.jpg',
};

export const AMLODA_VILLAGE_INFO = {
  name: 'Amloda',
  hindiName: 'ग्राम पंचायत अमलोदा',
  fullTitle: 'Amloda (अमलोदा)',
  type: 'Gram Panchayat & Village Community Unit',
  block: 'Amloda Block & Rural Constituency',
  district: 'North Rural District',
  population: 4850,
  households: 820,
  wardsCount: 12,
  sarpanch: 'Rameshwar Prasad Sharma',
  upSarpanch: 'Sunita Devi Gurjar',
  established: '1964',
  description:
    'A progressive rural community centered around agriculture, community water reservoirs, sunlit chaupals, and cooperative development initiatives across 12 wards.',
};

export interface AmlodaShowcaseTile {
  id: string;
  title: string;
  hindiTitle: string;
  ward: string;
  category: string;
  metric: string;
  year: string;
  image?: string;
  variant: 'photo' | 'ledger';
  description: string;
  targetTab?: NavTab;
}

export const AMLODA_SHOWCASE_TILES: AmlodaShowcaseTile[] = [
  {
    id: 'tile-panorama',
    title: 'Morning Across the Fields',
    hindiTitle: 'अमलोदा प्रातः दृश्य',
    ward: 'Wards 1 – 12',
    category: 'Village Panorama',
    metric: '4,850 Residents',
    year: '2026',
    image: AMLODA_IMAGES.hero,
    variant: 'photo',
    description:
      'Dawn view across the 820 households, orchards, and farming corridors that anchor Gram Panchayat Amloda.',
    targetTab: 'geography',
  },
  {
    id: 'tile-ledger-water',
    title: 'Har Ghar Jal Progress',
    hindiTitle: 'हर घर नल योजना',
    ward: 'Wards 5 & 7',
    category: 'Public Utility',
    metric: '92% Connected',
    year: '2025–26',
    variant: 'ledger',
    description:
      'Gravity-fed lines from the northern check-dam and canal RO station now supply clean drinking water across 754 village homes.',
    targetTab: 'campaigns',
  },
  {
    id: 'tile-bhavan',
    title: 'Panchayat Bhavan & Records Hall',
    hindiTitle: 'पंचायत भवन',
    ward: 'Ward 1 · Central',
    category: 'Civic Office',
    metric: '12 Ward Desks',
    year: 'Est. 1964',
    image: AMLODA_IMAGES.panchayatBhavan,
    variant: 'photo',
    description:
      'The renovated village secretariat where land registries, Gram Sabha minutes, birth certificates, and development budgets are maintained offline.',
    targetTab: 'units',
  },
  {
    id: 'tile-canal',
    title: 'Irrigation Canal & Check-Dam',
    hindiTitle: 'सिंचाई नहर एवं जलाशय',
    ward: 'Ward 7 · North',
    category: 'Water Infrastructure',
    metric: '18.4 ML Capacity',
    year: '2025',
    image: AMLODA_IMAGES.waterCanal,
    variant: 'photo',
    description:
      'Desilted concrete feeder canal supporting Kharif and Rabi crops alongside the village drinking water filtration station.',
    targetTab: 'campaigns',
  },
  {
    id: 'tile-ledger-sabha',
    title: 'Open Gram Sabha Ledger',
    hindiTitle: 'खुली ग्राम सभा',
    ward: 'All Wards',
    category: 'Governance',
    metric: '4 Sessions / Yr',
    year: '2026',
    variant: 'ledger',
    description:
      'Every rupee spent on drains, culverts, solar lamps, and school upkeep is read aloud and signed in the public chaupal register.',
    targetTab: 'events',
  },
  {
    id: 'tile-solar',
    title: 'Solar Street-Lighting Corridor',
    hindiTitle: 'सौर ऊर्जा स्ट्रीट लाइट',
    ward: 'Wards 2, 4 & 9',
    category: 'Clean Energy',
    metric: '118 Poles Lit',
    year: '2026',
    image: AMLODA_IMAGES.solarLights,
    variant: 'photo',
    description:
      'Dusk-to-dawn lithium-battery solar lamps illuminating school lanes, market crossings, and evening walking routes across Amloda.',
    targetTab: 'geography',
  },
  {
    id: 'tile-school',
    title: 'Primary School Library & Lab',
    hindiTitle: 'विद्यालय पुस्तकालय',
    ward: 'Ward 3 · East',
    category: 'Education',
    metric: '340 Students',
    year: '2026',
    image: AMLODA_IMAGES.schoolLab,
    variant: 'photo',
    description:
      'Refurbished reading corner with Hindi and English story shelves, community-donated desks, and six learning workstations.',
    targetTab: 'surveys',
  },
  {
    id: 'tile-ledger-volunteers',
    title: 'Gram Sevak Volunteer Corps',
    hindiTitle: 'ग्राम सेवक दल',
    ward: 'Wards 1 – 12',
    category: 'Community Service',
    metric: 'Active Ward Teams',
    year: '2026',
    variant: 'ledger',
    description:
      'Local youth, farmers, and women’s self-help leaders coordinating health camps, tree drives, and door-to-door civic surveys.',
    targetTab: 'volunteers',
  },
  {
    id: 'tile-chaupal',
    title: 'Banyan Chaupal & Sabha Ground',
    hindiTitle: 'बरगद चौपाल सभा',
    ward: 'Ward 1 · Square',
    category: 'Public Square',
    metric: '600 Seat Ground',
    year: 'Heritage Site',
    image: AMLODA_IMAGES.chaupalSabha,
    variant: 'photo',
    description:
      'The century-old shaded platform where seasonal festivals, water-sharing talks, and village welfare discussions take place.',
    targetTab: 'events',
  },
];

export const AMLODA_SHOWCASE_ROW_B: AmlodaShowcaseTile[] = [
  AMLODA_SHOWCASE_TILES[6],
  AMLODA_SHOWCASE_TILES[4],
  AMLODA_SHOWCASE_TILES[5],
  AMLODA_SHOWCASE_TILES[8],
  AMLODA_SHOWCASE_TILES[1],
  AMLODA_SHOWCASE_TILES[3],
  AMLODA_SHOWCASE_TILES[7],
  AMLODA_SHOWCASE_TILES[2],
  AMLODA_SHOWCASE_TILES[0],
];
