'use client';
import CustomClubFactory from '@/components/CustomClubFactory';
import Weekend72BulletinBuilder from '@/components/Weekend72BulletinBuilder';
import { getClubLogoUrl, refreshCustomClubsCache } from '@/components/FavoriteTeamSelector';
import { OnlineVisitorsAdminModule, OnlineCountPill } from '@/components/OnlineVisitorsRadar';
import React, { useState, useEffect, useRef, useMemo } from "react";
import { supabase } from '@/utils/supabase';
import AdminSirenStudio from '@/components/AdminSirenStudio';
import {
  TEST_ACCOUNTS,
  staticPlayersList,
  parseDateLocal,
  getUniqueMatchId,
  isTffMatchCheck,
  getMatchTimeMs,
  getEliteTheme
} from '@/utils/themeEngine';

const getCustomTodayDateString = () => {
    const d = new Date();
    if (d.getHours() < 3) {
        d.setDate(d.getDate() - 1);
    }
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}.${month}.${year}`;
};

const generateNextDays = (daysCount: number) => {
    const dates = [];
    const baseDate = new Date();
    if (baseDate.getHours() < 3) {
        baseDate.setDate(baseDate.getDate() - 1); 
    }
    for (let i = 0; i < daysCount; i++) {
        const tempDate = new Date(baseDate);
        tempDate.setDate(baseDate.getDate() + i);
        const day = String(tempDate.getDate()).padStart(2, '0');
        const month = String(tempDate.getMonth() + 1).padStart(2, '0');
        const year = tempDate.getFullYear();
        dates.push(`${day}.${month}.${year}`);
    }
    return dates;
};

// TÜM LİG VE KATEGORİLERİ BİREBİR RESMİ FOTMOB İSMİNE ÇEVİREN MERKEZİ MOTOR
const toOfficialApiLeagueName = (rawCategory: string, country?: string): string => {
    const trimmed = String(rawCategory || '').trim();
    if (!trimmed) return 'Süper Lig';

    const c = trimmed
        .toLocaleUpperCase('tr-TR')
        .replace(/İ/g, 'I')
        .replace(/Ş/g, 'S')
        .replace(/Ğ/g, 'G')
        .replace(/Ü/g, 'U')
        .replace(/Ö/g, 'O')
        .replace(/Ç/g, 'C')
        .replace(/\s+/g, ' ')
        .trim();

    // UEFA Kulüp & Milli Takım Turnuvaları (Resmi FotMob İsimleri)
    if (c.includes('SAMPIYONLAR') || c.includes('CHAMPIONS LEAGUE')) return 'UEFA Champions League';
    if (c.includes('KONFERANS') || c.includes('CONFERENCE LEAGUE')) return 'UEFA Conference League';
    if (c.includes('AVRUPA LIG') || c.includes('EUROPA LEAGUE')) return 'UEFA Europa League';
    if (c.includes('UEFA SUPER') || c.includes('AVRUPA SUPER KUPA')) return 'UEFA Super Cup';
    if (c.includes('ULUSLAR') || c.includes('NATIONS LEAGUE')) return 'UEFA Nations League';
    if ((c.includes('DUNYA KUPASI') || c.includes('WORLD CUP')) && (c.includes('ELEME') || c.includes('QUAL'))) {
        return 'World Cup Qualification';
    }
    if ((c.includes('EURO') || c.includes('AVRUPA SAMPIYONASI')) && (c.includes('ELEME') || c.includes('QUAL'))) {
        return 'EURO Qualification';
    }
    if (c === 'WORLD CUP' || c === 'FIFA WORLD CUP' || c === 'DUNYA KUPASI') return 'World Cup';
    if (c === 'EURO' || c === 'EURO CHAMPIONSHIP' || c === 'AVRUPA SAMPIYONASI') return 'EURO';
    if (c.includes('FRIENDL') || c.includes('HAZIRLIK')) return 'International Friendlies';

    // Türkiye Ligleri ve Kupaları (Resmi FotMob İsimleri)
    if (c.includes('SUPER LIG') && !c.includes('YUNAN') && !c.includes('ISVICRE') && !c.includes('DANIMARKA')) {
        return 'Süper Lig';
    }
    if (c.includes('1. LIG') || c.includes('1.LIG')) return '1. Lig';
    if (c.includes('2. LIG') || c.includes('2.LIG')) return '2. Lig';
    if (c.includes('3. LIG') || c.includes('3.LIG')) return '3. Lig';
    if (
        c.includes('ZIRAAT') ||
        c.includes('TURKIYE KUPASI') ||
        c === 'TURKISH CUP' ||
        (c === 'CUP' && String(country || '').toLowerCase() === 'turkey')
    ) {
        return 'Türkiye Kupası';
    }
    if (c.includes('TURKIYE SUPER KUPA') || (c === 'SUPER CUP' && String(country || '').toLowerCase() === 'turkey')) {
        return 'Türkiye Süper Kupa';
    }

    // 5 Büyük Lig ve Avrupa Ligleri (Resmi FotMob İsimleri)
    if (c.includes('ISKOC') || c.includes('SCOTTISH') || c.includes('PREMIERSHIP')) return 'Scottish Premiership';
    if (c.includes('PREMIER L')) return 'Premier League';
    if (c.includes('CHAMPIONSHIP')) return 'Championship';
    if (c.includes('FA CUP') || c.includes('FEDERASYON KUPASI')) return 'FA Cup';
    if (c.includes('CARABAO') || c.includes('EFL CUP') || c.includes('LEAGUE CUP')) return 'EFL Cup';

    if (c.includes('LA LIGA') || c.includes('LALIGA')) return 'LaLiga';
    if (c.includes('SEGUNDA') || c.includes('LALIGA 2')) return 'LaLiga 2';
    if (c.includes('COPA DEL REY') || c.includes('KRAL KUPASI')) return 'Copa del Rey';

    if (c.includes('SERIE A')) return 'Serie A';
    if (c.includes('SERIE B')) return 'Serie B';
    if (c.includes('COPPA ITALIA') || c.includes('ITALYA KUPASI')) return 'Coppa Italia';

    if (c.includes('AVUSTURYA') || c.includes('AUSTRIA') || (c === 'BUNDESLIGA' && String(country || '').toLowerCase() === 'austria')) {
        return 'Austrian Bundesliga';
    }
    if (c.includes('2. BUNDESLIGA') || c.includes('BUNDESLIGA 2')) return '2. Bundesliga';
    if (c.includes('BUNDESLIGA')) return 'Bundesliga';
    if (c.includes('DFB') || c.includes('POKAL')) return 'DFB-Pokal';

    if (c.includes('LIGUE 1')) return 'Ligue 1';
    if (c.includes('LIGUE 2')) return 'Ligue 2';
    if (c.includes('COUPE DE FRANCE') || c.includes('FRANSA KUPASI')) return 'Coupe de France';

    if (c.includes('EREDIVISIE') || c.includes('HOLLANDA')) return 'Eredivisie';
    if (c.includes('PRIMEIRA') || c.includes('PORTEKIZ') || c.includes('LIGA PORTUGAL')) return 'Liga Portugal';
    if (c.includes('JUPILER') || c.includes('BELCIKA') || c.includes('BELGIAN PRO') || c.includes('PRO LEAGUE')) {
        return 'Belgian Pro League';
    }
    if (c.includes('SUPER LEAGUE 1') || c.includes('YUNAN') || c.includes('GREECE')) return 'Super League Greece';
    if (c.includes('SUPERLIGA') && (c.includes('DANIMARKA') || String(country || '').toLowerCase() === 'denmark')) {
        return 'Danish Superliga';
    }
    if (c.includes('SWISS') || c.includes('ISVICRE') || (c === 'SUPER LEAGUE' && String(country || '').toLowerCase() === 'switzerland')) {
        return 'Swiss Super League';
    }
    if (c.includes('ELITESERIEN') || c.includes('NORVEC')) return 'Eliteserien';
    if (c.includes('ALLSVENSKAN') || c.includes('ISVEC')) return 'Allsvenskan';

    return trimmed;
};

// MANUEL MODÜLÜN İÇİNE İŞLENMİŞ TAM FOTMOB KULÜP VE MİLLİ TAKIM HAVUZU
const FOTMOB_MASTER_NATIONS: string[] = [
    'Türkiye', 'England', 'Spain', 'France', 'Germany', 'Italy', 'Netherlands', 'Portugal',
    'Belgium', 'Croatia', 'Switzerland', 'Denmark', 'Austria', 'Serbia', 'Hungary', 'Scotland',
    'Ukraine', 'Poland', 'Czechia', 'Sweden', 'Norway', 'Wales', 'Romania', 'Greece',
    'Slovakia', 'Slovenia', 'Georgia', 'Albania', 'Republic of Ireland', 'Finland', 'Iceland',
    'Northern Ireland', 'Bosnia and Herzegovina', 'North Macedonia', 'Montenegro', 'Kosovo',
    'Bulgaria', 'Israel', 'Armenia', 'Azerbaijan', 'Kazakhstan', 'Belarus', 'Luxembourg',
    'Cyprus', 'Estonia', 'Latvia', 'Lithuania', 'Faroe Islands', 'Moldova', 'Malta',
    'Andorra', 'Liechtenstein', 'San Marino', 'Gibraltar',
    'Argentina', 'Brazil', 'Uruguay', 'Colombia', 'Ecuador', 'Chile', 'Paraguay', 'Peru',
    'Venezuela', 'USA', 'Mexico', 'Canada', 'Japan', 'South Korea', 'Australia',
    'Morocco', 'Senegal', 'Egypt', 'Nigeria', 'Algeria', 'Tunisia', 'Cameroon',
    'Ivory Coast', 'Ghana', 'South Africa', 'Saudi Arabia', 'Iran', 'Qatar'
];

const FOTMOB_MASTER_HAVUZU: Record<string, string[]> = {
    'Süper Lig': [
        'Adana Demirspor', 'Alanyaspor', 'Antalyaspor', 'Başakşehir', 'Beşiktaş', 'Bodrum FK',
        'Çaykur Rizespor', 'Eyüpspor', 'Fatih Karagümrük', 'Fenerbahçe', 'Galatasaray',
        'Gaziantep FK', 'Gençlerbirliği', 'Göztepe', 'Hatayspor', 'Kasımpaşa', 'Kayserispor',
        'Kocaelispor', 'Konyaspor', 'Samsunspor', 'Sivasspor', 'Trabzonspor'
    ],
    '1. Lig': [
        'Adanaspor', 'Amedspor', 'Bandırmaspor', 'Batman Petrolspor', 'Boluspor', 'Bursaspor',
        'Çorum FK', 'Erzurumspor FK', 'Esenler Erokspor', 'Eskişehirspor', 'Iğdır FK',
        'İstanbulspor', 'Karşıyaka', 'Keçiörengücü', 'Manisa FK', 'MKE Ankaragücü',
        'Pendikspor', 'Sakaryaspor', 'Sarıyer', 'Şanlıurfaspor', 'Ümraniyespor', 'Vanspor FK'
    ],
    '2. Lig': [
        '1461 Trabzon FK', '24Erzincanspor', '68 Aksaray Belediyespor', 'Adana 01 FK', 'Aliağa FK',
        'Altay', 'Altınordu', 'Batman Petrolspor', 'Bucaspor 1928', 'Bursaspor', 'Elazığspor',
        'Eskişehirspor', 'Fethiyespor', 'Giresunspor', 'İnegölspor', 'İskenderunspor',
        'Isparta 32 Spor', 'Kahramanmaraş İstiklalspor', 'Karşıyaka', 'Kastamonuspor',
        'Kırklarelispor', 'Mardin 1969 Spor', 'Menemen FK', 'Muğlaspor', 'Orduspor 1967',
        'Sarıyer', 'Sebat Gençlikspor', 'Serik Belediyespor', 'Somaspor', 'Vanspor FK'
    ],
    '3. Lig': [
        '1926 Bulancakspor', '52 Orduspor FK', 'Amasyaspor FK', 'Artvin Hopaspor',
        'Ayvalıkgücü Belediyespor', 'Balıkesirspor', 'Bitlis Özgüzelderespor', 'Bornova 1877',
        'Çankaya FK', 'Denizlispor', 'Düzcespor', 'Edirnespor', 'Efeler 09 SFK',
        'İzmir Çoruhlu FK', 'Kütahyaspor', 'Muşspor', 'Orduspor 1967', 'Pazarspor',
        'Silivrispor', 'Tire 2021 FK', 'Tokat Belediye Plevnespor', 'Uşakspor',
        'Yozgat Belediyesi Bozokspor', 'Zonguldak Kömürspor'
    ],
    'Türkiye Kupası': [],
    'Türkiye Süper Kupa': ['Beşiktaş', 'Fenerbahçe', 'Galatasaray', 'Göztepe', 'Trabzonspor'],
    'Premier League': [
        'Arsenal', 'Aston Villa', 'Bournemouth', 'Brentford', 'Brighton & Hove Albion',
        'Burnley', 'Chelsea', 'Crystal Palace', 'Everton', 'Fulham', 'Ipswich Town',
        'Leeds United', 'Leicester City', 'Liverpool', 'Manchester City', 'Manchester United',
        'Newcastle United', 'Nottingham Forest', 'Southampton', 'Sunderland',
        'Tottenham Hotspur', 'West Ham United', 'Wolverhampton Wanderers'
    ],
    'Championship': [
        'Birmingham City', 'Blackburn Rovers', 'Bristol City', 'Cardiff City', 'Coventry City',
        'Derby County', 'Hull City', 'Luton Town', 'Middlesbrough', 'Millwall', 'Norwich City',
        'Oxford United', 'Plymouth Argyle', 'Portsmouth', 'Preston North End',
        'Queens Park Rangers', 'Sheffield United', 'Sheffield Wednesday', 'Stoke City',
        'Swansea City', 'Watford', 'West Bromwich Albion', 'Wrexham'
    ],
    'FA Cup': [],
    'EFL Cup': [],
    'LaLiga': [
        'Alavés', 'Athletic Club', 'Atlético Madrid', 'Barcelona', 'Celta Vigo', 'Elche',
        'Espanyol', 'Getafe', 'Girona', 'Las Palmas', 'Leganés', 'Levante', 'Mallorca',
        'Osasuna', 'Rayo Vallecano', 'Real Betis', 'Real Madrid', 'Real Oviedo',
        'Real Sociedad', 'Real Valladolid', 'Sevilla', 'Valencia', 'Villarreal'
    ],
    'LaLiga 2': [
        'Almería', 'Burgos', 'Cádiz', 'Cartagena', 'Castellón', 'Córdoba',
        'Deportivo La Coruña', 'Eibar', 'Granada', 'Huesca', 'Málaga', 'Mirandés',
        'Racing Santander', 'Real Zaragoza', 'Sporting Gijón', 'Tenerife'
    ],
    'Copa del Rey': [],
    'Serie A': [
        'AC Milan', 'Atalanta', 'Bologna', 'Cagliari', 'Como', 'Cremonese', 'Empoli',
        'Fiorentina', 'Genoa', 'Hellas Verona', 'Inter', 'Juventus', 'Lazio', 'Lecce',
        'Monza', 'Napoli', 'Parma', 'Pisa', 'Roma', 'Salernitana', 'Sassuolo', 'Torino',
        'Udinese', 'Venezia'
    ],
    'Serie B': [
        'Bari', 'Brescia', 'Cesena', 'Catanzaro', 'Cittadella', 'Frosinone', 'Juve Stabia',
        'Mantova', 'Modena', 'Palermo', 'Reggiana', 'Sampdoria', 'Spezia', 'Südtirol'
    ],
    'Coppa Italia': [],
    'Bundesliga': [
        'Augsburg', 'Bayer Leverkusen', 'Bayern München', 'Bochum', 'Borussia Dortmund',
        'Borussia Mönchengladbach', 'Eintracht Frankfurt', 'FC Heidenheim', 'FC Köln',
        'Freiburg', 'Hamburger SV', 'Holstein Kiel', 'Mainz 05', 'RB Leipzig', 'St. Pauli',
        'TSG Hoffenheim', 'Union Berlin', 'VfB Stuttgart', 'VfL Wolfsburg', 'Werder Bremen'
    ],
    '2. Bundesliga': [
        'Arminia Bielefeld', 'Darmstadt 98', 'Dynamo Dresden', 'Eintracht Braunschweig',
        'Elversberg', 'Fortuna Düsseldorf', 'Greuther Fürth', 'Hannover 96', 'Hertha BSC',
        'Jahn Regensburg', 'Kaiserslautern', 'Karlsruher SC', 'Magdeburg', 'Nürnberg',
        'Paderborn', 'Preußen Münster', 'Schalke 04', 'Ulm'
    ],
    'DFB-Pokal': [],
    'Ligue 1': [
        'Angers', 'AS Monaco', 'Auxerre', 'Brest', 'Le Havre', 'Lens', 'Lille', 'Lorient',
        'Lyon', 'Marseille', 'Metz', 'Montpellier', 'Nantes', 'Nice', 'Paris FC',
        'Paris Saint-Germain', 'Reims', 'Rennes', 'Saint-Étienne', 'Strasbourg', 'Toulouse'
    ],
    'Coupe de France': [],
    'Eredivisie': [
        'Ajax', 'Almere City', 'AZ Alkmaar', 'Excelsior', 'FC Twente', 'FC Utrecht',
        'Feyenoord', 'Fortuna Sittard', 'Go Ahead Eagles', 'Groningen', 'Heerenveen',
        'Heracles', 'NAC Breda', 'NEC Nijmegen', 'PEC Zwolle', 'PSV Eindhoven',
        'RKC Waalwijk', 'Sparta Rotterdam', 'Volendam', 'Willem II'
    ],
    'Liga Portugal': [
        'Arouca', 'AVS', 'Benfica', 'Boavista', 'Casa Pia', 'Estoril', 'Estrela da Amadora',
        'Famalicão', 'Farense', 'FC Porto', 'Gil Vicente', 'Moreirense', 'Nacional',
        'Rio Ave', 'Santa Clara', 'SC Braga', 'Sporting CP', 'Vitória de Guimarães'
    ],
    'Belgian Pro League': [
        'Anderlecht', 'Antwerp', 'Cercle Brugge', 'Charleroi', 'Club Brugge', 'Dender',
        'Genk', 'Gent', 'Kortrijk', 'KV Mechelen', 'OH Leuven', 'Sint-Truiden',
        'Standard Liège', 'Union St.Gilloise', 'Westerlo', 'Zulte Waregem'
    ],
    'Scottish Premiership': [
        'Aberdeen', 'Celtic', 'Dundee FC', 'Dundee United', 'Hearts', 'Hibernian',
        'Kilmarnock', 'Livingston', 'Motherwell', 'Rangers', 'Ross County',
        'St. Johnstone', 'St. Mirren'
    ],
    'Austrian Bundesliga': [
        'Altach', 'Austria Wien', 'Blau-Weiß Linz', 'Grazer AK', 'Hartberg', 'LASK',
        'Rapid Wien', 'Red Bull Salzburg', 'Sturm Graz', 'Tirol', 'Wolfsberger AC'
    ],
    'Super League Greece': [
        'AEK Athens', 'Aris Thessaloniki', 'Asteras Tripolis', 'Atromitos', 'OFI Crete',
        'Olympiacos', 'Panathinaikos', 'Panetolikos', 'Panserraikos', 'PAOK', 'Volos'
    ],
    'Swiss Super League': [
        'FC Basel', 'FC Zürich', 'Grasshopper', 'Lausanne-Sport', 'Lugano', 'Luzern',
        'Servette', 'Sion', 'St. Gallen', 'Winterthur', 'Young Boys'
    ],
    'Danish Superliga': [
        'AaB', 'AGF', 'Brøndby IF', 'FC København', 'FC Midtjylland', 'FC Nordsjælland',
        'Lyngby', 'Randers FC', 'Silkeborg', 'Sønderjyske', 'Vejle', 'Viborg'
    ],
    'Eliteserien': [
        'Bodø/Glimt', 'Brann', 'Fredrikstad', 'HamKam', 'Haugesund', 'KFUM Oslo',
        'Kristiansund', 'Lillestrøm', 'Molde', 'Rosenborg', 'Sandefjord', 'Sarpsborg 08',
        'Strømsgodset', 'Tromsø', 'Vålerenga', 'Viking'
    ],
    'Allsvenskan': [
        'AIK', 'BK Häcken', 'Brommapojkarna', 'Djurgården', 'GAIS', 'Halmstads BK',
        'Hammarby', 'IF Elfsborg', 'IFK Göteborg', 'IFK Norrköping', 'IK Sirius',
        'Malmö FF', 'Mjällby', 'Värnamo'
    ],
    'UEFA Champions League': [
        'AEK Larnaca', 'APOEL Nicosia', 'CFR Cluj', 'Crvena Zvezda', 'Dinamo Minsk',
        'Dinamo Zagreb', 'Dynamo Kyiv', 'FC Astana', 'FCSB', 'Ferencváros', 'Hajduk Split',
        'HJK Helsinki', 'Jagiellonia Białystok', 'Kairat Almaty', 'Lech Poznań',
        'Legia Warszawa', 'Ludogorets Razgrad', 'Maccabi Tel Aviv', 'NK Celje', 'NK Maribor',
        'Noah', 'Olimpija Ljubljana', 'Omonia Nicosia', 'Pafos FC', 'Partizan',
        'Qarabağ FK', 'Raków Częstochowa', 'Rijeka', 'Shamrock Rovers', 'Sheriff Tiraspol',
        'Slavia Praha', 'Slovan Bratislava', 'Sparta Praha', 'Shakhtar Donetsk',
        'Viktoria Plzeň', 'Víkingur Reykjavík'
    ],
    'UEFA Europa League': [],
    'UEFA Conference League': [],
    'UEFA Super Cup': [],
    'UEFA Nations League': FOTMOB_MASTER_NATIONS,
    'World Cup Qualification': FOTMOB_MASTER_NATIONS,
    'EURO Qualification': FOTMOB_MASTER_NATIONS,
    'EURO': FOTMOB_MASTER_NATIONS,
    'World Cup': FOTMOB_MASTER_NATIONS,
    'International Friendlies': FOTMOB_MASTER_NATIONS
};

const getEffectiveFotmobTeams = (
    category: string,
    pool: Record<string, string[]>,
    searchAll = false
): string[] => {
    const mergeUnique = (lists: (string[] | undefined)[]) => {
        const s = new Set<string>();
        lists.forEach((arr) => (arr || []).forEach((t) => t && s.add(t)));
        return Array.from(s).sort((a, b) => a.localeCompare(b, 'tr'));
    };

    if (searchAll) {
        return mergeUnique(Object.values(pool));
    }
    if (!category) return [];

    if (category === 'Türkiye Kupası' || category === 'Türkiye Süper Kupa') {
        return mergeUnique([
            pool['Türkiye Kupası'],
            pool['Süper Lig'],
            pool['1. Lig'],
            pool['2. Lig'],
            pool['3. Lig']
        ]);
    }
    if (category === 'FA Cup' || category === 'EFL Cup') {
        return mergeUnique([pool[category], pool['Premier League'], pool['Championship']]);
    }
    if (category === 'Copa del Rey') {
        return mergeUnique([pool['Copa del Rey'], pool['LaLiga'], pool['LaLiga 2']]);
    }
    if (category === 'Coppa Italia') {
        return mergeUnique([pool['Coppa Italia'], pool['Serie A'], pool['Serie B']]);
    }
    if (category === 'DFB-Pokal') {
        return mergeUnique([pool['DFB-Pokal'], pool['Bundesliga'], pool['2. Bundesliga']]);
    }
    if (category === 'Coupe de France') {
        return mergeUnique([pool['Coupe de France'], pool['Ligue 1']]);
    }
    if (
        category === 'UEFA Champions League' ||
        category === 'UEFA Europa League' ||
        category === 'UEFA Conference League' ||
        category === 'UEFA Super Cup'
    ) {
        const nationCats = new Set([
            'UEFA Nations League',
            'World Cup Qualification',
            'EURO Qualification',
            'EURO',
            'World Cup',
            'International Friendlies'
        ]);
        const allClubLists = Object.keys(pool)
            .filter((k) => !nationCats.has(k))
            .map((k) => pool[k]);
        return mergeUnique(allClubLists);
    }

    return mergeUnique([pool[category]]);
};

const checkIsTurkishLeague = (category: string) => {
    if (!category) return false;
    if (isTffMatchCheck(category)) return true;
    
    const c = category.toUpperCase().replace(/İ/g, 'I').replace(/Ü/g, 'U').replace(/Ö/g, 'O').replace(/Ç/g, 'C').replace(/Ş/g, 'S').replace(/Ğ/g, 'G').replace(/\s+/g, '');
    return c === 'CUP' ||
           c === 'SUPERCUP' ||
           c.includes('TFF') || 
           c.includes('TURKIYE') || 
           c.includes('TURKEY') || 
           c.includes('SUPERLIG') || 
           c.includes('1.LIG') || 
           c.includes('2.LIG') || 
           c.includes('3.LIG') || 
           c.includes('KUPA') ||
           c.includes('AMATOR') ||
           c.includes('BAL');
};

const POPULER_LIG_SECENEKLERI = [
  { id: 'superlig', ad: 'Süper Lig', apiAd: 'Süper Lig', country: 'Turkey' },
  { id: 'tff1', ad: '1. Lig', apiAd: '1. Lig', country: 'Turkey' },
  { id: 'tff2', ad: '2. Lig', apiAd: '2. Lig', country: 'Turkey' },
  { id: 'tff3', ad: '3. Lig', apiAd: '3. Lig', country: 'Turkey' },
  { id: 'ztk', ad: 'Cup (Turkey)', apiAd: 'Cup', country: 'Turkey' },
  { id: 'ucl', ad: 'UEFA Champions League', apiAd: 'UEFA Champions League', country: 'World' },
  { id: 'uel', ad: 'UEFA Europa League', apiAd: 'UEFA Europa League', country: 'World' },
  { id: 'uecl', ad: 'UEFA Europa Conference League', apiAd: 'UEFA Europa Conference League', country: 'World' },
  { id: 'unl', ad: 'UEFA Nations League', apiAd: 'UEFA Nations League', country: 'World' },
  { id: 'premier', ad: 'Premier League', apiAd: 'Premier League', country: 'England' },
  { id: 'championship', ad: 'Championship', apiAd: 'Championship', country: 'England' },
  { id: 'facup', ad: 'FA Cup', apiAd: 'FA Cup', country: 'England' },
  { id: 'eflcup', ad: 'League Cup', apiAd: 'League Cup', country: 'England' },
  { id: 'laliga', ad: 'La Liga', apiAd: 'La Liga', country: 'Spain' },
  { id: 'copadelrey', ad: 'Copa del Rey', apiAd: 'Copa del Rey', country: 'Spain' },
  { id: 'seriea', ad: 'Serie A', apiAd: 'Serie A', country: 'Italy' },
  { id: 'coppaitalia', ad: 'Coppa Italia', apiAd: 'Coppa Italia', country: 'Italy' },
  { id: 'bundesliga', ad: 'Bundesliga', apiAd: 'Bundesliga', country: 'Germany' },
  { id: 'bundesliga2', ad: '2. Bundesliga', apiAd: '2. Bundesliga', country: 'Germany' },
  { id: 'dfbpokal', ad: 'DFB Pokal', apiAd: 'DFB Pokal', country: 'Germany' },
  { id: 'ligue1', ad: 'Ligue 1', apiAd: 'Ligue 1', country: 'France' },
  { id: 'eredivisie', ad: 'Eredivisie', apiAd: 'Eredivisie', country: 'Netherlands' },
  { id: 'primeira', ad: 'Primeira Liga', apiAd: 'Primeira Liga', country: 'Portugal' },
  { id: 'belgium', ad: 'Jupiler Pro League', apiAd: 'Jupiler Pro League', country: 'Belgium' },
  { id: 'scotland', ad: 'Premiership', apiAd: 'Premiership', country: 'Scotland' },
  { id: 'austria', ad: 'Bundesliga (Austria)', apiAd: 'Bundesliga', country: 'Austria' },
  { id: 'greece', ad: 'Super League 1', apiAd: 'Super League 1', country: 'Greece' },
  { id: 'bulgaria', ad: 'First League', apiAd: 'First League', country: 'Bulgaria' }
];

type CustomFilterOption = { id: string; ad: string; apiAd: string; isCustom: boolean };

type BulletinPayload = {
    week_num: number;
    match_index: number;
    category: any;
    match_date: any;
    match_time: any;
    home_team: string;
    away_team: string;
    api_match_id: number | null;
};

export default function AdminRadarPortal() {
  const [now, setNow] = useState<number>(Date.now());
  const [, setClubsCacheTick] = useState<number>(0);

  useEffect(() => {
      const interval = setInterval(() => setNow(Date.now()), 1000);
      const syncCustomLogos = () => {
          refreshCustomClubsCache(true).then(() => setClubsCacheTick((v) => v + 1));
      };
      refreshCustomClubsCache(false).then(() => setClubsCacheTick((v) => v + 1));
      window.addEventListener('etml-custom-clubs-updated', syncCustomLogos);
      return () => {
          clearInterval(interval);
          window.removeEventListener('etml-custom-clubs-updated', syncCustomLogos);
      };
  }, []);

  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [userRole, setUserRole] = useState<'master' | 'skorcum01' | 'skorcum06' | 'skorcum34' | 'skorcumlevent' | null>(null);
  const [usernameInput, setUsernameInput] = useState<string>('');
  const [passwordInput, setPasswordInput] = useState<string>('');

  
  const [activeTab, setActiveTab] = useState<'live' | 'bulletin' | 'players' | 'visitors' | 'siren'>('live');
  const [mergedPlayers, setMergedPlayers] = useState<Record<string, string>>(staticPlayersList);
  

  const [dbPlayersList, setDbPlayersList] = useState<any[]>([]);
  const [officialPlayersMap, setOfficialPlayersMap] = useState<Record<string, any>>({});
  const [summaryPointsMap, setSummaryPointsMap] = useState<Record<string, any>>({});
  const [newPlayerId, setNewPlayerId] = useState<string>('');
  const [newPlayerName, setNewPlayerName] = useState<string>('');
  const [newPlayerPass, setNewPlayerPass] = useState<string>('');
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [resetHistoryOnEdit, setResetHistoryOnEdit] = useState<boolean>(true);
  const [onlyZeroPointFilter, setOnlyZeroPointFilter] = useState<boolean>(false);
  const [playerAdminSearch, setPlayerAdminSearch] = useState<string>('');
  const [isPlayerLoading, setIsPlayerLoading] = useState<boolean>(false);

  const [dynamicLigHavuzu, setDynamicLigHavuzu] = useState<Record<string, string[]>>({});
  const [customLeagueFilters, setCustomLeagueFilters] = useState<CustomFilterOption[]>([]);
  const [isApiFilterOpen, setIsApiFilterOpen] = useState<boolean>(true);

  const [selectedManageLeague, setSelectedManageLeague] = useState<string>('');
  const [newLeagueNameInput, setNewLeagueNameInput] = useState<string>('');
  const [newTeamName, setNewTeamName] = useState<string>('');

  const [isSoundEnabled, setIsSoundEnabled] = useState<boolean>(false);
  const previousScoresRef = useRef<Record<string, number>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [isManualFetching, setIsManualFetching] = useState<boolean>(false);
  
  const [apiLimitRemaining, setApiLimitRemaining] = useState<number | string>('...');
  const [apiTotalLimit, setApiTotalLimit] = useState<number | string>('100');

  const [apiHavuz, setApiHavuz] = useState<any[]>([]);
  const [secilenMaclar, setSecilenMaclar] = useState<any[]>(Array(24).fill(null));
  const [isHavuzLoading, setIsHavuzLoading] = useState<boolean>(false);

  const [currentWeekDates, setCurrentWeekDates] = useState<string[]>([]);
  
  const [havuzBaslangicTarihi, setHavuzBaslangicTarihi] = useState<string>('');
  const [havuzBitisTarihi, setHavuzBitisTarihi] = useState<string>('');
  const [havuzBaslangicSaati, setHavuzBaslangicSaati] = useState<string>('00:00'); 
  const [havuzBitisSaati, setHavuzBitisSaati] = useState<string>('23:59');

  const [seciliLigFiltreleri, setSeciliLigFiltreleri] = useState<string[]>([]);
  const [ozelLigFiltresi, setOzelLigFiltresi] = useState<string>('');

  const [manuelEv, setManuelEv] = useState<string>('');
  const [manuelDep, setManuelDep] = useState<string>('');
  const [manuelLig, setManuelLig] = useState<string>('');
  const [manuelTarih, setManuelTarih] = useState<string>('');
  const [manuelSaat, setManuelSaat] = useState<string>('21:00');

  const [skorcuStatusMap, setSkorcuStatusMap] = useState<Record<string, boolean>>({});
  const [showOnlyToday, setShowOnlyToday] = useState<boolean>(false);

  const [selectedLiveWeek, setSelectedLiveWeek] = useState<number>(0);

  const [liveMatchesDB, setLiveMatchesDB] = useState<any[]>([]);
  const [adminScores, setAdminScores] = useState<Record<number, { home: string, away: string }>>({});
  const [openWinnersMap, setOpenWinnersMap] = useState<{ [key: number]: boolean }>({});
  const [distributedMatches, setDistributedMatches] = useState<{ [key: number]: boolean }>({});
  const [predictionsDB, setPredictionsDB] = useState<Record<string, string[]>>({}); 
  const [liveInfoStateMap, setLiveInfoStateMap] = useState<Record<number, any>>({}); 
  
  const [weeklyDbPoints, setWeeklyDbPoints] = useState<any[]>([]);

  const [bulletinWeek, setBulletinWeek] = useState<number>(0);
  const [mobileFactoryTab, setMobileFactoryTab] = useState<'uydu' | 'manuel' | 'hedef'>('uydu');
  const [isPublishing, setIsPublishing] = useState<boolean>(false);

  const [historicalBonuses, setHistoricalBonuses] = useState<Record<number, { puanLiderleri: string[], skorKrallari: string[] }>>({});
  const [showHistory, setShowHistory] = useState<boolean>(false);

  const getDynamicElapsed = (logInfo: any) => {
     if (!logInfo || logInfo.status !== 'LIVE' || !logInfo.updated_at || !logInfo.elapsed) {
         return logInfo?.elapsed ? `${logInfo.elapsed}'` : 'Canlı';
     }
     const parts = String(logInfo.updated_at).split(':');
     if (parts.length >= 2) {
         const upDate = new Date(now);
         upDate.setHours(parseInt(parts[0], 10), parseInt(parts[1], 10), parseInt(parts[2] || '0', 10), 0);
         let diffMs = now - upDate.getTime();
         if (diffMs < -43200000) diffMs += 86400000; 
         const diffMins = Math.floor(Math.max(0, diffMs) / 60000);
         return `${parseInt(String(logInfo.elapsed), 10) + diffMins}'`;
     }
     return `${logInfo.elapsed}'`;
  };

  const displayedMatches = useMemo(() => {
    const filtered = liveMatchesDB.filter((match: any) => {
        const logInfo = liveInfoStateMap[match.match_index];
        const status = logInfo?.status || 'NOT_STARTED';

        const isFinished = status === 'FINISHED';
        const isLive = status === 'LIVE' || status === 'WAITING_APPROVAL' || status === 'HT';
        const isToday = match.match_date === getCustomTodayDateString(); 

        const matchTimeMs = getMatchTimeMs(match.match_date, match.match_time);
        const isWithinLast5Hours = (now - matchTimeMs) >= 0 && (now - matchTimeMs) <= (5 * 60 * 60 * 1000);

        if (userRole && userRole.startsWith('skorcum')) {
            if (isFinished) return false; 
            if (isLive || isWithinLast5Hours) return true; 
            
            const mDate = parseDateLocal(match.match_date);
            const today = new Date();
            today.setHours(0,0,0,0);
            
            if (mDate < today && !isWithinLast5Hours) return false; 
            return true; 
        }

        if (showOnlyToday) {
            if (isFinished) return false; 
            if (isLive || isWithinLast5Hours) return true;     
            return isToday;                
        }
        return true; 
    });

    return filtered.sort((a: any, b: any) => {
        const statusA = liveInfoStateMap[a.match_index]?.status || 'NOT_STARTED';
        const statusB = liveInfoStateMap[b.match_index]?.status || 'NOT_STARTED';
        
        if (statusA === 'WAITING_APPROVAL' && statusB !== 'WAITING_APPROVAL') return -1;
        if (statusA !== 'WAITING_APPROVAL' && statusB === 'WAITING_APPROVAL') return 1;
        
        return a.match_index - b.match_index; 
    });

  }, [liveMatchesDB, liveInfoStateMap, now, userRole, showOnlyToday]);

  

  useEffect(() => {
    setAdminScores({});
    setLiveMatchesDB([]);
    setLiveInfoStateMap({});
  }, [selectedLiveWeek]);

  useEffect(() => {
      const nextDays = generateNextDays(14); 
      setCurrentWeekDates(nextDays);
      setHavuzBaslangicTarihi(nextDays[0]); 
      setHavuzBitisTarihi(nextDays[0]);     
      setManuelTarih(nextDays[0]);          
  }, []);

  useEffect(() => {
      if (bulletinWeek === 0) return;
      
      const fetchBulletinForWeek = async () => {
          const { data } = await supabase
              .from('matches_bulletin')
              .select('week_num, match_index, category, match_date, match_time, home_team, away_team, api_match_id')
              .eq('week_num', bulletinWeek)
              .order('match_index', { ascending: true });
          
          const newSecilen = Array(24).fill(null);
          
          if (data && data.length > 0) {
              data.forEach((b: any) => {
                  const idx = b.match_index - 1;
                  if (idx >= 0 && idx < 24) {
                      newSecilen[idx] = {
                          fixture_id: b.api_match_id || `temp-${b.match_index}`,
                          home_team: b.home_team,
                          away_team: b.away_team,
                          date: b.match_date,
                          time: b.match_time,
                          category: b.category,
                          league_name: b.category
                      };
                  }
              });
          }
          setSecilenMaclar(newSecilen);
      };
      
      fetchBulletinForWeek();
  }, [bulletinWeek]);

  const toggleLigFiltresi = (id: string) => {
     if (seciliLigFiltreleri.includes(id)) {
         setSeciliLigFiltreleri((prev: string[]) => prev.filter((l: string) => l !== id));
     } else {
         setSeciliLigFiltreleri((prev: string[]) => [...prev, id]);
     }
  };

  const handleOzelLigKaydet = () => {
      if (!ozelLigFiltresi.trim()) {
          alert("Lütfen önce bir ülke veya lig adı yazın!");
          return;
      }
      const newFilter: CustomFilterOption = {
          id: `custom-${Date.now()}`,
          ad: `🎯 ${ozelLigFiltresi.trim().toUpperCase()}`,
          apiAd: ozelLigFiltresi.trim(),
          isCustom: true
      };
      const updated = [...customLeagueFilters, newFilter];
      setCustomLeagueFilters(updated);
      localStorage.setItem('etml_custom_league_filters', JSON.stringify(updated));
      setOzelLigFiltresi('');
  };

  const handleRemoveCustomFilter = (id: string, e: React.MouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      const updated = customLeagueFilters.filter((f: any) => f.id !== id);
      setCustomLeagueFilters(updated);
      localStorage.setItem('etml_custom_league_filters', JSON.stringify(updated));
      setSeciliLigFiltreleri((prev: any) => prev.filter((f: any) => f !== id));
  };

  const checkApiLimit = async () => {
      try {
          const res = await fetch('https://v3.football.api-sports.io/status', {
              headers: {
                  'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
                  'x-rapidapi-host': 'v3.football.api-sports.io'
              }
          });
          const data = await res.json();
          if (data?.response && (data.response.requests || data.response.subscription)) {
              const current = data.response.requests?.current ?? data.response.subscription?.current ?? 0;
              const limit = data.response.requests?.limit_day ?? data.response.subscription?.limit_day ?? 7500;
              setApiTotalLimit(limit);
              setApiLimitRemaining(Math.max(0, limit - current));
          } else {
              setApiLimitRemaining('?');
          }
      } catch (e) {
          console.error("Limit kontrol hatası:", e);
          setApiLimitRemaining('?');
      }
  };

  useEffect(() => {
      if (isAuthenticated && userRole === 'master' && activeTab === 'live') {
          checkApiLimit();
      }
  }, [isAuthenticated, userRole, activeTab]);

  const handleManualApiFetch = async () => {
     setIsManualFetching(true);
     try {
        const todayStr = getCustomTodayDateString(); 
        const bugununBultenMaclari = liveMatchesDB.filter((m: any) => m.match_date === todayStr);

        if (bugununBultenMaclari.length === 0) {
           alert(`⚠️ Bültende BUGÜN (${todayStr}) oynanacak hiçbir maç yok! Kontör harcanmadı.`);
           setIsManualFetching(false);
           return;
        }

        // Başlama saatine henüz ulaşılmamışsa boşuna kontör yakmamak için uyar
        const nowMs = Date.now();
        const startedOrSoonCount = bugununBultenMaclari.filter((m: any) => {
           const logInfo = liveInfoStateMap[m.match_index];
           if (logInfo?.status === 'FINISHED') return false;
           const mMs = getMatchTimeMs(m.match_date, m.match_time);
           return nowMs >= mMs - 5 * 60 * 1000;
        }).length;

        if (startedOrSoonCount === 0) {
           const proceed = window.confirm(
              `⚠️ Bugünün bülteninde henüz başlamış (veya başlamasına 5 dk kalmış) bitmemiş maç görünmüyor!\n\nYine de 1 API kontörü harcayarak çekmek istiyor musunuz?`
           );
           if (!proceed) {
              setIsManualFetching(false);
              return;
           }
        }

        let formattedDate = todayStr;
        if (formattedDate.includes('.')) {
            const parts = formattedDate.split('.');
            formattedDate = `${parts[2]}-${parts[1]}-${parts[0]}`; 
        }

        const res = await fetch(`https://v3.football.api-sports.io/fixtures?date=${formattedDate}`, {
           headers: {
              'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
              'x-rapidapi-host': 'v3.football.api-sports.io'
           }
        });

        // Ekstra /status isteği atmadan doğrudan yanıt başlığından kalan kotayı güncelle
        const hdrRem = res.headers.get('x-ratelimit-requests-remaining');
        const hdrLim = res.headers.get('x-ratelimit-requests-limit');
        if (hdrLim) setApiTotalLimit(hdrLim);
        if (hdrRem !== null) setApiLimitRemaining(hdrRem);

        const data = await res.json();
        
        if (data.errors && Object.keys(data.errors).length > 0) {
           if (String(JSON.stringify(data.errors)).toLowerCase().includes('limit')) {
              setApiLimitRemaining(0);
           }
           alert("❌ API HATASI: " + JSON.stringify(data.errors));
           setIsManualFetching(false);
           return;
        }

        if (!data.response || data.response.length === 0) {
           alert(`⚠️ Uydu bugün için boş yanıt verdi. Maç verisine ulaşılamadı.`);
           setIsManualFetching(false);
           return;
        }

        const allFixtures = data.response;
        const nowTime = new Date();
        const timeString = `${String(nowTime.getHours()).padStart(2, '0')}:${String(nowTime.getMinutes()).padStart(2, '0')}:${String(nowTime.getSeconds()).padStart(2, '0')}`;

        const idsToFetch = bugununBultenMaclari.map((m: any) => getUniqueMatchId(selectedLiveWeek, m.match_index));
        const { data: latestLiveDb } = await supabase.from('live_matches').select('id, status').in('id', idsToFetch);
        const dbStatusMap: Record<string, string> = {};
        if (latestLiveDb) {
            latestLiveDb.forEach((l: any) => { dbStatusMap[l.id] = l.status; });
        }

        const updates = [];
        const bulletinUpdates = [];

        for (const bultenMaci of bugununBultenMaclari) {
            const uniqueId = getUniqueMatchId(selectedLiveWeek, bultenMaci.match_index);
            
            const isAlreadyFinished = dbStatusMap[uniqueId] === 'FINISHED';
            if (isAlreadyFinished) {
                continue; 
            }

            let fixtureId = bultenMaci.api_match_id;
            let fix = null;
            
            if (fixtureId && !String(fixtureId).startsWith('manuel-')) {
                fix = allFixtures.find((f: any) => f.fixture.id == fixtureId);
            } else {
                const normApiCompare = (s: string) =>
                    String(s || '')
                        .trim()
                        .toLocaleUpperCase('tr-TR')
                        .replace(/İ/g, 'I')
                        .replace(/Ş/g, 'S')
                        .replace(/Ğ/g, 'G')
                        .replace(/Ü/g, 'U')
                        .replace(/Ö/g, 'O')
                        .replace(/Ç/g, 'C')
                        .replace(/[^A-Z0-9]/g, '');

                const hName = normApiCompare(bultenMaci.home_team);
                const aName = normApiCompare(bultenMaci.away_team);

                fix = allFixtures.find((f: any) => {
                    const apiHome = normApiCompare(f.teams.home.name);
                    const apiAway = normApiCompare(f.teams.away.name);
                    return (
                        (apiHome === hName || apiHome.includes(hName) || hName.includes(apiHome)) &&
                        (apiAway === aName || apiAway.includes(aName) || aName.includes(apiAway))
                    );
                });

                if (fix) {
                    fixtureId = fix.fixture.id;
                    bulletinUpdates.push({
                        week_num: selectedLiveWeek,
                        match_index: bultenMaci.match_index,
                        api_match_id: fixtureId
                    });
                }
            }

            if (fix) {
                let homeScore = fix.goals.home !== null ? String(fix.goals.home) : '-';
                let awayScore = fix.goals.away !== null ? String(fix.goals.away) : '-';
                let status = fix.fixture.status.short; 
                
                if (['1H', '2H', 'ET', 'P', 'LIVE'].includes(status)) status = 'LIVE';
                else if (status === 'HT') status = 'HT';
                else if (['FT', 'AET', 'PEN', 'FINISHED'].includes(status)) status = 'WAITING_APPROVAL';

                updates.push({
                   id: uniqueId,
                   api_match_id: fixtureId,
                   home_score: homeScore,
                   away_score: awayScore,
                   status: status,
                   updated_by: 'MASTER_RADAR',
                   updated_at: timeString,
                   events: JSON.stringify(
                     (fix.events || []).map((ev: any) => ({
                       type: ev.type,
                       detail: ev.detail,
                       time: { elapsed: ev.time?.elapsed },
                       team: { id: ev.team?.id, name: ev.team?.name },
                       player: { name: ev.player?.name },
                       assist: ev.assist?.name ? { name: ev.assist.name } : undefined
                     }))
                   ),
                   elapsed: fix.fixture.status.elapsed
                });
            }
        }

        if (bulletinUpdates.length > 0) {
           for(const bu of bulletinUpdates) {
              await supabase.from('matches_bulletin').update({ api_match_id: bu.api_match_id }).eq('week_num', bu.week_num).eq('match_index', bu.match_index);
              await supabase.from('live_matches').update({ api_match_id: bu.api_match_id }).eq('id', getUniqueMatchId(bu.week_num, bu.match_index));
           }
        }

        if (updates.length > 0) {
            const { error } = await supabase.from('live_matches').upsert(updates, { onConflict: 'id' });
            if (error) {
                alert("❌ Supabase güncellenirken hata: " + error.message);
            } else {
                alert(`✅ Ultra Radar Başarılı! Ekranda BUGÜN oynanan ve ARŞİVLENMEMİŞ ${updates.length} maçın verisi güncellendi.`);
                if (hdrRem === null) {
                   setTimeout(() => { checkApiLimit(); }, 1200);
                }
            }
        } else {
            alert("⚠️ Veriler çekildi ancak bugünün maçları için güncellenecek BİTMEMİŞ maç bulunamadı.");
        }

     } catch (e) {
        console.log("Radar hatası:", e);
        alert("❌ Uydu bağlantı hatası!");
     } finally {
        setIsManualFetching(false);
     }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
       audioRef.current = new Audio('/sounds/goal.mp3');
       audioRef.current.load(); 
    }
  }, []);

  const handleSoundToggle = () => {
     const newState = !isSoundEnabled;
     setIsSoundEnabled(newState);
     if (newState && audioRef.current) {
         audioRef.current.muted = true;
         audioRef.current.play().then(() => {
             audioRef.current!.pause();
             audioRef.current!.currentTime = 0;
             audioRef.current!.muted = false; 
         }).catch((e: any) => console.log("Ses kilidi açılamadı:", e));
     }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
       const auth = sessionStorage.getItem('admin_auth');
       const role = sessionStorage.getItem('admin_role') as any;
       if (auth === 'true' && role) {
          setIsAuthenticated(true);
          setUserRole(role);
          if (role.startsWith('skorcum')) setShowOnlyToday(true);
       }

       const savedCustomFilters = localStorage.getItem('etml_custom_league_filters');
       if (savedCustomFilters) {
           setCustomLeagueFilters(JSON.parse(savedCustomFilters));
       }

       // TÜM FOTMOB KULÜP VE MİLLİ TAKIM HAVUZUNU MANUEL MODÜLÜNE İŞLE
       try {
           const savedRaw = localStorage.getItem('etml_fotmob_lig_havuzu');
           const savedParsed: Record<string, string[]> = savedRaw ? JSON.parse(savedRaw) : {};
           const delLeagues = new Set<string>(
               JSON.parse(localStorage.getItem('etml_fotmob_deleted_leagues') || '[]')
           );
           const delTeams = new Set<string>(
               JSON.parse(localStorage.getItem('etml_fotmob_deleted_teams') || '[]')
           );

           const mergedMap: Record<string, Set<string>> = {};

           Object.keys(FOTMOB_MASTER_HAVUZU).forEach((cat) => {
               if (delLeagues.has(cat)) return;
               mergedMap[cat] = new Set<string>();
               (FOTMOB_MASTER_HAVUZU[cat] || []).forEach((t) => {
                   if (t && !delTeams.has(`${cat}::${t}`)) mergedMap[cat].add(t);
               });
           });

           Object.keys(savedParsed).forEach((rawCat) => {
               const cat = toOfficialApiLeagueName(rawCat);
               if (delLeagues.has(cat)) return;
               if (!mergedMap[cat]) mergedMap[cat] = new Set<string>();
               (savedParsed[rawCat] || []).forEach((t) => {
                   if (t && !delTeams.has(`${cat}::${t}`)) mergedMap[cat].add(t);
               });
           });

           const finalPool: Record<string, string[]> = {};
           Object.keys(mergedMap).forEach((cat) => {
               finalPool[cat] = Array.from(mergedMap[cat]).sort((a, b) => a.localeCompare(b, 'tr'));
           });

           setDynamicLigHavuzu(finalPool);
           localStorage.setItem('etml_fotmob_lig_havuzu', JSON.stringify(finalPool));

           // Arma Fabrikasındaki özel kulüpleri de Türkiye Kupası / Özel Kulüpler havuzuna otomatik dahil et
           supabase
               .from('etml_custom_clubs')
               .select('club_name')
               .then(({ data }) => {
                   if (!data || data.length === 0) return;
                   setDynamicLigHavuzu((prev) => {
                       const copy = { ...prev };
                       const customSet = new Set<string>(copy['Özel Kulüpler (FotMob)'] || []);
                       data.forEach((r: any) => {
                           const cn = String(r.club_name || '').trim();
                           if (cn) customSet.add(cn);
                       });
                       copy['Özel Kulüpler (FotMob)'] = Array.from(customSet).sort((a, b) =>
                           a.localeCompare(b, 'tr')
                       );
                       return copy;
                   });
               });
       } catch {}
    }
  }, []);

  const [isFotmobPoolManagerOpen, setIsFotmobPoolManagerOpen] = useState<boolean>(false);
  const [manuelTargetSlot, setManuelTargetSlot] = useState<number>(0);
  const [manuelTeamSearch, setManuelTeamSearch] = useState<string>('');
  const [manuelSearchAllPool, setManuelSearchAllPool] = useState<boolean>(false);
  const [manuelQuickAutoAssign, setManuelQuickAutoAssign] = useState<boolean>(false);

  const updateLigHavuzu = (newHavuz: Record<string, string[]>) => {
    setDynamicLigHavuzu(newHavuz);
    localStorage.setItem('etml_fotmob_lig_havuzu', JSON.stringify(newHavuz));
  };

  const fetchSkorcuStatus = async () => {
     try {
       const { data } = await supabase.from('skorcu_auth').select('username, is_active');
       if (data) {
          const newMap: Record<string, boolean> = {};
          data.forEach((row: any) => { newMap[row.username] = row.is_active; });
          setSkorcuStatusMap((prev: any) => ({...prev, ...newMap}));
       }
     } catch (e) {}
  };

  useEffect(() => {
    if (isAuthenticated && userRole === 'master') {
       fetchSkorcuStatus();
    }
  }, [isAuthenticated, userRole]);

  const fetchAllSystemPlayers = async () => {
    const [pRes, offRes, sumRes] = await Promise.all([
      supabase.from('players').select('id, username, name, password').order('name'),
      supabase.from('etml_official_players').select('user_id, full_name, is_active, favorite_team'),
      supabase
        .from('etml_standings_summary')
        .select('user_id, oyuncu_adi, master_puan, tam_isabet')
    ]);

    const pRows = pRes.data || [];
    setDbPlayersList(pRows);

    const offMap: Record<string, any> = {};
    const disabledSet = new Set<string>();
    (offRes.data || []).forEach((op: any) => {
      const uid = String(op.user_id || '').trim();
      if (!uid) return;
      offMap[uid] = op;
      if (op.is_active === false) disabledSet.add(uid);
    });
    setOfficialPlayersMap(offMap);

    const sMap: Record<string, any> = {};
    (sumRes.data || []).forEach((sr: any) => {
      const uid = String(sr.user_id || '').trim();
      if (uid) sMap[uid] = sr;
    });
    setSummaryPointsMap(sMap);

    const newMergedMap: Record<string, string> = {};
    Object.keys(staticPlayersList).forEach((uid) => {
      if (!disabledSet.has(uid)) newMergedMap[uid] = staticPlayersList[uid];
    });
    Object.keys(offMap).forEach((uid) => {
      if (!disabledSet.has(uid) && offMap[uid]?.full_name) {
        newMergedMap[uid] = offMap[uid].full_name;
      }
    });
    pRows.forEach((p: any) => {
      const uid = String(p.username || '').trim();
      if (uid && !disabledSet.has(uid)) {
        newMergedMap[uid] = p.name;
      }
    });
    setMergedPlayers(newMergedMap);
  };

  useEffect(() => {
    if (isAuthenticated) {
        fetchAllSystemPlayers();
        const fetchAvailableWeeks = async () => {
            const { data } = await supabase.from('matches_bulletin').select('week_num, match_date').gte('week_num', 40);
            if (data) {
                const todayDate = new Date();
                todayDate.setHours(0,0,0,0);

                const weeksSet = new Set<number>(data.map((d: any) => d.week_num));
                const weeks = Array.from(weeksSet).filter((w: any) => w >= 1).sort((a: any, b: any) => a-b);
                
                let targetWeek = 1;
                const upcomingMatches = data.filter((d: any) => parseDateLocal(d.match_date) >= todayDate).sort((a: any, b: any) => parseDateLocal(a.match_date).getTime() - parseDateLocal(b.match_date).getTime());
                
                if (upcomingMatches.length > 0) {
                    targetWeek = upcomingMatches[0].week_num;
                } else if (weeks.length > 0) {
                    targetWeek = Math.max(...weeks);
                }
                
                if (selectedLiveWeek === 0) setSelectedLiveWeek(targetWeek);
                if (bulletinWeek === 0) setBulletinWeek(targetWeek);
            }
        };
        fetchAvailableWeeks();
    }
  }, [isAuthenticated]);

  const fetchBonusHistory = async () => {
     try {
         const { data } = await supabase
             .from('etml_official_weeks')
             .select('week_num, puan_lideri_ids, skor_krali_ids')
             .eq('is_completed', true)
             .order('week_num', { ascending: false });
         
         if (data) {
             const grouped: Record<number, { puanLiderleri: string[], skorKrallari: string[] }> = {};
             data.forEach((row: any) => {
                 grouped[row.week_num] = {
                     puanLiderleri: (row.puan_lideri_ids || []).map((uid: string) => mergedPlayers[uid] || uid),
                     skorKrallari: (row.skor_krali_ids || []).map((uid: string) => mergedPlayers[uid] || uid)
                 };
             });
             setHistoricalBonuses(grouped);
         }
     } catch (e) {
         console.log("Geçmiş bonuslar çekilemedi", e);
     }
  };

  useEffect(() => {
    if (!isAuthenticated || selectedLiveWeek === 0) return;

    const fetchLiveAdminData = async () => {
      if (userRole && userRole.startsWith('skorcum')) {
         try {
           const { data } = await supabase.from('skorcu_auth').select('is_active').eq('username', userRole).single();
           if (data && data.is_active === false) {
              handleLogout();
              return;
           }
         } catch(e) {}
      }

      fetchBonusHistory();

      const { data: bultenData } = await supabase
        .from('matches_bulletin')
        .select('week_num, match_index, category, match_date, match_time, home_team, away_team, api_match_id')
        .eq('week_num', selectedLiveWeek)
        .order('match_index', { ascending: true });

      let currentBulten = bultenData || [];
      setLiveMatchesDB(currentBulten);

      const idsToFetch = currentBulten.map((m: any) => getUniqueMatchId(selectedLiveWeek, m.match_index));
      let liveData: any[] = [];
      if (idsToFetch.length > 0) {
         const { data } = await supabase
           .from('live_matches')
           .select('id, api_match_id, home_score, away_score, status, updated_by, updated_at, elapsed')
           .in('id', idsToFetch);
         if (data) liveData = data;
      }
      
      const { data: dbPointsData } = await supabase.from('etml_official_matches').select('match_index, winner_ids, points_awarded').eq('week_num', selectedLiveWeek).eq('status', 'FINISHED');
      setWeeklyDbPoints(dbPointsData || []);

      let allPredictions: any[] = [];
      let fetchMore = true;
      let from = 0;
      const step = 1000;

      while (fetchMore) {
        const { data: pDataChunk, error } = await supabase
          .from('player_predictions')
          .select('user_id, match_index, predicted_score')
          .eq('week_num', selectedLiveWeek)
          .order('user_id', { ascending: true })
          .order('match_index', { ascending: true })
          .range(from, from + step - 1);

        if (error) break;

        if (pDataChunk && pDataChunk.length > 0) {
           allPredictions = [...allPredictions, ...pDataChunk];
           if (pDataChunk.length < step) fetchMore = false; 
           else from += step; 
        } else {
           fetchMore = false; 
        }
      }

      const initialScores: Record<number, { home: string, away: string }> = {};
      const lockedMatches: Record<number, boolean> = {};
      const infoMap: Record<number, any> = {}; 
      let goalHappened = false;

      currentBulten.forEach((m: any) => {
         const uniqueId = getUniqueMatchId(selectedLiveWeek, m.match_index);
         const liveInfo = liveData.find((l: any) => l.id === uniqueId);

         if (liveInfo) {
           initialScores[m.match_index] = { home: liveInfo.home_score, away: liveInfo.away_score };
           infoMap[m.match_index] = liveInfo; 

           if (liveInfo.status === 'FINISHED') {
              lockedMatches[m.match_index] = true;
           }

           if (liveInfo.home_score !== '-' && liveInfo.away_score !== '-') {
             const newTotal = parseInt(liveInfo.home_score) + parseInt(liveInfo.away_score);
             const prevTotal = previousScoresRef.current[uniqueId];
             if (prevTotal !== undefined && newTotal > prevTotal) goalHappened = true;
             previousScoresRef.current[uniqueId] = newTotal;
           }
         } else {
           initialScores[m.match_index] = { home: "-", away: "-" };
         }
      });

      setAdminScores(initialScores);
      setDistributedMatches(lockedMatches);
      setLiveInfoStateMap(infoMap);

      if (goalHappened && isSoundEnabled && audioRef.current) {
         audioRef.current.currentTime = 0; 
         audioRef.current.play().catch((e: any) => console.log("Ses çalınamadı:", e));
      }

      if (allPredictions.length > 0) {
         const pMap: Record<string, string[]> = {};
         allPredictions.forEach((row: any) => {
            const rowUserId = String(row.user_id);
            if(!pMap[rowUserId]) pMap[rowUserId] = Array(24).fill('-');
            pMap[rowUserId][row.match_index - 1] = row.predicted_score;
         });
         setPredictionsDB(pMap);
      }
    };

    if (activeTab === 'live') {
        fetchLiveAdminData();
        const channel = supabase.channel('public:live_matches')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'live_matches' }, (payload: any) => {
                const row = payload.new;
                if (!row || row.id === undefined) return;
                const weekPrefix = selectedLiveWeek * 100;
                const numId = Number(row.id);
                const mIdx = numId - weekPrefix;
                if (mIdx >= 1 && mIdx <= 24) {
                    setLiveInfoStateMap((prev) => ({ ...prev, [mIdx]: row }));
                    setAdminScores((prev) => ({
                        ...prev,
                        [mIdx]: { home: row.home_score ?? '-', away: row.away_score ?? '-' }
                    }));
                    setDistributedMatches((prev) => ({
                        ...prev,
                        [mIdx]: row.status === 'FINISHED'
                    }));
                }
            })
            .subscribe();

        return () => { supabase.removeChannel(channel); };
    }
  }, [activeTab, selectedLiveWeek, isAuthenticated, userRole]);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    
    const cleanUsername = usernameInput.toLowerCase().trim();
    const cleanPassword = passwordInput.trim();

    if (cleanUsername === 'mankoman' && cleanPassword === '24351324Yurt.') {
       setIsAuthenticated(true);
       setUserRole('master');
       sessionStorage.setItem('admin_auth', 'true');
       sessionStorage.setItem('admin_role', 'master');
       localStorage.setItem('etml_master_commander', 'mankoman');
       window.dispatchEvent(new CustomEvent('etml-identity-updated'));
       setShowOnlyToday(false);
       return;
    } 

    const validSkorcular: Record<string, string> = {
       'skorcum01': '150101',
       'skorcum06': '191006',
       'skorcum34': '343434',
       'skorcumlevent': '190706'
    };

    if (validSkorcular[cleanUsername]) {
       if (cleanPassword === validSkorcular[cleanUsername]) {
          try {
             const { data } = await supabase.from('skorcu_auth').select('is_active').eq('username', cleanUsername).single();
             if (data && data.is_active === false) {
                 alert("❌ YETKİLERİNİZ DONDURULDU!\nSistemden uzaklaştırıldınız. Lütfen Genelkurmay ile iletişime geçin.");
                 return;
             }
          } catch(err) {}

          setIsAuthenticated(true);
          setUserRole(cleanUsername as any);
          sessionStorage.setItem('admin_auth', 'true');
          sessionStorage.setItem('admin_role', cleanUsername);
          setActiveTab('live');
          setShowOnlyToday(true);
          return;
       }
    }

    alert("❌ Erişim Reddedildi! Hatalı Kullanıcı Adı veya Şifre.");
    setPasswordInput('');
  };

  const handleLogout = () => {
    sessionStorage.removeItem('admin_auth');
    sessionStorage.removeItem('admin_role');
    localStorage.removeItem('etml_master_commander');
    window.dispatchEvent(new CustomEvent('etml-identity-updated'));
    setIsAuthenticated(false);
    setUserRole(null);
    setUsernameInput('');
    setPasswordInput('');
  };

  const toggleSkorcuAccess = async (skorcuName: string, currentStatus: boolean) => {
     const newStatus = !currentStatus;
     setSkorcuStatusMap((prev: any) => ({...prev, [skorcuName]: newStatus}));
     try {
        await supabase.from('skorcu_auth').upsert({ username: skorcuName, is_active: newStatus }, { onConflict: 'username' });
     } catch (e) {}
  };

  const weeklyStats = useMemo(() => {
     const stats: Record<string, { points: number, exactScores: number }> = {};
     Object.keys(mergedPlayers).forEach((uid: string) => {
         stats[uid] = { points: 0, exactScores: 0 };
     });

     weeklyDbPoints.forEach((row: any) => {
         (row.winner_ids || []).forEach((uid: string) => {
             if (stats[uid]) {
                 stats[uid].points += Number(row.points_awarded || 0);
                 stats[uid].exactScores += 1;
             }
         });
     });

     liveMatchesDB.forEach((match: any) => {
         const isLocked = distributedMatches[match.match_index];
         if (isLocked) return; 

         const hScore = adminScores[match.match_index]?.home || "-";
         const aScore = adminScores[match.match_index]?.away || "-";

         if (hScore !== "-" && aScore !== "-") {
             const targetScore = `${hScore}-${aScore}`;
             const predsSource: any = predictionsDB;

             const winners = Object.keys(predsSource).filter((uid: string) => {
                 const targetIndex = match.match_index - 1;
                 return predsSource[uid] && predsSource[uid][targetIndex] === targetScore;
             });

             const wCount = winners.length;
             let pts = 0;
             if (wCount === 1) pts = 12;
             else if (wCount === 2) pts = 6;
             else if (wCount === 3) pts = 5;
             else if (wCount === 4) pts = 4;
             else if (wCount === 5) pts = 3;
             else if (wCount === 6) pts = 2;
             else if (wCount >= 7) pts = 1;

             winners.forEach((uid: string) => {
                 if (stats[uid]) {
                     stats[uid].points += pts;
                     stats[uid].exactScores += 1;
                 }
             });
         }
     });

     let maxPts = 0;
     let maxScores = 0;
     Object.values(stats).forEach((s: any) => {
         if (s.points > maxPts) maxPts = s.points;
         if (s.exactScores > maxScores) maxScores = s.exactScores;
     });

     let pLeadersArray: string[] = [];
     let sLeadersArray: string[] = [];

     if (maxPts > 0) {
         pLeadersArray = Object.keys(stats).filter((uid: string) => stats[uid].points === maxPts);
     }
     if (maxScores > 0) {
         sLeadersArray = Object.keys(stats).filter((uid: string) => stats[uid].exactScores === maxScores);
     }

     return { stats, maxPts, maxScores, pLeadersArray, sLeadersArray };
  }, [adminScores, predictionsDB, liveMatchesDB, mergedPlayers, selectedLiveWeek, weeklyDbPoints, distributedMatches]);

  const handleDistributeBonuses = async () => {
     if (selectedLiveWeek <= 40) {
         alert(`🔒 1-40. Haftalar Resmi Kasada mühürlüdür, değiştirilemez!`);
         return;
     }
     try {
         const { error } = await supabase.rpc('sync_etml_weeks', {
             p_from_week: selectedLiveWeek,
             p_to_week: selectedLiveWeek,
             p_force: true
         });
         if (error) throw error;
         await fetchBonusHistory();
         alert(`✅ ${selectedLiveWeek}. Hafta liderleri ve +3 Bonus puanları Resmi Kasaya işlendi!`);
     } catch (e: any) {
         alert("❌ HATA: " + e.message);
     }
  };

  const handleAction = async (action: string, matchId: number, matchData: any, currentWinners: string[], displayPoints: number) => {
    const homeScore = adminScores[matchId]?.home || "-";
    const awayScore = adminScores[matchId]?.away || "-";
    const uniqueId = getUniqueMatchId(selectedLiveWeek, matchId);

    const nowTime = new Date();
    const timeString = `${String(nowTime.getHours()).padStart(2, '0')}:${String(nowTime.getMinutes()).padStart(2, '0')}:${String(nowTime.getSeconds()).padStart(2, '0')}`;

    if (selectedLiveWeek <= 40) {
      alert("🔒 1-40. Haftalar Resmi Kasada kilitlidir; geçmiş haftalarda değişiklik yapılamaz!");
      return;
    }

    if (action === 'Skoru Güncelle') {
      if (isSoundEnabled && audioRef.current) {
         audioRef.current.currentTime = 0;
         audioRef.current.play().catch((e: any) => console.log("Ses çalınamadı:", e));
      }

      const { error: liveError } = await supabase.from('live_matches').upsert({ 
         id: uniqueId, home_score: homeScore, away_score: awayScore, status: 'LIVE',
         updated_by: userRole, updated_at: timeString 
      }, { onConflict: 'id' });
      
      if (liveError) alert("Canlı skor tablosu güncellenirken hata: " + liveError.message);
      else alert(`✅ ${matchId}. Maçın skoru canlı ekrana yansıtıldı!`);
      return;
    }

    if (action === 'Maçı Onayla (Puan Dağıt)') {
      if (homeScore === "-" || awayScore === "-") {
        alert("Lütfen önce takımların skorunu girin!");
        return;
      }

      if (!window.confirm(`${matchId}. Maç (${matchData.home_team} ${homeScore}-${awayScore} ${matchData.away_team}) bitirilip Resmi Kasaya işlenecek. Onaylıyor musunuz?`)) return;

      try {
        const { error: liveErr } = await supabase.from('live_matches').upsert({ 
           id: uniqueId, home_score: homeScore, away_score: awayScore, status: 'FINISHED',
           updated_by: userRole, updated_at: timeString 
        }, { onConflict: 'id' });
        if (liveErr) throw liveErr;

        await supabase.rpc('sync_etml_weeks', {
           p_from_week: selectedLiveWeek,
           p_to_week: selectedLiveWeek,
           p_force: false
        });

        setDistributedMatches((prev: any) => ({ ...prev, [matchId]: true }));
        alert(`✅ ${matchId}. MAÇ ONAYLANDI! Puanlar (${currentWinners.length} bilen, kişi başı ${displayPoints} P) otonom kasaya anında işlendi.`);
      } catch (error: any) {
        alert("❌ BEKLENMEYEN HATA: " + error.message);
      }
      return;
    }

    if (action === 'Geri Al' || action === 'Resetle') {
      const isLocked = distributedMatches[matchId];
      if (isLocked) {
        if (!window.confirm(`DİKKAT: Bu maçın onayı kaldırılacak ve Resmi Kasadaki puanları otomatik geri çekilecek. Emin misin?`)) return;
      }

      try {
        const { error: resetErr } = await supabase.from('live_matches').upsert({ 
           id: uniqueId, home_score: '-', away_score: '-', status: 'NOT_STARTED',
           updated_by: userRole, updated_at: timeString 
        }, { onConflict: 'id' });
        if (resetErr) throw resetErr;

        await supabase.rpc('sync_etml_weeks', {
           p_from_week: selectedLiveWeek,
           p_to_week: selectedLiveWeek,
           p_force: false
        });

        setAdminScores((prev: any) => ({ ...prev, [matchId]: { home: "-", away: "-" } }));
        setOpenWinnersMap((prev: any) => ({ ...prev, [matchId]: false }));
        setDistributedMatches((prev: any) => ({ ...prev, [matchId]: false }));
        alert(isLocked ? "✅ Maç geri alındı ve puanlar Resmi Kasadan otomatik düşüldü." : "✅ Skor sıfırlandı.");
      } catch (error: any) {
        alert("❌ HATA: " + error.message);
      }
    }
  };

  const fetchHaftalikHavuz = async () => {
    setIsHavuzLoading(true);
    let havuzTemp: any[] = [];
    try {
        const startIndex = currentWeekDates.indexOf(havuzBaslangicTarihi);
        const endIndex = currentWeekDates.indexOf(havuzBitisTarihi);
        
        let datesToFetch = currentWeekDates.slice(0, 1);
        if (startIndex !== -1 && endIndex !== -1 && startIndex <= endIndex) {
            datesToFetch = currentWeekDates.slice(startIndex, endIndex + 1);
        } else if (startIndex !== -1 && endIndex !== -1 && startIndex > endIndex) {
            alert("❌ HATA: Bitiş tarihi, başlangıç tarihinden önce olamaz komutanım!");
            setIsHavuzLoading(false);
            return;
        }
        if (datesToFetch.length > 3) {
            const ok = window.confirm(`⚠️ Seçtiğiniz tarih aralığı ${datesToFetch.length} gün (${datesToFetch.length} API kontörü harcar). Devam edilsin mi?`);
            if (!ok) {
                setIsHavuzLoading(false);
                return;
            }
        }

        for (const dateStr of datesToFetch) {
            let formattedDate = dateStr;
            if (formattedDate.includes('.')) {
                const parts = formattedDate.split('.');
                formattedDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
            }
            const res = await fetch(`https://v3.football.api-sports.io/fixtures?date=${formattedDate}`, {
                headers: {
                    'x-apisports-key': '933e5ccc09194d0db30171e2bca20ca9',
                    'x-rapidapi-host': 'v3.football.api-sports.io'
                }
            });
            const data = await res.json();
            
            if (data.errors && Object.keys(data.errors).length > 0) {
                alert("❌ API UYARISI: " + JSON.stringify(data.errors) + "\n\n(Günlük 100 limitiniz bitmiş olabilir!)");
                setIsHavuzLoading(false);
                return;
            }

            if (data.response && data.response.length > 0) {
                const mapped = data.response.map((fix: any) => {
                    const d = new Date(fix.fixture.date);
                    return {
                        fixture_id: fix.fixture.id,
                        home_team: fix.teams.home.name,
                        away_team: fix.teams.away.name,
                        date: dateStr,
                        time: d.toLocaleTimeString('tr-TR', {hour: '2-digit', minute:'2-digit'}),
                        league_name: fix.league.name,
                        country: fix.league.country,
                        category: fix.league.name
                    };
                });
                havuzTemp = [...havuzTemp, ...mapped];
            }
        }
        
        havuzTemp = havuzTemp.filter((mac: any) => {
            return mac.time >= havuzBaslangicSaati && mac.time <= havuzBitisSaati;
        });

        if (seciliLigFiltreleri.length > 0 || ozelLigFiltresi.trim() !== '') {
            havuzTemp = havuzTemp.filter((mac: any) => {
                const matchLeague = (mac.league_name || '').toLowerCase();
                const matchCountry = (mac.country || '').toLowerCase();
                
                let matchesPopuler = false;
                
                if (seciliLigFiltreleri.length > 0) {
                    matchesPopuler = seciliLigFiltreleri.some((filterId: string) => {
                        const popObj = POPULER_LIG_SECENEKLERI.find((f: any) => f.id === filterId);
                        if (popObj) {
                            const isLeagueMatch = matchLeague === popObj.apiAd.toLowerCase();
                            const isCountryMatch = popObj.country === 'World' ? true : matchCountry === popObj.country.toLowerCase();
                            return isLeagueMatch && isCountryMatch;
                        }
                        
                        const customObj = customLeagueFilters.find((f: any) => f.id === filterId);
                        if (customObj) {
                            const searchTerm = customObj.apiAd.toLowerCase();
                            return matchLeague.includes(searchTerm) || matchCountry.includes(searchTerm);
                        }
                        
                        return false;
                    });
                }
                
                let matchesOzel = false;
                if (ozelLigFiltresi.trim() !== '') {
                    const searchOzel = ozelLigFiltresi.toLowerCase().trim();
                    matchesOzel = matchLeague.includes(searchOzel) || matchCountry.includes(searchOzel);
                }
                
                return matchesPopuler || matchesOzel;
            });
        }

        havuzTemp.sort((a: any, b: any) => {
            if (a.date !== b.date) {
                const dA = parseDateLocal(a.date).getTime();
                const dB = parseDateLocal(b.date).getTime();
                return dA - dB;
            }
            return a.time.localeCompare(b.time);
        });

        setApiHavuz(havuzTemp);
        
        if(havuzTemp.length > 0) {
           alert(`✅ Mükemmel Daraltma! Okyanustan tam isabet ${havuzTemp.length} adet maç çekildi.`);
           setIsApiFilterOpen(false); 
        }
        else alert("⚠️ Belirttiğin tarih, saat ve lig kalkanından hiçbir maç geçemedi. Başka ligler seçebilirsin.");
    } catch (error: any) {
        console.error(error);
        alert("API Hatası: " + error.message);
    } finally {
        setIsHavuzLoading(false);
    }
  };

  const toggleHavuzMac = (mac: any) => {
    const newSecilen = [...secilenMaclar];
    const existingIndex = newSecilen.findIndex((m: any) => m && m.fixture_id === mac.fixture_id);
    
    if (existingIndex !== -1) {
        newSecilen[existingIndex] = null;
        setSecilenMaclar(newSecilen);
    } else {
        const emptyIndex = newSecilen.findIndex((m: any) => m === null);
        if (emptyIndex !== -1) {
            newSecilen[emptyIndex] = { ...mac };
            setSecilenMaclar(newSecilen);
        } else {
            alert("⚠️ Başkomutanım, 24 maçlık kapasite doldu! Önce listeden bir maçı çıkararak yer açın.");
        }
    }
  };

  const bulteniPatlat = async () => {
    const selectedCount = secilenMaclar.filter((m: any) => m !== null).length;

    if (selectedCount !== 24) {
      if(!window.confirm(`Bülten henüz 24 maça ulaşmadı! Şu an sadece ${selectedCount} maç var. Boş slotlar silinerek MÜHÜRLEMEK istiyor musun?`)) return;
    }

    setIsPublishing(true);
    try {
      const payload: BulletinPayload[] = secilenMaclar.filter((m: any) => m !== null).map((m: any, idx: number) => {
         const rawCat = String(m.category || m.league_name || '').trim();
         const finalCat = rawCat ? toOfficialApiLeagueName(rawCat, m.country) : 'Süper Lig';

         // Uydu veya API Havuzundan gelen orijinal API ismine KESİNLİKLE dokunma!
         return {
             week_num: bulletinWeek, 
             match_index: idx + 1, 
             category: finalCat, 
             match_date: m.date, 
             match_time: m.time,
             home_team: String(m.home_team).trim(), 
             away_team: String(m.away_team).trim(),
             api_match_id: m.fixture_id && !String(m.fixture_id).startsWith('temp-') && !String(m.fixture_id).startsWith('manuel-') ? parseInt(String(m.fixture_id)) : null 
         };
      });

      const { error } = await supabase.from('matches_bulletin').upsert(payload, { onConflict: 'week_num,match_index' });
      if (error) throw error;
      
      const liveMatchesPayload = secilenMaclar
         .filter((m: any) => m !== null && m.fixture_id && !String(m.fixture_id).startsWith('temp-') && !String(m.fixture_id).startsWith('manuel-'))
         .map((m: any, idx: number) => ({
             id: getUniqueMatchId(bulletinWeek, idx + 1), 
             api_match_id: parseInt(String(m.fixture_id)) 
         }));

      if (liveMatchesPayload.length > 0) {
          await supabase.from('live_matches').upsert(liveMatchesPayload, { onConflict: 'id' });
      }
      await supabase.rpc('sync_etml_weeks', { p_from_week: bulletinWeek, p_to_week: bulletinWeek, p_force: false });

      alert(`✅ MÜKEMMEL! ${bulletinWeek}. Hafta Bülteni mühürlendi!\n\nSeçilen maçlar otomatik olarak Canlı Sisteme kilitlendi!`);
    } catch (e: any) { alert("❌ HATA: Bülten kaydedilemedi! Detay: " + e.message); }
    setIsPublishing(false);
  };

  const handleAddLocalTeam = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const rawTarget =
      selectedManageLeague === 'YENI_LIG'
        ? newLeagueNameInput.trim()
        : selectedManageLeague.trim();
    const targetLeague = rawTarget ? toOfficialApiLeagueName(rawTarget) : '';

    if (!newTeamName.trim() || !targetLeague) {
      alert('Lütfen FotMob takım adını ve lig kategorisini boş bırakmayın!');
      return;
    }

    const tName = newTeamName.trim();

    const delLeagues: string[] = JSON.parse(
      localStorage.getItem('etml_fotmob_deleted_leagues') || '[]'
    );
    if (delLeagues.includes(targetLeague)) {
      localStorage.setItem(
        'etml_fotmob_deleted_leagues',
        JSON.stringify(delLeagues.filter((l) => l !== targetLeague))
      );
    }
    const delTeams: string[] = JSON.parse(
      localStorage.getItem('etml_fotmob_deleted_teams') || '[]'
    );
    const teamKey = `${targetLeague}::${tName}`;
    if (delTeams.includes(teamKey)) {
      localStorage.setItem(
        'etml_fotmob_deleted_teams',
        JSON.stringify(delTeams.filter((tk) => tk !== teamKey))
      );
    }

    const updatedHavuz = { ...dynamicLigHavuzu };
    if (!updatedHavuz[targetLeague]) updatedHavuz[targetLeague] = [];

    if (
      updatedHavuz[targetLeague].some(
        (existing) => existing.toLocaleLowerCase('tr-TR') === tName.toLocaleLowerCase('tr-TR')
      )
    ) {
      alert('Bu takım zaten seçili FotMob kategorisinde kayıtlı!');
      return;
    }

    updatedHavuz[targetLeague] = [...updatedHavuz[targetLeague], tName].sort((a, b) =>
      a.localeCompare(b, 'tr')
    );

    updateLigHavuzu(updatedHavuz);
    setNewTeamName('');
    setNewLeagueNameInput('');
    if (selectedManageLeague === 'YENI_LIG') {
      setSelectedManageLeague(targetLeague);
      setManuelLig(targetLeague);
    }
    alert(`✅ EKLENDİ!\n"${tName}" → "${targetLeague}" FotMob havuzuna kaydedildi.`);
  };

  const handleDeleteLocalTeam = (leagueName: string, teamName: string) => {
    if (
      !window.confirm(
        `DİKKAT: "${teamName}" takımını "${leagueName}" FotMob havuzundan silmek istediğinize emin misiniz?`
      )
    ) {
      return;
    }
    const delTeams: string[] = JSON.parse(
      localStorage.getItem('etml_fotmob_deleted_teams') || '[]'
    );
    const teamKey = `${leagueName}::${teamName}`;
    if (!delTeams.includes(teamKey)) {
      delTeams.push(teamKey);
      localStorage.setItem('etml_fotmob_deleted_teams', JSON.stringify(delTeams));
    }

    const updatedHavuz = { ...dynamicLigHavuzu };
    if (updatedHavuz[leagueName]) {
      updatedHavuz[leagueName] = updatedHavuz[leagueName].filter((t) => t !== teamName);
      updateLigHavuzu(updatedHavuz);
    }
  };

  const handleDeleteLeague = (leagueName: string) => {
    if (
      !window.confirm(
        `DİKKAT: "${leagueName}" FotMob kategorisini tamamen silmek istediğinize emin misiniz?`
      )
    ) {
      return;
    }
    const delLeagues: string[] = JSON.parse(
      localStorage.getItem('etml_fotmob_deleted_leagues') || '[]'
    );
    if (!delLeagues.includes(leagueName)) {
      delLeagues.push(leagueName);
      localStorage.setItem('etml_fotmob_deleted_leagues', JSON.stringify(delLeagues));
    }
    const updatedHavuz = { ...dynamicLigHavuzu };
    delete updatedHavuz[leagueName];
    updateLigHavuzu(updatedHavuz);
    setSelectedManageLeague('');
  };

  const handleRenameOrTransferLeague = (oldLeagueName: string) => {
    const targetRaw = window.prompt(
      `"${oldLeagueName}" kategorisini hangi FotMob kategori adına taşımak / değiştirmek istiyorsunuz?`,
      oldLeagueName
    );
    if (!targetRaw) return;
    const newLeagueName = toOfficialApiLeagueName(targetRaw.trim());
    if (!newLeagueName || newLeagueName === oldLeagueName) return;

    const updatedHavuz = { ...dynamicLigHavuzu };
    const mergedSet = new Set<string>([
      ...(updatedHavuz[newLeagueName] || []),
      ...(updatedHavuz[oldLeagueName] || [])
    ]);
    updatedHavuz[newLeagueName] = Array.from(mergedSet).sort((a, b) =>
      a.localeCompare(b, 'tr')
    );
    delete updatedHavuz[oldLeagueName];

    const delLeagues: string[] = JSON.parse(
      localStorage.getItem('etml_fotmob_deleted_leagues') || '[]'
    );
    if (!delLeagues.includes(oldLeagueName)) delLeagues.push(oldLeagueName);
    localStorage.setItem(
      'etml_fotmob_deleted_leagues',
      JSON.stringify(delLeagues.filter((l) => l !== newLeagueName))
    );

    updateLigHavuzu(updatedHavuz);
    setSelectedManageLeague(newLeagueName);
  };

  const handleRestoreFotmobDefaults = () => {
    if (
      !window.confirm(
        'Tüm resmi FotMob ligleri, kulüp takımları ve milli takımlar eksiksiz olarak yeniden yüklensin mi? (Eklediğiniz özel takımlar silinmez)'
      )
    ) {
      return;
    }
    localStorage.removeItem('etml_fotmob_deleted_leagues');
    localStorage.removeItem('etml_fotmob_deleted_teams');
    const merged: Record<string, string[]> = { ...dynamicLigHavuzu };
    Object.keys(FOTMOB_MASTER_HAVUZU).forEach((cat) => {
      const s = new Set<string>([...(merged[cat] || []), ...(FOTMOB_MASTER_HAVUZU[cat] || [])]);
      merged[cat] = Array.from(s).sort((a, b) => a.localeCompare(b, 'tr'));
    });
    updateLigHavuzu(merged);
    alert('✅ Tüm resmi FotMob kulüp ve milli takımları eksiksiz yüklendi!');
  };

  const assignManualMatchToSlot = (evRaw: string, depRaw: string, catRaw: string) => {
    const evName = evRaw.trim();
    const depName = depRaw.trim();
    const ligName = toOfficialApiLeagueName(catRaw || 'Süper Lig');

    if (!evName || !depName || !ligName || !manuelTarih) {
      alert('Lütfen Lig Kategorisi, Ev Sahibi, Deplasman ve Tarih seçin!');
      return false;
    }
    if (evName === depName) {
      alert('⚠️ Ev sahibi ve deplasman aynı takım olamaz!');
      return false;
    }

    let targetIdx = -1;
    if (manuelTargetSlot >= 1 && manuelTargetSlot <= 24) {
      targetIdx = manuelTargetSlot - 1;
    } else {
      targetIdx = secilenMaclar.findIndex((m: any) => m === null);
    }

    if (targetIdx === -1) {
      alert('⚠️ 24 maçlık bülten kapasitesi tamamen dolu! Soldan bir maç çıkarın veya hedef sıra seçin.');
      return false;
    }

    const newSecilen = [...secilenMaclar];
    newSecilen[targetIdx] = {
      fixture_id: `manuel-${Date.now()}`,
      home_team: evName,
      away_team: depName,
      date: manuelTarih,
      time: manuelSaat || '20:00',
      category: ligName,
      league_name: ligName
    };
    setSecilenMaclar(newSecilen);
    setManuelEv('');
    setManuelDep('');
    if (manuelTargetSlot >= 1 && manuelTargetSlot < 24) {
      setManuelTargetSlot(0);
    }
    return true;
  };

  const handleManuelMacEkle = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    assignManualMatchToSlot(manuelEv, manuelDep, manuelLig);
  };

  const toggleWinners = (matchId: number) => setOpenWinnersMap((prev: any) => ({ ...prev, [matchId]: !prev[matchId] }));

  const handleScoreChange = (matchId: number, team: 'home' | 'away', score: string) => {
    setAdminScores((prev: any) => ({ ...prev, [matchId]: { ...(prev[matchId] || { home: "-", away: "-" }), [team]: score } }));
  };

  const generateUnusedPlayerId = () => {
    const used = new Set<string>([
      ...Object.keys(staticPlayersList),
      ...Object.keys(TEST_ACCOUNTS || {}),
      ...Object.keys(officialPlayersMap),
      ...Object.keys(summaryPointsMap),
      ...dbPlayersList.map((p: any) => String(p.username || '').trim())
    ]);
    let candidate = 262790;
    while (used.has(String(candidate))) {
      candidate += 1;
    }
    setEditingPlayerId(null);
    setNewPlayerId(String(candidate));
  };

  const handleBanishPlayer = async (userId: string, userName: string) => {
    const confirmDelete = window.confirm(
      `DİKKAT: ${userName} (ID: ${userId}) sistemden, puan cetvelinden ve havuzdan tamamen çıkarılacak.\n\nOnaylıyor musunuz?`
    );
    if (!confirmDelete) return;
    try {
      await Promise.all([
        supabase.from('players').delete().eq('username', userId),
        supabase.from('etml_standings_summary').delete().eq('user_id', userId),
        supabase.from('etml_duel_pool').delete().eq('user_id', userId),
        supabase
          .from('etml_official_players')
          .upsert(
            { user_id: userId, full_name: userName, is_active: false },
            { onConflict: 'user_id' }
          )
      ]);
      if (editingPlayerId === userId) {
        setEditingPlayerId(null);
        setNewPlayerId('');
        setNewPlayerName('');
        setNewPlayerPass('');
      }
      alert(`✅ ${userName} tüm puan tablolarından ve giriş kapısından çıkarıldı.`);
      fetchAllSystemPlayers();
    } catch (err: any) {
      alert('❌ Hata: ' + err.message);
    }
  };

  const handleAddNewPlayer = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanId = newPlayerId.trim();
    const cleanName = newPlayerName.trim().toLocaleUpperCase('tr-TR');
    const cleanPass = newPlayerPass.trim();

    if (!cleanId || !cleanName || !cleanPass) {
      alert('Lütfen 6 haneli ID, İsim Soyisim ve Şifre alanlarını doldurun!');
      return;
    }

    setIsPlayerLoading(true);
    try {
      // 1) players tablosunda varsa güncelle, yoksa yeni ekle
      const { data: existingRow } = await supabase
        .from('players')
        .select('id')
        .eq('username', cleanId)
        .maybeSingle();

      if (existingRow) {
        const { error: upErr } = await supabase
          .from('players')
          .update({ name: cleanName, password: cleanPass })
          .eq('username', cleanId);
        if (upErr) throw upErr;
      } else {
        const { error: insErr } = await supabase
          .from('players')
          .insert({ username: cleanId, name: cleanName, password: cleanPass });
        if (insErr) throw insErr;
      }

      // 2) Resmi oyuncu kaydını aktif et (Sıfırlama seçiliyse eski kulüp armasını da temizle)
      const shouldZeroOut = !editingPlayerId || resetHistoryOnEdit;

      await supabase.from('etml_official_players').upsert(
        {
          user_id: cleanId,
          full_name: cleanName,
          is_active: true,
          ...(shouldZeroOut ? { favorite_team: null } : {})
        },
        { onConflict: 'user_id' }
      );

      // 3) Yeni ekleme veya "Geçmişi Sıfırlayarak Devret" seçiliyse tahmin/puan geçmişini 0'la
      if (shouldZeroOut) {
        if (editingPlayerId) {
          await Promise.all([
            supabase.from('player_predictions').delete().eq('user_id', cleanId),
            supabase.from('etml_duel_pool').delete().eq('user_id', cleanId)
          ]);
          try {
            await supabase
              .from('players')
              .update({ favorite_team: null })
              .eq('username', cleanId);
          } catch {}
        }

        await supabase.from('etml_standings_summary').upsert(
          {
            user_id: cleanId,
            oyuncu_adi: cleanName,
            master_sira: 99,
            dfo_puan: 0,
            tff_puan: 0,
            bonus_puan: 0,
            master_puan: 0,
            tam_isabet: 0
          },
          { onConflict: 'user_id' }
        );
      } else {
        // Sadece isim/şifre düzeltmesiyse mevcut puanlarına dokunmadan yalnızca adını güncelle
        await supabase
          .from('etml_standings_summary')
          .update({ oyuncu_adi: cleanName })
          .eq('user_id', cleanId);
      }

      alert(
        editingPlayerId
          ? `✅ GÜNCELLENDİ!\nID: ${cleanId} → ${cleanName} (Şifre: ${cleanPass}) olarak kaydedildi.`
          : `✅ EKLENDİ!\n${cleanName} (ID: ${cleanId} • Şifre: ${cleanPass}) yarışmaya dahil edildi!`
      );

      setEditingPlayerId(null);
      setNewPlayerId('');
      setNewPlayerName('');
      setNewPlayerPass('');
      fetchAllSystemPlayers();
    } catch (err: any) {
      alert('❌ HATA: ' + err.message);
    }
    setIsPlayerLoading(false);
  };

  const scoreOptions = ["-", "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "13", "14", "15"];

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
        <div className="bg-slate-900 border border-slate-700 p-8 rounded-3xl shadow-2xl max-w-sm w-full text-center relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-amber-500 via-orange-500 to-red-500"></div>
          <span className="text-5xl mb-4 block drop-shadow-[0_0_15px_rgba(245,158,11,0.5)]">🛡️</span>
          <h1 className="text-2xl font-black text-white mb-2 tracking-widest uppercase drop-shadow-md">Karargah Girişi</h1>

          <form onSubmit={(e: React.FormEvent<HTMLFormElement>) => handleLogin(e)} className="flex flex-col gap-4 mt-6">
            <input 
              type="text" 
              value={usernameInput} 
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUsernameInput(e.target.value)} 
              className="bg-slate-950 border border-slate-700 text-slate-300 px-4 py-3.5 rounded-xl outline-none focus:border-amber-500 text-center tracking-widest font-bold text-sm shadow-inner placeholder:text-slate-600 lowercase" 
              placeholder="KULLANICI ADI" 
            />
            <input 
              type="password" 
              value={passwordInput} 
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPasswordInput(e.target.value)} 
              className="bg-slate-950 border border-slate-700 text-amber-400 px-4 py-3.5 rounded-xl outline-none focus:border-amber-500 text-center tracking-[0.3em] font-black text-lg shadow-inner placeholder:text-slate-600" 
              placeholder="••••••••" 
            />
            <button 
              type="submit" 
              className="bg-amber-600 hover:bg-amber-500 text-white font-black tracking-widest py-3.5 rounded-xl transition-all shadow-[0_0_15px_rgba(245,158,11,0.4)] mt-2"
            >
              KAPIYI AÇ
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-3 sm:p-6 font-sans pb-24 relative">
      <div className="max-w-7xl mx-auto pt-6">

        <div className="flex flex-col lg:flex-row gap-3 mb-8 bg-slate-900/50 p-3 rounded-2xl border border-slate-800 shadow-xl flex-wrap">
           <button 
             type="button"
             onClick={() => setActiveTab('live')}
             className={`flex-1 min-w-[140px] py-3 lg:py-4 rounded-xl font-black text-xs lg:text-sm tracking-widest transition-all ${activeTab === 'live' ? 'bg-amber-500 text-slate-950 shadow-[0_0_15px_rgba(245,158,11,0.5)] scale-[1.02]' : 'bg-slate-800/50 text-slate-400 hover:bg-slate-800'}`}
           >
             🔴 CANLI YÖNETİM
           </button>

           {userRole === 'master' && (
             <>
               <button 
                 type="button"
                 onClick={() => setActiveTab('bulletin')}
                 className={`flex-1 min-w-[140px] py-3 lg:py-4 rounded-xl font-black text-xs lg:text-sm tracking-widest transition-all ${activeTab === 'bulletin' ? 'bg-indigo-600 text-white shadow-[0_0_15px_rgba(79,70,229,0.5)] scale-[1.02]' : 'bg-slate-800/50 text-slate-400 hover:bg-slate-800'}`}
               >
                 🛠️ BÜLTEN FABRİKASI
               </button>
               <button 
                 type="button"
                 onClick={() => setActiveTab('players')}
                 className={`flex-1 min-w-[140px] py-3 lg:py-4 rounded-xl font-black text-xs lg:text-sm tracking-widest transition-all ${activeTab === 'players' ? 'bg-fuchsia-600 text-white shadow-[0_0_15px_rgba(192,38,211,0.5)] scale-[1.02]' : 'bg-slate-800/50 text-slate-400 hover:bg-slate-800'}`}
               >
                 👥 YARIŞMACILAR
               </button>
               <button 
                 type="button"
                 onClick={() => setActiveTab('visitors')}
                 className={`flex-1 min-w-[140px] py-3 lg:py-4 rounded-xl font-black text-xs lg:text-sm tracking-widest transition-all flex items-center justify-center gap-2 ${activeTab === 'visitors' ? 'bg-emerald-600 text-white shadow-[0_0_15px_rgba(16,185,129,0.5)] scale-[1.02]' : 'bg-slate-800/50 text-slate-400 hover:bg-slate-800'}`}
               >
                 <span>🟢 SİTEDEKİLER</span>
                 <OnlineCountPill />
               </button>
               <button 
                 type="button"
                 onClick={() => setActiveTab('siren')}
                 className={`flex-1 min-w-[140px] py-3 lg:py-4 rounded-xl font-black text-xs lg:text-sm tracking-widest transition-all ${activeTab === 'siren' ? 'bg-rose-600 text-white shadow-[0_0_15px_rgba(225,29,72,0.5)] scale-[1.02]' : 'bg-slate-800/50 text-slate-400 hover:bg-slate-800'}`}
               >
                 🎵 SİREN & MP3
               </button>
               <div className="w-full">
                 <CustomClubFactory />
               </div>
             </>
           )}
        </div>

        {activeTab === 'live' && (
          <div className="animate-fade-in">
            {userRole === 'master' && (
               <div className="mb-6 bg-slate-900 border border-slate-700/80 rounded-2xl p-4 shadow-[0_0_20px_rgba(0,0,0,0.5)]">
                  <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
                     <div className="flex items-center gap-2">
                        <span className="text-2xl drop-shadow-md">⚔️</span>
                        <div>
                           <h2 className="text-white font-black tracking-widest uppercase text-sm">SKORCU DİSİPLİN PANELİ</h2>
                           <p className="text-slate-400 text-[10px]">Aktif Skorcuları anında sistemden atabilir veya yetki verebilirsin.</p>
                        </div>
                     </div>
                     <div className="flex gap-3 flex-wrap justify-center">
                        {['skorcum01', 'skorcum06', 'skorcum34', 'skorcumlevent'].map((sk: string) => {
                           const isActive = skorcuStatusMap[sk] !== false; 
                           return (
                              <button 
                                 key={sk}
                                 onClick={() => toggleSkorcuAccess(sk, isActive)}
                                 className={`flex items-center gap-2 px-4 py-2 rounded-xl border font-bold text-xs transition-all shadow-md ${
                                    isActive ? 'bg-emerald-950/80 border-emerald-500/50 text-emerald-400 hover:bg-emerald-900' : 'bg-rose-950/80 border-rose-500/50 text-rose-400 hover:bg-rose-900'
                                 }`}
                              >
                                 <span className="uppercase tracking-widest">{sk}</span>
                                 <div className={`w-2.5 h-2.5 rounded-full ${isActive ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]' : 'bg-rose-500 shadow-[0_0_8px_rgba(225,29,72,0.8)]'}`}></div>
                              </button>
                           )
                        })}
                     </div>
                  </div>
               </div>
            )}

            {userRole === 'master' && (
            <div className="mb-8 p-5 bg-gradient-to-r from-blue-950/80 via-slate-900 to-indigo-950/80 border border-blue-500/30 rounded-2xl shadow-[0_0_30px_rgba(30,58,138,0.3)]">
                <h2 className="text-center font-black text-blue-400 text-sm tracking-widest uppercase mb-4 flex items-center justify-center gap-2">
                    <span className="text-xl">🏆</span> {selectedLiveWeek}. HAFTA CANLI LİDERLİK RADARI
                </h2>
                <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
                    <div className="bg-slate-950/80 border border-emerald-500/50 rounded-xl p-3 w-full max-w-xs shadow-inner flex flex-col items-center">
                        <span className="text-emerald-400 text-[10px] font-bold tracking-widest mb-1">🔥 HAFTANIN PUAN LİDERİ</span>
                        <span className="text-white font-black text-sm uppercase text-center leading-snug">
                            {weeklyStats.pLeadersArray.length > 0 
                                ? weeklyStats.pLeadersArray.map((uid: string) => mergedPlayers[uid]).join(' & ') 
                                : 'MÜSTAKİL LİDER YOK'}
                        </span>
                        <span className="text-emerald-500 font-bold text-xs mt-1 bg-emerald-950/50 px-2 rounded">
                            {weeklyStats.pLeadersArray.length > 0 ? `${weeklyStats.maxPts} PUAN TOPLADI` : '---'}
                        </span>
                    </div>

                    <div className="bg-slate-950/80 border border-amber-500/50 rounded-xl p-3 w-full max-w-xs shadow-inner flex flex-col items-center">
                        <span className="text-amber-400 text-[10px] font-bold tracking-widest mb-1">⚽ HAFTANIN SKOR KRALI</span>
                        <span className="text-white font-black text-sm uppercase text-center leading-snug">
                            {weeklyStats.sLeadersArray.length > 0 
                                ? weeklyStats.sLeadersArray.map((uid: string) => mergedPlayers[uid]).join(' & ') 
                                : 'MÜSTAKİL KRAL YOK'}
                        </span>
                        <span className="text-amber-500 font-bold text-xs mt-1 bg-amber-950/50 px-2 rounded">
                            {weeklyStats.sLeadersArray.length > 0 ? `${weeklyStats.maxScores} MAÇ BİLDİ` : '---'}
                        </span>
                    </div>
                </div>
                <p className="text-center text-slate-500 text-[10px] mt-4 italic">
                    Not: Bu radar artık veritabanındaki ana puanlar + o anki canlı skorlar toplanarak %100 kusursuz hesaplanmaktadır.
                </p>

                <div className="mt-6 flex flex-col items-center border-t border-slate-700/50 pt-4 gap-3">
                    
                    <button 
                        onClick={handleDistributeBonuses}
                        className="bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white font-black text-[11px] sm:text-xs px-8 py-3 rounded-full border border-amber-400 transition-all flex items-center gap-2 tracking-widest shadow-[0_0_15px_rgba(245,158,11,0.5)] transform hover:scale-105"
                    >
                        <span>🎁 {selectedLiveWeek}. HAFTANIN BONUSLARINI KESİNLEŞTİR VE DAĞIT (+3 Puan)</span>
                    </button>

                    <button 
                        onClick={() => setShowHistory(!showHistory)}
                        className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[10px] sm:text-xs px-6 py-2 rounded-full border border-slate-600 transition-all flex items-center gap-2 tracking-widest shadow-md"
                    >
                        <span>{showHistory ? '📜 GEÇMİŞ HAFTA LİDERLERİNİ GİZLE ▲' : '📜 GEÇMİŞ HAFTA LİDERLERİNİ GÖSTER ▼'}</span>
                    </button>

                    {showHistory && (
                        <div className="w-full mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-fade-in max-h-[400px] overflow-y-auto custom-scrollbar pr-2">
                            {Object.keys(historicalBonuses).sort((a, b) => Number(b) - Number(a)).map(h => {
                                const hafta = Number(h);
                                const bData = historicalBonuses[hafta];
                                return (
                                    <div key={`h-bonus-${hafta}`} className="bg-slate-950/80 border border-slate-700 rounded-xl p-3 shadow-inner flex flex-col gap-2 transition-transform hover:scale-[1.02]">
                                        <span className="text-center font-black text-indigo-400 text-xs tracking-widest uppercase border-b border-slate-800 pb-1.5">{hafta}. HAFTA ŞAMPİYONLARI</span>
                                        <div className="flex flex-col gap-1.5">
                                            <div className="bg-emerald-950/30 border border-emerald-900/50 p-1.5 rounded flex flex-col items-center">
                                                <span className="text-[9px] text-emerald-500 font-bold uppercase tracking-wider mb-0.5">🔥 PUAN LİDERİ</span>
                                                <span className="text-[10px] text-emerald-100 font-black uppercase text-center leading-snug">{bData.puanLiderleri.length > 0 ? bData.puanLiderleri.join(' & ') : '-'}</span>
                                            </div>
                                            <div className="bg-amber-950/30 border border-amber-900/50 p-1.5 rounded flex flex-col items-center">
                                                <span className="text-[9px] text-amber-500 font-bold uppercase tracking-wider mb-0.5">⚽ SKOR KRALI</span>
                                                <span className="text-[10px] text-amber-100 font-black uppercase text-center leading-snug">{bData.skorKrallari.length > 0 ? bData.skorKrallari.join(' & ') : '-'}</span>
                                            </div>
                                        </div>
                                    </div>
                                )
                            })}
                            {Object.keys(historicalBonuses).length === 0 && (
                                <div className="col-span-full text-center text-slate-500 text-xs font-bold py-4">Henüz geçmiş hafta verisi bulunmuyor.</div>
                            )}
                        </div>
                    )}
                </div>
            </div>
            )}

            {userRole === 'master' && (() => {
              const isOtoRadarActive = skorcuStatusMap['SISTEM_OTO_RADAR'] !== false;
              const isOtoOnayActive = skorcuStatusMap['SISTEM_OTO_ONAY'] !== false;
              return (
                <div className="w-full flex flex-col justify-center gap-4 mb-8 max-w-6xl mx-auto">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 w-full">
                    <button
                      type="button"
                      onClick={() => toggleSkorcuAccess('SISTEM_OTO_RADAR', isOtoRadarActive)}
                      className={`w-full px-4 py-4 rounded-2xl border font-black text-xs transition-all flex flex-col items-center justify-center gap-1 cursor-pointer ${
                        isOtoRadarActive
                          ? 'bg-gradient-to-r from-emerald-700 via-emerald-600 to-teal-700 text-white border-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.45)]'
                          : 'bg-gradient-to-r from-amber-700 via-orange-700 to-rose-800 text-amber-100 border-amber-400/70'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 tracking-wider uppercase">
                        <span className="text-lg">{isOtoRadarActive ? '🟢' : '🟠'}</span>
                        {isOtoRadarActive ? 'OTONOM ÇEKİM: AKTİF' : 'MANUEL ÇEKİM MODU'}
                      </span>
                      <span className="text-[10px] font-bold opacity-90">
                        {isOtoRadarActive ? 'Dakikada 1 otomatik çeker' : 'Otomatik çekim kapalı'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleSkorcuAccess('SISTEM_OTO_ONAY', isOtoOnayActive)}
                      className={`w-full px-4 py-4 rounded-2xl border font-black text-xs transition-all flex flex-col items-center justify-center gap-1 cursor-pointer ${
                        isOtoOnayActive
                          ? 'bg-gradient-to-r from-cyan-700 via-teal-600 to-emerald-700 text-white border-cyan-300 shadow-[0_0_20px_rgba(6,182,212,0.45)]'
                          : 'bg-gradient-to-r from-slate-800 to-slate-900 text-amber-300 border-amber-500/60'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 tracking-wider uppercase">
                        <span className="text-lg">{isOtoOnayActive ? '✅' : '✋'}</span>
                        {isOtoOnayActive ? 'OTOMATİK ONAY: AKTİF' : 'MANUEL ONAY MODU'}
                      </span>
                      <span className="text-[10px] font-bold opacity-90">
                        {isOtoOnayActive
                          ? 'Maç bitince puanları anında mühürler'
                          : 'Maç bitince senin onayını bekler'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleManualApiFetch}
                      disabled={isManualFetching}
                      className="w-full bg-gradient-to-r from-blue-600 via-indigo-500 to-purple-600 hover:from-blue-500 hover:to-purple-500 disabled:opacity-50 text-white font-black text-xs px-4 py-4 rounded-2xl shadow-[0_0_20px_rgba(79,70,229,0.45)] border border-blue-300/50 transition-all flex flex-col items-center justify-center gap-1 cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 uppercase tracking-wider">
                        <span className={`text-lg ${isManualFetching ? 'animate-spin' : ''}`}>📡</span>
                        {isManualFetching ? 'ÇEKİLİYOR...' : `ANLIK ÇEK (${apiLimitRemaining} / ${apiTotalLimit})`}
                      </span>
                      <span className="text-[10px] font-bold text-blue-100/90">
                        Yalnızca Önder Aslan görür
                      </span>
                    </button>
                  </div>
                </div>
              );
            })()}

            <div className="flex flex-col sm:flex-row justify-between items-center mb-6 gap-4 border-b border-slate-800 pb-4">
              <div className="text-center sm:text-left">
                <h1 className="text-xl sm:text-2xl font-bold text-amber-400 tracking-tight flex items-center justify-center sm:justify-start gap-2">
                  🔴 KÖK KOMUTA MERKEZİ / CANLI RADAR
                </h1>
                <p className="text-slate-400 text-xs mt-1 flex items-center justify-center sm:justify-start gap-2">
                  Veritabanındaki maçların skorunu gir ve puanları dağıt.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-end gap-3">
                 
                 {userRole === 'master' && (
                     <div className="bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-800 flex items-center gap-2" title="Günlük Kalan API İsteği">
                        <span className="text-slate-400 font-bold text-xs tracking-wider">📡 KOTA:</span>
                        <span className={`font-black text-sm drop-shadow-md ${Number(apiLimitRemaining) > 20 ? 'text-emerald-400' : 'text-rose-500 animate-pulse'}`}>
                            {apiLimitRemaining} <span className="text-slate-600 text-xs">/ {apiTotalLimit}</span>
                        </span>
                     </div>
                 )}

                 <button 
                   onClick={handleLogout} 
                   className="px-4 py-2 bg-rose-950 hover:bg-rose-900 text-rose-400 text-xs font-bold rounded-xl shadow-md border border-rose-900/50 flex items-center gap-2 transition-all"
                 >
                   🔒 KİLİTLE ÇIK
                 </button>

                 <button 
                    onClick={handleSoundToggle}
                    className={`px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-2 transition-all shadow-md ${
                        isSoundEnabled ? 'bg-emerald-900/50 text-emerald-400 border border-emerald-500' : 'bg-slate-800/50 text-slate-500 border border-slate-700 hover:bg-slate-800'
                    }`}
                 >
                    {isSoundEnabled ? '🔊 GOL SESİ AÇIK' : '🔇 GOL SESİ KAPALI'}
                 </button>

                 <div className="flex items-center gap-2 ml-0 sm:ml-2">
                    {userRole === 'master' && (
                       <button 
                          onClick={() => setShowOnlyToday(!showOnlyToday)}
                          className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all shadow-md ${
                              showOnlyToday ? 'bg-indigo-900/80 text-indigo-300 border border-indigo-500 shadow-[0_0_10px_rgba(79,70,229,0.3)]' : 'bg-slate-800/50 text-slate-400 border border-slate-700 hover:bg-slate-800'
                          }`}
                       >
                          {showOnlyToday ? '📅 SADECE BUGÜN (BİTENLER GİZLİ)' : '📋 TÜM LİSTE'}
                       </button>
                    )}

                    <div className="bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-800 flex items-center gap-2">
                       <span className="text-slate-400 font-bold text-xs tracking-wider">AKTİF HAFTA:</span>
                       <select 
                         value={selectedLiveWeek}
                         onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSelectedLiveWeek(Number(e.target.value))}
                         className="bg-amber-500 border border-amber-600 text-slate-950 font-black text-sm px-2 py-0.5 rounded shadow-[0_0_10px_rgba(245,158,11,0.3)] outline-none cursor-pointer"
                       >
                          {[...Array(100)].map((_: any, i: number) => <option key={`lw-${i+1}`} value={i+1}>{i+1}. HAFTA</option>)}
                       </select>
                    </div>
                 </div>
              </div>
            </div>

            {displayedMatches.length === 0 ? (
                 <div className="w-full py-20 text-center bg-slate-900/50 border border-slate-800 rounded-2xl shadow-inner">
                    <span className="text-5xl mb-4 block opacity-50">{userRole && userRole.startsWith('skorcum') ? '🛡️' : '📡'}</span>
                    <h2 className={`text-xl font-bold mb-2 tracking-widest uppercase ${userRole && userRole.startsWith('skorcum') ? 'text-amber-500' : 'text-slate-400'}`}>
                       {userRole && userRole.startsWith('skorcum') 
                          ? `EKRANDA İŞLEM YAPILACAK (BEKLEYEN VEYA GELECEK) MAÇ YOK` 
                          : (liveMatchesDB.length > 0 ? "FİLTREYE UYGUN MAÇ BULUNMUYOR" : `${selectedLiveWeek}. HAFTA BÜLTENİ BULUNAMADI`)}
                    </h2>
                 </div>
            ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {displayedMatches.map((match: any) => {
                const isWinnersOpen = !!openWinnersMap[match.match_index];
                const isTffMatchUI = checkIsTurkishLeague(match.category);

                const homeTeamUpper = match.home_team?.toUpperCase() || match.homeTeam?.toUpperCase() || "";
                const awayTeamUpper = match.away_team?.toUpperCase() || match.awayTeam?.toUpperCase() || "";

                let theme = getEliteTheme(match.category, homeTeamUpper, awayTeamUpper);
                
                if (isTffMatchUI) {
                    theme = {
                        ...theme,
                        containerBorder: "border-red-500/50 hover:border-red-500/80",
                        containerShadow: "shadow-[0_0_20px_rgba(220,38,38,0.15)]",
                        containerBg: "bg-gradient-to-br from-red-950/40 via-slate-950 to-[#0a0f1c]",
                        badgeBg: "bg-red-950/80",
                        badgeText: "text-red-400",
                        badgeBorder: "border-red-500/50",
                        tagBg: "bg-red-950/80",
                        tagText: "text-red-400",
                        tagBorder: "border-red-500/50",
                        scoreBorder: "border-red-900/50"
                    };
                }

                const homeScore = adminScores[match.match_index]?.home || "-";
                const awayScore = adminScores[match.match_index]?.away || "-";

                let currentWinners: string[] = [];
                let winnersCount = 0;
                let displayPoints = 0;

                if (homeScore !== "-" && awayScore !== "-") {
                  const targetScore = `${homeScore}-${awayScore}`;
                  let predictionsSource: any = predictionsDB;

                  currentWinners = Object.keys(predictionsSource)
                    .filter((uid: string) => {
                        return predictionsSource[uid] && predictionsSource[uid][match.match_index - 1] === targetScore;
                    })
                    .map((uid: string) => mergedPlayers[uid] || "Bilinmeyen")
                    .sort((a, b) => a.localeCompare(b, 'tr'));

                  winnersCount = currentWinners.length;

                  if(winnersCount === 1) displayPoints = 12;
                  else if(winnersCount === 2) displayPoints = 6;
                  else if(winnersCount === 3) displayPoints = 5;
                  else if(winnersCount === 4) displayPoints = 4;
                  else if(winnersCount === 5) displayPoints = 3;
                  else if(winnersCount === 6) displayPoints = 2;
                  else if(winnersCount >= 7) displayPoints = 1;
                  else displayPoints = 0;
                }

                const isLocked = distributedMatches[match.match_index];
                const logInfo = liveInfoStateMap[match.match_index];
                let timerBadge = "BEKLİYOR";
                let badgeClass = "text-slate-300";
                if (logInfo?.status === 'FINISHED') { timerBadge = "BİTTİ (FT)"; badgeClass = "text-emerald-400"; }
                else if (logInfo?.status === 'HT') { timerBadge = "DEVRE ARASI"; badgeClass = "text-amber-400"; }
                else if (logInfo?.status === 'WAITING_APPROVAL') { timerBadge = "ONAY BEKLİYOR"; badgeClass = "text-blue-400 animate-pulse"; }
                else if (logInfo?.status === 'LIVE') { timerBadge = `🔴 CANLI (${getDynamicElapsed(logInfo)})`; badgeClass = "text-red-400 animate-pulse"; }

                

                return (
                  <div key={match.match_index} className={`w-full mx-auto border rounded-2xl overflow-hidden transition-all duration-500 flex flex-col relative ${theme.containerBorder} ${theme.containerShadow} ${theme.containerBg}`}>
                    <div className="p-4 sm:p-6 relative flex-grow overflow-hidden flex flex-col justify-center">
                      {theme.bgImg && (
                        <>
                          <div className="absolute inset-0 z-0 opacity-100" style={{ backgroundImage: theme.bgImg, backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat'}}></div>
                          <div className="absolute inset-0 bg-slate-900/40 z-0"></div>
                        </>
                      )}
                      <div className="relative z-10 flex flex-col h-full justify-between">

                        <div className="flex flex-col items-center justify-center mb-2 sm:mb-4 gap-1.5 sm:gap-2">
                          <span className="text-[9px] sm:text-[10px] font-extrabold text-white bg-black/80 border border-white/30 px-3 py-0.5 rounded-full uppercase tracking-widest shadow-md backdrop-blur-sm">
                            {match.week_num}. Hafta - {match.match_index}. MAÇ ({match.match_date} - {match.match_time})
                          </span>
                          <div className="flex items-center gap-2">
                              <span className={`text-[10px] sm:text-[11px] font-black uppercase tracking-wider px-3 py-1 rounded-lg border text-center flex items-center gap-1.5 ${theme.badgeBg} ${theme.badgeText} ${theme.badgeBorder}`}>
                                🏆 {match.category} - <span className={badgeClass}>{timerBadge}</span>
                              </span>
                              
                              
                          </div>
                        </div>

                        <div className="flex items-center justify-between px-0 sm:px-4">
                          <div className="flex flex-col items-center justify-center flex-1 gap-1.5 sm:gap-3">
                            <div className="w-16 h-16 sm:w-24 sm:h-24 flex items-center justify-center relative z-20">
                              <img src={theme.homeLogo} alt={homeTeamUpper} className="w-full h-full object-contain drop-shadow-[0_10px_15px_rgba(0,0,0,0.6)] hover:scale-110 transition-transform duration-500" />
                            </div>
                            <span className="text-white font-extrabold text-[9px] sm:text-[12px] text-center uppercase tracking-wide drop-shadow-lg leading-tight px-1">{homeTeamUpper}</span>
                          </div>

                          <div className="flex flex-col items-center justify-center mx-1.5 sm:mx-4 w-24 sm:w-36 z-30">
                            <div className={`w-full bg-[#080d1a]/80 border ${theme.scoreBorder} py-2.5 sm:py-3.5 rounded-xl flex items-center justify-center gap-1 sm:gap-2 shadow-[0_0_15px_rgba(0,0,0,0.5)] backdrop-blur-md`}>
                              <select disabled={isLocked} value={homeScore} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => handleScoreChange(match.match_index, 'home', e.target.value)} className="bg-transparent text-xl sm:text-3xl font-black text-amber-400 outline-none appearance-none text-center cursor-pointer drop-shadow-md disabled:opacity-80" style={{textAlignLast: 'center'}}>
                                {scoreOptions.map((sc: string, i: number) => <option key={`h-${i}`} value={sc}>{sc}</option>)}
                              </select>
                              <span className={`text-base sm:text-xl font-bold ${theme.colonText}`}>:</span>
                              <select disabled={isLocked} value={awayScore} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => handleScoreChange(match.match_index, 'away', e.target.value)} className="bg-transparent text-xl sm:text-3xl font-black text-amber-400 outline-none appearance-none text-center cursor-pointer drop-shadow-md disabled:opacity-80" style={{textAlignLast: 'center'}}>
                                {scoreOptions.map((sc: string, i: number) => <option key={`a-${i}`} value={sc}>{sc}</option>)}
                              </select>
                            </div>
                          </div>

                          <div className="flex flex-col items-center justify-center flex-1 gap-1.5 sm:gap-3">
                             <div className="w-16 h-16 sm:w-24 sm:h-24 flex items-center justify-center relative z-20">
                              <img src={theme.awayLogo} alt={awayTeamUpper} className="w-full h-full object-contain drop-shadow-[0_10px_15px_rgba(0,0,0,0.6)] hover:scale-110 transition-transform duration-500" />
                            </div>
                            <span className="text-white font-extrabold text-[9px] sm:text-[12px] text-center uppercase tracking-wide drop-shadow-lg leading-tight px-1">{awayTeamUpper}</span>
                          </div>
                        </div>

                        {logInfo?.updated_by && (
                           <div className="mt-4 flex justify-center">
                              <div className="bg-slate-950/80 border border-slate-700/50 rounded-lg px-3 py-1.5 flex items-center gap-2 shadow-inner">
                                 <span className="text-[10px] sm:text-xs drop-shadow-md">📝</span>
                                 <span className="text-[9px] sm:text-[10px] text-slate-400 font-medium">
                                    Son İşlem: <strong className="text-amber-400 uppercase tracking-widest">{logInfo.updated_by}</strong> tarafından <span className="text-slate-300 font-bold">{logInfo.updated_at}</span>.
                                 </span>
                              </div>
                           </div>
                        )}

                        <div className="flex justify-center gap-2 mt-5 min-h-[32px] items-center">
                          {isLocked ? (
                            <div className="w-full text-center">
                              <div className="bg-emerald-950/80 text-emerald-400 text-[10px] sm:text-[11px] font-black px-6 py-2 rounded-lg border border-emerald-500/30 uppercase tracking-widest shadow-inner inline-block w-full">
                                ✅ BU MAÇIN PUANLARI DAĞITILDI
                              </div>
                              <button onClick={() => handleAction('Geri Al', match.match_index, match, currentWinners, displayPoints)} className="bg-red-900/80 hover:bg-red-700 text-red-200 text-[9px] font-bold px-3 py-1.5 rounded uppercase border border-red-500/50 transition-all shadow-[0_0_10px_rgba(220,38,38,0.3)] mt-2 w-3/4 mx-auto block">
                                İPTAL ET & PUANLARI GERİ AL
                              </button>
                            </div>
                          ) : (
                            <>
                              <button onClick={() => handleAction('Skoru Güncelle', match.match_index, match, currentWinners, displayPoints)} className="bg-blue-600/80 hover:bg-blue-500 text-white text-[9px] sm:text-[10px] font-bold px-3 py-1.5 rounded uppercase border border-blue-400 transition-all shadow-md">
                                1. ADIM: CANLIYA YANSIT
                              </button>
                              
                              <button onClick={() => handleAction('Maçı Onayla (Puan Dağıt)', match.match_index, match, currentWinners, displayPoints)} className="bg-emerald-600/80 hover:bg-emerald-500 text-white text-[9px] sm:text-[10px] font-bold px-3 py-1.5 rounded uppercase border border-emerald-400 transition-all shadow-[0_0_10px_rgba(16,185,129,0.5)]">
                                2. ADIM: MAÇI BİTİR (DAĞIT)
                              </button>
                              
                              <button onClick={() => handleAction('Resetle', match.match_index, match, currentWinners, displayPoints)} className="bg-red-600/80 hover:bg-red-500 text-white text-[9px] sm:text-[10px] font-bold px-3 py-1.5 rounded uppercase border border-red-400 transition-all shadow-md">
                                SIFIRLA
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className={`${theme.bottomBar} border-t px-4 py-4 w-full backdrop-blur-md z-10 relative min-h-[90px]`}>
                      <div className="flex items-center justify-between mb-3 w-full">
                         <div className="flex items-center gap-2">
                             <span className="text-red-500 text-sm drop-shadow-md">🎯</span> 
                             <span className="text-amber-500 font-bold text-[10px] sm:text-xs tracking-widest uppercase">
                                 {winnersCount > 0 ? `${winnersCount} KİŞİ BİLDİ (Kişi Başı: ${displayPoints} Puan)` : "BU SKORU BİLEN YOK"}
                             </span>
                         </div>
                         <span className={`text-[9px] font-black tracking-widest whitespace-nowrap px-2.5 py-0.5 rounded block shadow-[0_0_10px_currentColor] border ${theme.tagText} ${theme.tagBg} ${theme.tagBorder}`}>
                            {isTffMatchUI ? "TFF MAÇI" : "MASTER & DFO MAÇI"}
                         </span>
                         {winnersCount > 0 && (
                            <button onClick={() => toggleWinners(match.match_index)} className="text-blue-400 hover:text-blue-300 transition-colors font-medium text-[10px] sm:text-xs outline-none whitespace-nowrap drop-shadow-sm">
                              {isWinnersOpen ? "Gizle ▲" : "Bilenleri gör →"}
                            </button>
                         )}
                      </div>

                      {isWinnersOpen && winnersCount > 0 && (
                         <div className="flex items-center justify-center border-t border-slate-700/50 pt-3 animate-fadeIn">
                            <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2">
                               {currentWinners.map((p: string, i: number) => (
                                   <span key={i} className="bg-slate-950/80 border px-2 py-1 rounded text-[9px] sm:text-[10px] font-bold text-white shadow-sm uppercase tracking-wider border-slate-600/50">
                                      {p}
                                   </span>
                               ))}
                            </div>
                         </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </div>
        )}

        {activeTab === 'bulletin' && userRole === 'master' && (() => {
          const rawPoolCode = (openWinnersMap as any)[-998];
          const rightPoolTab: 'paket72' | 'uydu' | 'manuel' =
            rawPoolCode === 4 ? 'paket72' : rawPoolCode === 2 ? 'uydu' : 'manuel';

          const setRightPoolTab = (tab: 'paket72' | 'uydu' | 'manuel') => {
            const code = tab === 'paket72' ? 4 : tab === 'uydu' ? 2 : 3;
            setOpenWinnersMap((prev: any) => ({ ...prev, [-998]: code }));
            if (tab === 'uydu' || tab === 'manuel') {
              setMobileFactoryTab(tab);
            }
          };

          const allFotmobCategories = Object.keys(dynamicLigHavuzu).sort((a, b) =>
            a.localeCompare(b, 'tr')
          );

          const activeManuelTeams = getEffectiveFotmobTeams(
            manuelLig,
            dynamicLigHavuzu,
            manuelSearchAllPool
          );

          const qNorm = manuelTeamSearch
            .trim()
            .toLocaleUpperCase('tr-TR')
            .replace(/İ/g, 'I')
            .replace(/Ş/g, 'S')
            .replace(/Ğ/g, 'G')
            .replace(/Ü/g, 'U')
            .replace(/Ö/g, 'O')
            .replace(/Ç/g, 'C');

          const filteredManuelTeams = !qNorm
            ? activeManuelTeams
            : activeManuelTeams.filter((t) =>
                t
                  .toLocaleUpperCase('tr-TR')
                  .replace(/İ/g, 'I')
                  .replace(/Ş/g, 'S')
                  .replace(/Ğ/g, 'G')
                  .replace(/Ü/g, 'U')
                  .replace(/Ö/g, 'O')
                  .replace(/Ç/g, 'C')
                  .includes(qNorm)
              );

          return (
          <div className="animate-fade-in">
             {/* ÜST BAŞLIK + 72 MAÇ PAKETİ / UYDU / MANUEL SEKMELERİ + HAFTA SEÇİCİ */}
             <div className="flex flex-wrap items-center justify-between gap-2 mb-3 border-b border-slate-800 pb-3">
                <h2 className="text-lg sm:text-xl font-black text-indigo-400 flex items-center gap-2">
                    <span className="text-2xl">🏭</span> BÜLTEN FABRİKASI (FOTMOB)
                </h2>

                <div className="flex flex-wrap items-center gap-2">
                   <div className="hidden xl:flex items-center gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
                      <button
                        type="button"
                        onClick={() => setRightPoolTab('paket72')}
                        className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                          rightPoolTab === 'paket72'
                            ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow-[0_0_14px_rgba(245,158,11,0.5)]'
                            : 'text-amber-300 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        ⚡ 72 MAÇ (3 BÜLTEN)
                      </button>
                      <button
                        type="button"
                        onClick={() => setRightPoolTab('uydu')}
                        className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                          rightPoolTab === 'uydu'
                            ? 'bg-cyan-600 text-white shadow-[0_0_12px_rgba(8,145,178,0.45)]'
                            : 'text-slate-300 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        📡 UYDU ({apiHavuz.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setRightPoolTab('manuel')}
                        className={`px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                          rightPoolTab === 'manuel'
                            ? 'bg-fuchsia-600 text-white shadow-[0_0_12px_rgba(192,38,211,0.45)]'
                            : 'text-slate-300 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        ⏳ MANUEL (FOTMOB HAVUZU)
                      </button>
                   </div>

                   {rightPoolTab !== 'paket72' && (
                     <select value={bulletinWeek} onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setBulletinWeek(Number(e.target.value))} className="bg-indigo-950 text-indigo-300 font-bold px-3 py-1.5 rounded-lg text-xs sm:text-sm outline-none border border-indigo-700/50 cursor-pointer">
                        {[...Array(100)].map((_: any, i: number) => <option key={`bw-${i+1}`} value={i+1}>{i+1}. HAFTA</option>)}
                     </select>
                   )}
                </div>
             </div>

             {/* MOBİL/TABLET HIZLI GEÇİŞ ÇUBUĞU (72 MAÇ | HEDEF | UYDU | MANUEL) */}
             <div className="grid grid-cols-4 gap-1.5 mb-4 xl:hidden sticky top-2 z-40 bg-slate-950/95 p-1.5 rounded-xl border border-slate-800 shadow-lg backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setRightPoolTab('paket72')}
                  className={`py-2 px-1.5 rounded-lg text-[10px] font-black uppercase tracking-tight border cursor-pointer ${
                    rightPoolTab === 'paket72'
                      ? 'bg-amber-500 text-slate-950 border-amber-300'
                      : 'bg-slate-900 text-amber-300 border-slate-800'
                  }`}
                >
                  ⚡ 72 MAÇ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (rightPoolTab === 'paket72') {
                      setOpenWinnersMap((prev: any) => ({ ...prev, [-998]: 3 }));
                    }
                    setMobileFactoryTab('hedef');
                  }}
                  className={`py-2 px-1.5 rounded-lg text-[10px] font-black uppercase tracking-tight border cursor-pointer ${
                    rightPoolTab !== 'paket72' && mobileFactoryTab === 'hedef'
                      ? 'bg-emerald-700 text-white border-emerald-400'
                      : 'bg-slate-900 text-emerald-400 border-slate-800'
                  }`}
                >
                  📝 ({secilenMaclar.filter((m: any) => m !== null).length}/24)
                </button>
                <button
                  type="button"
                  onClick={() => setRightPoolTab('uydu')}
                  className={`py-2 px-1.5 rounded-lg text-[10px] font-black uppercase tracking-tight border cursor-pointer ${
                    rightPoolTab === 'uydu' && mobileFactoryTab !== 'hedef'
                      ? 'bg-cyan-700 text-white border-cyan-400'
                      : 'bg-slate-900 text-slate-300 border-slate-800'
                  }`}
                >
                  📡 UYDU
                </button>
                <button
                  type="button"
                  onClick={() => setRightPoolTab('manuel')}
                  className={`py-2 px-1.5 rounded-lg text-[10px] font-black uppercase tracking-tight border cursor-pointer ${
                    rightPoolTab === 'manuel' && mobileFactoryTab !== 'hedef'
                      ? 'bg-fuchsia-700 text-white border-fuchsia-400'
                      : 'bg-slate-900 text-slate-300 border-slate-800'
                  }`}
                >
                  ⏳ MANUEL
                </button>
             </div>

             {/* 72 MAÇLIK HAFTA SONU 3'LÜ BÜLTEN MOTORU */}
             {rightPoolTab === 'paket72' && (
               <Weekend72BulletinBuilder
                 defaultStartWeek={bulletinWeek}
                 dynamicLigHavuzu={dynamicLigHavuzu}
                 toOfficialApiLeagueName={toOfficialApiLeagueName}
                 onLoadWeekToSingleEditor={(wk) => {
                   setBulletinWeek(wk);
                   setRightPoolTab('manuel');
                   setMobileFactoryTab('hedef');
                 }}
               />
             )}

             {/* ANA ÇALIŞMA İSKELETİ: SOLDA HEDEF BÜLTEN | SAĞDA UYDU VEYA FOTMOB MANUEL */}
             <div className={`${rightPoolTab === 'paket72' ? 'hidden' : 'flex'} flex-col xl:flex-row items-start gap-5`}>

                {/* SAĞ SEKME 1: 📡 UYDU MAÇ HAVUZU */}
                <div className={`${mobileFactoryTab !== 'hedef' && rightPoolTab === 'uydu' ? 'flex' : 'hidden'} xl:order-2 flex-1 w-full bg-slate-900 border border-slate-700 rounded-xl p-3 sm:p-4 shadow-xl flex-col min-h-[70vh] xl:h-[85vh]`}>
                    <div className="flex flex-col sm:flex-row justify-between items-center mb-2 gap-3">
                        <h3 className="font-black text-cyan-400 flex items-center gap-2"><span className="text-lg">📡</span> UYDU MAÇ HAVUZU</h3>
                        <button 
                            type="button"
                            onClick={() => setIsApiFilterOpen(!isApiFilterOpen)}
                            className="bg-slate-800 hover:bg-slate-700 text-cyan-400 text-[10px] font-bold px-3 py-1.5 rounded border border-slate-600 transition-all shadow-sm cursor-pointer"
                        >
                            {isApiFilterOpen ? '⚙️ FİLTRELERİ GİZLE ▲' : '⚙️ FİLTRELERİ GÖSTER ▼'}
                        </button>
                    </div>

                    {isApiFilterOpen && (
                        <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 mb-3 flex flex-col gap-2 shadow-inner animate-fade-in">
                           <div className="text-[10px] font-black tracking-widest text-slate-500 mb-1 flex items-center gap-1">
                              <span>⚙️</span> API RADAR FİLTRELERİ
                           </div>
                           
                           <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                              <div className="flex flex-col gap-1">
                                 <label className="text-[10px] font-bold text-slate-400 uppercase">İlk Gün</label>
                                 <select value={havuzBaslangicTarihi} onChange={(e: React.ChangeEvent<HTMLSelectElement>)=>setHavuzBaslangicTarihi(e.target.value)} className="w-full bg-slate-900 border border-slate-700 text-cyan-400 text-[11px] p-2 rounded outline-none font-bold">
                                    {currentWeekDates.map((d: any)=><option key={`start-${d}`} value={d}>{d}</option>)}
                                 </select>
                              </div>
                              <div className="flex flex-col gap-1">
                                 <label className="text-[10px] font-bold text-slate-400 uppercase">Son Gün</label>
                                 <select value={havuzBitisTarihi} onChange={(e: React.ChangeEvent<HTMLSelectElement>)=>setHavuzBitisTarihi(e.target.value)} className="w-full bg-slate-900 border border-slate-700 text-cyan-400 text-[11px] p-2 rounded outline-none font-bold">
                                    {currentWeekDates.map((d: any)=><option key={`end-${d}`} value={d}>{d}</option>)}
                                 </select>
                              </div>
                              <div className="flex flex-col gap-1">
                                 <label className="text-[10px] font-bold text-slate-400 uppercase">Hangi Saatten İtibaren?</label>
                                 <input type="time" value={havuzBaslangicSaati} onChange={(e: React.ChangeEvent<HTMLInputElement>)=>setHavuzBaslangicSaati(e.target.value)} className="w-full bg-slate-900 border border-slate-700 text-amber-500 text-[11px] p-2 rounded outline-none font-bold cursor-pointer" />
                              </div>
                              <div className="flex flex-col gap-1">
                                 <label className="text-[10px] font-bold text-slate-400 uppercase">Hangi Saate Kadar?</label>
                                 <input type="time" value={havuzBitisSaati} onChange={(e: React.ChangeEvent<HTMLInputElement>)=>setHavuzBitisSaati(e.target.value)} className="w-full bg-slate-900 border border-slate-700 text-amber-500 text-[11px] p-2 rounded outline-none font-bold cursor-pointer" />
                              </div>
                           </div>

                           <div className="mt-3 border-t border-slate-800 pt-3">
                              <label className="text-[10px] font-bold text-emerald-400 uppercase mb-2 block tracking-widest">🏆 LİG FİLTRELERİ <span className="text-slate-500 font-normal">(Boş bırakırsanız tüm dünyayı çeker)</span></label>
                              <div className="flex flex-wrap gap-2">
                                 {POPULER_LIG_SECENEKLERI.map((lig: any) => {
                                    const isActive = seciliLigFiltreleri.includes(lig.id);
                                    return (
                                       <button
                                          key={lig.id}
                                          type="button"
                                          onClick={() => toggleLigFiltresi(lig.id)}
                                          className={`px-3 py-1.5 rounded-lg text-[10px] font-black tracking-wider transition-all border cursor-pointer ${
                                             isActive 
                                             ? 'bg-emerald-900/80 text-emerald-300 border-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]' 
                                             : 'bg-slate-900 text-slate-500 border-slate-700 hover:border-slate-500 hover:text-slate-300'
                                          }`}
                                       >
                                          {lig.ad}
                                       </button>
                                    )
                                 })}
                                 
                                 {customLeagueFilters.map((lig: any) => {
                                    const isActive = seciliLigFiltreleri.includes(lig.id);
                                    return (
                                       <div key={lig.id} className="relative group flex">
                                         <button
                                            type="button"
                                            onClick={() => toggleLigFiltresi(lig.id)}
                                            className={`px-3 py-1.5 rounded-l-lg text-[10px] font-black tracking-wider transition-all border-y border-l cursor-pointer ${
                                               isActive 
                                               ? 'bg-fuchsia-900/80 text-fuchsia-300 border-fuchsia-500 shadow-[0_0_8px_rgba(192,38,211,0.5)]' 
                                               : 'bg-slate-900 text-slate-400 border-slate-700 hover:border-slate-500 hover:text-slate-200'
                                            }`}
                                         >
                                            {lig.ad}
                                         </button>
                                         <button 
                                            type="button"
                                            onClick={(e: React.MouseEvent<HTMLButtonElement>) => handleRemoveCustomFilter(lig.id, e)}
                                            className={`px-2 py-1.5 rounded-r-lg border-y border-r transition-all flex items-center justify-center cursor-pointer ${
                                                isActive
                                                ? 'bg-fuchsia-900/80 border-fuchsia-500 text-fuchsia-400 hover:text-rose-400 hover:bg-fuchsia-950'
                                                : 'bg-slate-900 border-slate-700 text-slate-600 hover:text-rose-400 hover:bg-slate-800'
                                            }`}
                                            title="Bu filtreyi kalıcı olarak sil"
                                         >
                                            ✖
                                         </button>
                                       </div>
                                    )
                                 })}
                              </div>
                              
                              <div className="flex flex-col gap-1 mt-4 border-t border-slate-800 pt-3">
                                 <label className="text-[10px] font-bold text-slate-400 uppercase">KENDİ LİG FİLTRENİ OLUŞTUR VE KAYDET</label>
                                 <div className="flex gap-2 w-full sm:w-2/3">
                                   <input 
                                      type="text" 
                                      value={ozelLigFiltresi} 
                                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setOzelLigFiltresi(e.target.value)} 
                                      onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') { e.preventDefault(); handleOzelLigKaydet(); } }}
                                      placeholder="Lig veya ülke adı yazın..."
                                      className="flex-1 bg-slate-900 border border-slate-700 text-cyan-400 text-[11px] p-2 rounded outline-none font-bold placeholder:text-slate-600"
                                   />
                                   <button 
                                      type="button"
                                      onClick={handleOzelLigKaydet}
                                      className="bg-fuchsia-700 hover:bg-fuchsia-600 text-white font-black px-4 py-2 rounded text-[10px] tracking-widest shadow-md transition-all whitespace-nowrap cursor-pointer"
                                   >
                                      BUTON OLARAK EKLE
                                   </button>
                                 </div>
                              </div>
                           </div>
                        </div>
                    )}

                    <button
                        type="button"
                        onClick={fetchHaftalikHavuz}
                        disabled={isHavuzLoading}
                        className="bg-cyan-700 hover:bg-cyan-600 disabled:bg-slate-700 text-white font-black tracking-widest text-xs px-5 py-3 rounded-lg shadow-[0_0_15px_rgba(8,145,178,0.5)] transition-all flex items-center gap-2 w-full justify-center mb-3 cursor-pointer"
                    >
                        {isHavuzLoading ? (
                            <>⏳ UYDU TARANIYOR VE FİLTRELENİYOR...</>
                        ) : (
                            <>🛰️ FİLTREYE UYGUN MAÇLARI ÇEK</>
                        )}
                    </button>

                    <div className="flex-1 overflow-y-auto custom-scrollbar pr-2 space-y-2">
                        {apiHavuz.length === 0 && !isHavuzLoading && (
                            <div className="flex flex-col items-center justify-center h-full text-slate-500 opacity-60">
                                <span className="text-6xl mb-4">📡</span>
                                <span className="text-sm font-bold tracking-widest text-center">HAVUZ BOŞ.<br/>YUKARIDAKİ FİLTRELERİ AYARLAYIP &quot;ÇEK&quot; BUTONUNA BASIN.</span>
                            </div>
                        )}
                        {apiHavuz.map((mac: any) => {
                            const isSelected = secilenMaclar.some((m: any) => m && m.fixture_id === mac.fixture_id);
                            const secimSirasi = secilenMaclar.findIndex((m: any) => m && m.fixture_id === mac.fixture_id) + 1;
                            return (
                                <div
                                    key={`havuz-${mac.fixture_id}`}
                                    onClick={() => toggleHavuzMac(mac)}
                                    className={`p-3 rounded-lg border cursor-pointer transition-all flex justify-between items-center ${
                                        isSelected
                                            ? 'bg-emerald-950/40 border-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.3)]'
                                            : 'bg-slate-950 border-slate-700 hover:border-cyan-500 hover:bg-slate-800'
                                    }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className={`w-8 h-8 rounded-md flex items-center justify-center font-black text-sm shadow-inner transition-colors ${isSelected ? 'bg-emerald-500 text-black shadow-[0_0_10px_rgba(16,185,129,0.8)]' : 'bg-slate-800 text-slate-400'}`}>
                                            {isSelected ? secimSirasi : '+'}
                                        </div>
                                        <div>
                                            <div className={`font-black text-sm ${isSelected ? 'text-emerald-400' : 'text-slate-200'}`}>
                                                {mac.home_team} - {mac.away_team}
                                            </div>
                                            <div className="text-[10px] text-slate-400 font-bold tracking-wider mt-0.5">
                                                <span className="text-cyan-500">{mac.date}</span> | <span className="text-amber-500">{mac.time}</span> | <span className="text-fuchsia-400">{toOfficialApiLeagueName(mac.league_name, mac.country)}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>

                {/* SAĞ SEKME 2: ⏳ MANUEL (TAM FOTMOB KULÜP & MİLLİ TAKIM HAVUZU İŞLENMİŞ) */}
                <div className={`${mobileFactoryTab !== 'hedef' && rightPoolTab === 'manuel' ? 'flex' : 'hidden'} xl:order-2 flex-1 w-full flex-col gap-4 xl:h-[85vh] xl:overflow-y-auto custom-scrollbar pr-0 xl:pr-2`}>

                   {/* 1. AÇILIR-KAPANIR FOTMOB LİG & TAKIM HAVUZU YÖNETİMİ */}
                   <div className="bg-slate-900 border border-cyan-500/35 rounded-xl overflow-hidden shadow-xl shrink-0">
                      <button
                        type="button"
                        onClick={() => setIsFotmobPoolManagerOpen((p) => !p)}
                        className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-800/60 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-lg">⚙️</span>
                          <span className="font-black text-xs sm:text-sm text-cyan-300 uppercase tracking-wider">
                            FOTMOB LİG & TAKIM HAVUZU YÖNETİMİ (YENİ LİG / TAKIM EKLE)
                          </span>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-700 text-[10px] font-black text-cyan-300">
                          {isFotmobPoolManagerOpen ? 'KAPAT ▲' : 'DÜZENLE ▼'}
                        </span>
                      </button>

                      {isFotmobPoolManagerOpen && (
                        <div className="p-4 border-t border-slate-800 flex flex-col gap-4 animate-fade-in">
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                1. FotMob Lig Kategorisi Seç veya Yeni FotMob Ligi Oluştur
                              </label>
                              <button
                                type="button"
                                onClick={handleRestoreFotmobDefaults}
                                className="text-[10px] font-black text-emerald-400 hover:text-emerald-300 underline cursor-pointer"
                              >
                                🔄 Resmi FotMob Havuzunu Tamamla
                              </button>
                            </div>

                            <div className="flex flex-wrap gap-2 mb-2">
                              <select
                                value={selectedManageLeague}
                                onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                                  setSelectedManageLeague(e.target.value);
                                  setNewLeagueNameInput('');
                                }}
                                className="flex-1 min-w-[200px] bg-slate-950 border border-slate-700 text-cyan-400 font-bold px-3 py-2 rounded-lg outline-none text-xs cursor-pointer"
                              >
                                <option value="">-- FOTMOB LİGİ SEÇ VEYA YENİ EKLE --</option>
                                <option value="YENI_LIG">➕ YENİ FOTMOB LİG KATEGORİSİ OLUŞTUR</option>
                                {allFotmobCategories.map((c) => (
                                  <option key={`managelig-${c}`} value={c}>
                                    {c} ({getEffectiveFotmobTeams(c, dynamicLigHavuzu, false).length} Takım)
                                  </option>
                                ))}
                              </select>

                              {selectedManageLeague &&
                                selectedManageLeague !== 'YENI_LIG' &&
                                dynamicLigHavuzu[selectedManageLeague] && (
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleRenameOrTransferLeague(selectedManageLeague)}
                                      className="bg-amber-600 hover:bg-amber-500 text-slate-950 font-black px-2.5 py-2 rounded-lg text-[10px] uppercase shadow-md cursor-pointer"
                                    >
                                      ✏️ AD DEĞİŞTİR / TAŞI
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteLeague(selectedManageLeague)}
                                      className="bg-rose-700 hover:bg-rose-600 text-white font-black px-2.5 py-2 rounded-lg text-[10px] uppercase shadow-md cursor-pointer"
                                    >
                                      🗑️ SİL
                                    </button>
                                  </div>
                                )}
                            </div>

                            {selectedManageLeague === 'YENI_LIG' && (
                              <input
                                type="text"
                                value={newLeagueNameInput}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                                  setNewLeagueNameInput(e.target.value)
                                }
                                placeholder="Yeni FotMob Lig / Turnuva Adı (Örn: Copa Libertadores)"
                                className="w-full bg-slate-950 border border-cyan-600 text-cyan-300 font-bold px-3 py-2 rounded-lg outline-none text-xs"
                              />
                            )}
                          </div>

                          <form onSubmit={handleAddLocalTeam} className="border-t border-slate-800 pt-3">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">
                              2. Seçili FotMob Kategorisine Yeni Kulüp veya Milli Takım Ekle
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={newTeamName}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                                  setNewTeamName(e.target.value)
                                }
                                className="flex-1 bg-slate-950 border border-slate-700 text-cyan-300 font-bold px-3 py-2 rounded-lg outline-none text-xs"
                                placeholder="FotMob Takım Adı (Örn: Göztepe, Real Betis, Türkiye)"
                                disabled={!selectedManageLeague && !newLeagueNameInput}
                              />
                              <button
                                type="submit"
                                disabled={!selectedManageLeague && !newLeagueNameInput}
                                className="bg-cyan-700 hover:bg-cyan-600 disabled:bg-slate-700 text-white font-black tracking-widest text-[10px] px-4 py-2 rounded-lg uppercase cursor-pointer"
                              >
                                + HAVUZA EKLE
                              </button>
                            </div>
                          </form>

                          {selectedManageLeague &&
                            selectedManageLeague !== 'YENI_LIG' &&
                            (dynamicLigHavuzu[selectedManageLeague] || []).length > 0 && (
                              <div className="border-t border-slate-800 pt-3">
                                <div className="text-[10px] font-bold text-slate-400 uppercase mb-2 flex justify-between">
                                  <span>{selectedManageLeague} Kayıtlı Takımları</span>
                                  <span>{dynamicLigHavuzu[selectedManageLeague].length} Takım</span>
                                </div>
                                <div className="max-h-36 overflow-y-auto custom-scrollbar flex flex-wrap gap-1.5 pr-1">
                                  {dynamicLigHavuzu[selectedManageLeague].map((tName) => (
                                    <span
                                      key={tName}
                                      className="inline-flex items-center gap-1.5 bg-slate-950 border border-slate-800 px-2.5 py-1 rounded-lg text-[10.5px] font-bold text-slate-200"
                                    >
                                      <span>{tName}</span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleDeleteLocalTeam(selectedManageLeague, tName)
                                        }
                                        className="text-rose-400 hover:text-rose-300 font-black cursor-pointer"
                                        title="Takımı Sil"
                                      >
                                        ✕
                                      </button>
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                        </div>
                      )}
                   </div>

                   {/* 2. ANA FOTMOB MANUEL MAÇ HAVUZU (ELLE TEK TEK BÜLTENE ATAMA) */}
                   <div className="bg-slate-900 border border-fuchsia-500/40 rounded-xl p-4 shadow-xl flex-1 flex flex-col gap-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                         <h3 className="font-black text-fuchsia-400 flex items-center gap-2 text-sm sm:text-base">
                            <span className="text-xl">⚽</span> MANUEL MAÇ HAVUZU (FOTMOB TEK TEK ATAMA)
                         </h3>

                         {/* HEDEF SIRA SEÇİCİ: OTOMATİK İLK BOŞ VEYA 1..24 İSTEDİĞİN MAÇ */}
                         <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-black text-slate-400 uppercase">ATAMA SIRASI:</span>
                            <select
                              value={manuelTargetSlot}
                              onChange={(e) => setManuelTargetSlot(Number(e.target.value))}
                              className="bg-slate-950 border border-fuchsia-500/50 text-fuchsia-300 font-black px-2.5 py-1.5 rounded-lg text-xs outline-none cursor-pointer"
                            >
                              <option value={0}>⚡ Otomatik İlk Boş Sıra</option>
                              {[...Array(24)].map((_, idx) => (
                                <option key={`slot-${idx + 1}`} value={idx + 1}>
                                  {idx + 1}. Maç {secilenMaclar[idx] ? '(Dolu - Üzerine Yaz)' : '(Boş)'}
                                </option>
                              ))}
                            </select>
                         </div>
                      </div>

                      <form onSubmit={handleManuelMacEkle} className="flex flex-col gap-3.5">
                         {/* 1. SATIR: FOTMOB LİG KATEGORİSİ + TARİH + SAAT */}
                         <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                            <div className="sm:col-span-6">
                               <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">
                                  1. FOTMOB LİG / TURNUVA SEÇİN
                               </label>
                               <select
                                 value={manuelLig}
                                 onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                                    setManuelLig(e.target.value);
                                    setManuelEv('');
                                    setManuelDep('');
                                    setManuelTeamSearch('');
                                 }}
                                 className="w-full bg-slate-950 border border-slate-700 focus:border-fuchsia-400 text-white font-bold px-3 py-2.5 rounded-lg outline-none text-xs cursor-pointer"
                               >
                                  <option value="">-- FOTMOB LİG / KUPA / MİLLİ TURNUVA SEÇİN --</option>
                                  {allFotmobCategories.map((c) => (
                                    <option key={`manlig-${c}`} value={c}>
                                      {c}
                                    </option>
                                  ))}
                               </select>
                            </div>

                            <div className="sm:col-span-3">
                               <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">
                                  TARİH
                               </label>
                               <select
                                 value={manuelTarih}
                                 onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                                   setManuelTarih(e.target.value)
                                 }
                                 className="w-full bg-slate-950 border border-slate-700 text-cyan-400 font-bold px-2.5 py-2.5 rounded-lg outline-none text-xs cursor-pointer"
                               >
                                  {currentWeekDates.map((d: any) => (
                                    <option key={`mandate-${d}`} value={d}>
                                      📅 {d}
                                    </option>
                                  ))}
                               </select>
                            </div>

                            <div className="sm:col-span-3">
                               <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1 block">
                                  SAAT
                               </label>
                               <input
                                 type="time"
                                 value={manuelSaat}
                                 onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                                   setManuelSaat(e.target.value)
                                 }
                                 className="w-full bg-slate-950 border border-slate-700 text-amber-400 font-bold px-2.5 py-2 rounded-lg outline-none text-xs cursor-pointer"
                               />
                            </div>
                         </div>

                         {/* 2. SATIR: EV SAHİBİ & DEPLASMAN SEÇİMİ (LİSTEDEN SEÇ VEYA AŞAĞIDAN TIKLA) */}
                         <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-end gap-2">
                            <div>
                               <label className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest mb-1 block">
                                  2. EV SAHİBİ (FOTMOB)
                               </label>
                               <select
                                 value={manuelEv}
                                 onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                                   setManuelEv(e.target.value)
                                 }
                                 disabled={!manuelLig && !manuelSearchAllPool}
                                 className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-400 text-emerald-300 font-black px-3 py-2.5 rounded-lg outline-none text-xs sm:text-sm disabled:opacity-50 cursor-pointer"
                               >
                                  <option value="">-- EV SAHİBİ SEÇ --</option>
                                  {activeManuelTeams.map((t) => (
                                    <option key={`ev-${t}`} value={t}>
                                      {t}
                                    </option>
                                  ))}
                               </select>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                const tmp = manuelEv;
                                setManuelEv(manuelDep);
                                setManuelDep(tmp);
                              }}
                              title="Ev Sahibi ile Deplasmanı Yer Değiştir"
                              className="px-3 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-black text-amber-300 cursor-pointer"
                            >
                              ⇄
                            </button>

                            <div>
                               <label className="text-[10px] font-bold text-fuchsia-400 uppercase tracking-widest mb-1 block">
                                  3. DEPLASMAN (FOTMOB)
                               </label>
                               <select
                                 value={manuelDep}
                                 onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                                   setManuelDep(e.target.value)
                                 }
                                 disabled={!manuelLig && !manuelSearchAllPool}
                                 className="w-full bg-slate-950 border border-slate-700 focus:border-fuchsia-400 text-fuchsia-300 font-black px-3 py-2.5 rounded-lg outline-none text-xs sm:text-sm disabled:opacity-50 cursor-pointer"
                               >
                                  <option value="">-- DEPLASMAN SEÇ --</option>
                                  {activeManuelTeams.map((t) => (
                                    <option key={`dep-${t}`} value={t}>
                                      {t}
                                    </option>
                                  ))}
                               </select>
                            </div>
                         </div>

                         <button
                           type="submit"
                           disabled={!manuelLig || !manuelEv || !manuelDep}
                           className="w-full bg-fuchsia-600 hover:bg-fuchsia-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-black tracking-widest text-xs px-4 py-3.5 rounded-xl shadow-[0_0_15px_rgba(192,38,211,0.4)] transition-all uppercase cursor-pointer"
                         >
                            {manuelTargetSlot > 0
                              ? `🚀 ${manuelTargetSlot}. MAÇ SIRASINA ATA (${manuelEv || '...'} - ${manuelDep || '...'})`
                              : `🚀 BÜLTENE TEK TEK ATA (${manuelEv || '...'} - ${manuelDep || '...'})`}
                         </button>
                      </form>

                      {/* 3. HIZLI ARAMA & LOGOLU FOTMOB TAKIM SEÇİM PANELİ (1. TIK EV -> 2. TIK DEPLASMAN) */}
                      <div className="pt-3 border-t border-slate-800 flex flex-col gap-2.5 flex-1 min-h-[220px]">
                         <div className="flex flex-wrap items-center justify-between gap-2">
                            <input
                              type="text"
                              value={manuelTeamSearch}
                              onChange={(e) => setManuelTeamSearch(e.target.value)}
                              placeholder="🔍 FotMob kulüp veya milli takım ara (Örn: Göztepe, Betis, Türkiye, Bodø)..."
                              className="flex-1 min-w-[210px] bg-slate-950 border border-slate-700 focus:border-fuchsia-400 rounded-xl px-3 py-2 text-xs font-bold text-white outline-none"
                            />

                            <div className="flex flex-wrap items-center gap-2">
                               <label className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-slate-300 bg-slate-950 border border-slate-800 px-2.5 py-1.5 rounded-lg cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={manuelSearchAllPool}
                                    onChange={(e) => setManuelSearchAllPool(e.target.checked)}
                                    className="accent-cyan-500 cursor-pointer"
                                  />
                                  <span>Tüm Dünyada Ara</span>
                               </label>

                               <label className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-emerald-300 bg-slate-950 border border-emerald-500/30 px-2.5 py-1.5 rounded-lg cursor-pointer select-none">
                                  <input
                                    type="checkbox"
                                    checked={manuelQuickAutoAssign}
                                    onChange={(e) => setManuelQuickAutoAssign(e.target.checked)}
                                    className="accent-emerald-500 cursor-pointer"
                                  />
                                  <span>⚡ 2. Tıkta Direkt Bültene Ata</span>
                               </label>
                            </div>
                         </div>

                         {!manuelLig && !manuelSearchAllPool ? (
                            <div className="flex-1 flex items-center justify-center text-center text-xs font-bold text-slate-500 bg-slate-950/50 border border-slate-800/80 rounded-xl p-6">
                               Yukarıdan bir FotMob ligi veya milli turnuva seçtiğinizde takımlar burada logolarıyla açılır.
                            </div>
                         ) : (
                            <div className="max-h-[290px] overflow-y-auto custom-scrollbar bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 flex flex-wrap gap-1.5 content-start">
                               {filteredManuelTeams.map((team) => {
                                  const isHomePicked = manuelEv === team;
                                  const isAwayPicked = manuelDep === team;
                                  const logo = getClubLogoUrl(team);

                                  return (
                                    <button
                                      key={`chip-${team}`}
                                      type="button"
                                      onClick={() => {
                                         if (isHomePicked) {
                                            setManuelEv('');
                                            return;
                                         }
                                         if (isAwayPicked) {
                                            setManuelDep('');
                                            return;
                                         }
                                         if (!manuelEv) {
                                            setManuelEv(team);
                                            return;
                                         }
                                         if (manuelQuickAutoAssign) {
                                            assignManualMatchToSlot(
                                              manuelEv,
                                              team,
                                              manuelLig || 'Süper Lig'
                                            );
                                         } else {
                                            setManuelDep(team);
                                         }
                                      }}
                                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                                         isHomePicked
                                           ? 'bg-emerald-600 text-white border-emerald-300 shadow'
                                           : isAwayPicked
                                           ? 'bg-fuchsia-600 text-white border-fuchsia-300 shadow'
                                           : 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700/80'
                                      }`}
                                    >
                                       {logo && (
                                         <img
                                           src={logo}
                                           alt=""
                                           className="w-4 h-4 object-contain shrink-0"
                                           loading="lazy"
                                         />
                                       )}
                                       <span>{team}</span>
                                       {isHomePicked && (
                                         <span className="text-[9px] font-black bg-black/30 px-1 rounded">
                                           EV
                                         </span>
                                       )}
                                       {isAwayPicked && (
                                         <span className="text-[9px] font-black bg-black/30 px-1 rounded">
                                           DEP
                                         </span>
                                       )}
                                    </button>
                                  );
                               })}
                            </div>
                         )}
                      </div>
                   </div>
                </div>

                {/* SOL SÜTUN (xl:order-1): SABİT HEDEF BÜLTEN */}
                <div className={`${mobileFactoryTab === 'hedef' ? 'flex' : 'hidden xl:flex'} xl:order-1 w-full xl:w-[410px] shrink-0 bg-slate-900 border border-indigo-500/45 rounded-xl p-3 sm:p-4 shadow-2xl flex-col min-h-[70vh] xl:h-[85vh]`}>
                    <div className="flex justify-between items-center mb-3 pb-2 border-b border-slate-800">
                        <h3 className="font-black text-indigo-400 flex items-center gap-2">
                            <span className="text-lg">📝</span> {bulletinWeek}. HAFTA HEDEF BÜLTEN
                        </h3>
                        <div className="text-lg font-black bg-slate-950 px-3 py-1 rounded-lg border border-slate-800">
                            <span className={secilenMaclar.filter((m: any) => m !== null).length === 24 ? "text-emerald-500 drop-shadow-[0_0_8px_rgba(16,185,129,0.8)]" : "text-amber-500"}>
                                {secilenMaclar.filter((m: any) => m !== null).length}
                            </span>
                            <span className="text-slate-600"> / 24</span>
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto custom-scrollbar pr-1.5 space-y-2 mb-3">
                        {secilenMaclar.map((mac: any, idx: number) => {
                            if (!mac) {
                                return (
                                    <div
                                      key={`secilen-bos-${idx}`}
                                      onClick={() => {
                                        setRightPoolTab('manuel');
                                        setManuelTargetSlot(idx + 1);
                                      }}
                                      title="Bu sıraya manuel maç atamak için tıkla"
                                      className={`p-2 rounded-lg border border-dashed flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                                        manuelTargetSlot === idx + 1
                                          ? 'bg-fuchsia-950/30 border-fuchsia-400'
                                          : 'bg-slate-950/50 border-slate-800 hover:border-slate-600'
                                      }`}
                                    >
                                        <div className="flex items-center gap-3">
                                          <span className="bg-slate-900 text-slate-500 border border-slate-700 font-black text-[10px] w-5 h-5 flex items-center justify-center rounded">{idx + 1}</span>
                                          <span className="text-slate-500 font-bold text-[10px] italic">
                                            {manuelTargetSlot === idx + 1 ? '🎯 SEÇİLİ HEDEF SIRA' : 'BOŞ KONTENJAN (Atamak için tıkla)'}
                                          </span>
                                        </div>
                                    </div>
                                );
                            }

                            const isManuel = String(mac.fixture_id).startsWith('manuel-');
                            const allKnownCats = Array.from(
                                new Set([
                                    ...Object.keys(dynamicLigHavuzu),
                                    mac.category,
                                    mac.league_name
                                ].filter(Boolean))
                            ).sort((a: any, b: any) => String(a).localeCompare(String(b), 'tr'));

                            const shiftCardDate = (rawDate: string, deltaDays: number): string => {
                                const parts = String(rawDate || '').trim().split('.');
                                if (parts.length === 3) {
                                    const d = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]), 12, 0, 0);
                                    if (!isNaN(d.getTime())) {
                                        d.setDate(d.getDate() + deltaDays);
                                        const dd = String(d.getDate()).padStart(2, '0');
                                        const mm = String(d.getMonth() + 1).padStart(2, '0');
                                        return `${dd}.${mm}.${d.getFullYear()}`;
                                    }
                                }
                                return rawDate;
                            };

                            const getShortDayTr = (rawDate: string): string => {
                                const parts = String(rawDate || '').trim().split('.');
                                if (parts.length === 3) {
                                    const d = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]), 12, 0, 0);
                                    if (!isNaN(d.getTime())) {
                                        return ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'][d.getDay()] || '';
                                    }
                                }
                                return '';
                            };

                            const cardDateOptions = Array.from(
                                new Set([mac.date, ...currentWeekDates].filter(Boolean))
                            ).sort((a: any, b: any) => parseDateLocal(String(a)).getTime() - parseDateLocal(String(b)).getTime());

                            return (
                                <div key={`secilen-${idx}`} className={`bg-slate-950 p-2 rounded-lg border flex flex-col gap-1.5 relative group transition-colors ${isManuel ? 'border-amber-500/40 hover:border-amber-400' : 'border-indigo-900/50 hover:border-indigo-500'}`}>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const newSecilen = [...secilenMaclar];
                                            newSecilen[idx] = null; 
                                            setSecilenMaclar(newSecilen);
                                        }}
                                        className="absolute top-1.5 right-1.5 text-rose-400 hover:text-white bg-rose-950/80 hover:bg-rose-600 rounded-full w-5 h-5 flex items-center justify-center font-bold text-[10px] cursor-pointer"
                                        title="Listeden Çıkar"
                                    >
                                        ✖
                                    </button>

                                    <div className="flex items-center gap-2 pr-6">
                                        <span className={`font-black text-[10px] w-5 h-5 shrink-0 flex items-center justify-center rounded border ${isManuel ? 'bg-amber-950 text-amber-300 border-amber-500/50' : 'bg-indigo-950 text-indigo-400 border-indigo-500/50'}`}>{idx + 1}</span>
                                        <span className="text-white font-bold text-[11px] truncate">{mac.home_team} - {mac.away_team}</span>
                                    </div>

                                    <div className="flex items-center gap-1 pl-7">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const newSecilen = [...secilenMaclar];
                                                newSecilen[idx] = {
                                                    ...newSecilen[idx],
                                                    date: shiftCardDate(mac.date || currentWeekDates[0] || '', -1)
                                                };
                                                setSecilenMaclar(newSecilen);
                                            }}
                                            title="1 Gün Geri Al"
                                            className="px-1.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 text-[9px] font-black cursor-pointer shrink-0"
                                        >
                                            ◀
                                        </button>

                                        <select
                                            value={mac.date || ''}
                                            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                                                const newSecilen = [...secilenMaclar];
                                                newSecilen[idx] = { ...newSecilen[idx], date: e.target.value };
                                                setSecilenMaclar(newSecilen);
                                            }}
                                            className="bg-slate-900 border border-cyan-500/40 focus:border-cyan-400 text-cyan-300 text-[9.5px] px-1.5 py-1 rounded outline-none font-bold flex-1 min-w-0 cursor-pointer"
                                        >
                                            {cardDateOptions.map((d: any) => {
                                                const dayLbl = getShortDayTr(String(d));
                                                return (
                                                    <option key={`cdate-${idx}-${d}`} value={d}>
                                                        {d}{dayLbl ? ` (${dayLbl})` : ''}
                                                    </option>
                                                );
                                            })}
                                        </select>

                                        <button
                                            type="button"
                                            onClick={() => {
                                                const newSecilen = [...secilenMaclar];
                                                newSecilen[idx] = {
                                                    ...newSecilen[idx],
                                                    date: shiftCardDate(mac.date || currentWeekDates[0] || '', 1)
                                                };
                                                setSecilenMaclar(newSecilen);
                                            }}
                                            title="1 Gün İleri Al"
                                            className="px-1.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 text-[9px] font-black cursor-pointer shrink-0"
                                        >
                                            ▶
                                        </button>

                                        <input
                                            type="time"
                                            value={mac.time || '20:00'}
                                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                                                const newSecilen = [...secilenMaclar];
                                                newSecilen[idx] = { ...newSecilen[idx], time: e.target.value };
                                                setSecilenMaclar(newSecilen);
                                            }}
                                            className="bg-slate-900 border border-amber-500/40 focus:border-amber-400 text-amber-300 text-[9.5px] px-1.5 py-0.5 rounded outline-none font-bold w-[68px] shrink-0 cursor-pointer"
                                        />
                                    </div>

                                    <div className="flex items-center gap-2 pl-7">
                                        <select
                                            value={mac.category}
                                            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => {
                                                const newSecilen = [...secilenMaclar];
                                                newSecilen[idx] = { ...newSecilen[idx], category: e.target.value };
                                                setSecilenMaclar(newSecilen);
                                            }}
                                            className={`bg-slate-900 border text-[9.5px] px-2 py-1 rounded outline-none font-bold flex-1 cursor-pointer ${mac.category ? 'border-emerald-500/50 text-emerald-400' : 'border-rose-500/50 text-rose-400'}`}
                                        >
                                            <option value="">-- KATEGORİ SEÇ (ZORUNLU) --</option>
                                            {allKnownCats.map((c: any) => (
                                                <option key={`hedef-${idx}-${c}`} value={c}>{c}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <button
                        type="button"
                        onClick={bulteniPatlat}
                        disabled={isPublishing}
                        className={`w-full py-3.5 rounded-xl font-black text-sm tracking-widest uppercase transition-all flex justify-center items-center gap-2 ${
                            secilenMaclar.filter((m: any) => m !== null).length === 24 && !isPublishing
                                ? 'bg-gradient-to-r from-rose-600 to-red-600 text-white shadow-[0_0_20px_rgba(225,29,72,0.6)] hover:scale-[1.02] active:scale-95 cursor-pointer'
                                : 'bg-slate-800 text-slate-400 border border-slate-700 hover:border-slate-500 cursor-pointer'
                        }`}
                    >
                        {isPublishing ? 'MÜHÜRLENİYOR...' : '🚀 PATLAT VE KAYDET'}
                    </button>
                </div>
             </div>
          </div>
          );
        })()}

        {activeTab === 'players' && userRole === 'master' && (() => {
          const dbByUid: Record<string, any> = {};
          dbPlayersList.forEach((p: any) => {
            const u = String(p.username || '').trim();
            if (u) dbByUid[u] = p;
          });

          const allCandidateUids = Array.from(
            new Set([
              ...Object.keys(staticPlayersList),
              ...Object.keys(dbByUid),
              ...Object.keys(officialPlayersMap)
            ])
          ).filter((uid) => uid && uid.toLowerCase() !== 'mankoman' && uid !== '600060');

          const unifiedActivePlayers = allCandidateUids
            .filter((uid) => officialPlayersMap[uid]?.is_active !== false)
            .map((uid) => {
              const dbRow = dbByUid[uid];
              const offRow = officialPlayersMap[uid];
              const sumRow = summaryPointsMap[uid];
              const fallbackAcc: any = (TEST_ACCOUNTS as any)?.[uid];

              const name = String(
                dbRow?.name || offRow?.full_name || staticPlayersList[uid] || fallbackAcc?.name || uid
              ).trim();
              const password = String(
                dbRow?.password || fallbackAcc?.pass || fallbackAcc?.password || ''
              ).trim();
              const masterPts = Number(sumRow?.master_puan || 0);
              const exactHits = Number(sumRow?.tam_isabet || 0);

              return {
                uid,
                name,
                password,
                masterPts,
                exactHits,
                isCustomDb: Boolean(dbRow)
              };
            })
            .sort((a, b) => a.name.localeCompare(b.name, 'tr'));

          const qSearch = playerAdminSearch.trim().toLocaleLowerCase('tr-TR');
          const filteredActiveList = unifiedActivePlayers.filter((p) => {
            if (onlyZeroPointFilter && p.masterPts > 0) return false;
            if (!qSearch) return true;
            return (
              p.name.toLocaleLowerCase('tr-TR').includes(qSearch) ||
              p.uid.toLowerCase().includes(qSearch)
            );
          });

          const zeroPointCount = unifiedActivePlayers.filter((p) => p.masterPts === 0).length;

          return (
            <div className="animate-fade-in">
              <div className="flex flex-col sm:flex-row justify-between items-center mb-6 gap-4 border-b border-slate-800 pb-4">
                <div className="text-center sm:text-left">
                  <h1 className="text-2xl font-black text-fuchsia-400 tracking-tight flex items-center justify-center sm:justify-start gap-3 uppercase">
                    <span className="text-3xl">👥</span> YARIŞMACI YÖNETİMİ &amp; KOLTUK DEVİR
                  </h1>
                  <p className="text-slate-400 text-xs sm:text-sm mt-1">
                    Pasif oyuncuyu ihraç edip yeni ID ile ekleyebilir veya sağdan <strong>✏️ DEVRET</strong> diyerek isim/şifre değiştirebilirsiniz.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* SOL PANEL: YENİ EKLEME VEYA SEÇİLİ YARIŞMACIYI GÜNCELLEME / DEVRETME */}
                <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
                  <div className="flex items-center justify-between mb-5 border-b border-slate-800 pb-3.5 gap-2">
                    <h2 className="text-base sm:text-lg font-black text-fuchsia-400 flex items-center gap-2">
                      <span className="text-xl">{editingPlayerId ? '✏️' : '➕'}</span>
                      <span>
                        {editingPlayerId
                          ? `KOLTUK DEVRET / DÜZENLE (${editingPlayerId})`
                          : 'YENİ YARIŞMACI EKLE'}
                      </span>
                    </h2>

                    {editingPlayerId ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPlayerId(null);
                          setNewPlayerId('');
                          setNewPlayerName('');
                          setNewPlayerPass('');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-black cursor-pointer"
                      >
                        ✕ VAZGEÇ
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={generateUnusedPlayerId}
                        className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[10.5px] font-black cursor-pointer shadow"
                      >
                        🎲 BOŞ ID ÜRET
                      </button>
                    )}
                  </div>

                  <form onSubmit={handleAddNewPlayer} className="flex flex-col gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-400 tracking-widest mb-1.5 ml-1">
                        6 HANELİ YARIŞMACI ID (KULLANICI KODU)
                      </label>
                      <input
                        type="text"
                        value={newPlayerId}
                        readOnly={Boolean(editingPlayerId)}
                        onChange={(e) => setNewPlayerId(e.target.value)}
                        placeholder="Örn: 262790"
                        maxLength={6}
                        className={`w-full bg-slate-950 border border-slate-700 text-slate-200 px-4 py-3 rounded-xl outline-none focus:border-fuchsia-500 font-black tracking-widest shadow-inner ${
                          editingPlayerId ? 'opacity-70 cursor-not-allowed' : ''
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-400 tracking-widest mb-1.5 ml-1">
                        İSİM SOYİSİM
                      </label>
                      <input
                        type="text"
                        value={newPlayerName}
                        onChange={(e) => setNewPlayerName(e.target.value)}
                        placeholder="Örn: FATİH ÖZTÜRK"
                        className="w-full bg-slate-950 border border-slate-700 text-white px-4 py-3 rounded-xl outline-none focus:border-fuchsia-500 font-black tracking-wider uppercase shadow-inner"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-400 tracking-widest mb-1.5 ml-1">
                        GİRİŞ ŞİFRESİ
                      </label>
                      <input
                        type="text"
                        value={newPlayerPass}
                        onChange={(e) => setNewPlayerPass(e.target.value)}
                        placeholder="Örn: 351925"
                        className="w-full bg-slate-950 border border-slate-700 text-amber-400 px-4 py-3 rounded-xl outline-none focus:border-fuchsia-500 font-black tracking-widest shadow-inner"
                      />
                    </div>

                    {editingPlayerId && (
                      <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950 border border-amber-500/40 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={resetHistoryOnEdit}
                          onChange={(e) => setResetHistoryOnEdit(e.target.checked)}
                          className="mt-0.5 accent-amber-500 cursor-pointer"
                        />
                        <div className="text-[11px] leading-snug">
                          <div className="font-black text-amber-300">
                            Geçmiş Puan, Tahmin ve Kulüp Armasını Sıfırla (Yeni Kişiye Devir)
                          </div>
                          <div className="text-slate-400 font-semibold mt-0.5">
                            İşaretliyse eski kişinin tahminleri silinir ve 0 puanla başlar. Sadece şifre veya yazım hatası düzeltiyorsanız işareti kaldırın.
                          </div>
                        </div>
                      </label>
                    )}

                    <button
                      type="submit"
                      disabled={isPlayerLoading}
                      className={`mt-2 disabled:bg-slate-700 text-white font-black tracking-widest py-4 rounded-xl transition-all flex justify-center items-center gap-2 cursor-pointer ${
                        editingPlayerId
                          ? 'bg-amber-600 hover:bg-amber-500 shadow-[0_0_15px_rgba(245,158,11,0.4)]'
                          : 'bg-fuchsia-600 hover:bg-fuchsia-500 shadow-[0_0_15px_rgba(192,38,211,0.4)]'
                      }`}
                    >
                      {isPlayerLoading
                        ? 'KAYDEDİLİYOR...'
                        : editingPlayerId
                        ? '💾 İSİM VE ŞİFREYİ GÜNCELLE'
                        : '🚀 SİSTEME KAYDET VE DAHİL ET'}
                    </button>
                  </form>
                </div>

                {/* SAĞ PANEL: BİRLEŞİK AKTİF LİSTE (PUANLI + 0 PUAN FİLTRELİ + DEVRET & İHRAÇ) */}
                <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4 border-b border-slate-800 pb-4">
                    <h2 className="text-base sm:text-lg font-black text-rose-400 flex items-center gap-2">
                      <span className="text-xl">⚖️</span> AKTİF YARIŞMACILAR ({unifiedActivePlayers.length})
                    </h2>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setOnlyZeroPointFilter((p) => !p)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-black border cursor-pointer transition-colors ${
                          onlyZeroPointFilter
                            ? 'bg-amber-500 text-slate-950 border-amber-300'
                            : 'bg-slate-950 text-amber-300 border-amber-500/40 hover:bg-slate-800'
                        }`}
                      >
                        {onlyZeroPointFilter
                          ? `✓ Sadece 0 Puanlılar (${zeroPointCount})`
                          : `🎯 0 Puanlıları Göster (${zeroPointCount})`}
                      </button>
                    </div>
                  </div>

                  <input
                    type="text"
                    value={playerAdminSearch}
                    onChange={(e) => setPlayerAdminSearch(e.target.value)}
                    placeholder="🔍 İsim veya ID ile yarışmacı ara..."
                    className="w-full mb-3 bg-slate-950 border border-slate-800 focus:border-fuchsia-500 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white outline-none"
                  />

                  <div className="flex flex-col gap-2 max-h-[540px] overflow-y-auto custom-scrollbar pr-1.5">
                    {filteredActiveList.map((p) => (
                      <div
                        key={`adm-pl-${p.uid}`}
                        className={`p-3 rounded-xl border flex flex-wrap sm:flex-nowrap justify-between items-center gap-2 transition-colors ${
                          editingPlayerId === p.uid
                            ? 'bg-amber-950/30 border-amber-400'
                            : 'bg-slate-950/75 border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-black text-white text-sm uppercase tracking-wide">
                              {p.name}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                p.masterPts === 0
                                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                                  : 'bg-emerald-950 text-emerald-300 border border-emerald-500/30'
                              }`}
                            >
                              {p.masterPts} P • {p.exactHits} Skor
                            </span>
                          </div>
                          <div className="text-[10.5px] font-bold text-slate-400 tracking-wider mt-0.5">
                            ID: <strong className="text-cyan-300">{p.uid}</strong> | ŞİFRE:{' '}
                            <strong className="text-amber-300">{p.password || '---'}</strong>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPlayerId(p.uid);
                              setNewPlayerId(p.uid);
                              setNewPlayerName(p.name);
                              setNewPlayerPass(p.password);
                              setResetHistoryOnEdit(p.masterPts === 0);
                            }}
                            className="bg-amber-600/90 hover:bg-amber-500 text-slate-950 px-3 py-1.5 rounded-lg text-[10px] font-black tracking-wider uppercase cursor-pointer transition-colors"
                          >
                            ✏️ DEVRET / DÜZENLE
                          </button>

                          <button
                            type="button"
                            onClick={() => handleBanishPlayer(p.uid, p.name)}
                            className="bg-rose-950/80 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-800/60 px-2.5 py-1.5 rounded-lg text-[10px] font-black tracking-wider uppercase cursor-pointer transition-colors"
                          >
                            ❌ İHRAÇ
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {activeTab === 'visitors' && userRole === 'master' && (
          <OnlineVisitorsAdminModule />
        )}
{activeTab === 'siren' && userRole === 'master' && (
          <AdminSirenStudio playersMap={mergedPlayers} />
        )}
      </div>
    </div>
  );
}