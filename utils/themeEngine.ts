import { getClubLogoUrl } from '@/components/FavoriteTeamSelector';
import { resolveFotmobLookupName } from './apiSportsMasterPool';
﻿// ============================================================================
// 🏭 ETM LİGİ MERKEZ LOJİSTİK DEPOSU (THEME & LOGO ENGINE) 🏭
// ============================================================================
import { supabase } from '@/utils/supabase';
// 🔴 1. ANA YARIŞMACI LİSTESİ (ORJİNAL ŞİFRELER GERİ GELDİ)
export const TEST_ACCOUNTS: Record<string, { pass: string, name: string }> = {
  "mankoman": { pass: "123456", name: "MANKOMAN (ADMİN)" },
  "262740": { pass: "4940", name: "ABDULLAH DİK" },
  "262705": { pass: "1405", name: "AHMET BİRCAN 🏆" },
  "351925": { pass: "1925", name: "ALİOS GÖZTEPE" },
  "262735": { pass: "1925", name: "AYGÜN AKKEÇELİ" },
  "262723": { pass: "3223", name: "AYHAN LUŞOĞLU" },
  "262749": { pass: "5849", name: "B.VEYSELOĞLU EROL" },
  "262708": { pass: "1708", name: "BAYRAM YILMAZ" },
  "262718": { pass: "2718", name: "BEKİR KARADAĞ" },
  "262716": { pass: "2516", name: "BİROL DEMİREL" },
  "262772": { pass: "8172", name: "CEMAL SİVRİKAYA 🏆" },
  "262703": { pass: "1203", name: "CEMALETTİN BELLİ" },
  "262790": { pass: "9988", name: "CUMALİ SÖKER" },
  "262755": { pass: "6455", name: "DOĞAÇ ALKAN" },
  "262756": { pass: "7181", name: "EYÜP KARACAOĞLU" },
  "262731": { pass: "4031", name: "FATİH AYAN" },
  "262706": { pass: "1506", name: "GAZİ AYAN 🏆🏆" },
  "262707": { pass: "1607", name: "HAKAN AYAN" },
  "262726": { pass: "3526", name: "HUDAVER TOPARDIC" },
  "262725": { pass: "3425", name: "İLYAS KAZDAL" },
  "262744": { pass: "5344", name: "İLYAS UYGUN" },
  "262714": { pass: "2314", name: "İSMAİL EKER 🏆" },
  "262813": { pass: "2862", name: "KEMAL ERSOY" },
  "262734": { pass: "4334", name: "LEVENT YILDIRIM" },
  "262750": { pass: "5950", name: "MAHMUT CBR" },
  "262736": { pass: "4536", name: "MEHMET ALİ KARA" },
  "262758": { pass: "6758", name: "MELİH PINAR" },
  "262738": { pass: "4738", name: "MEVLÜT EVLER" },
  "262733": { pass: "4233", name: "MUHSİN ASİLKAN" },    
  "262702": { pass: "1102", name: "MURAT KARA" },
  "262763": { pass: "7263", name: "MUSTAFA ELMAS" },
  "262721": { pass: "3021", name: "MUSTAFA GÜMÜŞÇÜ" },  
  "262754": { pass: "6354", name: "OSMAN ALİ AYDIN 🏆" },
  "262770": { pass: "7970", name: "OZKAYA MAZAKALI BAYRAM" },
  "262728": { pass: "3528", name: "ÖNDER ASLAN" },
  "262730": { pass: "3930", name: "ÖNDER IŞIK" },
  "262732": { pass: "4132", name: "R. İLHAN KARACA 🏆🏆" },
  "262711": { pass: "2011", name: "RIDVAN DOGER" },
  "262741": { pass: "5041", name: "SABAHATTİN ÇAYLAK" },
  "262709": { pass: "1809", name: "SALİH KARACAOĞLU" },
  "262747": { pass: "5647", name: "SAVAŞ ÇAĞLAYAN" },
  "262786": { pass: "9586", name: "SEDAT DİŞLİ" },
  "262816": { pass: "6182", name: "SEDAT SEDAT" },
  "262737": { pass: "4637", name: "ŞAHİN GEZGİNCİ" },
  "262715": { pass: "2415", name: "ŞEMSETTIN DÜGER" },
  "262774": { pass: "8374", name: "ŞENOL CAN ÇAKICI" },
  "262739": { pass: "4839", name: "UĞUR GÜRBÜZ" },
  "262719": { pass: "2819", name: "UĞUR VARDAR" },
  "262771": { pass: "8071", name: "ULAŞ ADIGÜZEL" },
  "262704": { pass: "1304", name: "YAPAY ZEKA" },
  "262782": { pass: "9182", name: "YUSUF ERBAY" },
  "262753": { pass: "6253", name: "YUSUF KIZILTUĞ" }
};

export const staticPlayersList: Record<string, string> = Object.keys(TEST_ACCOUNTS).reduce((acc, key) => {
  if (key !== "mankoman") acc[key] = TEST_ACCOUNTS[key].name;
  return acc;
}, {} as Record<string, string>);

// 🔴 HAFTA İSİMLENDİRME SÖZLÜĞÜ (MASKELEME MOTORU) 🔴
export const customWeekNames: Record<number, string> = {
  12: "12. HAFTA (18-19 EYLÜL)",
  13: "13. HAFTA (20 EYLÜL)",
  14: "14. HAFTA (24-25-26 EYLÜL)"
};

export const getWeekLabel = (weekNum: number | string) => {
  const w = Number(weekNum);
  if (w === 15) return "15. HAFTA (27-28-29 EYLÜL)";
  return `${w}. HAFTA`;
};

// 🔴 2. LİG HAVUZU VE KATEGORİLER
export const LIG_HAVUZU: Record<string, string[]> = {
  "TÜRKİYE SÜPER LİG": ["ALANYASPOR", "AMED", "BAŞAKŞEHIR", "BEŞIKTAŞ", "RIZESPOR", "ÇORUM FK", "ERZURUMSPOR FK", "EYÜPSPOR", "FENERBAHÇE", "GALATASARAY", "GAZIANTEP FK", "GENÇLERBİRLİĞİ", "GÖZTEPE", "KASIMPAŞA", "KOCAELISPOR", "KONYASPOR", "SAMSUNSPOR", "TRABZONSPOR"],
  "TÜRKİYE 1. LİG": ["ANTALYASPOR", "BANDIRMASPOR", "BATMAN PETROLSPOR", "BODRUMSPOR", "BOLUSPOR", "BURSASPOR", "EROKSPOR", "FATIH KARAGÜMRÜK", "IĞDIR FK", "İSTANBULSPOR", "KAYSERISPOR", "KEÇİÖRENGÜCÜ", "MANİSA FK", "MARDİN 1969", "MUĞLASPOR", "PENDİKSPOR", "SARIYER", "SİVASSPOR", "ÜMRANIYESPOR", "VANSPOR FK"],
  "İNGİLTERE PREMIER LİG": ["ARSENAL", "ASTON VILLA", "BOURNEMOUTH", "BRENTFORD", "BRIGHTON", "CHELSEA", "COVENTRY CITY", "CRYSTAL PALACE", "EVERTON", "FULHAM", "HULL CITY", "IPSWICH TOWN", "LEEDS", "LIVERPOOL", "MANCHESTER CITY", "MANCHESTER UNITED", "NEWCASTLE UNITED", "NOTTINGHAM FOREST", "SUNDERLAND", "TOTTENHAM", "MIDDLESBROUGH"],
  "ALMANYA BUNDESLIGA": ["FC AUGSBURG", "BAYER LEVERKUSEN", "BAYERN MÜNİH", "BORUSSIA DORTMUND", "MÖNCHENGLADBACH", "EINTRACHT FRANKFURT", "ELVERSBERG", "FREIBURG", "HAMBURG", "1899 HOFFENHEIM", "KÖLN", "FSV MAINZ 05", "RB LEIPZIG", "SCHALKE 04", "VFB STUTTGART", "UNION BERLIN", "WERDER BREMEN", "WOLFSBURG", "BOCHUM", "ST. PAULI", "HEIDENHEIM", "HOLSTEIN KIEL"],
  "FRANSA LIGUE 1": ["ANGERS", "BREST", "LE MANS", "LENS", "LILLE", "LORIENT", "LYON", "MARSİLYA", "MONACO", "PARIS FC", "PARIS SAINT-GERMAIN", "RENNES", "STRASBOURG", "TOULOUSE", "TROYES", "NICE", "LE HAVRE", "AUXERRE", "NANTES", "REIMS"],
  "İTALYA SERIE A": ["ATALANTA", "BOLOGNA", "CAGLIARI", "COMO", "FIORENTINA", "FROSINONE", "GENOA", "INTER", "JUVENTUS", "LAZIO", "LECCE", "MILAN", "NAPOLI", "PARMA", "ROMA", "SASSUOLO", "TORINO", "UDINESE", "VENEZIA", "MONZA", "HELLAS VERONA", "EMPOLI"],
  "İSPANYA LA LIGA": ["ATLETICO MADRID", "ATHLETIC BILBAO", "BARCELONA", "ALAVÉS", "CELTA VIGO", "DEPORTIVO LA CORUÑA", "ELCHE", "ESPANYOL", "GETAFE", "LEVANTE", "OSASUNA", "RACING SANTANDER", "RAYO VALLECANO", "REAL BETIS", "REAL MADRID", "REAL SOCIEDAD", "SEVILLA", "VALENCIA", "VILLARREAL", "MALAGA", "GIRONA", "MALLORCA", "LAS PALMAS", "LEGANES"],
  "ÇEŞİTLİ AVRUPA TAKIMLARI": [
    "KARABAĞ FK", "DINAMO KIEV", "SLOVAN BRATISLAVA", "KIZILYILDIZ", "FCSB", "RAPID WIEN", "PANATHINAIKOS", "HAJDUK SPLIT", "SPARTA PRAG", "OLYMPIAKOS PIRAEUS", "AEK ATHENS FC", "LASK LINZ",
    "ALMANYA", "ANDORRA", "ARNAVUTLUK", "BELARUS", "BELÇİKA", "BOSNA-HERSEK",
    "BULGARİSTAN", "ÇEKYA", "DANİMARKA", "ESTONYA", "FAROE ADALARI", "FİNLANDİYA",
    "FRANSA", "GALLER", "GÜRCİSTAN", "HIRVATİSTAN", "HOLLANDA", "İNGİLTERE", "İRLANDA",
    "İSKOÇYA", "İSPANYA", "İSVEÇ", "İSVİÇRE", "İTALYA", "İZLANDA", "KARADAĞ",
    "KAZAKİSTAN", "KIBRIS RUM KESİMİ", "KOSOVA", "K.İRLANDA", "KUZEY MAKEDONYA", "LİHTENŞTAYN",
    "LİTVANYA", "LÜKSEMBURG", "MACARİSTAN", "MALTA", "MOLDOVA", "NORVEÇ", "POLONYA",
    "PORTEKİZ", "ROMANYA", "SAN MARİNO", "SIRBİSTAN", "SLOVAKYA", "SLOVENYA",
    "TÜRKİYE", "UKRAYNA", "YUNANİSTAN"
  ]
};

export const defaultCategoriesList = [
  "TÜRKİYE 2.LİG", "TÜRKİYE 3.LİG", "TÜRKİYE KUPASI", "TÜRKİYE SÜPER KUPA", "TÜRKİYE KADINLAR SÜPER LİG", "AMATÖR LİG",
  "UEFA ŞAMPİYONLAR LİGİ GURUP AŞAMASI", "UEFA ŞAMPİYONLAR LİGİ ÖN ELEME 2.TUR İLK MAÇ", "UEFA ŞAMPİYONLAR LİGİ ÖN ELEME 2.TUR RÖVANŞ",
  "UEFA Ş.L. ÖN ELEME 3.TUR İLK MAÇ", "UEFA Ş.L. ÖN ELEME 3.TUR RÖVANŞ", "UEFA Ş.L. PLAY OFF İLK MAÇ", "UEFA Ş.L. PLAY OFF RÖVANŞ",
  "UEFA AVRUPA LİGİ GURUP AŞAMASI", "UEFA AVRUPA LİGİ ÖN ELEME 2.TUR İLK MAÇ", "UEFA AVRUPA LİGİ ÖN ELEME 2.TUR RÖVANŞ",
  "UEFA A.L. ÖN ELEME 3.TUR İLK MAÇ", "UEFA A.L. ÖN ELEME 3.TUR RÖVANŞ", "UEFA A.L. PLAY OFF İLK MAÇ", "UEFA A.L. PLAY OFF RÖVANŞ",
  "UEFA KONFERANS LİGİ GURUP AŞAMASI", "UEFA KONFERANS LİGİ ÖN ELEME 2.TUR İLK MAÇ", "UEFA KONFERANS LİGİ ÖN ELEME 2.TUR RÖVANŞ",
  "UEFA K.L. ÖN ELEME 3.TUR İLK MAÇ", "UEFA K.L. ÖN ELEME 3.TUR RÖVANŞ", "UEFA K.L. PLAY OFF İLK MAÇ", "UEFA K.L. PLAY OFF RÖVANŞ",
  "UEFA ULUSLAR LİGİ", "UEFA AVRUPA ULUSLAR LİGİ", "UEFA KADINLAR ŞAMPİYONLAR LİGİ",
  "İNGİLTERE SÜPER KUPA", "UEFA SÜPER KUPA",
  "COPA DEL REY", "COPPA ITALIA", "COUPE DE FRANCE", "DFB POKAL", "EREDIVISIE", "FA CUP", "SCOTTISH PREMIER LEAGUE", "PORTEKİZ LİGİ",
  "FIFA DÜNYA KUPASI"
];

// 🔴 3. YEREL LOGO BANKASI VE SAF ÜLKE BAYRAKLARI 🔴
export const localTeamLogos: Record<string, string> = {
  // 🔥 MİLLİ TAKIMLAR (HEM İNGİLİZCE API HEM TÜRKÇE HAVUZ İSİMLERİ) 🔥
  "TÜRKİYE": "https://images.fotmob.com/image_resources/logo/teamlogo/6595_large.png",
  "TURKEY": "https://images.fotmob.com/image_resources/logo/teamlogo/6595_large.png",
  "TURKIYE": "https://images.fotmob.com/image_resources/logo/teamlogo/6595_large.png",
  "AZERBAIJAN": "https://images.fotmob.com/image_resources/logo/teamlogo/8566.png",
  "AZERBAYCAN": "https://images.fotmob.com/image_resources/logo/teamlogo/8566.png",
  "AUSTRIA": "https://images.fotmob.com/image_resources/logo/teamlogo/8255.png",
  "AVUSTURYA": "https://images.fotmob.com/image_resources/logo/teamlogo/8255.png",
  "GERMANY": "https://images.fotmob.com/image_resources/logo/teamlogo/8570.png",
  "ALMANYA": "https://images.fotmob.com/image_resources/logo/teamlogo/8570.png",
  "ENGLAND": "https://images.fotmob.com/image_resources/logo/teamlogo/8491.png",
  "İNGİLTERE": "https://images.fotmob.com/image_resources/logo/teamlogo/8491.png",
  "FRANCE": "https://images.fotmob.com/image_resources/logo/teamlogo/6723.png",
  "FRANSA": "https://images.fotmob.com/image_resources/logo/teamlogo/6723.png",
  "SPAIN": "https://images.fotmob.com/image_resources/logo/teamlogo/6720.png",
  "İSPANYA": "https://images.fotmob.com/image_resources/logo/teamlogo/6720.png",
  "ITALY": "https://images.fotmob.com/image_resources/logo/teamlogo/8204.png",
  "İTALYA": "https://images.fotmob.com/image_resources/logo/teamlogo/8204.png",
  "PORTUGAL": "https://images.fotmob.com/image_resources/logo/teamlogo/8361.png",
  "PORTEKİZ": "https://images.fotmob.com/image_resources/logo/teamlogo/8361.png",
  "NETHERLANDS": "https://images.fotmob.com/image_resources/logo/teamlogo/6708.png",
  "HOLLANDA": "https://images.fotmob.com/image_resources/logo/teamlogo/6708.png",
  "BELGIUM": "https://images.fotmob.com/image_resources/logo/teamlogo/8263.png",
  "BELÇİKA": "https://images.fotmob.com/image_resources/logo/teamlogo/8263.png",
  "GEORGIA": "https://images.fotmob.com/image_resources/logo/teamlogo/8268.png",
  "GÜRCİSTAN": "https://images.fotmob.com/image_resources/logo/teamlogo/8268.png",
  "NORTHERN IRELAND": "https://images.fotmob.com/image_resources/logo/teamlogo/10259.png",
  "K.İRLANDA": "https://images.fotmob.com/image_resources/logo/teamlogo/10259.png",
  "KUZEY İRLANDA": "https://images.fotmob.com/image_resources/logo/teamlogo/10259.png",
  "ANDORRA": "https://images.fotmob.com/image_resources/logo/teamlogo/10045.png",
  "MALTA": "https://images.fotmob.com/image_resources/logo/teamlogo/10045.png",
  "SCOTLAND": "https://images.fotmob.com/image_resources/logo/teamlogo/8498.png",
  "İSKOÇYA": "https://images.fotmob.com/image_resources/logo/teamlogo/8498.png",
  "WALES": "https://images.fotmob.com/image_resources/logo/teamlogo/5790.png",
  "GALLER": "https://images.fotmob.com/image_resources/logo/teamlogo/5790.png",
  "REPUBLIC OF IRELAND": "https://images.fotmob.com/image_resources/logo/teamlogo/5791.png",
  "IRELAND": "https://images.fotmob.com/image_resources/logo/teamlogo/5791.png",
  "İRLANDA": "https://images.fotmob.com/image_resources/logo/teamlogo/5791.png",
  "CROATIA": "https://images.fotmob.com/image_resources/logo/teamlogo/10155.png",
  "HIRVATİSTAN": "https://images.fotmob.com/image_resources/logo/teamlogo/10155.png",
  "SERBIA": "https://images.fotmob.com/image_resources/logo/teamlogo/8205.png",
  "SIRBİSTAN": "https://images.fotmob.com/image_resources/logo/teamlogo/8205.png",
  "GREECE": "https://images.fotmob.com/image_resources/logo/teamlogo/6383.png",
  "YUNANİSTAN": "https://images.fotmob.com/image_resources/logo/teamlogo/6383.png",
  "GIBRALTAR": "https://images.fotmob.com/image_resources/logo/teamlogo/10045.png",
  "SWITZERLAND": "https://images.fotmob.com/image_resources/logo/teamlogo/6717.png",
  "İSVİÇRE": "https://images.fotmob.com/image_resources/logo/teamlogo/6717.png",
  "SWEDEN": "https://images.fotmob.com/image_resources/logo/teamlogo/8520.png",
  "İSVEÇ": "https://images.fotmob.com/image_resources/logo/teamlogo/8520.png",
  "DENMARK": "https://images.fotmob.com/image_resources/logo/teamlogo/8238.png",
  "DANİMARKA": "https://images.fotmob.com/image_resources/logo/teamlogo/8238.png",
  "NORWAY": "https://images.fotmob.com/image_resources/logo/teamlogo/8492.png",
  "NORVEÇ": "https://images.fotmob.com/image_resources/logo/teamlogo/8492.png",
  "UKRAINE": "https://images.fotmob.com/image_resources/logo/teamlogo/6718.png",
  "UKRAYNA": "https://images.fotmob.com/image_resources/logo/teamlogo/6718.png",
  "POLAND": "https://images.fotmob.com/image_resources/logo/teamlogo/8568.png",
  "POLONYA": "https://images.fotmob.com/image_resources/logo/teamlogo/8568.png",
  "CZECHIA": "https://images.fotmob.com/image_resources/logo/teamlogo/8496.png",
  "CZECH REPUBLIC": "https://images.fotmob.com/image_resources/logo/teamlogo/8496.png",
  "ÇEKYA": "https://images.fotmob.com/image_resources/logo/teamlogo/8496.png",
  "HUNGARY": "https://images.fotmob.com/image_resources/logo/teamlogo/8565.png",
  "MACARİSTAN": "https://images.fotmob.com/image_resources/logo/teamlogo/8565.png",
  "ALBANIA": "https://images.fotmob.com/image_resources/logo/teamlogo/10024.png",
  "ARNAVUTLUK": "https://images.fotmob.com/image_resources/logo/teamlogo/10024.png",
  "KOSOVA": "https://upload.wikimedia.org/wikipedia/commons/1/1f/Flag_of_Kosovo.svg",
  "KOSOVO": "https://upload.wikimedia.org/wikipedia/commons/1/1f/Flag_of_Kosovo.svg",
  "ICELAND": "https://images.fotmob.com/image_resources/logo/teamlogo/8536.png",
  "İZLANDA": "https://images.fotmob.com/image_resources/logo/teamlogo/8536.png",
  "FINLAND": "https://images.fotmob.com/image_resources/logo/teamlogo/7871.png",
  "FİNLANDİYA": "https://images.fotmob.com/image_resources/logo/teamlogo/7871.png",
  "ROMANYA": "https://images.fotmob.com/image_resources/logo/teamlogo/9730.png",
  "ROMANIA": "https://images.fotmob.com/image_resources/logo/teamlogo/9730.png",
  "BULGARIA": "https://images.fotmob.com/image_resources/logo/teamlogo/10150.png",
  "BULGARİSTAN": "https://images.fotmob.com/image_resources/logo/teamlogo/10150.png",
  "FYR MACEDONIA": "https://images.fotmob.com/image_resources/logo/teamlogo/8260.png",
  "NORTH MACEDONIA": "https://images.fotmob.com/image_resources/logo/teamlogo/8260.png",
  "KUZEY MAKEDONYA": "https://images.fotmob.com/image_resources/logo/teamlogo/8260.png",
  "SLOVENIA": "https://images.fotmob.com/image_resources/logo/teamlogo/5787.png",
  "SLOVENYA": "https://images.fotmob.com/image_resources/logo/teamlogo/5787.png",
  "SLOVAKIA": "https://images.fotmob.com/image_resources/logo/teamlogo/8497.png",
  "SLOVAKYA": "https://images.fotmob.com/image_resources/logo/teamlogo/8497.png",
  "MONTENEGRO": "https://images.fotmob.com/image_resources/logo/teamlogo/49437.png",
  "KARADAĞ": "https://images.fotmob.com/image_resources/logo/teamlogo/49437.png",
  "BOSNIA & HERZEGOVINA": "https://images.fotmob.com/image_resources/logo/teamlogo/10106.png",
  "BOSNIA AND HERZEGOVINA": "https://images.fotmob.com/image_resources/logo/teamlogo/10106.png",
  "REP. OF IRELAND": "https://images.fotmob.com/image_resources/logo/teamlogo/5791.png",
  "BOSNA-HERSEK": "https://images.fotmob.com/image_resources/logo/teamlogo/10106.png",
  "KAZAKHSTAN": "https://images.fotmob.com/image_resources/logo/teamlogo/8265.png",
  "KAZAKİSTAN": "https://images.fotmob.com/image_resources/logo/teamlogo/8265.png",
  "BELARUS": "https://images.fotmob.com/image_resources/logo/teamlogo/10057.png",
  "MOLDOVA": "https://images.fotmob.com/image_resources/logo/teamlogo/5794.png",
  "ESTONIA": "https://images.fotmob.com/image_resources/logo/teamlogo/8261.png",
  "ESTONYA": "https://images.fotmob.com/image_resources/logo/teamlogo/8261.png",
  "LATVIA": "https://images.fotmob.com/image_resources/logo/teamlogo/5795_small.png",
  "LETONYA": "https://images.fotmob.com/image_resources/logo/teamlogo/5795_small.png",
  "LITHUANIA": "https://upload.wikimedia.org/wikipedia/commons/1/11/Flag_of_Lithuania.svg",
  "LİTVANYA": "https://upload.wikimedia.org/wikipedia/commons/1/11/Flag_of_Lithuania.svg",
  "ARMENIA": "https://upload.wikimedia.org/wikipedia/commons/2/2f/Flag_of_Armenia.svg",
  "ERMENİSTAN": "https://upload.wikimedia.org/wikipedia/commons/2/2f/Flag_of_Armenia.svg",
  "LUXEMBOURG": "https://images.fotmob.com/image_resources/logo/teamlogo/5792.png",
  "LÜKSEMBURG": "https://images.fotmob.com/image_resources/logo/teamlogo/5792.png",
  "KIBRIS RUM KESİMİ": "https://images.fotmob.com/image_resources/logo/teamlogo/5793_large.png",
  "CYPRUS": "https://images.fotmob.com/image_resources/logo/teamlogo/5793_large.png",
  "KIBRIS": "https://images.fotmob.com/image_resources/logo/teamlogo/5793_large.png",
  "LIECHTENSTEIN": "https://images.fotmob.com/image_resources/logo/teamlogo/5799.png",
  "LİHTENŞTAYN": "https://images.fotmob.com/image_resources/logo/teamlogo/5799.png",
  "FAROE ISLANDS": "https://images.fotmob.com/image_resources/logo/teamlogo/8269.png",
  "FAROE ADALARI": "https://images.fotmob.com/image_resources/logo/teamlogo/8269.png",
  "UEFA Nations League": "https://images.fotmob.com/image_resources/logo/leaguelogo/dark/9808.png",
  "SAN MARINO": "https://images.fotmob.com/image_resources/logo/teamlogo/6035.png",
  "SAN MARİNO": "https://images.fotmob.com/image_resources/logo/teamlogo/6035.png",

  // TÜRKİYE (KULÜPLER)
  "BEŞIKTAŞ": "https://images.fotmob.com/image_resources/logo/teamlogo/10188.png",
  "GALATASARAY": "https://images.fotmob.com/image_resources/logo/teamlogo/8637_large.png",
  "FENERBAHÇE": "https://images.fotmob.com/image_resources/logo/teamlogo/8695_large.png",
  "TRABZONSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/9752_large.png",
  "KASIMPAŞA": "https://images.fotmob.com/image_resources/logo/teamlogo/4685.png",
  "KONYASPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/8622_large.png",
  "RIZESPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/2166_large.png",
  "FATIH KARAGÜMRÜK": "https://images.fotmob.com/image_resources/logo/teamlogo/2088_large.png",
  "ÜMRANIYESPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/281460_large.png",
  "GAZIANTEP FK": "https://images.fotmob.com/image_resources/logo/teamlogo/4081_large.png",
  "ALANYASPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/4678_large.png",
  "GENÇLERBIRLIĞI S.K.": "https://images.fotmob.com/image_resources/logo/teamlogo/7800_large.png",
  "GENÇLERBİRLİĞİ": "https://images.fotmob.com/image_resources/logo/teamlogo/7800_large.png",
  "IĞDIR FK": "https://images.fotmob.com/image_resources/logo/teamlogo/1281818_large.png",
  "VANSPOR FK": "https://images.fotmob.com/image_resources/logo/teamlogo/146408_large.png",
  "MANİSA FK": "https://images.fotmob.com/image_resources/logo/teamlogo/10197_large.png",
  "BAŞAKŞEHIR": "https://images.fotmob.com/image_resources/logo/teamlogo/1933_large.png",
  "KAYSERISPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/10182_large.png",
  "SİVASSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/10199_large.png",
  "AMED": "https://images.fotmob.com/image_resources/logo/teamlogo/96498.png",
  "MARDİN 1969": "https://images.fotmob.com/image_resources/logo/teamlogo/10201_large.png",
  "ANTALYASPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/1931_large.png",
  "BATMAN PETROLSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/163008_large.png",
  "KEÇİÖRENGÜCÜ": "https://images.fotmob.com/image_resources/logo/teamlogo/10203_large.png",
  "BURSASPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/10270_large.png",
  "SAMSUNSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/9750.png",
  "GÖZTEPE": "https://images.fotmob.com/image_resources/logo/teamlogo/1925_large.png",
  "KOCAELISPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/1569_large.png",
  "ETIMESGUT SK": "https://images.fotmob.com/image_resources/logo/teamlogo/1807216.png",
  "KARSIYAKA": "https://images.fotmob.com/image_resources/logo/teamlogo/4066.png",
  "AYVALIKGUCU": "https://images.fotmob.com/image_resources/logo/teamlogo/468175.png",
  "ORDUSPOR 1967": "https://images.fotmob.com/image_resources/logo/teamlogo/1281973.png",
  "AĞRI 1970": "https://images.fotmob.com/image_resources/logo/teamlogo/874734.png",
  "PAZARSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/4680.png",
  "ALIAĞA FAŞ": "https://images.fotmob.com/image_resources/logo/teamlogo/1559147.png",
  "ADANA ADALETGUCU": "https://images.fotmob.com/image_resources/logo/teamlogo/2355223.png",
  "ANKARAGÜCÜ": "https://images.fotmob.com/image_resources/logo/teamlogo/9742.png",
  "VFL BOCHUM": "https://images.fotmob.com/image_resources/logo/teamlogo/9911.png",
  "KARLSRUHER SC": "https://images.fotmob.com/image_resources/logo/teamlogo/8295.png",
  "MAZIDAĞI FOSFATSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/1406158.png",
  "12 BINGÖLSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/581800.png",
  "KARS 36": "https://images.fotmob.com/image_resources/logo/teamlogo/1088990.png",
  "ANKARA DEMIRSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/163000.png",
  "NILÜFER BELEDIYE": "https://images.fotmob.com/image_resources/logo/teamlogo/2355143.png",
  "ANKARASPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/6615.png",
  "KIRKLARELISPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/210038.png",
  "DÜZCESPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/162992.png",
  "ISPARTA 32 SPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/1181205.png",
  "ANADOLU ÜNIVERSITESI": "https://images.fotmob.com/image_resources/logo/teamlogo/1687780.png",
  "68 AKSARAY BELEDIYESPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/162993.png",
  "GÜZIDE GEBZESPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/8386.png",
  "YEŞILYURT BELEDIYESPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/1088482.png",
  "İNEGÖLSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/5761.png",
  "SEBAT GENÇLIKSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/2167.png",
  "KASTAMONUSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/162995.png",
  "24 ERZINCANSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/361059.png",
  "MENEMEN FK": "https://images.fotmob.com/image_resources/logo/teamlogo/162970.png",
  "KARACABEY BELEDIYESPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/162990.png",
  "SERIK SPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/914196.png",
  "HAKKARI ZAPSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/2355111.png",
  "SILIVRISPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/361060.png",
  "BEYOĞLU YENI ÇARŞI": "https://images.fotmob.com/image_resources/logo/teamlogo/551694.png",
  "ADANA 01 FK": "https://images.fotmob.com/image_resources/logo/teamlogo/1559141.png",
  "KÜTAHYASPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/763268.png",
  "BALIKESIRSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/162978.png",
  "ARNAVUTKÖY BELEDIYESPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/1181150.png",
  "KARABÜK İDMAN YURDU": "https://images.fotmob.com/image_resources/logo/teamlogo/1559146.png",
  "İSKENDERUNSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/551689.png",
  "SOMASPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/1075468.png",
  "ŞANLIURFASPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/2506.png",
  "GÖLCÜKSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/162958.png",
  "KÜÇÜKÇEKMECE SINOPSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/1559139.png",
  "FETHIYESPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/8375.png",
  "SAKARYASPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/4124.png",
  "BURSA YILDIRIMSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/1088447.png",
  "BITLIS ÖZGÜZELDERESPOR": "https://www.fotmob.com/img/team-fallback-dark.png",
  "KARAKÖPRÜ BELEDIYESPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/888878.png",
  "ESKİŞEHİRSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/7966.png",
  "ÇORLUSPOR 1947": "https://images.fotmob.com/image_resources/logo/teamlogo/1559131.png",
  "YENI ORDUSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/863845.png",
  "1461 TRABZON FK": "https://images.fotmob.com/image_resources/logo/teamlogo/468166.png",
  "EYÜPSPOR": "https://images.fotmob.com/image_resources/logo/teamlogo/4681_large.png",

  // AVRUPA GENEL
  "KARABAĞ FK": "https://fr.wikipedia.org/wiki/Special:FilePath/Logo_Qaraba%C4%9F_FK_2024.svg",
  "SPARTA PRAG": "https://tr.wikipedia.org/wiki/Special:FilePath/AC-Sparta-LOGO2021.svg",
  "OLYMPIAKOS PIRAEUS": "https://images.fotmob.com/image_resources/logo/teamlogo/8638_large.png",
  "HRADEC KRALOVE": "https://en.wikipedia.org/wiki/Special:FilePath/FC_Hradec_Kralove.png",
  "STURM GRAZ": "https://en.wikipedia.org/wiki/Special:FilePath/SK_Sturm_Graz_logo.svg",
  "ZULTE WAREGEM": "https://images.fotmob.com/image_resources/logo/teamlogo/10000.png",
  "SV ELVERSBERG": "https://images.fotmob.com/image_resources/logo/teamlogo/8232.png",
  "ESTRELA": "https://images.fotmob.com/image_resources/logo/teamlogo/1074320.png",
  "RIO AVE": "https://images.fotmob.com/image_resources/logo/teamlogo/7841_small.png",
  "VITÓRIA SC": "https://images.fotmob.com/image_resources/logo/teamlogo/7844.png",
  "MOREIRENSE": "https://images.fotmob.com/image_resources/logo/teamlogo/8348.png",
  "CASA PIA": "https://images.fotmob.com/image_resources/logo/teamlogo/212821.png",
  "DINAMO KIEV": "https://en.wikipedia.org/wiki/Special:FilePath/FC_Dynamo_Kyiv_logo.svg",
  "1. FC NÜRNBERG": "https://images.fotmob.com/image_resources/logo/teamlogo/8165.png",
  "1. FC MAGDEBURG": "https://images.fotmob.com/image_resources/logo/teamlogo/8188.png",
  "AUSTRIA LUSTENAU": "https://images.fotmob.com/image_resources/logo/teamlogo/9982.png",
  "ESTAC TROYES": "https://images.fotmob.com/image_resources/logo/teamlogo/10242.png",
  "HANNOVER 96": "https://images.fotmob.com/image_resources/logo/teamlogo/9904.png",
  "1. FC KAISERSLAUTERN": "https://images.fotmob.com/image_resources/logo/teamlogo/8350.png",
  "HOLSTEIN KIEL": "https://images.fotmob.com/image_resources/logo/teamlogo/8150.png",
  "VFL WOLFSBURG": "https://images.fotmob.com/image_resources/logo/teamlogo/8721.png",
  "AUSBURG": "https://images.fotmob.com/image_resources/logo/teamlogo/8406.png",
  "BANÍK OSTRAVA": "https://images.fotmob.com/image_resources/logo/teamlogo/6362.png",
  "MARKO": "https://images.fotmob.com/image_resources/logo/teamlogo/1787833.png",
  "ARIS THESSALONIKIS": "https://images.fotmob.com/image_resources/logo/teamlogo/8239.png",
  "LARISA": "https://images.fotmob.com/image_resources/logo/teamlogo/8120.png",
  "DUNDEE UTD": "https://images.fotmob.com/image_resources/logo/teamlogo/9938.png",
  "DUNDEE": "https://images.fotmob.com/image_resources/logo/teamlogo/8284.png",
  "KILMARNOCK": "https://images.fotmob.com/image_resources/logo/teamlogo/8597.png",
  "NAVALCARNERO": "https://images.fotmob.com/image_resources/logo/teamlogo/161758.png",
  "IBERIA 1999": "https://de.wikipedia.org/wiki/Special:FilePath/Iberia_1999_Tiflis.svg",
  "SLOVAN BRATISLAVA": "https://commons.wikimedia.org/wiki/Special:FilePath/SK_Slovan_Bratislava_logo.svg",
  "SANTA CLARA": "https://images.fotmob.com/image_resources/logo/teamlogo/1567.png",
  "AFG": "https://images.fotmob.com/image_resources/logo/teamlogo/8071.png",
  "ST TRUDIEN": "https://images.fotmob.com/image_resources/logo/teamlogo/9997.png",
  "KUPS": "https://en.wikipedia.org/wiki/Special:FilePath/KuPS_logo.svg",

  "REAL SOCIEDAD W": "https://images.fotmob.com/image_resources/logo/teamlogo/858300.png",
  "FENERBAHCE W": "https://images.fotmob.com/image_resources/logo/teamlogo/2038345.png",
  "CHELSEA W": "https://images.fotmob.com/image_resources/logo/teamlogo/258661.png",
  "ROMA W": "https://images.fotmob.com/image_resources/logo/teamlogo/8686.png",
  "ARSENAL W": "https://images.fotmob.com/image_resources/logo/teamlogo/258657.png",
  "SL BENFICA W": "https://images.fotmob.com/image_resources/logo/teamlogo/1198668.png",
  "AUSTRIA WIEN W": "https://images.fotmob.com/image_resources/logo/teamlogo/1777852.png",
  "JUVENTUS W": "https://images.fotmob.com/image_resources/logo/teamlogo/956623.png",
  "KØGE W": "https://images.fotmob.com/image_resources/logo/teamlogo/1170164.png",
  "BARCELONA W": "https://images.fotmob.com/image_resources/logo/teamlogo/401657.png",
  "MANCHESTER CITY W": "https://images.fotmob.com/image_resources/logo/teamlogo/231488.png",
  "PARIS SAINT GERMAIN W": "https://images.fotmob.com/image_resources/logo/teamlogo/294858.png",
  "ATLETICO CALATAYUD": "https://images.fotmob.com/image_resources/logo/teamlogo/190104.png",
  "LEBRIJANA": "https://images.fotmob.com/image_resources/logo/teamlogo/477697.png",
  "GUIJUELO": "https://images.fotmob.com/image_resources/logo/teamlogo/161741.png",
  "SPORTING GIJON": "https://images.fotmob.com/image_resources/logo/teamlogo/9869.png",
  "AURIENSE": "https://images.fotmob.com/image_resources/logo/teamlogo/2341117.png",
  "PRAT": "https://images.fotmob.com/image_resources/logo/teamlogo/189638.png",
  "HORTALEZA": "https://images.fotmob.com/image_resources/logo/teamlogo/2360741.png",
  "RIBADESELLA CF": "https://images.fotmob.com/image_resources/logo/teamlogo/189591.png",
  "FAMALICAO": "https://images.fotmob.com/image_resources/logo/teamlogo/1634.png",
  "GIL VICENTE": "https://images.fotmob.com/image_resources/logo/teamlogo/9764.png",
  "LYON W": "https://images.fotmob.com/image_resources/logo/teamlogo/394119.png",
  "INTER MILANO W": "https://images.fotmob.com/image_resources/logo/teamlogo/1184314.png",

  "SABAH FA": "https://images.fotmob.com/image_resources/logo/teamlogo/951893.png",
  "GORNİK ZABRZE": "https://fr.wikipedia.org/wiki/Special:FilePath/Logo_Gornik_Zabrze.svg",
  "KAIRAT ALMATY": "https://images.fotmob.com/image_resources/logo/teamlogo/8037.png",
  "OFI": "https://images.fotmob.com/image_resources/logo/teamlogo/7753.png",
  "FK JABLONEC": "https://images.fotmob.com/image_resources/logo/teamlogo/7758.png",
  "HEART OF MIDLOTHIAN": "https://images.fotmob.com/image_resources/logo/teamlogo/9860.png",
  "FK CRVENA ZVEZDA": "https://images.fotmob.com/image_resources/logo/teamlogo/8687.png",
  "FC LUGANO": "https://images.fotmob.com/image_resources/logo/teamlogo/7896.png",
  "INTER CLUB D'ESCALDES": "https://images.fotmob.com/image_resources/logo/teamlogo/10050.png",
  "FC IBERIA 1999": "https://images.fotmob.com/image_resources/logo/teamlogo/480291.png",
  "MJALLBY AIF": "https://images.fotmob.com/image_resources/logo/teamlogo/8127.png",
  "LEVSKI SOFIA": "https://images.fotmob.com/image_resources/logo/teamlogo/8632.png",
  "FC NORDSJAELLAND": "https://images.fotmob.com/image_resources/logo/teamlogo/10202.png",
  "RIGA": "https://images.fotmob.com/image_resources/logo/teamlogo/624924.png",
  "CELJE": "https://images.fotmob.com/image_resources/logo/teamlogo/4622.png",
  "JAGIELLONIA": "https://images.fotmob.com/image_resources/logo/teamlogo/1957.png",
  "LILLESTROM": "https://images.fotmob.com/image_resources/logo/teamlogo/8476.png",
  "SPARTA PRAHA": "https://images.fotmob.com/image_resources/logo/teamlogo/10247.png",
  "OMONIA NICOSIA": "https://images.fotmob.com/image_resources/logo/teamlogo/8044.png",
  "SC FREIBURG": "https://images.fotmob.com/image_resources/logo/teamlogo/8358.png",
  "THUN": "https://images.fotmob.com/image_resources/logo/teamlogo/10191.png",
  "DINAMO ZAGREB": "https://tr.wikipedia.org/wiki/Special:FilePath/Logo_GNK_Dinamo_Zagreb_(2019).svg",
  "LARNE FC": "https://fr.wikipedia.org/wiki/Special:FilePath/Larne_FC_(logo).svg",
  "KIZILYILDIZ": "https://en.wikipedia.org/wiki/Special:FilePath/Red_Star_Belgrade_crest.svg",
  "LEVADIA FC": "https://en.wikipedia.org/wiki/Special:FilePath/FC_Levadia_Tallinnin.png",
  "LEVSKI SOFYA": "https://en.wikipedia.org/wiki/Special:FilePath/Levski_Sofia_crest_(2026).svg",
  "LEVSKİ SOFİA": "https://images.fotmob.com/image_resources/logo/teamlogo/8632_large.png",
  "BODO/GLIMT": "https://images.fotmob.com/image_resources/logo/teamlogo/8402_large.png",
  "UNIVERSITATEA CRAIOVA": "https://ro.wikipedia.org/wiki/Special:FilePath/CS_Universitatea_Craiova.svg",
  "POLISSYA": "https://en.wikipedia.org/wiki/Special:FilePath/FC_Polissya_Zhytomyr.png",
  "KOPENAG": "https://tr.wikipedia.org/wiki/Special:FilePath/FC_K%C3%B8benhavn.png",
  "KOPENHAG": "https://tr.wikipedia.org/wiki/Special:FilePath/FC_K%C3%B8benhavn.png",
  "SANTA COLOMA FC": "https://en.wikipedia.org/wiki/Special:FilePath/FC_Santa_Coloma_logo.svg",
  "RAPID WIEN": "https://en.wikipedia.org/wiki/Special:FilePath/SK_Rapid_Wien_Logo.svg",
  "TORPEDO KUTAISI": "https://images.fotmob.com/image_resources/logo/teamlogo/2216.png",
  "FCSB": "https://tr.wikipedia.org/wiki/Special:FilePath/Fcsb-logo.svg",
  "AUDA RIGA": "https://en.wikipedia.org/wiki/Special:FilePath/FK_Auda_logo.png",
  "BRANN": "https://en.wikipedia.org/wiki/Special:FilePath/Brann_logo.svg",
  "PAKSI FC": "https://tr.wikipedia.org/wiki/Special:FilePath/Paksi_FC_(Logo).svg",
  "PANATHINAIKOS": "https://tr.wikipedia.org/wiki/Special:FilePath/Panathinaikos.svg",
  "ZELEZNICAR PANCEVO": "https://images.fotmob.com/image_resources/logo/teamlogo/676141_large.png",
  "HNK HAJDUK SPLIT": "https://tr.wikipedia.org/wiki/Special:FilePath/Hajduk_Split.png",
  "MIDTJYLLAND": "https://tr.wikipedia.org/wiki/Special:FilePath/FC_Midtjylland.png",
  "PAFOS": "https://images.fotmob.com/image_resources/logo/teamlogo/2137_large.png",
  "HAJDUK SPLIT": "https://images.fotmob.com/image_resources/logo/teamlogo/10154_large.png",
  "BORAC BANJA LUKA": "https://images.fotmob.com/image_resources/logo/teamlogo/10116_large.png",
  "PATOS": "https://en.wikipedia.org/wiki/Special:FilePath/Pafos_FC_crest.svg",
  "SHELBOURNE": "https://images.fotmob.com/image_resources/logo/teamlogo/5751.png",
  "CSKA SOFYA": "https://tr.wikipedia.org/wiki/Special:FilePath/CSKA_Sofia_logo.svg",
  "CSKA SOFİA": "https://images.fotmob.com/image_resources/logo/teamlogo/10144_large.png",
  "CSKA SOFIA": "https://images.fotmob.com/image_resources/logo/teamlogo/10144_large.png",
  "ST GALLEN": "https://tr.wikipedia.org/wiki/Special:FilePath/FC_St._Gallen_logo.svg",
  "SPARTAK TRNAVA": "https://tr.wikipedia.org/wiki/Special:FilePath/Spartak_Trnava_current_logo.png",
  "CSKA 1948": "https://tr.wikipedia.org/wiki/Special:FilePath/CSKA_1948_logo.png",
  "VIKTORIA PLZEŇ": "https://images.fotmob.com/image_resources/logo/teamlogo/6033_large.png",
  "FERENCVAROSI TC": "https://images.fotmob.com/image_resources/logo/teamlogo/8222_large.png",
  "INTER TURKU": "https://en.wikipedia.org/wiki/Special:FilePath/FC_Inter_Turku_logo.svg",
  "UNIVERSITATEA CLUJ": "https://ro.wikipedia.org/wiki/Special:FilePath/U_Cluj.svg",
  "DINAMO MINSK": "https://tr.wikipedia.org/wiki/Special:FilePath/Dinamo-Minsk.png",
  "TORREENSE": "https://images.fotmob.com/image_resources/logo/teamlogo/212820_large.png",
  "PLZEN": "https://images.fotmob.com/image_resources/logo/teamlogo/6033_large.png",
  "PAIDE LINNAMEESKOND": "https://images.fotmob.com/image_resources/logo/teamlogo/163540.png",
  "FC COPENHAGEN": "https://images.fotmob.com/image_resources/logo/teamlogo/8391_large.png",
  "LECH POZNAN": "https://images.fotmob.com/image_resources/logo/teamlogo/2182_large.png",
  "AFC BOURNEMOUTH": "https://images.fotmob.com/image_resources/logo/teamlogo/8678_large.png",
  "AEK ATHENS FC": "https://images.fotmob.com/image_resources/logo/teamlogo/8563.png",
  "LASK LINZ": "https://images.fotmob.com/image_resources/logo/teamlogo/9977_large.png",
  "VİKİNG": "https://images.fotmob.com/image_resources/logo/teamlogo/8478_large.png",
  "VIKING": "https://images.fotmob.com/image_resources/logo/teamlogo/8478_large.png",
  "KAUNO ŽALGIRIS": "https://images.fotmob.com/image_resources/logo/teamlogo/439132_large.png",
  "SHAKHTAR DONETSK": "https://images.fotmob.com/image_resources/logo/teamlogo/9728_large.png",
  "SLAVIA PRAHA": "https://images.fotmob.com/image_resources/logo/teamlogo/7787_large.png",
  "JAGIELLONIA BIAŁYSTOK": "https://images.fotmob.com/image_resources/logo/teamlogo/1957.png",

  // İNGİLTERE
  "ARSENAL": "https://en.wikipedia.org/wiki/Special:FilePath/Arsenal_FC.svg",
  "BOURNEMOUTH": "https://en.wikipedia.org/wiki/Special:FilePath/AFC_Bournemouth_(2013).svg",
  "BRENTFORD": "https://en.wikipedia.org/wiki/Special:FilePath/Brentford_FC_crest.svg",
  "BRIGHTON": "https://images.fotmob.com/image_resources/logo/teamlogo/10204.png",
  "CHELSEA": "https://en.wikipedia.org/wiki/Special:FilePath/Chelsea_FC.svg",
  "COVENTRY": "https://images.fotmob.com/image_resources/logo/teamlogo/8669_large.png",
  "COVENTRY CITY": "https://images.fotmob.com/image_resources/logo/teamlogo/8669_large.png",
  "CRYSTAL PALACE": "https://images.fotmob.com/image_resources/logo/teamlogo/9826.png",
  "EVERTON": "https://en.wikipedia.org/wiki/Special:FilePath/Everton_FC_logo.svg",
  "FULHAM": "https://en.wikipedia.org/wiki/Special:FilePath/Fulham_FC_(shield).svg",
  "HULL CITY": "https://images.fotmob.com/image_resources/logo/teamlogo/8667.png",
  "IPSWICH": "https://images.fotmob.com/image_resources/logo/teamlogo/9902_large.png",
  "IPSWICH TOWN": "https://images.fotmob.com/image_resources/logo/teamlogo/9902_large.png",
  "RED BULL SALZBURG": "https://images.fotmob.com/image_resources/logo/teamlogo/10013_large.png",
  "LEEDS": "https://en.wikipedia.org/wiki/Special:FilePath/Leeds_United_F.C._logo.svg",
  "LIVERPOOL": "https://images.fotmob.com/image_resources/logo/teamlogo/8650_large.png",
  "MANCHESTER CITY": "https://sco.wikipedia.org/wiki/Special:FilePath/Manchester_City_FC_badge.svg",
  "NORVICH": "https://images.fotmob.com/image_resources/logo/teamlogo/9850_large.png",
  "MANCHESTER UNITED": "https://en.wikipedia.org/wiki/Special:FilePath/Manchester_United_FC_crest.svg",
  "NEWCASTLE": "https://images.fotmob.com/image_resources/logo/teamlogo/10261_large.png",
  "NEWCASTLE UNITED": "https://images.fotmob.com/image_resources/logo/teamlogo/10261_large.png",
  "NOTTINGHAM FOREST": "https://images.fotmob.com/image_resources/logo/teamlogo/10203.png",
  "SUNDERLAND": "https://images.fotmob.com/image_resources/logo/teamlogo/8472.png",
  "TOTTENHAM": "https://images.fotmob.com/image_resources/logo/teamlogo/8586.png",
  "ASTON VILLA": "https://fr.wikipedia.org/wiki/Special:FilePath/Logo_Aston_Villa_FC_2024.svg",
  "MIDDLESBROUGH": "https://images.fotmob.com/image_resources/logo/teamlogo/8549_large.png",
  "WEST HAM": "https://upload.wikimedia.org/wikipedia/en/c/c2/West_Ham_United_FC_logo.svg",
  "OFI CRETE": "https://images.fotmob.com/image_resources/logo/teamlogo/7753_large.png",
  "QPR": "https://upload.wikimedia.org/wikipedia/en/3/31/Queens_Park_Rangers_crest.svg",

  // İTALYA
  "INTER": "https://images.fotmob.com/image_resources/logo/teamlogo/8636.png",
  "İNTER": "https://images.fotmob.com/image_resources/logo/teamlogo/8636.png",
  "MILAN": "https://images.fotmob.com/image_resources/logo/teamlogo/8564.png",
  "AC MILAN": "https://images.fotmob.com/image_resources/logo/teamlogo/8564.png",
  "JUVENTUS": "https://images.fotmob.com/image_resources/logo/teamlogo/9885.png",
  "NAPOLI": "https://images.fotmob.com/image_resources/logo/teamlogo/9875.png",
  "ROMA": "https://images.fotmob.com/image_resources/logo/teamlogo/8686.png",
  "AS ROMA": "https://images.fotmob.com/image_resources/logo/teamlogo/8686.png",
  "LAZIO": "https://images.fotmob.com/image_resources/logo/teamlogo/8543.png",
  "ATALANTA": "https://images.fotmob.com/image_resources/logo/teamlogo/8524.png",
  "FIORENTINA": "https://images.fotmob.com/image_resources/logo/teamlogo/8535.png",
  "BOLOGNA": "https://images.fotmob.com/image_resources/logo/teamlogo/9857.png",
  "TORINO": "https://images.fotmob.com/image_resources/logo/teamlogo/9804.png",
  "GENOA": "https://images.fotmob.com/image_resources/logo/teamlogo/10233.png",
  "LECCE": "https://images.fotmob.com/image_resources/logo/teamlogo/9888.png",
  "UDINESE": "https://images.fotmob.com/image_resources/logo/teamlogo/8600.png",
  "MONZA": "https://images.fotmob.com/image_resources/logo/teamlogo/6504.png",
  "CAGLIARI": "https://images.fotmob.com/image_resources/logo/teamlogo/8529.png",
  "EMPOLI": "https://images.fotmob.com/image_resources/logo/teamlogo/8534.png",
  "PARMA": "https://images.fotmob.com/image_resources/logo/teamlogo/10167.png",
  "COMO": "https://images.fotmob.com/image_resources/logo/teamlogo/8530.png",
  "VENEZIA": "https://images.fotmob.com/image_resources/logo/teamlogo/7881.png",
  "SASSUOLO": "https://images.fotmob.com/image_resources/logo/teamlogo/7943.png",
  "FROSINONE": "https://images.fotmob.com/image_resources/logo/teamlogo/9891_large.png",
  "CREMONESE": "https://images.fotmob.com/image_resources/logo/teamlogo/7801_large.png",
  "HELLAS VERONA": "https://images.fotmob.com/image_resources/logo/teamlogo/9876_large.png",
  "ALAVÉS": "https://images.fotmob.com/image_resources/logo/teamlogo/9866_large.png",
  "HEERENVEEN": "https://images.fotmob.com/image_resources/logo/teamlogo/10228_large.png",
  "NOTTM FOREST": "https://upload.wikimedia.org/wikipedia/it/9/91/Nottingham_Forest_FC_Logo.svg",

  // ALMANYA
  "BAYERN MÜNİH": "https://images.fotmob.com/image_resources/logo/teamlogo/9823.png",
  "BAYERN MUNICH": "https://images.fotmob.com/image_resources/logo/teamlogo/9823.png",
  "BORUSSIA DORTMUND": "https://images.fotmob.com/image_resources/logo/teamlogo/9789.png",
  "B. DORTMUND": "https://images.fotmob.com/image_resources/logo/teamlogo/9789.png",
  "BAYER LEVERKUSEN": "https://images.fotmob.com/image_resources/logo/teamlogo/9788.png",
  "LEVERKUSEN": "https://images.fotmob.com/image_resources/logo/teamlogo/9788.png",
  "RB LEIPZIG": "https://images.fotmob.com/image_resources/logo/teamlogo/178475.png",
  "LEIPZIG": "https://images.fotmob.com/image_resources/logo/teamlogo/178475.png",
  "VFB STUTTGART": "https://images.fotmob.com/image_resources/logo/teamlogo/10269.png",
  "EINTRACHT FRANKFURT": "https://images.fotmob.com/image_resources/logo/teamlogo/9810.png",
  "FRANKFURT": "https://images.fotmob.com/image_resources/logo/teamlogo/9810.png",
  "FREIBURG": "https://images.fotmob.com/image_resources/logo/teamlogo/9784.png",
  "1. FC KÖLN": "https://images.fotmob.com/image_resources/logo/teamlogo/8722_large.png",
  "KÖLN": "https://images.fotmob.com/image_resources/logo/teamlogo/8722_large.png",
  "MÖNCHENGLADBACH": "https://images.fotmob.com/image_resources/logo/teamlogo/9786.png",
  "BORUSSIA MÖNCHENGLADBACH": "https://images.fotmob.com/image_resources/logo/teamlogo/9788_large.png",
  "WERDER BREMEN": "https://images.fotmob.com/image_resources/logo/teamlogo/8697_large.png",
  "WOLFSBURG": "https://images.fotmob.com/image_resources/logo/teamlogo/9721.png",
  "HAMBURGER SV": "https://images.fotmob.com/image_resources/logo/teamlogo/9790.png",
  "FSV MAINZ 05": "https://images.fotmob.com/image_resources/logo/teamlogo/9905_large.png",
  "1899 HOFFENHEIM": "https://images.fotmob.com/image_resources/logo/teamlogo/8226_large.png",
  "TSG HOFFENHEIM": "https://images.fotmob.com/image_resources/logo/teamlogo/8226_large.png",
  "FC AUGSBURG": "https://images.fotmob.com/image_resources/logo/teamlogo/8406.png",
  "UNION BERLIN": "https://images.fotmob.com/image_resources/logo/teamlogo/9795.png",
  "HERTHA BSC": "https://images.fotmob.com/image_resources/logo/teamlogo/8177.png",
  "BOCHUM": "https://images.fotmob.com/image_resources/logo/teamlogo/9911.png",
  "ST. PAULI": "https://images.fotmob.com/image_resources/logo/teamlogo/10202.png",
  "SV DARMSTADT 98": "https://images.fotmob.com/image_resources/logo/teamlogo/8262.png",
  "HEIDENHEIM": "https://images.fotmob.com/image_resources/logo/teamlogo/8295.png",
  "FC HEIDENHEIM": "https://images.fotmob.com/image_resources/logo/teamlogo/156973.png",
  "FC SCHALKE 04": "https://images.fotmob.com/image_resources/logo/teamlogo/10189.png",
  "SCHALKE 04": "https://images.fotmob.com/image_resources/logo/teamlogo/10189.png",
  "SC PADERBORN": "https://images.fotmob.com/image_resources/logo/teamlogo/8460.png",






  "KV MECHELEN": "https://images.fotmob.com/image_resources/logo/teamlogo/8203.png",
  "HAMBURG": "https://images.fotmob.com/image_resources/logo/teamlogo/9790.png",
  "ELVERSBERG": "https://images.fotmob.com/image_resources/logo/teamlogo/8251.png",
  "VFL OSNABRÜCK": "https://images.fotmob.com/image_resources/logo/teamlogo/9775_large.png",
  "AARHUS FREMAD": "https://images.fotmob.com/image_resources/logo/teamlogo/8109.png",
  "FC MIDTJYLLAND": "https://images.fotmob.com/image_resources/logo/teamlogo/8113.png",
  "BRONDBY": "https://images.fotmob.com/image_resources/logo/teamlogo/8595.png",
  "HAPOEL BEER SHEVA": "https://images.fotmob.com/image_resources/logo/teamlogo/9754.png",
  "ODENSE": "https://images.fotmob.com/image_resources/logo/teamlogo/8414.png",
  "BALTIKA": "https://images.fotmob.com/image_resources/logo/teamlogo/49694.png",
  "ZENIT": "https://images.fotmob.com/image_resources/logo/teamlogo/8698.png",
  "ADO DEN HAAG": "https://images.fotmob.com/image_resources/logo/teamlogo/10217.png",
  "CSKA MOSCOW": "https://images.fotmob.com/image_resources/logo/teamlogo/9760.png",
  "LOKOMOTIV": "https://images.fotmob.com/image_resources/logo/teamlogo/8710.png",
  "HEBC HAMBURG": "https://images.fotmob.com/image_resources/logo/teamlogo/946303_large.png",

  // FRANSA
  "PARIS SAINT-GERMAIN": "https://images.fotmob.com/image_resources/logo/teamlogo/9847.png",
  "PARIS SAINT GERMAIN": "https://images.fotmob.com/image_resources/logo/teamlogo/9847.png",
  "PARIS SG": "https://images.fotmob.com/image_resources/logo/teamlogo/9847.png",
  "PSG": "https://images.fotmob.com/image_resources/logo/teamlogo/9847.png",
  "MARSEILLE": "https://images.fotmob.com/image_resources/logo/teamlogo/8592.png",
  "MARSİLYA": "https://images.fotmob.com/image_resources/logo/teamlogo/8592.png",
  "MONACO": "https://images.fotmob.com/image_resources/logo/teamlogo/9829.png",
  "LILLE": "https://images.fotmob.com/image_resources/logo/teamlogo/8639.png",
  "LYON": "https://images.fotmob.com/image_resources/logo/teamlogo/9748.png",
  "OLYMPIQUE LYON": "https://images.fotmob.com/image_resources/logo/teamlogo/9748.png",
  "OLİMPİC LYON": "https://images.fotmob.com/image_resources/logo/teamlogo/9748.png",
  "LENS": "https://images.fotmob.com/image_resources/logo/teamlogo/8588.png",
  "RENNES": "https://images.fotmob.com/image_resources/logo/teamlogo/9851.png",
  "STADE BRESTOIS 29": "https://images.fotmob.com/image_resources/logo/teamlogo/8521_large.png",
  "BREST": "https://images.fotmob.com/image_resources/logo/teamlogo/8521_large.png",
  "NICE": "https://images.fotmob.com/image_resources/logo/teamlogo/9831.png",
  "LE HAVRE": "https://images.fotmob.com/image_resources/logo/teamlogo/9746_large.png",
  "AUXERRE": "https://images.fotmob.com/image_resources/logo/teamlogo/8583_large.png",
  "ANGERS": "https://images.fotmob.com/image_resources/logo/teamlogo/8121.png",
  "NANTES": "https://images.fotmob.com/image_resources/logo/teamlogo/9830.png",
  "REIMS": "https://images.fotmob.com/image_resources/logo/teamlogo/9837.png",

  // İSPANYA
  "REAL MADRID": "https://en.wikipedia.org/wiki/Special:FilePath/Real_Madrid_CF.svg",
  "BARCELONA": "https://en.wikipedia.org/wiki/Special:FilePath/FC_Barcelona_(crest).svg",
  "FC BARCELONA": "https://en.wikipedia.org/wiki/Special:FilePath/FC_Barcelona_(crest).svg",
  "ATLETICO MADRID": "https://images.fotmob.com/image_resources/logo/teamlogo/9906_large.png",
  "ATHLETIC BILBAO": "https://images.fotmob.com/image_resources/logo/teamlogo/8315_large.png",
  "ATHLETIC CLUB": "https://images.fotmob.com/image_resources/logo/teamlogo/8315_large.png",
  "REAL SOCIEDAD": "https://en.wikipedia.org/wiki/Special:FilePath/Real_Sociedad_logo.svg",
  "REAL BETIS": "https://images.fotmob.com/image_resources/logo/teamlogo/8603_large.png",
  "BETIS": "https://en.wikipedia.org/wiki/Special:FilePath/Real_betis_logo.svg",
  "SEVILLA": "https://en.wikipedia.org/wiki/Special:FilePath/Sevilla_FC_logo.svg",
  "VILLARREAL": "https://images.fotmob.com/image_resources/logo/teamlogo/10205_large.png",
  "VALENCIA": "https://images.fotmob.com/image_resources/logo/teamlogo/10267.png",  
  "CELTA VIGO": "https://en.wikipedia.org/wiki/Special:FilePath/RC_Celta_de_Vigo_logo.svg",
  "OSASUNA": "https://images.fotmob.com/image_resources/logo/teamlogo/8371.png",
  "RAYO VALLECANO": "https://en.wikipedia.org/wiki/Special:FilePath/Rayo_Vallecano_logo.svg",
  "GETAFE": "https://images.fotmob.com/image_resources/logo/teamlogo/8305_large.png",
  "MALLORCA": "https://en.wikipedia.org/wiki/Special:FilePath/RCD_Mallorca_logo.svg",
  "RCD MALLORCA": "https://en.wikipedia.org/wiki/Special:FilePath/RCD_Mallorca_logo.svg",
  "ALAVES": "https://images.fotmob.com/image_resources/logo/teamlogo/9866.png",
  "ESPANYOL": "https://de.wikipedia.org/wiki/Special:FilePath/RCD_Espanyol_De_Barcelona.svg",
  "RCD ESPANYOL": "https://de.wikipedia.org/wiki/Special:FilePath/RCD_Espanyol_De_Barcelona.svg",
  "LAS PALMAS": "https://en.wikipedia.org/wiki/Special:FilePath/UD_Las_Palmas_logo.svg",
  "LEGANES": "https://en.wikipedia.org/wiki/Special:FilePath/CD_Legan%C3%A9s_logo.svg",
  "LEGANÉS": "https://en.wikipedia.org/wiki/Special:FilePath/CD_Legan%C3%A9s_logo.svg",
  "REAL VALLADOLID": "https://en.wikipedia.org/wiki/Special:FilePath/Real_Valladolid_CF_logo.svg",
  "VALLADOLID": "https://en.wikipedia.org/wiki/Special:FilePath/Real_Valladolid_CF_logo.svg",
  "ELCHE": "https://en.wikipedia.org/wiki/Special:FilePath/Elche_CF_logo.svg",
  "LEVANTE": "https://images.fotmob.com/image_resources/logo/teamlogo/8581_large.png",
  "MALAGA": "https://en.wikipedia.org/wiki/Special:FilePath/M%C3%A1laga_CF.svg",
  "MÁLAGA": "https://en.wikipedia.org/wiki/Special:FilePath/M%C3%A1laga_CF.svg",
  "DEPORTIVO LA CORUÑA": "https://images.fotmob.com/image_resources/logo/teamlogo/9783_large.png",
  "DEPORTIVO LA CORUNA": "https://images.fotmob.com/image_resources/logo/teamlogo/9783_large.png",
  "ANTEQUERA": "https://images.fotmob.com/image_resources/logo/teamlogo/161849.png",
  "REDDIS": "https://images.fotmob.com/image_resources/logo/teamlogo/96927.png",
  "HUESCA": "https://images.fotmob.com/image_resources/logo/teamlogo/96925.png",
  "GIRONA": "https://images.fotmob.com/image_resources/logo/teamlogo/7732.png",
  "EXTREMADURA 1924": "https://images.fotmob.com/image_resources/logo/teamlogo/1686598.png",
  "EUROPA FC": "https://images.fotmob.com/image_resources/logo/teamlogo/189639.png",
  "FC CARTAGENA": "https://images.fotmob.com/image_resources/logo/teamlogo/8554.png",
  "NUMANCIA": "https://images.fotmob.com/image_resources/logo/teamlogo/8388.png",
  "GIMNÁSTICA TORRELAVEGA": "https://images.fotmob.com/image_resources/logo/teamlogo/8356.png",
  "ALBACETE": "https://images.fotmob.com/image_resources/logo/teamlogo/8393.png",
  "PONFERRADINA": "https://images.fotmob.com/image_resources/logo/teamlogo/8005.png",
  "FC ANDORRA": "https://images.fotmob.com/image_resources/logo/teamlogo/494050.png",
  "RACING SANTANDER": "https://images.fotmob.com/image_resources/logo/teamlogo/8696_large.png",

  // HOLLANDA
  "PSV": "https://images.fotmob.com/image_resources/logo/teamlogo/8640_large.png",
  "PSV EINDHOVEN": "https://images.fotmob.com/image_resources/logo/teamlogo/8640_large.png",
  "FEYENOORD": "https://images.fotmob.com/image_resources/logo/teamlogo/10235.png",
  "AJAX": "https://images.fotmob.com/image_resources/logo/teamlogo/8593.png",
  "AZ ALKMAAR": "https://images.fotmob.com/image_resources/logo/teamlogo/10229.png",
  "WILLEM II": "https://images.fotmob.com/image_resources/logo/teamlogo/8525.png",
  "TWENTE": "https://images.fotmob.com/image_resources/logo/teamlogo/8611.png",
  "NEC NIJMEGEN": "https://en.wikipedia.org/wiki/Special:FilePath/NEC_Nijmegen_logo.svg",

  // BELÇİKA
  "CLUB BRUGGE KV": "https://images.fotmob.com/image_resources/logo/teamlogo/8342_large.png",
  "ANDERLECHT": "https://images.fotmob.com/image_resources/logo/teamlogo/8635.png",
  "GENK": "https://images.fotmob.com/image_resources/logo/teamlogo/9987.png",
  "UNION SG": "https://images.fotmob.com/image_resources/logo/teamlogo/6806.png",
  "UNION ST. GILLOISE": "https://images.fotmob.com/image_resources/logo/teamlogo/7978_large.png",
  "GENT": "https://images.fotmob.com/image_resources/logo/teamlogo/9996.png",
  "ANTWERP": "https://images.fotmob.com/image_resources/logo/teamlogo/10141.png",
  "ROYAL ANTWERP": "https://images.fotmob.com/image_resources/logo/teamlogo/9982.png",
  "OH LEUVEN": "https://images.fotmob.com/image_resources/logo/teamlogo/1773_large.png",
  "KORTRIJK": "https://images.fotmob.com/image_resources/logo/teamlogo/8571_large.png",

  // PORTEKİZ
  "SPORTING CP": "https://images.fotmob.com/image_resources/logo/teamlogo/9768.png",
  "SPORTİNG LİZBON": "https://images.fotmob.com/image_resources/logo/teamlogo/9768.png",
  "ESTORIL": "https://images.fotmob.com/image_resources/logo/teamlogo/7842.png",
  "FC PORTO": "https://images.fotmob.com/image_resources/logo/teamlogo/9773.png",
  "BENFICA": "https://images.fotmob.com/image_resources/logo/teamlogo/9772_large.png",
  "SC BRAGA": "https://images.fotmob.com/image_resources/logo/teamlogo/10264_large.png",

  // İSKOÇYA
  "CELTIC": "https://images.fotmob.com/image_resources/logo/teamlogo/9925_large.png",
  "RANGERS": "https://images.fotmob.com/image_resources/logo/teamlogo/8548.png",
  "HEART": "https://it.wikipedia.org/wiki/Special:FilePath/Hearts_FC.svg",
  "FALKIRK": "https://images.fotmob.com/image_resources/logo/teamlogo/8596.png",
  "HEARTS": "https://images.fotmob.com/image_resources/logo/teamlogo/8274.png",
  "ABERDEEN": "https://images.fotmob.com/image_resources/logo/teamlogo/8485.png",
  "ST. MİRREN": "https://images.fotmob.com/image_resources/logo/teamlogo/9800_large.png",
  "ST. MIRREN": "https://images.fotmob.com/image_resources/logo/teamlogo/9800_large.png",

  // GÜNEY AMERİKA
  "SANTOS FC": "https://images.fotmob.com/image_resources/logo/teamlogo/8514_large.png",
  "ARARAT-ARMENIA": "https://images.fotmob.com/image_resources/logo/teamlogo/866109.png",
  "PALMERIAS": "https://images.fotmob.com/image_resources/logo/teamlogo/10283_large.png",
  "VELEZ SARSFIELD": "https://images.fotmob.com/image_resources/logo/teamlogo/10079_large.png",
  "BOCA JUNIORS": "https://images.fotmob.com/image_resources/logo/teamlogo/10077_large.png",
  "SAO PAULO": "https://images.fotmob.com/image_resources/logo/teamlogo/10277_large.png",
  "SÃO PAULO": "https://images.fotmob.com/image_resources/logo/teamlogo/10277_large.png",

  // YEREL KLASÖRLER (Sadece Yerli Alt Lig Takımları İçin Korundu)
  "ÇORUM FK": "/logos/corum-fk.png", "ESENLER EROKSPOR": "/logos/erokspor.png", "EROKSPOR": "/logos/erokspor.png",
  "SARIYER": "/logos/sariyer.png", "PENDİKSPOR": "/logos/pendikspor.png", "BOLUSPOR": "/logos/boluspor.png",
  "İSTANBULSPOR": "/logos/istanbulspor.png", "BODRUM FK": "/logos/bodrumspor.png", "BODRUMSPOR": "/logos/bodrumspor.png",
  "ERZURUMSPOR FK": "/logos/erzurumspor.png", "MUĞLASPOR": "/logos/muglaspor.png", "BANDIRMASPOR": "/logos/bandirmaspor.png",
  "VOJVODINA": "/logos/vojvodina.png", "FERENCVAROS": "/logos/ferencvaros.png",
  "HAMMARBY": "/logos/hammarby.png",
  "PAOK": "/logos/paok.png",
  "OLYMPIC LYON": "/logos/lyon.png", "OLYMPIQUE LYONNAIS": "/logos/lyon.png"
};

// 🔴 4. YARDIMCI FONKSİYONLAR 🔴
export const normalizeTurkish = (text: string) => {
  if (!text) return '';
  return text.replace(/İ/g, 'i').replace(/I/g, 'ı').replace(/Ş/g, 'ş').replace(/Ğ/g, 'ğ').replace(/Ü/g, 'ü').replace(/Ö/g, 'ö').replace(/Ç/g, 'ç').toLowerCase().trim();
};

export const getLocalLogoUrl = (teamName: string) => {
  if (!teamName || teamName === '') return '/logos/default.png';
  const slug = teamName
    .toLowerCase()
    .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
    .replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');

  return `/logos/${slug}.png`;
};

export const isTffMatchCheck = (category: string) => {
  if (!category) return false;
  const cat = category.toLocaleUpperCase('tr-TR');

  return (
    cat.includes('TFF') ||
    cat.includes('TÜRKİYE') ||
    cat.includes('TURKIYE') ||
    cat.includes('KUPASI') ||
    cat.includes('SÜPER LİG') ||
    cat.includes('SUPER LIG') ||
    cat.includes('AMATÖR') ||
    cat.includes('PTT') ||
    cat.includes('1. LİG') ||
    cat.includes('2. LİG') ||
    cat.includes('3. LİG')
  );
};

export const cleanTeamName = (name: string) => {
  if (!name) return "";
  return name.trim().toUpperCase();
};

export const getMatchTimeMs = (dateStr: string, timeStr: string) => {
  if (!dateStr || !timeStr) return Infinity;
  try {
    const [d, m, y] = dateStr.split('.');
    const [hr, min] = timeStr.split(':');
    const isoString = `${y}-${m}-${d}T${hr}:${min}:00+03:00`;
    return new Date(isoString).getTime();
  } catch (e) {
    return Infinity;
  }
};

export const getTodayDateString = () => {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
};

export const parseDateLocal = (ds: string) => {
  if (!ds) return new Date(0);
  const parts = ds.split('.');
  if (parts.length !== 3) return new Date(0);
  return new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
};

export const generateTimeOptions = () => {
  const times = ["00:00"];
  for (let h = 23; h >= 12; h--) {
    for (let m = 45; m >= 0; m -= 15) {
      times.push(`${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`);
    }
  }
  return times;
};

export const generateWeekDates = (weekNum: number) => {
  if (weekNum < 8) {
    const baseDate = new Date(2026, 7, 18);
    const diffDays = (weekNum - 5) * 7;
    baseDate.setDate(baseDate.getDate() + diffDays);
    const dates = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(baseDate);
      d.setDate(d.getDate() + i);
      const day = d.getDate().toString().padStart(2, '0');
      const month = (d.getMonth() + 1).toString().padStart(2, '0');
      const year = d.getFullYear();
      dates.push(`${day}.${month}.${year}`);
    }
    return dates;
  } else {
    const baseDate = new Date(2026, 8, 4);
    const dates = [];
    for (let i = 0; i < 150; i++) {
      const d = new Date(baseDate);
      d.setDate(d.getDate() + i);
      const day = d.getDate().toString().padStart(2, '0');
      const month = (d.getMonth() + 1).toString().padStart(2, '0');
      const year = d.getFullYear();
      dates.push(`${day}.${month}.${year}`);
    }
    return dates;
  }
};

export const getUniqueMatchId = (week: number, index: number) => {
  return (week * 100) + index;
};

// 🔴 5. DEV TEMA MOTORU + SUPABASE DİNAMİK ARMA KÖPRÜSÜ 🔴
const THEME_CUSTOM_CLUBS_KEY = 'etml_custom_clubs_cache_v1';
const dynamicClubLogos: Record<string, string> = {};
let dynamicClubsInitialized = false;

const toAsciiClubKey = (s: string) =>
  String(s || '')
    .trim()
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U')
    .replace(/Ö/g, 'O')
    .replace(/Ç/g, 'C')
    .replace(/\s+/g, ' ');

export const syncThemeCustomClubs = (rows: { club_name: string; logo_url: string }[]) => {
  Object.keys(dynamicClubLogos).forEach((k) => delete dynamicClubLogos[k]);
  (rows || []).forEach((r) => {
    const raw = String(r?.club_name || '').trim();
    const url = String(r?.logo_url || '').trim();
    if (!raw || !url) return;
    dynamicClubLogos[raw] = url;
    dynamicClubLogos[raw.toUpperCase()] = url;
    dynamicClubLogos[raw.toLocaleUpperCase('tr-TR')] = url;
    dynamicClubLogos[toAsciiClubKey(raw)] = url;
  });
};

const initDynamicLogosOnce = () => {
  if (typeof window === 'undefined' || dynamicClubsInitialized) return;
  dynamicClubsInitialized = true;

  const loadFromStorage = () => {
    try {
      const cached = window.localStorage.getItem(THEME_CUSTOM_CLUBS_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) syncThemeCustomClubs(parsed);
      }
    } catch {
      // ignore
    }
  };

  loadFromStorage();
  window.addEventListener('etml-custom-clubs-updated', loadFromStorage);

  // Doğrudan Canlı veya Arşiv sayfasına girildiğinde de Supabase'den taze çek
  supabase
    .from('etml_custom_clubs')
    .select('club_name, logo_url')
    .then(({ data, error }) => {
      if (!error && data) {
        syncThemeCustomClubs(data as { club_name: string; logo_url: string }[]);
        try {
          window.localStorage.setItem(THEME_CUSTOM_CLUBS_KEY, JSON.stringify(data));
        } catch {
          // ignore
        }
      }
    });
};

const resolveTeamLogoWithOverride = (rawTeam: string) => {
  initDynamicLogosOnce();
  const clean = rawTeam ? rawTeam.trim() : '';
  if (!clean) return '/logos/default.png';

  const upEn = clean.toUpperCase();
  const upTr = clean.toLocaleUpperCase('tr-TR');
  const ascii = toAsciiClubKey(clean);

  // 1. ÖNCELİK: Admin "Kulüp ve Arma Fabrikası"ndan eklenen / düzeltilen logolar (Kırık linkleri anında ezer!)
  if (dynamicClubLogos[clean]) return dynamicClubLogos[clean];
  if (dynamicClubLogos[upTr]) return dynamicClubLogos[upTr];
  if (dynamicClubLogos[upEn]) return dynamicClubLogos[upEn];
  if (dynamicClubLogos[ascii]) return dynamicClubLogos[ascii];

  // 2. ÖNCELİK: Yerleşik localTeamLogos sözlüğü + Türkçe/ASCII esnek eşleşme
  return (
    localTeamLogos[clean] ||
    localTeamLogos[upEn] ||
    localTeamLogos[upTr] ||
    localTeamLogos[ascii] ||
    getLocalLogoUrl(clean)
  );
};

const __rawGetEliteTheme = (category: string, homeTeam: string, awayTeam: string) => {
  const upCat = category ? category.toUpperCase() : '';
  const trCat = category ? category.toLocaleUpperCase('tr-TR') : '';

  const homeClean = homeTeam ? homeTeam.trim() : '';
  const awayClean = awayTeam ? awayTeam.trim() : '';

  const homeLogoUrl = resolveTeamLogoWithOverride(homeClean);
  const awayLogoUrl = resolveTeamLogoWithOverride(awayClean);

  const isNationsLeague =
    upCat.includes("ULUSLAR") ||
    trCat.includes("ULUSLAR") ||
    upCat.includes("NATIONS") ||
    trCat.includes("MİLLİ") ||
    upCat.includes("MILLI");

  let leagueLogoUrl: string | null = null;

  // 🔥 LİG LOGOLARI (FOTMOB CDN) 🔥
  if (upCat.includes("ŞAMPİYONLAR LİGİ") || trCat.includes("ŞAMPİYONLAR LİGİ") || upCat.includes("Ş.L.") || upCat.includes("CHAMPIONS LEAGUE")) {
    leagueLogoUrl = "/logos/ucl-dark.png?v=2";
  } else if (upCat.includes("AVRUPA LİGİ") || trCat.includes("AVRUPA LİGİ") || upCat.includes("A.L.") || upCat === "UEFA EUROPA LEAGUE") {
    leagueLogoUrl = "/logos/uel-dark.png?v=2";
  } else if (upCat.includes("KONFERANS LİGİ") || trCat.includes("KONFERANS LİGİ") || upCat.includes("K.L.") || upCat.includes("CONFERENCE LEAGUE")) {
    leagueLogoUrl = "/logos/uecl-dark.png?v=2";
  } else if (isNationsLeague) {
    leagueLogoUrl = "https://images.fotmob.com/image_resources/logo/leaguelogo/dark/9808.png";
  } else if (upCat.includes("DÜNYA KUPASI") || trCat.includes("DÜNYA KUPASI") || upCat.includes("WORLD CUP")) {
    leagueLogoUrl = "https://images.fotmob.com/image_resources/logo/leaguelogo/77.png";
  } else if (upCat.includes("TÜRKİYE SÜPER LİG") || upCat.includes("TRENDYOL SÜPER LİG") || upCat.includes("SÜPER LİG") || upCat.includes("SÜPER LIG") || upCat.includes("SUPER LİG") || upCat.includes("SUPER LIG")) {
    leagueLogoUrl = "https://images.fotmob.com/image_resources/logo/leaguelogo/71.png";
  } else if (upCat.includes("TÜRKİYE 1.LİG") || upCat.includes("1. LİG") || upCat.includes("1.LİG") || upCat.includes("1. LIG") || upCat.includes("1.LIG")) {
    leagueLogoUrl = "https://images.fotmob.com/image_resources/logo/leaguelogo/165.png";
  } else if (upCat.includes("TÜRKİYE KUPASI") || trCat.includes("TÜRKİYE KUPASI")) {
    leagueLogoUrl = "https://upload.wikimedia.org/wikipedia/tr/e/ee/Ziraat_T%C3%BCrkiye_Kupasi_logo.png";
  } else if (upCat.includes("İSPANYA") || trCat.includes("İSPANYA") || upCat.includes("LA LIGA")) {
    leagueLogoUrl = "https://images.fotmob.com/image_resources/logo/leaguelogo/87.png";
  } else if (upCat.includes("İNGİLTERE") || trCat.includes("İNGİLTERE") || upCat.includes("PREMIER")) {
    leagueLogoUrl = "https://images.fotmob.com/image_resources/logo/leaguelogo/47.png";
  } else if (upCat.includes("İTALYA") || trCat.includes("İTALYA") || upCat.includes("SERIE A")) {
    leagueLogoUrl = "https://images.fotmob.com/image_resources/logo/leaguelogo/55.png";
  } else if (upCat.includes("ALMANYA") || upCat.includes("BUNDESLIGA")) {
    leagueLogoUrl = "https://images.fotmob.com/image_resources/logo/leaguelogo/54.png";
  } else if (upCat.includes("FRANSA") || upCat.includes("LIGUE 1")) {
    leagueLogoUrl = "https://images.fotmob.com/image_resources/logo/leaguelogo/53.png";
  } else if (upCat.includes("PORTEKİZ") || trCat.includes("PORTEKİZ") || upCat.includes("PRIMEIRA LIGA") || upCat.includes("LIGA NOS")) {
    leagueLogoUrl = "https://images.fotmob.com/image_resources/logo/leaguelogo/61.png";
  } else if (upCat.includes("HOLLANDA") || upCat.includes("EREDIVISIE")) {
    leagueLogoUrl = "https://images.fotmob.com/image_resources/logo/leaguelogo/57.png";
  } else if (upCat.includes("BELÇİKA") || trCat.includes("BELÇİKA") || upCat.includes("PRO LEAGUE")) {
    leagueLogoUrl = "https://images.fotmob.com/image_resources/logo/leaguelogo/40.png";
  } else if (upCat.includes("İSKOÇYA") || trCat.includes("İSKOÇYA") || upCat.includes("PREMIERSHIP")) {
    leagueLogoUrl = "https://images.fotmob.com/image_resources/logo/leaguelogo/46.png";
  }

  let theme = {
    bgImg: null as string | null,
    containerBorder: "border-slate-500",
    containerShadow: "shadow-none",
    containerBg: "bg-slate-900",
    badgeBg: "",
    badgeText: "text-slate-300",
    badgeBorder: "",
    catText: "text-slate-400",
    scoreBorder: "border-slate-700",
    colonText: "text-slate-500",
    tagText: "text-slate-400",
    tagBg: "bg-slate-800",
    tagBorder: "border-slate-600",
    bottomBar: "bg-slate-900",
    homeLogo: homeLogoUrl,
    awayLogo: awayLogoUrl,
    leagueLogo: leagueLogoUrl
  };

  if (upCat.includes("ŞAMPİYONLAR LİGİ") || trCat.includes("ŞAMPİYONLAR LİGİ") || upCat.includes("Ş.L.") || upCat.includes("CHAMPIONS LEAGUE")) {
    theme = { ...theme, bgImg: "url('/cl-bg.png')", containerBorder: "border-indigo-500/50", containerShadow: "shadow-[0_0_40px_rgba(79,70,229,0.4)]", containerBg: "bg-[#050b14]", badgeBg: "bg-transparent backdrop-blur-sm", badgeText: "text-indigo-300", badgeBorder: "border-indigo-400/80 shadow-[0_0_10px_currentColor]", catText: "text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.8)]", scoreBorder: "border-white/30", colonText: "text-white/50", tagText: "text-cyan-300", tagBg: "bg-cyan-950/90", tagBorder: "border-cyan-400/80", bottomBar: "bg-[#050b14]/90 border-blue-900/30" };
  } else if (upCat.includes("AVRUPA LİGİ") || trCat.includes("AVRUPA LİGİ") || upCat.includes("A.L.") || upCat === "UEFA EUROPA LEAGUE") {
    theme = { ...theme, bgImg: "url('/el-bg.png')", containerBorder: "border-orange-500/50", containerShadow: "shadow-[0_0_40px_rgba(249,115,22,0.4)]", containerBg: "bg-[#140805]", badgeBg: "bg-transparent backdrop-blur-sm", badgeText: "text-orange-400", badgeBorder: "border-orange-500/80 shadow-[0_0_10px_currentColor]", catText: "text-orange-300 drop-shadow-[0_0_8px_rgba(253,186,116,0.5)]", scoreBorder: "border-orange-600/40", colonText: "text-orange-400/50", tagText: "text-orange-300", tagBg: "bg-orange-950/90", tagBorder: "border-orange-400/80", bottomBar: "bg-[#140805]/90 border-orange-900/30" };
  } else if (upCat.includes("KONFERANS LİGİ") || trCat.includes("KONFERANS LİGİ") || upCat.includes("K.L.") || upCat.includes("CONFERENCE LEAGUE")) {
    theme = { ...theme, bgImg: "url('/uecl-bg.png')", containerBorder: "border-emerald-500/50", containerShadow: "shadow-[0_0_40px_rgba(16,185,129,0.4)]", containerBg: "bg-[#05140b]", badgeBg: "bg-transparent backdrop-blur-sm", badgeText: "text-emerald-400", badgeBorder: "border-emerald-500/80 shadow-[0_0_10px_currentColor]", catText: "text-emerald-300 drop-shadow-[0_0_8px_rgba(110,231,183,0.5)]", scoreBorder: "border-emerald-600/40", colonText: "text-emerald-400/50", tagText: "text-emerald-300", tagBg: "bg-emerald-950/90", tagBorder: "border-emerald-400/80", bottomBar: "bg-[#05140b]/90 border-emerald-900/30" };
  } else if (isNationsLeague) {
    theme = { ...theme, bgImg: "url('/unl-bg.png')", containerBorder: "border-sky-500/50", containerShadow: "shadow-[0_0_40px_rgba(14,165,233,0.4)]", containerBg: "bg-[#040f1a]", badgeBg: "bg-sky-950/80 backdrop-blur-sm", badgeText: "text-sky-300", badgeBorder: "border-sky-400/80 shadow-[0_0_10px_currentColor]", catText: "text-sky-200 drop-shadow-[0_0_8px_rgba(125,211,252,0.8)]", scoreBorder: "border-sky-500/30", colonText: "text-sky-400/50", tagText: "text-sky-300", tagBg: "bg-sky-950/90", tagBorder: "border-sky-400/80", bottomBar: "bg-[#040f1a]/90 border-sky-900/30" };
  } else if (isTffMatchCheck(trCat)) {
    theme = { ...theme, bgImg: "url('/tff-bg.png')", containerBorder: "border-red-500/50", containerShadow: "shadow-[0_0_40px_rgba(239,68,68,0.4)]", containerBg: "bg-[#140505]", badgeBg: "bg-transparent backdrop-blur-sm", badgeText: "text-red-400", badgeBorder: "border-red-500/80 shadow-[0_0_10px_currentColor]", catText: "text-red-300 drop-shadow-[0_0_8px_rgba(252,165,165,0.5)]", scoreBorder: "border-red-600/40", colonText: "text-red-400/50", tagText: "text-red-400", tagBg: "bg-red-950/90", tagBorder: "border-red-500/80", bottomBar: "bg-[#140505]/90 border-red-900/30" };
  } else if (upCat.includes("İNGİLTERE") || trCat.includes("İNGİLTERE") || upCat.includes("PREMIER")) {
    theme = { ...theme, bgImg: "url('/pl-bg.png')", containerBorder: "border-fuchsia-500/50", containerShadow: "shadow-[0_0_40px_rgba(192,38,211,0.4)]", containerBg: "bg-[#0b0410]", badgeBg: "bg-fuchsia-950/80 backdrop-blur-sm", badgeText: "text-fuchsia-300", badgeBorder: "border-fuchsia-400/80 shadow-[0_0_10px_currentColor]", catText: "text-fuchsia-200 drop-shadow-[0_0_8px_rgba(232,121,249,0.8)]", scoreBorder: "border-fuchsia-500/30", colonText: "text-fuchsia-400/50", tagText: "text-cyan-300", tagBg: "bg-cyan-950/90", tagBorder: "border-cyan-400/80", bottomBar: "bg-[#0b0410]/90 border-fuchsia-900/30" };
  } else if (upCat.includes("İTALYA") || trCat.includes("İTALYA") || upCat.includes("SERIE A")) {
    theme = { ...theme, bgImg: "url('/seriea-bg.png')", containerBorder: "border-blue-500/50", containerShadow: "shadow-[0_0_40px_rgba(59,130,246,0.4)]", containerBg: "bg-[#040b16]", badgeBg: "bg-blue-900/80 backdrop-blur-sm", badgeText: "text-blue-300", badgeBorder: "border-blue-400/80 shadow-[0_0_10px_currentColor]", catText: "text-blue-200 drop-shadow-[0_0_8px_rgba(96,165,250,0.8)]", scoreBorder: "border-blue-500/30", colonText: "text-yellow-400/50", tagText: "text-yellow-400", tagBg: "bg-yellow-950/90", tagBorder: "border-yellow-500/80", bottomBar: "bg-[#040b16]/90 border-blue-900/30" };
  } else if (upCat.includes("İSPANYA") || trCat.includes("İSPANYA") || upCat.includes("LA LIGA")) {
    theme = { ...theme, bgImg: "url('/laliga-bg.png')", containerBorder: "border-rose-500/50", containerShadow: "shadow-[0_0_40px_rgba(225,29,72,0.4)]", containerBg: "bg-[#0f0407]", badgeBg: "bg-rose-950/80 backdrop-blur-sm", badgeText: "text-rose-300", badgeBorder: "border-rose-400/80 shadow-[0_0_10px_currentColor]", catText: "text-rose-200 drop-shadow-[0_0_8px_rgba(251,113,133,0.8)]", scoreBorder: "border-rose-500/30", colonText: "text-rose-400/50", tagText: "text-rose-300", tagBg: "bg-rose-950/90", tagBorder: "border-rose-400/80", bottomBar: "bg-[#0f0407]/90 border-rose-900/30" };
  } else if (upCat.includes("FRANSA") || upCat.includes("LIGUE 1")) {
    theme = { ...theme, bgImg: "url('/ligue1-bg.png')", containerBorder: "border-lime-500/50", containerShadow: "shadow-[0_0_40px_rgba(132,204,22,0.4)]", containerBg: "bg-[#040a05]", badgeBg: "bg-lime-950/80 backdrop-blur-sm", badgeText: "text-lime-300", badgeBorder: "border-lime-400/80 shadow-[0_0_10px_currentColor]", catText: "text-lime-200 drop-shadow-[0_0_8px_rgba(163,230,53,0.8)]", scoreBorder: "border-lime-500/30", colonText: "text-lime-400/50", tagText: "text-lime-300", tagBg: "bg-lime-950/90", tagBorder: "border-lime-400/80", bottomBar: "bg-[#040a05]/90 border-lime-900/30" };
  } else if (upCat.includes("ALMANYA") || upCat.includes("BUNDESLIGA")) {
    theme = { ...theme, bgImg: "url('/bundesliga-bg.png')", containerBorder: "border-red-600/50", containerShadow: "shadow-[0_0_40px_rgba(220,38,38,0.4)]", containerBg: "bg-[#0a0202]", badgeBg: "bg-red-950/80 backdrop-blur-sm", badgeText: "text-red-300", badgeBorder: "border-red-400/80 shadow-[0_0_10px_currentColor]", catText: "text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.8)]", scoreBorder: "border-slate-500/30", colonText: "text-slate-400/50", tagText: "text-slate-300", tagBg: "bg-slate-800/90", tagBorder: "border-slate-500/80", bottomBar: "bg-[#0a0202]/90 border-red-900/30" };
  } else {
    theme = { ...theme, bgImg: null, containerBorder: "border-blue-500/30", containerShadow: "shadow-[0_0_30px_rgba(30,58,138,0.5)]", containerBg: "bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-blue-900/60 via-[#0a1120] to-[#050b14]", badgeBg: "bg-transparent backdrop-blur-sm", badgeText: "text-cyan-400", badgeBorder: "border-cyan-500/80 shadow-[0_0_10px_currentColor]", catText: "text-blue-300 drop-shadow-[0_0_8px_rgba(147,197,253,0.5)]", scoreBorder: "border-blue-600/40", colonText: "text-blue-400/50", tagText: "text-cyan-300", tagBg: "bg-cyan-950/90", tagBorder: "border-cyan-400/80", bottomBar: "bg-[#050b14]/90 border-blue-900/30" };
  }

  return theme;
};

// === DOMESTIC CUPS AUTO-HOOK START ===
const isFallbackLogoUrl = (url: unknown): boolean => {
  const s = String(url || '').trim().toLowerCase();
  if (!s) return true;
  return (
    s.includes('default') ||
    s.includes('placeholder') ||
    s.includes('fallback') ||
    s.includes('shield') ||
    s.includes('generic') ||
    s.endsWith('/logo.png')
  );
};

const pickBestTeamLogo = (
  rawTeam: unknown,
  directLogo: unknown,
  bridgedLogo: unknown,
  bridgedTeamName: unknown
): string => {
  const rawStr = typeof rawTeam === 'string' ? rawTeam.trim() : '';
  const brStr = typeof bridgedTeamName === 'string' ? bridgedTeamName.trim() : '';

  // 1. KESIN ONCELIK: KULUP VE ARMA FABRIKASI (CustomClubFactory) KAYDI!
  if (rawStr) {
    const customDirect = getClubLogoUrl(rawStr);
    if (customDirect) return customDirect;
    const customUpper = getClubLogoUrl(rawStr.toLocaleUpperCase('tr-TR'));
    if (customUpper) return customUpper;
    const customAscii = getClubLogoUrl(
      rawStr
        .toLocaleUpperCase('tr-TR')
        .replace(/\u0130/g, 'I')
        .replace(/\u015E/g, 'S')
        .replace(/\u011E/g, 'G')
        .replace(/\u00DC/g, 'U')
        .replace(/\u00D6/g, 'O')
        .replace(/\u00C7/g, 'C')
    );
    if (customAscii) return customAscii;
  }

  // 2. ONCELIK: ESKI DUZEN ORIJINAL TEMA MOTORU (Isim cakismasini onler)
  if (!isFallbackLogoUrl(directLogo)) {
    return String(directLogo);
  }

  // 3. SON CARE YEDEK: Sadece logo hic bulunamadiysa FotMob koprusune bak
  if (brStr && brStr !== rawStr) {
    const customBridged = getClubLogoUrl(brStr);
    if (customBridged) return customBridged;
  }
  if (!isFallbackLogoUrl(bridgedLogo)) {
    return String(bridgedLogo);
  }

  return String(directLogo || bridgedLogo || '');
};

export function getEliteTheme(
  ...args: Parameters<typeof __rawGetEliteTheme>
): ReturnType<typeof __rawGetEliteTheme> {
  // Once hicbir ismi degistirmeden ESKI DUZEN ile cagir!
  const directBase: any = __rawGetEliteTheme(...args);

  const mapTeamArg = (val: unknown) => {
    if (typeof val !== 'string' || !val) return val;
    const direct = resolveFotmobLookupName(val);
    if (direct !== val.trim()) return direct;
    const asciiI = val.replace(/\u0130/g, 'I');
    const fallback = resolveFotmobLookupName(asciiI);
    return fallback !== asciiI.trim() ? fallback : val;
  };

  const mappedArgs = [...args] as Parameters<typeof __rawGetEliteTheme>;
  if (mappedArgs.length > 1) mappedArgs[1] = mapTeamArg(mappedArgs[1]) as any;
  if (mappedArgs.length > 2) mappedArgs[2] = mapTeamArg(mappedArgs[2]) as any;

  const needBridge =
    (mappedArgs[1] !== args[1] || mappedArgs[2] !== args[2]) &&
    (isFallbackLogoUrl(directBase?.homeLogo) || isFallbackLogoUrl(directBase?.awayLogo));

  const bridgedBase: any = needBridge ? __rawGetEliteTheme(...mappedArgs) : directBase;

  const finalHomeLogo = pickBestTeamLogo(
    args[1],
    directBase?.homeLogo,
    bridgedBase?.homeLogo,
    mappedArgs[1]
  );
  const finalAwayLogo = pickBestTeamLogo(
    args[2],
    directBase?.awayLogo,
    bridgedBase?.awayLogo,
    mappedArgs[2]
  );

  const base: any = {
    ...directBase,
    homeLogo: finalHomeLogo || directBase?.homeLogo,
    awayLogo: finalAwayLogo || directBase?.awayLogo
  };

  const rawCat = String(args[0] || '')
    .toLocaleUpperCase('tr-TR')
    .replace(/\u0130/g, 'I')
    .replace(/\u015E/g, 'S')
    .replace(/\u011E/g, 'G')
    .replace(/\u00DC/g, 'U')
    .replace(/\u00D6/g, 'O')
    .replace(/\u00C7/g, 'C');

  let cup: { title: string; logo: string; cardBg?: string } | null = null;

  if (rawCat.includes('ZIRAAT') || rawCat.includes('TURKIYE KUPASI') || rawCat === 'ZTK') {
    cup = {
      title: 'Z\u0130RAAT T\u00DCRK\u0130YE KUPASI',
      logo: '/logos/ztk-dark.png?v=1',
      cardBg: 'bg-gradient-to-b from-[#4c0714] via-[#2f050d] to-[#170206] border-rose-500/75 shadow-[0_8px_28px_rgba(225,29,72,0.28)]'
    };
  } else if (rawCat.includes('COPA DEL REY') || rawCat.includes('KRAL KUPASI') || rawCat.includes('ISPANYA KUPA')) {
    cup = {
      title: 'COPA DEL REY',
      logo: '/logos/copa-del-rey-dark.png?v=1',
      cardBg: 'bg-gradient-to-b from-[#3b0a18] via-[#1c0924] to-[#0b0614] border-rose-500/60 shadow-[0_8px_26px_rgba(244,63,94,0.24)]'
    };
  } else if (rawCat.includes('DFB') || rawCat.includes('POKAL') || rawCat.includes('ALMANYA KUPASI')) {
    cup = {
      title: 'DFB-POKAL',
      logo: '/logos/dfb-pokal-dark.png?v=1',
      cardBg: 'bg-gradient-to-b from-[#0a2e1f] via-[#121c18] to-[#080d0b] border-amber-400/55 shadow-[0_8px_26px_rgba(245,158,11,0.2)]'
    };
  } else if (rawCat.includes('COPPA ITALIA') || rawCat.includes('ITALYA KUPASI')) {
    cup = {
      title: 'COPPA ITALIA',
      logo: '/logos/coppa-italia-dark.png?v=1',
      cardBg: 'bg-gradient-to-b from-[#08264a] via-[#071930] to-[#1a070d] border-emerald-400/55 shadow-[0_8px_26px_rgba(16,185,129,0.22)]'
    };
  }

  if (!cup || !base || typeof base !== 'object') return base;

  const patched: any = {
    ...base,
    leagueLogo: cup.logo,
    leagueName: cup.title
  };
  if ('catLogo' in patched) patched.catLogo = cup.logo;
  if ('tournamentLogo' in patched) patched.tournamentLogo = cup.logo;
  if ('logo' in patched) patched.logo = cup.logo;
  if ('title' in patched) patched.title = cup.title;
  if ('cardBg' in patched && cup.cardBg) patched.cardBg = cup.cardBg;
  return patched;
}
// === DOMESTIC CUPS AUTO-HOOK END ===
