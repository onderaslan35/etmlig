'use client';
import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '@/utils/supabase';

export type SirenTriggerType = 'SOLO_12' | 'JOY' | 'HOPE' | 'SAD' | 'LOST_LEAD';

export interface PlayerCustomRule {
  id: string;
  userId: string;
  userName: string;
  trigger: SirenTriggerType;
  title: string;
  subtitle: string;
  audioUrl: string;
  broadcastAll: boolean;
}

export interface SirenStudioConfig {
  visualWhenMuted: boolean;
  moods: {
    SOLO_12: { title: string; subtitle: string; audioUrl: string };
    JOY: { title: string; subtitle: string; audioUrl: string };
    HOPE: { title: string; subtitle: string; audioUrl: string };
    SAD: { title: string; subtitle: string; audioUrl: string };
    LOST_LEAD: { title: string; subtitle: string; audioUrl: string };
  };
  playerRules: PlayerCustomRule[];
  updatedAt: number;
}

export const SIREN_CONFIG_STORAGE_PATH = 'config/siren-config-v2.json';

// BAŞLANGIÇ VARSAYILANI: TAMAMEN CİDDİ, İKONSUZ VE STANDART GOL SESLİ
export const DEFAULT_SIREN_CONFIG: SirenStudioConfig = {
  visualWhenMuted: true,
  moods: {
    SOLO_12: {
      title: 'TEK BAŞINA TAM İSABET (12 PUAN)',
      subtitle: 'Oynadığın [{tahmin}] skoruyla şu an tek başına 12 puan alıyorsun.',
      audioUrl: '/sounds/goal.mp3'
    },
    JOY: {
      title: 'TAM İSABET',
      subtitle: 'Oynadığın [{tahmin}] skoru şu an tutuyor ({puan} puan).',
      audioUrl: '/sounds/goal.mp3'
    },
    HOPE: {
      title: 'SKORUNA BİR ADIM DAHA YAKLAŞTIN',
      subtitle: '{hedef_detay}',
      audioUrl: '/sounds/goal.mp3'
    },
    SAD: {
      title: 'TAHMİN ŞANSI SONA ERDİ',
      subtitle: 'Maç {skor} oldu. Oynadığın [{tahmin}] tahmini geçerliliğini yitirdi.',
      audioUrl: '/sounds/goal.mp3'
    },
    LOST_LEAD: {
      title: 'LİDERLİK EL DEĞİŞTİRDİ',
      subtitle: 'Canlı puan durumunda zirve sıralaması değişti.',
      audioUrl: '/sounds/goal.mp3'
    }
  },
  playerRules: [],
  updatedAt: 0
};

const TRIGGER_LABELS: Record<SirenTriggerType, string> = {
  SOLO_12: 'Tek Başına 12 Puan Geldiğinde',
  JOY: 'Tahmini Tuttuğunda (Bilirken)',
  HOPE: 'Skoruna Yaklaştığında (Umudu Sürerken)',
  SAD: 'Tahmini Yandığında (Kaybederken)',
  LOST_LEAD: 'Tek Başına Liderliği Kaybettiğinde'
};

export default function AdminSirenStudio({
  playersMap
}: {
  playersMap: Record<string, string>;
}) {
  const [config, setConfig] = useState<SirenStudioConfig>(DEFAULT_SIREN_CONFIG);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);

  // Kişiye özel kural formu (Kod veya Liste)
  const [manualCodeInput, setManualCodeInput] = useState<string>('');
  const [selUserId, setSelUserId] = useState<string>('');
  const [selTrigger, setSelTrigger] = useState<SirenTriggerType>('SOLO_12');
  const [ruleTitle, setRuleTitle] = useState<string>('');
  const [ruleSubtitle, setRuleSubtitle] = useState<string>('');
  const [ruleAudioUrl, setRuleAudioUrl] = useState<string>('');
  const [ruleBroadcastAll, setRuleBroadcastAll] = useState<boolean>(false);

  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const sortedPlayers = Object.entries(playersMap)
    .filter(([uid]) => uid !== 'mankoman')
    .sort((a, b) => a[1].localeCompare(b[1], 'tr'));

  useEffect(() => {
    const loadConfig = async () => {
      try {
        const { data } = supabase.storage.from('etml-siren').getPublicUrl(SIREN_CONFIG_STORAGE_PATH);
        if (data?.publicUrl) {
          const res = await fetch(`${data.publicUrl}?t=${Date.now()}`, { cache: 'no-store' });
          if (res.ok) {
            const parsed = await res.json();
            setConfig({
              ...DEFAULT_SIREN_CONFIG,
              ...parsed,
              moods: { ...DEFAULT_SIREN_CONFIG.moods, ...(parsed.moods || {}) },
              playerRules: Array.isArray(parsed.playerRules) ? parsed.playerRules : []
            });
          }
        }
      } catch {}
      setLoading(false);
    };
    loadConfig();
  }, []);

  const saveFullConfig = async (nextCfg: SirenStudioConfig) => {
    setSaving(true);
    try {
      const payload: SirenStudioConfig = { ...nextCfg, updatedAt: Date.now() };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const { error } = await supabase.storage
        .from('etml-siren')
        .upload(SIREN_CONFIG_STORAGE_PATH, blob, {
          upsert: true,
          contentType: 'application/json',
          cacheControl: '0'
        });

      if (error) throw error;
      setConfig(payload);
      window.dispatchEvent(new Event('etml-siren-config-updated'));
      alert('Ayarlar başarıyla kaydedildi.');
    } catch (err: any) {
      alert('Kayıt hatası: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleMp3Upload = async (file: File, targetKey: string, onUrlReady: (url: string) => void) => {
    if (!file) return;
    setUploadingKey(targetKey);
    try {
      const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const filePath = `audio/${Date.now()}-${cleanName}`;
      const { error } = await supabase.storage.from('etml-siren').upload(filePath, file, {
        upsert: true,
        contentType: file.type || 'audio/mpeg'
      });
      if (error) throw error;

      const { data } = supabase.storage.from('etml-siren').getPublicUrl(filePath);
      if (data?.publicUrl) {
        onUrlReady(data.publicUrl);
        alert('MP3 yüklendi. Kuralı Ekle veya Kaydet butonuna basarak aktif edebilirsin.');
      }
    } catch (err: any) {
      alert('MP3 yüklenemedi: ' + err.message);
    } finally {
      setUploadingKey(null);
    }
  };

  const playPreview = (url: string) => {
    try {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      const a = new Audio(url || '/sounds/goal.mp3');
      previewAudioRef.current = a;
      a.play().catch((e) => alert('Ses çalınamadı: ' + e.message));
      setTimeout(() => {
        if (previewAudioRef.current === a && !a.paused) {
          a.pause();
          a.currentTime = 0;
        }
      }, 9000);
    } catch {}
  };

  const handleCodeChange = (val: string) => {
    const trimmed = val.trim();
    setManualCodeInput(val);
    if (playersMap[trimmed]) {
      setSelUserId(trimmed);
    } else {
      setSelUserId(trimmed);
    }
  };

  const handleSelectChange = (uid: string) => {
    setSelUserId(uid);
    setManualCodeInput(uid);
  };

  const handleAddPlayerRule = () => {
    const finalUid = (selUserId || manualCodeInput).trim();
    if (!finalUid) {
      alert('Lütfen yarışmacı kodunu girin veya listeden seçin.');
      return;
    }
    const resolvedName = playersMap[finalUid] || `KOD: ${finalUid}`;
    const newRule: PlayerCustomRule = {
      id: `rule-${Date.now()}`,
      userId: finalUid,
      userName: resolvedName,
      trigger: selTrigger,
      title: ruleTitle.trim() || DEFAULT_SIREN_CONFIG.moods[selTrigger].title,
      subtitle: ruleSubtitle.trim() || DEFAULT_SIREN_CONFIG.moods[selTrigger].subtitle,
      audioUrl: ruleAudioUrl.trim() || DEFAULT_SIREN_CONFIG.moods[selTrigger].audioUrl,
      broadcastAll: ruleBroadcastAll
    };

    // Aynı kişinin aynı durum için eski kuralı varsa üzerine güncelle
    const filteredPrev = config.playerRules.filter(
      (r) => !(String(r.userId).trim() === finalUid && r.trigger === selTrigger)
    );

    const updated: SirenStudioConfig = {
      ...config,
      playerRules: [newRule, ...filteredPrev]
    };
    saveFullConfig(updated);
    setRuleTitle('');
    setRuleSubtitle('');
    setRuleAudioUrl('');
  };

  const handleDeleteRule = (id: string) => {
    const updated: SirenStudioConfig = {
      ...config,
      playerRules: config.playerRules.filter((r) => r.id !== id)
    };
    saveFullConfig(updated);
  };

  const handleResetGeneralToSerious = () => {
    const ok = window.confirm('Genel metinler ve genel sesler ciddi standart haline sıfırlansın mı? (Kişiye özel kuralların silinmez)');
    if (!ok) return;
    const updated: SirenStudioConfig = {
      ...config,
      moods: DEFAULT_SIREN_CONFIG.moods
    };
    saveFullConfig(updated);
  };

  if (loading) {
    return (
      <div className="p-10 text-center text-slate-300 font-black animate-pulse">
        Siren ve MP3 Yönetim Paneli Yükleniyor...
      </div>
    );
  }

  const moodCards: { key: keyof SirenStudioConfig['moods']; badge: string; borderCls: string }[] = [
    { key: 'HOPE', badge: 'UMUT SÜRERKEN (OTOMATİK TAKIM VE GOL HESABI)', borderCls: 'border-sky-500/40' },
    { key: 'SOLO_12', badge: 'TEK BAŞINA TAM İSABET (12 PUAN)', borderCls: 'border-amber-500/40' },
    { key: 'JOY', badge: 'TAM İSABET GELDİĞİNDE (NORMAL)', borderCls: 'border-emerald-500/40' },
    { key: 'SAD', badge: 'TAHMİN ŞANSI BİTTİĞİNDE', borderCls: 'border-rose-500/40' },
    { key: 'LOST_LEAD', badge: 'TEK BAŞINA LİDERLİĞİ KAYBETTİĞİNDE', borderCls: 'border-purple-500/40' }
  ];

  return (
    <div className="flex flex-col gap-6 animate-fade-in">
      {/* ÜST DURUM & TEST ŞERİDİ */}
      <div className="bg-slate-900 border border-slate-700 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-xl">
        <div>
          <h2 className="text-base sm:text-lg font-black text-white uppercase tracking-wider">
            CANLI BİLDİRİM METİNLERİ VE KİŞİYE ÖZEL MP3 PANELİ
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Değişkenler: <code className="text-amber-300">{'{isim}'}</code>,{' '}
            <code className="text-amber-300">{'{skor}'}</code>,{' '}
            <code className="text-amber-300">{'{tahmin}'}</code>,{' '}
            <code className="text-amber-300">{'{puan}'}</code>,{' '}
            <code className="text-amber-300">{'{hedef_detay}'}</code> (Örn: Juventus takımı 1 gol daha atarsa [1-2] tahminin tutacak.)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = { ...config, visualWhenMuted: !config.visualWhenMuted };
              saveFullConfig(next);
            }}
            className={`px-3 py-2 rounded-xl text-xs font-black uppercase border cursor-pointer ${
              config.visualWhenMuted
                ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/60'
                : 'bg-slate-800 text-slate-300 border-slate-600'
            }`}
          >
            {config.visualWhenMuted
              ? 'SES KAPALIYKEN EKRAN UYARISI: AÇIK'
              : 'SES KAPALIYKEN EKRAN UYARISI: KAPALI'}
          </button>

          <button
            type="button"
            onClick={() =>
              window.dispatchEvent(
                new CustomEvent('etml-goal-siren-test', {
                  detail: { mood: 'HOPE' }
                })
              )
            }
            className="px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-600 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
          >
            CİDDİ EKRAN UYARISINI TEST ET
          </button>
        </div>
      </div>

      {/* 1. BÖLÜM: KİŞİYE ÖZEL KOD İLE ESPRİLİ SÖZ & MP3 ATAMA */}
      <div className="bg-slate-900 border border-amber-500/50 rounded-2xl p-4 sm:p-6 shadow-xl flex flex-col gap-4">
        <div className="border-b border-slate-800 pb-2">
          <h3 className="text-sm sm:text-base font-black text-amber-300 uppercase tracking-wider">
            KİŞİYE ÖZEL MESAJ VE MP3 EKLE (YARIŞMACI KODU İLE)
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Genel sistem ciddi kalır; sadece burada kodunu girdiğin arkadaşlarına seçtiğin durumda özel esprili yazı ve yüklediğin MP3 (Rocky, Umut Işıklarım vb.) devreye girer.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
              1A. Yarışmacı Kodu Gir
            </label>
            <input
              type="text"
              placeholder="Örn: 262734"
              value={manualCodeInput}
              onChange={(e) => handleCodeChange(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 text-amber-300 text-xs font-black px-3 py-2.5 rounded-xl outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
              1B. Veya Listeden Yarışmacı Seç
            </label>
            <select
              value={playersMap[selUserId] ? selUserId : ''}
              onChange={(e) => handleSelectChange(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 text-white text-xs font-black px-3 py-2.5 rounded-xl outline-none"
            >
              <option value="">-- LİSTEDEN SEÇ --</option>
              {sortedPlayers.map(([uid, uName]) => (
                <option key={uid} value={uid}>
                  {uName} ({uid})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
              2. Hangi Durumda Devreye Girsin?
            </label>
            <select
              value={selTrigger}
              onChange={(e) => setSelTrigger(e.target.value as SirenTriggerType)}
              className="w-full bg-slate-950 border border-slate-700 text-cyan-300 text-xs font-black px-3 py-2.5 rounded-xl outline-none"
            >
              {(Object.keys(TRIGGER_LABELS) as SirenTriggerType[]).map((k) => (
                <option key={k} value={k}>
                  {TRIGGER_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
              Özel Başlık (Boş bırakılırsa standart ciddi başlık yazar)
            </label>
            <input
              type="text"
              placeholder="Örn: VAY KARDEŞİM TEK BAŞINA 12 PUAN GELİYOR"
              value={ruleTitle}
              onChange={(e) => setRuleTitle(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 text-white text-xs font-bold px-3 py-2 rounded-xl outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
              Özel Metin / Esprili Söz
            </label>
            <input
              type="text"
              placeholder="Örn: Hadi bakalım hayırlısı olsun {isim} / Umut ışıklarım bir bir söndüler..."
              value={ruleSubtitle}
              onChange={(e) => setRuleSubtitle(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 text-slate-200 text-xs font-medium px-3 py-2 rounded-xl outline-none focus:border-amber-400"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <label className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-600 text-white text-xs font-black uppercase cursor-pointer">
              {uploadingKey === 'NEW_RULE' ? 'MP3 YÜKLENİYOR...' : 'ÖZEL MP3 SEÇ VE YÜKLE'}
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleMp3Upload(f, 'NEW_RULE', (url) => setRuleAudioUrl(url));
                }}
              />
            </label>

            {ruleAudioUrl && (
              <button
                type="button"
                onClick={() => playPreview(ruleAudioUrl)}
                className="px-3 py-2 rounded-xl bg-slate-800 text-emerald-300 text-xs font-black border border-slate-700 cursor-pointer"
              >
                YÜKLENEN MP3 DİNLE
              </button>
            )}

            <label className="flex items-center gap-2 text-xs font-bold text-slate-300 ml-1 cursor-pointer">
              <input
                type="checkbox"
                checked={ruleBroadcastAll}
                onChange={(e) => setRuleBroadcastAll(e.target.checked)}
                className="accent-amber-500 w-4 h-4"
              />
              <span>Sitedeki herkeste çalsın (işaretsizse sadece bu yarışmacının kendi ekranında çalar)</span>
            </label>
          </div>

          <button
            type="button"
            onClick={handleAddPlayerRule}
            className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer"
          >
            KİŞİYE ÖZEL KURALI EKLE VE KAYDET
          </button>
        </div>

        {config.playerRules.length > 0 && (
          <div className="mt-2 border-t border-slate-800 pt-3 flex flex-col gap-2">
            <div className="text-[11px] font-black text-slate-400 uppercase">
              AKTİF KİŞİYE ÖZEL KURALLAR ({config.playerRules.length})
            </div>
            {config.playerRules.map((r) => (
              <div
                key={r.id}
                className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-black text-amber-300 uppercase">
                    {r.userName} ({r.userId}) — <span className="text-sky-300">{TRIGGER_LABELS[r.trigger]}</span>
                    {r.broadcastAll && (
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-rose-950 text-rose-300 text-[9px] border border-rose-500/40">
                        HERKESTE ÇALAR
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-white font-bold mt-0.5">{r.title}</div>
                  <div className="text-[10px] text-slate-400">{r.subtitle}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => playPreview(r.audioUrl)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 text-emerald-300 text-[10px] font-black cursor-pointer"
                  >
                    DİNLE
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteRule(r.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-rose-950 hover:bg-rose-700 text-rose-300 hover:text-white text-[10px] font-black cursor-pointer"
                  >
                    SİL
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. BÖLÜM: HERKES İÇİN GEÇERLİ CİDDİ VARSAYILAN ŞABLONLAR */}
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
          <h3 className="text-xs sm:text-sm font-black text-slate-200 uppercase tracking-wider">
            GENEL STANDART (CİDDİ) BİLDİRİM ŞABLONLARI
          </h3>
          <button
            type="button"
            onClick={handleResetGeneralToSerious}
            className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-black uppercase cursor-pointer"
          >
            VARSAYILAN CİDDİ METİNLERE SIFIRLA
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {moodCards.map(({ key, badge, borderCls }) => {
            const item = config.moods[key];
            return (
              <div key={key} className={`bg-slate-950 border ${borderCls} rounded-xl p-3.5 flex flex-col gap-2.5`}>
                <div className="text-[11px] font-black uppercase tracking-wider text-sky-300">
                  {badge}
                </div>
                <input
                  type="text"
                  value={item.title}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      moods: { ...prev.moods, [key]: { ...prev.moods[key], title: e.target.value } }
                    }))
                  }
                  className="w-full bg-slate-900 border border-slate-800 text-white text-xs font-bold px-3 py-1.5 rounded-lg outline-none"
                />
                <textarea
                  rows={2}
                  value={item.subtitle}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      moods: { ...prev.moods, [key]: { ...prev.moods[key], subtitle: e.target.value } }
                    }))
                  }
                  className="w-full bg-slate-900 border border-slate-800 text-slate-300 text-xs px-3 py-1.5 rounded-lg outline-none"
                />
              </div>
            );
          })}
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => saveFullConfig(config)}
          className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-black text-xs uppercase tracking-widest cursor-pointer"
        >
          {saving ? 'KAYDEDİLİYOR...' : 'GENEL ŞABLON DEĞİŞİKLİKLERİNİ KAYDET'}
        </button>
      </div>
    </div>
  );
}