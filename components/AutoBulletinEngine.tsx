'use client';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import Tesseract from 'tesseract.js';
import {
  ALL_API_POOL_BOXES,
  ApiCategoryBox,
  RawApiTeamEntry
} from '@/utils/apiSportsMasterPool';

const GEMINI_KEY_STORAGE = 'etml_gemini_vision_key_v1';
const AUTO_DRAFT_STORAGE = 'etml_auto_bulletin_draft_v1';
const POOL_MUTATIONS_STORAGE_KEY = 'etml_api_pool_mutations_v1';

export interface ParsedAutoMatch {
  id: string;
  rawHome: string;
  rawAway: string;
  home_team: string;
  away_team: string;
  date: string;
  time: string;
  category: string;
  homeMatched: boolean;
  awayMatched: boolean;
}

interface PendingImageItem {
  id: string;
  name: string;
  previewUrl: string;
  base64Data: string;
  mimeType: string;
}

const SHARED_CITY_STOPWORDS = new Set([
  'madrid',
  'manchester',
  'milan',
  'milano',
  'istanbul',
  'ankara',
  'izmir',
  'london',
  'glasgow',
  'sofia',
  'praha',
  'prague',
  'vienna',
  'wien',
  'brugge',
  'lisbon',
  'lizbon',
  'graz',
  'split',
  'belgrade',
  'beograd',
  'plovdiv',
  'varna',
  'athens',
  'atina',
  'nicosia',
  'berlin',
  'munich',
  'munchen',
  'paris',
  'seville',
  'sevilla',
  'rotterdam',
  'goteborg',
  'stockholm',
  'zurich',
  'copenhagen',
  'kobenhavn'
]);

const CLUB_AFFIX_TOKENS = new Set([
  'fc',
  'fk',
  'sk',
  'sc',
  'ac',
  'as',
  'cf',
  'cd',
  'ud',
  'rcd',
  'ssc',
  'afc',
  'vfl',
  'vfb',
  'fsv',
  'tsg',
  'rb',
  'sv',
  'bsc',
  'if',
  'bk',
  'ik',
  'kv',
  'krc',
  'kaa',
  'gnk',
  'hnk',
  'nk',
  'pfc',
  'cfr',
  'spor',
  'sportif',
  'faaliyetler',
  'belediyespor',
  'belediye',
  'bld',
  'bbsk',
  'bb',
  'ikas',
  'rams',
  'tumosan',
  'corendon',
  'caykur',
  'sipay',
  'bellona',
  'atakas',
  'onvo',
  'alagoz',
  'holding',
  'hesap',
  'com',
  'net',
  'global',
  '1',
  '04',
  '05',
  '07',
  '29',
  '96',
  '98',
  '1893',
  '1899',
  '1905',
  '1907'
]);

const normKey = (s: string): string =>
  String(s || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[øö]/g, 'o')
    .replace(/[åäáàâã]/g, 'a')
    .replace(/[éèêë]/g, 'e')
    .replace(/[íìîï]/g, 'i')
    .replace(/[úùû]/g, 'u')
    .replace(/ß/g, 'ss')
    .replace(/ł/g, 'l')
    .replace(/ń/g, 'n')
    .replace(/[ćč]/g, 'c')
    .replace(/š/g, 's')
    .replace(/[žźż]/g, 'z')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const stripClubAffixes = (normStr: string): string => {
  const tokens = normStr.split(' ').filter((tok) => tok && !CLUB_AFFIX_TOKENS.has(tok));
  const joined = tokens.join(' ').trim();
  return joined.length >= 4 ? joined : normStr;
};

const parseTrDateSortable = (dStr: string, tStr: string): number => {
  const parts = String(dStr || '').trim().split('.');
  const tParts = String(tStr || '20:00').trim().split(':');
  if (parts.length === 3) {
    const dt = new Date(
      Number(parts[2]),
      Number(parts[1]) - 1,
      Number(parts[0]),
      Number(tParts[0] || 0),
      Number(tParts[1] || 0),
      0
    );
    if (!isNaN(dt.getTime())) return dt.getTime();
  }
  return Number.MAX_SAFE_INTEGER;
};

const normalizeDateOutput = (rawDate: string, fallbackDate: string): string => {
  const clean = String(rawDate || '').trim();
  if (!clean) return fallbackDate;

  // DD.MM.YYYY veya D.M.YYYY
  const dotMatch = clean.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dotMatch) {
    return `${dotMatch[1].padStart(2, '0')}.${dotMatch[2].padStart(2, '0')}.${dotMatch[3]}`;
  }

  // YYYY-MM-DD
  const isoMatch = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    return `${isoMatch[3].padStart(2, '0')}.${isoMatch[2].padStart(2, '0')}.${isoMatch[1]}`;
  }

  // Türkçe Ay İsimleri: "5 Aralık", "5 Ara" vb.
  const monthsTr: Record<string, string> = {
    oca: '01',
    ocak: '01',
    sub: '02',
    subat: '02',
    mar: '03',
    mart: '03',
    nis: '04',
    nisan: '04',
    may: '05',
    mayis: '05',
    haz: '06',
    haziran: '06',
    tem: '07',
    temmuz: '07',
    agu: '08',
    agustos: '08',
    eyl: '09',
    eylul: '09',
    eki: '10',
    ekim: '10',
    kas: '11',
    kasim: '11',
    ara: '12',
    aralik: '12'
  };

  const normD = normKey(clean);
  if (normD === 'bugun' || normD === 'today') return fallbackDate;
  if (normD === 'yarin' || normD === 'tomorrow') {
    const fp = fallbackDate.split('.');
    if (fp.length === 3) {
      const dt = new Date(Number(fp[2]), Number(fp[1]) - 1, Number(fp[0]), 12, 0, 0);
      dt.setDate(dt.getDate() + 1);
      return `${String(dt.getDate()).padStart(2, '0')}.${String(dt.getMonth() + 1).padStart(2, '0')}.${dt.getFullYear()}`;
    }
  }

  const trMonthMatch = normD.match(/\b(\d{1,2})\s+([a-z]{3,8})(?:\s+(\d{4}))?\b/);
  if (trMonthMatch && monthsTr[trMonthMatch[2]]) {
    const fbYear = fallbackDate.split('.')[2] || String(new Date().getFullYear());
    const yr = trMonthMatch[3] || fbYear;
    return `${trMonthMatch[1].padStart(2, '0')}.${monthsTr[trMonthMatch[2]]}.${yr}`;
  }

  return fallbackDate;
};

const normalizeTimeOutput = (rawTime: string, fallbackTime: string): string => {
  const m = String(rawTime || '').trim().match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/);
  if (m) {
    return `${m[1].padStart(2, '0')}:${m[2]}`;
  }
  return fallbackTime;
};

const compressImageFileToBase64 = (file: File): Promise<PendingImageItem> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Görsel okunamadı'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Görsel çözümlenemedi'));
      img.onload = () => {
        const maxDim = 1850;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const pureB64 = dataUrl.split(',')[1] || '';
          resolve({
            id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name || 'ekran-goruntusu.png',
            previewUrl: dataUrl,
            base64Data: pureB64,
            mimeType: file.type || 'image/png'
          });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.88);
        const pureB64 = compressedUrl.split(',')[1] || '';
        resolve({
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name || 'ekran-goruntusu.jpg',
          previewUrl: compressedUrl,
          base64Data: pureB64,
          mimeType: 'image/jpeg'
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });

export default function AutoBulletinEngine({
  activeWeek,
  defaultDate,
  defaultTime,
  availableCategories,
  onChangeBulletinWeek,
  onLoadPackageToBulletin,
  onAppendToEmptySlots
}: {
  activeWeek: number;
  defaultDate: string;
  defaultTime: string;
  availableCategories: string[];
  onChangeBulletinWeek: (weekNum: number) => void;
  onLoadPackageToBulletin: (matches24: any[]) => void;
  onAppendToEmptySlots: (matches: any[]) => void;
}) {
  const [geminiApiKey, setGeminiApiKey] = useState<string>('');
  const [showKeyBox, setShowKeyBox] = useState<boolean>(false);
  const [pendingImages, setPendingImages] = useState<PendingImageItem[]>([]);
  const [rawTextOrLinks, setRawTextOrLinks] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [parsedMatches, setParsedMatches] = useState<ParsedAutoMatch[]>([]);
  const [autoSortChronological, setAutoSortChronological] = useState<boolean>(true);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingWeekTransferRef = useRef<{ targetWeek: number; payload: any[] } | null>(null);

  // Kayıtlı Gemini API Anahtarını ve Taslak Maçları Yükle
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const envKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY || '';
    const storedKey = localStorage.getItem(GEMINI_KEY_STORAGE) || envKey;
    setGeminiApiKey(storedKey);

    try {
      const savedDraft = sessionStorage.getItem(AUTO_DRAFT_STORAGE);
      if (savedDraft) {
        const parsed = JSON.parse(savedDraft);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setParsedMatches(parsed);
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(AUTO_DRAFT_STORAGE, JSON.stringify(parsedMatches));
    } catch {}
  }, [parsedMatches]);

  // Hafta değiştiğinde bekleyen 24'lü paketi Supabase hafta okumasından hemen sonra sola basar
  useEffect(() => {
    const pending = pendingWeekTransferRef.current;
    if (!pending || pending.targetWeek !== activeWeek) return;
    const timer = setTimeout(() => {
      if (pendingWeekTransferRef.current?.targetWeek === activeWeek) {
        onLoadPackageToBulletin(pendingWeekTransferRef.current.payload);
        pendingWeekTransferRef.current = null;
      }
    }, 450);
    return () => clearTimeout(timer);
  }, [activeWeek, onLoadPackageToBulletin]);

  // 42 Liglik Ana Havuz + Kullanıcının Yerel Düzenlemelerini Birleştir
  const effectivePoolBoxes = useMemo<ApiCategoryBox[]>(() => {
    if (typeof window === 'undefined') return ALL_API_POOL_BOXES;
    try {
      const rawMut = localStorage.getItem(POOL_MUTATIONS_STORAGE_KEY);
      if (!rawMut) return ALL_API_POOL_BOXES;
      const mut = JSON.parse(rawMut);
      const removedByBox = mut?.removedByBox || {};
      const addedByBox = mut?.addedByBox || {};
      const renamedByBox = mut?.renamedByBox || {};

      return ALL_API_POOL_BOXES.map((box) => {
        const remSet = new Set(
          (removedByBox[box.boxId] || []).map((x: string) => String(x).toUpperCase())
        );
        const list: RawApiTeamEntry[] = [];
        box.teams.forEach((tm) => {
          if (remSet.has(tm.apiName.toUpperCase())) return;
          const rk = `${box.boxId}::${tm.apiName}`;
          const finalName = renamedByBox[rk] || tm.apiName;
          if (remSet.has(String(finalName).toUpperCase())) return;
          list.push({ ...tm, apiName: finalName });
        });
        (addedByBox[box.boxId] || []).forEach((adm: RawApiTeamEntry) => {
          if (!remSet.has(adm.apiName.toUpperCase())) list.push(adm);
        });
        return { ...box, teams: list };
      });
    } catch {
      return ALL_API_POOL_BOXES;
    }
  }, []);

  const allCategoryOptions = useMemo(() => {
    const set = new Set<string>(availableCategories);
    effectivePoolBoxes.forEach((b) => set.add(b.etmlCategory));
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'tr'));
  }, [availableCategories, effectivePoolBoxes]);

  // Lig İpucundan Kategori Bulucu
  const matchCategoryFromHint = (hintRaw: string): ApiCategoryBox | null => {
    const h = normKey(hintRaw);
    if (!h) return null;

    if (h.includes('konferans') || h.includes('conference')) {
      return effectivePoolBoxes.find((b) => b.boxId === 'UEFA_848') || null;
    }
    if (h.includes('sampiyonlar') || h.includes('champions')) {
      return effectivePoolBoxes.find((b) => b.boxId === 'UEFA_2') || null;
    }
    if (h.includes('avrupa ligi') || h.includes('europa')) {
      return effectivePoolBoxes.find((b) => b.boxId === 'UEFA_3') || null;
    }
    if (h.includes('ziraat') || h.includes('turkiye kupasi') || h === 'turkiye cup' || h === 'cup turkey') {
      return effectivePoolBoxes.find((b) => b.boxId === 'TR_206') || null;
    }
    if (h.includes('copa del rey') || h.includes('kral kupasi')) {
      return effectivePoolBoxes.find((b) => b.boxId === 'ESP_143') || null;
    }
    if (h.includes('dfb') || h.includes('pokal')) {
      return effectivePoolBoxes.find((b) => b.boxId === 'GER_81') || null;
    }
    if (h.includes('coppa italia') || h.includes('italya kupasi')) {
      return effectivePoolBoxes.find((b) => b.boxId === 'ITA_137') || null;
    }
    if (h.includes('carabao') || h.includes('efl cup') || h.includes('league cup')) {
      return effectivePoolBoxes.find((b) => b.boxId === 'ENG_48') || null;
    }
    if (h.includes('fa cup')) {
      return effectivePoolBoxes.find((b) => b.boxId === 'ENG_45') || null;
    }

    for (const box of effectivePoolBoxes) {
      const catNorm = normKey(box.etmlCategory);
      const titleNorm = normKey(box.apiLeagueTitle.replace(/\(id:\s*\d+\)/i, ''));
      if ((catNorm && h.includes(catNorm)) || (titleNorm && h.includes(titleNorm))) {
        return box;
      }
    }
    return null;
  };

  // Takım Adını 42 Liglik Saf API Havuzunda Çözümle
  const resolveTeamInPool = (
    rawInput: string
  ): { apiName: string; matched: boolean; boxIds: string[] } => {
    const cleanRaw = String(rawInput || '').trim();
    const nInput = normKey(cleanRaw);
    if (!nInput) return { apiName: cleanRaw, matched: false, boxIds: [] };
    const strippedInput = stripClubAffixes(nInput);

    let bestScore = 0;
    let bestApiName = cleanRaw;
    const matchedBoxesByTeam = new Map<string, string[]>();

    effectivePoolBoxes.forEach((box) => {
      box.teams.forEach((team) => {
        const existingBoxes = matchedBoxesByTeam.get(team.apiName) || [];
        if (!existingBoxes.includes(box.boxId)) {
          existingBoxes.push(box.boxId);
          matchedBoxesByTeam.set(team.apiName, existingBoxes);
        }

        const nApi = normKey(team.apiName);
        const nBridge = team.fotmobBridgeKey ? normKey(team.fotmobBridgeKey) : '';
        let score = 0;

        if (nApi === nInput || (nBridge && nBridge === nInput)) {
          score = 1000;
        } else if (
          team.searchHints.some((hint) => {
            const nh = normKey(hint);
            return nh.length >= 2 && nh === nInput;
          })
        ) {
          score = 980;
        } else {
          const strippedApi = stripClubAffixes(nApi);
          const strippedBridge = nBridge ? stripClubAffixes(nBridge) : '';
          if (
            strippedInput.length >= 4 &&
            (strippedApi === strippedInput || (strippedBridge && strippedBridge === strippedInput))
          ) {
            score = 880;
          } else if (
            team.searchHints.some((hint) => {
              const sh = stripClubAffixes(normKey(hint));
              return sh.length >= 4 && sh === strippedInput;
            })
          ) {
            score = 850;
          } else if (
            strippedInput.length >= 5 &&
            !SHARED_CITY_STOPWORDS.has(strippedInput)
          ) {
            const wordsApi = nApi.split(' ');
            const wordsIn = strippedInput.split(' ');
            if (wordsIn.every((w) => wordsApi.includes(w))) {
              score = 740;
            } else if (
              strippedApi.length >= 5 &&
              !SHARED_CITY_STOPWORDS.has(strippedApi) &&
              wordsApi.every((w) => CLUB_AFFIX_TOKENS.has(w) || wordsIn.includes(w))
            ) {
              score = 710;
            }
          }
        }

        // Yerel lig kutusunu UEFA genel kutusuna göre hafif öne al
        if (score > 0 && box.countryCode !== 'UEFA') {
          score += 5;
        }

        if (score > bestScore) {
          bestScore = score;
          bestApiName = team.apiName;
        }
      });
    });

    if (bestScore >= 700) {
      return {
        apiName: bestApiName,
        matched: true,
        boxIds: matchedBoxesByTeam.get(bestApiName) || []
      };
    }

    return { apiName: cleanRaw, matched: false, boxIds: [] };
  };

  // İki Takım ve Lig İpucundan Tam Maç Kaydı Üretici
  const buildSmartMatchRow = (
    rawHome: string,
    rawAway: string,
    rawDate: string,
    rawTime: string,
    leagueHint: string
  ): ParsedAutoMatch => {
    const hRes = resolveTeamInPool(rawHome);
    const aRes = resolveTeamInPool(rawAway);

    let chosenCategory = '';
    const hintBox = matchCategoryFromHint(leagueHint);

    if (hintBox) {
      chosenCategory = hintBox.etmlCategory;
    } else {
      // İki takımın ortak bulunduğu yerel lig/kupa kutusuna bak (Önce Lig, sonra Kupa, en son UEFA)
      const nonUefaBoxes = effectivePoolBoxes.filter((b) => b.countryCode !== 'UEFA');
      const sharedDomestic = nonUefaBoxes.find(
        (b) => hRes.boxIds.includes(b.boxId) && aRes.boxIds.includes(b.boxId)
      );
      if (sharedDomestic) {
        chosenCategory = sharedDomestic.etmlCategory;
      } else if (
        hRes.boxIds.some((id) => id.startsWith('UEFA_')) &&
        aRes.boxIds.some((id) => id.startsWith('UEFA_'))
      ) {
        chosenCategory = 'UEFA ŞAMPİYONLAR LİGİ';
      } else if (hRes.boxIds.length > 0) {
        const firstBox = effectivePoolBoxes.find((b) => b.boxId === hRes.boxIds[0]);
        chosenCategory = firstBox?.etmlCategory || 'AVRUPA FUTBOLU';
      } else {
        chosenCategory = leagueHint ? leagueHint.toLocaleUpperCase('tr-TR') : 'TÜRKİYE SÜPER LİG';
      }
    }

    return {
      id: `auto-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      rawHome,
      rawAway,
      home_team: hRes.apiName,
      away_team: aRes.apiName,
      date: normalizeDateOutput(rawDate, defaultDate),
      time: normalizeTimeOutput(rawTime, defaultTime),
      category: chosenCategory,
      homeMatched: hRes.matched,
      awayMatched: aRes.matched
    };
  };

  // Listeye Tekrarsız ve Opsiyonel Kronolojik Sıralı Ekle
  const mergeIntoParsedMatches = (incoming: ParsedAutoMatch[]) => {
    setParsedMatches((prev) => {
      const combined = [...prev];
      const existingKeys = new Set(
        prev.map((m) => `${normKey(m.home_team)}__${normKey(m.away_team)}__${m.date}`)
      );

      incoming.forEach((item) => {
        if (!item.home_team || !item.away_team) return;
        if (normKey(item.home_team) === normKey(item.away_team)) return;
        const k = `${normKey(item.home_team)}__${normKey(item.away_team)}__${item.date}`;
        if (!existingKeys.has(k)) {
          existingKeys.add(k);
          combined.push(item);
        }
      });

      if (autoSortChronological) {
        combined.sort(
          (a, b) => parseTrDateSortable(a.date, a.time) - parseTrDateSortable(b.date, b.time)
        );
      }
      return combined;
    });
  };

  // Pano (Ctrl+V) Üzerinden Doğrudan Ekran Görüntüsü Yakalama
  const handlePasteClipboard = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const f = items[i].getAsFile();
        if (f) imageFiles.push(f);
      }
    }

    if (imageFiles.length > 0) {
      e.preventDefault();
      const processed = await Promise.all(imageFiles.map((f) => compressImageFileToBase64(f)));
      setPendingImages((prev) => [...prev, ...processed]);
      setStatusMessage(`📸 Panodan ${processed.length} ekran görüntüsü eklendi. "Görselleri Oku" butonuna basın.`);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;
    const processed = await Promise.all(files.map((f) => compressImageFileToBase64(f)));
    setPendingImages((prev) => [...prev, ...processed]);
    e.target.value = '';
  };

  // 1. MOTOR: ÜCRETSİZ GEMINI VISION İLE EKRAN GÖRÜNTÜLERİNDEN %99 İSABETLİ ÇIKARIM
  const analyzeScreenshotsWithGemini = async () => {
    const cleanKey = geminiApiKey.trim();
    if (!cleanKey) {
      setShowKeyBox(true);
      alert(
        'Lütfen önce ücretsiz Google AI Studio (Gemini) API anahtarınızı kutucuğa yapıştırın!\n\n(aistudio.google.com/apikey adresinden ücretsiz alabilirsiniz.)'
      );
      return;
    }
    if (pendingImages.length === 0) {
      alert('Lütfen önce ekran görüntüsü seçin veya Ctrl+V ile yapıştırın!');
      return;
    }

    if (typeof window !== 'undefined') {
      localStorage.setItem(GEMINI_KEY_STORAGE, cleanKey);
    }

    setIsAnalyzing(true);
    setStatusMessage(`🧠 ${pendingImages.length} ekran görüntüsü Gemini Vision ile taranıyor...`);

    try {
      const promptText = `Sen profesyonel bir futbol fikstür okuyucususun. Yüklenen ekran görüntülerindeki (FotMob, Mackolik, Sofascore vb.) TÜM futbol maçlarını sırasıyla çıkar.
Referans bugünün tarihi: ${defaultDate}.
Kurallar:
1. Sadece geçerli bir JSON dizisi döndür, başka hiçbir açıklama yazma.
2. Her eleman şu formatta olsun:
{"home": "Ev Sahibi Takım", "away": "Deplasman Takımı", "date": "GG.AA.YYYY", "time": "SS:DD", "league": "Görseldeki Lig veya Kupa Başlığı"}
3. Görselde tarih başlığı varsa ("5 Aralık", "Cumartesi", "05.12.2026", "Yarın" vb.) referans tarihe (${defaultDate}) göre GG.AA.YYYY formatına çevir. Hiç tarih görünmüyorsa "${defaultDate}" yaz.
4. Saati 24 saatlik formatta (Örn: "20:00", "22:45") yaz. Saat görünmüyorsa "${defaultTime}" yaz.
5. Aynı maçı tekrarlama.`;

      const callGeminiModel = async (modelId: string, imgs: PendingImageItem[]) => {
        const parts: any[] = [{ text: promptText }];
        imgs.forEach((im) => {
          parts.push({
            inlineData: {
              mimeType: im.mimeType,
              data: im.base64Data
            }
          });
        });

        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${encodeURIComponent(cleanKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts }],
              generationConfig: {
                temperature: 0.1,
                responseMimeType: 'application/json'
              }
            })
          }
        );

        const data = await res.json();
        if (!res.ok || data?.error) {
          throw new Error(data?.error?.message || `HTTP ${res.status}`);
        }
        const rawText =
          data?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || '').join('') || '[]';
        const cleanedJson = rawText
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/```\s*$/i, '')
          .trim();
        return JSON.parse(cleanedJson);
      };

      let activeVisionModel = 'gemini-3.0-flash';
   const resolveLatestFlashModel = async (): Promise<string> => {
     try {
       const mRes = await fetch(
         `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cleanKey)}`
       );
       const mData = await mRes.json();
       const candidates: string[] = (mData?.models || [])
         .filter(
           (m: any) =>
             Array.isArray(m?.supportedGenerationMethods) &&
             m.supportedGenerationMethods.includes('generateContent') &&
             typeof m?.name === 'string' &&
             m.name.includes('gemini') &&
             m.name.includes('flash') &&
             !m.name.includes('tts') &&
             !m.name.includes('image')
         )
         .map((m: any) => String(m.name).replace(/^models\//, ''));

       return (
         candidates.find((n) => n.startsWith('gemini-3')) ||
         candidates.find((n) => n.startsWith('gemini-2.5')) ||
         candidates[0] ||
         'gemini-3.0-flash'
       );
     } catch {
       return 'gemini-3.0-flash';
     }
   };

   const extractedRows: any[] = [];
   for (let i = 0; i < pendingImages.length; i += 3) {
     const chunk = pendingImages.slice(i, i + 3);
     let parsedChunk: any = [];
     try {
       parsedChunk = await callGeminiModel(activeVisionModel, chunk);
     } catch (firstErr: any) {
       const discovered = await resolveLatestFlashModel();
       if (discovered && discovered !== activeVisionModel) {
         activeVisionModel = discovered;
         parsedChunk = await callGeminiModel(activeVisionModel, chunk);
       } else {
         throw firstErr;
       }
     }
     const normalizedList = Array.isArray(parsedChunk)
       ? parsedChunk
       : Array.isArray(parsedChunk?.matches)
       ? parsedChunk.matches
       : [];
     if (normalizedList.length > 0) {
       extractedRows.push(...normalizedList);
     }
   }

      const mapped = extractedRows
        .filter((r) => r && r.home && r.away)
        .map((r) =>
          buildSmartMatchRow(
            String(r.home).trim(),
            String(r.away).trim(),
            String(r.date || ''),
            String(r.time || ''),
            String(r.league || '')
          )
        );

      mergeIntoParsedMatches(mapped);
      setPendingImages([]);
      setStatusMessage(
        `✅ ${mapped.length} maç ekran görüntülerinden başarıyla okundu ve API-Sports havuzuyla eşleştirildi!`
      );
    } catch (err: any) {
      alert('❌ Görsel okuma hatası: ' + (err?.message || 'Bilinmeyen hata'));
      setStatusMessage('❌ Okuma sırasında hata oluştu. API anahtarınızı veya görseli kontrol edin.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  // 2. MOTOR: FOTMOB METİN / FAVORİLER / LİNK ANINDA ÇÖZÜCÜ (SIFIR API ANAHTARI)
  const parseFotmobTextAndLinks = () => {
    const text = rawTextOrLinks.trim();
    if (!text) {
      alert('Lütfen önce FotMob maç linklerini veya kopyaladığınız fikstür metnini yapıştırın!');
      return;
    }

    const found: ParsedAutoMatch[] = [];

    // A) FotMob Maç URL'lerini Yakala (.../matches/ev-sahibi-vs-deplasman/...)
    const urlRegex = /fotmob\.com\/(?:[a-z]{2}\/)?matches\/([a-z0-9-]+)-vs-([a-z0-9-]+)/gi;
    let urlMatch: RegExpExecArray | null;
    while ((urlMatch = urlRegex.exec(text)) !== null) {
      const slugHome = urlMatch[1].replace(/-/g, ' ').trim();
      const slugAway = urlMatch[2].replace(/-/g, ' ').trim();
      found.push(buildSmartMatchRow(slugHome, slugAway, defaultDate, defaultTime, ''));
    }

    // B) Kopyalanmış Fikstür / Favoriler Metin Satırlarını Çözümle
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    let rollingDate = defaultDate;
    let rollingLeague = '';

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.includes('[fotmob.com/](https://fotmob.com/)')) continue;

      // Tarih satırı kontrolü
      const maybeDate = normalizeDateOutput(line, '__NONE__');
      if (maybeDate !== '__NONE__' && line.length <= 28 && !line.includes(' - ')) {
        rollingDate = maybeDate;
        continue;
      }

      // Lig başlığı kontrolü
      const maybeBox = matchCategoryFromHint(line);
      if (maybeBox && !/\b([01]?\d|2[0-3]):[0-5]\d\b/.test(line) && !/\s(-|vs|v)\s/i.test(line)) {
        rollingLeague = maybeBox.etmlCategory;
        continue;
      }

      // Format 1: FotMob 3 Satırlı Görünüm -> [Ev Sahibi] \n \n [Deplasman]
      const timeOnly = line.match(/^([01]?\d|2[0-3])[:.]([0-5]\d)$/);
      if (timeOnly && i > 0 && i + 1 < lines.length) {
        const prevLine = lines[i - 1];
        const nextLine = lines[i + 1];
        if (
          prevLine &&
          nextLine &&
          !/^([01]?\d|2[0-3])[:.][0-5]\d$/.test(prevLine) &&
          !/^([01]?\d|2[0-3])[:.][0-5]\d$/.test(nextLine) &&
          prevLine.length <= 40 &&
          nextLine.length <= 40
        ) {
          found.push(
            buildSmartMatchRow(
              prevLine,
              nextLine,
              rollingDate,
              `${timeOnly[1].padStart(2, '0')}:${timeOnly[2]}`,
              rollingLeague
            )
          );
          i += 1;
          continue;
        }
      }

      // Format 2: Tek Satır -> "20:00 Galatasaray - Fenerbahçe" veya "Galatasaray vs Fenerbahçe 20:00"
      const inlineTimeMatch = line.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/);
      const extractedTime = inlineTimeMatch
        ? `${inlineTimeMatch[1].padStart(2, '0')}:${inlineTimeMatch[2]}`
        : defaultTime;

      const cleanedLine = line
        .replace(/\b\d{1,2}[./-]\d{1,2}[./-]\d{4}\b/g, '')
        .replace(/\b([01]?\d|2[0-3])[:.][0-5]\d\b/g, '')
        .trim();

      const vsSplit = cleanedLine.split(/\s+(?:-|–|—|vs\.?|v\.?)\s+/i);
      if (vsSplit.length === 2 && vsSplit[0].trim().length >= 2 && vsSplit[1].trim().length >= 2) {
        found.push(
          buildSmartMatchRow(
            vsSplit[0].trim(),
            vsSplit[1].trim(),
            rollingDate,
            extractedTime,
            rollingLeague
          )
        );
      }
    }

    if (found.length === 0) {
      alert('Metin içinde geçerli maç formatı veya FotMob linki bulunamadı!');
      return;
    }

    mergeIntoParsedMatches(found);
    setRawTextOrLinks('');
    setStatusMessage(`✅ Metin/link üzerinden ${found.length} maç ayrıştırıldı ve havuzla eşleştirildi!`);
  };

  // 24'LÜ PAKETLERE (24 / 48 / 72 / 96...) BÖLME
  const packages24 = useMemo(() => {
    const chunks: ParsedAutoMatch[][] = [];
    for (let i = 0; i < parsedMatches.length; i += 24) {
      chunks.push(parsedMatches.slice(i, i + 24));
    }
    return chunks;
  }, [parsedMatches]);

  const toBulletinSlotObjects = (list: ParsedAutoMatch[]) =>
    list.map((m, idx) => ({
      fixture_id: `manuel-${Date.now()}-${idx}`,
      home_team: m.home_team,
      away_team: m.away_team,
      date: m.date,
      time: m.time,
      category: m.category,
      league_name: m.category
    }));

  const handlePushPackageToWeek = (pkg: ParsedAutoMatch[], targetWeek: number) => {
    const formatted = toBulletinSlotObjects(pkg);
    const padded24 = Array(24)
      .fill(null)
      .map((_, i) => formatted[i] || null);

    if (targetWeek === activeWeek) {
      onLoadPackageToBulletin(padded24);
      setStatusMessage(
        `🚀 ${pkg.length} maçlık paket sol taraftaki ${targetWeek}. Hafta Hedef Bültenine aktarıldı!`
      );
    } else {
      pendingWeekTransferRef.current = { targetWeek, payload: padded24 };
      onChangeBulletinWeek(targetWeek);
      setStatusMessage(
        `🚀 Aktif hafta ${targetWeek}. Hafta olarak değiştirildi ve ${pkg.length} maçlık paket sola yükleniyor...`
      );
    }
  };

  const sortCurrentMatchesChronologically = () => {
    setParsedMatches((prev) =>
      [...prev].sort(
        (a, b) => parseTrDateSortable(a.date, a.time) - parseTrDateSortable(b.date, b.time)
      )
    );
  };

  return (
    <div
      onPaste={handlePasteClipboard}
      className="flex flex-col gap-3.5 h-full overflow-y-auto pr-1 custom-scrollbar"
    >
      {/* ÜST BAŞLIK + GEMINI ANAHTAR AYARI */}
      <div className="bg-slate-950/90 border border-emerald-500/40 rounded-xl p-3 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-lg">🤖</span>
            <div>
              <h3 className="text-xs sm:text-sm font-black text-emerald-300 uppercase tracking-wider">
                OTO-BÜLTEN MOTORU (GEMINI VISION + FOTMOB 24/48/72/96)
              </h3>
              <p className="text-[10px] text-slate-400">
                Ekran görüntüsünü <strong>Ctrl + V</strong> ile yapıştırın veya FotMob favori metnini bırakın; API-Sports isimleriyle 24&apos;lü paketlensin.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowKeyBox((p) => !p)}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase border cursor-pointer ${
              geminiApiKey
                ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/50'
                : 'bg-amber-500 text-slate-950 border-amber-300 animate-pulse'
            }`}
          >
            {geminiApiKey ? '🔑 AI ANAHTARI HAZIR ⚙️' : '🔑 ÜCRETSİZ AI ANAHTARI GİR'}
          </button>
        </div>

        {showKeyBox && (
          <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-700 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="password"
              value={geminiApiKey}
              onChange={(e) => {
                setGeminiApiKey(e.target.value);
                if (typeof window !== 'undefined') {
                  localStorage.setItem(GEMINI_KEY_STORAGE, e.target.value.trim());
                }
              }}
              placeholder="Google AI Studio Ücretsiz API Anahtarı (AIzaSy...)"
              className="flex-1 bg-slate-950 border border-slate-700 text-amber-300 text-xs px-3 py-1.5 rounded-lg outline-none font-mono"
            />
            <button
              type="button"
              onClick={() => setShowKeyBox(false)}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black uppercase cursor-pointer"
            >
              KAYDET & GİZLE
            </button>
          </div>
        )}
      </div>

      {/* İKİLİ GİRİŞ ALANI: SOL EKRAN GÖRÜNTÜSÜ | SAĞ FOTMOB METİN/LİNK */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {/* KUTU 1: EKRAN GÖRÜNTÜSÜ YÜKLE / YAPIŞTIR */}
        <div className="bg-slate-950/85 border border-indigo-500/45 rounded-xl p-3 flex flex-col justify-between gap-2.5">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-black text-indigo-300 uppercase tracking-wider">
                📸 1. EKRAN GÖRÜNTÜSÜ (CTRL+V VEYA ÇOKLU SEÇ)
              </span>
              <span className="text-[9.5px] font-bold text-slate-400">
                {pendingImages.length} Görsel Hazır
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleFileChange}
              className="hidden"
            />

            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-indigo-500/40 hover:border-amber-400 rounded-xl p-3 text-center cursor-pointer bg-slate-900/60 transition-colors"
            >
              <div className="text-xl mb-1">🖼️</div>
              <div className="text-[11px] font-black text-slate-200">
                Fotoğrafları Seçmek İçin Tıklayın veya Sayfada <span className="text-amber-300">Ctrl + V</span> Yapın
              </div>
              <div className="text-[9.5px] text-slate-400 mt-0.5">
                24 / 48 / 72 / 96 maç için birden fazla ekran görüntüsü yükleyebilirsiniz
              </div>
            </div>

            {pendingImages.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2 max-h-24 overflow-y-auto p-1">
                {pendingImages.map((im) => (
                  <div
                    key={im.id}
                    className="relative w-14 h-14 rounded-lg overflow-hidden border border-indigo-400/60 group"
                  >
                    <img src={im.previewUrl} alt={im.name} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setPendingImages((prev) => prev.filter((x) => x.id !== im.id))
                      }
                      className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-rose-600 text-white text-[9px] font-black flex items-center justify-center cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              disabled={isAnalyzing || pendingImages.length === 0}
              onClick={async () => {
                if (pendingImages.length === 0) return;
                setIsAnalyzing(true);
                setStatusMessage(`🔍 ${pendingImages.length} ekran görüntüsü anahtarsız yerel OCR ile okunuyor...`);
                try {
                  let fullOcrText = '';
                  for (let idx = 0; idx < pendingImages.length; idx++) {
                    setStatusMessage(`🔍 Görsel ${idx + 1}/${pendingImages.length} taranıyor (Anahtarsız)...`);
                    const result = await Tesseract.recognize(
                      pendingImages[idx].previewUrl,
                      'tur+eng'
                    );
                    fullOcrText += '\n' + (result?.data?.text || '');
                  }

                  // FotMob ekran görüntüsündeki satırları temizle ve akıllı metin çözücüden geçir
                  const rawLines = fullOcrText
                    .split(/\r?\n/)
                    .map((l) =>
                      l
                        .replace(/[|•©®™☆⭐🔔📺]/g, ' ')
                        .replace(/\s+/g, ' ')
                        .trim()
                    )
                    .filter((l) => l.length >= 2);

                  const extracted: ParsedAutoMatch[] = [];
                  let rollingDate = defaultDate;
                  let rollingLeague = '';

                  for (let i = 0; i < rawLines.length; i++) {
                    const line = rawLines[i];

                    const maybeDate = normalizeDateOutput(line, '__NONE__');
                    if (maybeDate !== '__NONE__' && line.length <= 28 && !line.includes(' - ')) {
                      rollingDate = maybeDate;
                      continue;
                    }

                    const maybeBox = matchCategoryFromHint(line);
                    if (
                      maybeBox &&
                      !/\b([01]?\d|2[0-3])[:.][0-5]\d\b/.test(line)
                    ) {
                      rollingLeague = maybeBox.etmlCategory;
                      continue;
                    }

                    // FotMob satır içi saat formatı: "Galatasaray 20:00 Fenerbahçe" veya "20:00 Galatasaray - Fenerbahçe"
                    const midTime = line.match(/^(.+?)\s+([01]?\d|2[0-3])[:.]([0-5]\d)\s+(.+)$/);
                    if (midTime) {
                      const leftTeam = midTime[1].replace(/^[^a-zA-Z0-9ÇĞİÖŞÜçğıöşü]+/, '').trim();
                      const rightTeam = midTime[4].replace(/[^a-zA-Z0-9ÇĞİÖŞÜçğıöşü]+$/, '').trim();
                      if (leftTeam.length >= 2 && rightTeam.length >= 2) {
                        extracted.push(
                          buildSmartMatchRow(
                            leftTeam,
                            rightTeam,
                            rollingDate,
                            `${midTime[2].padStart(2, '0')}:${midTime[3]}`,
                            rollingLeague
                          )
                        );
                        continue;
                      }
                    }

                    // FotMob 3 satırlı format: Ev Sahibi \n 20:00 \n Deplasman
                    const timeOnly = line.match(/^([01]?\d|2[0-3])[:.]([0-5]\d)$/);
                    if (timeOnly && i > 0 && i + 1 < rawLines.length) {
                      extracted.push(
                        buildSmartMatchRow(
                          rawLines[i - 1],
                          rawLines[i + 1],
                          rollingDate,
                          `${timeOnly[1].padStart(2, '0')}:${timeOnly[2]}`,
                          rollingLeague
                        )
                      );
                      i += 1;
                      continue;
                    }

                    // Tire veya vs ile ayrılmış satır
                    const inlineTime = line.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/);
                    const tVal = inlineTime
                      ? `${inlineTime[1].padStart(2, '0')}:${inlineTime[2]}`
                      : defaultTime;
                    const cleanL = line.replace(/\b([01]?\d|2[0-3])[:.][0-5]\d\b/g, '').trim();
                    const splitVs = cleanL.split(/\s+(?:-|–|—|vs\.?)\s+/i);
                    if (splitVs.length === 2 && splitVs[0].length >= 2 && splitVs[1].length >= 2) {
                      extracted.push(
                        buildSmartMatchRow(
                          splitVs[0].trim(),
                          splitVs[1].trim(),
                          rollingDate,
                          tVal,
                          rollingLeague
                        )
                      );
                    }
                  }

                  if (extracted.length === 0) {
                    alert(
                      '⚠️ Görselden maç satırı seçilemedi. Ekran görüntüsünü sadece maç listesi görünecek şekilde kırpıp tekrar deneyin.'
                    );
                    setStatusMessage('⚠️ Görselde net saat/takım satırı bulunamadı.');
                  } else {
                    mergeIntoParsedMatches(extracted);
                    setPendingImages([]);
                    setStatusMessage(
                      `✅ Anahtarsız OCR ile ${extracted.length} maç okundu ve 42 liglik API havuzuyla eşleştirildi!`
                    );
                  }
                } catch (err: any) {
                  alert('❌ Yerel görsel okuma hatası: ' + (err?.message || 'Bilinmeyen hata'));
                } finally {
                  setIsAnalyzing(false);
                }
              }}
              className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-40 text-white text-[11px] font-black uppercase tracking-wider cursor-pointer shadow-lg"
            >
              {isAnalyzing
                ? '⏳ GÖRSEL TARANIYOR...'
                : `📸 ANAHTARSIZ DİREKT OKU (${pendingImages.length})`}
            </button>

            {geminiApiKey && (
              <button
                type="button"
                disabled={isAnalyzing || pendingImages.length === 0}
                onClick={analyzeScreenshotsWithGemini}
                className="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white text-[10.5px] font-black uppercase tracking-wider cursor-pointer"
                title="AI Anahtarı tanımlıysa alternatif okuma"
              >
                🧠 AI İLE OKU
              </button>
            )}
          </div>
        </div>

        {/* KUTU 2: FOTMOB METİN VEYA MAÇ LİNKİ YAPIŞTIR */}
        <div className="bg-slate-950/85 border border-cyan-500/45 rounded-xl p-3 flex flex-col justify-between gap-2.5">
          <div className="flex flex-col gap-1.5 flex-1">
            <span className="text-[11px] font-black text-cyan-300 uppercase tracking-wider">
              🔗 2. FOTMOB FAVORİ METNİ VEYA LİNK YAPIŞTIR (ANAHTARSIZ)
            </span>
            <textarea
              value={rawTextOrLinks}
              onChange={(e) => setRawTextOrLinks(e.target.value)}
              rows={4}
              placeholder={`FotMob Favoriler sayfasından kopyaladığınız metni, maç linklerini veya:\n20:00 Galatasaray - Eyüpspor\n22:45 Arsenal vs Chelsea\nşeklindeki listeyi buraya yapıştırın...`}
              className="w-full flex-1 bg-slate-900 border border-slate-700 focus:border-cyan-400 rounded-xl p-2.5 text-xs text-slate-200 placeholder:text-slate-500 outline-none resize-none font-mono"
            />
          </div>

          <button
            type="button"
            disabled={!rawTextOrLinks.trim()}
            onClick={parseFotmobTextAndLinks}
            className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white text-xs font-black uppercase tracking-wider cursor-pointer shadow-lg"
          >
            ⚡ METİN & LİNKLERİ ANINDA ÇÖZÜMLE
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="px-3 py-2 rounded-xl bg-slate-950 border border-amber-500/40 text-xs font-bold text-amber-300">
          {statusMessage}
        </div>
      )}

      {/* 24 / 48 / 72 / 96 PAKET AKTARIM ÇUBUĞU VE ÖNİZLEME LİSTESİ */}
      {parsedMatches.length > 0 && (
        <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-xs font-black">
                TOPLAM {parsedMatches.length} MAÇ HAZIR ({packages24.length} PAKET)
              </span>
              <label className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSortChronological}
                  onChange={(e) => setAutoSortChronological(e.target.checked)}
                  className="accent-amber-500"
                />
                Otomatik Kronolojik Sırala
              </label>
              <button
                type="button"
                onClick={sortCurrentMatchesChronologically}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[10px] font-black uppercase border border-slate-700 cursor-pointer"
              >
                🕒 TARİH & SAATE GÖRE DİZ
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (window.confirm('Okunan tüm taslak maç listesi temizlensin mi?')) {
                  setParsedMatches([]);
                  setStatusMessage('');
                }
              }}
              className="px-2.5 py-1 rounded-lg bg-rose-950/80 hover:bg-rose-700 text-rose-300 hover:text-white text-[10px] font-black uppercase border border-rose-500/40 cursor-pointer"
            >
              🗑️ LİSTEYİ TEMİZLE
            </button>
          </div>

          {/* 24'LÜ BÜLTEN PAKET BUTONLARI (53, 54, 55, 56. HAFTALAR) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {packages24.map((pkg, pIdx) => {
              const targetWk = activeWeek + pIdx;
              const startNo = pIdx * 24 + 1;
              const endNo = pIdx * 24 + pkg.length;

              return (
                <div
                  key={`pkg-${pIdx}`}
                  className="p-2.5 rounded-xl bg-slate-900 border border-indigo-500/40 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between text-xs font-black">
                    <span className="text-amber-300">
                      📦 {pIdx + 1}. PAKET ({startNo}–{endNo}. Maçlar • {pkg.length}/24)
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-950 text-indigo-300 border border-indigo-500/40">
                      Hedef: {targetWk}. HAFTA
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => handlePushPackageToWeek(pkg, targetWk)}
                      className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black uppercase tracking-wider cursor-pointer"
                    >
                      ⬅️ {targetWk}. HAFTA BÜLTENİNE YÜKLE
                    </button>

                    {pIdx === 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          onAppendToEmptySlots(toBulletinSlotObjects(pkg));
                          setStatusMessage(
                            `➕ Maçlar sol taraftaki ${activeWeek}. Hafta bülteninin sadece BOŞ kontenjanlarına eklendi!`
                          );
                        }}
                        className="py-1.5 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider cursor-pointer"
                        title="Soldaki mevcut maçları silmeden sadece boş kalan yerlere doldurur"
                      >
                        ➕ BOŞ SLOTLARA DOLDUR
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* OKUNAN MAÇLARI DÜZENLENEBİLİR LİSTEDE GÖSTER */}
          <div className="flex flex-col gap-1.5 max-h-[340px] overflow-y-auto pr-1 custom-scrollbar">
            {parsedMatches.map((m, idx) => {
              const pkgNum = Math.floor(idx / 24) + 1;
              const slotInPkg = (idx % 24) + 1;
              const bothMatched = m.homeMatched && m.awayMatched;

              return (
                <div
                  key={m.id}
                  className={`p-2 rounded-lg border flex flex-wrap sm:flex-nowrap items-center gap-1.5 ${
                    bothMatched
                      ? 'bg-slate-900/90 border-emerald-500/35'
                      : 'bg-amber-950/25 border-amber-500/60'
                  }`}
                >
                  <span
                    className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-[9.5px] font-black text-slate-300 shrink-0"
                    title={`${pkgNum}. Paket - ${slotInPkg}. Maç`}
                  >
                    P{pkgNum}#{slotInPkg}
                  </span>

                  <span
                    title={
                      bothMatched
                        ? 'Her iki takım da 42 liglik API-Sports havuzuyla tam eşleşti'
                        : `Ham okuma: ${m.rawHome} - ${m.rawAway} (Kontrol edin)`
                    }
                    className={`text-[10px] font-black px-1.5 py-0.5 rounded shrink-0 ${
                      bothMatched
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-amber-500/25 text-amber-300'
                    }`}
                  >
                    {bothMatched ? 'API ✓' : 'KONTROL !'}
                  </span>

                  <input
                    type="text"
                    value={m.home_team}
                    onChange={(e) => {
                      const val = e.target.value;
                      setParsedMatches((prev) =>
                        prev.map((x) => (x.id === m.id ? { ...x, home_team: val } : x))
                      );
                    }}
                    className="w-28 sm:w-32 bg-slate-950 border border-slate-700 text-white text-[11px] font-mono font-bold px-2 py-1 rounded outline-none"
                  />

                  <span className="text-slate-500 font-black text-xs">-</span>

                  <input
                    type="text"
                    value={m.away_team}
                    onChange={(e) => {
                      const val = e.target.value;
                      setParsedMatches((prev) =>
                        prev.map((x) => (x.id === m.id ? { ...x, away_team: val } : x))
                      );
                    }}
                    className="w-28 sm:w-32 bg-slate-950 border border-slate-700 text-white text-[11px] font-mono font-bold px-2 py-1 rounded outline-none"
                  />

                  <input
                    type="text"
                    value={m.date}
                    onChange={(e) => {
                      const val = e.target.value;
                      setParsedMatches((prev) =>
                        prev.map((x) => (x.id === m.id ? { ...x, date: val } : x))
                      );
                    }}
                    className="w-[82px] bg-slate-950 border border-cyan-500/40 text-cyan-300 text-[10px] font-bold px-1.5 py-1 rounded outline-none text-center"
                  />

                  <input
                    type="time"
                    value={m.time}
                    onChange={(e) => {
                      const val = e.target.value;
                      setParsedMatches((prev) =>
                        prev.map((x) => (x.id === m.id ? { ...x, time: val } : x))
                      );
                    }}
                    className="w-[68px] bg-slate-950 border border-amber-500/40 text-amber-300 text-[10px] font-bold px-1 py-0.5 rounded outline-none"
                  />

                  <select
                    value={m.category}
                    onChange={(e) => {
                      const val = e.target.value;
                      setParsedMatches((prev) =>
                        prev.map((x) => (x.id === m.id ? { ...x, category: val } : x))
                      );
                    }}
                    className="flex-1 min-w-[125px] bg-slate-950 border border-emerald-500/40 text-emerald-300 text-[9.5px] font-bold px-1.5 py-1 rounded outline-none"
                  >
                    {!allCategoryOptions.includes(m.category) && (
                      <option value={m.category}>{m.category}</option>
                    )}
                    {allCategoryOptions.map((cat) => (
                      <option key={`${m.id}-${cat}`} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      setParsedMatches((prev) => prev.filter((x) => x.id !== m.id))
                    }
                    className="w-6 h-6 rounded bg-rose-950 hover:bg-rose-600 text-rose-300 hover:text-white text-[10px] font-black flex items-center justify-center shrink-0 cursor-pointer"
                    title="Satırı Sil"
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}