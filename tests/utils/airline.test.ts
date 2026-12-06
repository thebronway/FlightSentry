import { describe, it, expect } from 'vitest';
import { normalizeAirlineCode, cleanFlightNumber, isValidAirlineCode, getAirlineTheme, getIcaoAirlineCode, AIRLINE_THEMES, AIRLINE_ALLIANCES, IATA_TO_ICAO } from '@/utils/airline';
import { LOYALTY_PROGRAMS } from '@/utils/loyaltyPrograms';
import { detectCarrierFromDomain } from '@/services/emailScanner/parser/identityExtractor';

describe('normalizeAirlineCode & digit-leading IATA carriers', () => {
  it('extracts digit-leading carrier codes such as 9W and 6E from flight strings', () => {
    expect(normalizeAirlineCode('', '9W 301')).toBe('9W');
    expect(normalizeAirlineCode('', '6E 204')).toBe('6E');
    expect(normalizeAirlineCode('6E', '204')).toBe('6E');
    expect(isValidAirlineCode('9W')).toBe(true);
    expect(isValidAirlineCode('6E')).toBe(true);
    expect(cleanFlightNumber('6E 204', '6E')).toBe('204');
  });
});

describe('global carrier catalog, Azores Airlines (S4), alliances & defunct cleanup', () => {
  it('resolves S4 (Azores Airlines) across themes, aliases, ICAO, and email domains', () => {
    const theme = getAirlineTheme('S4');
    expect(theme.name).toBe('Azores Airlines');
    expect(theme.shortName).toBe('Azores');
    expect(getIcaoAirlineCode('S4')).toBe('RZO');

    for (const alias of ['AZORES', 'AZORES AIRLINES', 'SATA', 'SATA INTERNACIONAL', 'RZO']) {
      expect(normalizeAirlineCode(alias)).toBe('S4');
    }

    expect(detectCarrierFromDomain('reservations@azoresairlines.pt'.split('@')[1])).toBe('S4');
    expect(detectCarrierFromDomain('sata.pt')).toBe('S4');
  });

  it('provides full theme and ICAO coverage for all newly added regional and global carriers', () => {
    const addedCarriers = [
      'S4', 'SP', 'PD', 'TS', 'F8', 'OO', 'YX', 'MQ', '9E', 'OH', 'YV', 'QX', 'G7', 'PT', 'C5', '9K',
      'FI', 'AY', 'LO', 'SN', 'A3', 'OU', 'FR', 'U2', 'W6', 'VY', 'DY', 'DE', 'EW', '4Y', 'WK', 'EN', 'UX', 'HV', 'RO',
      'JX', 'OZ', 'BR', 'CI', 'CA', 'ZH', 'AI', '6E', 'MH', 'TG', 'VN', 'PR', 'GA', 'UL', 'JQ', 'AK', 'TR', 'MF', 'TN', 'OM',
      'SV', 'RJ', 'LY', 'WY', 'GF', 'ME', 'ET', 'AT', 'MS', 'SA', 'AD', 'G3', 'AR',
    ];

    for (const code of addedCarriers) {
      expect(AIRLINE_THEMES[code], `missing AIRLINE_THEMES entry for ${code}`).toBeDefined();
      expect(getAirlineTheme(code).name).not.toBe(`Airline (${code})`);
      expect(IATA_TO_ICAO[code], `missing IATA_TO_ICAO entry for ${code}`).toBeDefined();
      expect(getIcaoAirlineCode(code)).toBe(IATA_TO_ICAO[code]);
    }
  });

  it('keeps AIRLINE_ALLIANCES synchronized and ensures every alliance member has a theme', () => {
    expect(AIRLINE_ALLIANCES.STAR_ALLIANCE.memberCarriers).toEqual(
      expect.arrayContaining(['TG', 'MS', 'OU', 'CA', 'ZH'])
    );
    expect(AIRLINE_ALLIANCES.SKYTEAM.memberCarriers).not.toContain('AZ');
    expect(AIRLINE_ALLIANCES.ONEWORLD.memberCarriers).toContain('WY');

    for (const alliance of Object.values(AIRLINE_ALLIANCES)) {
      for (const code of alliance.memberCarriers) {
        expect(AIRLINE_THEMES[code], `alliance member ${code} missing from AIRLINE_THEMES`).toBeDefined();
      }
    }
  });

  it('prunes defunct regional carrier codes from IATA_TO_ICAO and LOYALTY_PROGRAMS', () => {
    for (const defunct of ['CP', 'ZW', '3M', 'ZK']) {
      expect(IATA_TO_ICAO[defunct]).toBeUndefined();
    }
    const united = LOYALTY_PROGRAMS.find((p) => p.id === 'mileageplus');
    expect(united?.partnerCarriers).not.toContain('ZK');
  });

  it('detects newly added international and regional airline sender domains', () => {
    const domainChecks: Array<[string, string]> = [
      ['azoresairlines.pt', 'S4'],
      ['sata.pt', 'S4'],
      ['flyflair.com', 'F8'],
      ['capeair.com', '9K'],
      ['croatiaairlines.com', 'OU'],
      ['discover-airlines.com', '4Y'],
      ['flyedelweiss.com', 'WK'],
      ['airdolomiti.eu', 'EN'],
      ['aireuropa.com', 'UX'],
      ['tarom.ro', 'RO'],
      ['airchina.com', 'CA'],
      ['shenzhenair.com', 'ZH'],
      ['srilankan.com', 'UL'],
      ['xiamenair.com', 'MF'],
      ['airtahitinui.com', 'TN'],
      ['miat.com', 'OM'],
      ['omanair.com', 'WY'],
      ['gulfair.com', 'GF'],
      ['mea.com.lb', 'ME'],
    ];

    for (const [domain, expectedCode] of domainChecks) {
      expect(detectCarrierFromDomain(domain), `expected ${domain} -> ${expectedCode}`).toBe(expectedCode);
    }
  });
});