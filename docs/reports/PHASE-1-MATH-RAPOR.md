# Aşama 1 – Matematik raporu

**Oyun:** ONE FALLS, TWO RISE (TessynLabs) · **Tarih:** 5 Aralık 2026 · **Dal:** `phase-1-math`

## Kısaca

- 4 modun hepsinde RTP **%96,50**.
- Studio'nun gönderim kontrollerinde **hiç sorun yok**. Risk kontrollerinin **hepsi her modda geçiyor** (SDK'da 6 grup, 16 ölçü). **Max bahis $1.000.**
- **Max win (50.000x) her modda ulaşılabilir.**
- Fiyat önerisi: **bonus 100x, süper bonus 400x.**
- **61 test** geçiyor. 500.000 kitabın hepsi bağımsız kontrolden hatasız geçti.

Sayılar tam boy simülasyondan: ana oyun 200.000, ante 200.000, bonus 50.000, süper 50.000 tur.

## Mod tablosu

Kazançlar baz bahsin katı olarak yazıldı (ante'de de).

| | Ana oyun | Ante | Bonus satın alma | Süper satın alma |
|---|---|---|---|---|
| Maliyet | 1x | 2x | 100x | 400x |
| RTP | %96,50 | %96,50 | %96,50 | %96,50 |
| Kazanç oranı (turun kazanma ihtimali) | %27,6 (3,6 turda 1) | %30,0 (3,3 turda 1) | %100 | %100 |
| Bonus | 245 spinde 1 | 245 spinde 1 | – | her tur |
| Süper bonus | 3.400 spinde 1 | 3.400 spinde 1 | – | her tur |
| Ortalama bonus kazancı | 99,7x | 99,7x | 96,0x | – |
| Ortalama süper kazancı | 382,2x | 382,2x | – | 384,0x |
| Max win (50.000x) | 5 milyonda 1 | 2,5 milyonda 1 | 100.000'de 1 | 25.000'de 1 |
| Standart sapma (maliyete göre) | 33,5 | 22,8 | 3,05 | 1,66 |
| Risk kontrolleri | 6/6 | 6/6 | 6/6 | 6/6 |

Ana oyunun RTP dağılımı: ana oyun kazançları 0,436 + bonus 0,407 + süper 0,112 + max win 0,010 = 0,965.

### Risk kontrolleri: değer / sınır

| Ölçü | Ana oyun | Ante | Bonus | Süper | Sınır |
|---|---|---|---|---|---|
| Standart sapma / maliyet | 33,5 | 22,8 | 3,05 | 1,66 | 60 |
| En kötü %0,1'lik turlar (CVaR) / maliyet | 565 | 408 | 48,6 | 25,9 | 700 |
| CVaR, mutlak | 565x | 816x | 4.858x | 10.372x | 50.000x |
| 40x maliyet ve üstünden gelen RTP | 0,78 | 0,72 | 0,03 | 0,01 | 0,90 |
| 10.000x ve üstünden gelen RTP | 0,010 | 0,010 | 0,005 | 0,011 | 0,80 |
| 5.000x ve üstü ihtimali | %0,00016 | %0,00020 | %0,029 | %0,22 | %5 |
| 50.000x ihtimali | %0,00002 | %0,00004 | %0,001 | %0,004 | %0,1 |

En yakın sınırlar ana oyunda: CVaR sınırın %81'i, "40x üstünden RTP" sınırın %87'si. İkisi de güvenli tarafta.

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
| Free spin makarası (FR0) | 3–4'lü yığınlar, şeritte 1 scatter | Daha oynak; yeniden tetiklenme bonus başına ~%3–4 |
| Max win makarası (WCAP) | Uzun H1 dizileri | Sadece zorlanan max win turlarında kullanılıyor; mekanik aynı |
| Yaratık uyanması: ana oyun | %4 | GDD başlangıç değeri; ana oyun kazançlarının yarısından fazlası yaratıktan |
| Yaratık uyanması: ante | %14 | Ante'nin fazladan 1x'i %96,5 ile geri dönüyor (doğal ölçüm) |
| Yaratık uyanması: free spin | %19 | Bonusun doğal ortalaması ~100x, fiyat 100x |
| 2 baş ihtimali | %25 | GDD başlangıç değeri |
| Bonus / süper sıklığı | 245'te 1 / 3.400'de 1 | 4 scatter'ın 5+ scatter'a doğal oranı ~14'e 1 |
| Max win payı | ana ve ante %1, satın almalar %0,5 | T9: volatiliteyi yükseltiyor, bütün risk kontrolleri geçiyor |

## Fiyat önerisi

Bütün ağırlıklar 1 iken ölçülen ortalamalar, fiyat ≈ ortalama ÷ 0,965:

- **Bonus:** 99,7x → 103x → **100x** öneriyorum. Hedefe göre fark %3, ±%30 sınırının çok içinde.
- **Süper bonus:** 387,6x → 402x → **400x** öneriyorum. Fark %0,4.

## Bilmen gereken kararlar

1. **T10 yuvarlama.** Engine her ödemenin 0,1x'in katı olmasını istiyor. Tablo 0,01 adımla yazıldı ve her sembol kazancı 0,1x'in katına yukarı yuvarlanıyor. Oyuncunun lehine, RTP'ye dahil, GDD'ye T10 olarak eklendi.
2. **Ağırlık yöntemi: doğal ağırlık.** SDK'nın Rust optimizer'ını denedim. Optimizer her kriterin içinde dağılımı baştan çiziyor:
   - Ana oyunda bonusların %82'si 50–200x arasına sıkıştı.
   - 1.000x üstü bonuslar makaraların verdiğinden ~60 kat seyrekleşti.
   - Bu, T9'a (en yüksek volatilite) ve "mekanik aynı kalır" ilkesine ters.

   Bunun yerine `tools/natural_weights.py` yazdım:
   - Her kriterin sıklığını ve RTP payını hedeften alıyor.
   - Kriter içinde her turun simülasyondaki şansını koruyor.
   - Ortalamayı hedefe getirmek için yalnızca gereken kadar, çok küçük bir eğim veriyor.
   - Rust optimizer seçenek olarak duruyor: `run.py --weights optimizer`.
3. **0x biten bonus/süper kitaplara alınmadı.** Ağırlıklar 1 iken bonusların ~%2'si 0x bitiyordu. Oyunda bir özellik artık hiç 0x bitmiyor. Bu bir olasılık seçimi, mekanik değişmedi.
4. **Bonus ve süper ayrı hedeflendi.** Ana oyunda tetiklenen süper, satın alınan süperle aynı değerde (382x / 384x).
5. **Bonus sıklığını ağırlıklar belirliyor** (SDK'nın standart yöntemi). Makaralar tek başına ana oyunda ~455 spinde bir bonus verirdi. Tablo 245'te bir veriyor. Her tur yine kurallara uygun bir sonuç.
6. **Risk kontrol sayısı.** GDD ve talimatlarda "7 risk kontrolü" yazıyordu. Kullandığımız SDK'da 6 grup (16 ölçü) var, metinleri düzelttim.

## Sert değerlendirme

- **Bonus satın alma çok sert.**
  - Çeyreği 2,1x'in altında, yarısı 17,7x'in altında bitiyor. %42'si 10x'in altında.
  - 100x'i geçenler %21,6, 1.000x'i geçenler %1,3.
  - Sebep: bonus başsız başlıyor (boşluk kuralı 4) ve yaratık her free spin'de %19 ihtimalle uyanıyor. 10 spinin hiçbirinde uyanmama ihtimali %12.
  - Ortalamayı nadir gelen büyük bonuslar taşıyor.
- **Süper daha dengeli.** Yarısı 208x'in altında, %28'i 400x'i, %8'i 1.000x'i geçiyor.
- **Ana oyun:**
  - 148 spinde bir 10x ve üstü.
  - 545 spinde bir 100x ve üstü.
  - ~9.550 spinde bir 1.000x ve üstü.
  - ~630.000 spinde bir 5.000x ve üstü.
- Bu, GDD'deki "ekstrem volatilite"nin karşılığı. Oyuncu tarafında bonusların sık sık az ödemesi şikâyet konusu olabilir.

## Bağımsız kontrol

`tools/verify_books.py` oyunun kodunu hiç kullanmıyor. Kendi yol hesabı (T1, T2, T10), kendi tumble'ı (T5) ve kendi yeniden büyüme kuralıyla (T4) kitapları olaylardan yeniden oynatıyor.

- **500.000 kitabın hepsinde** şunlara bakıldı:
  - ödeme toplamları ve max win;
  - baş sayısı (en fazla 3) ve çarpanlar (x2–x64);
  - her yeniden büyüme (T4) ve bekleyen başlar;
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

- Tam boy çalıştırma bu makinede ~6,5 dakika sürdü.
- GitHub'da **Math full run** iş akışı aynı işi yapıyor ve yükleme dosyalarını (`publish_files`) indirilebilir olarak veriyor.
- **Game tests** iş akışı her pull request'te testleri çalıştırıyor.
- Yüklenecek klasör: `math-sdk/games/one_falls_two_rise/library/publish_files` (kitaplar, lookup tabloları, `index.json`). Build çıktısı olduğu için git'te değil.

## Sahibine sorular

1. **T10'u onaylıyor musun?** Her sembol kazancı 0,1x'in katına yukarı yuvarlanıyor.
2. **Fiyatlar 100x / 400x olsun mu?**
3. **Ağırlık yöntemi:**
   - Doğal ağırlık (önerim): mekaniğe sadık, büyük bonuslar mümkün, bonuslar sert.
   - Rust optimizer: bonuslar daha düzgün, 1.000x üstü bonus neredeyse yok.
4. **Bonusun sertliği kalsın mı?**
   - (a) Olduğu gibi kalsın.
   - (b) Free spin uyanma şansı artsın, free spin makarası cimrileşsin. Kurallar aynı kalır, sadece ayar değişir. Süper fiyatı da kayabilir.
   - (c) İlk free spin'de yaratık garanti uyansın. Bu bir kural değişikliği, karar senin.

Onayından sonra Aşama 2'ye geçilir.
