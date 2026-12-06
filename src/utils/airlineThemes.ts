export interface AirlineTheme {
  code: string;
  name: string;
  shortName: string;
  color: string;
  textColor?: string;
}

export const AIRLINE_ALIASES: Record<string, string> = {
  // Southwest
  SW: 'WN',
  SWA: 'WN',
  SOUTHWEST: 'WN',
  'SOUTH WEST': 'WN',
  LUV: 'WN',

  // JetBlue
  JB: 'B6',
  JBU: 'B6',
  JETBLUE: 'B6',
  'JET BLUE': 'B6',

  // Delta
  DELTA: 'DL',
  DAL: 'DL',

  // American
  AMERICAN: 'AA',
  AAL: 'AA',

  // United
  UNITED: 'UA',
  UAL: 'UA',

  // Alaska
  ALASKA: 'AS',
  ASA: 'AS',

  // Frontier
  FRONTIER: 'F9',
  FFT: 'F9',

  // Spirit
  SPIRIT: 'NK',
  NKS: 'NK',

  // Allegiant
  ALLEGIANT: 'G4',
  AAY: 'G4',

  // Hawaiian
  HAWAIIAN: 'HA',
  HAL: 'HA',

  // Sun Country
  SC: 'SY',
  SUNCOUNTRY: 'SY',
  'SUN COUNTRY': 'SY',

  // Breeze
  BREEZE: 'MX',

  // Avelo
  AVELO: 'XP',

  // Air Canada
  'AIR CANADA': 'AC',
  AIRCANADA: 'AC',
  ACA: 'AC',

  // WestJet
  WESTJET: 'WS',
  'WEST JET': 'WS',
  WJA: 'WS',

  // British Airways
  'BRITISH AIRWAYS': 'BA',
  BRITISH: 'BA',
  BAW: 'BA',

  // Air France
  'AIR FRANCE': 'AF',
  AIRFRANCE: 'AF',
  AFR: 'AF',

  // Lufthansa
  LUFTHANSA: 'LH',
  DLH: 'LH',

  // KLM
  KLM: 'KL',

  // Virgin Atlantic & Virgin Australia
  VIRGIN: 'VS',
  'VIRGIN ATLANTIC': 'VS',
  VIRGINATLANTIC: 'VS',
  VIR: 'VS',
  'VIRGIN AUSTRALIA': 'VA',
  VIRGINAUSTRALIA: 'VA',
  VOZ: 'VA',

  // Aeromexico
  AEROMEXICO: 'AM',
  AMX: 'AM',

  // Avianca
  AVIANCA: 'AV',
  AVA: 'AV',

  // Copa
  COPA: 'CM',
  CMP: 'CM',

  // LATAM
  LATAM: 'LA',
  LAN: 'LA',

  // Volaris
  VOLARIS: 'Y4',
  VOI: 'Y4',

  // VivaAerobus
  VIVAAEROBUS: 'VB',
  VIVA: 'VB',
  VIV: 'VB',

  // Emirates
  EMIRATES: 'EK',
  UAE: 'EK',

  // Qatar
  QATAR: 'QR',
  QTR: 'QR',

  // Singapore
  SINGAPORE: 'SQ',
  SIA: 'SQ',

  // Cathay
  CATHAY: 'CX',
  CPA: 'CX',

  // Qantas
  QANTAS: 'QF',
  QFA: 'QF',

  // Fiji Airways
  FIJI: 'FJ',
  'FIJI AIRWAYS': 'FJ',
  FJI: 'FJ',

  // Azores, North America & Regional
  AZORES: 'S4',
  'AZORES AIRLINES': 'S4',
  SATA: 'S4',
  'SATA INTERNACIONAL': 'S4',
  RZO: 'S4',
  'SATA AIR ACORES': 'SP',
  'SATA AIR AÇORES': 'SP',
  SAT: 'SP',
  PORTER: 'PD',
  'PORTER AIRLINES': 'PD',
  POE: 'PD',
  'AIR TRANSAT': 'TS',
  TRANSAT: 'TS',
  TSC: 'TS',
  FLAIR: 'F8',
  'FLAIR AIRLINES': 'F8',
  FLE: 'F8',
  SKYWEST: 'OO',
  SKW: 'OO',
  REPUBLIC: 'YX',
  RPA: 'YX',
  ENVOY: 'MQ',
  ENY: 'MQ',
  ENDEAVOR: '9E',
  EDV: '9E',
  'PSA AIRLINES': 'OH',
  JIA: 'OH',
  MESA: 'YV',
  ASH: 'YV',
  HORIZON: 'QX',
  QXE: 'QX',
  GOJET: 'G7',
  GJS: 'G7',
  PIEDMONT: 'PT',
  PDT: 'PT',
  COMMUTEAIR: 'C5',
  UCA: 'C5',
  'CAPE AIR': '9K',
  CAPEAIR: '9K',
  KAP: '9K',

  // Europe & Transatlantic
  ICELANDAIR: 'FI',
  ICE: 'FI',
  FINNAIR: 'AY',
  FIN: 'AY',
  LOT: 'LO',
  'LOT POLISH': 'LO',
  BRUSSELS: 'SN',
  'BRUSSELS AIRLINES': 'SN',
  BEL: 'SN',
  AEGEAN: 'A3',
  AEE: 'A3',
  'CROATIA AIRLINES': 'OU',
  CTN: 'OU',
  RYANAIR: 'FR',
  RYR: 'FR',
  EASYJET: 'U2',
  EZY: 'U2',
  WIZZ: 'W6',
  'WIZZ AIR': 'W6',
  WZZ: 'W6',
  VUELING: 'VY',
  VLG: 'VY',
  NORWEGIAN: 'DY',
  NOZ: 'DY',
  CONDOR: 'DE',
  CFG: 'DE',
  EUROWINGS: 'EW',
  EWG: 'EW',
  DISCOVER: '4Y',
  'DISCOVER AIRLINES': '4Y',
  OCN: '4Y',
  EDELWEISS: 'WK',
  EDW: 'WK',
  'AIR DOLOMITI': 'EN',
  DLA: 'EN',
  'AIR EUROPA': 'UX',
  AEA: 'UX',
  TRANSAVIA: 'HV',
  TRA: 'HV',
  TAROM: 'RO',
  ROT: 'RO',

  // Asia-Pacific
  STARLUX: 'JX',
  SJX: 'JX',
  ASIANA: 'OZ',
  AAR: 'OZ',
  EVA: 'BR',
  'EVA AIR': 'BR',
  'CHINA AIRLINES': 'CI',
  CAL: 'CI',
  'AIR CHINA': 'CA',
  CCA: 'CA',
  SHENZHEN: 'ZH',
  'SHENZHEN AIRLINES': 'ZH',
  CSZ: 'ZH',
  'AIR INDIA': 'AI',
  AIC: 'AI',
  INDIGO: '6E',
  IGO: '6E',
  MALAYSIA: 'MH',
  'MALAYSIA AIRLINES': 'MH',
  MAS: 'MH',
  THAI: 'TG',
  'THAI AIRWAYS': 'TG',
  THA: 'TG',
  'VIETNAM AIRLINES': 'VN',
  HVN: 'VN',
  'PHILIPPINE AIRLINES': 'PR',
  PAL: 'PR',
  GARUDA: 'GA',
  GIA: 'GA',
  SRILANKAN: 'UL',
  ALK: 'UL',
  JETSTAR: 'JQ',
  JST: 'JQ',
  AIRASIA: 'AK',
  AXM: 'AK',
  SCOOT: 'TR',
  TGW: 'TR',
  XIAMEN: 'MF',
  XIAMENAIR: 'MF',
  CXA: 'MF',
  'AIR TAHITI NUI': 'TN',
  THT: 'TN',
  MIAT: 'OM',
  MGL: 'OM',

  // Middle East, Africa & Latin America
  SAUDIA: 'SV',
  SVA: 'SV',
  'ROYAL JORDANIAN': 'RJ',
  RJA: 'RJ',
  'EL AL': 'LY',
  ELAL: 'LY',
  ELY: 'LY',
  'OMAN AIR': 'WY',
  OMA: 'WY',
  'GULF AIR': 'GF',
  GFA: 'GF',
  'MIDDLE EAST AIRLINES': 'ME',
  MEA: 'ME',
  ETHIOPIAN: 'ET',
  ETH: 'ET',
  'ROYAL AIR MAROC': 'AT',
  RAM: 'AT',
  EGYPTAIR: 'MS',
  MSR: 'MS',
  'SOUTH AFRICAN': 'SA',
  SAA: 'SA',
  AZUL: 'AD',
  AZU: 'AD',
  GOL: 'G3',
  GLO: 'G3',
  'AEROLINEAS ARGENTINAS': 'AR',
  'AEROLÍNEAS ARGENTINAS': 'AR',
  ARG: 'AR',
};

export const IATA_TO_ICAO: Record<string, string> = {
  AS: 'ASA',
  AA: 'AAL',
  DL: 'DAL',
  UA: 'UAL',
  WN: 'SWA',
  B6: 'JBU',
  NK: 'NKS',
  F9: 'FFT',
  HA: 'HAL',
  G4: 'AAY',
  SY: 'SCX',
  MX: 'MXY',
  XP: 'VXP',
  OO: 'SKW',
  YX: 'RPA',
  MQ: 'ENY',
  '9E': 'EDV',
  OH: 'JIA',
  YV: 'ASH',
  QX: 'QXE',
  G7: 'GJS',
  PT: 'PDT',
  C5: 'UCA',
  '9K': 'KAP',
  S4: 'RZO',
  SP: 'SAT',
  AC: 'ACA',
  WS: 'WJA',
  TS: 'TSC',
  PD: 'POE',
  F8: 'FLE',
  BA: 'BAW',
  AF: 'AFR',
  LH: 'DLH',
  KL: 'KLM',
  IB: 'IBE',
  EI: 'EIN',
  AZ: 'ITY',
  LX: 'SWR',
  OS: 'AUA',
  SK: 'SAS',
  TP: 'TAP',
  TK: 'THY',
  VS: 'VIR',
  AY: 'FIN',
  LO: 'LOT',
  SN: 'BEL',
  A3: 'AEE',
  OU: 'CTN',
  U2: 'EZY',
  FR: 'RYR',
  W6: 'WZZ',
  VY: 'VLG',
  DY: 'NOZ',
  FI: 'ICE',
  DE: 'CFG',
  EW: 'EWG',
  '4Y': 'OCN',
  WK: 'EDW',
  EN: 'DLA',
  UX: 'AEA',
  HV: 'TRA',
  RO: 'ROT',
  SQ: 'SIA',
  QF: 'QFA',
  VA: 'VOZ',
  NZ: 'ANZ',
  EK: 'UAE',
  QR: 'QTR',
  EY: 'ETD',
  SV: 'SVA',
  RJ: 'RJA',
  LY: 'ELY',
  WY: 'OMA',
  GF: 'GFA',
  ME: 'MEA',
  CX: 'CPA',
  NH: 'ANA',
  JL: 'JAL',
  KE: 'KAL',
  JX: 'SJX',
  OZ: 'AAR',
  BR: 'EVA',
  CI: 'CAL',
  CA: 'CCA',
  ZH: 'CSZ',
  TG: 'THA',
  MH: 'MAS',
  GA: 'GIA',
  PR: 'PAL',
  VN: 'HVN',
  AI: 'AIC',
  '6E': 'IGO',
  UL: 'ALK',
  JQ: 'JST',
  AK: 'AXM',
  TR: 'TGW',
  MF: 'CXA',
  TN: 'THT',
  OM: 'MGL',
  ET: 'ETH',
  MS: 'MSR',
  AT: 'RAM',
  SA: 'SAA',
  AM: 'AMX',
  AV: 'AVA',
  CM: 'CMP',
  LA: 'LAN',
  AD: 'AZU',
  G3: 'GLO',
  AR: 'ARG',
};

export function getIcaoAirlineCode(code?: string | null): string {
  if (!code) return '';
  const upper = code.trim().toUpperCase();
  const resolvedIata = AIRLINE_ALIASES[upper] || upper;
  return IATA_TO_ICAO[resolvedIata] || resolvedIata;
}

export const AIRLINE_THEMES: Record<string, AirlineTheme> = {
  // US Major & Low-Cost Carriers
  DL: { code: 'DL', name: 'Delta Air Lines', shortName: 'Delta', color: '#E01A22' },
  AA: { code: 'AA', name: 'American Airlines', shortName: 'American', color: '#38BDF8' },
  UA: { code: 'UA', name: 'United Airlines', shortName: 'United', color: '#1D4ED8' },
  WN: { code: 'WN', name: 'Southwest Airlines', shortName: 'Southwest', color: '#EAB308' },
  B6: { code: 'B6', name: 'JetBlue Airways', shortName: 'JetBlue', color: '#FF6633' },
  AS: { code: 'AS', name: 'Alaska Airlines', shortName: 'Alaska', color: '#10B981' },
  F9: { code: 'F9', name: 'Frontier Airlines', shortName: 'Frontier', color: '#059669' },
  NK: { code: 'NK', name: 'Spirit Airlines', shortName: 'Spirit', color: '#FEE100', textColor: '#000000' },
  G4: { code: 'G4', name: 'Allegiant Air', shortName: 'Allegiant', color: '#005596' },
  HA: { code: 'HA', name: 'Hawaiian Airlines', shortName: 'Hawaiian', color: '#9C1F82' },
  SY: { code: 'SY', name: 'Sun Country Airlines', shortName: 'Sun Country', color: '#F26722' },
  MX: { code: 'MX', name: 'Breeze Airways', shortName: 'Breeze', color: '#009FE3' },
  XP: { code: 'XP', name: 'Avelo Airlines', shortName: 'Avelo', color: '#682B85' },

  // Canada & Transatlantic Carriers
  AC: { code: 'AC', name: 'Air Canada', shortName: 'Air Canada', color: '#D82F26' },
  WS: { code: 'WS', name: 'WestJet', shortName: 'WestJet', color: '#00828A' },
  BA: { code: 'BA', name: 'British Airways', shortName: 'British Airways', color: '#075AAA' },
  AF: { code: 'AF', name: 'Air France', shortName: 'Air France', color: '#002157' },
  LH: { code: 'LH', name: 'Lufthansa', shortName: 'Lufthansa', color: '#05164D' },
  KL: { code: 'KL', name: 'KLM Royal Dutch Airlines', shortName: 'KLM', color: '#00A1DE' },
  IB: { code: 'IB', name: 'Iberia', shortName: 'Iberia', color: '#D7192D' },
  EI: { code: 'EI', name: 'Aer Lingus', shortName: 'Aer Lingus', color: '#006272' },
  AZ: { code: 'AZ', name: 'ITA Airways', shortName: 'ITA', color: '#003B71' },
  LX: { code: 'LX', name: 'Swiss International Air Lines', shortName: 'SWISS', color: '#E30613' },
  OS: { code: 'OS', name: 'Austrian Airlines', shortName: 'Austrian', color: '#D81E05' },
  SK: { code: 'SK', name: 'SAS Scandinavian Airlines', shortName: 'SAS', color: '#000066' },
  TP: { code: 'TP', name: 'TAP Air Portugal', shortName: 'TAP', color: '#7FA837' },
  TK: { code: 'TK', name: 'Turkish Airlines', shortName: 'Turkish', color: '#E81932' },
  VS: { code: 'VS', name: 'Virgin Atlantic', shortName: 'Virgin Atlantic', color: '#C5003E' },

  // Middle East & Asia-Pacific Carriers
  QR: { code: 'QR', name: 'Qatar Airways', shortName: 'Qatar', color: '#5C0632' },
  EK: { code: 'EK', name: 'Emirates', shortName: 'Emirates', color: '#D71A21' },
  EY: { code: 'EY', name: 'Etihad Airways', shortName: 'Etihad', color: '#B59A57' },
  SQ: { code: 'SQ', name: 'Singapore Airlines', shortName: 'Singapore', color: '#B98B32' },
  CX: { code: 'CX', name: 'Cathay Pacific', shortName: 'Cathay Pacific', color: '#006564' },
  NH: { code: 'NH', name: 'All Nippon Airways', shortName: 'ANA', color: '#003594' },
  JL: { code: 'JL', name: 'Japan Airlines', shortName: 'JAL', color: '#C8102E' },
  KE: { code: 'KE', name: 'Korean Air', shortName: 'Korean Air', color: '#006FBA' },
  QF: { code: 'QF', name: 'Qantas', shortName: 'Qantas', color: '#E40000' },
  VA: { code: 'VA', name: 'Virgin Australia', shortName: 'Virgin Australia', color: '#E20025' },
  NZ: { code: 'NZ', name: 'Air New Zealand', shortName: 'Air NZ', color: '#1B1B1B' },
  FJ: { code: 'FJ', name: 'Fiji Airways', shortName: 'Fiji', color: '#5A3A29' },

  // Latin America & Caribbean Carriers
  AM: { code: 'AM', name: 'Aeromexico', shortName: 'Aeromexico', color: '#0B2341' },
  AV: { code: 'AV', name: 'Avianca', shortName: 'Avianca', color: '#E31837' },
  CM: { code: 'CM', name: 'Copa Airlines', shortName: 'Copa', color: '#003865' },
  LA: { code: 'LA', name: 'LATAM Airlines', shortName: 'LATAM', color: '#E30613' },
  Y4: { code: 'Y4', name: 'Volaris', shortName: 'Volaris', color: '#7C2582' },
  VB: { code: 'VB', name: 'VivaAerobus', shortName: 'VivaAerobus', color: '#00A850' },
  AD: { code: 'AD', name: 'Azul Brazilian Airlines', shortName: 'Azul', color: '#0033A0' },
  G3: { code: 'G3', name: 'GOL Linhas Aéreas', shortName: 'GOL', color: '#FF6600' },
  AR: { code: 'AR', name: 'Aerolíneas Argentinas', shortName: 'Aerolíneas', color: '#0072CE' },

  // Azores, North America & Regional Carriers
  S4: { code: 'S4', name: 'Azores Airlines', shortName: 'Azores', color: '#0077B6' },
  SP: { code: 'SP', name: 'SATA Air Açores', shortName: 'SATA', color: '#005A8D' },
  PD: { code: 'PD', name: 'Porter Airlines', shortName: 'Porter', color: '#002F6C' },
  TS: { code: 'TS', name: 'Air Transat', shortName: 'Air Transat', color: '#0077C8' },
  F8: { code: 'F8', name: 'Flair Airlines', shortName: 'Flair', color: '#58B947' },
  OO: { code: 'OO', name: 'SkyWest Airlines', shortName: 'SkyWest', color: '#003B71' },
  YX: { code: 'YX', name: 'Republic Airways', shortName: 'Republic', color: '#1B365D' },
  MQ: { code: 'MQ', name: 'Envoy Air', shortName: 'Envoy', color: '#0078D2' },
  '9E': { code: '9E', name: 'Endeavor Air', shortName: 'Endeavor', color: '#C8102E' },
  OH: { code: 'OH', name: 'PSA Airlines', shortName: 'PSA', color: '#005DAA' },
  YV: { code: 'YV', name: 'Mesa Airlines', shortName: 'Mesa', color: '#B31B1B' },
  QX: { code: 'QX', name: 'Horizon Air', shortName: 'Horizon', color: '#01426A' },
  G7: { code: 'G7', name: 'GoJet Airlines', shortName: 'GoJet', color: '#0066B2' },
  PT: { code: 'PT', name: 'Piedmont Airlines', shortName: 'Piedmont', color: '#00467F' },
  C5: { code: 'C5', name: 'CommuteAir', shortName: 'CommuteAir', color: '#00558C' },
  '9K': { code: '9K', name: 'Cape Air', shortName: 'Cape Air', color: '#00529B' },

  // Additional Europe & Transatlantic Carriers
  FI: { code: 'FI', name: 'Icelandair', shortName: 'Icelandair', color: '#003876' },
  AY: { code: 'AY', name: 'Finnair', shortName: 'Finnair', color: '#0B1560' },
  LO: { code: 'LO', name: 'LOT Polish Airlines', shortName: 'LOT', color: '#1B365D' },
  SN: { code: 'SN', name: 'Brussels Airlines', shortName: 'Brussels', color: '#00338D' },
  A3: { code: 'A3', name: 'Aegean Airlines', shortName: 'Aegean', color: '#002E6D' },
  OU: { code: 'OU', name: 'Croatia Airlines', shortName: 'Croatia', color: '#003A70' },
  FR: { code: 'FR', name: 'Ryanair', shortName: 'Ryanair', color: '#073590' },
  U2: { code: 'U2', name: 'easyJet', shortName: 'easyJet', color: '#FF6600' },
  W6: { code: 'W6', name: 'Wizz Air', shortName: 'Wizz Air', color: '#C6007E' },
  VY: { code: 'VY', name: 'Vueling', shortName: 'Vueling', color: '#FFCC00', textColor: '#000000' },
  DY: { code: 'DY', name: 'Norwegian Air Shuttle', shortName: 'Norwegian', color: '#D81939' },
  DE: { code: 'DE', name: 'Condor', shortName: 'Condor', color: '#F59E0B', textColor: '#000000' },
  EW: { code: 'EW', name: 'Eurowings', shortName: 'Eurowings', color: '#A61C4D' },
  '4Y': { code: '4Y', name: 'Discover Airlines', shortName: 'Discover', color: '#005B9A' },
  WK: { code: 'WK', name: 'Edelweiss Air', shortName: 'Edelweiss', color: '#E30613' },
  EN: { code: 'EN', name: 'Air Dolomiti', shortName: 'Air Dolomiti', color: '#008B8B' },
  UX: { code: 'UX', name: 'Air Europa', shortName: 'Air Europa', color: '#0072CE' },
  HV: { code: 'HV', name: 'Transavia', shortName: 'Transavia', color: '#00D66C', textColor: '#000000' },
  RO: { code: 'RO', name: 'TAROM', shortName: 'TAROM', color: '#003893' },

  // Additional Asia-Pacific Carriers
  JX: { code: 'JX', name: 'STARLUX Airlines', shortName: 'STARLUX', color: '#997F52' },
  OZ: { code: 'OZ', name: 'Asiana Airlines', shortName: 'Asiana', color: '#D91920' },
  BR: { code: 'BR', name: 'EVA Air', shortName: 'EVA Air', color: '#006837' },
  CI: { code: 'CI', name: 'China Airlines', shortName: 'China Airlines', color: '#E4007F' },
  CA: { code: 'CA', name: 'Air China', shortName: 'Air China', color: '#E60012' },
  ZH: { code: 'ZH', name: 'Shenzhen Airlines', shortName: 'Shenzhen', color: '#D81E06' },
  AI: { code: 'AI', name: 'Air India', shortName: 'Air India', color: '#DA0E29' },
  '6E': { code: '6E', name: 'IndiGo', shortName: 'IndiGo', color: '#000099' },
  MH: { code: 'MH', name: 'Malaysia Airlines', shortName: 'Malaysia', color: '#002F6C' },
  TG: { code: 'TG', name: 'Thai Airways', shortName: 'Thai', color: '#4B2884' },
  VN: { code: 'VN', name: 'Vietnam Airlines', shortName: 'Vietnam', color: '#005A70' },
  PR: { code: 'PR', name: 'Philippine Airlines', shortName: 'Philippine', color: '#0038A8' },
  GA: { code: 'GA', name: 'Garuda Indonesia', shortName: 'Garuda', color: '#00607A' },
  UL: { code: 'UL', name: 'SriLankan Airlines', shortName: 'SriLankan', color: '#003B71' },
  JQ: { code: 'JQ', name: 'Jetstar', shortName: 'Jetstar', color: '#FF5100' },
  AK: { code: 'AK', name: 'AirAsia', shortName: 'AirAsia', color: '#FF0000' },
  TR: { code: 'TR', name: 'Scoot', shortName: 'Scoot', color: '#FFE600', textColor: '#000000' },
  MF: { code: 'MF', name: 'XiamenAir', shortName: 'XiamenAir', color: '#0066B3' },
  TN: { code: 'TN', name: 'Air Tahiti Nui', shortName: 'Air Tahiti Nui', color: '#00829B' },
  OM: { code: 'OM', name: 'MIAT Mongolian Airlines', shortName: 'MIAT', color: '#0038A8' },

  // Additional Middle East & Africa Carriers
  SV: { code: 'SV', name: 'Saudia', shortName: 'Saudia', color: '#006C35' },
  RJ: { code: 'RJ', name: 'Royal Jordanian', shortName: 'Royal Jordanian', color: '#8A1538' },
  LY: { code: 'LY', name: 'El Al', shortName: 'El Al', color: '#0038B8' },
  WY: { code: 'WY', name: 'Oman Air', shortName: 'Oman Air', color: '#005A8B' },
  GF: { code: 'GF', name: 'Gulf Air', shortName: 'Gulf Air', color: '#B4975A' },
  ME: { code: 'ME', name: 'Middle East Airlines', shortName: 'MEA', color: '#007A33' },
  ET: { code: 'ET', name: 'Ethiopian Airlines', shortName: 'Ethiopian', color: '#00843D' },
  AT: { code: 'AT', name: 'Royal Air Maroc', shortName: 'Royal Air Maroc', color: '#C1272D' },
  MS: { code: 'MS', name: 'EgyptAir', shortName: 'EgyptAir', color: '#002855' },
  SA: { code: 'SA', name: 'South African Airways', shortName: 'SAA', color: '#0033A0' },
};

export function getAirlineTheme(code: string): AirlineTheme {
  const upper = (code || '').trim().toUpperCase();
  const resolved = AIRLINE_ALIASES[upper] || upper;
  if (AIRLINE_THEMES[resolved]) {
    return AIRLINE_THEMES[resolved];
  }

  // Deterministic lightness-bounded HSL fallback for unlisted carriers
  let hash = 0;
  for (let i = 0; i < upper.length; i++) {
    hash = upper.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash) % 360;
  const color = `hsl(${hue}, 70%, 60%)`;

  return {
    code: upper || 'UN',
    name: upper ? `Airline (${upper})` : 'Unknown Airline',
    shortName: upper || 'Unknown',
    color,
  };
}

export function getAirlineName(code: string): string {
  return getAirlineTheme(code).name;
}

export function getAirlineColor(code: string): string {
  return getAirlineTheme(code).color;
}

export type AirlineAllianceKey = 'STAR_ALLIANCE' | 'SKYTEAM' | 'ONEWORLD';

export interface AllianceDefinition {
  key: AirlineAllianceKey;
  name: string;
  shortName: string;
  memberCarriers: string[];
}

export const AIRLINE_ALLIANCES: Record<AirlineAllianceKey, AllianceDefinition> = {
  STAR_ALLIANCE: {
    key: 'STAR_ALLIANCE',
    name: 'Star Alliance',
    shortName: 'Star Alliance',
    memberCarriers: ['UA', 'AC', 'LH', 'SQ', 'NH', 'TK', 'LX', 'OS', 'TP', 'AV', 'CM', 'NZ', 'BR', 'OZ', 'A3', 'SN', 'LO', 'ET', 'AI', 'SA', 'TG', 'MS', 'OU', 'CA', 'ZH'],
  },
  SKYTEAM: {
    key: 'SKYTEAM',
    name: 'SkyTeam',
    shortName: 'SkyTeam',
    memberCarriers: ['DL', 'AF', 'KL', 'KE', 'AM', 'VS', 'SK', 'AR', 'CI', 'GA', 'ME', 'SV', 'RO', 'VN', 'MF'],
  },
  ONEWORLD: {
    key: 'ONEWORLD',
    name: 'oneworld',
    shortName: 'oneworld',
    memberCarriers: ['AA', 'AS', 'BA', 'CX', 'QR', 'QF', 'JL', 'IB', 'AY', 'MH', 'RJ', 'AT', 'UL', 'FJ', 'WY'],
  },
};

export const ALLIANCE_ALIASES: Record<string, AirlineAllianceKey> = {
  STAR_ALLIANCE: 'STAR_ALLIANCE',
  STARALLIANCE: 'STAR_ALLIANCE',
  STAR: 'STAR_ALLIANCE',
  SA: 'STAR_ALLIANCE',
  'STAR ALLIANCE': 'STAR_ALLIANCE',

  SKYTEAM: 'SKYTEAM',
  SKY_TEAM: 'SKYTEAM',
  'SKY TEAM': 'SKYTEAM',
  ST: 'SKYTEAM',

  ONEWORLD: 'ONEWORLD',
  ONE_WORLD: 'ONEWORLD',
  'ONE WORLD': 'ONEWORLD',
  OW: 'ONEWORLD',
};

export function resolveAllianceKey(input?: string | null): AirlineAllianceKey | null {
  if (!input) return null;
  const upper = input.trim().toUpperCase();
  return ALLIANCE_ALIASES[upper] || null;
}

export function isAllianceKey(input?: string | null): boolean {
  return Boolean(resolveAllianceKey(input));
}

export function expandAlliancesToAirlines(alliancesOrAirlinesStr?: string | null): string[] {
  if (!alliancesOrAirlinesStr) return [];
  const tokens = alliancesOrAirlinesStr.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
  const carriers = new Set<string>();
  for (const token of tokens) {
    const allianceKey = resolveAllianceKey(token);
    if (allianceKey && AIRLINE_ALLIANCES[allianceKey]) {
      AIRLINE_ALLIANCES[allianceKey].memberCarriers.forEach(c => carriers.add(c));
    } else {
      carriers.add(token);
    }
  }
  return Array.from(carriers);
}