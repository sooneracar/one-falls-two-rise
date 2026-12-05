# Aşama 4 – Ses ve müzik raporu

**Oyun:** ONE FALLS, TWO RISE · **Tarih:** 5 Aralık 2026 · **Dal:** `phase-4-sound`

## Kısaca

Oyunun her anı artık sesli: 3 müzik (OFTR_music_v1) ve 31 efekt (OFTR_sfx_v2), Aşama 3'teki animasyonlarla aynı
anda çalıyor. Ses aç/kapa butonu eklendi. Dosyalar teslim edildiği gibi kullanıldı, seviyeleri önceden dengelendiği
için hepsi 1.0'da.

## Yapılanlar

- **Ses motoru (`js/sound.js`):** kütüphane yok, doğrudan Web Audio.
  - Müzik ve efektler ayrı kanallarda.
  - Döngüler (müzik, bekleme, sayaç, mağara ortamı) yalnızca manifest'teki döngü noktaları arasında çalıyor, dikişsiz.
  - Tarayıcı destekliyorsa WebM (Opus), desteklemiyorsa MP3. Her dosya ayrı ayrı deneniyor.
  - Varyantlı seslerde (sembol inişi, patlama, tık, baş saldırısı) aynı varyant art arda gelmiyor, iniş, patlama ve
    tıkta hız ±%3 oynuyor.
- **Ne zaman ne çalıyor:**
  - **Ortam:** ilk dokunuşta mağara ortamı ve ana oyun müziği başlıyor (tarayıcılar ondan önce sese izin vermiyor).
  - **Spin ve butonlar:** spin taş kol sesi; satın alma onayı altın para sesi; diğer butonlar tık.
  - **Düşüş:**
    - her sütun inerken bir iniş sesi;
    - scatter'lar sırayla yükselen tonda (1., 2., 3. ve sonrası);
    - bonus ihtimali varken gerilim döngüsü, son sütun inince susuyor.
  - **Kazanç:** kazançta parıltı; başların çarpanı tutara geçerken çarpana göre yükselen "katlandı" sesi;
    patlamada kristal kırılması.
  - **Yaratık:** uyanınca hırıltı; baş çarpınca cam çatlama; kesmede altın kılıç ve ardından altın tozuna dönüşme
    sesi; yeniden büyümede çift kükreme ve her yeni etiket için çarpanına göre yükselen ses.
  - **Bonus ve süper bonus:**
    - bonus girişinin ve süper bonus girişinin kendi sesleri;
    - giriş kartıyla müzik bonus müziğine geçiyor;
    - +5 spin sesi;
    - bitiş panelinde zafer sesi; panelden sonra müzik ana oyuna dönüyor.
  - **Büyük kazanç:**
    - BIG / MEGA / EPIC ve max win sesleri;
    - sayaç dönerken para şıkırtısı döngüsü;
    - büyük kazançta müzik kısılıp kazanç müziği (win sting) çalıyor.
- **Ses butonu:** yatayda menü butonunun üstünde, dikeyde sağ altta. Bütün sesi bir dokunuşla kapatıp açıyor.
  Menü ve ayarlar Aşama 5'te.
- **Oyun gizlenince** (başka sekme, ekran kilidi) ses duruyor, geri gelince devam ediyor.
- **Yükleme:** oyun sesi beklemeden açılıyor.
  - Efektler ve ana müzik arka planda yükleniyor.
  - Bonus müziği ilk bonusta, scatter kutlaması sürerken yükleniyor.

## İkinci video (5 Aralık, sesli oynanış) ve düzeltmeler

- **"Bonusta oyun bir ara kendi kendine turbodaymış gibi hızlandı":** sebebi Aşama 3'te eklediğim "ekrana dokununca
  turun kalanını hızlandır" özelliğiydi.
  - Bonusta ekrana dokununca, sayaç ya da kart açık değilse, turun geri kalanı turbo hızında akıyordu.
  - Bu özelliği tamamen kaldırdım. Artık dokunmak (ya da boşluk tuşu) yalnızca açık olan sayacı ya da bonus kartını
    sonuna atlatıyor, başka hiçbir şeyi değiştirmiyor.
  - Hızı yalnızca turbo butonu değiştiriyor.
- **"Ekran açılınca ana müzik çalsın, sesi alttan hafifçe yükselsin":** ana müzik ve mağara ortamı oyun açılır açılmaz
  başlıyor ve sessizlikten 3 saniyede yükseliyor.
  - Tarayıcılar buna ancak oyunu açan sayfa oyuncunun tıklamasını oyuna aktardıysa izin veriyor. Stake'te oyunu
    açtığın tıklama bu izni verebiliyor.
  - İzin yoksa müzik ilk dokunuşta, yine aynı yumuşak yükselişle başlıyor. Claude içindeki test önizlemesi muhtemelen
    bu durumda.
- **Kayıtta benim fark ettiğim:** ses kaydında üst üste binen seslerde tepe seviyesi 38 kez 0 dBFS'yi hafifçe aştı (en
  fazla 1,08). Ana çıkışa bir sınırlayıcı (limiter) ekledim, artık kırpılma (cızırtı) olmuyor. Seslerin birbirine göre
  dengesi değişmedi.

## Kontroller

| Kontrol | Sonuç |
|---|---|
| 1.493 demo kitabı yeniden oynatıldı | hepsi doğru |
| 8 görünüm, yeni ses butonu dahil (`tools/check_views.py`) | hata yok, çakışma/taşma yok |
| Lab'de ana tur, MEGA kazançlı ante, +5'li bonus; her sesin zamanı olaylarla birlikte kaydedildi | 34 ses dosyası çözüldü (WebM); sesler doğru anda ve doğru sırada |
| Hareket eden (yeni olmayan) scatter tumble'da tekrar scatter sesi çalmıyor | doğru |

## Test linki

Test sürümü güncellendi (aynı link). Ses için ekrana bir kez dokun. Telefonun sesi açık olsun.

## Dürüst notlar

- **Kulakla dinleyemedim.** Burada hoparlör yok. Sesleri zamanlamaya göre yerleştirdim ve kayıtla kontrol ettim, ama
  dengeyi ve hissi ancak sen telefonda dinleyerek söyleyebilirsin. Fazla gelen ya da eksik kalan bir ses olursa söyle.
- **Bellek:** sesler çözülünce bellekte yer kaplıyor.
  - Ana müzik, ortam ve kazanç müziği toplam yaklaşık 50 MB, efektler yaklaşık 20 MB.
  - Bonus müziği ilk bonusta 28 MB daha ekliyor.
  - Bu, telefonlar için normal bir değer, ama eski bir telefonda da denemek iyi olur.
- **Ses başlamazsa:** test sürümü Claude içinde açılıyor. Orada tarayıcı sese izin vermezse oyunda sorun yok demektir.
  Stake'te oyun kendi sayfasında açılıyor. Yine de duymazsan haber ver.
- **Sessiz mod:** iPhone'da telefon sessizdeyse Web Audio sesi çıkmaz (Apple'ın kuralı). Android'de böyle bir sorun
  yok.
