export interface HubStop {
  code: string;
  firstLegMinutes: number;
  secondLegMinutes: number;
  shiftMinutes: number; // Local time difference between the origin and the hub
}

export interface TestRoute {
  minutes: number;
  shiftMinutes: number; // Local time difference between the origin and the destination
  fare: number;
  airlines: string[];
  hub: HubStop;
}

const hub = (code: string, firstLegMinutes: number, secondLegMinutes: number, shiftMinutes: number): HubStop => ({
  code,
  firstLegMinutes,
  secondLegMinutes,
  shiftMinutes,
});

export const TEST_ROUTES: Record<string, TestRoute> = {
  'JFK-LAX': { minutes: 375, shiftMinutes: -180, fare: 240, airlines: ['DL', 'AA', 'B6'], hub: hub('ORD', 165, 265, -60) },
  'LAX-JFK': { minutes: 320, shiftMinutes: 180, fare: 235, airlines: ['DL', 'AA', 'B6'], hub: hub('ORD', 240, 130, 120) },
  'DCA-ORD': { minutes: 125, shiftMinutes: -60, fare: 130, airlines: ['AA', 'UA'], hub: hub('DTW', 95, 80, 0) },
  'BOS-MIA': { minutes: 205, shiftMinutes: 0, fare: 165, airlines: ['B6', 'AA', 'DL'], hub: hub('CLT', 140, 120, 0) },
  'SEA-DEN': { minutes: 160, shiftMinutes: 60, fare: 120, airlines: ['AS', 'UA', 'DL'], hub: hub('SLC', 115, 85, 60) },
  'ATL-DEN': { minutes: 205, shiftMinutes: -120, fare: 150, airlines: ['DL', 'UA', 'WN'], hub: hub('IAH', 130, 150, -60) },
  'SFO-BOS': { minutes: 325, shiftMinutes: 180, fare: 260, airlines: ['UA', 'B6', 'DL'], hub: hub('DEN', 150, 235, 60) },
  'LAX-HNL': { minutes: 350, shiftMinutes: -120, fare: 280, airlines: ['HA', 'UA', 'DL'], hub: hub('SFO', 85, 325, 0) },
  'JFK-LHR': { minutes: 415, shiftMinutes: 300, fare: 560, airlines: ['BA', 'VS', 'DL'], hub: hub('DUB', 390, 80, 300) },
  'IAD-FRA': { minutes: 475, shiftMinutes: 360, fare: 640, airlines: ['UA', 'LH'], hub: hub('LHR', 430, 100, 300) },
  'ATL-CDG': { minutes: 505, shiftMinutes: 360, fare: 690, airlines: ['AF', 'DL'], hub: hub('AMS', 510, 80, 360) },
  'LHR-DXB': { minutes: 415, shiftMinutes: 240, fare: 410, airlines: ['EK', 'BA'], hub: hub('IST', 235, 265, 180) },
  'LAX-NRT': { minutes: 710, shiftMinutes: 1020, fare: 820, airlines: ['NH', 'JL', 'UA'], hub: hub('SFO', 85, 665, 0) },
};
