export async function GET() {
  const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Gizlilik Politikası - Elit Tahmin Master Ligi</title>
  <style>
    body { background:#040917; color:#e2e8f0; font-family:system-ui,-apple-system,sans-serif; line-height:1.65; margin:0; padding:24px 16px; }
    .box { max-width:780px; margin:0 auto; background:#071126; border:1px solid #1e3a8a; border-radius:16px; padding:24px; }
    h1 { color:#38bdf8; font-size:22px; margin-top:0; }
    h2 { color:#fbbf24; font-size:16px; margin-top:22px; }
    .badge { display:inline-block; background:#064e3b; color:#6ee7b7; border:1px solid #10b981; padding:4px 10px; border-radius:999px; font-size:12px; font-weight:700; margin-bottom:12px; }
  </style>
</head>
<body>
  <div class="box">
    <div class="badge">RESMİ GİZLİLİK POLİTİKASI VE KULLANIM BEYANI</div>
    <h1>Elit Tahmin Master Ligi (etmlig.com.tr)</h1>
    <p><strong>Son Güncelleme:</strong> 29 Kasım 2026 | <strong>Paket Adı:</strong> tr.com.etmlig</p>

    <h2>1. Uygulamanın Amacı (Bahis ve Kumar İçermeme Beyanı)</h2>
    <p><strong>Elit Tahmin Master Ligi</strong>, futbolseverler arasında düzenlenen tamamen <strong>ücretsiz</strong>, eğlence ve spor istatistiği odaklı bir skor tahmin yarışması platformudur. Uygulama içerisinde <strong>gerçek parayla bahis, kumar, şans oyunu, para yatırma, uygulama içi satın alma veya nakit/maddi ödül dağıtımı kesinlikle bulunmamaktadır.</strong> Tüm puanlamalar sanal liderlik tablosu amaçlıdır.</p>

    <h2>2. İşlenen Veriler</h2>
    <p>Uygulama yalnızca yarışmacı girişi için tanımlanan kullanıcı kimliği (ID), yarışmacı ad-soyad bilgisi, favori kulüp tercihi ve müsabakalara girilen skor tahminlerini işler. Konum, rehber, kamera, mikrofon veya finansal kart verisi toplanmaz.</p>

    <h2>3. Veri Güvenliği ve Saklama</h2>
    <p>Tüm veriler HTTPS şifrelemesi üzerinden güvenli bulut veritabanında (Supabase) saklanır ve üçüncü taraf reklam ağlarıyla veya kurumlarla paylaşılmaz. Cihaz tarayıcısında yalnızca oturumun açık kalmasını sağlayan yerel anahtar (localStorage) tutulur.</p>

    <h2>4. Hesap ve Veri Silme Talepleri</h2>
    <p>Yarışmacılar diledikleri zaman hesaplarının ve geçmiş tahmin verilerinin tamamen silinmesini yönetim üzerinden veya <strong>iletisim@etmlig.com.tr</strong> adresine e-posta göndererek talep edebilirler. Talepler en geç 7 iş günü içinde kalıcı olarak yerine getirilir.</p>
  </div>
</body>
</html>`;

  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8'
    }
  });
}