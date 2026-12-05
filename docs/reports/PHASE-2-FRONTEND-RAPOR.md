# Aşama 2 – Oynanabilir arayüz raporu

**Oyun:** ONE FALLS, TWO RISE · **Tarih:** 5 Aralık 2026 · **Dal:** `phase-2-frontend`

## Kısaca

Oyun tarayıcıda oynanıyor: Stake'in sunucusuyla (RGS) konuşuyor ya da demo modunda gerçek matematikten alınan turları oynatıyor. Her tur, kitaptaki olaylarla birebir gösteriliyor. Bütün Stake görünümlerinde taşma ve hata yok.

## Yapılanlar

- **Stake bağlantısı (`rgs.js`):** resmî RGS kurallarına göre yazıldı.
  - Oturum açma, bahis, tur kapatma, bakiye, ilerleme kaydı.
  - Bahis seviyeleri sunucudan geliyor.
  - Yarım kalan tur, yeni bahisten önce oynatılıp kapatılıyor.
  - Bir tur açıkken ikinci bahis asla gitmiyor (spin'e art arda basılsa bile).
  - **Replay:** paylaşılan bir tur linki cüzdana dokunmadan oynatılıyor. Ekranda mod, bahis, maliyet çarpanı ve harcanan tutar gösteriliyor.
- **Demo modu (`demo.js`):** Stake bağlantısı yokken gerçek kitaplardan, gerçek sıklıklarla turlar çekiliyor. Başlangıç bakiyesi 1.000 $.
- **Tur oynatıcı (`player.js`, `board.js`):** `docs/EVENTS.md`'deki her olay sırayla oynatılıyor.
  - Izgara düşüşü, kazanç, baş kesme, patlama ve tumble.
  - Başların inmesi, yeniden büyüme ve bekleyen başlar.
  - Free spin girişi, sayaç, +5, bonus sonu, max win.
- **Sahne (`scene.js`, PixiJS 8 + GSAP):** onaylı görseller kullanıldı (`OFTR_assets_v1`, hepsi raster).
  - Altın çerçeveli 6×5 ızgara ve semboller.
  - Çarpan etiketli başlar, yaratığın gözleri ve bekleyen başlar.
  - Bonus arka planı, giriş ekranı, bonus sonu paneli ve büyük kazanç / max win bandı.
- **Arayüz (`ui.js`, HTML):**
  - Bakiye, bahis, kazanç, spin, bahis −/+.
  - Turbo ve otomatik oyun (10/25/50/100).
  - Bonus satın alma paneli (200x / 400x) ve ante (2x).
  - Boşluk tuşuyla spin.
- **Görünümler (`layout.js`):** yatay 1920×1080 ve dikey 1080×1920 çerçeve. Dikey çerçeve uzun telefonlarda boşluk kalmasın diye uzuyor. Küçük pencerelerde yazılar büyüyor.

## Kontroller

| Kontrol | Sonuç |
|---|---|
| 1.493 demo kitabı arayüzün tahta modeliyle yeniden oynatıldı (`tools/replay_books.mjs`) | hepsi doğru |
| 8 görünüm, ana oyun ve free spin (`tools/check_views.py`): masaüstü, laptop, popout L/S, telefon, küçük telefon, yatay, küçük yatay | konsol hatası yok, çakışan/taşan arayüz yok |
| Sahte RGS ile canlı yol (`tools/mock_rgs.py`): yarım kalan tur, art arda spin, replay paneli | doğru |
| Ante 2x, turbo, otomatik 10 spin, bonus satın alma (bakiye düşümü ve ödeme) | doğru |

## Test linki

Telefonda açılan test sürümü demo modunda çalışıyor. Linki mesajda paylaştım. Bonusları görmek için **BUY BONUS** ile bonus ya da süper bonus al.

## Sonraki aşamalara kalanlar (plana göre)

- **Aşama 3 – Animasyonlar:**
  - yaratığın boynu ve baş saldırısı;
  - kesilip ikiye çıkma anı;
  - büyük kazanç kademeleri ve sayaç;
  - bonus giriş/çıkış geçişleri.
- **Aşama 4 – Ses ve müzik:** hazır olan müzik ve efektlerin bağlanması.
- **Aşama 5 – Menüler:**
  - kurallar ve ödeme tablosu, ayarlar;
  - sosyal mod metinleri (Stake.us'ta "buy" ve "bet" gibi kelimeler);
  - diller;
  - telefon çentiği için güvenli alan.
- **Aşama 6:** Stake onay listesiyle son denetim ve gönderim paketi.

## Dürüst notlar

- Bonus giriş görseli kare ve opak, ızgarayı tamamen örtüyor. Aşama 3'te geçiş animasyonuyla düzelecek.
- Popout S (480×270) çok küçük bir pencere. Yazıları büyüttüm ama orada oyun yine sıkışık görünüyor.
- Animasyonlar şimdilik sade: doğru ve okunaklı ama "vay" dedirtmiyor. Asıl iş Aşama 3'te.
