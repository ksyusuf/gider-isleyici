# Kategorizasyon Mimarisi Yenileme: Planlama Görevi

> Bu dosya, proje sahibi ile yapılan uzun bir tasarım oturumunun çıktısıdır. Proje dizinindeki ajan olarak sen bu dosyayı okuyacak, projeyi analiz edecek ve mevcut sisteme entegrasyon için bir **uygulama planı** hazırlayacaksın.
>
> **Bu aşamada kod yazma, mevcut dosyaları değiştirme, Google Sheets'e veya canlı veriye dokunma.** Çıktın yalnızca plan dosyasıdır (bkz. Bölüm 11).
> Dil: kullanıcı Türkçe konuşur, plan ve sorular Türkçe olsun.

---

## 0. Görevin (özet)

1. Bu dosyayı baştan sona oku.
2. Proje dizinini keşfet: mimari, dosyalar, Telegram akışı, LLM çağrısı, prompt, araç (tool) şemaları, Google Sheets okuma/yazma kodu, Apps Script (GAS) projesi (varsa), testler.
3. Bu dosyadaki **"doğrulanacak"** işaretli iddiaları gerçek kodla karşılaştır. Bu dosyayı yazan oturum proje kodunu **görmedi**; yalnızca prompt şablonunu ve bir tablo dışa aktarımını (Excel) gördü. Çelişki bulursan kodu esas al ve plana not düş.
4. Bölüm 3-8'deki yeni tasarımı mevcut sisteme uygulamak için **adım adım bir plan** yaz.
5. Planın bir parçası olarak **kurulum fonksiyonlarını planla** (Bölüm 9). Bunlar yeni tabloları/kolonları/doğrulamaları Google Sheets'te kuracak Apps Script fonksiyonları olacak. Bu aşamada yazma, sadece planla.
6. Belirsizlikleri ve kullanıcı kararı gerektiren noktaları planın sonunda **"Kullanıcıya sorular"** başlığı altında topla.

**Kapsam dışı (şimdilik):** Eski verilerin (yaklaşık 3.200 satır) yeni sisteme uyarlanması. Bu, kullanıcıyla ayrı bir oturumda tartışılıp planlanacak. Ancak planın bu göçü **engellememeli** ve geçiş dönemini düşünmelidir (Bölüm 10).

---

## 1. Bağlam

### 1.1 Sistem (kullanıcıdan ve prompt dosyasından bilinenler)

- Kullanıcı Telegram'dan Türkçe doğal dille harcama mesajı gönderir (ör. "dün kafede 120 tl kahve içtim, bugün taksiye 250 tl verdim").
- Bir dil modeli mesajı ayrıştırır ve araç çağrılarıyla harcamaları kaydeder. Bilinen araçlar: `add_expenses`, `add_installment_expense`, `get_recent_expenses`, `sum_recent_expenses`.
- Prompt, JavaScript tarafında `SYSTEM_INSTRUCTION_TEMPLATE` adlı bir şablon dizgisi olarak yazılmış ve iki yer tutucu içeriyor: `{CATEGORY_DEFINITIONS}` ve `{MESSAGE_TIME}`. *(Doğrulanacak: şablonun gerçek konumu, `{CATEGORY_DEFINITIONS}`'ın nasıl üretildiği.)*
- Prompt'un gövdesi (tarih kuralları, tutar/döviz kuralları, taksit mantığı, "MANDATORY CLARITY RULE", alan kuralları) **büyük oranda doğru çalışıyor** ve özel olarak yeniden çalışılmayacak. Hedef **kategori doğruluğu**; prompt'un diğer kısımlarını gereksiz yere değiştirme.
- Veriler Google Sheets'te tutuluyor. Kullanıcı "Google Sheets GAS projesi" dediği için Apps Script bir bileşen olabilir. *(Doğrulanacak: Sheets'e yazma Python'dan API ile mi, GAS web uygulaması üzerinden mi yapılıyor?)*
- Proje dizini kullanıcının makinesinde `C:\Users\ksyus\Documents\Yazılımsal Projeler\PycharmProjects\gider-isleyici` altında.

### 1.2 Kullanıcı ve uzun vadeli hedef

- **Müslüman bir kullanıcı.** Zekat, fitre, kurban, sadaka/bağış, bayram harçlığı, iftar, düğün takısı gibi harcamalar sistemin olağan parçası. Kullanıcı **faiz ile işlem yapmaz**; faiz/gecikme faizi için kategori veya ayrıştırma gerekmiyor.
- **Bugün:** aile evinde yaşayan, geçmişte bazı dönemler kendi evinde yaşamış bir birey. Konut ve fatura giderleri şu an büyük ölçüde başkasının üzerinde olduğu için veride neredeyse yok.
- **Gelecek:** kendi evinde yaşayan, evin kazanç noktası ve harcama yapan bireyi olacak. Öngörülenler: evlilik masrafları, yeni ev kurulumu ve ev eşyaları, yeni araç alımları, çocuklar ve torunlar için harcamalar, eş için harçlık ve harcamalar, aile bireylerine maddi destek, dostlara karşılıksız borç.
- Sistem **60 yıllık** bireysel harcama kaydı ve analizi için tasarlanıyor. Bu yüzden kategoriler yaşam evresinden bağımsız ve kalıcı olmalı; insanlar, olaylar ve dönemler kategoriye gömülmemeli.
- **Küçük getiri işleri:** Kullanıcı ileride kendi işini kurmasa bile küçük pasif gelir/getiri işleri (ör. kişisel web sitesinden satış, bunun hosting ve reklam giderleri) yapabilir. Bu işlerin harcamalarını, işler belirli kazanç eşiklerine ulaşana kadar bu sistemde tutmak istiyor. Eşiği aşan model, ayrı bir iş/cari sistemine geçer ve harcamaları artık bu tabloya yazılmaz. Gelirler bu sistemde tutulmaz.
- Mevcut kategoriler ile LLM entegrasyonunun zamanı farklı olduğundan geçmiş veri yeni sisteme göre yeniden düzenlenecek. **Geriye dönük uyumluluk zorunlu değil.** Mevcut veri yalnızca genel fikir edinmek için kullanıldı.

### 1.3 Mevcut tablo yapısı (dışa aktarımdan gözlem, doğrulanacak)

- Sayfa adı: `GİDER VERİTABANI`, yaklaşık 3.180 satır, 11 sütun.
- Başlık satırı 2. satırda, veri 3. satırdan başlıyor; A-C sütunları boş, D1'de "Tüm Giderler" başlığı var. Kolonlar: `D: Tarih, E: Tutar, F: Firma, G: Tür, H: Malzeme, I: Açıklama`. J-K'nin içeriği bilinmiyor.
- Satırlar en yeni en üstte sıralı görünüyor (azalan tarih). *(Doğrulanacak: yeni satır üste mi ekleniyor, `get_recent_expenses` buna mı dayanıyor?)*
- Taksitli alımlar her taksit için ayrı satır olarak yazılıyor, açıklamada `(2/3)` gibi sayaç var ve ileri tarihli satırlar şimdiden eklenmiş (nakit akışı bazlı).
- Tutarlar nominal TL.

### 1.4 Eski veri analizinin bulguları (neden yenileme gerekiyor)

Mevcut 19 kategori (Giyim, Ev, Kişisel, Destek, Araç, Dijital, Yemek, Spor, Ulaşım, Cafe, Hastane, Elektronik, Eğitim, Fatura, Eğlence, Hediye, Kiralama, Kırtasiye, N.Ç) veride şu sorunları gösterdi:

| Bulgu | Veri |
|---|---|
| Market alışverişi "Ev" içinde | Ev'in 395 kaydının yaklaşık 230'u market/gıda (~39 bin TL). |
| "Kiralama" bir çöp kutusu | 86 kaydın yalnızca 11'i ev kirası. Gerisi otel, fatura, Superbox, e-sim, hosting, Spotify, otopark, aidat, scooter. |
| Araç'ın ~%60'ı aslında alım | 316 bin TL'nin ~190 bini motosiklet alımı/taksitleri. İşletme maliyeti analizi bozuluyor. |
| Fatura neredeyse boş | 1 kayıt. Su/doğalgaz Ev'de, telefon/internet Kiralama'da. |
| Aynı harcama farklı kategoride | Bayram harçlığı Destek/Hediye arasında, iftar Yemek/Cafe/Hediye/Ev arasında dağınık. |
| Aynı kişi için dağınık kategori | "Anne" geçen 33 kayıt Hediye/Destek/Ev/Giyim/... arasında; bu yüzden ayrı bir "Kişi" alanı gerekiyor. |
| Dinî harcamalar Destek içinde kaybolmuş | 16.000 TL zekat tek kayıt; sadaka/bağış kayıtları Destek altında, çoğunun Malzeme alanı boş. |
| Tutar yoğunluğu | En büyük %5 kayıt toplam tutarın %63'ünü, en büyük 300 kayıt %73'ünü oluşturuyor. |
| Veri kalitesi | Firma alanı %46 boş, Malzeme serbest metin ve tutarsız; bilgi çoğu zaman Açıklama'da. |
| N.Ç | 3 kayıt, 1.816 TL (2017-2019). Yeni sistemde yaprak değil; göçte kullanıcı karar verecek. |
| Nominal TL | 2017'de yıllık 846 TL, 2024'te ~316 bin TL. Reel karşılaştırma için endeks gerekiyor. |

---

## 2. Onaylanmış tasarım kararları

1. **`Tür` kolonunda yalnızca yaprak kategori bulunur.** Grup hiçbir satıra yazılmaz; `Kategoriler` tablosundaki yaprak → grup eşlemesinden türetilir. Böylece grupları sonradan değiştirmek veriye dokunmaz ve grup yaprakla çelişemez.
2. **Grup adı hiçbir yaprak adıyla aynı olamaz** (lookup/pivot çakışmasını önlemek için).
3. **Yaprak adları kalıcıdır** (bir kez seçilir, sonra değişmez). Virgül veya eğik çizgi içermez. Türkçe karakter kullanılabilir, ama `Zekat` bilinçli olarak `â` olmadan yazılır (eşleşme güvenliği).
4. **İlke:** Yaprak, 20 yıl sonra da anlamlı kalan bir **amaçtır**. İnsan, olay ve dönem yaprağa girmez:
   - ne için → `Tür` (yaprak)
   - kime → `Kişi`
   - hangi yaşam olayı → `Olay`
   - büyük/dayanıklı alım mı → `Büyük Alım` bayrağı
   - hangi yaşam evresi → **tarihten türetilir** (`Dönemler` tablosu)
   - hicri takvim dönemi → **tarihten türetilir** (`Takvim` tablosu)
5. **Kayıt anında yakalanması gerekenler** (sonradan geri doldurması zor): `Tür`, `Kişi`, `Olay`, `Büyük Alım`. **Tarihten türetilebilenler** (Dönem, Hicri dönem, Endeks) istediği an eklenir ve tüm geçmişe otomatik uygulanır.
6. **LLM yalnızca yaprağı seçer.** Grubu kod/tablo türetir. İki adımlı (önce grup sonra yaprak) LLM sınıflandırması yapılmayacak; hata birikir ve 29 yaprakta getirisi yok. Prompt'ta yapraklar grup başlıkları altında listelenebilir.
7. **Ana veri tablosu temiz ve yalnızca eklemeli (append-only) kalır** (bot satır ekler). Türetilmiş kolonlar (Grup, Dönem, Reel Tutar, Hicri dönem vb.) ayrı bir **Analiz** sayfasında hesaplanır.
8. **Destek tabloları** (toplam 5): `Kategoriler`, `Kişiler`, `Dönemler`, `Takvim`, `Endeks`. Gereksiz karmaşıklık istenmiyor; Firmalar, Malzeme sözlüğü, Bütçe, Para birimi tabloları **eklenmeyecek**. Ayar (eşik vb.) için ayrı tablo açma; Script Properties veya kod sabiti öner.
9. **"Büyük Alım" bayrağı**: araç, konut peşinatı, mobilya/beyaz eşya seti, cihaz gibi dayanıklı varlık alımlarını işaretler. Böylece "araç işletme maliyeti" (bayraksız) ve "toplam sahiplik maliyeti" (bayraklı dahil) ayrı sorgulanır. Güvenlik ağı olarak eşiğin üstünde olup bayrağı olmayan satırlar Analiz sayfasında vurgulanır.
10. **Faiz:** faiz/gecikme faizi için yaprak yok. Konut kredisi taksiti doğrudan `Konut Ödemesi` olarak girer, banka dökümüyle faiz ayrıştırması yapılmaz.
11. **Mehir ve alyans** ayrı yaprak değil: `Tören ve Organizasyon` + `Olay=Evlilik`, ayrıntı `Malzeme` alanında.
12. **Kandiller** için takvim kaydı tutulmayacak (tek günlük, gürültülü). Kandil lokması gibi harcamalar metinden kategorilenir.
13. **Küçük gelir faaliyetlerinin giderleri bu sistemde tutulur:** kullanıcının kişisel web sitesinden satış, reklam, hosting gibi küçük getiri işleri için yaptığı harcamalar `Gelir Faaliyeti` grubundaki tek yaprak olan **`Faaliyet Gideri`**'ne girer (Bölüm 3). Yaprak, "gelir elde etme amacı" gibi kalıcı bir **amaçtır**; belirli bir iş modeli veya proje adı yaprağa gömülmez. Hangi iş/model için yapıldığı Açıklama (`note`) alanına yazılır (Bölüm 4, kural 14).
14. **Gelir tarafı bu sistemde tutulmaz ve gelir tablosu eklenmez.** Kullanıcı, bir getiri modeli belirli kazanç eşiklerini aştığında o modelin tüm kayıtlarını ayrı bir iş/cari sistemine taşıyacak; o noktadan sonra o modelin harcamaları bu tabloya girmez. Bu sistem yalnızca eşiğe kadarki küçük harcamalar içindir. Birden fazla proje için ayrı yaprak, tablo veya proje kolonu **açılmayacak**; tek yaprak ve Açıklama alanındaki iş/model adı yeterlidir. Resmî belge/fatura takibi ve vergi yükümlülükleri bu sistemin kapsamında değildir.

---

## 3. Yeni kategori yapısı (29 yaprak, 10 grup)

> Tanımlar **taslaktır**; yaprak ve grup adları ise **kesindir**. Prompt'a uyarlarken tanımları netleştirebilirsin, ama adları değiştirme.

### Gıda
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Market** | Süpermarket, bakkal, manav, kasap, pazar, eve alınan gıda ve su, ekmek, toplu stok alışverişi. Tek tutarda karışık market alışverişi. | Hazır yemek/restoran (Yemek), kafe (Cafe). |
| **Yemek** | Restoran, lokanta, fast food, kurye yemek siparişi, dışarıdayken anlık tüketilen atıştırmalık/içecek, restoranda iftar. | Kafe mekânı (Cafe), eve alınan gıda (Market). |
| **Cafe** | Kafe/kahve zinciri/pastane-kafe mekânında yapılan her harcama, ürün ne olursa. (Mekân belirleyicidir.) | Restoran (Yemek). |

### Konut
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Konut Ödemesi** | Kira, aidat, konut kredisi taksiti, konut peşinatı. | Fatura, ev eşyası. |
| **Fatura** | Elektrik, su, doğalgaz, internet, mobil hat, telefon, TV/altyapı sağlayıcı faturaları (hat/altyapı sağlayıcı). | Yazılım/içerik platformu abonelikleri (Dijital). |
| **Ev Eşyası** | Mobilya, beyaz eşya, klima, robot süpürge, ev tekstili, mutfak gereçleri, dekorasyon, aydınlatma armatürü. | Bilgisayar/telefon (Elektronik). |
| **Ev Bakım** | Tadilat, tamir, boya, tesisat, temizlik malzemesi, ampul, yapıştırıcı/silikon, dolap mekanizması vb. | Gıda (Market), mobilya (Ev Eşyası). |

### Ulaşım ve Taşıt
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Araç** | Kullanıcının kendi aracına ait yakıt, bakım, yedek parça, lastik, yıkama, otopark, HGS/OGS, muayene, araç alımı (Büyük Alım bayrağıyla), sürücü ekipmanı (kask, eldiven; *varsayılan, kullanıcı teyidi bekler*). | Sigorta (Sigorta), MTV/trafik cezası (Vergi Harç ve Banka Ücreti). |
| **Ulaşım** | Toplu taşıma, taksi, uçak/otobüs/tren bileti, araç kiralama, scooter/bisiklet kiralama, kendi aracı olmayan ulaşım. | Konaklama (Seyahat), kendi aracının masrafı (Araç). |

### Sağlık ve Kişisel
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Sağlık** | Doktor, hastane, tahlil/tomografi, ilaç, vitamin/mineral/takviye, diş, gözlük, psikolog, tedavi. | Sporcu gıdası (Spor), kozmetik (Kişisel). |
| **Kişisel** | Kozmetik, kişisel bakım, hijyen, berber/kuaför, tıraş, parfüm. | Kırtasiye (Eğitim), ilaç/vitamin (Sağlık). |
| **Giyim** | Günlük ve resmî giyim, ayakkabı, bayramlık, aksesuar (çanta, kemer). | Spor amaçlı giyim/ayakkabı (Spor). |

### Gelişim
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Eğitim** | Kurs, okul/kreş/üniversite harcı, kitap, **kırtasiye**, sınav ücreti, öğrenci yurdu (KYK; *varsayılan, kullanıcı teyidi bekler*). | Bakıcı/temizlikçi (Bakım Hizmeti). |

### Yaşam
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Eğlence** | Sinema, konser, müze, etkinlik/gösteri bileti, hobi, park/plaj girişi. | Dijital içerik/oyun (Dijital). |
| **Spor** | Salon üyeliği, yarış/maraton kaydı, spor ekipmanı/giyimi/ayakkabısı, tenis kortu, sporcu gıdası (protein bar, enerji jeli). | Vitamin/ilaç (Sağlık). |
| **Dijital** | Kişisel kullanım için abonelikler (Spotify, Netflix, yapay zeka servisleri, bulut depolama), yazılım, hosting/domain, oyun ve uygulama içi satın alma, e-kitap. | İnternet/telefon hat faturası (Fatura). Gelir elde etme amacıyla yapılan hosting/domain/yazılım (Faaliyet Gideri; Bölüm 4, kural 14). |
| **Elektronik** | Fiziksel cihaz: telefon, bilgisayar ve bileşenleri, kulaklık, şarj aleti, akıllı saat, modem. | Klima/robot süpürge gibi ev cihazları (Ev Eşyası), yazılım (Dijital). |
| **Seyahat** | Konaklama (otel, apart), tur/paket, vize ve yurt dışı çıkış harcı. | Ulaşım bileti (Ulaşım); seyahat sırasındaki yemek normal kategorisine gider. |

### Aile ve Sosyal
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Destek** | Vesilesiz harçlık, maddi yardım, **karşılıksız** borç, açıkça "ihtiyacı için/yardım" niyetiyle alınan ürün. Alıcı `Kişi` alanında. | Zekat/sadaka (Dinî grup), vesileli verilenler (Hediye). Geri dönmesi beklenen borç **kaydedilmez** (alacaktır, gider değil). |
| **Hediye** | **Vesileli** verilenler: bayram harçlığı/hediyesi, düğün/nikah takısı ve hediyesi (misafir olarak), doğum günü, doğum/ziyaret hediyesi, çiçek/çikolata/tatlı ikramı, iftar davetine götürülen. | Kendi düzenlediği organizasyon (Tören ve Organizasyon). |
| **Tören ve Organizasyon** | Kullanıcının/ailenin **kendi** düzenlediği düğün, nikah, kına, sünnet, doğum günü organizasyonu; cenaze/mevlid/hatim masrafı ve ikramı; salon, catering, davetiye, foto/video; mehir ve alyans. | Misafir olarak verilen takı/hediye (Hediye). |
| **Bakım Hizmeti** | Bakıcı, temizlikçi/ev yardımcısı, evde yaşlı/hasta bakımı, çocuk bakıcısı. | Kreş/okul (Eğitim). |

### Dinî Sorumluluk
| Yaprak | Dahil | Not |
|---|---|---|
| **Zekat** | Zekat olarak verilen nakit/altın. | Kullanıcı "zekat" dediğinde kategori budur (niyet belirler). Alıcı `Kişi` alanında. |
| **Fitre** | Fitre, fidye, kefaret. | Genelde Ramazan'da. |
| **Kurban** | Kurban bedeli/vekalet bağışı, adak kurbanı, akika kurbanı, şükür kurbanı, hisse. | Akika **yemeği/organizasyonu** Tören ve Organizasyon'dadır. |
| **Sadaka ve Bağış** | Nafile sadaka, cami/vakıf/dernek/yardım kuruluşu bağışı, ihtiyaç sahibine verilen (niyet sadaka/bağış ise). | Niyet belirtilmeden yoksula/tanımadığa verilen para için kullanıcıya **sor** (Sadaka mı Destek mi). |

### Finans ve Resmî
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Sigorta** | Kasko, trafik, motosiklet sigortası, DASK, sağlık, hayat, seyahat sigortası. | Araç sigortası da dahil olmak üzere **tüm sigortalar** buradadır (Araç'a girmez). |
| **Vergi Harç ve Banka Ücreti** | MTV, emlak vergisi, trafik/idari para cezası, noter/tapu/pasaport harcı, EFT/havale ücreti, hesap ve kart ücretleri. | Muayene (Araç). Faiz kategorisi yoktur. |

### Gelir Faaliyeti
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Faaliyet Gideri** | Kullanıcının gelir elde etme amacıyla yaptığı küçük harcamalar: satış yapılan web sitesinin hosting/domain/yazılım gideri, reklam harcaması, kargo, ambalaj, platform/ödeme komisyonu, satılacak ürün/stok alımı, işe özel araç-gereç. Hangi iş/model için olduğu `note` (Açıklama) alanına yazılır. Dayanıklı iş ekipmanı için `Büyük Alım` bayrağı da kullanılabilir. | Kullanıcı gelir faaliyetini **belirtmemişse** harcama kişisel kabul edilir (ör. belirtilmemiş hosting → Dijital). Gelirler bu sistemde tutulmaz. |

---

## 4. Karar kuralları (prompt'a taşınacak sınırlar)

Mevcut prompt'taki "Disambiguation rules" bölümü bu kurallara göre yeniden yazılmalı. Her çakışma tek bir net soruyla çözülmeli:

1. **Niyet kelimesi kategoriyi belirler:** kullanıcı "zekat", "fitre", "kurban", "sadaka", "bağış" derse ilgili Dinî yaprak seçilir. Alıcı `Kişi`'ye gider.
2. **Destek vs Hediye (vesile sorusu):** Bayram, düğün, nikah, doğum günü, doğum gibi bir **vesile** varsa **Hediye**. Vesilesiz harçlık/yardım/karşılıksız borç **Destek**. Bayram harçlığı ve düğün takısı (misafir olarak) Hediye'dir. (Eski veride bu tutarsızdı.)
3. **Harçlık** vesilesizse her zaman Destek; eşe, çocuğa, torunlara, anneye fark etmez. Kimin için olduğu `Kişi`'dedir.
4. **Ürün/hizmet alımı kendi kategorisine** gider, `Kişi` alanı kime olduğunu söyler ("çocuğa mont" → Giyim, kişi=çocuk). Yalnızca "ihtiyacı için/yardım" niyeti açıksa Destek.
5. **Hane içi/dışı ayrımı kural olarak kullanılmaz** (yaşam evresine göre değiştiği için kırılgan).
6. **Market vs Yemek vs Cafe:** eve alınan gıda → Market; dışarıda restoran/kurye/anlık tüketim → Yemek; mekân kafeyse → Cafe.
7. **Ev Eşyası vs Elektronik:** ev için cihaz/eşya (klima, robot süpürge, beyaz eşya) → Ev Eşyası; kişisel dijital cihaz (telefon, bilgisayar) → Elektronik.
8. **Fatura vs Dijital:** hat/altyapı sağlayıcısı → Fatura; içerik/yazılım/abonelik platformu → Dijital.
9. **Araç vs Ulaşım:** kendi aracı → Araç; diğer ulaşım ve araç kiralama → Ulaşım.
10. **Sigorta ve vergiler Araç'a girmez:** sigorta → Sigorta, MTV/ceza → Vergi Harç ve Banka Ücreti. Muayene Araç'tadır.
11. **Ulaşım vs Seyahat:** bilet → Ulaşım; konaklama/tur/vize → Seyahat.
12. **Giyim vs Spor, Kişisel vs Sağlık vs Eğitim:** spor amaçlıysa Spor; sporcu gıdası Spor, vitamin/ilaç Sağlık; kozmetik/bakım Kişisel; kırtasiye ve kurs Eğitim.
13. **Tören ve Organizasyon vs Hediye:** kendi düzenlediği organizasyon → Tören ve Organizasyon; misafir olarak götürülen/verilen → Hediye.
14. **Faaliyet Gideri (niyet kelimesi, zekat mantığıyla aynı):** kullanıcı harcamanın bir **gelir elde etme faaliyeti** için olduğunu belirtirse ("satış sitem için", "işim için", "projem için", "satış yapmak için reklam") kategori `Faaliyet Gideri` olur, hosting/reklam/kargo gibi niteliği `Malzeme`'ye, hangi iş/model için olduğu `Açıklama`'ya (`note`) yazılır. Gelir faaliyeti belirtilmemişse harcama **kişisel kabul edilir** ve doğal kategorisine gider (ör. belirtilmemiş hosting → `Dijital`). Bu bir belirsizlik sayılmaz; her hosting faturasında soru sorulmaz.
15. **Belirsizlik:** Mevcut "MANDATORY CLARITY RULE" aynen geçerli: belirsiz kalan kategori için araç çağırma, Türkçe soru sor. "Diğer" kategorisi **yoktur** ve eklenmeyecek.

---

## 5. Yeni alanlar (ana veri tablosuna eklenecek kolonlar)

| Alan | Tür | Kim atar | Kural |
|---|---|---|---|
| **Kişi** | metin (Kişiler tablosundaki ad) | LLM | Mesajda kime olduğu belirtilmişse ("Akif'e", "anneme", "torunuma") atanır. Ek ve çekim ekleri atılır (mevcut `merchant` kuralına benzer). Bilinmiyorsa gönderme. İlişki (anne, eş, çocuk...) LLM'den değil `Kişiler` tablosundan çözülür. |
| **Olay** | liste (kontrollü) | LLM | Yalnızca yaşam olayları ve yalnızca mesajda açıkça belirtilmişse veya net ima ediliyorsa. Başlangıç listesi: `Evlilik`, `Yeni Ev`, `Doğum`, `Hac ve Umre`, `Cenaze`, `Tatil`, `Taşınma`. Listenin tek bir yerde tutulması gerekir (konumu sen öner). Ramazan/bayram etiketi **Olay'da yoktur**; o `Takvim`'den tarihle türetilir. |
| **Büyük Alım** | onay kutusu (boolean) | LLM, eşik kontrolüyle desteklenir | Dayanıklı varlık alımı (araç, konut peşinatı, mobilya/beyaz eşya seti, bilgisayar/telefon gibi cihaz). Taksitli alımda **her taksit satırı** bayraklı olur. Eşik üstü ve bayraksız satırlar Analiz sayfasında vurgulanır. |

`add_expenses` ve `add_installment_expense` araç şemalarına bu üç alan **opsiyonel** parametre olarak eklenmeli (mevcut kural: değeri yoksa parametreyi hiç gönderme, `null`/boş string yok).

---

## 6. Destek tabloları (5 adet)

1. **Kategoriler**: `Yaprak`, `Grup`, `Kısa Tanım`, `Dahil`, `Hariç`, `Örnekler`, `Aktif`, `Sıra`. Prompt'taki `{CATEGORY_DEFINITIONS}` bu tablodan üretilir (tek doğruluk kaynağı). Tür kolonunun açılır liste doğrulaması da buradan beslenir.
2. **Kişiler**: `Ad`, `Takma Adlar` (virgülle ayrılmış), `İlişki` (kendim, eş, çocuk, torun, anne, baba, kardeş, akraba, arkadaş, iş arkadaşı, diğer), `Doğum Yılı` (opsiyonel; yaş bazlı maliyet analizi için), `Aktif`. Prompt'a ad+takma ad listesi enjekte edilebilir.
3. **Dönemler**: `Başlangıç`, `Bitiş` (boş = devam), `Yaşam Evresi` (ör. aile evi, kendi evi, evli, çocuklu), `Not`. Yılda 0-1 satır eklenir.
4. **Takvim**: Hicri dönemlerin Miladi tarih aralıkları. Olaylar: `Ramazan` (1-30 Ramazan), `Ramazan Bayramı` (1-3 Şevval; arife dahil edilip edilmeyeceğini sen öner), `Kurban Bayramı` (10-13 Zilhicce; arife dahil). Kolonlar: `Hicri Dönem`, `Hicri Yıl`, `Başlangıç`, `Bitiş`, `Elle Düzeltme` (opsiyonel). **Kullanıcının her yıl elle veri girmesi istenmiyor:** script geçmiş (2017'den) ve ileri (ör. 2100'e kadar) yılları bir seferde üretmeli; ilerisini uzatmak için de bir fonksiyon olmalı. Üretim yöntemini (ör. `Intl.DateTimeFormat` ile Umm al-Qura, ya da algoritmik) sen öner; Diyanet takviminden ±1 gün sapma kabul edilebilir.
5. **Endeks**: yıllık satırlar: `Yıl`, `TÜFE Endeksi` (yıllık ortalama), `Gram Altın TL` (yıllık ortalama), ek seri kolonları eklenebilir yapı (ör. dolar, asgari ücret). Amaç reel/altın bazlı karşılaştırma. Başlangıçta yıllık; ihtiyaç olursa aylığa geçilir. Geçmiş yılların doldurulması ayrı bir iştir (bu planın konusu değil); yapı buna uygun olsun.

**Analiz sayfası** (veri tablosu değil, türetilmiş görünüm): ana tablodan okur; `Grup`, `Dönem` (Dönemler'den), `Hicri Dönem` (Takvim'den), `Reel Tutar` ve `Gram Altın Karşılığı` (Endeks'ten), ilişki (Kişiler'den) ve "eşik üstü bayraksız" uyarısı hesaplar. Bot ana tabloya satır eklerken formül kolonlarının bozulmaması için ana tablodan ayrı tutulur. Formül yaklaşımını (ARRAYFORMULA/QUERY/GAS) ve 20-60 bin satıra kadar performansı sen değerlendir.

---

## 7. Örnek senaryolar (tasarımın sınaması)

| Senaryo | Kayıt şekli |
|---|---|
| Yeni araç | Tür=`Araç`, Büyük Alım ✓. İşletme maliyeti bayraksız, toplam sahiplik bayraklı sorgulanır. |
| Evlilik | Salon/nikah/mehir/alyans → `Tören ve Organizasyon`; gelinlik → `Giyim`; balayı → `Seyahat`; mobilya → `Ev Eşyası`; hepsine `Olay=Evlilik`. |
| Yeni ev kurulumu | `Ev Eşyası`, `Elektronik`, `Ev Bakım` + `Olay=Yeni Ev`; peşinat/kredi taksiti `Konut Ödemesi` (+ Büyük Alım). |
| Çocuk doğumu | `Sağlık`, bebek ihtiyaçları (`Market`/`Kişisel`), bakıcı `Bakım Hizmeti`, akika `Kurban`; `Kişi=çocuk`, `Olay=Doğum`. |
| Torunlara harçlık | `Destek`, Kişi=torun; bayramda `Hediye`. |
| Dostlara karşılıksız borç | `Destek`, Kişi=dost. (Geri dönmesi beklenen borç kaydedilmez.) |
| Anne-babaya destek | `Destek`, Kişi=anne/baba. |
| "16.000 TL zekat verdim" | `Zekat`; alıcı belirtilmişse Kişi'ye. |
| "Lif satan teyzeye 1000 tl verdim" | Niyet belirsiz → kullanıcıya sor (Sadaka ve Bağış mı, Destek mi). |
| "Satış sitem için 500 tl reklam verdim" | `Faaliyet Gideri`, Malzeme=reklam, Açıklama=satış sitesi. |
| "Satış sitemin hostingini yeniledim 1200 tl" | `Faaliyet Gideri`, Malzeme=hosting, Açıklama=satış sitesi. |
| "Hosting yeniledim 600 tl" (gelir faaliyeti belirtilmemiş) | `Dijital` (kişisel kabul edilir). |
| Bir getiri modeli eşiği aştı | O modelin `Faaliyet Gideri` satırları Açıklama'daki model adına göre süzülüp ayrı iş/cari sistemine taşınır; bu tabloya artık yazılmaz. |

---

## 8. LLM/prompt değişiklikleri (kapsam ve sınırlar)

Planında şunları ele al (uygulama değil, plan):

1. `{CATEGORY_DEFINITIONS}` üretiminin `Kategoriler` tablosundan beslenmesi; yaprakların grup başlıkları altında listelenmesi.
2. Prompt'taki sabit sayı ifadeleri ("17 categories", "Exactly these 17...") dinamikleştirilmeli veya 29'a güncellenmeli. Şablondaki "Kişisel / Hastane / Eğitim" ve "stationery = Kişisel" gibi eski kurallar kaldırılmalı/güncellenmeli.
3. Bölüm 4'teki yeni karar kurallarının "Disambiguation rules" yerine geçmesi; mevcut örnekler (EXAMPLES) yeni kategori adlarına göre güncellenmeli (ör. `Hastane` → `Sağlık`) ve yeni örnekler eklenmeli (zekat, bayram harçlığı, düğün takısı, kişi/olay/büyük alım, faaliyet gideri ve belirtilmemiş hosting'in Dijital'e gittiği karşıt örnek).
4. `Kişi`, `Olay`, `Büyük Alım` için FIELD RULES eklenmesi; `{PEOPLE}` ve `{EVENTS}` yer tutucuları gibi bir enjeksiyon mekanizması önerisi.
5. Prompt'un geri kalanı (tarih/döviz/taksit/clarity kuralları) **korunacak**.
6. Prompt değişikliğini ölçmek için **değerlendirme (eval) yaklaşımı**: eski verinin kullanıcı tarafından düzeltilmiş kısmı (özellikle en yüksek tutarlı ~300 kayıt) ileride test seti olarak kullanılacak. Bu test düzeneğinin nasıl kurulabileceğini planında öner (bu planın uygulanması için gerekli değil, ama tasarımı engellememeli).

---

## 9. Kurulum fonksiyonları (planlaman gerekenler)

Google Sheets'te yapıyı kuracak Apps Script fonksiyonlarını **sen planla** (bu aşamada kod yazma). Plan şunları içermeli:

- Fonksiyon listesi, her birinin sorumluluğu, girdi/çıktısı ve çağrılma sırası.
- Kapsanması gereken işler:
  - Sayfaları oluşturma: `Kategoriler`, `Kişiler`, `Dönemler`, `Takvim`, `Endeks`, `Analiz`.
  - `Kategoriler` tablosunu 29 yaprak ve 10 grupla tohumlama (Bölüm 3'ten).
  - Ana tabloya `Kişi`, `Olay`, `Büyük Alım` kolonlarını ekleme (mevcut kolon konumlarını ve başlık satırı ofsetini bozmadan).
  - Veri doğrulamaları: `Tür` açılır listesi (Kategoriler'den), `Kişi` listesi, `Olay` listesi, `Büyük Alım` onay kutusu.
  - `Takvim` üretimi (geçmiş + ileri yıllar) ve ileri yılları uzatma fonksiyonu.
  - `Endeks` ve `Dönemler` için boş yapı/başlıklar.
  - `Analiz` sayfasının formüllerle kurulumu.
- Tasarım gereksinimleri:
  - **Idempotent** (tekrar çalıştırılınca bozmaz/çoğaltmaz), **kuru çalıştırma (dry-run)** modu, çalışmadan önce **yedek alma** adımı, anlaşılır **loglama**.
  - Mevcut satırların `Tür` değerlerine ve verisine **dokunmaz** (göç ayrı yapılacak).
  - Mevcut canlı bot akışını (satır ekleme, `get_recent_expenses`, `sum_recent_expenses`) **bozmamalı**; olası etkileri (kolon eklemenin okuma/yazma kodunu nasıl etkilediği) analiz et.
  - Yapılandırma değerleri (ör. Büyük Alım eşiği) için ayrı tablo açmadan çözüm öner.

---

## 10. Geçiş dönemi ve kapsam dışı: eski veri göçü

- Eski veride 19 kategori adı var (Bölüm 1.4). Göç **bu planın konusu değil**, kullanıcıyla bu oturumun devamında ayrıca planlanacak. Bunun için bildiğimiz yön: kural tabanlı ilk geçiş, kalanı LLM ile toplu sınıflama, en yüksek tutarlı kayıtlar için insan incelemesi, incelenen kayıtların test seti olması.
- Senin planında şunlar olmalı:
  - Göç yapılana kadar sistem eski kategori değerleriyle **nasıl çalışmaya devam eder** (ör. `get_recent_expenses`, `sum_recent_expenses`, raporlar). Eski değerlerin `Kategoriler` tablosuna "pasif/eski" olarak mı alınacağı, doğrulamanın bunları nasıl ele alacağı gibi seçenekleri artı/eksileriyle sun.
  - Yeni kategoriler devreye alınırken **eski ve yeni değerlerin karışması** riskinin yönetimi (ör. cutover tarihi, ikili destek dönemi).
  - Göç fonksiyonlarının daha sonra eklenebilmesi için bırakılması gereken kancalar.
  - `Faaliyet Gideri` satırlarının, bir getiri modeli eşiği aştığında Açıklama'daki model adına göre **süzülüp ayrı bir iş/cari sistemine taşınabilmesi** (dışa aktarım). Bu aşamada yalnızca tasarımı engellemediğini doğrula; taşıma aracı bu planın konusu değil.

---

## 11. Senden istenen çıktı: plan dosyası

Proje dizininde `PLAN_KATEGORIZASYON_ENTEGRASYONU.md` adlı bir dosya oluştur (Türkçe). İçeriği:

1. **Proje analizi:** mimari özeti, ilgili dosyalar ve sorumlulukları, veri akışı (Telegram → LLM → araçlar → Sheets), kategorilerin bugün nerelerde tanımlı/kullanıldığı (prompt, kod sabitleri, doğrulama, raporlama), araç şemaları, testler.
2. **Bu dosyadaki iddiaların doğrulaması:** "doğrulanacak" noktaların her biri için sonuç; çelişkiler.
3. **Fark analizi (gap):** mevcut durum ile Bölüm 2-8'deki hedef arasındaki farklar.
4. **Uygulama planı:** sıralı fazlar, her faz için yapılacaklar, etkilenen dosyalar, bağımlılıklar, tahmini efor.
5. **Kurulum fonksiyonları planı** (Bölüm 9).
6. **Prompt ve araç şeması değişiklik planı** (Bölüm 8 ve 5).
7. **Test ve doğrulama planı:** birim/entegrasyon testleri, değerlendirme (eval) yaklaşımı, kabul kriterleri.
8. **Geçiş, yayına alma ve geri alma stratejisi** (Bölüm 10 dahil): canlı sistemi bozmadan nasıl devreye alınır, sorun çıkarsa nasıl geri dönülür.
9. **Riskler ve açık noktalar.**
10. **Kullanıcıya sorular:** karar gerektiren, belirsiz kalan her şey, öncelik sırasıyla. Özellikle şu "varsayılan, teyit bekler" noktaları listele: KYK yurt ücreti → Eğitim; sürücü ekipmanı (kask/eldiven) → Araç; sporcu gıdası → Spor; uçak bileti → Ulaşım, konaklama → Seyahat; arife günlerinin Takvim'e dahil edilmesi.

---

## 12. Kısıtlar ve kurallar

- **Kod yazma, dosya değiştirme, Sheets/Telegram/LLM sistemlerine dokunma, canlı veriyi değiştirme yok.** Yalnızca okuma/analiz ve plan dosyası.
- Gizli bilgileri (API anahtarı, token, kimlik bilgisi) plan dosyasına veya çıktına **yazma**; bulursan "gizli bilgi içeriyor" diye not et.
- Kategori yaprak ve grup adlarını **değiştirme** (Bölüm 3). Öneri istiyorsan "Kullanıcıya sorular"a yaz.
- Tablo sayısını artırma önerisi getirme (5 destek tablosu sabit). Karmaşıklık kullanıcı için ayrı bir maliyettir.
- Prompt'un çalışan kısımlarını gereksiz yere yeniden yazma.
- Emin olmadığın bir şeyi varsayma; planda "varsayım" olarak etiketle ya da kullanıcıya sor.
- Plan dosyası bittiğinde kullanıcıya kısa bir özet ver ve sorularını sor. Uygulamaya **kullanıcı açıkça onaylamadan** geçme.
