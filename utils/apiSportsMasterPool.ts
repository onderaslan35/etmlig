// utils/apiSportsMasterPool.ts
// EVLADİYELİK SAF API-SPORTS (v3.football.api-sports.io) TAKIM, LİG & KUPA HAVUZU ALTYAPISI

export type PoolRegionCode =
  | 'TR'
  | 'ENG'
  | 'ESP'
  | 'ITA'
  | 'GER'
  | 'FRA'
  | 'NED'
  | 'POR'
  | 'BEL'
  | 'SCO'
  | 'AUT'
  | 'DEN'
  | 'SUI'
  | 'SWE'
  | 'NOR'
  | 'GRE'
  | 'BUL'
  | 'POL'
  | 'CZE'
  | 'CRO'
  | 'SRB'
  | 'UKR'
  | 'UEFA';

export interface RawApiTeamEntry {
  apiTeamId?: number;
  /** DEĞİŞTİRİLMEZ! API-Sports resmi takım adı */
  apiName: string;
  /** Arama kutusunda kolay bulmak için ipuçları */
  searchHints: string[];
  /** FotMob / themeEngine logo köprüsü */
  fotmobBridgeKey?: string;
}

export interface ApiCategoryBox {
  boxId: string;
  countryCode: PoolRegionCode;
  countryLabel: string;
  apiLeagueId: number;
  apiLeagueTitle: string;
  etmlCategory: string;
  poolType: 'TFF' | 'DFO';
  borderCls: string;
  headerCls: string;
  badgeCls: string;
  teams: RawApiTeamEntry[];
}

const t = (
  apiName: string,
  searchHints: string[] = [],
  fotmobBridgeKey?: string,
  apiTeamId?: number
): RawApiTeamEntry => ({
  apiTeamId,
  apiName,
  searchHints,
  fotmobBridgeKey
});

const mergeUniqueApiTeams = (...lists: RawApiTeamEntry[][]): RawApiTeamEntry[] => {
  const map = new Map<string, RawApiTeamEntry>();
  lists.flat().forEach((item) => {
    const key = item.apiName.trim();
    if (!map.has(key)) {
      map.set(key, item);
    } else {
      const prev = map.get(key)!;
      map.set(key, {
        ...prev,
        apiTeamId: prev.apiTeamId || item.apiTeamId,
        fotmobBridgeKey: prev.fotmobBridgeKey || item.fotmobBridgeKey,
        searchHints: Array.from(new Set([...prev.searchHints, ...item.searchHints]))
      });
    }
  });
  return Array.from(map.values()).sort((a, b) => a.apiName.localeCompare(b.apiName, 'en'));
};

// ============================================================================
// 1) TÜRKİYE (SÜPER LİG + 1. LİG + ZİRAAT TÜRKİYE KUPASI)
// ============================================================================
const TR_SUPER_TEAMS: RawApiTeamEntry[] = [
  t('Alanyaspor', ['alanya', 'corendon alanyaspor'], 'ALANYASPOR', 996),
  t('Amed', ['amedspor', 'amed sk', 'amed sportif faaliyetler'], 'AMEDSPOR', 3566),
  t('Besiktas', ['beşiktaş', 'besiktas jk', 'bjk'], 'BEŞİKTAŞ', 549),
  t('Rizespor', ['çaykur rizespor', 'caykur rizespor', 'rize'], 'ÇAYKUR RİZESPOR', 1007),
  t('Corum FK', ['çorum fk', 'ahlatcı çorum', 'çorumspor'], 'ÇORUM FK', 3573),
  t('Erzurumspor FK', ['erzurum bb', 'bb erzurumspor', 'erzurumspor'], 'ERZURUMSPOR FK', 1009),
  t('Eyupspor', ['eyüpspor', 'ikas eyüpspor'], 'EYÜPSPOR', 3578),
  t('Fenerbahce', ['fenerbahçe', 'fb'], 'FENERBAHÇE', 611),
  t('Galatasaray', ['gs', 'cimbom'], 'GALATASARAY', 645),
  t('Gaziantep FK', ['gazişehir gaziantep', 'gazisehir', 'gaziantep'], 'GAZİANTEP FK', 3574),
  t('Genclerbirligi', ['gençlerbirliği', 'gencler'], 'GENÇLERBİRLİĞİ', 1002),
  t('Goztepe', ['göztepe', 'gözgöz'], 'GÖZTEPE', 994),
  t('Istanbul Basaksehir', ['başakşehir', 'rams başakşehir', 'basaksehir'], 'BAŞAKŞEHİR', 564),
  t('Kasimpasa', ['kasımpaşa'], 'KASIMPAŞA', 1004),
  t('Kocaelispor', ['kocaeli'], 'KOCAELİSPOR', 3589),
  t('Konyaspor', ['tümosan konyaspor', 'konya'], 'KONYASPOR', 607),
  t('Samsunspor', ['samsun'], 'SAMSUNSPOR', 3601),
  t('Trabzonspor', ['trabzon', 'ts'], 'TRABZONSPOR', 998)
];

const TR_1LIG_TEAMS: RawApiTeamEntry[] = [
  t('Adana Demirspor', ['adana demir', 'ads'], 'ADANA DEMİRSPOR', 3563),
  t('Antalyaspor', ['antalya', 'onvo antalyaspor'], 'ANTALYASPOR', 1005),
  t('Bandirmaspor', ['bandırmaspor', 'bandırma'], 'BANDIRMASPOR', 3569),
  t('Batman Petrolspor', ['batman petrol', 'batman'], 'BATMAN PETROLSPOR', 7397),
  t('BB Bodrumspor', ['bodrum fk', 'bodrumspor', 'sipay bodrum fk'], 'BODRUM FK', 3571),
  t('Boluspor', ['bolu'], 'BOLUSPOR', 3572),
  t('Bursaspor', ['bursa'], 'BURSASPOR', 1000),
  t('Erokspor', ['esenler erokspor', 'erok'], 'ESENLER EROKSPOR', 7404),
  t('Fatih Karagümrük', ['fatih karagumruk', 'karagümrük', 'karagumruk'], 'FATİH KARAGÜMRÜK', 3584),
  t('Hatayspor', ['hatay', 'atakaş hatayspor'], 'HATAYSPOR', 3575),
  t('Iğdır FK', ['igdir fk', 'ığdır'], 'IĞDIR FK', 19660),
  t('Istanbulspor', ['istanbulspor'], 'İSTANBULSPOR', 3577),
  t('Kayserispor', ['kayseri'], 'KAYSERİSPOR', 1001),
  t('Keçiörengücü', ['keciorengucu', 'ankara keçiörengücü'], 'KEÇİÖRENGÜCÜ', 3588),
  t('Manisa BBSK', ['manisa fk', 'manisa'], 'MANİSA FK', 3592),
  t('Mardin BB', ['mardin 1969 spor', 'mardinspor', 'mardin'], 'MARDİN 1969 SPOR', 19663),
  t('Muğlaspor', ['muglaspor', 'muğla'], 'MUĞLASPOR', 7420),
  t('Pendikspor', ['pendik'], 'PENDİKSPOR', 3599),
  t('Sakaryaspor', ['sakarya'], 'SAKARYASPOR', 3600),
  t('Sariyer', ['sarıyer', 'sarıyerspor'], 'SARIYER', 3603),
  t('Sivasspor', ['sivas'], 'SİVASSPOR', 1006),
  t('Ümraniyespor', ['umraniyespor', 'ümraniye'], 'ÜMRANİYESPOR', 3576),
  t('Van BB', ['vanspor fk', 'vanspor', 'van spor'], 'VANSPOR FK', 7433)
];

const TR_CUP_EXTRA_TEAMS: RawApiTeamEntry[] = [
  t('24 Erzincanspor', ['erzincanspor'], '24 ERZİNCANSPOR'),
  t('52 Orduspor FK', ['orduspor', 'yeni orduspor'], '52 ORDUSPOR FK'),
  t('68 Aksaray Belediyespor', ['aksarayspor'], '68 AKSARAY BELEDİYESPOR'),
  t('Adana 1954 FK', ['adana 01 fk'], 'ADANA 01 FK'),
  t('Aliağa FAŞ', ['aliağa fk', 'aliaga'], 'ALİAĞA FK'),
  t('Altay', ['izmir altay'], 'ALTAY'),
  t('Altinordu', ['altınordu'], 'ALTINORDU'),
  t('Ankara Demirspor', ['ankara demir'], 'ANKARA DEMİRSPOR'),
  t('Ankaragucu', ['ankaragücü', 'mke ankaragücü'], 'ANKARAGÜCÜ'),
  t('Ankaraspor', ['sincan belediyesi ankaraspor'], 'ANKARASPOR'),
  t('Ayvalıkgücü Belediyespor', ['ayvalıkgücü'], 'AYVALIKGÜCÜ BELEDİYESPOR'),
  t('Belediye Derincespor', ['derincespor'], 'BELEDİYE DERİNCESPOR'),
  t('Beyoğlu Yeni Çarşı', ['beyoglu yeni carsi'], 'BEYOĞLU YENİ ÇARŞI'),
  t('Bornova 1877', ['bornova'], 'BORNOVA 1877'),
  t('Bursa Nilüfer FK', ['bursa nilüferspor', 'nilüfer'], 'BURSA NİLÜFER FK'),
  t('Çorluspor 1947', ['corluspor'], 'ÇORLUSPOR 1947'),
  t('Düzcespor', ['duzcespor'], 'DÜZCESPOR'),
  t('Elazigspor', ['elazığspor'], 'ELAZIĞSPOR'),
  t('Erbaaspor', ['erbaa'], 'ERBAASPOR'),
  t('Eskişehirspor', ['eskisehirspor', 'eses'], 'ESKİŞEHİRSPOR'),
  t('Etimesgut Belediyespor', ['etimesgutspor'], 'ETİMESGUT BELEDİYESPOR'),
  t('Fethiyespor', ['fethiye'], 'FETHİYESPOR'),
  t('Giresunspor', ['giresun'], 'GİRESUNSPOR'),
  t('İnegölspor', ['inegolspor'], 'İNEGÖLSPOR'),
  t('İskenderun FK', ['iskenderunspor'], 'İSKENDERUNSPOR'),
  t('Isparta 32 Spor', ['ispartaspor'], 'ISPARTA 32 SPOR'),
  t('Karacabey Birlikspor', ['karacabey belediyespor'], 'KARACABEY BELEDİYESPOR'),
  t('Karaköprü Belediyespor', ['karakopru'], 'KARAKÖPRÜ BELEDİYESPOR'),
  t('Karaman Belediyespor', ['karaman fk'], 'KARAMAN FK'),
  t('Karsiyaka', ['karşıyaka', 'ksk'], 'KARŞIYAKA'),
  t('Kastamonuspor 1966', ['gmg kastamonuspor', 'kastamonuspor'], 'KASTAMONUSPOR'),
  t('Kepez Belediyespor', ['kepezspor'], 'KEPEZSPOR'),
  t('Kırklarelispor', ['kirklarelispor'], 'KIRKLARELİSPOR'),
  t('Küçükçekmece Sinopspor', ['sinopspor'], 'KÜÇÜKÇEKMECE SİNOPSPOR'),
  t('Menemen Belediyespor', ['menemen fk', 'menemenspor'], 'MENEMEN FK'),
  t('Mersin Idman Yurdu', ['yeni mersin idmanyurdu', 'yeni mersin iy'], 'YENİ MERSİN İDMANYURDU'),
  t('Muş 1984 Muşspor', ['muşspor', 'musspor'], 'MUŞSPOR'),
  t('Orduspor 1967', ['orduspor 1967 sk'], 'ORDUSPOR 1967'),
  t('Osmaniyespor FK', ['osmaniyespor'], 'OSMANİYESPOR FK'),
  t('Pazarspor', ['pazar'], 'PAZARSPOR'),
  t('Sanliurfaspor', ['şanlıurfaspor', 'urfaspor'], 'ŞANLIURFASPOR'),
  t('Sebat Gençlikspor', ['sebat genclik'], 'SEBAT GENÇLİKSPOR'),
  t('Serik Belediyespor', ['serik fk'], 'SERİK BELEDİYESPOR'),
  t('Silivrispor', ['silivri'], 'SİLİVRİSPOR'),
  t('Somaspor', ['soma'], 'SOMASPOR'),
  t('Tire 1922', ['bucaspor 1928', 'bucaspor'], 'BUCASPOR 1928'),
  t('Tuzlaspor', ['beykoz anadolu'], 'BEYKOZ ANADOLU'),
  t('Viranşehir Belediyespor', ['viransehir'], 'VİRANŞEHİR BELEDİYESPOR'),
  t('Zonguldak Kömürspor', ['zonguldakspor fk'], 'ZONGULDAKSPOR FK')
];

// ============================================================================
// 2) İNGİLTERE (PREMIER LEAGUE + FA CUP + EFL / CARABAO CUP)
// ============================================================================
const ENG_PREMIER_TEAMS: RawApiTeamEntry[] = [
  t('Arsenal', ['arsenal fc', 'gunners'], 'ARSENAL', 42),
  t('Aston Villa', ['villa'], 'ASTON VILLA', 66),
  t('Bournemouth', ['afc bournemouth'], 'BOURNEMOUTH', 35),
  t('Brentford', ['brentford fc'], 'BRENTFORD', 55),
  t('Brighton', ['brighton & hove albion', 'brighton hove'], 'BRIGHTON', 51),
  t('Burnley', ['burnley fc'], 'BURNLEY', 44),
  t('Chelsea', ['chelsea fc'], 'CHELSEA', 49),
  t('Crystal Palace', ['palace'], 'CRYSTAL PALACE', 52),
  t('Everton', ['everton fc'], 'EVERTON', 45),
  t('Fulham', ['fulham fc'], 'FULHAM', 36),
  t('Ipswich', ['ipswich town'], 'IPSWICH', 57),
  t('Leeds', ['leeds united'], 'LEEDS', 63),
  t('Leicester', ['leicester city'], 'LEICESTER', 46),
  t('Liverpool', ['liverpool fc'], 'LIVERPOOL', 40),
  t('Manchester City', ['man city', 'm. city'], 'MANCHESTER CITY', 50),
  t('Manchester United', ['man united', 'man utd', 'm. united'], 'MANCHESTER UNITED', 33),
  t('Newcastle', ['newcastle united'], 'NEWCASTLE', 34),
  t('Nottingham Forest', ['nottm forest', 'forest'], 'NOTTINGHAM FOREST', 65),
  t('Sheffield Utd', ['sheffield united'], 'SHEFFIELD UNITED', 62),
  t('Southampton', ['saints'], 'SOUTHAMPTON', 41),
  t('Sunderland', ['sunderland afc'], 'SUNDERLAND', 746),
  t('Tottenham', ['tottenham hotspur', 'spurs'], 'TOTTENHAM', 47),
  t('West Ham', ['west ham united'], 'WEST HAM', 48),
  t('Wolves', ['wolverhampton', 'wolverhampton wanderers'], 'WOLVERHAMPTON', 39)
];

const ENG_CUP_EXTRA_TEAMS: RawApiTeamEntry[] = [
  t('Birmingham', ['birmingham city']),
  t('Blackburn', ['blackburn rovers']),
  t('Bristol City', ['bristol']),
  t('Cardiff', ['cardiff city']),
  t('Coventry', ['coventry city'], 'COVENTRY'),
  t('Derby', ['derby county']),
  t('Hull City', ['hull'], 'HULL'),
  t('Luton', ['luton town'], 'LUTON'),
  t('Middlesbrough', ['boro']),
  t('Millwall', ['millwall fc']),
  t('Norwich', ['norwich city']),
  t('Oxford United', ['oxford']),
  t('Plymouth', ['plymouth argyle']),
  t('Portsmouth', ['pompey']),
  t('Preston', ['preston north end']),
  t('QPR', ['queens park rangers']),
  t('Sheffield Wednesday', ['sheff wed']),
  t('Stoke City', ['stoke']),
  t('Swansea', ['swansea city']),
  t('Watford', ['watford fc']),
  t('West Brom', ['west bromwich albion', 'wba']),
  t('Wrexham', ['wrexham afc'])
];

// ============================================================================
// 3) İSPANYA (LA LIGA + COPA DEL REY + SUPERCOPA)
// ============================================================================
const ESP_LALIGA_TEAMS: RawApiTeamEntry[] = [
  t('Alaves', ['deportivo alaves'], 'ALAVES', 542),
  t('Athletic Club', ['athletic bilbao', 'ath bilbao', 'bilbao'], 'ATHLETIC BILBAO', 531),
  t('Atletico Madrid', ['atl. madrid', 'atletico'], 'ATLETICO MADRID', 530),
  t('Barcelona', ['fc barcelona', 'barca'], 'BARCELONA', 529),
  t('Celta Vigo', ['celta'], 'CELTA VIGO', 538),
  t('Elche', ['elche cf'], 'ELCHE', 797),
  t('Espanyol', ['rcd espanyol'], 'ESPANYOL', 540),
  t('Getafe', ['getafe cf'], 'GETAFE', 546),
  t('Girona', ['girona fc'], 'GIRONA', 547),
  t('Las Palmas', ['ud las palmas'], 'LAS PALMAS', 534),
  t('Leganes', ['cd leganes'], 'LEGANES', 537),
  t('Levante', ['levante ud'], 'LEVANTE', 539),
  t('Mallorca', ['rcd mallorca'], 'MALLORCA', 798),
  t('Osasuna', ['ca osasuna'], 'OSASUNA', 727),
  t('Oviedo', ['real oviedo'], 'OVIEDO', 718),
  t('Rayo Vallecano', ['vallecano', 'rayo'], 'RAYO VALLECANO', 728),
  t('Real Betis', ['betis'], 'REAL BETIS', 543),
  t('Real Madrid', ['r. madrid', 'madrid'], 'REAL MADRID', 541),
  t('Real Sociedad', ['r. sociedad', 'sociedad'], 'REAL SOCIEDAD', 548),
  t('Sevilla', ['sevilla fc'], 'SEVILLA', 536),
  t('Valencia', ['valencia cf'], 'VALENCIA', 532),
  t('Valladolid', ['real valladolid'], 'VALLADOLID', 720),
  t('Villarreal', ['villarreal cf'], 'VILLARREAL', 533)
];

const ESP_CUP_EXTRA_TEAMS: RawApiTeamEntry[] = [
  t('Albacete', ['albacete balompie']),
  t('Almeria', ['ud almeria']),
  t('Burgos', ['burgos cf']),
  t('Cadiz', ['cadiz cf']),
  t('Castellon', ['cd castellon']),
  t('Cordoba', ['cordoba cf']),
  t('Deportivo La Coruna', ['deportivo', 'la coruna'], 'DEPORTIVO'),
  t('Eibar', ['sd eibar']),
  t('Granada CF', ['granada']),
  t('Huesca', ['sd huesca']),
  t('Malaga', ['malaga cf'], 'MALAGA'),
  t('Mirandes', ['cd mirandes']),
  t('Racing Santander', ['santander'], 'RACING SANTANDER'),
  t('Sporting Gijon', ['gijon']),
  t('Tenerife', ['cd tenerife']),
  t('Zaragoza', ['real zaragoza'])
];

// ============================================================================
// 4) İTALYA (SERIE A + COPPA ITALIA + SUPERCOPPA)
// ============================================================================
const ITA_SERIEA_TEAMS: RawApiTeamEntry[] = [
  t('AC Milan', ['milan'], 'MILAN', 489),
  t('AS Roma', ['roma'], 'ROMA', 497),
  t('Atalanta', ['atalanta bc'], 'ATALANTA', 499),
  t('Bologna', ['bologna fc'], 'BOLOGNA', 500),
  t('Cagliari', ['cagliari calcio'], 'CAGLIARI', 490),
  t('Como', ['como 1907'], 'COMO', 895),
  t('Cremonese', ['us cremonese'], 'CREMONESE', 520),
  t('Empoli', ['empoli fc'], 'EMPOLI', 511),
  t('Fiorentina', ['acf fiorentina'], 'FIORENTINA', 502),
  t('Genoa', ['genoa cfc'], 'GENOA', 495),
  t('Inter', ['inter milan', 'internazionale'], 'INTER', 505),
  t('Juventus', ['juve'], 'JUVENTUS', 496),
  t('Lazio', ['ss lazio'], 'LAZIO', 487),
  t('Lecce', ['us lecce'], 'LECCE', 867),
  t('Monza', ['ac monza'], 'MONZA', 1579),
  t('Napoli', ['ssc napoli'], 'NAPOLI', 492),
  t('Parma', ['parma calcio'], 'PARMA', 523),
  t('Pisa', ['pisa sc'], 'PISA', 801),
  t('Sassuolo', ['us sassuolo'], 'SASSUOLO', 488),
  t('Torino', ['torino fc'], 'TORINO', 503),
  t('Udinese', ['udinese calcio'], 'UDINESE', 494),
  t('Venezia', ['venezia fc'], 'VENEZIA', 517),
  t('Verona', ['hellas verona'], 'HELLAS VERONA', 504)
];

const ITA_CUP_EXTRA_TEAMS: RawApiTeamEntry[] = [
  t('Bari', ['ssc bari']),
  t('Brescia', ['brescia calcio']),
  t('Catanzaro', ['us catanzaro']),
  t('Cesena', ['cesena fc']),
  t('Frosinone', ['frosinone calcio'], 'FROSINONE'),
  t('Modena', ['modena fc']),
  t('Palermo', ['palermo fc']),
  t('Reggiana', ['ac reggiana']),
  t('Salernitana', ['us salernitana'], 'SALERNITANA'),
  t('Sampdoria', ['uc sampdoria']),
  t('Spezia', ['spezia calcio']),
  t('Sudtirol', ['fc sudtirol'])
];

// ============================================================================
// 5) ALMANYA (BUNDESLIGA + DFB-POKAL + SUPER CUP)
// ============================================================================
const GER_BUNDESLIGA_TEAMS: RawApiTeamEntry[] = [
  t('1.FC Köln', ['koln', 'fc koln', 'cologne', 'köln'], 'KOLN', 192),
  t('1.FC Heidenheim', ['heidenheim'], 'HEIDENHEIM', 180),
  t('Bayer Leverkusen', ['leverkusen', 'bayer 04'], 'BAYER LEVERKUSEN', 168),
  t('Bayern Munich', ['bayern münchen', 'bayern munchen', 'fc bayern'], 'BAYERN MUNIH', 157),
  t('Borussia Dortmund', ['dortmund', 'bvb'], 'BORUSSIA DORTMUND', 165),
  t('Borussia Mönchengladbach', ['gladbach', 'monchengladbach', 'm. gladbach'], 'MONCHENGLADBACH', 163),
  t('Eintracht Frankfurt', ['frankfurt', 'e. frankfurt'], 'EINTRACHT FRANKFURT', 169),
  t('FC Augsburg', ['augsburg'], 'AUGSBURG', 170),
  t('FC St. Pauli', ['st. pauli', 'st pauli'], 'ST PAULI', 186),
  t('FSV Mainz 05', ['mainz', 'mainz 05'], 'MAINZ', 164),
  t('Hamburger SV', ['hamburg', 'hsv'], 'HAMBURG', 175),
  t('RB Leipzig', ['leipzig'], 'LEIPZIG', 173),
  t('SC Freiburg', ['freiburg'], 'FREIBURG', 160),
  t('SC Paderborn 07', ['paderborn'], 'PADERBORN', 185),
  t('TSG Hoffenheim', ['hoffenheim'], 'HOFFENHEIM', 167),
  t('Union Berlin', ['1. fc union berlin'], 'UNION BERLIN', 182),
  t('VfB Stuttgart', ['stuttgart'], 'STUTTGART', 172),
  t('VfL Bochum', ['bochum'], 'BOCHUM', 176),
  t('VfL Wolfsburg', ['wolfsburg'], 'WOLFSBURG', 161),
  t('Werder Bremen', ['bremen'], 'WERDER BREMEN', 162)
];

const GER_CUP_EXTRA_TEAMS: RawApiTeamEntry[] = [
  t('1.FC Kaiserslautern', ['kaiserslautern']),
  t('1.FC Nürnberg', ['nurnberg', 'nürnberg']),
  t('Arminia Bielefeld', ['bielefeld']),
  t('Dynamo Dresden', ['dresden']),
  t('Eintracht Braunschweig', ['braunschweig']),
  t('Fortuna Düsseldorf', ['dusseldorf', 'düsseldorf']),
  t('Greuther Fürth', ['furth', 'fürth']),
  t('Hannover 96', ['hannover']),
  t('Hertha BSC', ['hertha berlin', 'hertha']),
  t('Holstein Kiel', ['kiel'], 'HOLSTEIN KIEL', 191),
  t('Karlsruher SC', ['karlsruhe', 'ksc']),
  t('Magdeburg', ['1. fc magdeburg']),
  t('Schalke 04', ['schalke', 'fc schalke 04'], 'SCHALKE'),
  t('SV Darmstadt 98', ['darmstadt'], 'DARMSTADT'),
  t('SV Elversberg', ['elversberg'], 'ELVERSBERG'),
  t('Ulm 1846', ['ssv ulm'])
];

// ============================================================================
// 6) FRANSA (LIGUE 1 + COUPE DE FRANCE + TROPHÉE DES CHAMPIONS)
// ============================================================================
const FRA_LIGUE1_TEAMS: RawApiTeamEntry[] = [
  t('Angers', ['angers sco'], 'ANGERS', 77),
  t('Auxerre', ['aj auxerre'], 'AUXERRE', 108),
  t('Lille', ['losc lille', 'losc'], 'LILLE', 79),
  t('Lorient', ['fc lorient'], 'LORIENT', 97),
  t('Lyon', ['olympique lyonnais', 'ol'], 'LYON', 80),
  t('Marseille', ['olympique marseille', 'marsilya', 'om'], 'MARSILYA', 81),
  t('Metz', ['fc metz'], 'METZ', 112),
  t('Monaco', ['as monaco'], 'MONACO', 91),
  t('Montpellier', ['montpellier hsc'], 'MONTPELLIER', 82),
  t('Nantes', ['fc nantes'], 'NANTES', 83),
  t('Nice', ['ogc nice'], 'NICE', 84),
  t('Paris FC', ['parisfc'], 'PARIS FC', 114),
  t('Paris Saint Germain', ['psg', 'paris sg'], 'PSG', 85),
  t('Reims', ['stade de reims'], 'REIMS', 93),
  t('Rennes', ['stade rennais'], 'RENNES', 94),
  t('Saint Etienne', ['st etienne', 'asse'], 'SAINT ETIENNE', 1063),
  t('Stade Brestois 29', ['brest'], 'BREST', 106),
  t('Strasbourg', ['rc strasbourg'], 'STRASBOURG', 95),
  t('Toulouse', ['toulouse fc'], 'TOULOUSE', 96),
  t('Le Havre', ['hac', 'havre'], 'LE HAVRE', 111)
];

const FRA_CUP_EXTRA_TEAMS: RawApiTeamEntry[] = [
  t('Ajaccio', ['ac ajaccio']),
  t('Amiens', ['amiens sc']),
  t('Annecy', ['fc annecy']),
  t('Bastia', ['sc bastia']),
  t('Caen', ['sm caen']),
  t('Clermont Foot', ['clermont'], 'CLERMONT'),
  t('Dunkerque', ['usl dunkerque']),
  t('Grenoble', ['grenoble foot']),
  t('Guingamp', ['ea guingamp']),
  t('Laval', ['stade lavallois']),
  t('Le Mans', ['le mans fc'], 'LE MANS'),
  t('Lens', ['rc lens'], 'LENS', 116),
  t('Pau', ['pau fc']),
  t('Red Star', ['red star fc']),
  t('Rodez', ['rodez af']),
  t('Troyes', ['estac troyes'], 'TROYES')
];

// ============================================================================
// 7) HOLLANDA (EREDIVISIE + KNVB BEKER)
// ============================================================================
const NED_EREDIVISIE_TEAMS: RawApiTeamEntry[] = [
  t('Ajax', ['afc ajax', 'amsterdam']),
  t('AZ Alkmaar', ['alkmaar', 'az']),
  t('Excelsior', ['sbv excelsior']),
  t('FC Twente', ['twente']),
  t('FC Utrecht', ['utrecht']),
  t('FC Volendam', ['volendam']),
  t('Feyenoord', ['feyenoord rotterdam']),
  t('Fortuna Sittard', ['sittard']),
  t('Go Ahead Eagles', ['go ahead']),
  t('Groningen', ['fc groningen']),
  t('Heerenveen', ['sc heerenveen']),
  t('Heracles', ['heracles almelo']),
  t('NAC Breda', ['breda']),
  t('NEC Nijmegen', ['nijmegen', 'nec']),
  t('PEC Zwolle', ['zwolle']),
  t('PSV Eindhoven', ['psv']),
  t('RKC Waalwijk', ['waalwijk']),
  t('Sparta Rotterdam', ['sparta']),
  t('Telstar', ['sc telstar']),
  t('Vitesse', ['vitesse arnhem']),
  t('Willem II', ['willem'])
];

const NED_CUP_EXTRA_TEAMS: RawApiTeamEntry[] = [
  t('ADO Den Haag', ['den haag']),
  t('Almere City FC', ['almere']),
  t('Cambuur', ['sc cambuur']),
  t('De Graafschap', ['graafschap']),
  t('FC Dordrecht', ['dordrecht']),
  t('FC Emmen', ['emmen']),
  t('MVV Maastricht', ['maastricht']),
  t('Roda JC', ['roda'])
];

// ============================================================================
// 8) PORTEKİZ (PRIMEIRA LIGA + TAÇA DE PORTUGAL + TAÇA DA LIGA)
// ============================================================================
const POR_PRIMEIRA_TEAMS: RawApiTeamEntry[] = [
  t('Arouca', ['fc arouca']),
  t('AVS', ['avs futebol']),
  t('Benfica', ['sl benfica']),
  t('Boavista', ['boavista fc']),
  t('Casa Pia', ['casa pia ac']),
  t('Estoril', ['gd estoril praia']),
  t('Estrela', ['estrela amadora']),
  t('Famalicao', ['fc famalicao']),
  t('Farense', ['sc farense']),
  t('FC Porto', ['porto']),
  t('Gil Vicente', ['gil vicente fc']),
  t('Guimaraes', ['vitoria guimaraes', 'vitoria sc']),
  t('Moreirense', ['moreirense fc']),
  t('Nacional', ['cd nacional']),
  t('Rio Ave', ['rio ave fc']),
  t('Santa Clara', ['cd santa clara']),
  t('SC Braga', ['braga', 'sporting braga']),
  t('Sporting CP', ['sporting lizbon', 'sporting lisbon']),
  t('Tondela', ['cd tondela'])
];

const POR_CUP_EXTRA_TEAMS: RawApiTeamEntry[] = [
  t('Academico Viseu', ['viseu']),
  t('Chaves', ['gd chaves']),
  t('Feirense', ['cd feirense']),
  t('Leixoes', ['leixoes sc']),
  t('Maritimo', ['cs maritimo']),
  t('Pacos Ferreira', ['pacos de ferreira']),
  t('Penafiel', ['fc penafiel']),
  t('Portimonense', ['portimonense sc']),
  t('Torreense', ['scu torreense']),
  t('Vizela', ['fc vizela'])
];

// ============================================================================
// 9) DANİMARKA (SUPERLIGA + DBU POKALEN)
// ============================================================================
const DEN_SUPERLIGA_TEAMS: RawApiTeamEntry[] = [
  t('AaB', ['aalborg']),
  t('AGF', ['aarhus']),
  t('Brondby', ['brøndby', 'brondby if']),
  t('FC Copenhagen', ['kopenhag', 'kobenhavn', 'fc københavn']),
  t('FC Midtjylland', ['midtjylland']),
  t('FC Nordsjaelland', ['nordsjaelland']),
  t('Fredericia', ['fc fredericia']),
  t('Lyngby', ['lyngby bk']),
  t('OB', ['odense', 'odense boldklub']),
  t('Randers FC', ['randers']),
  t('Silkeborg', ['silkeborg if']),
  t('Sonderjyske', ['sønderjyske']),
  t('Vejle', ['vejle bk']),
  t('Viborg', ['viborg ff'])
];

const DEN_CUP_EXTRA_TEAMS: RawApiTeamEntry[] = [
  t('AC Horsens', ['horsens']),
  t('B 93', ['b.93']),
  t('Esbjerg', ['esbjerg fb']),
  t('HB Koge', ['koge']),
  t('Hillerød', ['hillerod']),
  t('Hobro', ['hobro ik']),
  t('Kolding IF', ['kolding']),
  t('Vendsyssel FF', ['vendsyssel'])
];

// ============================================================================
// 10) İSVİÇRE (SUPER LEAGUE + SCHWEIZER POKAL)
// ============================================================================
const SUI_SUPER_TEAMS: RawApiTeamEntry[] = [
  t('BSC Young Boys', ['young boys', 'yb']),
  t('FC Basel 1893', ['basel', 'fc basel']),
  t('FC Lugano', ['lugano']),
  t('FC Luzern', ['luzern', 'lucerne']),
  t('FC Sion', ['sion']),
  t('FC St. Gallen', ['st. gallen', 'st gallen']),
  t('FC Thun', ['thun']),
  t('FC Winterthur', ['winterthur']),
  t('FC Zurich', ['zürih', 'zurich', 'fcz']),
  t('Grasshoppers', ['grasshopper club']),
  t('Lausanne', ['lausanne sport']),
  t('Servette FC', ['servette', 'cenevre']),
  t('Yverdon Sport', ['yverdon'])
];

const SUI_CUP_EXTRA_TEAMS: RawApiTeamEntry[] = [
  t('Aarau', ['fc aarau']),
  t('Bellinzona', ['ac bellinzona']),
  t('Etoile Carouge', ['carouge']),
  t('FC Vaduz', ['vaduz']),
  t('FC Wil 1900', ['wil']),
  t('Neuchatel Xamax FC', ['xamax']),
  t('Schaffhausen', ['fc schaffhausen']),
  t('Stade Lausanne-Ouchy', ['ouchy'])
];

// ============================================================================
// 11) İSVEÇ (ALLSVENSKAN + SVENSKA CUPEN)
// ============================================================================
const SWE_ALLSVENSKAN_TEAMS: RawApiTeamEntry[] = [
  t('AIK Stockholm', ['aik']),
  t('BK Hacken', ['hacken', 'häcken']),
  t('Brommapojkarna', ['if brommapojkarna']),
  t('Degerfors IF', ['degerfors']),
  t('Djurgardens IF', ['djurgarden', 'djurgården']),
  t('GAIS', ['gais goteborg']),
  t('Halmstad', ['halmstads bk']),
  t('Hammarby FF', ['hammarby']),
  t('IF Elfsborg', ['elfsborg']),
  t('IFK Goteborg', ['goteborg', 'göteborg']),
  t('IFK Norrkoping', ['norrkoping', 'norrköping']),
  t('IFK Varnamo', ['varnamo', 'värnamo']),
  t('IK Sirius', ['sirius']),
  t('Kalmar FF', ['kalmar']),
  t('Malmo FF', ['malmö', 'malmo']),
  t('Mjallby AIF', ['mjallby', 'mjällby']),
  t('Osters IF', ['osters', 'östers']),
  t('Vasteras SK FC', ['vasteras', 'västerås'])
];

const SWE_CUP_EXTRA_TEAMS: RawApiTeamEntry[] = [
  t('GIF Sundsvall', ['sundsvall']),
  t('Helsingborg', ['helsingborgs if']),
  t('Landskrona BoIS', ['landskrona']),
  t('Oddevold', ['ik oddevold']),
  t('Orebro SK', ['orebro', 'örebro']),
  t('Orgryte IS', ['orgryte', 'örgryte']),
  t('Sandviken', ['sandvikens if']),
  t('Trelleborgs FF', ['trelleborg'])
];

// ============================================================================
// 12) YUNANİSTAN (SUPER LEAGUE 1 + GREEK CUP)
// ============================================================================
const GRE_SUPER_TEAMS: RawApiTeamEntry[] = [
  t('AEK Athens FC', ['aek', 'aek atina']),
  t('AEL', ['larissa', 'ael larissa']),
  t('Aris Thessalonikis', ['aris', 'aris selanik']),
  t('Asteras Tripolis', ['asteras']),
  t('Atromitos', ['atromitos athens']),
  t('Kallithea', ['athens kallithea']),
  t('Kifisia', ['ae kifisia']),
  t('Lamia', ['pas lamia']),
  t('Levadiakos', ['apo levadiakos']),
  t('OFI', ['ofi crete', 'ofi girit']),
  t('Olympiakos Piraeus', ['olympiacos', 'olimpiakos']),
  t('Panathinaikos', ['pao']),
  t('Panetolikos', ['panaitolikos']),
  t('Panserraikos', ['serres']),
  t('PAOK', ['paok selanik', 'paok salonika']),
  t('Volos NFC', ['volos'])
];

const GRE_CUP_EXTRA_TEAMS: RawApiTeamEntry[] = [
  t('Egaleo', ['ao egaleo']),
  t('Ionikos', ['ionikos fc']),
  t('Iraklis', ['iraklis 1908']),
  t('Kalamata', ['ps kalamata']),
  t('Niki Volos', ['niki volou']),
  t('Panachaiki', ['panachaiki ge']),
  t('PAS Giannina', ['giannina', 'yanya'])
];

// ============================================================================
// 13) BULGARİSTAN (PARVA LIGA / FIRST LEAGUE + BULGARIAN CUP)
// ============================================================================
const BUL_PARVA_TEAMS: RawApiTeamEntry[] = [
  t('Arda Kardzhali', ['arda', 'kırcaali']),
  t('Beroe', ['beroe stara zagora']),
  t('Botev Plovdiv', ['botev']),
  t('Botev Vratsa', ['vratsa']),
  t('Cherno More Varna', ['cherno more', 'varna']),
  t('CSKA 1948', ['cska 1948 sofia']),
  t('CSKA Sofia', ['cska sofya']),
  t('Dobrudzha', ['dobrudzha dobrich']),
  t('Hebar 1918', ['hebar pazardzhik']),
  t('Krumovgrad', ['fc krumovgrad']),
  t('Levski Sofia', ['levski sofya', 'levski']),
  t('Lokomotiv Plovdiv', ['loko plovdiv']),
  t('Lokomotiv Sofia', ['loko sofia']),
  t('Ludogorets', ['ludogorets razgrad']),
  t('Montana', ['pfc montana']),
  t('Septemvri Sofia', ['septemvri']),
  t('Slavia Sofia', ['slavia sofya']),
  t('Spartak Varna', ['spartak'])
];

const BUL_CUP_EXTRA_TEAMS: RawApiTeamEntry[] = [
  t('Belasitsa', ['belasitsa petrich']),
  t('Chernomorets Burgas', ['burgas']),
  t('Dunav Ruse', ['dunav']),
  t('Etar Veliko Tarnovo', ['etar']),
  t('Marek Dupnitsa', ['marek']),
  t('Minyor Pernik', ['minyor']),
  t('Pirin Blagoevgrad', ['pirin']),
  t('Yantra Gabrovo', ['yantra'])
];

// ============================================================================
// 14) BELÇİKA (JUPILER PRO LEAGUE + CROKY CUP)
// ============================================================================
const BEL_PRO_TEAMS: RawApiTeamEntry[] = [
  t('Anderlecht', ['rsc anderlecht'], 'ANDERLECHT'),
  t('Antwerp', ['royal antwerp'], 'ANTWERP'),
  t('Beerschot VA', ['beerschot']),
  t('Cercle Brugge', ['cercle brugge ksv']),
  t('Charleroi', ['sporting charleroi']),
  t('Club Brugge KV', ['club brugge', 'brugge'], 'CLUB BRUGGE'),
  t('Dender', ['fcv dender eh']),
  t('Genk', ['krc genk'], 'GENK'),
  t('Gent', ['kaa gent'], 'GENT'),
  t(' Kortrijk', ['kv kortrijk']),
  t('KV Mechelen', ['mechelen']),
  t('OH Leuven', ['oud-heverlee leuven', 'leuven']),
  t('Sint-Truiden', ['stvv', 'sint truiden']),
  t('Standard Liege', ['standard liège'], 'STANDARD LIEGE'),
  t('Union St. Gilloise', ['union sg', 'usg', 'royale union'], 'UNION SG'),
  t('Westerlo', ['kvc westerlo']),
  t('Zulte Waregem', ['waregem'])
];

const BEL_CUP_EXTRA_TEAMS: RawApiTeamEntry[] = [
  t('Eupen', ['kas eupen']),
  t('Lommel United', ['lommel sk']),
  t('Patro Eisden', ['patro']),
  t('RAAL La Louviere', ['la louviere']),
  t('RWD Molenbeek', ['rwdm', 'molenbeek']),
  t('SK Beveren', ['waasland-beveren', 'beveren'])
];

// ============================================================================
// 15) İSKOÇYA (PREMIERSHIP + SCOTTISH CUP + LEAGUE CUP)
// ============================================================================
const SCO_PREM_TEAMS: RawApiTeamEntry[] = [
  t('Aberdeen', ['aberdeen fc'], 'ABERDEEN'),
  t('Celtic', ['celtic glasgow'], 'CELTIC'),
  t('Dundee', ['dundee fc']),
  t('Dundee Utd', ['dundee united']),
  t('Falkirk', ['falkirk fc']),
  t('Heart Of Midlothian', ['hearts'], 'HEARTS'),
  t('Hibernian', ['hibs'], 'HIBERNIAN'),
  t('Kilmarnock', ['killie']),
  t('Livingston', ['livingston fc']),
  t('Motherwell', ['motherwell fc']),
  t('Rangers', ['glasgow rangers'], 'RANGERS'),
  t('Ross County', ['ross']),
  t('St Johnstone', ['st. johnstone']),
  t('St Mirren', ['st. mirren'])
];

const SCO_CUP_EXTRA_TEAMS: RawApiTeamEntry[] = [
  t('Ayr Utd', ['ayr united']),
  t('Dunfermline', ['dunfermline athletic']),
  t('Greenock Morton', ['morton']),
  t('Inverness CT', ['inverness']),
  t('Partick', ['partick thistle']),
  t('Queen\'s Park', ['queens park']),
  t('Raith Rovers', ['raith'])
];

// ============================================================================
// 16) AVUSTURYA (BUNDESLIGA + ÖFB CUP)
// ============================================================================
const AUT_BUNDESLIGA_TEAMS: RawApiTeamEntry[] = [
  t('Altach', ['scr altach']),
  t('Austria Klagenfurt', ['klagenfurt']),
  t('Austria Vienna', ['austria wien', 'fk austria']),
  t('Blau-Weiß Linz', ['bw linz']),
  t('Grazer AK', ['gak']),
  t('Hartberg', ['tsv hartberg']),
  t('LASK Linz', ['lask'], 'LASK'),
  t('Rapid Vienna', ['rapid wien', 'sk rapid'], 'RAPID VIENNA'),
  t('Red Bull Salzburg', ['rb salzburg', 'salzburg'], 'SALZBURG'),
  t('SV Ried', ['ried']),
  t('Sturm Graz', ['sk sturm graz'], 'STURM GRAZ'),
  t('WSG Wattens', ['wsg tirol']),
  t('Wolfsberger AC', ['wac', 'wolfsberg'])
];

const AUT_CUP_EXTRA_TEAMS: RawApiTeamEntry[] = [
  t('Admira Wacker', ['admira']),
  t('Austria Lustenau', ['lustenau']),
  t('First Vienna', ['vienna']),
  t('Kapfenberger SV', ['kapfenberg']),
  t('SKN St. Polten', ['st. pölten', 'st polten']),
  t('SV Horn', ['horn'])
];

// ============================================================================
// 17) DİĞER ÖNEMLİ AVRUPA LİGLERİ (NORVEÇ, POLONYA, ÇEKYA, HIRVATİSTAN, SIRBİSTAN, UKRAYNA)
// ============================================================================
const NOR_ELITESERIEN_TEAMS: RawApiTeamEntry[] = [
  t('Bodo/Glimt', ['bodø/glimt', 'bodo glimt'], 'BODO GLIMT'),
  t('Fredrikstad', ['ffk']),
  t('HamKam', ['ham-kam']),
  t('Haugesund', ['fk haugesund']),
  t('KFUM Oslo', ['kfum']),
  t('Kristiansund BK', ['kristiansund']),
  t('Lillestrom', ['lillestrøm']),
  t('Molde', ['molde fk'], 'MOLDE'),
  t('Odd Ballklubb', ['odd']),
  t('Rosenborg', ['rosenborg bk'], 'ROSENBORG'),
  t('Sandefjord', ['sandefjord fotball']),
  t('Sarpsborg 08 FF', ['sarpsborg']),
  t('SK Brann', ['brann'], 'BRANN'),
  t('Stromsgodset', ['strømsgodset']),
  t('Tromso', ['tromsø']),
  t('Valerenga', ['vålerenga']),
  t('Viking', ['viking fk'])
];

const POL_EKSTRAKLASA_TEAMS: RawApiTeamEntry[] = [
  t('Cracovia Krakow', ['cracovia']),
  t('GKS Katowice', ['katowice']),
  t('Gornik Zabrze', ['górnik zabrze']),
  t('Jagiellonia', ['jagiellonia bialystok']),
  t('Korona Kielce', ['korona']),
  t('Lech Poznan', ['lech poznań']),
  t('Lechia Gdansk', ['lechia']),
  t('Legia Warszawa', ['legia varşova', 'legia']),
  t('Motor Lublin', ['motor']),
  t('Piast Gliwice', ['piast']),
  t('Pogon Szczecin', ['pogoń']),
  t('Puszcza Niepolomice', ['puszcza']),
  t('Radomiak Radom', ['radomiak']),
  t('Raków Częstochowa', ['rakow', 'rakow czestochowa']),
  t('Slask Wroclaw', ['śląsk wrocław']),
  t('Stal Mielec', ['stal']),
  t('Widzew Łódź', ['widzew lodz']),
  t('Zaglebie Lubin', ['zagłębie'])
];

const CZE_LIGA_TEAMS: RawApiTeamEntry[] = [
  t('Banik Ostrava', ['ostrava']),
  t('Bohemians 1905', ['bohemians']),
  t('Ceske Budejovice', ['budejovice']),
  t('Dukla Praha', ['dukla prag']),
  t('FK Jablonec', ['jablonec']),
  t('Hradec Kralove', ['hradec']),
  t('Karvina', ['mfk karvina']),
  t('Mlada Boleslav', ['fk mlada boleslav']),
  t('Pardubice', ['fk pardubice']),
  t('Plzen', ['viktoria plzen', 'viktoria plzeň']),
  t('Sigma Olomouc', ['olomouc']),
  t('Slavia Praha', ['slavia prag']),
  t('Slovacko', ['1. fc slovacko']),
  t('Slovan Liberec', ['liberec']),
  t('Sparta Praha', ['sparta prag']),
  t('Teplice', ['fk teplice'])
];

const CRO_HNL_TEAMS: RawApiTeamEntry[] = [
  t('Dinamo Zagreb', ['gnk dinamo zagreb']),
  t('Gorica', ['hnk gorica']),
  t('Hajduk Split', ['hnk hajduk split']),
  t('Istra 1961', ['nk istra']),
  t('Lokomotiva', ['lokomotiva zagreb']),
  t('NK Osijek', ['osijek']),
  t('NK Slaven Belupo', ['slaven belupo']),
  t('NK Varazdin', ['varazdin']),
  t('HNK Rijeka', ['rijeka']),
  t('Sibenik', ['hnk sibenik'])
];

const SRB_SUPERLIGA_TEAMS: RawApiTeamEntry[] = [
  t('Cukaricki', ['fk cukaricki']),
  t('FK Crvena Zvezda', ['kızılyıldız', 'red star belgrade']),
  t('FK Partizan', ['partizan belgrad']),
  t('IMT Novi Beograd', ['imt']),
  t('Jedinstvo Ub', ['jedinstvo']),
  t('Mladost Lucani', ['mladost']),
  t('Napredak', ['fk napredak']),
  t('Novi Pazar', ['fk novi pazar']),
  t('OFK Beograd', ['ofk belgrad']),
  t('Radnicki 1923', ['kragujevac']),
  t('Radnicki Nis', ['nis']),
  t('Spartak Subotica', ['subotica']),
  t('Tekstilac Odzaci', ['tekstilac']),
  t('TSC Backa Topola', ['tsc', 'backa topola']),
  t('Vojvodina', ['fk vojvodina']),
  t('Zeleznicar Pancevo', ['zeleznicar'])
];

const UKR_PREMIER_TEAMS: RawApiTeamEntry[] = [
  t('Chornomorets', ['chornomorets odesa']),
  t('Dynamo Kyiv', ['dinamo kiev', 'dynamo kiev']),
  t('Inhulets', ['inhulets petrove']),
  t('Karpaty', ['karpaty lviv']),
  t('Kolos Kovalivka', ['kolos']),
  t('Kryvbas KR', ['kryvbas']),
  t('LNZ Cherkasy', ['lnz']),
  t("Obolon'-Brovar", ['obolon kyiv', 'obolon']),
  t('Oleksandria', ['fc oleksandriya']),
  t('Polissya', ['polissya zhytomyr']),
  t('Rukh Vynnyky', ['rukh lviv']),
  t('Shakhtar Donetsk', ['shakhtar']),
  t('Veres Rivne', ['veres']),
  t('Vorskla Poltava', ['vorskla']),
  t('Zorya Luhansk', ['zorya'])
];

// ============================================================================
// UEFA KUPALARINA KATILAN DİĞER AVRUPA KULÜPLERİ (ŞL + AL + KL EKSİKSİZ TAM HAVUZ)
// ============================================================================
const UEFA_EXTRA_CLUBS: RawApiTeamEntry[] = [
  t('Ferencvarosi TC', ['ferencvaros', 'macaristan']),
  t('Puskas Academy', ['puskas']),
  t('FCSB', ['steaua bükreş', 'fcsb bucharest', 'romanya']),
  t('CFR 1907 Cluj', ['cfr cluj', 'cluj']),
  t('Universitatea Craiova', ['craiova']),
  t('Qarabag', ['karabağ', 'qarabağ', 'azerbaycan']),
  t('Slovan Bratislava', ['slovan', 'slovakya']),
  t('Spartak Trnava', ['trnava']),
  t('APOEL Nicosia', ['apoel', 'kıbrıs']),
  t('Omonia Nicosia', ['omonia']),
  t('Pafos', ['pafos fc']),
  t('AEK Larnaca', ['larnaca']),
  t('Maccabi Tel Aviv', ['maccabi']),
  t('Maccabi Haifa', ['haifa']),
  t('Hapoel Beer Sheva', ['beer sheva']),
  t('Astana', ['fc astana', 'kazakistan']),
  t('Kairat Almaty', ['kairat']),
  t('HJK helsinki', ['hjk', 'finlandiya']),
  t('KuPS', ['kuopion']),
  t('Shamrock Rovers', ['shamrock', 'irlanda']),
  t('St Patrick\'s Athletic', ['st patricks']),
  t('Olimpija Ljubljana', ['olimpija', 'slovenya']),
  t('NK Celje', ['celje']),
  t('Maribor', ['nk maribor']),
  t('RFS', ['fk rfs', 'riga', 'letonya']),
  t('Riga FC', ['riga']),
  t('Petrocub', ['petrocub hincesti', 'moldova']),
  t('Sheriff Tiraspol', ['sheriff']),
  t('FC Noah', ['noah', 'ermenistan']),
  t('Pyunik Yerevan', ['pyunik']),
  t('Borac Banja Luka', ['borac', 'bosna']),
  t('Zrinjski', ['zrinjski mostar']),
  t('The New Saints', ['tns', 'galler']),
  t('Larne', ['larne fc', 'kuzey irlanda']),
  t('Linfield', ['linfield fc']),
  t('Vikingur Reykjavik', ['vikingur', 'izlanda']),
  t('Breidablik', ['breiðablik']),
  t('Dinamo Minsk', ['minsk', 'belarus']),
  t('BATE Borisov', ['bate']),
  t('Zalgiris Vilnius', ['zalgiris', 'litvanya']),
  t('Klaksvik', ['ki klaksvik', 'faroe']),
  t('Ballkani', ['fc ballkani', 'kosova']),
  t('Drita', ['fc drita'])
];

const ALL_EUROPEAN_CLUBS_MERGED = mergeUniqueApiTeams(
  TR_SUPER_TEAMS,
  ENG_PREMIER_TEAMS,
  ESP_LALIGA_TEAMS,
  ITA_SERIEA_TEAMS,
  GER_BUNDESLIGA_TEAMS,
  FRA_LIGUE1_TEAMS,
  NED_EREDIVISIE_TEAMS,
  POR_PRIMEIRA_TEAMS,
  BEL_PRO_TEAMS,
  SCO_PREM_TEAMS,
  AUT_BUNDESLIGA_TEAMS,
  DEN_SUPERLIGA_TEAMS,
  SUI_SUPER_TEAMS,
  SWE_ALLSVENSKAN_TEAMS,
  NOR_ELITESERIEN_TEAMS,
  GRE_SUPER_TEAMS,
  BUL_PARVA_TEAMS,
  POL_EKSTRAKLASA_TEAMS,
  CZE_LIGA_TEAMS,
  CRO_HNL_TEAMS,
  SRB_SUPERLIGA_TEAMS,
  UKR_PREMIER_TEAMS,
  UEFA_EXTRA_CLUBS
);

// ============================================================================
// TÜM AKORDEON KUTULARI LİSTESİ (SIRALI: TÜRKİYE -> UEFA -> 5 BÜYÜK -> AVRUPA)
// ============================================================================
export const ALL_API_POOL_BOXES: ApiCategoryBox[] = [
  // --- TÜRKİYE ---
  {
    boxId: 'TR_203',
    countryCode: 'TR',
    countryLabel: '🇹🇷 TÜRKİYE',
    apiLeagueId: 203,
    apiLeagueTitle: '🇹🇷 Türkiye Süper Lig (ID: 203)',
    etmlCategory: 'TÜRKİYE SÜPER LİG',
    poolType: 'TFF',
    borderCls: 'border-rose-500/60 bg-gradient-to-b from-[#29050d] to-[#120206]',
    headerCls: 'bg-rose-950/90 text-rose-100 hover:bg-rose-900/90',
    badgeCls: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
    teams: mergeUniqueApiTeams(TR_SUPER_TEAMS)
  },
  {
    boxId: 'TR_204',
    countryCode: 'TR',
    countryLabel: '🇹🇷 TÜRKİYE',
    apiLeagueId: 204,
    apiLeagueTitle: '🇹🇷 Türkiye 1. Lig (ID: 204)',
    etmlCategory: 'TÜRKİYE TFF 1. LİG',
    poolType: 'TFF',
    borderCls: 'border-amber-500/60 bg-gradient-to-b from-[#291205] to-[#120702]',
    headerCls: 'bg-amber-950/90 text-amber-100 hover:bg-amber-900/90',
    badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    teams: mergeUniqueApiTeams(TR_1LIG_TEAMS)
  },
  {
    boxId: 'TR_206',
    countryCode: 'TR',
    countryLabel: '🇹🇷 TÜRKİYE',
    apiLeagueId: 206,
    apiLeagueTitle: '🏆 Ziraat Türkiye Kupası / Cup (ID: 206)',
    etmlCategory: 'ZİRAAT TÜRKİYE KUPASI',
    poolType: 'TFF',
    borderCls: 'border-red-500/70 bg-gradient-to-b from-[#36040e] to-[#0d0104]',
    headerCls: 'bg-red-950/95 text-red-100 hover:bg-red-900/90',
    badgeCls: 'bg-red-500/20 text-red-200 border-red-400/45',
    teams: mergeUniqueApiTeams(TR_SUPER_TEAMS, TR_1LIG_TEAMS, TR_CUP_EXTRA_TEAMS)
  },

  // --- UEFA KUPALARI ---
  {
    boxId: 'UEFA_2',
    countryCode: 'UEFA',
    countryLabel: '⭐ UEFA',
    apiLeagueId: 2,
    apiLeagueTitle: '⭐ UEFA Champions League (ID: 2)',
    etmlCategory: 'UEFA ŞAMPİYONLAR LİGİ',
    poolType: 'DFO',
    borderCls: 'border-indigo-400/65 bg-gradient-to-b from-[#0f1d63] to-[#060b26]',
    headerCls: 'bg-indigo-950/90 text-indigo-100 hover:bg-indigo-900/90',
    badgeCls: 'bg-indigo-500/25 text-indigo-200 border-indigo-400/50',
    teams: ALL_EUROPEAN_CLUBS_MERGED
  },
  {
    boxId: 'UEFA_3',
    countryCode: 'UEFA',
    countryLabel: '⭐ UEFA',
    apiLeagueId: 3,
    apiLeagueTitle: '🟠 UEFA Europa League (ID: 3)',
    etmlCategory: 'UEFA AVRUPA LİGİ',
    poolType: 'DFO',
    borderCls: 'border-orange-500/65 bg-gradient-to-b from-[#3d1704] to-[#140701]',
    headerCls: 'bg-orange-950/90 text-orange-100 hover:bg-orange-900/90',
    badgeCls: 'bg-orange-500/25 text-orange-200 border-orange-400/50',
    teams: ALL_EUROPEAN_CLUBS_MERGED
  },
  {
    boxId: 'UEFA_848',
    countryCode: 'UEFA',
    countryLabel: '⭐ UEFA',
    apiLeagueId: 848,
    apiLeagueTitle: '🟢 UEFA Conference League (ID: 848)',
    etmlCategory: 'UEFA KONFERANS LİGİ',
    poolType: 'DFO',
    borderCls: 'border-emerald-500/65 bg-gradient-to-b from-[#063622] to-[#02120b]',
    headerCls: 'bg-emerald-950/90 text-emerald-100 hover:bg-emerald-900/90',
    badgeCls: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50',
    teams: ALL_EUROPEAN_CLUBS_MERGED
  },

  // --- İNGİLTERE (LİG + FA CUP + EFL CUP + COMMUNITY SHIELD) ---
  {
    boxId: 'ENG_39',
    countryCode: 'ENG',
    countryLabel: '🏴󠁧󠁢󠁥󠁮󠁧󠁿 İNGİLTERE',
    apiLeagueId: 39,
    apiLeagueTitle: '🏴󠁧󠁢󠁥󠁮󠁧󠁿 England Premier League (ID: 39)',
    etmlCategory: 'İNGİLTERE PREMIER LİG',
    poolType: 'DFO',
    borderCls: 'border-emerald-400/55 bg-gradient-to-b from-[#2b0530] to-[#0c0214]',
    headerCls: 'bg-[#34063b] text-emerald-200 hover:bg-[#43094d]',
    badgeCls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
    teams: mergeUniqueApiTeams(ENG_PREMIER_TEAMS)
  },
  {
    boxId: 'ENG_45',
    countryCode: 'ENG',
    countryLabel: '🏴󠁧󠁢󠁥󠁮󠁧󠁿 İNGİLTERE',
    apiLeagueId: 45,
    apiLeagueTitle: '🏆 England FA Cup (ID: 45)',
    etmlCategory: 'İNGİLTERE FA CUP',
    poolType: 'DFO',
    borderCls: 'border-rose-400/55 bg-gradient-to-b from-[#2e0819] to-[#0f0308]',
    headerCls: 'bg-[#3b0a20] text-rose-100 hover:bg-[#4d0d2a]',
    badgeCls: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
    teams: mergeUniqueApiTeams(ENG_PREMIER_TEAMS, ENG_CUP_EXTRA_TEAMS)
  },
  {
    boxId: 'ENG_48',
    countryCode: 'ENG',
    countryLabel: '🏴󠁧󠁢󠁥󠁮󠁧󠁿 İNGİLTERE',
    apiLeagueId: 48,
    apiLeagueTitle: '🏆 England Carabao / League Cup (ID: 48)',
    etmlCategory: 'İNGİLTERE CARABAO CUP',
    poolType: 'DFO',
    borderCls: 'border-teal-400/55 bg-gradient-to-b from-[#062e29] to-[#021210]',
    headerCls: 'bg-[#083b34] text-teal-100 hover:bg-[#0b4f46]',
    badgeCls: 'bg-teal-500/20 text-teal-200 border-teal-400/40',
    teams: mergeUniqueApiTeams(ENG_PREMIER_TEAMS, ENG_CUP_EXTRA_TEAMS)
  },

  // --- İSPANYA (LA LIGA + COPA DEL REY + SUPERCOPA) ---
  {
    boxId: 'ESP_140',
    countryCode: 'ESP',
    countryLabel: '🇪🇸 İSPANYA',
    apiLeagueId: 140,
    apiLeagueTitle: '🇪🇸 Spain La Liga (ID: 140)',
    etmlCategory: 'İSPANYA LA LIGA',
    poolType: 'DFO',
    borderCls: 'border-orange-400/55 bg-gradient-to-b from-[#360b10] to-[#120406]',
    headerCls: 'bg-[#450e14] text-orange-100 hover:bg-[#59121a]',
    badgeCls: 'bg-orange-500/20 text-orange-200 border-orange-400/40',
    teams: mergeUniqueApiTeams(ESP_LALIGA_TEAMS)
  },
  {
    boxId: 'ESP_143',
    countryCode: 'ESP',
    countryLabel: '🇪🇸 İSPANYA',
    apiLeagueId: 143,
    apiLeagueTitle: '🏆 Spain Copa del Rey (ID: 143)',
    etmlCategory: 'COPA DEL REY',
    poolType: 'DFO',
    borderCls: 'border-rose-400/60 bg-gradient-to-b from-[#33081a] to-[#11030a]',
    headerCls: 'bg-[#420b22] text-rose-100 hover:bg-[#570f2d]',
    badgeCls: 'bg-rose-500/20 text-rose-200 border-rose-400/45',
    teams: mergeUniqueApiTeams(ESP_LALIGA_TEAMS, ESP_CUP_EXTRA_TEAMS)
  },
  {
    boxId: 'ESP_556',
    countryCode: 'ESP',
    countryLabel: '🇪🇸 İSPANYA',
    apiLeagueId: 556,
    apiLeagueTitle: '🏆 Spain Super Cup / Supercopa (ID: 556)',
    etmlCategory: 'İSPANYA SÜPER KUPASI',
    poolType: 'DFO',
    borderCls: 'border-amber-400/55 bg-gradient-to-b from-[#331c05] to-[#120902]',
    headerCls: 'bg-[#452607] text-amber-100 hover:bg-[#593109]',
    badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    teams: mergeUniqueApiTeams(ESP_LALIGA_TEAMS)
  },

  // --- İTALYA (SERIE A + COPPA ITALIA + SUPERCOPPA) ---
  {
    boxId: 'ITA_135',
    countryCode: 'ITA',
    countryLabel: '🇮🇹 İTALYA',
    apiLeagueId: 135,
    apiLeagueTitle: '🇮🇹 Italy Serie A (ID: 135)',
    etmlCategory: 'İTALYA SERIE A',
    poolType: 'DFO',
    borderCls: 'border-sky-400/55 bg-gradient-to-b from-[#07244d] to-[#030d1c]',
    headerCls: 'bg-[#092f63] text-sky-100 hover:bg-[#0c3d80]',
    badgeCls: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
    teams: mergeUniqueApiTeams(ITA_SERIEA_TEAMS)
  },
  {
    boxId: 'ITA_137',
    countryCode: 'ITA',
    countryLabel: '🇮🇹 İTALYA',
    apiLeagueId: 137,
    apiLeagueTitle: '🏆 Italy Coppa Italia (ID: 137)',
    etmlCategory: 'COPPA ITALIA',
    poolType: 'DFO',
    borderCls: 'border-emerald-400/55 bg-gradient-to-b from-[#07293b] to-[#140509]',
    headerCls: 'bg-[#0a364d] text-emerald-100 hover:bg-[#0e4866]',
    badgeCls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
    teams: mergeUniqueApiTeams(ITA_SERIEA_TEAMS, ITA_CUP_EXTRA_TEAMS)
  },
  {
    boxId: 'ITA_547',
    countryCode: 'ITA',
    countryLabel: '🇮🇹 İTALYA',
    apiLeagueId: 547,
    apiLeagueTitle: '🏆 Italy Super Cup / Supercoppa (ID: 547)',
    etmlCategory: 'İTALYA SÜPER KUPASI',
    poolType: 'DFO',
    borderCls: 'border-amber-400/55 bg-gradient-to-b from-[#1f2908] to-[#0b0f03]',
    headerCls: 'bg-[#2a380b] text-amber-100 hover:bg-[#384a0f]',
    badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    teams: mergeUniqueApiTeams(ITA_SERIEA_TEAMS)
  },

  // --- ALMANYA (BUNDESLIGA + DFB-POKAL + DFL SUPERCUP) ---
  {
    boxId: 'GER_78',
    countryCode: 'GER',
    countryLabel: '🇩🇪 ALMANYA',
    apiLeagueId: 78,
    apiLeagueTitle: '🇩🇪 Germany Bundesliga (ID: 78)',
    etmlCategory: 'ALMANYA BUNDESLIGA',
    poolType: 'DFO',
    borderCls: 'border-red-500/55 bg-gradient-to-b from-[#36060b] to-[#120204]',
    headerCls: 'bg-[#47080f] text-red-100 hover:bg-[#5c0b14]',
    badgeCls: 'bg-red-500/20 text-red-200 border-red-400/40',
    teams: mergeUniqueApiTeams(GER_BUNDESLIGA_TEAMS)
  },
  {
    boxId: 'GER_81',
    countryCode: 'GER',
    countryLabel: '🇩🇪 ALMANYA',
    apiLeagueId: 81,
    apiLeagueTitle: '🏆 Germany DFB-Pokal (ID: 81)',
    etmlCategory: 'DFB-POKAL',
    poolType: 'DFO',
    borderCls: 'border-amber-400/60 bg-gradient-to-b from-[#0b2b1d] to-[#070d0a]',
    headerCls: 'bg-[#0e3826] text-amber-100 hover:bg-[#134a32]',
    badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/45',
    teams: mergeUniqueApiTeams(GER_BUNDESLIGA_TEAMS, GER_CUP_EXTRA_TEAMS)
  },

  // --- FRANSA (LIGUE 1 + COUPE DE FRANCE) ---
  {
    boxId: 'FRA_61',
    countryCode: 'FRA',
    countryLabel: '🇫🇷 FRANSA',
    apiLeagueId: 61,
    apiLeagueTitle: '🇫🇷 France Ligue 1 (ID: 61)',
    etmlCategory: 'FRANSA LIGUE 1',
    poolType: 'DFO',
    borderCls: 'border-lime-400/55 bg-gradient-to-b from-[#0c1d4a] to-[#050b1c]',
    headerCls: 'bg-[#102763] text-lime-200 hover:bg-[#153380]',
    badgeCls: 'bg-lime-500/20 text-lime-200 border-lime-400/40',
    teams: mergeUniqueApiTeams(FRA_LIGUE1_TEAMS)
  },
  {
    boxId: 'FRA_66',
    countryCode: 'FRA',
    countryLabel: '🇫🇷 FRANSA',
    apiLeagueId: 66,
    apiLeagueTitle: '🏆 France Coupe de France (ID: 66)',
    etmlCategory: 'FRANSA KUPASI',
    poolType: 'DFO',
    borderCls: 'border-blue-400/55 bg-gradient-to-b from-[#0e2359] to-[#060d24]',
    headerCls: 'bg-[#132f75] text-blue-100 hover:bg-[#193d96]',
    badgeCls: 'bg-blue-500/20 text-blue-200 border-blue-400/40',
    teams: mergeUniqueApiTeams(FRA_LIGUE1_TEAMS, FRA_CUP_EXTRA_TEAMS)
  },

  // --- HOLLANDA (EREDIVISIE + KNVB BEKER) ---
  {
    boxId: 'NED_88',
    countryCode: 'NED',
    countryLabel: '🇳🇱 HOLLANDA',
    apiLeagueId: 88,
    apiLeagueTitle: '🇳🇱 Netherlands Eredivisie (ID: 88)',
    etmlCategory: 'HOLLANDA EREDIVISIE',
    poolType: 'DFO',
    borderCls: 'border-orange-400/55 bg-gradient-to-b from-[#381605] to-[#120702]',
    headerCls: 'bg-[#4a1d07] text-orange-100 hover:bg-[#612609]',
    badgeCls: 'bg-orange-500/20 text-orange-200 border-orange-400/40',
    teams: mergeUniqueApiTeams(NED_EREDIVISIE_TEAMS)
  },
  {
    boxId: 'NED_90',
    countryCode: 'NED',
    countryLabel: '🇳🇱 HOLLANDA',
    apiLeagueId: 90,
    apiLeagueTitle: '🏆 Netherlands KNVB Beker (ID: 90)',
    etmlCategory: 'HOLLANDA KUPASI',
    poolType: 'DFO',
    borderCls: 'border-orange-300/55 bg-gradient-to-b from-[#2e1306] to-[#0f0602]',
    headerCls: 'bg-[#3d1908] text-orange-100 hover:bg-[#52220b]',
    badgeCls: 'bg-orange-500/20 text-orange-200 border-orange-400/40',
    teams: mergeUniqueApiTeams(NED_EREDIVISIE_TEAMS, NED_CUP_EXTRA_TEAMS)
  },

  // --- PORTEKİZ (PRIMEIRA LIGA + TAÇA DE PORTUGAL + TAÇA DA LIGA) ---
  {
    boxId: 'POR_94',
    countryCode: 'POR',
    countryLabel: '🇵🇹 PORTEKİZ',
    apiLeagueId: 94,
    apiLeagueTitle: '🇵🇹 Portugal Primeira Liga (ID: 94)',
    etmlCategory: 'PORTEKİZ PRIMEIRA LIGA',
    poolType: 'DFO',
    borderCls: 'border-emerald-400/55 bg-gradient-to-b from-[#072e1c] to-[#1a0508]',
    headerCls: 'bg-[#0a3d25] text-emerald-100 hover:bg-[#0e5232]',
    badgeCls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
    teams: mergeUniqueApiTeams(POR_PRIMEIRA_TEAMS)
  },
  {
    boxId: 'POR_96',
    countryCode: 'POR',
    countryLabel: '🇵🇹 PORTEKİZ',
    apiLeagueId: 96,
    apiLeagueTitle: '🏆 Portugal Taça de Portugal (ID: 96)',
    etmlCategory: 'PORTEKİZ KUPASI',
    poolType: 'DFO',
    borderCls: 'border-red-400/55 bg-gradient-to-b from-[#33080f] to-[#071f13]',
    headerCls: 'bg-[#450b14] text-red-100 hover:bg-[#590e1a]',
    badgeCls: 'bg-red-500/20 text-red-200 border-red-400/40',
    teams: mergeUniqueApiTeams(POR_PRIMEIRA_TEAMS, POR_CUP_EXTRA_TEAMS)
  },

  // --- DANİMARKA (SUPERLIGA + DBU POKALEN) ---
  {
    boxId: 'DEN_119',
    countryCode: 'DEN',
    countryLabel: '🇩🇰 DANİMARKA',
    apiLeagueId: 119,
    apiLeagueTitle: '🇩🇰 Denmark Superliga (ID: 119)',
    etmlCategory: 'DANİMARKA SUPERLIGA',
    poolType: 'DFO',
    borderCls: 'border-rose-400/55 bg-gradient-to-b from-[#330710] to-[#120306]',
    headerCls: 'bg-[#450a16] text-rose-100 hover:bg-[#590d1c]',
    badgeCls: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
    teams: mergeUniqueApiTeams(DEN_SUPERLIGA_TEAMS)
  },
  {
    boxId: 'DEN_121',
    countryCode: 'DEN',
    countryLabel: '🇩🇰 DANİMARKA',
    apiLeagueId: 121,
    apiLeagueTitle: '🏆 Denmark Landspokal / DBU Pokalen (ID: 121)',
    etmlCategory: 'DANİMARKA KUPASI',
    poolType: 'DFO',
    borderCls: 'border-rose-300/55 bg-gradient-to-b from-[#2b060e] to-[#0f0205]',
    headerCls: 'bg-[#3b0813] text-rose-100 hover:bg-[#4d0b19]',
    badgeCls: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
    teams: mergeUniqueApiTeams(DEN_SUPERLIGA_TEAMS, DEN_CUP_EXTRA_TEAMS)
  },

  // --- İSVİÇRE (SUPER LEAGUE + SCHWEIZER POKAL) ---
  {
    boxId: 'SUI_207',
    countryCode: 'SUI',
    countryLabel: '🇨🇭 İSVİÇRE',
    apiLeagueId: 207,
    apiLeagueTitle: '🇨🇭 Switzerland Super League (ID: 207)',
    etmlCategory: 'İSVİÇRE SUPER LEAGUE',
    poolType: 'DFO',
    borderCls: 'border-red-400/55 bg-gradient-to-b from-[#330808] to-[#120303]',
    headerCls: 'bg-[#470b0b] text-red-100 hover:bg-[#5c0e0e]',
    badgeCls: 'bg-red-500/20 text-red-200 border-red-400/40',
    teams: mergeUniqueApiTeams(SUI_SUPER_TEAMS)
  },
  {
    boxId: 'SUI_209',
    countryCode: 'SUI',
    countryLabel: '🇨🇭 İSVİÇRE',
    apiLeagueId: 209,
    apiLeagueTitle: '🏆 Switzerland Schweizer Pokal (ID: 209)',
    etmlCategory: 'İSVİÇRE KUPASI',
    poolType: 'DFO',
    borderCls: 'border-red-300/55 bg-gradient-to-b from-[#2b0707] to-[#0f0202]',
    headerCls: 'bg-[#3b0909] text-red-100 hover:bg-[#4d0c0c]',
    badgeCls: 'bg-red-500/20 text-red-200 border-red-400/40',
    teams: mergeUniqueApiTeams(SUI_SUPER_TEAMS, SUI_CUP_EXTRA_TEAMS)
  },

  // --- İSVEÇ (ALLSVENSKAN + SVENSKA CUPEN) ---
  {
    boxId: 'SWE_113',
    countryCode: 'SWE',
    countryLabel: '🇸🇪 İSVEÇ',
    apiLeagueId: 113,
    apiLeagueTitle: '🇸🇪 Sweden Allsvenskan (ID: 113)',
    etmlCategory: 'İSVEÇ ALLSVENSKAN',
    poolType: 'DFO',
    borderCls: 'border-yellow-400/55 bg-gradient-to-b from-[#08244a] to-[#040e1f]',
    headerCls: 'bg-[#0b3163] text-yellow-200 hover:bg-[#0f3f80]',
    badgeCls: 'bg-yellow-500/20 text-yellow-200 border-yellow-400/40',
    teams: mergeUniqueApiTeams(SWE_ALLSVENSKAN_TEAMS)
  },
  {
    boxId: 'SWE_115',
    countryCode: 'SWE',
    countryLabel: '🇸🇪 İSVEÇ',
    apiLeagueId: 115,
    apiLeagueTitle: '🏆 Sweden Svenska Cupen (ID: 115)',
    etmlCategory: 'İSVEÇ KUPASI',
    poolType: 'DFO',
    borderCls: 'border-amber-300/55 bg-gradient-to-b from-[#092040] to-[#030b17]',
    headerCls: 'bg-[#0d2b57] text-amber-200 hover:bg-[#113870]',
    badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    teams: mergeUniqueApiTeams(SWE_ALLSVENSKAN_TEAMS, SWE_CUP_EXTRA_TEAMS)
  },

  // --- YUNANİSTAN (SUPER LEAGUE 1 + GREEK CUP) ---
  {
    boxId: 'GRE_197',
    countryCode: 'GRE',
    countryLabel: '🇬🇷 YUNANİSTAN',
    apiLeagueId: 197,
    apiLeagueTitle: '🇬🇷 Greece Super League 1 (ID: 197)',
    etmlCategory: 'YUNANİSTAN SÜPER LİG',
    poolType: 'DFO',
    borderCls: 'border-cyan-400/55 bg-gradient-to-b from-[#072647] to-[#030e1c]',
    headerCls: 'bg-[#0a3461] text-cyan-100 hover:bg-[#0d437d]',
    badgeCls: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40',
    teams: mergeUniqueApiTeams(GRE_SUPER_TEAMS)
  },
  {
    boxId: 'GRE_199',
    countryCode: 'GRE',
    countryLabel: '🇬🇷 YUNANİSTAN',
    apiLeagueId: 199,
    apiLeagueTitle: '🏆 Greece Cup / Kypello Elladas (ID: 199)',
    etmlCategory: 'YUNANİSTAN KUPASI',
    poolType: 'DFO',
    borderCls: 'border-sky-300/55 bg-gradient-to-b from-[#06203d] to-[#020b17]',
    headerCls: 'bg-[#092c54] text-sky-100 hover:bg-[#0c3a6e]',
    badgeCls: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
    teams: mergeUniqueApiTeams(GRE_SUPER_TEAMS, GRE_CUP_EXTRA_TEAMS)
  },

  // --- BULGARİSTAN (PARVA LIGA + BULGARIAN CUP) ---
  {
    boxId: 'BUL_172',
    countryCode: 'BUL',
    countryLabel: '🇧🇬 BULGARİSTAN',
    apiLeagueId: 172,
    apiLeagueTitle: '🇧🇬 Bulgaria First League / Parva Liga (ID: 172)',
    etmlCategory: 'BULGARİSTAN 1. LİG',
    poolType: 'DFO',
    borderCls: 'border-emerald-400/55 bg-gradient-to-b from-[#082b1a] to-[#1a0508]',
    headerCls: 'bg-[#0b3b24] text-emerald-100 hover:bg-[#0f4f30]',
    badgeCls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
    teams: mergeUniqueApiTeams(BUL_PARVA_TEAMS)
  },
  {
    boxId: 'BUL_174',
    countryCode: 'BUL',
    countryLabel: '🇧🇬 BULGARİSTAN',
    apiLeagueId: 174,
    apiLeagueTitle: '🏆 Bulgaria Cup / Kupa na Bulgaria (ID: 174)',
    etmlCategory: 'BULGARİSTAN KUPASI',
    poolType: 'DFO',
    borderCls: 'border-green-400/55 bg-gradient-to-b from-[#072617] to-[#140406]',
    headerCls: 'bg-[#0a3620] text-green-100 hover:bg-[#0e4a2c]',
    badgeCls: 'bg-green-500/20 text-green-200 border-green-400/40',
    teams: mergeUniqueApiTeams(BUL_PARVA_TEAMS, BUL_CUP_EXTRA_TEAMS)
  },

  // --- BELÇİKA (PRO LEAGUE + CROKY CUP) ---
  {
    boxId: 'BEL_144',
    countryCode: 'BEL',
    countryLabel: '🇧🇪 BELÇİKA',
    apiLeagueId: 144,
    apiLeagueTitle: '🇧🇪 Belgium Jupiler Pro League (ID: 144)',
    etmlCategory: 'BELÇİKA PRO LİG',
    poolType: 'DFO',
    borderCls: 'border-amber-400/55 bg-gradient-to-b from-[#2e1605] to-[#120602]',
    headerCls: 'bg-[#421f07] text-amber-100 hover:bg-[#572909]',
    badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    teams: mergeUniqueApiTeams(BEL_PRO_TEAMS)
  },
  {
    boxId: 'BEL_147',
    countryCode: 'BEL',
    countryLabel: '🇧🇪 BELÇİKA',
    apiLeagueId: 147,
    apiLeagueTitle: '🏆 Belgium Cup / Croky Cup (ID: 147)',
    etmlCategory: 'BELÇİKA KUPASI',
    poolType: 'DFO',
    borderCls: 'border-red-400/55 bg-gradient-to-b from-[#2b0909] to-[#120303]',
    headerCls: 'bg-[#3d0d0d] text-red-100 hover:bg-[#521111]',
    badgeCls: 'bg-red-500/20 text-red-200 border-red-400/40',
    teams: mergeUniqueApiTeams(BEL_PRO_TEAMS, BEL_CUP_EXTRA_TEAMS)
  },

  // --- İSKOÇYA (PREMIERSHIP + SCOTTISH CUP + LEAGUE CUP) ---
  {
    boxId: 'SCO_179',
    countryCode: 'SCO',
    countryLabel: '🏴󠁧󠁢󠁳󠁣󠁴󠁿 İSKOÇYA',
    apiLeagueId: 179,
    apiLeagueTitle: '🏴󠁧󠁢󠁳󠁣󠁴󠁿 Scotland Premiership (ID: 179)',
    etmlCategory: 'İSKOÇYA PREMIERSHIP',
    poolType: 'DFO',
    borderCls: 'border-blue-400/55 bg-gradient-to-b from-[#081f4d] to-[#040c21]',
    headerCls: 'bg-[#0b2c6b] text-blue-100 hover:bg-[#0f3a8c]',
    badgeCls: 'bg-blue-500/20 text-blue-200 border-blue-400/40',
    teams: mergeUniqueApiTeams(SCO_PREM_TEAMS)
  },
  {
    boxId: 'SCO_181',
    countryCode: 'SCO',
    countryLabel: '🏴󠁧󠁢󠁳󠁣󠁴󠁿 İSKOÇYA',
    apiLeagueId: 181,
    apiLeagueTitle: '🏆 Scotland FA Cup / Scottish Cup (ID: 181)',
    etmlCategory: 'İSKOÇYA KUPASI',
    poolType: 'DFO',
    borderCls: 'border-indigo-400/55 bg-gradient-to-b from-[#0a1c42] to-[#040a1a]',
    headerCls: 'bg-[#0f2961] text-indigo-100 hover:bg-[#143780]',
    badgeCls: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40',
    teams: mergeUniqueApiTeams(SCO_PREM_TEAMS, SCO_CUP_EXTRA_TEAMS)
  },
  {
    boxId: 'SCO_185',
    countryCode: 'SCO',
    countryLabel: '🏴󠁧󠁢󠁳󠁣󠁴󠁿 İSKOÇYA',
    apiLeagueId: 185,
    apiLeagueTitle: '🏆 Scotland League Cup (ID: 185)',
    etmlCategory: 'İSKOÇYA LİG KUPASI',
    poolType: 'DFO',
    borderCls: 'border-sky-400/55 bg-gradient-to-b from-[#072442] to-[#030e1a]',
    headerCls: 'bg-[#0a325c] text-sky-100 hover:bg-[#0e4278]',
    badgeCls: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
    teams: mergeUniqueApiTeams(SCO_PREM_TEAMS, SCO_CUP_EXTRA_TEAMS)
  },

  // --- AVUSTURYA (BUNDESLIGA + ÖFB CUP) ---
  {
    boxId: 'AUT_218',
    countryCode: 'AUT',
    countryLabel: '🇦🇹 AVUSTURYA',
    apiLeagueId: 218,
    apiLeagueTitle: '🇦🇹 Austria Bundesliga (ID: 218)',
    etmlCategory: 'AVUSTURYA BUNDESLIGA',
    poolType: 'DFO',
    borderCls: 'border-rose-400/55 bg-gradient-to-b from-[#33080e] to-[#120305]',
    headerCls: 'bg-[#470b14] text-rose-100 hover:bg-[#5c0e1a]',
    badgeCls: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
    teams: mergeUniqueApiTeams(AUT_BUNDESLIGA_TEAMS)
  },
  {
    boxId: 'AUT_220',
    countryCode: 'AUT',
    countryLabel: '🇦🇹 AVUSTURYA',
    apiLeagueId: 220,
    apiLeagueTitle: '🏆 Austria ÖFB Cup (ID: 220)',
    etmlCategory: 'AVUSTURYA KUPASI',
    poolType: 'DFO',
    borderCls: 'border-red-400/55 bg-gradient-to-b from-[#2b070c] to-[#0f0204]',
    headerCls: 'bg-[#3d0a11] text-red-100 hover:bg-[#520d17]',
    badgeCls: 'bg-red-500/20 text-red-200 border-red-400/40',
    teams: mergeUniqueApiTeams(AUT_BUNDESLIGA_TEAMS, AUT_CUP_EXTRA_TEAMS)
  },

  // --- NORVEÇ, POLONYA, ÇEKYA, HIRVATİSTAN, SIRBİSTAN, UKRAYNA ---
  {
    boxId: 'NOR_103',
    countryCode: 'NOR',
    countryLabel: '🇳🇴 NORVEÇ',
    apiLeagueId: 103,
    apiLeagueTitle: '🇳🇴 Norway Eliteserien (ID: 103)',
    etmlCategory: 'NORVEÇ ELITESERIEN',
    poolType: 'DFO',
    borderCls: 'border-sky-400/55 bg-gradient-to-b from-[#082247] to-[#170408]',
    headerCls: 'bg-[#0b3063] text-sky-100 hover:bg-[#0f3f82]',
    badgeCls: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
    teams: mergeUniqueApiTeams(NOR_ELITESERIEN_TEAMS)
  },
  {
    boxId: 'POL_106',
    countryCode: 'POL',
    countryLabel: '🇵🇱 POLONYA',
    apiLeagueId: 106,
    apiLeagueTitle: '🇵🇱 Poland Ekstraklasa (ID: 106)',
    etmlCategory: 'POLONYA EKSTRAKLASA',
    poolType: 'DFO',
    borderCls: 'border-rose-400/55 bg-gradient-to-b from-[#330912] to-[#120306]',
    headerCls: 'bg-[#470c19] text-rose-100 hover:bg-[#5c1020]',
    badgeCls: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
    teams: mergeUniqueApiTeams(POL_EKSTRAKLASA_TEAMS)
  },
  {
    boxId: 'CZE_345',
    countryCode: 'CZE',
    countryLabel: '🇨🇿 ÇEKYA',
    apiLeagueId: 345,
    apiLeagueTitle: '🇨🇿 Czech Liga (ID: 345)',
    etmlCategory: 'ÇEKYA 1. LİG',
    poolType: 'DFO',
    borderCls: 'border-blue-400/55 bg-gradient-to-b from-[#0a214a] to-[#1a0509]',
    headerCls: 'bg-[#0e2e66] text-blue-100 hover:bg-[#133d87]',
    badgeCls: 'bg-blue-500/20 text-blue-200 border-blue-400/40',
    teams: mergeUniqueApiTeams(CZE_LIGA_TEAMS)
  },
  {
    boxId: 'CRO_210',
    countryCode: 'CRO',
    countryLabel: '🇭🇷 HIRVATİSTAN',
    apiLeagueId: 210,
    apiLeagueTitle: '🇭🇷 Croatia HNL (ID: 210)',
    etmlCategory: 'HIRVATİSTAN HNL',
    poolType: 'DFO',
    borderCls: 'border-red-400/55 bg-gradient-to-b from-[#2e0810] to-[#071938]',
    headerCls: 'bg-[#420b17] text-red-100 hover:bg-[#570f1e]',
    badgeCls: 'bg-red-500/20 text-red-200 border-red-400/40',
    teams: mergeUniqueApiTeams(CRO_HNL_TEAMS)
  },
  {
    boxId: 'SRB_286',
    countryCode: 'SRB',
    countryLabel: '🇷🇸 SIRBİSTAN',
    apiLeagueId: 286,
    apiLeagueTitle: '🇷🇸 Serbia Super Liga (ID: 286)',
    etmlCategory: 'SIRBİSTAN SÜPER LİG',
    poolType: 'DFO',
    borderCls: 'border-rose-400/55 bg-gradient-to-b from-[#2e0914] to-[#081633]',
    headerCls: 'bg-[#420d1d] text-rose-100 hover:bg-[#571126]',
    badgeCls: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
    teams: mergeUniqueApiTeams(SRB_SUPERLIGA_TEAMS)
  },
  {
    boxId: 'UKR_333',
    countryCode: 'UKR',
    countryLabel: '🇺🇦 UKRAYNA',
    apiLeagueId: 333,
    apiLeagueTitle: '🇺🇦 Ukraine Premier League (ID: 333)',
    etmlCategory: 'UKRAYNA PREMIER LİG',
    poolType: 'DFO',
    borderCls: 'border-yellow-400/55 bg-gradient-to-b from-[#09244d] to-[#1f1904]',
    headerCls: 'bg-[#0d336b] text-yellow-200 hover:bg-[#12428a]',
    badgeCls: 'bg-yellow-500/20 text-yellow-200 border-yellow-400/40',
    teams: mergeUniqueApiTeams(UKR_PREMIER_TEAMS)
  }
];

// Eski referans uyumluluğu için:
export const TURKEY_ALL_API_BOXES = ALL_API_POOL_BOXES.filter((b) => b.countryCode === 'TR');

// ============================================================================
// FOTMOB LOGO KÖPRÜSÜ (themeEngine.ts İÇİN %100 LOGO KORUMA KALKANI)
// ============================================================================
const BRIDGE_LOOKUP: Record<string, string> = {};
ALL_API_POOL_BOXES.forEach((box) => {
  box.teams.forEach((team) => {
    if (team.fotmobBridgeKey) {
      BRIDGE_LOOKUP[team.apiName.toUpperCase()] = team.fotmobBridgeKey;
    }
  });
});

export function resolveFotmobLookupName(rawTeamName: string): string {
  const clean = String(rawTeamName || '').trim();
  if (!clean) return '';
  return BRIDGE_LOOKUP[clean.toUpperCase()] || clean;
}