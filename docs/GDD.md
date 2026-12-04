# ONE FALLS, TWO RISE — Oyun Tasarım Belgesi (GDD)

Stüdyo: TessynLabs · Platform: Stake Engine (Engine) · Kurallar kilitlendi: 4 Aralık 2026

> **Bölüm 1 ve 2, oyun sahibinin onayladığı metnin birebir kopyasıdır.** Hiçbir aşamada değiştirilemez,
> genişletilemez, yorumla yeni özellik eklenemez. Bölüm 3, belirsiz noktaların nasıl uygulanacağını tanımlar.
> Bölüm 4'teki değerler kural değil ayardır: matematik aşamasında önerilir ve onaya sunulur.

## 1. Kilitli kurallar (birebir)

1. Izgara: 6 sütun × 5 satır. Kazançlar soldan sağa yan yana gelen sütunlarla sayılıyor (15.625 yol). Kazanan semboller patlıyor, yenileri yukarıdan düşüyor (tumble). Wild en çok bu sistemde işe yarıyor.
2. Semboller: 8 normal sembol (4 düşük, 4 yüksek), Baş Wild ve Scatter.
3. Baş Wild: Yaratık başını ızgaraya indiriyor. Baş wild oluyor ve üstünde x2 çarpanla başlıyor.
4. Kes–çoğal kuralı: Baş bir kazanca katılırsa kesiliyor. Tumble bitince boyundan iki yeni baş çıkıyor, ikisi de kesilen başın çarpanının iki katını taşıyor (x2 kesildi → iki tane x4). Yeni başlar rastgele hücrelere iniyor. Kazanç olmazsa tur bitiyor.
5. Çarpanlar: Bir kazançta birden fazla baş varsa çarpanlar toplanıyor, çarpılmıyor. Çarpılırsa max win kontrolden çıkar.
6. Sınırlar: Aynı anda en fazla 8 baş olabiliyor. 8'e ulaşınca kesilen başın yerine tek baş çıkıyor ama çarpanı yine ikiye katlanıyor. Bir başın çarpanı en fazla x256 olabiliyor.
7. Ana oyun: Her spinde düşük bir ihtimalle yaratık uyanıp 1–2 baş indiriyor. Spin bitince her şey sıfırlanıyor; bu Engine'in "her bahis bağımsız" kuralının gereği.
8. Bonus: 4 scatter 10 free spin veriyor. Başlar ve çarpanları spinler arasında kalıyor: yaratıkta bekliyor, her spin başında yeniden iniyor. Bonus içinde 3 scatter +5 spin veriyor.
9. Süper bonus: 5 scatter ya da satın alma ile açılıyor. Kurallar aynı, ama yaratık 3 başla ve her biri x4 çarpanla başlıyor.
10. Modlar (toplam 4):
    * Ana oyun (1x)
    * Ante modu (2x bahis): ana oyunda baş inme ihtimali artıyor.
    * Bonus satın alma (~100x)
    * Süper bonus satın alma (~400x)

    Kesin fiyatlar matematik aşamasında çıkacak.
11. RTP: Bütün modlar %96,50. Engine'in istediği aralık %96,0–96,70, modlar arası fark da en fazla 0,5 puan; bu ikisinin içinde kalıyor.
12. Max win: 50.000x, ekstrem volatilite. Her modda ulaşılabilir olduğunu matematik aşamasında doğrulayacağız.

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
- **T4 – Aynı anda birden fazla kesim:** Kesilen başlar soldan sağa, yukarıdan aşağıya sırayla işlenir. Her biri, toplam canlı baş sayısı 8'i geçmeyecekse 2, geçecekse 1 yeni baş doğurur. Yeni başların çarpanı kesilen başınkinin 2 katıdır, en fazla x256 (x256'lık baş kesilirse yenileri de x256 olur).
- **T5 – Sabit başlar ve düşme (Boşluk kuralı 2):** Kesilmeyen başlar yerinde kalır. Aynı sütundaki diğer semboller başların hücrelerini atlayarak aşağı düşer; sütunun en üstte kalan boş hücrelerine yeni semboller gelir. Kesilen başın hücresi normal boş hücre gibi davranır.
- **T6 – Scatter:** Scatter ödeme yapmaz, patlamaz, ızgarada kalır. Sayım tumble zinciri bittiğinde ızgaradaki scatter sayısına göre yapılır: ana oyunda 4 scatter → bonus (10 free spin); 5 ya da daha fazla → süper bonus (10 free spin, Kural 9: "kurallar aynı"); bonus ve süper bonus içinde 3 ya da daha fazla → +5 spin.
- **T7 – Başların iniş zamanı:** Ana oyunda yaratık, spinin ilk ızgarası geldikten sonra ve kazanç hesabından önce uyanır; inen her baş x2'dir. Bonusta her free spin şöyle ilerler: yeni ızgara gelir → bekleyen başlar rastgele hücrelere iner → yaratığın uyanma şansı uygulanır (1–2 yeni x2 baş, 8 sınırı içinde) → kazanç hesabı ve tumble zinciri. Bonus bitince başlar silinir.
- **T8 – Max win:** Turun toplam kazancı 50.000x'e ulaştığı anda kazanç 50.000x'te sabitlenir ve tur biter; kalan free spin'ler oynanmaz. Engine, max win'in oyun kurallarında yazmasını zorunlu tutar.
- **T9 – "Ekstrem volatilite" (Kural 12):** Engine matematik yüklenirken her mod için 7 risk kontrolü yapar (volatilite, kuyruk riski, büyük kazanç sıklığı vb.). Aşılan her kontrol, oyunun izin verilen maksimum bahsini düşürür (0 ihlal: $1.000, 1 ihlal: $500, 2 ihlal: $300…). Bu yüzden "ekstrem volatilite", **her modda 7 kontrolün hepsini geçen en yüksek volatilite** olarak uygulanır.

## 4. Ayarlar (kural değil — matematik aşamasında önerilir, onaya sunulur)

- Ödeme tablosu: 3, 4, 5 ve 6 sütunluk kazançlar. Değer sırası sembol adlarındaki gibidir: h1 kılıç en yüksek → h2 yumurta → h3 yakut → h4 kadeh → l1 diş → l2 pençe → l3 pul → l4 boynuz en düşük.
- Makara dizilimleri (sembol ve scatter sıklıkları), ana oyun ve free spin için.
- Yaratığın uyanma şansları: ana oyun, ante modu (daha yüksek), free spin (ana oyundakinden yüksek); 1 baş / 2 baş oranı.
- Bonus ve süper bonus satın alma fiyatları (~100x ve ~400x civarı; kesin değer matematikten çıkar).

## 5. Engine kuralları (dış kaynak, Aralık 2026)

- RTP her modda %96,0–96,70 arasında olmalı; modlar arası fark ana oyuna göre en fazla 0,5 puan. Hedef: her mod %96,50.
- En fazla 20 mod; en ucuz mod 1x ana oyun olmalı; ana oyunun standart sapması en az 0,6 olmalı.
- Engine'e her bahis bağımsızdır: jackpot, gamble, devam ettirme ya da erken nakde çevirme olamaz.
- Oyun kuralları ekranında her modun maliyeti, RTP'si ve max win'i açıkça yazmalı; tüm sembol ödemeleri gösterilmeli.
- Studio risk kontrolleri ve gönderim limitleri: `math-sdk/utils/rgs_verification.py` (`SUBMISSION_LIMITS`, `RISK_CHECKS`).

Kaynaklar: stake-engine.com/docs/approval-guidelines (Math verification, Front-end communication, General requirements), stakeengine.github.io/docs/faq/math/rtp-variation-side-bets, `math-sdk/utils/rgs_verification.py`.
