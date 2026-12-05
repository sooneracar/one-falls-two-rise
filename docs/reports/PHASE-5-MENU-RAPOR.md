# Aşama 5 – Menüler raporu

**Oyun:** ONE FALLS, TWO RISE · **Tarih:** 5 Aralık 2026 · **Dal:** `phase-5-menus`

## Yapılanlar

- **Menü butonu artık bilgi panelini açıyor.** Panelin çerçevesi onaylı `plate_corners` görseli, iki sekmesi var.
  - **KURALLAR:**
    - sembol değerleri, mevcut bahse göre 3-4-5-6 sütun için;
    - Head Wild ve Scatter;
    - 15.625 yol ve 0,1x yuvarlama;
    - tumble;
    - kes–çoğal kuralı: çarpanlar toplanır, en fazla 3 baş, en yüksek x64;
    - ana oyun, bonus, süper bonus;
    - 4 mod, fiyatları ve her birinde RTP %96,50;
    - max win 50.000x ve turun orada bittiği;
    - kontroller;
    - "arıza bütün ödemeleri ve oyunları geçersiz kılar" notu.
  - **AYARLAR:** ses efektleri, müzik ve turbo, ayrı ayrı açılıp kapanıyor.
- **Bonus satın alma onayı:** karttaki butona basınca "SÜPER BONUS ALINSIN MI? $400 bakiyenden düşecek" ekranı çıkıyor,
  ONAYLA / VAZGEÇ.
- **Stake.us (sosyal mod) metinleri:** BET → PLAY, BUY BONUS → BONUS, BUY → PLAY, BET REPLAY → REPLAY. Kurallar da
  bu kelimelerle yazılıyor.
- **Bölge ayarları:** Stake'in gönderdiği ayarlara uyuluyor.
  - Turbo kapalıysa turbo gizleniyor; otomatik oyun ve bonus satın alma yasaksa butonları gizleniyor.
  - Boşluk tuşu kapatılabiliyor.
  - En kısa tur süresi uygulanıyor.
- **Çentikli telefonlar:** oyun ekranın güvenli alanına sığıyor, arka plan yine tam ekran.
- **Bütün metinler tek bir tabloda** (`js/i18n.js`).

## Kontroller

| Kontrol | Sonuç |
|---|---|
| 1.493 demo kitabı | hepsi doğru |
| 8 görünüm | hata yok, çakışma/taşma yok |
| Kurallar, ayarlar, onay ekranı; normal ve sosyal mod; yatay ve dikey ekran görüntüleri | doğru; onaydan sonra süper bonus alındı ($1.000 → $600) |

## Dürüst notlar

- **Diller:** şimdilik yalnızca İngilizce. Altyapı hazır, Stake başka dil isterse oyun İngilizce açılıyor.
  Çeviri eklemek istersen hangi dilleri istediğini söyle; makine çevirisiyle kalitesiz metin koymak istemedim.
- **Sosyal mod kelime listesi:** Stake'in resmî sayfası bu oturumda açılmadı. Listeyi Engine kurallarını aktaran bir
  kaynaktan ve Stake'in kendi web-sdk notundan aldım. Aşama 6'daki son denetimde Studio'daki sosyal mod ayarıyla
  tekrar kontrol edeceğiz.
- **Sembol değerleri:** yol başına gösteriliyor ($0,01 gibi küçük değerler). Kazanç her sembol için 0,1x'e yukarı
  yuvarlandığı için gerçek en küçük kazanç 0,1x. Bu kurallarda yazıyor.
