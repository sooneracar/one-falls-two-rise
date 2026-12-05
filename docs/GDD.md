# ONE FALLS, TWO RISE — Oyun Tasarım Belgesi (GDD)

Stüdyo: TessynLabs · Platform: Stake Engine (Engine) · Kurallar kilitlendi: 4 Aralık 2026 · Değişiklik: 5 Aralık 2026 (Kural 4, 6, 8 ve 10, bkz. §1a)

> **Bölüm 1 ve 2, oyun sahibinin onayladığı metnin birebir kopyasıdır.** Yalnızca oyun sahibinin onayıyla değişir
> (her değişiklik §1a'da eski metniyle birlikte kayıtlıdır); genişletilemez, yorumla yeni özellik eklenemez.
> Bölüm 3, belirsiz noktaların nasıl uygulanacağını tanımlar. Bölüm 4'teki değerler kural değil ayardır:
> matematik aşamasında önerilir ve onaya sunulur.

## 1. Kilitli kurallar (birebir)

1. Izgara: 6 sütun × 5 satır. Kazançlar soldan sağa yan yana gelen sütunlarla sayılıyor (15.625 yol). Kazanan semboller patlıyor, yenileri yukarıdan düşüyor (tumble). Wild en çok bu sistemde işe yarıyor.
2. Semboller: 8 normal sembol (4 düşük, 4 yüksek), Baş Wild ve Scatter.
3. Baş Wild: Yaratık başını ızgaraya indiriyor. Baş wild oluyor ve üstünde x2 çarpanla başlıyor.
4. Kes–çoğal kuralı: Baş bir kazanca katılırsa kesiliyor. Tumble zinciri bitince kesilen her başın yerine boyundan iki yeni baş çıkıyor, ikisi de kesilen başın çarpanının iki katını taşıyor (x2 kesildi → iki tane x4). Ana oyunda yeni başlar hemen rastgele hücrelere iniyor; kazanç olursa zincir devam ediyor, kazanç olmazsa tur bitiyor. Bonusta yeni başlar yaratıkta bekliyor ve bir sonraki free spin'in başında iniyor.
5. Çarpanlar: Bir kazançta birden fazla baş varsa çarpanlar toplanıyor, çarpılmıyor. Çarpılırsa max win kontrolden çıkar.
6. Sınırlar: Aynı anda en fazla 3 baş olabiliyor. 3'e ulaşınca kesilen başın yerine tek baş çıkıyor ama çarpanı yine ikiye katlanıyor. Bir başın çarpanı en fazla x64 olabiliyor.
7. Ana oyun: Her spinde düşük bir ihtimalle yaratık uyanıp 1–2 baş indiriyor. Spin bitince her şey sıfırlanıyor; bu Engine'in "her bahis bağımsız" kuralının gereği.
8. Bonus: 4 scatter 10 free spin veriyor. Bonusun ilk free spin'inde yaratık mutlaka uyanıyor ve 1–2 baş indiriyor. Başlar ve çarpanları spinler arasında kalıyor: yaratıkta bekliyor, her spin başında yeniden iniyor. Bonus içinde 3 scatter +5 spin veriyor.
9. Süper bonus: 5 scatter ya da satın alma ile açılıyor. Kurallar aynı, ama yaratık 3 başla ve her biri x4 çarpanla başlıyor.
10. Modlar (toplam 4):
    * Ana oyun (1x)
    * Ante modu (2x bahis): ana oyunda baş inme ihtimali artıyor.
    * Bonus satın alma (200x)
    * Süper bonus satın alma (400x)

    Fiyatlar matematik aşamasında çıktı (5 Aralık 2026, bkz. §1a).
11. RTP: Bütün modlar %96,50. Engine'in istediği aralık %96,0–96,70, modlar arası fark da en fazla 0,5 puan; bu ikisinin içinde kalıyor.
12. Max win: 50.000x, ekstrem volatilite. Her modda ulaşılabilir olduğunu matematik aşamasında doğrulayacağız.

## 1a. Değişiklik kaydı

**5 Aralık 2026 — Kural 4 ve 6, oyun sahibinin onayıyla.** Matematik aşamasındaki simülasyonlar eski metinle dengeli
bir matematik kurulamadığını gösterdi. Kesilen her başın yerine aynı tumble içinde yenisi geldiği için spin içinde baş
sayısı hiç azalmıyordu: 3 baş varken düşüşlerin %97'si, 8 baş varken %99,8'i yeni kazanç getiriyor, zincir bitmiyordu.
Ayrıca 8 baş varken tek bir değerlendirme normal ızgaranın ~1.000 katı ödüyordu. Yeni metinle yapılan ön hesapta bonus
~100x, süper bonus ~400x fiyata oturdu ve Engine'in risk kontrolleri 4 modun hepsinde geçti.

- Eski Kural 4: "Kes–çoğal kuralı: Baş bir kazanca katılırsa kesiliyor. Tumble bitince boyundan iki yeni baş çıkıyor, ikisi de kesilen başın çarpanının iki katını taşıyor (x2 kesildi → iki tane x4). Yeni başlar rastgele hücrelere iniyor. Kazanç olmazsa tur bitiyor."
- Eski Kural 6: "Sınırlar: Aynı anda en fazla 8 baş olabiliyor. 8'e ulaşınca kesilen başın yerine tek baş çıkıyor ama çarpanı yine ikiye katlanıyor. Bir başın çarpanı en fazla x256 olabiliyor."
- Not: Eski Kural 4'teki "Tumble bitince" ifadesi ilk uygulamada "her düşüşten sonra" diye yorumlanmıştı. Yeni metin bunu "tumble zinciri bitince" olarak netleştirir.

**5 Aralık 2026 — Kural 8 ve 10, oyun sahibinin onayıyla.** Bonus başsız başladığı için simülasyonda satın alınan
bonusların %42'si 10x'in altında, çeyreği 2x'in altında bitiyordu (yaratık bazı bonuslarda geç uyanıyor ya da hiç
uyanmıyordu). Bonusun ilk free spin'inde yaratığın mutlaka uyanması eklendi. Başlar bonus boyunca kaybolmadığı için bu,
bonusun ortalamasını ~100x'ten ~210x'e çıkardı; fiyat buna göre 200x oldu. Süper bonus etkilenmedi (3 başla başlıyor),
fiyatı 400x.

- Eski Kural 8: "Bonus: 4 scatter 10 free spin veriyor. Başlar ve çarpanları spinler arasında kalıyor: yaratıkta bekliyor, her spin başında yeniden iniyor. Bonus içinde 3 scatter +5 spin veriyor."
- Eski Kural 10 (fiyatlar): "Bonus satın alma (~100x) · Süper bonus satın alma (~400x) · Kesin fiyatlar matematik aşamasında çıkacak."

## 2. Boşluk kuralları (birebir)

1. Normal bonusta ilk başlar nereden gelecek? Önerim: Bonus başsız başlar. Her free spin'de yaratığın uyanma ihtimali ana oyundakinden yüksek olur.
2. Tumble sırasında baş aşağı düşer mi? Önerim: Düşmez. Boyun tuttuğu için kesilene kadar kendi hücresinde kalır.
3. Yeni başlar nereye iner? Önerim: Scatter'ın ya da başka bir başın olduğu hücreye inmez.
4. Ana oyunda bonus tetiklendiği anda ızgarada canlı baş varsa ne olur? Önerim: Bonusa taşınmaz. Bonus kendi kurallarıyla başlar.

## 3. Teknik netleştirmeler (uygulama biçimi)

Bölüm 1–2'nin açık bırakmadığı ama kodun bilmek zorunda olduğu noktalar. Yeni özellik değildir.

- **T1 – Başın yerine geçtiği semboller:** Baş, scatter dışındaki 8 sembolün hepsinin yerine geçer; 1. sütunda da geçer. Bir yolun ödeme yapması için içinde o sembolden en az 1 gerçek sembol bulunmalıdır. Yalnızca başlardan oluşan yol ödeme yapmaz (yoksa aynı yol 8 sembolün hepsi için ayrı ayrı ödenirdi).
- **T2 – Kural 5'in uygulanışı:** Çarpan her kazanan yol için ayrı hesaplanır. Yolda baş varsa o yolun ödemesi, yoldaki başların çarpanlarının **toplamıyla** çarpılır (x4 + x8 = x12). Yolda baş yoksa çarpan x1'dir. Bir baş yalnızca içinden geçen yolları etkiler.
- **T3 – Kesilme anı:** Ödeme yapan herhangi bir yolda yer alan her baş, o tumble adımında kesilir. Birden fazla kazançta yer alsa da bir kez kesilir.
- **T4 – Yeni baş sayısı (Kural 4 ve 6):** Kesilen başlar kesilme sırasıyla işlenir (her tumble adımında soldan sağa, yukarıdan aşağıya). Sayımda o anda yaşayan bütün başlar dahildir: ızgarada kalanlar, yaratıkta bekleyenler ve sırası henüz gelmemiş kesik başlar. Toplam 3'ü geçmeyecekse kesilen baş 2, geçecekse 1 yeni baş doğurur. Böylece toplam hiçbir zaman 3'ü geçmez ve kesilen her başın yerine en az bir baş çıkar. Yeni başların çarpanı kesilen başınkinin 2 katıdır, en fazla x64 (x64'lük baş kesilirse yenileri de x64 olur).
- **T5 – Sabit başlar ve düşme (Boşluk kuralı 2):** Kesilmeyen başlar yerinde kalır. Aynı sütundaki diğer semboller başların hücrelerini atlayarak aşağı düşer; sütunun en üstte kalan boş hücrelerine yeni semboller gelir. Kesilen başın hücresi normal boş hücre gibi davranır.
- **T6 – Scatter:** Scatter ödeme yapmaz, patlamaz, ızgarada kalır. Sayım tumble zinciri bittiğinde ızgaradaki scatter sayısına göre yapılır: ana oyunda 4 scatter → bonus (10 free spin); 5 ya da daha fazla → süper bonus (10 free spin, Kural 9: "kurallar aynı"); bonus ve süper bonus içinde 3 ya da daha fazla → +5 spin.
- **T7 – Zamanlama (Kural 4, 7, 8):**
  - Ana oyun: ilk ızgara → yaratığın uyanma şansı (1–2 x2 baş, 3 sınırı içinde) → tumble zinciri: ödeyen yollardaki başlar kesilip ızgaradan çıkar, zincir sürerken yeni baş inmez → zincir bitince kesilenlerin yerine yeni başlar rastgele hücrelere iner → kazanç olursa yeni bir zincir başlar; bu döngü yeni başlar kazanç getirmeyene kadar sürer → spin biter, başlar silinir.
  - Bonus: yeni ızgara → yaratıkta bekleyen başlar rastgele hücrelere iner → yaratığın uyanma şansı (1–2 yeni x2 baş, 3 sınırı içinde; ilk free spin'de kesin uyanır, süper bonusta 3 baş zaten olduğu için yeni baş inmez) → tumble zinciri: kesilen başlar ızgaradan çıkar, o spinde yeni baş inmez → spin bitince ızgarada kalan başlar ve kesilenlerin yerine çıkan yeni başlar yaratıkta bekler, bir sonraki free spin'in başında iner. Bonus bitince başlar silinir.
- **T8 – Max win:** Turun toplam kazancı 50.000x'e ulaştığı anda kazanç 50.000x'te sabitlenir ve tur biter; kalan free spin'ler oynanmaz. Engine, max win'in oyun kurallarında yazmasını zorunlu tutar.
- **T9 – "Ekstrem volatilite" (Kural 12):** Engine matematik yüklenirken her mod için risk kontrolleri yapar (SDK'da 6 grup, 16 ölçü: en büyük kazanç, maliyet, volatilite, en kötü %0,1'lik turlar, kuyruk riski, büyük kazanç sıklığı). Aşılan her kontrol, oyunun izin verilen maksimum bahsini düşürür (0 ihlal: $1.000, 1 ihlal: $500, 2 ihlal: $300…). Bu yüzden "ekstrem volatilite", **her modda bütün risk kontrollerini geçen en yüksek volatilite** olarak uygulanır.
- **T10 – Kazançların yuvarlanması (Engine kuralı):** Engine her turun ödemesini 0,1x'in katı olarak ister. Ödeme tablosu yol başına 0,01 hassasiyetle tanımlanır ve her sembol kazancı 0,1x'in katına yukarı yuvarlanır (örnek: 0,12x → 0,2x). Böylece her kazanç en az 0,1x olur ve tur toplamı her zaman 0,1x'in katıdır. Yuvarlama oyuncunun lehinedir ve RTP hesabına dahildir. Oyun kuralları ekranında belirtilir.

## 4. Ayarlar (kural değil — matematik aşamasında önerilir, onaya sunulur)

- Ödeme tablosu: 3, 4, 5 ve 6 sütunluk kazançlar. Değer sırası sembol adlarındaki gibidir: h1 kılıç en yüksek → h2 yumurta → h3 yakut → h4 kadeh → l1 diş → l2 pençe → l3 pul → l4 boynuz en düşük.
- Makara dizilimleri (sembol ve scatter sıklıkları), ana oyun ve free spin için.
- Yaratığın uyanma şansları: ana oyun, ante modu (daha yüksek), free spin (ana oyundakinden yüksek); 1 baş / 2 baş oranı.
- Bonus ve süper bonus satın alma fiyatları: 200x ve 400x (Kural 10).
- Ödeme tablosu yol başına 0,01 hassasiyetle tanımlanır; sembol kazançları T10'a göre 0,1x'in katına yukarı yuvarlanır. (6×5 ızgarada 8 sembol her spinde ortalama 7–8 kazanan yol ürettiği için yol başına en az 0,1'lik bir tablo, en düşük hâlinde bile oyunu fazla ödetiyordu.)
- Başlangıç değerleri (simülasyonla ayarlanır): uyanma şansı ana oyunda ~%4, ante'de ~%15, free spin'de ~%15 (ana oyundakinden yüksek); 2 baş ihtimali ~%25; free spin makarasında scatter seyrek (yeniden tetiklenme spin başına ~%2–4).
- Matematik aşamasında seçilenler (5 Aralık 2026): uyanma şansı ana oyunda %4, ante'de %14, free spin'de %10 (ilk free spin'de kesin); 2 baş ihtimali %25. Ayrıntılar: docs/reports/PHASE-1-MATH-RAPOR.md.

## 5. Engine kuralları (dış kaynak, Aralık 2026)

- RTP her modda %96,0–96,70 arasında olmalı; modlar arası fark ana oyuna göre en fazla 0,5 puan. Hedef: her mod %96,50.
- En fazla 20 mod; en ucuz mod 1x ana oyun olmalı; ana oyunun standart sapması en az 0,6 olmalı.
- Engine'e her bahis bağımsızdır: jackpot, gamble, devam ettirme ya da erken nakde çevirme olamaz.
- Oyun kuralları ekranında her modun maliyeti, RTP'si ve max win'i açıkça yazmalı; tüm sembol ödemeleri gösterilmeli.
- Studio risk kontrolleri ve gönderim limitleri: `math-sdk/utils/rgs_verification.py` (`SUBMISSION_LIMITS`, `RISK_CHECKS`).

Kaynaklar: stake-engine.com/docs/approval-guidelines (Math verification, Front-end communication, General requirements), stakeengine.github.io/docs/faq/math/rtp-variation-side-bets, `math-sdk/utils/rgs_verification.py`.
