# Aşama 3 – Animasyon raporu

**Oyun:** ONE FALLS, TWO RISE · **Tarih:** 5 Aralık 2026 · **Dal:** `phase-3-animations`

## Kısaca

Turun her anı artık hareketli ve okunaklı. Yaratık boynuyla saldırıyor, kesilen baş ikiye ayrılıyor, çarpan yaratığa
uçup ikiye katlanıyor. Kazançlar, patlamalar, bonus girişi ve büyük kazançlar baştan yapıldı. Aşama 2'deki eksik de
giderildi: bonus satın alma panelinde bahis −/+ var. Matematik ve oyun mantığı değişmedi. Yalnızca görüntü değişti,
hepsi onaylı raster görsellerle.

## Yapılanlar

- **Bonus paneli:** kartların üstünde bahis −/+ ve güncel bahis var. 200x / 400x fiyatları bahisle birlikte
  değişiyor. En düşük ve en yüksek bahiste ilgili buton sönük oluyor.
- **Yaratık (`creature.js`):**
  - **Uyanma:** ekran kararıyor, gözler kapanıp parlayarak açılıyor, kıvılcımlar çıkıyor, ekran sarsılıyor.
  - **Baş saldırısı:**
    - Baş, gözlerin arasındaki karanlıktan çıkıp şaha kalkıyor.
    - Kavis çizerek hücresine atılıyor, pullu boynu arkasından uzanıyor.
    - Çarpınca ekran sarsılıyor, cam çatlıyor, kıvılcım ve toz çıkıyor, komşu semboller sarsılıyor.
    - Baş madalyona dönüşüyor, çarpan etiketi beliriyor, boyun karanlığa çekiliyor.
  - **Kesme:** altın bir kılıç izi madalyonu ikiye bölüyor, iki yarım savrulup düşüyor. Çarpan etiketi yaratığa uçuyor.
  - **Yeniden büyüme:** yaratıktaki her etiket bir girdapla ikiye bölünüyor ve çarpanı ikiye katlanıyor. 3 baş
    sınırında tek etiket çıkıyor. Ana oyunda yeni başlar hemen saldırıyor. Bonusta spin sonunda tahtada kalan başların
    etiketleri de yaratığa çıkıyor ve sıra büyükten küçüğe diziliyor.
- **Izgara (`scene.js`):**
  - **Düşüş:** sütun sütun önce eski semboller düşüyor, sonra yenileri iniyor. İnerken hafif ezilip esniyorlar.
  - **Scatter ve bekleme:** scatter inince parlıyor. Bonus ihtimali olan sütunlarda yeşil ışık yükseliyor, sütun bir
    süre bekliyor.
  - **Kazanç:** kazanan semboller öne çıkıp parlıyor, diğerleri kararıyor.
    - Tutar kazancın ortasında beliriyor.
    - Kazanca baş katıldıysa tutar önce çarpansız gösteriliyor. Sonra başların çarpanları tutara uçuyor ve tutar
      gerçek değerine sayıyor. Böylece başların ne yaptığı görünüyor.
  - **Patlama ve tumble:** kazananlar parlayıp kıvılcım ve tozla patlıyor. Kalanlar yerçekimiyle düşüyor, başlar
    yerinde kalıyor.
  - **Ortam:** arkada sis ve yükselen közler var. Gözler arada kırpıyor. Tahtadaki başlar ve scatter'lar hafifçe
    parlıyor.
- **Bonus:**
  - **Giriş:** scatter'lar sırayla girdapla parlıyor, ekran parlayıp sarsılıyor, arka plan bonus görünümüne geçiyor.
  - **Giriş kartı:** dönerek geliyor ve free spin sayısını sayıyor. Süper bonusta üç x4 baş karttan yaratığa uçuyor.
  - **Spinler:** sayaç her spinde nabız gibi atıyor, +5 spin sayacın altında patlıyor.
  - **Bitiş:** panel yukarıdan düşüp bonus toplamını sayıyor.
- **Büyük kazanç:** turun maliyetine göre hesaplanıyor (ana oyunda bahis, satın almada 200x/400x).
  - BIG 20x, MEGA 100x, EPIC 500x. Sayaç kademeleri tırmanıyor, her kademede vuruş ve kıvılcım fıskiyesi var.
  - Bonus bitiş panelinde kademe tutarın altında yazıyor.
  - Max win 50.000x'in kendi bandı var.
  - Para kaybettiren turda kutlama yok.
- **Hız:**
  - Turbo bütün animasyonları %40 süreye indiriyor.
  - Tur sırasında ekrana dokunmak (ya da boşluk tuşu) turun kalanını hızlandırıyor.
  - Sayaç ya da giriş kartı açıkken dokunmak sonuna atlatıyor.
- **WIN ve bakiye** alanları sayarak artıyor.
- **Ekranı döndürme:** tur bitene kadar o turun yerleşimi korunuyor, sonra yeni yerleşim kuruluyor. Butonlar ve tahta
  hiç birbirinden kaymıyor.

## Süreler (normal hız)

| Tur | Süre | Turbo |
|---|---|---|
| Kazançsız spin | ~1 sn | ~0,4 sn |
| Yaratık uyanıp 2 kez kesme ve büyüme olan ana spin (1,6x) | ~11,5 sn | ~4,9 sn |
| 15 free spin'lik bonus | ~1,5–2 dk | ~%40'ı |

Bunlara giriş kartının, bitiş panelinin ve büyük kazanç sayacının ekranda kalma süresi dahil. Dokununca kısalıyorlar.

## Kontroller

| Kontrol | Sonuç |
|---|---|
| 1.493 demo kitabı tahta modeliyle yeniden oynatıldı (`tools/replay_books.mjs`) | hepsi doğru |
| 8 görünüm: ana oyun, free spin ve yeni bahis butonlarıyla bonus paneli (`tools/check_views.py`) | konsol hatası yok, çakışan/taşan arayüz yok; bahis +1 adım sonrası fiyatlar doğru |
| Animasyon laboratuvarında (`tools/lab.html`) tek tek oynatılan turlar: 3 başlı ana spin, MEGA kazançlı ante, ana oyundan bonus, +5'li bonus, 3 kez +5'li süper bonus, max win | hatasız bitti; kareler yavaş çekimde tek tek incelendi |
| Turbo, dokunarak hızlandırma, sayacı atlama, tur ortasında ekranı döndürme | doğru |
| Akıcılık: grafik kartı olmayan, yazılımla çizen tarayıcıda 480×270 | ~55–60 kare/sn, büyük kazanç fıskiyesinde ~48 |

## Test linki

Telefon test sürümünü güncelledim, demo modunda çalışıyor. Link aynı, mesajda da var.
- Ana oyunu birkaç kez çevir.
- **BUY BONUS** ile bonus ya da süper bonus al.
- Bonus panelinde bahsi −/+ ile değiştirip fiyatlara bak.

## Dürüst notlar

- **Benim eklediklerim:** iki şey tamamen benim önerim. Biri EPIC WIN (500x) kademesi, öbürü dokununca hızlanma.
  İkisi de piyasadaki oyunlarda standart. İstemezsen ikisi de birer satırla kalkar.
- **Türetilmiş görsel:** boyun dokusundan bir kopya türettim (`creature/neck_rope.webp`, `tools/make_neck_rope.py`).
  Yeni bir çizim değil. Boyun boyunca tekrar edebilsin diye boyutu ayarlandı, kenarları yumuşatıldı ve
  yuvarlak görünsün diye kenarlara doğru koyulaştırıldı. Sadece pulların alt kısmı ve altın karın plakaları kullanıldı.
- **Akıcılık:** grafik kartsız bir sanal makinede ölçtüm. Gerçek telefonda daha iyi olmalı ama bir de senin
  telefonunda bakmak gerek.
- **Bonus giriş kartı:** hâlâ opak bir kare. Ama artık dönerek gelip gidiyor ve ızgarayı yaklaşık 2 saniye örtüyor.
- **Ekranı tur ortasında çevirince** o tur bitene kadar oyun küçük görünüyor. Bilerek böyle yaptım, yoksa
  animasyon yarıda bozulurdu.
- **Ses yok:** Aşama 4'te gelecek.
