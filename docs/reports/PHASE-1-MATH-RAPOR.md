# Aşama 1 – Matematik raporu

**Oyun:** ONE FALLS, TWO RISE (TessynLabs) · **Tarih:** 5 Aralık 2026 · **Dal:** `phase-1-math`

## Kısaca

- 4 modun hepsinde RTP **%96,50**.
- Studio'nun gönderim kontrollerinde **hiç sorun yok**. Risk kontrollerinin **hepsi her modda geçiyor** (SDK'da 6 grup, 16 ölçü). **Max bahis $1.000.**
- **Max win (50.000x) her modda ulaşılabilir.**
- Fiyatlar (onaylandı): **bonus 200x, süper bonus 400x.**
- **63 test** geçiyor. 500.000 kitabın hepsi bağımsız kontrolden hatasız geçti.

Sayılar tam boy simülasyondan: ana oyun 200.000, ante 200.000, bonus 50.000, süper 50.000 tur.

## Bu aşamada onaylanan değişiklikler (5 Aralık 2026)

1. **Kural 4 ve 6:** Ana oyunda zincir bitince yeniden büyüme, bonusta bir sonraki spinde. En fazla 3 baş, en fazla x64.
2. **T10:** Her sembol kazancı 0,1x'in katına yukarı yuvarlanır.
3. **Kural 8:** Bonusun ilk free spin'inde yaratık mutlaka uyanır (1–2 baş).
   - Önceden satın alınan bonusların %42'si 10x'in altında bitiyordu.
   - Başlar bonus boyunca kaybolmadığı için bonusun değeri ~2 katına çıktı.
4. **Kural 10:** Fiyatlar bonus 200x, süper bonus 400x. Süper bonus 3. maddeden etkilenmedi, zaten 3 başla başlıyor.

## Mod tablosu

Kazançlar baz bahsin katı olarak yazıldı (ante'de de).

| | Ana oyun | Ante | Bonus satın alma | Süper satın alma |
|---|---|---|---|---|
| Maliyet | 1x | 2x | 200x | 400x |
| RTP | %96,50 | %96,50 | %96,50 | %96,50 |
| Kazanç oranı (turun kazanma ihtimali) | %27,4 (3,6 turda 1) | %29,8 (3,4 turda 1) | %100 | %100 |
| Bonus | 470 spinde 1 | 470 spinde 1 | her tur | – |
| Süper bonus | 6.700 spinde 1 | 6.700 spinde 1 | – | her tur |
| Ortalama bonus kazancı | 218,5x | 218,5x | 192,0x | – |
| Ortalama süper kazancı | 388,4x | 388,5x | – | 384,0x |
| Max win (50.000x) | 5 milyonda 1 | 2,5 milyonda 1 | 50.000'de 1 | 25.000'de 1 |
| Standart sapma (maliyete göre) | 34,8 | 23,1 | 2,02 | 1,62 |
| Risk kontrolleri | 6/6 | 6/6 | 6/6 | 6/6 |

Ana oyunun RTP dağılımı: ana oyun kazançları 0,432 + bonus 0,465 + süper 0,058 + max win 0,010 = 0,965.

### Risk kontrolleri: değer / sınır

| Ölçü | Ana oyun | Ante | Bonus | Süper | Sınır |
|---|---|---|---|---|---|
| Standart sapma / maliyet | 34,8 | 23,1 | 2,02 | 1,62 | 60 |
| En kötü %0,1'lik turlar (CVaR) / maliyet | 589 | 417 | 28,1 | 24,1 | 700 |
| CVaR, mutlak | 589x | 834x | 5.620x | 9.648x | 50.000x |
| 40x maliyet ve üstünden gelen RTP | 0,80 | 0,73 | 0,006 | 0,005 | 0,90 |
| 10.000x ve üstünden gelen RTP | 0,013 | 0,010 | 0,006 | 0,008 | 0,80 |
| 5.000x ve üstü ihtimali | %0,00025 | %0,00025 | %0,026 | %0,19 | %5 |
| 50.000x ihtimali | %0,00002 | %0,00004 | %0,002 | %0,004 | %0,1 |

- En yakın sınırlar ana oyunda: CVaR sınırın %84'ü, "40x üstünden RTP" sınırın %88'i.
- Studio bu ölçüleri bizim yüklediğimiz lookup tablolarından hesaplıyor, yani bu sayılarla aynı çıkar.

## Ödeme tablosu (yol başına, bahis katı)

| Sembol | 3'lü | 4'lü | 5'li | 6'lı |
|---|---|---|---|---|
| H1 | 0,02 | 0,04 | 0,08 | 0,20 |
| H2 | 0,01 | 0,03 | 0,06 | 0,15 |
| H3 | 0,01 | 0,02 | 0,05 | 0,12 |
| H4 | 0,01 | 0,02 | 0,04 | 0,10 |
| L1 | 0,01 | 0,01 | 0,03 | 0,06 |
| L2 | 0,01 | 0,01 | 0,02 | 0,05 |
| L3 | 0,01 | 0,01 | 0,02 | 0,04 |
| L4 | 0,01 | 0,01 | 0,01 | 0,03 |

- Bir sembolün kazancı = yol başı ödeme × yol sayısı. Başlı yollarda yoldaki başların çarpanları toplanır (T2).
- Her sembol kazancı **0,1x'in katına yukarı yuvarlanır (T10)**: 0,12x → 0,2x, tek yollu 0,01x → 0,1x.
- Örnek: başsız, H1 ile dolu bir ızgara 15.625 yol × 0,20 = 3.125x öder.
- Tablo neden bu kadar küçük? 6×5 ızgarada 8 sembol her spinde çok yol üretiyor. Yol başına en az 0,1 ödeyen bir tablo, en düşük hâliyle bile oyunu fazla ödetiyordu: sadece başsız ana oyun spinleri bahsin %75'ini geri veriyordu.

## Seçilen ayarlar ve nedenleri

| Ayar | Değer | Neden |
|---|---|---|
| Ana oyun makarası (BR0) | 8 sembol neredeyse eşit, 2–3'lü yığınlar, şeritte 2 scatter | Kazanç oranı ~%27 |
| Free spin makarası (FR0) | 3–4'lü yığınlar, şeritte 1 scatter | Oynak; yeniden tetiklenme bonus başına ~%3–4 |
| Max win makarası (WCAP) | Uzun H1 dizileri | Sadece zorlanan max win turlarında kullanılıyor; mekanik aynı |
| Yaratık uyanması: ana oyun | %4 | GDD başlangıç değeri; ana oyun kazançlarının yarısından fazlası yaratıktan |
| Yaratık uyanması: ante | %14 | Ante'nin fazladan 1x'i %96,5 ile geri dönüyor (doğal ölçüm) |
| Yaratık uyanması: free spin | ilk spinde kesin, sonra %10 | Kural 8. İlk spin kesin olduğu için bu şans bonusun değerini az etkiliyor. Ana oyundaki %4'ten yüksek (boşluk kuralı 1) |
| 2 baş ihtimali | %25 | GDD başlangıç değeri |
| Bonus / süper sıklığı | 470'te 1 / 6.700'de 1 | Makaraların doğal sıklığına çok yakın (455'te 1 / 6.450'de 1); 4'e 5+ scatter oranı ~14'e 1 |
| Max win payı | ana ve ante %1, satın almalar %0,5 | T9: volatiliteyi yükseltiyor, bütün risk kontrolleri geçiyor |

## Fiyatlar

Bütün ağırlıklar 1 iken ölçülen ortalamalar, fiyat ≈ ortalama ÷ 0,965:

- **Bonus:** doğal ortalama 214,5x → 222x. Onaylanan fiyat **200x**. Tablo bonus satın almanın ortalamasını 192x'e çekiyor: büyük sonuçlar biraz seyrekleşiyor (~%10'luk eğim).
- **Süper bonus:** doğal ortalama 385,1x → 399x → **400x**.

## Bilmen gereken kararlar

1. **Ağırlık yöntemi: doğal ağırlık.** SDK'nın Rust optimizer'ı her kriterin içinde dağılımı baştan çiziyordu:
   - Ana oyunda bonusların %82'si 50–200x arasına sıkıştı.
   - 1.000x üstü bonuslar makaraların verdiğinden ~60 kat seyrekleşti.
   - Bu, T9'a (en yüksek volatilite) ve "mekanik aynı kalır" ilkesine ters.

   Bunun yerine `tools/natural_weights.py` yazdım:
   - Her kriterin sıklığını ve RTP payını hedeften alıyor.
   - Kriter içinde her turun simülasyondaki şansını koruyor.
   - Ortalamayı hedefe getirmek için yalnızca gereken kadar eğim veriyor.
   - Rust optimizer seçenek olarak duruyor: `run.py --weights optimizer`.
2. **0x biten bonus/süper kitaplara alınmadı.** Bir özellik hiç 0x bitmiyor. Bu bir olasılık seçimi, mekanik değişmedi.
3. **Bonus ve süper ayrı hedeflendi.** Ana oyunda tetiklenen süper, satın alınan süperle aynı değerde.
4. **Bonus sıklığını ağırlıklar belirliyor** (SDK'nın standart yöntemi). Seçilen sıklıklar makaraların doğal sıklığına çok yakın.
5. **Risk kontrol sayısı.** GDD ve talimatlarda "7 risk kontrolü" yazıyordu. Kullandığımız SDK'da 6 grup (16 ölçü) var, metinleri düzelttim.

## Sert değerlendirme

- **Bonus satın alma (200x):**
  - Çeyreği 28,5x'in, yarısı 83,5x'in altında bitiyor.
  - %19'u fiyatının onda birinin (20x) altında kalıyor. 100x'lik eski hâlde bu oran %42'ydi.
  - %27'si 200x'i, %2,8'i 1.000x'i geçiyor.
- **Süper bonus (400x):**
  - Yarısı 209x'in altında bitiyor.
  - %28'i 400x'i, %8'i 1.000x'i geçiyor.
  - %8'i fiyatının onda birinin altında kalıyor.
- **Ana oyun:**
  - 164 spinde bir 10x ve üstü.
  - 551 spinde bir 100x ve üstü.
  - ~8.800 spinde bir 1.000x ve üstü.
  - ~407.000 spinde bir 5.000x ve üstü.
- Oyun hâlâ ekstrem volatil, ama bonus artık boş geçmiyor: her bonus yaratığın uyanmasıyla başlıyor.

## Bağımsız kontrol

`tools/verify_books.py` oyunun kodunu hiç kullanmıyor. Kendi yol hesabı (T1, T2, T10), kendi tumble'ı (T5) ve kendi yeniden büyüme kuralıyla (T4) kitapları olaylardan yeniden oynatıyor.

- **500.000 kitabın hepsinde** şunlara bakıldı:
  - ödeme toplamları ve max win;
  - baş sayısı (en fazla 3) ve çarpanlar (x2–x64);
  - her yeniden büyüme (T4) ve bekleyen başlar;
  - bonusun ilk spininde kesin uyanma (Kural 8);
  - spin ve +5 sayıları;
  - bonus/süper eşleşmesi;
  - hiçbir özelliğin 0x bitmemesi.
- **16.096 kitap** baştan sona yeniden kuruldu: her tumble sonrası tahta, her kazancın yol sayısı ve tutarı, kesilen her baş ve patlayan her hücre ayrıca hesaplandı.
- Sonuç: **hata yok.**
- Kontrol SDK'da küçük bir hata da buldu: kazanç olayındaki `winWithoutMult` alanı aşağı kırpılıyordu (8,7x → 869). Ödemeleri etkilemiyordu. Oyun artık kendi, doğru yuvarlanan olayını kullanıyor.

## Nasıl üretildi, nasıl tekrar üretilir

`math-sdk/` klasöründen:

```
env/bin/python -m pytest games/one_falls_two_rise/tests -q
env/bin/python games/one_falls_two_rise/run.py --base 200000 --ante 200000 --bonus 50000 --super 50000
env/bin/python games/one_falls_two_rise/tools/lut_report.py
env/bin/python games/one_falls_two_rise/tools/natural_stats.py --spins 200000
env/bin/python games/one_falls_two_rise/tools/verify_books.py --replay 2000
```

- Tam boy çalıştırma bu makinede ~7 dakika sürüyor.
- GitHub'da **Math full run** iş akışı aynı işi yapıyor ve yükleme dosyalarını (`publish_files`) indirilebilir olarak veriyor.
- **Game tests** iş akışı her pull request'te testleri çalıştırıyor.
- Yüklenecek klasör: `math-sdk/games/one_falls_two_rise/library/publish_files` (kitaplar, lookup tabloları, `index.json`). Build çıktısı olduğu için git'te değil.

## Sonraki adım

Açık soru kalmadı. PR'ı onaylarsan Aşama 2'ye (arayüz) geçilir.
