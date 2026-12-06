# Aşama 6 — Stake Engine onay denetimi ve gönderim paketi

Tarih: 6 Aralık 2026 · Dal: `phase-6-audit`

## Özet

Oyun, Engine'in onay kontrol listesindeki 41 maddeye karşı tek tek denetlendi. Oyun gerçekten çalıştırılarak test edildi; kod okumayla yetinilmedi.

**Sonuç: 6 madde DÜZELTİLDİ · 2 madde İNSAN KONTROLÜ · 1 madde N/A · geri kalan her madde GEÇTİ** (183 canlı oturumda bir kez denenmeli)

Denetimde 6 gerçek açık bulundu. Altısı da bu PR'da kapatıldı. Bunların 3'ü (aktif tur bahsi, alt-kuruş kazanç, eksik kontrol açıklaması) incelemeden kesin ret sebebiydi.

Kaynaklar şunlar:
- Engine'in onay maddeleri ve numaraları: Engine'in kendi "review self-check" kontrol listesi.
- Yasaklı kelimeler: 37 terimlik social mod listesi.
- Resmi Stake dokümanı sayfaları bu ortamdan açılamadı.

## Düzeltilen açıklar

| No | Kural | Sorun | Düzeltme |
|---|---|---|---|
| [187] | Yarım kalan tur bahsi | Yarım kalan tur oynatıldıktan sonra bahis varsayılana dönüyordu. Engine bunu açıkça ret sebebi sayıyor. | Turun kendi bahsi (`round.amount`) seçili kalıyor (`main.js`). |
| [273] | Kuruş altı kazanç | 0,1x × 0,05 $ = 0,005 $ ekranda "$0.01" görünüyordu. Kazanç tablosunda L4'ün yol başı değeri de "$0.00" çıkıyordu. | Para birimi hassasiyetinin altındaki tutar ek basamakla gösteriliyor: `$0.005` (`format.js`). |
| [274] | Geçersiz rgs_url | `rgs_url=example.com` ile hata çıkıyordu ama butonlar açık kalıyordu. | Hata mesajı kalıcı ve oyun kilitli. Space dahil hiçbir oyun isteği gitmiyor. Test edildi. |
| — | Statik dosya / sahte bağlantı | Parametresiz açılışta oyun kendi demo moduna geçiyordu. | Demo yalnızca yerel geliştirme sunucusunda çalışıyor. Canlıda oturum yoksa bağlantı hatası çıkıyor (`main.js`, `rgs.js`). |
| [235] | Her kontrol açıklanmalı | Kurallarda yalnızca spin, Space, turbo ve otomatik oyun vardı. −/+, Ante, Bonus, Ses ve Menü eksikti. | Kontroller bölümü 9 maddeyle yeniden yazıldı (`rules.js`). |
| [185] | Genel uyarı metni | Yalnızca "Malfunction voids…" cümlesi vardı. | Engine'in tam metni eklendi: bağlantı, yeniden yükleme, görselin temsili olduğu, RGS'nin esas olduğu ve "TM and © 2026 Engine." satırı. |

Bunlara ek olarak `XEC` para birimi eklendi ("10.00 SC").

## Matematik paketi doğrulaması

| Mod | Maliyet | RTP | Maks kazanç | Kitap sayısı | Kitap ↔ tablo uyumsuzluğu |
|---|---|---|---|---|---|
| base | 1x | %96,5000 | 50.000x | 200.000 | 0 |
| ante | 2x | %96,5000 | 50.000x | 200.000 | 0 |
| bonus | 200x | %96,5000 | 50.000x | 50.000 | 0 |
| super | 400x | %96,5000 | 50.000x | 50.000 | 0 |

- RTP ve maks kazanç, yükleme dosyalarındaki look-up tablolarından yeniden hesaplandı.
- 500.000 kitabın her birinin `payoutMultiplier` değeri tablodaki satırla birebir eşleşiyor. Eksik kitap yok.
- Mod sayısı 4; Engine sınırı 20.
- Kurallarda yazan maliyetler, `index.json` ile aynı: 1/2/200/400.

## Tam liste

| No | Kural | Sonuç | Kanıt |
|---|---|---|---|
| 181 | Açılışta RGS doğrulama | GEÇTİ | Sunucu adresi yalnızca `rgs_url`'den alınıyor, eksikse `https://` ekleniyor (`rgs.js`). |
| 274 | Geçersiz rgs_url | DÜZELTİLDİ | example.com ile test edildi: kalıcı hata, oyun kilitli. |
| 183 | Spin, play isteği gönderir | GEÇTİ (kod) | `/wallet/play` `{sessionID, amount, mode}` ile gidiyor. Canlı oturumda bir kez denenmeli. |
| 275 | Stake Engine yükleyicisi yok | GEÇTİ | Kendi yükleme ekranımız var. "Stake Engine" yalnızca bir kod yorumunda geçiyor. |
| 213 | Özgün başlık | GEÇTİ | "ONE FALLS, TWO RISE": yasaklı kelime yok. |
| 217 | Uygunsuz içerik | İNSAN | Boyun kesme sahnesinde kan veya vahşet olmadığına bakılmalı. |
| 253 | Mevcut oyunlara benzememe | İNSAN | Logo, yaratık ve mekanik özgün; son karar inceleme ekibinde. |
| 242 | Bahis seviyeleri RGS'den | GEÇTİ | `betLevels` ve `defaultBetLevel` authenticate yanıtından alınıyor; uçlarda −/+ duruyor. |
| 187 | Aktif tur bahsi korunur | DÜZELTİLDİ | Yukarıda. |
| 219 | Para birimleri | GEÇTİ | Denendi: `$1.00`, `CA$10.00`, `¥10`, `10.00 SC`, `10.00 GC`. |
| 273 | Kuruş altı kazanç | DÜZELTİLDİ | `$0.005` doğru görünüyor. |
| 221 | 0x turda end-round yok | GEÇTİ | end-round yalnızca `round.active` olduğunda çağrılıyor. |
| 222 | Yetersiz bakiyede istek yok | GEÇTİ | Maliyet (bahis × mod çarpanı) istekten önce kontrol ediliyor. Space, otomatik oyun ve bonus aynı yoldan geçiyor. |
| 228 | Space spin atar | GEÇTİ | `window` dinleyicisi var, `preventDefault` çağrılıyor. Menü, panel veya açılış ekranı açıkken çalışmıyor. |
| 227 | Sayfa kaymaz | GEÇTİ | `html, body { overflow: hidden }`. |
| 104 | Otomatik oyun onaylı | GEÇTİ | Önce menü açılıyor, oyuncu 10–100 arasında seçiyor. |
| 31 | Yüksek maliyetli mod onaylı | GEÇTİ | Bonus 200x ve Süper 400x fiyatıyla onay penceresi açıyor. Ante (2x) eşiğin altında. |
| 107 | Ses kapatılabilir | GEÇTİ | Tüm ses ana bus'tan geçiyor; ses butonu her şeyi susturuyor. |
| 25 | RTP ve maks kazanç yazılı | GEÇTİ | Her mod %96,50, maks 50.000x; matematikle aynı. |
| 24 | Her sembolün kazancı | GEÇTİ | 8 sembol × 3/4/5/6 makara; Head Wild ve Scatter ayrıca anlatılıyor. |
| 26 | Kazanç oluşumu | GEÇTİ | Yollar (ways), tumble ve Head Wild çarpanı anlatılıyor. |
| 27 | Her mod ve maliyeti | GEÇTİ | 4 mod, `index.json` ile aynı. |
| 29 | Free spin ve yeniden tetikleme | GEÇTİ | 4 Scatter → 10, 5+ → Süper, bonusta 3+ → +5. |
| 235 | Her kontrol açıklanmış | DÜZELTİLDİ | Yukarıda. |
| 185 | Genel uyarı metni | DÜZELTİLDİ | Yukarıda. |
| 266 | Mystery Mode olasılıkları | N/A | Oyunda olasılık gösteren bir özellik yok. |
| 193/194/195 | Laptop, popout S/L, mobil | GEÇTİ | 11 boyutta (Engine'in 400×225, 800×450, 425×812 ölçüleri dahil) 44 ekran görüntüsü alındı: konsol hatası yok, taşma veya çakışma yok. |
| 223 | Çift dokunuşla yakınlaştırma kapalı | GEÇTİ | `maximum-scale=1, user-scalable=no` ve `touch-action: manipulation`. |
| 239/240 | İngilizce ve geçersiz dil | GEÇTİ | Tek dil İngilizce; bilinmeyen kod İngilizceye düşüyor. |
| 77/225/188 | Social mod kelimeleri | GEÇTİ | 37 yasaklı terimle otomatik tarandı: butonlar, kurallar, hata metinleri, onay ve replay metinleri. Sonuç temiz. |
| 78 | SC/GC ve `$` yok | GEÇTİ | Social metinlerde `$` geçmiyor. |
| 171–174 | Replay | GEÇTİ | Cüzdan çağrısı yok. Bahis, çarpan ve gerçek maliyet gösteriliyor. Tekrar izleme butonu var. Hata durumunda mesaj çıkıyor. |
| 243 | Replay 400×225 | GEÇTİ | Replay oyunla aynı yerleşimi kullanıyor; 400×225 temiz. |
| — | Yalnızca statik dosya | GEÇTİ | Paketin hiçbir dosyası dış adrese istek atmıyor. Vendor dosyalarındaki adresler yalnızca lisans yorumu. |

## Gönderim paketleri

GitHub reposunda **taslak release** olarak duruyor (Releases → "Aşama 6 — gönderim paketi"):

- **`one-falls-two-rise-math.zip`** (350 MB): `index.json`, 4 look-up tablosu ve 4 kitap dosyası. Stake panelinde **Math** bölümüne yüklenir.
- **`one-falls-two-rise-frontend.zip`** (14 MB): `index.html`, `css/`, `js/`, `vendor/` ve `assets/`. Stake panelinde **Frontend** bölümüne yüklenir.
  - Pakette olmayanlar: `tools/`, `demo/` ve geliştirme dosyaları.

## Senin yapacakların

1. PR'ı test et ve merge et.
2. Release'teki iki zip'i Stake paneline yükle: önce Math, sonra Frontend.
3. Panelden oyunu bir kez aç ve şunları dene:
   - **Spin:** gerçek oturumda play isteği (183).
   - **Kazanç sonrası yeniden yükleme:** kazanan bir turda sayfayı yenile; tur tamamlanmalı ve bahis aynı kalmalı (187).
   - **Görsel (217):** boyun kesme sahnesine bir kez bak.
4. İncelemeye gönder.
