'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getUniqueMatchId } from '@/utils/themeEngine';

export interface ReactionBulletinMatch {
  id: number;
  week_num: number;
  category: string;
  date: string;
  time: string;
  homeTeam: string;
  awayTeam: string;
}

interface OnderReactionStudioProps {
  session: any;
  bulletinMatches: ReactionBulletinMatch[];
  predictionsMap: Record<string, string>;
  liveMap: Record<string, any>;
  ui: any;
  isLight: boolean;
}

type ReactionMood = 'SNICKER_DOG' | 'SHOCK_TURTLE';

interface ActiveReactionPopup {
  mood: ReactionMood;
  badge: string;
  headline: string;
  subline: string;
  matchLabel: string;
}

const DOG_JOKES: Array<{ badge: string; headline: string; subline: string }> = [
  {
    badge: '90+4 • RAKİBİN SKORU PATLADI',
    headline: 'Çaktırma, güzelim puanlar uçtu!',
    subline: 'Rakip tam puanları kasaya koyuyordu ki uzatmada gol geldi...'
  },
  {
    badge: 'SON DAKİKA İSABETİ',
    headline: 'Puanlar kasaya, çaylar benden!',
    subline: '90 artıda tam isabeti yakaladık, keyifler yerinde.'
  },
  {
    badge: 'DÜELLO ARENASI',
    headline: 'VAR odası bile kurtaramaz!',
    subline: 'Bu saatten sonra o skor bir daha geri dönmez.'
  }
];

const TURTLE_JOKES: Array<{ badge: string; headline: string; subline: string }> = [
  {
    badge: '90+5 • SON SANİYE ŞOKU !!',
    headline: 'Gitti güzelim +12 puan...',
    subline: '89 dakika elimizde tuttuğumuz maç uzatmada yandı!'
  },
  {
    badge: 'UZATMA DRAMI !!',
    headline: 'Hakem bitirsene artık maçı!',
    subline: 'Tam isabet cepteydi, son saniye golüyle ekrana baka kaldık.'
  },
  {
    badge: 'Kaderin Cilvesi !!',
    headline: 'Yok artık, bu dakikada gol mü yenir?!',
    subline: 'Bütün hesaplar tek golle altüst oldu.'
  }
];

const STORAGE_DOG_IMG = 'etml_onder_priv_dog_img_v1';
const STORAGE_TURTLE_IMG = 'etml_onder_priv_turtle_img_v1';

function normOnderCheck(raw?: string | null): string {
  return String(raw || '')
    .toLocaleUpperCase('tr-TR')
    .replace(/İ/g, 'I')
    .replace(/Ö/g, 'O')
    .replace(/Ü/g, 'U')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ç/g, 'C')
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Yatay YouTube Shorts ekran görüntüsü seçilirse ortadaki dikey kareyi otomatik kırpıp küçültür
function processPickedImageFile(file: File, autoCropShorts: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const W = img.naturalWidth || img.width;
        const H = img.naturalHeight || img.height;

        let sx = 0;
        let sy = 0;
        let sw = W;
        let sh = H;

        // 16:9 masaüstü ekran görüntüsü ise YouTube Shorts orta dikey çerçevesini kes
        if (autoCropShorts && W > H * 1.35) {
          sx = Math.round(W * 0.398);
          sy = Math.round(H * 0.132);
          sw = Math.round(W * 0.258);
          sh = Math.round(H * 0.795);
        }

        const maxOutH = 560;
        const scale = sh > maxOutH ? maxOutH / sh : 1;
        const outW = Math.max(1, Math.round(sw * scale));
        const outH = Math.max(1, Math.round(sh * scale));

        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas oluşturulamadı'));
          return;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => reject(new Error('Görsel okunamadı'));
      img.src = String(reader.result || '');
    };
    reader.onerror = () => reject(new Error('Dosya okunamadı'));
    reader.readAsDataURL(file);
  });
}

function playComicReactionTone(mood: ReactionMood) {
  try {
    const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const t0 = ctx.currentTime;

    if (mood === 'SNICKER_DOG') {
      // Kıs kıs gülme efekti (hızlı neşeli staccato notalar)
      [587.33, 659.25, 783.99, 880, 1046.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t0 + idx * 0.085);
        gain.gain.setValueAtTime(0.14, t0 + idx * 0.085);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + idx * 0.085 + 0.075);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0 + idx * 0.085);
        osc.stop(t0 + idx * 0.085 + 0.08);
      });
    } else {
      // Son dakika şok efekti ("wah-wah-waaah" düşen trombon tonu)
      [440, 415.3, 392, 349.23].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        const start = t0 + idx * 0.18;
        const dur = idx === 3 ? 0.45 : 0.15;
        osc.frequency.setValueAtTime(freq, start);
        if (idx === 3) {
          osc.frequency.linearRampToValueAtTime(293.66, start + dur);
        }
        gain.gain.setValueAtTime(0.11, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
    }
  } catch {}
}

export default function OnderReactionStudio({
  session,
  bulletinMatches,
  predictionsMap,
  liveMap,
  ui,
  isLight
}: OnderReactionStudioProps) {
  // SIKI GÜVENLİK KİLİDİ: Yalnızca Önder Aslan (262728) oturumunda çalışır, diğer herkeste tamamen kapalıdır
  const isStrictlyOnder = useMemo(() => {
    if (!session || session.role !== 'player') return false;
    const uid = String(session.userId || '').trim();
    const nm = normOnderCheck(session.name);
    return uid === '262728' || nm.includes('ONDER ASLAN');
  }, [session]);

  const [isPanelOpen, setIsPanelOpen] = useState<boolean>(false);
  const [dogImgSrc, setDogImgSrc] = useState<string>('/reactions/kopek.jpg');
  const [turtleImgSrc, setTurtleImgSrc] = useState<string>('/reactions/kaplumbaga.jpg');
  const [dogImgMissing, setDogImgMissing] = useState<boolean>(false);
  const [turtleImgMissing, setTurtleImgMissing] = useState<boolean>(false);

  const [autoCropShorts, setAutoCropShorts] = useState<boolean>(true);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [autoLateGoalWatch, setAutoLateGoalWatch] = useState<boolean>(true);
  const [dogJokeIdx, setDogJokeIdx] = useState<number>(0);
  const [turtleJokeIdx, setTurtleJokeIdx] = useState<number>(0);
  const [customText, setCustomText] = useState<string>('');

  const [activePopup, setActivePopup] = useState<ActiveReactionPopup | null>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevScoresWatchRef = useRef<Record<string, string>>({});
  const watchSeededRef = useRef<boolean>(false);

  useEffect(() => {
    if (!isStrictlyOnder) return;
    try {
      const savedDog = localStorage.getItem(STORAGE_DOG_IMG);
      if (savedDog) {
        setDogImgSrc(savedDog);
        setDogImgMissing(false);
      }
      const savedTurtle = localStorage.getItem(STORAGE_TURTLE_IMG);
      if (savedTurtle) {
        setTurtleImgSrc(savedTurtle);
        setTurtleImgMissing(false);
      }
    } catch {}
  }, [isStrictlyOnder]);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
    };
  }, []);

  const triggerLocalPreview = (
    mood: ReactionMood,
    overrideMatchLabel?: string
  ) => {
    if (!isStrictlyOnder) return;
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);

    const preset =
      mood === 'SNICKER_DOG'
        ? DOG_JOKES[dogJokeIdx % DOG_JOKES.length]
        : TURTLE_JOKES[turtleJokeIdx % TURTLE_JOKES.length];

    const trimmedCustom = customText.trim();

    setActivePopup({
      mood,
      badge: preset.badge,
      headline: trimmedCustom || preset.headline,
      subline: preset.subline,
      matchLabel: overrideMatchLabel || 'Önizleme Testi • Sadece Senin Ekranında'
    });

    if (soundOn) {
      playComicReactionTone(mood);
    }

    dismissTimerRef.current = setTimeout(() => {
      setActivePopup(null);
    }, 6500);
  };

  // Canlı maçlarda 80'+ son dakika golü olduğunda YALNIZCA Önder Aslan ekranında otomatik tetikleme
  useEffect(() => {
    if (!isStrictlyOnder || !autoLateGoalWatch || bulletinMatches.length === 0) return;
    const myUid = String(session?.userId || '262728').trim();

    bulletinMatches.forEach((m) => {
      const uidStr = String(getUniqueMatchId(m.week_num, m.id));
      const lv = liveMap[uidStr];
      if (!lv) return;

      const h = String(lv.home_score ?? '-');
      const a = String(lv.away_score ?? '-');
      if (!/^\d+$/.test(h) || !/^\d+$/.test(a)) return;

      const curScore = `${h}-${a}`;
      const prevScore = prevScoresWatchRef.current[uidStr];
      prevScoresWatchRef.current[uidStr] = curScore;

      if (!watchSeededRef.current || !prevScore || prevScore === curScore) return;

      const rawEl =
        typeof lv.elapsed === 'object' && lv.elapsed !== null
          ? lv.elapsed.elapsed
          : lv.elapsed;
      const elapsedMin = parseInt(String(rawEl ?? '0'), 10) || 0;
      if (elapsedMin < 80) return;

      const myPred = String(predictionsMap[`${myUid}-${m.week_num}-${m.id}`] || '').trim();
      if (!myPred || !myPred.includes('-')) return;

      const matchTitle = `${m.homeTeam} ${curScore} ${m.awayTeam} (${elapsedMin}')`;

      if (prevScore === myPred && curScore !== myPred) {
        // 80'+ dakikada kendi tam isabetimiz bozuldu -> Şok Kaplumbağa !!
        triggerLocalPreview('SHOCK_TURTLE', matchTitle);
      } else if (prevScore !== myPred && curScore === myPred) {
        // 80'+ dakikada son dakika golüyle tam isabet yakaladık -> Kıs Kıs Gülen Köpek
        triggerLocalPreview('SNICKER_DOG', matchTitle);
      }
    });

    watchSeededRef.current = true;
  }, [isStrictlyOnder, autoLateGoalWatch, liveMap, bulletinMatches, predictionsMap]);

  if (!isStrictlyOnder) return null;

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: ReactionMood
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await processPickedImageFile(file, autoCropShorts);
      if (target === 'SNICKER_DOG') {
        setDogImgSrc(dataUrl);
        setDogImgMissing(false);
        localStorage.setItem(STORAGE_DOG_IMG, dataUrl);
      } else {
        setTurtleImgSrc(dataUrl);
        setTurtleImgMissing(false);
        localStorage.setItem(STORAGE_TURTLE_IMG, dataUrl);
      }
    } catch {}
  };

  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
            @keyframes etmlComicPop {
              0% { opacity: 0; transform: scale(0.72) translateY(24px); }
              60% { opacity: 1; transform: scale(1.04) translateY(-4px); }
              100% { opacity: 1; transform: scale(1) translateY(0); }
            }
            @keyframes etmlShockShake {
              0%, 100% { transform: rotate(0deg); }
              20% { transform: rotate(-2.5deg) scale(1.03); }
              40% { transform: rotate(2.5deg) scale(1.03); }
              60% { transform: rotate(-1.8deg); }
              80% { transform: rotate(1.8deg); }
            }
            @keyframes etmlBangPulse {
              0%, 100% { transform: scale(1) rotate(8deg); }
              50% { transform: scale(1.22) rotate(13deg); }
            }
            .etml-reaction-card-pop {
              animation: etmlComicPop 0.36s cubic-bezier(0.22, 1, 0.36, 1) forwards;
            }
            .etml-turtle-shake {
              animation: etmlShockShake 0.55s ease-in-out 2;
            }
            .etml-comic-bang {
              animation: etmlBangPulse 0.7s ease-in-out infinite;
            }
          `
        }}
      />

      {/* SADECE ÖNDER ASLAN'DA GÖRÜNEN GİZLİ TEST & KONTROL ÇUBUĞU */}
      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => setIsPanelOpen((p) => !p)}
          className={`relative w-full h-[28px] sm:h-[30px] px-7 rounded-lg border border-amber-400/55 ${
            isLight ? 'bg-amber-50 text-slate-900' : 'bg-amber-500/12 text-amber-200'
          } flex items-center justify-center text-center cursor-pointer select-none transition-colors`}
        >
          <div className="inline-flex items-center justify-center gap-1.5 truncate">
            <span className="text-xs leading-none">🎭</span>
            <span className="text-[10px] sm:text-[10.5px] font-black tracking-tight truncate">
              ESPRİ &amp; SON DAKİKA TEPKİ STÜDYOSU (🔒 SADECE ÖNDER ASLAN)
            </span>
          </div>
          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold leading-none opacity-80">
            {isPanelOpen ? '▲' : '▼'}
          </span>
        </button>

        {isPanelOpen && (
          <div
            className={`rounded-2xl border border-amber-400/50 ${ui.cardBg} p-3 sm:p-3.5 flex flex-col gap-3 text-xs shadow-md`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/50 text-[#26d07c] text-[10px] font-black">
                🔒 İzole Test Modu • Hiçbir Rakibe Gitmez
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSoundOn((s) => !s)}
                  className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-extrabold cursor-pointer ${
                    soundOn ? 'bg-[#00985f] text-white border-[#00985f]' : ui.pillIdle
                  }`}
                >
                  {soundOn ? '🔊 Efekt Sesi Açık' : '🔇 Efekt Sesi Kapalı'}
                </button>

                <button
                  type="button"
                  onClick={() => setAutoLateGoalWatch((w) => !w)}
                  className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-extrabold cursor-pointer ${
                    autoLateGoalWatch
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : ui.pillIdle
                  }`}
                >
                  {autoLateGoalWatch ? '⚡ 80’+ Canlı Oto-Tetik: Açık' : '⚡ 80’+ Oto-Tetik: Kapalı'}
                </button>
              </div>
            </div>

            {/* İKİ ANA TEST KARTI: KIS KIS GÜLEN KÖPEK & ŞOK KAPLUMBAĞA */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* 1. KÖPEK KARTI */}
              <div className={`rounded-xl border ${ui.divider} ${ui.subBg} p-2.5 flex flex-col gap-2`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-xs">🤭 Kıs Kıs Gülen Köpek</span>
                  <label className="px-2 py-0.5 rounded-md bg-black/25 hover:bg-black/40 text-[10px] font-bold cursor-pointer">
                    📷 Görsel Seç
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleUploadImage(e, 'SNICKER_DOG')}
                      className="hidden"
                    />
                  </label>
                </div>

                <select
                  value={dogJokeIdx}
                  onChange={(e) => setDogJokeIdx(Number(e.target.value))}
                  className={`w-full px-2 py-1.5 rounded-lg border ${ui.divider} ${ui.cardBg} text-[11px] font-bold outline-none`}
                >
                  {DOG_JOKES.map((j, idx) => (
                    <option key={idx} value={idx} className="bg-slate-900 text-white">
                      {j.headline}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => triggerLocalPreview('SNICKER_DOG')}
                  className="w-full py-2 rounded-xl bg-[#00985f] hover:bg-[#00b06f] text-white font-black text-xs cursor-pointer shadow-xs active:scale-98 transition-transform"
                >
                  ▶ Ekranda Göster (Köpek)
                </button>
              </div>

              {/* 2. KAPLUMBAĞA KARTI */}
              <div className={`rounded-xl border ${ui.divider} ${ui.subBg} p-2.5 flex flex-col gap-2`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-xs">🐢 Son Dakika Şok Kaplumbağa</span>
                  <label className="px-2 py-0.5 rounded-md bg-black/25 hover:bg-black/40 text-[10px] font-bold cursor-pointer">
                    📷 Görsel Seç
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleUploadImage(e, 'SHOCK_TURTLE')}
                      className="hidden"
                    />
                  </label>
                </div>

                <select
                  value={turtleJokeIdx}
                  onChange={(e) => setTurtleJokeIdx(Number(e.target.value))}
                  className={`w-full px-2 py-1.5 rounded-lg border ${ui.divider} ${ui.cardBg} text-[11px] font-bold outline-none`}
                >
                  {TURTLE_JOKES.map((j, idx) => (
                    <option key={idx} value={idx} className="bg-slate-900 text-white">
                      {j.headline}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => triggerLocalPreview('SHOCK_TURTLE')}
                  className="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs cursor-pointer shadow-xs active:scale-98 transition-transform"
                >
                  ▶ Ekranda Göster (Kaplumbağa !!)
                </button>
              </div>
            </div>

            {/* ÖZEL ESPRİ METNİ & YOUTUBE SHORTS OTOMATİK KIRPMA ANAHTARI */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <input
                type="text"
                value={customText}
                onChange={(e) => setCustomText(e.target.value)}
                placeholder="İstersen özel espri başlığı yazıp test et (boşsa hazır başlık çıkar)..."
                className={`flex-1 min-w-[210px] px-3 py-1.5 rounded-xl border ${ui.divider} ${ui.inputBg} text-[11px] font-semibold outline-none`}
              />

              <label className="inline-flex items-center gap-1.5 text-[10.5px] font-bold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoCropShorts}
                  onChange={(e) => setAutoCropShorts(e.target.checked)}
                  className="accent-[#00985f]"
                />
                <span>Ekran görüntüsünde Shorts ortasını otomatik kırp</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* EKRANDA PATLAYAN ÇİZGİ ROMAN TEPKİ KARTI (YALNIZCA ÖNDER ASLAN GÖRÜR) */}
      {activePopup && (
        <div
          onClick={() => setActivePopup(null)}
          className="fixed inset-0 z-[340] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 select-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`etml-reaction-card-pop relative w-full max-w-[330px] rounded-3xl border-2 ${
              activePopup.mood === 'SNICKER_DOG'
                ? 'border-[#26d07c] bg-[#10161f] shadow-[0_20px_60px_rgba(0,152,95,0.55)]'
                : 'border-rose-500 bg-[#181118] shadow-[0_20px_60px_rgba(225,29,72,0.55)]'
            } text-white overflow-hidden`}
          >
            {/* ÜST ETİKET */}
            <div
              className={`px-3.5 py-2 flex items-center justify-between gap-2 text-[10.5px] font-black tracking-wide ${
                activePopup.mood === 'SNICKER_DOG'
                  ? 'bg-gradient-to-r from-[#00985f] to-emerald-700 text-white'
                  : 'bg-gradient-to-r from-rose-600 to-amber-600 text-white'
              }`}
            >
              <span className="truncate">{activePopup.badge}</span>
              <button
                type="button"
                onClick={() => setActivePopup(null)}
                className="w-5 h-5 rounded-full bg-black/30 text-white text-[10px] font-black flex items-center justify-center cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            {/* GÖRSEL SAHNESİ + HAREKETLİ ÇİZGİ ROMAN EFEKTİ */}
            <div
              className={`relative w-full h-[320px] bg-zinc-900 flex items-center justify-center overflow-hidden ${
                activePopup.mood === 'SHOCK_TURTLE' ? 'etml-turtle-shake' : ''
              }`}
            >
              {activePopup.mood === 'SNICKER_DOG' ? (
                !dogImgMissing ? (
                  <img
                    src={dogImgSrc}
                    alt="Kıs Kıs Gülen Köpek"
                    onError={() => setDogImgMissing(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="px-6 text-center space-y-2">
                    <div className="text-6xl">🐶🤭</div>
                    <div className="text-xs font-bold text-slate-300">
                      Paneldeki <strong>&ldquo;📷 Görsel Seç&rdquo;</strong> tuşundan köpek ekran
                      görüntüsünü seçtiğin an burada tam boy görünür.
                    </div>
                  </div>
                )
              ) : !turtleImgMissing ? (
                <img
                  src={turtleImgSrc}
                  alt="Şok Kaplumbağa"
                  onError={() => setTurtleImgMissing(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="px-6 text-center space-y-2">
                  <div className="text-6xl">🐢😳</div>
                  <div className="text-xs font-bold text-slate-300">
                    Paneldeki <strong>&ldquo;📷 Görsel Seç&rdquo;</strong> tuşundan kaplumbağa
                    ekran görüntüsünü seçtiğin an burada tam boy görünür.
                  </div>
                </div>
              )}

              {/* ÇİZGİ ROMAN HAREKETLİ '!!' VEYA GÜLME EFEKTİ ROZETİ */}
              {activePopup.mood === 'SHOCK_TURTLE' ? (
                <div className="etml-comic-bang pointer-events-none absolute top-3 right-4 px-3 py-1 rounded-2xl bg-white text-slate-950 border-[3px] border-slate-950 font-black text-3xl leading-none shadow-[4px_4px_0px_#e11d48]">
                  !!
                </div>
              ) : (
                <div className="etml-comic-bang pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded-2xl bg-white text-slate-950 border-[3px] border-slate-950 font-black text-sm leading-none shadow-[4px_4px_0px_#00985f]">
                  Kıs kıs kıs... 🤭
                </div>
              )}
            </div>

            {/* ALT ESPRİ METNİ */}
            <div className="p-4 text-center space-y-1.5">
              <div className="text-[15px] font-black leading-snug">
                {activePopup.headline}
              </div>
              <p className="text-xs text-slate-300 font-semibold leading-relaxed">
                {activePopup.subline}
              </p>
              <div className="pt-1.5 text-[10px] font-extrabold text-amber-400/90">
                🔒 {activePopup.matchLabel}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}