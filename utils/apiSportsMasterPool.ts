// utils/apiSportsMasterPool.ts
// EVLADİYELİK SAF API-SPORTS (v3.football.api-sports.io) TAKIM & LİG HAVUZU ALTYAPISI
// KURAL: Bültene ve veritabanına SADECE "apiName" (API'deki birebir orijinal isim) yazılır!

export interface RawApiTeamEntry {
  /** API-Sports'taki resmi takım ID'si (opsiyonel referans, direkt fixture eşleşmesi için) */
  apiTeamId?: number;
  /** DEĞİŞTİRİLMEZ! API-Sports'taki harfi harfine resmi isim (Bültene direkt bu basılır) */
  apiName: string;
  /** Sadece senin arama kutusunda kolay bulman için ipuçları (Bültene ASLA yazılmaz!) */
  searchHints: string[];
  /** Mevcut themeEngine / FotMob logo eşleştiricisinde zaten kayıtlı olan anahtar kelime (Logo kaybını %100 önler) */
  fotmobBridgeKey?: string;
}

export interface ApiCategoryBox {
  boxId: string;
  countryCode: 'TR' | 'ENG' | 'ESP' | 'ITA' | 'GER' | 'FRA' | 'UEFA';
  /** API-Sports Resmi League ID (Örn: 203 = Süper Lig, 204 = 1. Lig, 206 = Cup) */
  apiLeagueId: number;
  /** API-Sports'taki Resmi Lig Başlığı */
  apiLeagueTitle: string;
  /** Bizim sistemde kart temasını ve TFF/DFO puan havuzunu tetikleyen kategori adı */
  etmlCategory: string;
  poolType: 'TFF' | 'DFO';
  borderCls: string;
  headerCls: string;
  badgeCls: string;
  teams: RawApiTeamEntry[];
}

// ============================================================================
// 1. KUTU: TURKEY - SÜPER LİG (API-Sports League ID: 203)
// ============================================================================
export const TR_SUPER_LIG_203: ApiCategoryBox = {
  boxId: 'TR_203',
  countryCode: 'TR',
  apiLeagueId: 203,
  apiLeagueTitle: 'Süper Lig (ID: 203)',
  etmlCategory: 'TÜRKİYE SÜPER LİG',
  poolType: 'TFF',
  borderCls: 'border-rose-500/60 bg-gradient-to-b from-[#29050d] via-[#170308] to-[#0c0204]',
  headerCls: 'bg-rose-950/90 border-b border-rose-500/40 text-rose-100',
  badgeCls: 'bg-rose-500/20 text-rose-200 border-rose-400/40',
  teams: [
    { apiTeamId: 996, apiName: 'Alanyaspor', searchHints: ['alanya', 'corendon alanyaspor'], fotmobBridgeKey: 'ALANYASPOR' },
    { apiTeamId: 3566, apiName: 'Amed', searchHints: ['amedspor', 'amed sk', 'amed sportif faaliyetler'], fotmobBridgeKey: 'AMEDSPOR' },
    { apiTeamId: 549, apiName: 'Besiktas', searchHints: ['beşiktaş', 'besiktas jk'], fotmobBridgeKey: 'BEŞİKTAŞ' },
    { apiTeamId: 1007, apiName: 'Caykur Rizespor', searchHints: ['çaykur rizespor', 'rizespor', 'rize'], fotmobBridgeKey: 'ÇAYKUR RİZESPOR' },
    { apiTeamId: 3573, apiName: 'Corum FK', searchHints: ['çorum fk', 'ahlatcı çorum', 'çorumspor', 'corum belediyespor'], fotmobBridgeKey: 'ÇORUM FK' },
    { apiTeamId: 1009, apiName: 'Erzurum BB', searchHints: ['erzurumspor fk', 'erzurumspor', 'bb erzurumspor'], fotmobBridgeKey: 'ERZURUMSPOR FK' },
    { apiTeamId: 3578, apiName: 'Eyupspor', searchHints: ['eyüpspor', 'ikas eyüpspor'], fotmobBridgeKey: 'EYÜPSPOR' },
    { apiTeamId: 611, apiName: 'Fenerbahce', searchHints: ['fenerbahçe', 'fb'], fotmobBridgeKey: 'FENERBAHÇE' },
    { apiTeamId: 645, apiName: 'Galatasaray', searchHints: ['gs', 'cimbom'], fotmobBridgeKey: 'GALATASARAY' },
    { apiTeamId: 3574, apiName: 'Gazişehir Gaziantep', searchHints: ['gaziantep fk', 'gaziantep', 'gfk'], fotmobBridgeKey: 'GAZİANTEP FK' },
    { apiTeamId: 1002, apiName: 'Genclerbirligi', searchHints: ['gençlerbirliği', 'gencler'], fotmobBridgeKey: 'GENÇLERBİRLİĞİ' },
    { apiTeamId: 994, apiName: 'Goztepe', searchHints: ['göztepe', 'gözgöz'], fotmobBridgeKey: 'GÖZTEPE' },
    { apiTeamId: 564, apiName: 'Istanbul Basaksehir', searchHints: ['başakşehir', 'rams başakşehir', 'medipol başakşehir', 'basaksehir'], fotmobBridgeKey: 'BAŞAKŞEHİR' },
    { apiTeamId: 1004, apiName: 'Kasimpasa', searchHints: ['kasımpaşa'], fotmobBridgeKey: 'KASIMPAŞA' },
    { apiTeamId: 3589, apiName: 'Kocaelispor', searchHints: ['kocaeli'], fotmobBridgeKey: 'KOCAELİSPOR' },
    { apiTeamId: 607, apiName: 'Konyaspor', searchHints: ['tümosan konyaspor', 'atiker konyaspor', 'konya'], fotmobBridgeKey: 'KONYASPOR' },
    { apiTeamId: 3601, apiName: 'Samsunspor', searchHints: ['samsun'], fotmobBridgeKey: 'SAMSUNSPOR' },
    { apiTeamId: 998, apiName: 'Trabzonspor', searchHints: ['trabzon', 'ts'], fotmobBridgeKey: 'TRABZONSPOR' }
  ]
};

// ============================================================================
// 2. KUTU: TURKEY - 1. LİG (API-Sports League ID: 204)
// ============================================================================
export const TR_1_LIG_204: ApiCategoryBox = {
  boxId: 'TR_204',
  countryCode: 'TR',
  apiLeagueId: 204,
  apiLeagueTitle: '1. Lig (ID: 204)',
  etmlCategory: 'TÜRKİYE TFF 1. LİG',
  poolType: 'TFF',
  borderCls: 'border-amber-500/60 bg-gradient-to-b from-[#291205] via-[#170903] to-[#0c0502]',
  headerCls: 'bg-amber-950/90 border-b border-amber-500/40 text-amber-100',
  badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  teams: [
    { apiTeamId: 3563, apiName: 'Adana Demirspor', searchHints: ['adana demir', 'ads'], fotmobBridgeKey: 'ADANA DEMİRSPOR' },
    { apiTeamId: 1005, apiName: 'Antalyaspor', searchHints: ['antalya', 'onvo antalyaspor'], fotmobBridgeKey: 'ANTALYASPOR' },
    { apiTeamId: 3569, apiName: 'Bandirmaspor', searchHints: ['bandırmaspor', 'bandırma'], fotmobBridgeKey: 'BANDIRMASPOR' },
    { apiTeamId: 7397, apiName: 'Batman Petrolspor', searchHints: ['batman petrol', 'batman'], fotmobBridgeKey: 'BATMAN PETROLSPOR' },
    { apiTeamId: 3571, apiName: 'BB Bodrumspor', searchHints: ['bodrum fk', 'bodrumspor', 'sipay bodrum fk'], fotmobBridgeKey: 'BODRUM FK' },
    { apiTeamId: 3572, apiName: 'Boluspor', searchHints: ['bolu'], fotmobBridgeKey: 'BOLUSPOR' },
    { apiTeamId: 1000, apiName: 'Bursaspor', searchHints: ['bursa'], fotmobBridgeKey: 'BURSASPOR' },
    { apiTeamId: 7404, apiName: 'Erokspor', searchHints: ['esenler erokspor', 'erok'], fotmobBridgeKey: 'ESENLER EROKSPOR' },
    { apiTeamId: 3584, apiName: 'Fatih Karagümrük', searchHints: ['fatih karagumruk', 'karagümrük', 'karagumruk'], fotmobBridgeKey: 'FATİH KARAGÜMRÜK' },
    { apiTeamId: 3575, apiName: 'Hatayspor', searchHints: ['hatay', 'atakaş hatayspor'], fotmobBridgeKey: 'HATAYSPOR' },
    { apiTeamId: 19660, apiName: 'Iğdır FK', searchHints: ['igdir fk', 'alagöz holding ığdır', 'igdir belediyespor'], fotmobBridgeKey: 'IĞDIR FK' },
    { apiTeamId: 3577, apiName: 'Istanbulspor', searchHints: ['istanbulspor'], fotmobBridgeKey: 'İSTANBULSPOR' },
    { apiTeamId: 1001, apiName: 'Kayserispor', searchHints: ['kayseri', 'bellona kayserispor'], fotmobBridgeKey: 'KAYSERİSPOR' },
    { apiTeamId: 3588, apiName: 'Keçiörengücü', searchHints: ['keciorengucu', 'ankara keçiörengücü'], fotmobBridgeKey: 'KEÇİÖRENGÜCÜ' },
    { apiTeamId: 3592, apiName: 'Manisa BBSK', searchHints: ['manisa fk', 'manisa'], fotmobBridgeKey: 'MANİSA FK' },
    { apiTeamId: 19663, apiName: 'Mardin BB', searchHints: ['mardin 1969 spor', 'mardinspor', 'mardin'], fotmobBridgeKey: 'MARDİN 1969 SPOR' },
    { apiTeamId: 7420, apiName: 'Muğlaspor', searchHints: ['muglaspor', 'muğla'], fotmobBridgeKey: 'MUĞLASPOR' },
    { apiTeamId: 3599, apiName: 'Pendikspor', searchHints: ['pendik'], fotmobBridgeKey: 'PENDİKSPOR' },
    { apiTeamId: 3600, apiName: 'Sakaryaspor', searchHints: ['sakarya'], fotmobBridgeKey: 'SAKARYASPOR' },
    { apiTeamId: 3603, apiName: 'Sariyer', searchHints: ['sarıyer', 'sarıyerspor'], fotmobBridgeKey: 'SARIYER' },
    { apiTeamId: 1006, apiName: 'Sivasspor', searchHints: ['sivas'], fotmobBridgeKey: 'SİVASSPOR' },
    { apiTeamId: 3576, apiName: 'Ümraniyespor', searchHints: ['umraniyespor', 'ümraniye'], fotmobBridgeKey: 'ÜMRANİYESPOR' },
    { apiTeamId: 7433, apiName: 'Van BB', searchHints: ['vanspor fk', 'vanspor', 'van spor'], fotmobBridgeKey: 'VANSPOR FK' }
  ]
};

// ============================================================================
// ZTK ALT LİG (2. LİG / 3. LİG) KUPA TAKIMLARI (SAF API-SPORTS İSİMLERİ)
// ============================================================================
export const TR_CUP_LOWER_TEAMS: RawApiTeamEntry[] = [
  { apiName: '24 Erzincanspor', searchHints: ['erzincanspor', 'anagold 24 erzincanspor'], fotmobBridgeKey: '24 ERZİNCANSPOR' },
  { apiName: '52 Orduspor FK', searchHints: ['orduspor', 'yeni orduspor'], fotmobBridgeKey: '52 ORDUSPOR FK' },
  { apiName: '68 Aksaray Belediyespor', searchHints: ['aksarayspor', 'motolux 68 aksaray'], fotmobBridgeKey: '68 AKSARAY BELEDİYESPOR' },
  { apiName: 'Adana 1954 FK', searchHints: ['adana 01 fk', 'adana 1954'], fotmobBridgeKey: 'ADANA 01 FK' },
  { apiName: 'Aliağa FAŞ', searchHints: ['aliağa fk', 'aliaga fas', 'aliağaspor'], fotmobBridgeKey: 'ALİAĞA FK' },
  { apiName: 'Altay', searchHints: ['altay sk', 'izmir altay'], fotmobBridgeKey: 'ALTAY' },
  { apiName: 'Altinordu', searchHints: ['altınordu'], fotmobBridgeKey: 'ALTINORDU' },
  { apiName: 'Ankara Demirspor', searchHints: ['ankara demir'], fotmobBridgeKey: 'ANKARA DEMİRSPOR' },
  { apiName: 'Ankaragucu', searchHints: ['mke ankaragücü', 'ankaragücü'], fotmobBridgeKey: 'ANKARAGÜCÜ' },
  { apiName: 'Ankaraspor', searchHints: ['sincan belediyesi ankaraspor', 'osmanlıspor'], fotmobBridgeKey: 'ANKARASPOR' },
  { apiName: 'Arnavutköy Belediyespor', searchHints: ['arnavutkoy'], fotmobBridgeKey: 'ARNAVUTKÖY BELEDİYESPOR' },
  { apiName: 'Ayvalıkgücü Belediyespor', searchHints: ['ayvalikgucu', 'ayvalıkgücü'], fotmobBridgeKey: 'AYVALIKGÜCÜ BELEDİYESPOR' },
  { apiName: 'Batman Petrolspor', searchHints: ['batman'], fotmobBridgeKey: 'BATMAN PETROLSPOR' },
  { apiName: 'Bayburt İÖİ', searchHints: ['bayburt özel idare', 'bayburtspor'], fotmobBridgeKey: 'BAYBURT ÖZEL İDARE' },
  { apiName: 'Belediye Derincespor', searchHints: ['derincespor'], fotmobBridgeKey: 'BELEDİYE DERİNCESPOR' },
  { apiName: 'Beyoğlu Yeni Çarşı', searchHints: ['beyoglu yeni carsi', 'halide edip adıvar'], fotmobBridgeKey: 'BEYOĞLU YENİ ÇARŞI' },
  { apiName: 'Bornova 1877', searchHints: ['bornova fk', 'bornova'], fotmobBridgeKey: 'BORNOVA 1877' },
  { apiName: 'Bursa Nilüfer FK', searchHints: ['bursa nilüferspor', 'nilüfer belediyespor', 'nilufer'], fotmobBridgeKey: 'BURSA NİLÜFER FK' },
  { apiName: 'Çankaya FK', searchHints: ['cankaya fk'], fotmobBridgeKey: 'ÇANKAYA FK' },
  { apiName: 'Çorluspor 1947', searchHints: ['corluspor'], fotmobBridgeKey: 'ÇORLUSPOR 1947' },
  { apiName: 'Diyarbekirspor', searchHints: ['diyarbekir'], fotmobBridgeKey: 'DİYARBEKİRSPOR' },
  { apiName: 'Düzcespor', searchHints: ['duzcespor'], fotmobBridgeKey: 'DÜZCESPOR' },
  { apiName: 'Edirnespor', searchHints: ['edirne'], fotmobBridgeKey: 'EDİRNESPOR' },
  { apiName: 'Elazigspor', searchHints: ['elazığspor', 'çimentaş elazığspor'], fotmobBridgeKey: 'ELAZIĞSPOR' },
  { apiName: 'Erbaaspor', searchHints: ['merkür jet erbaaspor', 'erbaa'], fotmobBridgeKey: 'ERBAASPOR' },
  { apiName: 'Ergene Velimeşe', searchHints: ['velimeşespor'], fotmobBridgeKey: 'ERGENE VELİMEŞE' },
  { apiName: 'Eskişehirspor', searchHints: ['eskisehirspor', 'eses'], fotmobBridgeKey: 'ESKİŞEHİRSPOR' },
  { apiName: 'Etimesgut Belediyespor', searchHints: ['etimesgutspor'], fotmobBridgeKey: 'ETİMESGUT BELEDİYESPOR' },
  { apiName: 'Fatsa Belediyespor', searchHints: ['fatsa'], fotmobBridgeKey: 'FATSA BELEDİYESPOR' },
  { apiName: 'Fethiyespor', searchHints: ['fethiye'], fotmobBridgeKey: 'FETHİYESPOR' },
  { apiName: 'Giresunspor', searchHints: ['giresun'], fotmobBridgeKey: 'GİRESUNSPOR' },
  { apiName: 'İnegölspor', searchHints: ['inegolspor', 'inegöl'], fotmobBridgeKey: 'İNEGÖLSPOR' },
  { apiName: 'İskenderun FK', searchHints: ['iskenderunspor', 'iskenderun'], fotmobBridgeKey: 'İSKENDERUNSPOR' },
  { apiName: 'Isparta 32 Spor', searchHints: ['ispartaspor', 'ısparta 32'], fotmobBridgeKey: 'ISPARTA 32 SPOR' },
  { apiName: 'Karacabey Birlikspor', searchHints: ['karacabey belediyespor', 'karacabey'], fotmobBridgeKey: 'KARACABEY BELEDİYESPOR' },
  { apiName: 'Karaköprü Belediyespor', searchHints: ['karakopru'], fotmobBridgeKey: 'KARAKÖPRÜ BELEDİYESPOR' },
  { apiName: 'Karaman Belediyespor', searchHints: ['karaman fk', 'karaman'], fotmobBridgeKey: 'KARAMAN FK' },
  { apiName: 'Karsiyaka', searchHints: ['karşıyaka', 'ksk'], fotmobBridgeKey: 'KARŞIYAKA' },
  { apiName: 'Kastamonuspor 1966', searchHints: ['gmg kastamonuspor', 'kastamonuspor'], fotmobBridgeKey: 'KASTAMONUSPOR' },
  { apiName: 'Kepez Belediyespor', searchHints: ['kepezspor', 'kepez'], fotmobBridgeKey: 'KEPEZSPOR' },
  { apiName: 'Kırklarelispor', searchHints: ['kirklarelispor'], fotmobBridgeKey: 'KIRKLARELİSPOR' },
  { apiName: 'Kırşehir Belediyespor', searchHints: ['kırşehir fsk', 'kirsehir'], fotmobBridgeKey: 'KIRŞEHİR FSK' },
  { apiName: 'Kuşadasıspor', searchHints: ['kusadasispor'], fotmobBridgeKey: 'KUŞADASISPOR' },
  { apiName: 'Küçükçekmece Sinopspor', searchHints: ['sinopspor', 'kucukcekmece sinop'], fotmobBridgeKey: 'KÜÇÜKÇEKMECE SİNOPSPOR' },
  { apiName: 'Menemen Belediyespor', searchHints: ['menemen fk', 'menemenspor'], fotmobBridgeKey: 'MENEMEN FK' },
  { apiName: 'Mersin Idman Yurdu', searchHints: ['yeni mersin idmanyurdu', 'yeni mersin iy', 'içel idmanyurdu'], fotmobBridgeKey: 'YENİ MERSİN İDMANYURDU' },
  { apiName: 'Muş 1984 Muşspor', searchHints: ['muşspor', 'musspor'], fotmobBridgeKey: 'MUŞSPOR' },
  { apiName: 'Nazilli Belediyespor', searchHints: ['nazillispor'], fotmobBridgeKey: 'NAZİLLİSPOR' },
  { apiName: 'Orduspor 1967', searchHints: ['orduspor 1967 sk'], fotmobBridgeKey: 'ORDUSPOR 1967' },
  { apiName: 'Osmaniyespor FK', searchHints: ['osmaniyespor'], fotmobBridgeKey: 'OSMANİYESPOR FK' },
  { apiName: 'Pazarspor', searchHints: ['pazar'], fotmobBridgeKey: 'PAZARSPOR' },
  { apiName: 'Sanliurfaspor', searchHints: ['şanlıurfaspor', 'urfaspor'], fotmobBridgeKey: 'ŞANLIURFASPOR' },
  { apiName: 'Sebat Gençlikspor', searchHints: ['sebat genclik', 'akçaabat sebat'], fotmobBridgeKey: 'SEBAT GENÇLİKSPOR' },
  { apiName: 'Serik Belediyespor', searchHints: ['serik fk', 'serik'], fotmobBridgeKey: 'SERİK BELEDİYESPOR' },
  { apiName: 'Silivrispor', searchHints: ['silivri'], fotmobBridgeKey: 'SİLİVRİSPOR' },
  { apiName: 'Somaspor', searchHints: ['soma'], fotmobBridgeKey: 'SOMASPOR' },
  { apiName: 'Tire 1922', searchHints: ['bucaspor 1928', 'bucaspor'], fotmobBridgeKey: 'BUCASPOR 1928' },
  { apiName: 'Turgutluspor', searchHints: ['turgutlu'], fotmobBridgeKey: 'TURGUTLUSPOR' },
  { apiName: 'Tuzlaspor', searchHints: ['beykoz anadolu', 'beykoz a.ş.'], fotmobBridgeKey: 'BEYKOZ ANADOLU' },
  { apiName: 'Uşakspor', searchHints: ['usakspor'], fotmobBridgeKey: 'UŞAKSPOR' },
  { apiName: 'Viranşehir Belediyespor', searchHints: ['viransehir'], fotmobBridgeKey: 'VİRANŞEHİR BELEDİYESPOR' },
  { apiName: 'Yozgat Belediyesi Bozokspor', searchHints: ['bozokspor', 'yozgat'], fotmobBridgeKey: 'BOZOKSPOR' },
  { apiName: 'Zonguldak Kömürspor', searchHints: ['zonguldakspor fk', 'zonguldak'], fotmobBridgeKey: 'ZONGULDAKSPOR FK' }
];

// Tekrarsız birleştirici (Aynı apiName hem ligde hem kupada varsa tek kayıt tutar)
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
// 3. KUTU: TURKEY - CUP / ZİRAAT TÜRKİYE KUPASI (API-Sports League ID: 206)
// (Grup aşamasına doğrudan girecek Süper Lig devleri + 1. Lig + Aktif Kupa Takımları)
// ============================================================================
export const TR_CUP_206: ApiCategoryBox = {
  boxId: 'TR_206',
  countryCode: 'TR',
  apiLeagueId: 206,
  apiLeagueTitle: 'Cup / Türkiye Kupası (ID: 206)',
  etmlCategory: 'ZİRAAT TÜRKİYE KUPASI',
  poolType: 'TFF',
  borderCls: 'border-red-500/70 bg-gradient-to-b from-[#36040e] via-[#1c0208] to-[#0d0104]',
  headerCls: 'bg-red-950/95 border-b border-red-500/50 text-red-100',
  badgeCls: 'bg-red-500/20 text-red-200 border-red-400/45',
  teams: mergeUniqueApiTeams(
    TR_SUPER_LIG_203.teams,
    TR_1_LIG_204.teams,
    TR_CUP_LOWER_TEAMS
  )
};

export const TURKEY_ALL_API_BOXES: ApiCategoryBox[] = [
  TR_SUPER_LIG_203,
  TR_1_LIG_204,
  TR_CUP_206
];

// ============================================================================
// FOTMOB LOGO KÖPRÜSÜ (themeEngine.ts İÇİN %100 LOGO KORUMA KALKANI)
// Bültene "Gazişehir Gaziantep", "BB Bodrumspor", "Istanbul Basaksehir" veya "Tire 1922"
// gibi ham API ismi yazıldığında FotMob logonun ASLA kaybolmamasını sağlar!
// ============================================================================
const BRIDGE_LOOKUP: Record<string, string> = {};
TURKEY_ALL_API_BOXES.forEach((box) => {
  box.teams.forEach((t) => {
    if (t.fotmobBridgeKey) {
      BRIDGE_LOOKUP[t.apiName.toUpperCase()] = t.fotmobBridgeKey;
    }
  });
});

export function resolveFotmobLookupName(rawTeamName: string): string {
  const clean = String(rawTeamName || '').trim();
  if (!clean) return '';
  return BRIDGE_LOOKUP[clean.toUpperCase()] || clean;
}

// ============================================================================
// YILLIK OTOMATİK SEZON GÜNCELLEYİCİ (YILDA SADECE 1 API KOTASI HARCAR!)
// Yeni sezonda (2027, 2028...) tek tuşla API-Sports'tan o sezonun resmi takım
// listesini çekip localStorage / Supabase önbelleğine yazar.
// ============================================================================
export async function syncLeagueTeamsFromApiSports(
  apiLeagueId: number,
  seasonYear: number,
  apiKey: string
): Promise<RawApiTeamEntry[]> {
  const res = await fetch(
    `https://v3.football.api-sports.io/teams?league=${apiLeagueId}&season=${seasonYear}`,
    {
      headers: {
        'x-apisports-key': apiKey,
        'x-rapidapi-host': 'v3.football.api-sports.io'
      }
    }
  );
  const json = await res.json();
  if (!Array.isArray(json?.response)) return [];

  return json.response
    .map((item: any) => ({
      apiTeamId: Number(item?.team?.id || 0) || undefined,
      apiName: String(item?.team?.name || '').trim(), // %100 SAF API İSMİ!
      searchHints: [String(item?.team?.code || '').toLowerCase()].filter(Boolean)
    }))
    .filter((x: RawApiTeamEntry) => Boolean(x.apiName))
    .sort((a: RawApiTeamEntry, b: RawApiTeamEntry) => a.apiName.localeCompare(b.apiName, 'en'));
}