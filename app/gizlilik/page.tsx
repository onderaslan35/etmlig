import React from 'react';

export default function GizlilikPolitikasiPage() {
  return (
    <main className="min-h-screen bg-[#050b14] text-slate-200 px-4 py-10">
      <div className="max-w-3xl mx-auto rounded-2xl border border-slate-800 bg-[#071126] p-6 sm:p-8 space-y-4 text-sm leading-relaxed">
        <h1 className="text-xl font-black text-white uppercase tracking-wider">
          Elit Tahmin Master Ligi — Gizlilik Politikası
        </h1>
        <p className="text-xs text-slate-400">Son Güncelleme: 08.12.2026</p>

        <p>
          <strong>1. Hizmetin Niteliği:</strong> Elit Tahmin Master Ligi (etmlig.com.tr), tamamen
          ücretsiz, eğlence ve spor kültürü amaçlı bir futbol skor tahmin ve canlı istatistik
          platformudur. Uygulama içerisinde gerçek parayla bahis, kumar veya nakdi ödüllü şans
          oyunu kesinlikle oynatılmaz.
        </p>

        <p>
          <strong>2. Toplanan Veriler:</strong> Yarışmacı sıralamalarının ve haftalık skor
          tahminlerinin tutulması amacıyla yalnızca kullanıcı adı/hesap kimliği, favori takım
          tercihi ve maç tahmin kayıtları güvenli veritabanında (Supabase) saklanır.
        </p>

        <p>
          <strong>3. Üçüncü Taraf Paylaşımı:</strong> Kullanıcı verileri reklam veya ticari amaçla
          üçüncü taraflara satılmaz ve paylaşılmaz. Canlı maç skorları ve lig istatistikleri resmi
          spor veri sağlayıcıları üzerinden sunulur.
        </p>

        <p>
          <strong>4. Hesap ve Veri Silme:</strong> Kullanıcılar diledikleri zaman hesaplarının ve
          tahmin geçmişlerinin sistemden tamamen silinmesini yönetim paneli veya iletişim adresi
          üzerinden talep edebilir.
        </p>

        <p>
          <strong>5. İletişim:</strong> Gizlilik ve veri silme talepleri için: info@etmlig.com.tr
        </p>
      </div>
    </main>
  );
}