# Kategorizasyon v2 Entegrasyon Planı

> Kaynak: silinen ön plan `KATEGORIZASYON_MIMARISI_PLANLAMA.md` (2026-12-08; git `15cdf4a`'da durur). İçeriğinden uygulama için gereken her şey **Bölüm 12**'ye taşındı; bu dosya tek başına yeterlidir. Yazan oturum kodu görmedi.
> Bu dosya ön planı gerçek kodla karşılaştırdı, kullanıcı kararlarını işler ve uygulama adımlarını verir. Metindeki "ön plan" atıfları geçmiş içindir.
> **Durum (2026-12-08):** Kişi alanı/`Kişiler` sekmesi plandan çıkarıldı (S20; alıcı `note`'ta kalır), yeni kolonlar J=Olay, K=Büyük Alım, 4 destek sekmesi (Kategoriler, Dönemler, Takvim, Endeks) + Analiz.
> **Önceki durum (2026-12-07):** Plan kararları işlendi; Bölüm 11'deki firma tanıma tasarımı kullanıcı yanıtlarıyla netleşti (Script Properties'te 14 günlük önbellek).
> Kod, Sheets, Script Properties ve canlı sistemde hiçbir değişiklik yapılmadı. Uygulamaya geçmek için kullanıcının
> ayrıca açık onayı gerekir.
> **Uygulama durumu (2026-12-08):** Faz 1–6 ve 8 kodu yerelde uygulandı (commit/deploy/kurulum çalıştırması YOK). Sapmalar ve token kapısı sonucu için `CLAUDE.md` > "Kategorizasyon v2 uygulandı". ~5,5k token hedefi (Faz 4 kapısı) 2026-12-08'de KULLANICI KARARIYLA KALDIRILDI: tek sınır Groq'un 8K'sı (ölçülen giriş ≈7,45k, resmi bir 5,5k sınırı yok — o bir AI önerisiydi).
> **Kod tabanı referansı:** main `7153609` ("prompt iyileştirme", 2026-11-11). Bu commit'teki prompt değişiklikleri
> (döviz kuralı, açık alan yönergeleri, yeni Destek/Hediye ve Giyim/Spor kuralları, yeni örnekler) plana işlendi.

---

## 1. Proje analizi

### 1.1 Mimari (özet)

- **Tek bileşen: Google Apps Script Web App** (V8, `appsscript.json`: `executeAs: USER_DEPLOYING`, `access: ANYONE_ANONYMOUS`).
  Script, harcama tablosunun bulunduğu spreadsheet'e **bağlı (container-bound)** çalışıyor (`getActiveSpreadsheet()`).
  Python/Flask akışı 2026-09-06'da tamamen kaldırıldı; Sheets'e yazma yalnızca `SpreadsheetApp` ile yapılıyor.
- **LLM sağlayıcısı Groq** (OpenAI uyumlu `/chat/completions`). Model adı ve anahtar Script Properties'te
  (`LLM_PROD_*`, `LLM_TEST_*`). `temperature: 0`, opsiyonel `reasoning_effort`. Ücretsiz katmanda dakikada 8000 token (TPM) sınırı var.
  **Kullanıcı kararı:** şimdilik token optimizasyonu yapılmaz, öncelik doğru çıktı (Faz 4'teki bütçe kapısı hariç: yalnızca 8K tavan aşılırsa devreye girer). 429 hatası retry mekanizmasıyla karşılanıyor.
- Aynı spreadsheet'te `telegram_queue` sekmesi var (Fitness projesi okuyor). Kurulum bu sekmeye **dokunmaz**.

### 1.2 Veri akışı

```
Telegram → Main.js doPost
  → isYeniUpdate_ (update_id dedup) → kuyrugaEkle_ (telegram_queue A:D + bakım)
  → "/" komutları: Telegram.js islemKomut_ (/son, /toplam … — LLM'e gitmez)
  → diğer metin: LLM.js mesajiIsleVeYanitla_
       → llmIleTekrarDeneme_ (Katman 1) → llmCagir_ → buildSystemInstruction_(mesajZamanı)
       → LLMGroq.js groqIstekGonder_ (TOOLS şeması + system + user) → ortak `parts`
       → llmPartsGenislet_ (add_expenses dizisi → kalem başına iç add_expense)
       → Telegram.js islemSonuclariniBirlestir_ → LLM.js calistirFonksiyon_ → FUNCTION_MAP
       → Expenses.js harcamaEkle / taksitliHarcamaEkle / sonHarcamalariGetir / sonHarcamalariTopla
  → hata: geçici → retry/RetryCore.js (Katman 2, tek seferlik trigger'lar); kalıcı → PES_EDILDI
```

### 1.3 İlgili dosyalar

| Dosya | Kategorizasyonla ilgisi |
|---|---|
| `Config.js` | `CONFIG.sheetName` (`SHEET_NAME` property), `SHEET_LAYOUT` (START_ROW 3, START_COL 4=D, NUM_COLS 6=D..I), **`KATEGORILER`** (17 kategori, İngilizce tanımlar), **`TOOLS`** (yüklenirken `KATEGORILER`'den üretilen `category` enum'u) |
| `LLM.js` | **`SYSTEM_INSTRUCTION_TEMPLATE`**, `buildKategoriTanimlariBlok_`, `buildSystemInstruction_`, `FUNCTION_MAP` (İngilizce→Türkçe parametre çevirisi), `llmPartsGenislet_` |
| `LLMGroq.js` | `TOOLS` sabitini doğrudan kullanır (`groqKucukTip_` tip adlarını küçültür; `BOOLEAN` → `boolean` sorunsuz) |
| `Expenses.js` | `getTargetSheet_` (SHEET_NAME ya da ilk sekme), `harfBuyukYap_`, **`dogrulaKategori_`**, `satirYaz_` (D:I'ye yazar + tüm sayfayı tarihe göre sıralar), `readTopRows_`, `harcamaEkle`, `taksitliHarcamaEkle`, `sonHarcamalariGetir/Topla` |
| `Telegram.js` | `/son`, `/toplam`, cevap birleştirme |
| `LLMTest.js` | Editörden elle çalıştırılan, yan etkisiz Groq test fonksiyonları (`llmTest_*`) |
| `Teshis.js` | Salt-okunur teşhis fonksiyonları; `teshisHarcamalar` D:I okur |
| `retry/*` | Kategoriyle doğrudan ilgisiz; aynı `mesajiIsleVeYanitla_` yolunu kullanır |

### 1.4 Kategoriler bugün nerede tanımlı / kullanılıyor

1. `Config.js > KATEGORILER`: tek kaynak (17 kategori).
2. `Config.js > TOOLS`: `add_expenses.expenses[].category` ve `add_installment_expense.category` enum'ları.
3. `LLM.js > SYSTEM_INSTRUCTION_TEMPLATE`: `{CATEGORY_DEFINITIONS}` bloğu, "Exactly these 17 categories", "Disambiguation rules"
   (Ev/Yemek, Fatura/Dijital, Araç/Ulaşım/Kiralama, Destek/Hediye, Giyim/Spor, Kişisel/Hastane/Eğitim), "fits none of the 17",
   MANDATORY CLARITY RULE'daki "17", EXAMPLES (Giyim, Spor, Destek, Hediye, Kişisel, Elektronik, Cafe, Hastane, Ulaşım).
   Bölüm sırası: ROLE → LANGUAGE CONTRACT → TOOL RULES → DATE RULES → AMOUNT & CURRENCY RULES → CATEGORIES → INSTALLMENTS →
   MANDATORY CLARITY RULE → FIELD RULES & EXPLICIT DIRECTIVES → EXAMPLES → CURRENT MESSAGE CONTEXT.
4. `Expenses.js > dogrulaKategori_`: yazmadan önce kod düzeyinde doğrulama (`harfBuyukYap_` sonrası birebir eşleşme).
5. Raporlama: `/son` ve `get_recent_expenses` Tür'ü (`row[3]`) gösteriyor; kategoriye göre filtre/özet yok.

### 1.5 Testler

- Repoda otomatik test altyapısı **yok**. Geçmiş oturumlar scratchpad'te (commit edilmeyen) Node mock harness'ları kullandı.
- `LLMTest.js`: gerçek Groq'a TEST profiliyle tek istek atan, sonucu loglayan fonksiyonlar (Sheets'e yazmaz, fonksiyon çalıştırmaz).
- `node --check` sözdizimi kontrolü standart adım.

---

## 2. Ön plandaki iddiaların doğrulaması

| # | İddia (ön plan) | Sonuç |
|---|---|---|
| 1 | `SYSTEM_INSTRUCTION_TEMPLATE` JS'te, `{CATEGORY_DEFINITIONS}` ve `{MESSAGE_TIME}` içeriyor | ✅ Konum `LLM.js`. `{CATEGORY_DEFINITIONS}` her istekte `buildKategoriTanimlariBlok_()` ile `KATEGORILER` sabitinden üretiliyor. |
| 2 | Sheets'e yazma Python API'den mi, GAS'tan mı? | ✅ **Yalnızca GAS** (`SpreadsheetApp`). Python yok. Sağlayıcı Gemini değil **Groq**. |
| 3 | Veri D3'ten, D=Tarih … I=Açıklama | ✅ `SHEET_LAYOUT` ile birebir aynı. Başlık satırı 2. |
| 4 | Sayfa adı `GİDER VERİTABANI` | ✅ Kullanıcı teyit etti. Kodda bu ad geçmiyor; sayfa `SHEET_NAME` property'sinden ya da ilk sekmeden seçiliyor. **Karar: ad koda sabit yazılacak** (Faz 2). |
| 5 | J–K içeriği bilinmiyor | ✅ Kullanıcı teyit etti: **J ve K boş.** Yeni kolonlar J (Olay), K (Büyük Alım); Kişi kolonu yok (S3, S20). |
| 6 | Yeni satır üste mi ekleniyor, `get_recent_expenses` buna mı dayanıyor? | ❌ **Hayır.** `findNextDataRow_` D sütunundaki ilk boş satıra yazar, ardından **tüm sayfa tarihe göre azalan sıralanır**. `readTopRows_` "en son eklenen" değil, **en büyük tarihli** N satırı okur; ileri tarihli taksitler `/son` çıktısının başında görünür (mevcut davranış, bu planın kapsamı dışında). |
| 7 | "Ana veri tablosu yalnızca eklemeli (append-only)" | ❌ Bot **her eklemede tüm sayfayı yeniden sıralıyor**; satır konumları sabit değil. Analiz sayfası satır konumuna dayanmamalı (Bölüm 5.4). Taksitli harcamada sıralama taksit başına bir kez yapılıyor (Risk R5). |
| 8 | Taksitler ayrı satır, açıklamada `(2/3)`, ileri tarihli | ✅ `taksitliHarcamaEkle`: `"<açıklama> (k/N)"`, `ayEkle_` ile ay sonuna sabitleme. |
| 9 | Mevcut 19 kategori | ⚠️ Kodda **17** var: `Kırtasiye` Kişisel'e katılmış, `N.Ç` yok. 14 ad yeni listede de var ama anlamları değişiyor (Araç sigortayı kapsamıyor, Destek zekatı kapsamıyor, spor ayakkabısı artık Spor…). Eski veri kullanıcı tarafından paralelde yeni sisteme uyarlanacağı için bu yalnızca geçiş anını ilgilendiriyor (Bölüm 8.2). |
| 10 | Prompt'ta "Kişisel / Hastane / Eğitim", "stationery = Kişisel" var | ✅ Disambiguation rules'ta "cosmetics/care/hygiene/stationery = Kişisel" ve `KATEGORILER.Kişisel` içinde var. Giyim/Spor kuralı `7153609`'da zaten v2 ile uyumlu hale gelmiş (spor amaçlı giyim/ayakkabı = Spor). |
| 11 | Prompt gövdesinde "tutar/döviz kuralları" var | ✅ `7153609` ile eklendi: **AMOUNT & CURRENCY RULES** (tutar her zaman TL; yabancı para birimi TL karşılığıyla verilirse TL kaydedilir ve döviz tutarı `note`'a yazılır, TL karşılığı yoksa sorulur). v2'de **aynen korunur.** |
| 12 | Bilinen araçlar | ✅ Dört araç doğru. Ek olarak LLM şemasında olmayan, içeride kullanılan `add_expense` var. |
| 13 | Prompt büyük oranda doğru çalışıyor | Kodla çelişmiyor. Tarih/taksit/clarity/merchant kuralları korunacak. |

### 2.1 Ön planın görmediği kritik bulgular

- **K1: Çok kelimeli kategori adları bugünkü doğrulamada kırılır.** Kategori `harfBuyukYap_` ile her kelimenin baş harfi büyütülerek
  normalize ediliyor: `"Tören ve Organizasyon"` → `"Tören Ve Organizasyon"`. `dogrulaKategori_` birebir eşleşme aradığı için reddediyor.
  Etkilenen yapraklar: **Tören ve Organizasyon, Sadaka ve Bağış, Vergi Harç ve Banka Ücreti.** Düzeltilmezse bu üçü hiç kaydedilemez.
- **K2: `TOOLS` modül yüklenirken üretilen bir sabit.** Kategoriler sekmeden okunacağı için `TOOLS` bir fonksiyona dönüşmeli
  (`LLMGroq.js` ve `LLMTest.js` de güncellenir).
- **K3: Sekme seçimi.** Bot bugün `SHEET_NAME` tanımlı değilse ilk sekmeye yazıyor; yeni sekmeler başa eklenirse yanlış sayfaya yazardı.
  Karar gereği `"GİDER VERİTABANI"` koda sabitlenince bu risk kalkar. Kurulum yine de yeni sekmeleri sona ekler.
- **K4: Formüller Script Properties'i okuyamaz.** Analiz'in ihtiyaç duyduğu tek ayar (endeks baz yılı) sayfada bir hücrede durur (Bölüm 5.4).
- **K5: Örnek 11 kendi kuralıyla çelişiyor.** `7153609`'daki "eczaneden vitamin aldım 300 tl" örneği `merchant=null` içeriyor;
  TOOL RULES ise "never send null, omit the parameter" diyor. `groqNullTemizle_` `null`'u attığı için kayıt bozulmuyor, ama örnek
  modele yanlış davranış öğretiyor. Prompt güncellemesinde `merchant` tamamen çıkarılır.
- **K6: Alıcı bilgisi (kapandı).** `7153609`'daki FIELD RULES, başkası için alınan her şeyde alıcının **her zaman `note`'a**
  yazılmasını istiyor ("Akif için"). Kişi alanı/tablosu plandan çıkarıldığı için (S20, 2026-12-08) bu kural **aynen kalır**;
  alıcı `note`'ta durur, kişi bazlı analiz gerekirse `note` metninden sonradan çıkarılır.

---

## 3. Fark analizi (mevcut → hedef)

| Konu | Bugün | Hedef | Değişiklik |
|---|---|---|---|
| Kategori kaynağı | `Config.js > KATEGORILER` | `Kategoriler` sekmesi (çalışma anında tek kaynak) | Okuma katmanı + dinamik prompt/şema/doğrulama |
| Kategori sayısı | 17, düz liste | 29 yaprak, 10 grup | Tohum verisi, gruplu prompt bloğu |
| Grup | Yok | Yalnızca `Kategoriler`'de; satıra yazılmaz | Analiz'de türetilir |
| Prompt sabitleri | "17" iki yerde, eski çakışma kuralları, eski örnekler | Dinamik sayı, yeni kurallar, yeni örnekler | `SYSTEM_INSTRUCTION_TEMPLATE` hedefli düzenleme |
| Yeni alanlar | Yok | `Olay`, `Büyük Alım` (Kişi yok, S20) | Şema + FUNCTION_MAP + Expenses + J/K |
| Alıcı bilgisi | `note`'a yazılıyor | Aynen `note`'a yazılmaya devam (Kişi alanı/tablosu yok) | Değişiklik yok |
| Olay listesi | Yok | Kontrollü liste | Kod sabiti `OLAYLAR` + enum |
| Büyük Alım | Yok | Varlık türüne göre LLM bayrağı, **sayısal eşik yok** | Prompt kuralı + boolean parametre |
| Kategori doğrulama | `harfBuyukYap_` + birebir eşleşme | Aktif yapraklarla birebir (`===`) eşleşme | K1 düzeltmesi |
| Ana sekme seçimi | `SHEET_NAME` / ilk sekme | Sabit `"GİDER VERİTABANI"` | `getTargetSheet_` |
| Ana tablo yazımı | D:I (6 kolon) | D:K (8 kolon) | `SHEET_LAYOUT.NUM_COLS`, `satirYaz_` |
| Destek tabloları | Yok | Kategoriler, Dönemler, Takvim, Endeks | Kurulum fonksiyonları |
| Analiz | Yok | Türetilmiş görünüm | Formül tabanlı Analiz sekmesi |
| Sheets doğrulamaları | Kod koymuyor | Tür/Olay listeleri, Büyük Alım onay kutusu | Kurulum |
| Değerlendirme (eval) | Yok | Düzeltilmiş eski veriden test seti | Tasarım notu (Bölüm 7.2) |
| Teşhis | Kategori kontrolü yok | Tablo tutarlılığı | `teshisKategorizasyon()` (salt-okunur) |

---

## 4. Uygulama planı (fazlar)

Efor: **K** ≈ 1–2 saat, **O** ≈ yarım gün, **B** ≈ 1 gün (ajan + kullanıcı doğrulaması dahil, kaba tahmin).

### Faz 0: Ön hazırlık (salt-okunur, kod yok) — K

1. **Yedek (kullanıcı kararı 2026-12-08: ayrı test spreadsheet'i YOK, işlemler doğrudan prod spreadsheet'inde yapılır):** kullanıcı
   `GİDER VERİTABANI` ve `telegram_queue` sekmelerinin kopyasını aynı dosyada alır (`YEDEK GİDER 2026-12-08` gibi adlandırıp sona
   taşır) ve Sürüm geçmişinde adlandırılmış bir sürüm oluşturur; kurulumun `ss.copy()` adımı (Bölüm 5.2) ikinci güvencedir.
   Tek koşul: mevcut veri bozulmamalı (başka kullanıcı olmadığı için test/prod ayrımı aranmaz).
2. Sayfadaki mevcut veri doğrulamaları ve `maxRows` kullanıcı tarafından gözle kontrol edilir.
3. Bugünkü prompt'un token sayısı `llmTest()` ile ölçülüp yalnızca not edilir (sınır değil, karşılaştırma tabanı).
4. Apps Script V8'de `Intl.DateTimeFormat(..., {calendar: "islamic-umalqura"})` desteği editörde tek satırlık bir denemeyle
   kontrol edilir (Takvim yöntemi buna bağlı, Bölüm 5.3).

### Faz 1: Kurulum fonksiyonları (`Kurulum.js`, yeni dosya) — B
Ayrıntı Bölüm 5. Önce prod'da kuru çalıştırma (hiçbir şey yazmaz), sonra gerçek çalıştırma. Bağımlılık: Faz 0.

### Faz 2: Kategori kataloğu ve sekme seçimi — O
- **Sekme adı sabiti:** `Config.js`'e `ANA_SAYFA_ADI = "GİDER VERİTABANI"`. `Expenses.js > getTargetSheet_` yalnızca bu adla arar,
  bulamazsa anlaşılır hata fırlatır. `CONFIG.sheetName` ve ilk sekmeye düşme davranışı kaldırılır (varsa `SHEET_NAME` property'si
  artık okunmaz; kullanıcı isterse siler). Test modunda da aynı ad kullanılır.
- Yeni dosya `Kategoriler.js`:
  - `kategoriKatalogu_()`: `Kategoriler` sekmesini tek `getValues()` ile okur, `{yapraklar:[{ad, grup, kisaTanim, dahil, haric, ornekler, aktif, sira}], aktifAdlar:[], gruplar:[]}` döndürür.
    Sonuç aynı execution içinde global bir değişkende tutulur; prompt, şema ve doğrulama aynı okumayı paylaşır. CacheService yok (basitlik).
  - Hata davranışı: sekme yoksa ya da aktif yaprak yoksa anlaşılır Türkçe hata. Bu hata `httpStatus` taşımadığı için geçici sayılır
    ve retry'a girer; mesaj kaybolmaz (Risk R2).
- Yeni dosya `Firmalar.js`: `firmaKatalogu_()` ve `firmaListesiniYenile()` (Bölüm 11).
- `Config.js`: `KATEGORILER` sabiti kaldırılır. Tohum verisi `Kurulum.js > KATEGORI_TOHUM` olur (içerik: Bölüm 12.2); yalnızca kurulumda kullanılır.
- `Config.js`: `TOOLS` sabiti → `llmToolsOlustur_(katalog)`. Enum = aktif yaprak adları (`Sıra`'ya göre).
- `LLMGroq.js > groqIstekGonderHam_` ve `LLMTest.js`: `TOOLS` yerine `llmToolsOlustur_(kategoriKatalogu_())`.
- `Expenses.js > dogrulaKategori_`: yalnızca **aktif** yaprak adlarıyla `trim` sonrası birebir (`===`) eşleşme.
  **`harfBuyukYap_` kategoriye artık uygulanmaz** (K1). Enum doğru yazımı zorladığı için harf normalizasyonuna gerek yok.
- Bağımlılık: Faz 1 (sekmeler var olmalı).

### Faz 3: Yeni alanlar (Olay, Büyük Alım) — O
- `Config.js`: `OLAYLAR = ["Evlilik", "Yeni Ev", "Doğum", "Hac ve Umre", "Cenaze", "Tatil", "Taşınma"]`. Tek kaynak; şema enum'u ve
  kurulumdaki doğrulama listesi buradan üretilir. Listeyi değiştirmek = kod + deploy + `kurulumDogrulamalariYenile()`.
- `SHEET_LAYOUT.NUM_COLS`: 6 → 8 (J=Olay, K=Büyük Alım).
- `llmToolsOlustur_`: `add_expenses.expenses[]` ve `add_installment_expense`'e opsiyonel alanlar:
  - `event` (STRING, enum = `OLAYLAR`)
  - `major_purchase` (BOOLEAN): "yalnızca MAJOR PURCHASE türlerinden birinde true; değilse gönderme"
- `LLM.js > FUNCTION_MAP`: `event→olay`, `major_purchase→buyukAlim` (iki fonksiyonda).
- `Expenses.js`:
  - Firma için `harfBuyukYap_` kaldırılır (`harcamaEkle` ve `taksitliHarcamaEkle`); `trim` ile olduğu gibi yazılır (Bölüm 11).
  - `dogrulaOlay_`: `OLAYLAR` dışındaki değer kalemi reddeder (kategori doğrulamasıyla aynı desen).
  - `buyukAlim`: yeni satırlara `true` ya da `false` (boolean) yazılır; onay kutusuyla uyumlu.
  - `satirYaz_` 8 değerlik dizi yazar. `taksitliHarcamaEkle` aynı Olay/Büyük Alım değerlerini **her taksit satırına** kopyalar.
  - Onay metni yalnızca dolu alanları gösterir: `✅ 1.000,00 ₺ - Hediye (29.11.2026) · 🎉 Evlilik · 🏷️ Büyük alım`.
- `readTopRows_` 8 kolon okur; `/son` çıktısına Olay eklenir. `sonHarcamalariTopla` etkilenmez (`row[1]`).
- Bağımlılık: Faz 2.

### Faz 4: Prompt değişiklikleri — O
Ayrıntı Bölüm 6. Bağımlılık: Faz 2–3.
**Token bütçesi kapısı (2026-12-07):** Groq `openai/gpt-oss-20b` (ücretsiz/on_demand) sınırları: dakikada 8K, günde 200K token, günde 1K istek.
Groq konsolundan ölçülen bugünkü istekler (anahtar adı `FitnessKey`, aslında gider-isleyici'nin `gsk…` anahtarı; Fitness Gemini kullanır):
giriş ≈ **4,4k**, çıkış (akıl yürütme dahil) ≈ 230–490 token. Tek istek giriş+çıkış 8K'yı aşarsa istek hiç kabul edilmez ve retry ile
düzelmez (geçici sayılıp ~11 saat sonra `PES_EDILDI`). Bu yüzden Faz 4 sonunda `llmTest()` ile giriş token'ı ölçülür:
tek sınır Groq'un 8K'sıdır (~~hedef ≤ 5,5k~~ 2026-12-08'de kullanıcı kararıyla kaldırıldı: AI önerisiydi, resmi sınır değil; ölçülen giriş ≈7,45k). Firma payı artık ≈ 60–90 token (≤5 aday), tüm liste (≈600–900) değil. Aşılırsa kısaltma sırası: (1) `Örnekler` kolonunu prompt'tan çıkar, (2) firma kategori ipucunu
kaldır, (3) örnek sayısını azalt; (kapı kaldırıldı; kısaltma yalnızca 8K aşılma riski doğarsa). Günlük 200K sınırı mevcut kullanımda (günde birkaç mesaj) bağlayıcı değil.
Statik bölümler başta, `{MESSAGE_TIME}` sonda kalır (Groq prompt önbelleğine uygun; önbellekli token'ların limitten sayılıp sayılmadığı doğrulanmadı).
**Boyut aşımında Telegram bildirimi (2026-12-07):** Groq hata dokümanına göre (`console.groq.com/docs/errors`) 413 "Request Entity Too Large" (gövde çok büyük, aynı istek tekrarlanınca yine başarısız olur)
retry'la düzelmeyen bir hatadır; 422 ve 429/500/502/503 yeniden denenebilir, 400/401/403/404 değiştirilmeden denenmez. **Dokümanda belgelenmemiş:** tek isteğin TPM sınırını aşması ("Request too large") hangi durum koduyla
dönüyor (413 mi, 429 mu). Bu yüzden sınıflandırma durum koduna değil iki işarete birlikte bakar:
1. `LLM.js`: `413` kalıcı hata listesine eklenir (`LLM_KALICI_HTTP_KODLARI`).
2. `LLM.js > hataIstekCokBuyukMu_(err)`: yanıt gövdesinde "Request too large" ya da 413 varsa, durum kodu 429 olsa bile **kalıcı** sayılır; `hataYuksekTalepMi_`/`hataGeciciMi_` bunu geçici ve hızlı-retry saymaz.
   Sonuç: Katman 1/2 hiç denenmez; mevcut `pesEdildiKuyruguEkleVeBildir_` yolu mesajı hemen `PES_EDILDI` yapar ve kullanıcıya Telegram bildirimi gider (yeni bildirim altyapısı yok).
3. `kullaniciyaGosterilecekHataMetni_`: bu hata için ayrı Türkçe metin: "Mesaj yapay zeka servisinin boyut sınırını aştı; sistem istemi küçültülmeden işlenemez. Mesaj kaydedildi, düzeltme sonrası `/pesdene` ile tekrar denenebilir." (JSON/ham gövde yok.)
4. Mesaj `PES_EDILDI`'de saklandığı için kaybolmaz; prompt küçültülüp deploy edildikten sonra `/pesdene` ile işlenir.
Bilinçli olarak yapılmayanlar: çalışma anında otomatik prompt kısaltma (karmaşıklık; kısaltma geliştirme zamanında elle yapılır), eşik yaklaşınca ön uyarı mesajı (logları/uyarıları Telegram'a dökme tercihine aykırı; ölçüm `llmTest()` ve Groq konsolunda).

### Faz 5: Test, teşhis ve eval hazırlığı — O
- `LLMTest.js`: kategori değişikliklerine göre güncellenen `llmTest_*` örnekleri + yeni senaryolar (Bölüm 7.1).
- `Teshis.js`: `teshisKategorizasyon()` (salt-okunur; firma listesinin tarihi/adedi/boyutu dahil) ve `teshisHarcamalar`'ın 8 kolonu göstermesi. `firmaKatalogu_` için birim test (Bölüm 11.4). Yasak jeton taraması
  (setValue, appendRow, delete*, insertSheet, setDataValidation, setProperty, newTrigger, LockService, Logger, post …) ve
  yazma-casuslu mock çalıştırma yeniden yapılır (CLAUDE.md'deki teşhis güvencesi kuralı).
- Bağımlılık: Faz 2–4.

### Faz 6: Analiz sekmesi — O
Kurulumun parçası (`kurulumAnaliz_`), ayrı doğrulanır (Bölüm 5.4). Bot akışından bağımsız; canlıya alma sonrasına kayabilir.

### Faz 7: Canlıya alma — K (+ izleme)
Bölüm 8. Deploy ve `clasp push` **yalnızca kullanıcının açık talimatıyla** (`deploy.ps1 -Aciklama "…"`).

### Faz 8: Dokümantasyon — K
`CLAUDE.md`'ye yeni bölüm (kararlar, kurulum sırası, tuzaklar), `README.md`'ye kurulum adımları; bu plan dosyasının durumu güncellenir.
CLAUDE.md'deki 2026-11-11 kuralı gereği uygulama tamamlandığında `deploy.ps1` içindeki `$DEPLOY_ACIKLAMASI` (≤200 karakter, yapılan
işin özeti) ve `$SON_DEPLOY_ZAMANI` (`yyyy-MM-dd HH:mm`) güncellenir. Bu güncelleme deploy izni değildir.

---

## 5. Kurulum fonksiyonları planı (`Kurulum.js`)

### 5.1 Genel tasarım

- **Giriş noktaları (editörden argümansız çalıştırılır):**
  - `kurulumKategorizasyonKuru()`: kuru çalıştırma; hiçbir şey yazmaz, yapılacakları listeler.
  - `kurulumKategorizasyonUygula()`: önce yedek, sonra uygulama.
  - `kurulumTakvimUzat()`: Takvim'i `TAKVIM_HEDEF_BITIS_YILI` (2100) sabitine kadar uzatır (idempotent).
  - `kurulumDogrulamalariYenile()`: yalnızca veri doğrulamalarını yeniden kurar (ör. `OLAYLAR` değişince ya da sayfa büyüyünce).
  - Hepsi ortak `kurulumKategorizasyon_(secenekler)` orkestratörünü kullanır. `secenekler = {kuru, adimlar}`.
- **Bağlam nesnesi** `ctx = {kuru, ss, anaSayfa, islemler: []}`. Her adım `ctx.islemler`'e
  `{adim, eylem: "OLUŞTUR|ATLA|GÜNCELLE|HATA", ayrinti}` ekler; kuru modda eylem yalnızca kaydedilir.
- **Loglama:** `console.log` ile `[kurulum.<adım>] …` (projede `Logger` yerine `console.log` kararı). Sonunda özet döner.
- **Hedef:** spreadsheet `getTargetSpreadsheet_()` (prod; `TEST_MODE` bu planda kullanılmaz, kodda olduğu gibi kalır), ana sekme `ANA_SAYFA_ADI`. Çıktı hangi modda ve
  sekmede çalışıldığını yazar (ID yazmaz).
- **Idempotent:** var olan sekme yeniden oluşturulmaz; başlıklar uyuşuyorsa ATLA, uyuşmuyorsa **HATA verip durur** (üzerine yazmaz).
  Tohum verisi yalnızca eksik yaprakları ekler, kullanıcının düzenlediği tanımlara dokunmaz, farkları raporlar.
- **Dokunmama garantileri:** ana tablonun veri satırlarına (D3 ve altı) ve `telegram_queue`'ya hiçbir şey yazılmaz.
  Ana tabloda yalnızca J2:K2 başlıkları ve veri doğrulamaları değiştirilir. Kullanıcının paralel yürüttüğü veri uyarlamasıyla çakışmaz.
- **Sekme sırası:** yeni sekmeler `insertSheet(ad, ss.getNumSheets())` ile **sona** eklenir.
- **Yetki:** yalnızca `SpreadsheetApp` (mevcut kapsam), yeni OAuth kapsamı gerekmez; `DriveApp` kullanılmaz.

### 5.2 Fonksiyonlar ve çağrı sırası

| Sıra | Fonksiyon | Sorumluluk | Girdi → Çıktı |
|---|---|---|---|
| 1 | `kurulumOnKontrol_(ctx)` | `ANA_SAYFA_ADI` sekmesini bulur; başlık satırını (2) okur; D..I başlıklarını beklenenle karşılaştırır; J2:K2'nin boş ya da zaten doğru olduğunu ve J/K veri hücrelerinin boş olduğunu doğrular; hedef sekme adlarının `telegram_queue` ile çakışmadığını kontrol eder. Beklenmeyen içerikte **tüm kurulumu durdurur**. | ctx → ctx |
| 2 | `kurulumYedekAl_(ctx)` | Kuru modda atlanır. `ss.copy("<ad> yedek yyyy-MM-dd HH:mm")` ile tam dosya kopyası (kopyalanan bağlı script tetikleyici/webhook taşımaz). Kopya başarısızsa kurulum durur. Kullanıcı ayrıca Sürüm geçmişinde adlandırılmış bir sürüm oluşturur. | ctx → kopya adı |
| 3 | `kurulumSayfaOlustur_(ctx, ad, basliklar)` | Genel yardımcı: sekme yoksa sona ekler, başlığı yazar, başlık satırını dondurur; varsa başlıkları karşılaştırır. Kategoriler, Dönemler, Takvim, Endeks, Analiz için. | → OLUŞTUR/ATLA/HATA |
| 4 | `kurulumKategorileriTohumla_(ctx)` | `KATEGORI_TOHUM` (Bölüm 12.2; 29 yaprak; ad, grup, kısa tanım, Dahil, Hariç, Örnekler; Türkçe) içinden eksik yaprakları `Aktif=TRUE` ile ekler. Kurallar doğrulanır: yaprak adı benzersiz; virgül/eğik çizgi yok; **hiçbir grup adı bir yaprak adıyla aynı değil**. Eski kategori adları için pasif satır **eklenmez** (kullanıcı kararı). | → eklenen/atlanan/fark listesi |
| 5 | `kurulumAnaTabloKolonlari_(ctx)` | J2:K2'ye `Olay`, `Büyük Alım` başlıklarını yazar. Veri hücrelerine dokunmaz. | → OLUŞTUR/ATLA |
| 6 | `kurulumTakvimUret_(ctx, basYil, bitYil)` | Bölüm 5.3. Var olan satırları `(Hicri Dönem, Hicri Yıl)` anahtarıyla eşler; `Elle Düzeltme` işaretli satırların üzerine yazmaz; eksikleri tek `setValues` ile ekler. | → eklenen/atlanan |
| 7 | `kurulumDogrulamalar_(ctx)` | Bölüm 5.5. | → kurulan kural listesi |
| 8 | `kurulumAnaliz_(ctx)` | Bölüm 5.4: baz yıl hücresi, adlandırılmış aralık, formüller. Formül hücresi doluysa ve farklıysa HATA verir (kullanıcının düzenlemesini ezmez). | → OLUŞTUR/ATLA/HATA |
| 9 | `kurulumKorumalar_(ctx)` | `Kategoriler!A:A` (Yaprak) için **uyarı modunda** koruma (`setWarningOnly(true)`): yaprak adları kalıcı olduğu için değiştirmeden önce onay ister, engellemez. | → OLUŞTUR/ATLA |
| 10 | `kurulumRaporla_(ctx)` | Özet: adım, eylem, ayrıntı; kuru modda "uygulamak için `kurulumKategorizasyonUygula()`". | → nesne + log |

**Sekme başlıkları:**

- `Kategoriler`: Yaprak · Grup · Kısa Tanım · Dahil · Hariç · Örnekler · Aktif · Sıra (tanımlar **Türkçe**)
- `Dönemler`: Başlangıç · Bitiş · Yaşam Evresi · Not
- `Takvim`: Hicri Dönem · Hicri Yıl · Başlangıç · Bitiş · Elle Düzeltme (onay kutusu: "elle düzeltildi, üretim üzerine yazmasın")
- `Endeks`: Yıl · TÜFE Endeksi · Gram Altın TL (sağa yeni seri kolonları eklenebilir; Analiz kolonları başlık adıyla arar)
- `Analiz`: Bölüm 5.4

**Tohum verisindeki teyitli varsayılanlar:**
- Araç Dahil: sürücü ekipmanı (kask, eldiven) **araç için alınmışsa**; spor amaçlı kask Spor'a gider.
- KYK/öğrenci yurdu Eğitim'den çıkarılır; barınma amaçlı olduğu için Konut Ödemesi tanımına not olarak eklenir (veride yok).
- Sporcu gıdası → Spor; uçak/otobüs/tren bileti → Ulaşım; konaklama → Seyahat.

### 5.3 Takvim üretimi

- **Yöntem:** `Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {day, month, year})` ile 2017-01-01'den 2100 sonuna kadar her gün
  (≈30 bin gün) hicri parçalara çevrilir; dönem başlangıç/bitişleri gün geçişlerinden bulunur. Diyanet'ten ±1 gün sapma kabul edilmiş.
- **Öz-denetim:** üretimden önce bilinen tarihlerle karşılaştırma (1 Ramazan 1445 = 2024-03-11, 1 Şevval 1445 = 2024-04-10,
  10 Zilhicce 1445 = 2024-06-16). Bir günden fazla sapma ya da Intl desteği yoksa üretim **durur**; algoritmik yönteme kendiliğinden geçilmez.
- **Dönemler (karar):**
  - `Ramazan`: 1 Ramazan – Ramazan'ın son günü (Ramazan Bayramı arifesi Ramazan'da kalır)
  - `Ramazan Bayramı`: 1–3 Şevval
  - `Kurban Bayramı`: 9–13 Zilhicce (arife dahil)
  - Aralıklar **çakışmaz**; Analiz'deki aralık araması buna dayanır.
- **Uzatma:** `kurulumTakvimUzat()` mevcut en büyük yıldan `TAKVIM_HEDEF_BITIS_YILI`'na kadar ekler. Yıllık elle giriş gerekmez.

### 5.4 Analiz sekmesi

- **Yaklaşım: formül tabanlı, ana tablodan ayrı sekme.** Bot her eklemede ana tabloyu yeniden sıraladığı için Analiz satır konumuna
  değil içeriğe dayanır:
  - `A3`: `=FILTER('GİDER VERİTABANI'!D3:K, 'GİDER VERİTABANI'!D3:D<>"")`: ana veriyi tek formülle aynalar (Tarih … Büyük Alım).
  - Türetilmiş kolonlar, her biri tek `ARRAYFORMULA`:
    - `Grup`: `VLOOKUP(Tür, Kategoriler!A:B, 2, FALSE)`, bulunamazsa `⚠ Bilinmeyen`
    - `Yaşam Evresi`: Dönemler'den "eşit ya da küçük en yakın Başlangıç" araması (`XLOOKUP(..., -1)`)
    - `Hicri Dönem`: Takvim'den aynı yöntemle, ardından `Tarih <= Bitiş` kontrolü
    - `Yıl`, `Reel Tutar` (= Tutar × TÜFE[baz yıl] / TÜFE[yıl]), `Gram Altın Karşılığı` (= Tutar / Altın[yıl]); endeks yoksa boş
    - `Uyarı`: bilinmeyen kategori
  - Büyük Alım için **eşik veya eşik uyarısı yok** (kullanıcı kararı).
- **Tek ayar hücresi:** Analiz 1. satırda `ENDEKS_BAZ_YILI` adlandırılmış aralığı (ayrı tablo değil; formüller property okuyamaz, K4).
- **Performans (20–60 bin satır):** ~60k × ~15 kolon ≈ 1M hücre (sınır 10M). Bot her yazdığında yeniden hesaplanır.
  Doğrulama (isteğe bağlı): atılabilir geçici bir Drive kopyasında satırlar 60k'ya çoğaltılıp bot yazma süresi (`harcamaEkle.bitti sureMs`) ölçülür; yapılmazsa ilk haftada gerçek `sureMs` izlenir.
  Yavaşsa yedek: Analiz'i elle çalıştırılan bir `analizYenile()` fonksiyonuyla statik değer olarak üretmek. **Periyodik tetikleyici kullanılmaz.**

### 5.5 Veri doğrulamaları

Hepsi **uyarı modunda** (`setAllowInvalid(true)`): reddetmez, işaretler. Script'in `setValues` yazımlarının doğrulamaya takılmadığı
kurulumdan sonra ilk gerçek mesajla doğrulanır (V1; uyarı modu yazımı engellemez).

| Hedef | Kural |
|---|---|
| Ana tablo Tür (G3:G) | `requireValueInRange(Kategoriler!A2:A)` |
| Ana tablo Olay (J3:J) | `requireValueInList(OLAYLAR)` |
| Ana tablo Büyük Alım (K3:K) | `requireCheckbox()` |
| Kategoriler Aktif, Takvim Elle Düzeltme | `requireCheckbox()` |

Eski adlar uyarlanana kadar Tür kolonundaki eski değerler uyarı işaretiyle görünür; bu beklenen ve geçici bir durum.
Aralıklar sayfa sonuna kadar açık kurulur (`G3:G`). Sayfa büyüdüğünde yeni satırlara kuralın uzayıp uzamadığı test edilir (V3);
uzamıyorsa `kurulumDogrulamalariYenile()` gerektiğinde **elle** çalıştırılır.

---

## 6. Prompt ve araç şeması değişiklik planı

### 6.1 Şablon değişiklikleri (`LLM.js > SYSTEM_INSTRUCTION_TEMPLATE`)

Korunacaklar: ROLE, LANGUAGE CONTRACT (yalnızca event satırı eklenir), TOOL RULES, DATE RULES,
**AMOUNT & CURRENCY RULES**, INSTALLMENTS, MANDATORY CLARITY RULE gövdesi (döviz maddesi dahil), FIELD RULES'taki **açık alan
yönergeleri** ("açıklama:", "not:", "malzeme:", "ürün:", "firma:", "mağaza") ve merchant kuralları (mağaza/şube eki atma dahil),
döviz tutarının `note`'a yazılması, CURRENT MESSAGE CONTEXT'in en sonda kalması.

Değişecekler:
1. **CATEGORIES başlığı:** "Exactly these 17 categories exist" → `Exactly these {CATEGORY_COUNT} categories exist …`.
   MANDATORY CLARITY RULE'daki "one of the 17 categories" → "one of the listed categories".
2. **`{CATEGORY_DEFINITIONS}`:** aktif yapraklardan, grup başlıkları altında üretilir; doğru çıktı öncelikli olduğu için
   `Örnekler` kolonu da dahil edilir:
   ```
   ## Gıda
   - Market — <Kısa Tanım>. Includes: <Dahil>. Excludes: <Hariç>. Examples: <Örnekler>.
   - Yemek — …
   ## Konut
   …
   ```
   Tanım metinleri Türkçe (sekmeden), etiketler İngilizce. Prompt "category = leaf name only, never a group name" diye açıkça belirtir.
3. **"Disambiguation rules":** Bölüm 12.3'teki 15 kuralla değiştirilir (niyet kelimesi; vesile sorusu Destek/Hediye;
   vesilesiz harçlık Destek; ürün kendi kategorisine, alıcı `note`'ta; Market/Yemek/Cafe; Ev Eşyası/Elektronik; Fatura/Dijital;
   Araç/Ulaşım; sigorta ve vergi Araç değil, muayene Araç; Ulaşım/Seyahat; Spor/Giyim/Sağlık/Kişisel/Eğitim; Tören/Hediye;
   Faaliyet Gideri niyet kuralı; niyeti belirtilmeden verilen para → sor). Hane içi/dışı ayrımı kural olarak **yazılmaz**.
   Üslup mevcutla aynı: İngilizce talimat + tırnak içinde Türkçe sinyal kelimeleri.
   `7153609` ile gelen kuralların akıbeti:
   - **Giyim vs Spor:** içerik v2 ile aynı; mevcut metin ve örnek ürünler (krampon, koşu ayakkabısı, spor taytı…) korunur.
   - **Destek vs Hediye:** mevcut metin "başkasının kişisel kullanımı/ihtiyacı için alınan ürün = Destek" diyor. v2'de ürün
     **kendi kategorisine** gider ve alıcı `note`'ta söylenir; Destek yalnızca "ihtiyacı için/yardım" niyeti açıksa seçilir. Hediye
     ise "vesile" sorusuyla belirlenir (bayram harçlığı ve misafir olarak düğün takısı Hediye). Metin v2 kurallarıyla değiştirilir.
     Mevcut örnekler (ihtiyacı için mont → Destek, doğum günü için mont → Hediye, Akif'e tıraş bıçağı → Kişisel) v2 ile uyumlu.
   - **Kişisel / Hastane / Eğitim:** Kişisel / **Sağlık** / Eğitim olarak güncellenir; kırtasiye Kişisel'den Eğitim'e geçer.
   - **Ev vs Yemek, Araç/Ulaşım/Kiralama:** v2'deki Market/Yemek/Cafe ve Araç/Ulaşım kurallarıyla değiştirilir (Ev ve Kiralama v2'de yok).
   - "If an expense clearly fits none of the 17 categories" → "none of the listed categories".
4. **FIELD RULES'a eklenecekler:**
   - `event`: yalnızca EVENTS listesindeki yaşam olayları, yalnızca açıkça söylenmiş ya da net ima edilmişse. Ramazan/bayram olay değildir.
   - `major_purchase` (**sayısal eşik yok, tutar ölçüt değil**): yalnızca harcama şu dayanıklı varlık türlerinden birinin alımıysa
     `true`: taşıt (araba, motosiklet), konut (peşinat, konut kredisi taksiti), mobilya, beyaz eşya ve klima, uzun ömürlü cihaz
     (bilgisayar, telefon, tablet, televizyon), dayanıklı iş ekipmanı. Bakım, yakıt, aksesuar, kira, sarf malzemesi ve
     abonelik değildir. Emin değilsen gönderme; bu bir belirsizlik sayılmaz, soru sorma. Taksitli alımda tek çağrıda verilir,
     kod her taksite kopyalar. Liste prompt'ta tek yerde durur; gelir düzeyi değişse de güncelleme gerektirmez.
   - `note`: mevcut "Buying for someone else → ALWAYS document the recipient in note" kuralı **aynen korunur** (S20: Kişi alanı yok).
     `note` alıcı, döviz izi, bağlam/sebep ve açık "açıklama: …" yönergesi için kalır. Açık yönerge her durumda `note`'a gider
     (örnek: "kulaklık aldım açıklama kardeşim için" → note "kardeşim için").
   - Faaliyet Gideri: `item` = nitelik (hosting, reklam…), `note` = iş/modelin adı, **note'un başında**, kullanıcının yazdığı şekliyle
     (serbest metin; sabit model listesi yok).
   - Market alışverişinde `item="Market"` alışkanlığı kaldırılır (kategori zaten Market).
   - `merchant`: Bölüm 11.3 kuralları (aday firma mesajda işlem tarafı olarak geçiyorsa adayın yazımıyla, ekler atılır; kategori ipucu zayıftır, açık kullanıcı kategorisi esastır; aday olmak tek başına işlem tarafı sayılmaz).
5. **Yeni yer tutucular:** `{MERCHANT_CANDIDATES}` (Bölüm 11: mesaja göre ≤5 aday, `Ad (Kategori)`; dinamik kuyrukta) ve `{EVENTS}`
   (`OLAYLAR`). İkisi de statik bölümde, `{MESSAGE_TIME}`'dan önce.
6. **EXAMPLES güncellemesi:**
   - Mevcut 15 örnek (`7153609`) korunur, şu değişikliklerle:
     - 4 "kardeşime harçlık", 5 "arkadaşıma ihtiyacı için mont", 6 "doğum günü için mont hediye", 7 "akife tıraş bıçağı",
       8 "kulaklık … açıklama kardeşim için": kategoriler ve `note`'taki alıcı ifadeleri **aynen kalır** (S20: Kişi alanı yok).
     - 11 "eczaneden vitamin": `Hastane` → **`Sağlık`**, `merchant=null` çıkarılır (K5).
     - 13 "iphone'u 6 taksitle": `major_purchase=true` eklenir.
     - 1, 2, 3, 9, 10, 12, 14, 15 değişmez (Giyim, Spor, Cafe, Ulaşım adları v2'de de var).
   - Eklenecek: "markette alışveriş yaptım 350 tl" → **Market** (item yok) · "16.000 tl zekat verdim" → Zekat ·
     "kardeşimin çocuğuna bayram harçlığı 500 tl" → Hediye, note "kardeşimin çocuğuna" · "düğünde çeyrek taktım 4000 tl" → Hediye · "kendi düğünümüz için salon
     kaporası 50000" → Tören ve Organizasyon + event Evlilik · "kasko yaptırdım 12000" → Sigorta · "motor aldım 6 taksit toplam
     240000" → installment + Araç + major_purchase · "motora yeni lastik taktırdım 4000" → Araç, major_purchase yok (karşıt örnek) ·
     "satış sitem için 500 tl reklam verdim" → Faaliyet Gideri, item reklam, note "Satış sitesi" · "hosting yeniledim 600 tl" →
     **Dijital** (karşıt örnek) · "lif satan teyzeye 1000 tl verdim" → araç çağrısı yok, Sadaka ve Bağış mı Destek mi diye sor.
   - Firma: "yıldız marketten süt aldım" → `merchant: "Yıldız Market"`; "ibbnin tenis kortunu kiraladım" → `merchant` gönderilmez.
   - Token bütçesi şimdilik sınırlayıcı değil; her kural için en az bir örnek bulunur.

### 6.2 Şema (`llmToolsOlustur_`)

- `category.enum` = aktif yapraklar (29). `description`: "Exactly one leaf category name; never a group name."
- Opsiyonel `event` (enum), `major_purchase` (BOOLEAN), iki ekleme aracında da. `required` listeleri değişmez.
- "Optional parameters: never send null/empty" kuralı geçerli; `groqNullTemizle_` `null`'ları zaten atıyor.

### 6.3 Değişmeyenler

`get_recent_expenses`, `sum_recent_expenses`, `amount_type`, tarih alanları, Katman 1/2 hata akışı.

---

## 7. Test ve doğrulama planı

### 7.1 Birim / entegrasyon (Node mock, scratchpad'te; repoya girmez)

- `kategoriKatalogu_`: başlık eşleme, pasif satırların dışlanması, eksik sekmede anlaşılır hata.
- `getTargetSheet_`: yalnızca `"GİDER VERİTABANI"` seçilir; sekme sırası değişse de doğru sekme; sekme yoksa hata.
- `dogrulaKategori_`: 29 yaprağın hepsi kabul (özellikle K1'deki üç çok kelimeli ad), grup adları ve eski adlar red.
- `buildSystemInstruction_`: hiç `{…}` yer tutucu kalmaması, grup başlık sırası, "17" ifadesinin kalmaması, `{MESSAGE_TIME}`'ın en sonda olması.
- `llmToolsOlustur_`: enum = aktif adlar; yeni alanlar opsiyonel; `groqKucukTip_` sonrası `boolean`.
- `FUNCTION_MAP` + `llmPartsGenislet_`: `event/major_purchase` çevirisi, çoklu kalemde kalem başına doğru aktarım.
- `harcamaEkle` / `taksitliHarcamaEkle` (mock sheet): 8 kolon yazımı, her taksitte aynı Olay/Büyük Alım,
  geçersiz olay reddi, onay metni.
- `readTopRows_` / `/son` / `/toplam`: 8 kolonla regresyon.
- Kurulum: kuru modda **sıfır yazma** (yazma-casuslu mock); iki kez üst üste uygulamada ikinci çalıştırmanın tamamen ATLA olması;
  başlık uyuşmazlığında ve J/K'de veri bulunduğunda durma; sekmelerin sona eklenmesi; Takvim öz-denetim tarihleri ve çakışmasızlık.
- `firmaKatalogu_`: benzersiz/boş atma, kategori ipucu (en sık, eşitlikte ilk görünen, pasif kategori → ipucu yok), 14 gün eşiği, hata durumunda eski listeye düşme, 8000 karakter kırpma.
- `hataIstekCokBuyukMu_` / `hataGeciciMi_` / `hataYuksekTalepMi_`: 413, 429+"Request too large" gövdesi → kalıcı (retry'sız PES_EDILDI + bildirim); düz 429, 503, 422 → eski davranış; temiz hata metninde JSON yok.
- `teshisKategorizasyon`: yasak jeton taraması + sıfır yazma.

### 7.2 Değerlendirme (eval) yaklaşımı (tasarım; bu planın uygulanması için gerekli değil)

- **Test seti:** kullanıcının uyarlayıp düzelttiği eski kayıtlar (öncelik: en yüksek tutarlı ~300) + Bölüm 7.1 senaryoları.
  Her vaka: `mesaj`, `mesajTarihi`, beklenen `category`, `event`, `major_purchase`, beklenen "soru sorulmalı" bayrağı.
- **Saklama:** aynı spreadsheet'te ayrı bir `eval` sekmesi (ana tabloya ve `telegram_queue`'ya dokunmaz; 4 destek tablosu sınırını etkilemez).
- **Koşucu:** Apps Script'te `llmEvalParti(baslangic, adet)`. TEST profilini kullanır, fonksiyon çalıştırmaz, sonuçları `eval` sekmesine yazar.
  TPM ve 6 dakikalık çalışma sınırı nedeniyle **parti parti, elle** çalıştırılır. Periyodik tetikleyici yok.
- **Metrikler:** kategori doğruluğu (yaprak ve grup), karışıklık matrisi (Destek/Hediye, Market/Yemek, Dijital/Faaliyet Gideri),
  event/major_purchase doğruluğu, "sormalıydı ama kaydetti" oranı (en tehlikeli hata), geçersiz tool çağrısı oranı, prompt token'ı.
- Prompt değişikliği karşılaştırması: aynı set eski ve yeni prompt ile çalıştırılıp fark raporu çıkarılır.

### 7.3 Kabul kriterleri

1. Kurulum prod'da kuru + gerçek + ikinci gerçek çalıştırmada beklenen çıktıyı veriyor; ana tablonun veri hücreleri (D3:I; J/K boş)
   kurulum öncesi ve sonrası **birebir aynı** (kurulumun başında ve sonunda salt-okunur özet karşılaştırması).
2. 29 yaprağın her biri yan etkisiz `llmTest_*` çağrılarıyla en az bir kez doğru `category` ile dönüyor; yazım yolu birkaç gerçek Telegram mesajıyla doğrulanıp o satırlar elle silinir.
3. Bölüm 12.5 senaryolarının tümü beklenen kayıt şekliyle sonuçlanıyor (niyetsiz para → soru; belirtilmemiş hosting → Dijital).
4. Büyük Alım yalnızca listedeki varlık türlerinde işaretleniyor; karşıt örneklerde (lastik, yakıt, kulaklık aksesuarı) işaretlenmiyor.
5. Eski özellik regresyonu yok: tarih, taksit, çoklu harcama, kısmi netleştirme, `/son`, `/toplam`, retry akışı.
6. `teshisKategorizasyon()` HATA seviyesinde bulgu vermiyor.
7. Prompt token sayısı ölçülüp not ediliyor (sınır değil; ileride optimizasyon için referans).

---

## 8. Geçiş, canlıya alma ve geri alma

### 8.1 Canlıya alma sırası

1. **Kod hazırlığı ve yan etkisiz doğrulama:** yerelde yazım, `node --check` + mock testler, `clasp push` (yalnız açık talimatla), editörden `llmTest_*` / `teshis*`. Test spreadsheet'i ve `TEST_MODE` provası **yoktur** (S16).
   (Not: `TEST_MODE` Script Property'si açılmamalı; canlı Web App de onu okur ve
   gerçek harcamaları yanlış tabloya yazar.)
2. Prod'da yedek (kurulumun yedek adımı + Sürüm geçmişinde adlandırılmış sürüm).
3. **Prod'da kurulum** (`kurulumKategorizasyonUygula()`). Eski kod çalışmaya devam eder: D:I'ye yazar, J/K'yi boş bırakır
   (sıralama yeni kolonları satırla birlikte taşır), `Kategoriler` sekmesini okumaz. Bu sıralama güvenlidir.
4. **Kod deploy** (yalnızca kullanıcının açık talimatıyla; `deploy.ps1`, aynı dağıtım ID'sine yeni versiyon). Açıklama betikteki
   `$DEPLOY_ACIKLAMASI`'ndan gelir (ya da `-Aciklama "…"`); betik son deploy zamanından en az bir dakika geçtiğini ve onayı denetler. Deploy, `"GİDER VERİTABANI"` sekmesinin var olmasını gerektirir (zaten var).
5. İlk gün izleme: birkaç gerçek mesaj, `teshisHarcamalar(10)`, `teshisKategorizasyon()`, Analiz'in `Uyarı` kolonu.

### 8.2 Eski veriler (kullanıcı kararı)

- Eski kayıtlar ile yeni kayıtları ayıran bir işaret, geçiş tarihi ya da pasif kategori satırı **yoktur**. Kullanıcı eski verileri
  paralelde yeni sisteme uyarlayıp sheet'te güncelleyecek.
- Tek dikkat noktası: **prod kurulumu ile kod deploy'u arasında** eski kodun yazdığı satırlar eski kategori adlarıyla kalır.
  Kullanıcının uyarlama işi deploy'dan sonra bir kez daha bu satırları kapsamalı. Analiz'deki `⚠ Bilinmeyen` grup değeri bu satırları gösterir.
- Uyarlama bitene kadar `/son`, `/toplam`, `get_recent_expenses`, `sum_recent_expenses` etkilenmez (Tür'ü yalnızca gösteriyorlar
  ya da hiç kullanmıyorlar).
- Uyarlama sırasında bot satır eklerse tablo yeniden sıralanır; satır konumuna göre çalışan bir uyarlama yöntemi (ör. başka bir
  dosyadan satır satır kopyalama) bundan etkilenir. Uyarlama içerikten eşleşerek ya da botun kullanılmadığı bir anda yapılmalı (not).

### 8.3 Faaliyet Gideri dışa aktarımı

Tasarımı engelleyen bir şey yok: `Tür="Faaliyet Gideri"` + `Açıklama`'nın başındaki model adına göre `FILTER` ya da Analiz'den süzme.
`harfBuyukYap_` açıklamayı kelime başları büyük yazdığı için süzme büyük/küçük harfe duyarsız yapılmalı.

### 8.4 Geri alma

- **Kod:** dağıtım önceki versiyona çevrilir (`clasp deploy -i <id> -V <önceki versiyon>`, yalnızca kullanıcı talimatıyla).
  Eski kod yeni sekme ve kolonları yok sayar, D:I'ye yazmaya devam eder (kendi 17 kategorisini doğrulayarak). Okuma yollarını
  yeni kategori adları bozmaz. Geri alma, sheet yapısı geri alınmadan güvenlidir. Eski kod `SHEET_NAME`/ilk sekme mantığını
  kullandığı için geri almada `"GİDER VERİTABANI"`'nın ilk sekme olması ya da `SHEET_NAME`'in tanımlı olması gerekir (kurulum
  sekmeleri sona eklediği için ilk sekme değişmez).
- **Sheet:** yeni sekmeler silinebilir, J2:K2 başlıkları ve doğrulamalar kaldırılabilir. En kötü durumda yedek kopyadan ya da
  Sürüm geçmişinden geri dönülür (o andan sonra yazılan satırlar elle taşınır).
- **Prompt:** kodla birlikte döner. `Kategoriler` sekmesindeki bir tanım düzenlemesi sekmenin Sürüm geçmişinden geri alınır.

---

## 9. Riskler ve açık noktalar

| # | Risk | Etki | Önlem |
|---|---|---|---|
| R1 | K1: çok kelimeli kategoriler `harfBuyukYap_` yüzünden reddedilir | 3 kategori kaydedilemez | Faz 2'de doğrulamada `===`, birim testle kilitlenir |
| R2 | `Kategoriler` sekmesinin elle bozulması (silme, ad değişikliği, boş Aktif) | Prompt/enum bozulur ya da tüm mesajlar hata verir (retry'a girer, kaybolmaz, ama saatlerce gecikebilir) | Uyarı modunda koruma, `teshisKategorizasyon`, okuma katmanında anlaşılır hata |
| R3 | Prompt büyümesi (bugün ölçülen giriş ≈4,4k; tek istek tavanı 8K giriş+çıkış) | 8K aşılırsa istek kalıcı reddedilir (retry düzeltmez); aşılmasa da 429 artar | Tek sınır 8K (5,5k kapısı kaldırıldı, 2026-12-08); kısaltma sırası belirli |
| R13 | Groq'un tek istek TPM aşımında döndürdüğü durum kodu belgelenmemiş | Yanlış sınıflandırma: aşım geçici sanılırsa 11 saatlik boş retry | Gövde metni + 413 birlikte kontrol edilir (Faz 4); V7 ile gerçek yanıt gözlenir |
| R4 | Büyük Alım'ın sınır durumları (ör. pahalı ama kısa ömürlü ürün, tek parça küçük mobilya) | Tutarsız bayrak | Kapalı varlık türü listesi + karşıt örnekler; eval'de ayrı metrik; liste prompt'ta tek yerde, gerektiğinde güncellenir |
| R5 | Büyük tabloda sıralama/formül maliyeti (taksit başına ayrı sıralama + Analiz yeniden hesaplama) | `doPost` süresi uzar | 60k satır provası; gerekirse taksitte tek sıralama (ayrı küçük iyileştirme) |
| R7 | Intl umalqura desteği yok ya da sapma var | Takvim üretilemez | Öz-denetim, durma, kullanıcıya sorma |
| R8 | Test ortamı olmadan ilk kurulum/kod prod'da çalışır (S16) | Hatalı kurulum/kod canlı veriyi ya da botu etkileyebilir | Önce kuru çalıştırma; veri satırlarına yazmama; uyarı modu; sekme kopyası + `ss.copy()` + sürüm yedeği; hatalı mesajlar retry'a girer |
| R9 | Kurulum–deploy arasında eski kodla yazılan satırlar | Eski adlarla kalırlar | Uyarlama deploy sonrası bir kez daha kontrol edilir (Bölüm 8.2) |
| R11 | Firma listesi bayatlar ya da Properties 9 KB sınırını aşar; aday seçimi kaçırır/yanlış aday üretir | Yeni firma ≤14 gün tanınmaz; liste kırpılır; kaçırma = bugünkü davranış, yanlış aday zararsız | 14 gün tembel yenileme + elle `firmaListesiniYenile()`; boyut teşhiste raporlanır (Bölüm 11) |
| R12 | Firma için büyük harf normalizasyonu kalkar | Listede olmayan firma modelin yazdığı biçimde kaydedilir | Kullanıcı kararı; liste doğru yazımı verir |
| R10 | `get_recent_expenses` "en son eklenen" yerine "en büyük tarihli" satırları veriyor | Mevcut davranış | Kapsam dışı; ayrı iş olarak ele alınacak |

Doğrulama maddeleri (V): V1 uyarı modundaki doğrulamanın script yazımını engellememesi · V2 Intl umalqura · V3 sayfa büyüyünce
doğrulama aralığının yeni satırları kapsaması · V4 `ss.copy()`'nin yalnızca spreadsheets kapsamıyla çalışması ·
V5 `FILTER`/`ARRAYFORMULA` sonucunun satır yetmediğinde sekmeyi otomatik büyütmesi · V6 60k satırda yazma süresi · V7 TEST profilinde bilerek >8K token'lık bir istek (`llmTest_ozel` ile uzun metin) atıp Groq'un durum kodunu ve gövde metnini gözlemlemek (sınıflandırma buna göre doğrulanır).

Gizli bilgi notu: okunan dosyalarda sır yok (anahtarlar Script Properties'ten okunuyor). `.clasp.json` script kimliği içeriyor
(sır değil, repoya girmiyor). Bu plana kimlik/ID yazılmadı.

---

## 10. Kullanıcı kararları (2026-11-29)

| Konu | Karar |
|---|---|
| S1 Kategori kaynağı | `Kategoriler` sekmesi çalışma anında tek kaynak |
| S2 Eski kategori değerleri | Pasif satır **yok**; eski/yeni ayrımı **yok**. Kullanıcı eski verileri paralelde uyarlayıp sheet'te güncelleyecek |
| S3 Yeni kolonlar | J ve K boş; yeni kolonlar J=Olay, K=Büyük Alım (2026-12-08'de Kişi kolonu çıkarıldı, önceki J/K/L yerleşimi geçersiz) |
| S4 Sekme adı | `"GİDER VERİTABANI"` koda sabit yazılır (`SHEET_NAME`/ilk sekme mantığı kaldırılır) |
| S5 Bilinmeyen kişi | **İPTAL** (Kişi alanı ve `Kişiler` sekmesi yok, S20) |
| S6 Büyük Alım | Kalır; **sayısal eşik yok**. LLM kapalı bir varlık türü listesine göre işaretler; Analiz'de eşik uyarısı yok |
| Kişi ve Olay | **Yalnızca Olay kalır** (yaşam olayı toplamları). Kişi çıkarıldı (S20) |
| S7 Tanım dili | `Kategoriler` tanımları Türkçe |
| S8 Arife | Ramazan Bayramı arifesi Ramazan'da (Bayram 1–3 Şevval); Kurban Bayramı arifesi bayramda (9–13 Zilhicce) |
| S9 Varsayılanlar | Kask/eldiven araç için alınmışsa Araç (spor amaçlıysa Spor); KYK yurdu Eğitim'den çıkar, barınma olarak Konut Ödemesi'ne not (veride yok); sporcu gıdası Spor; bilet Ulaşım; konaklama Seyahat |
| S10 Faaliyet Gideri model adı | note'un başında, serbest metin; sabit liste yok |
| S11 Onay mesajı | Olay/Büyük Alım onay mesajında gösterilir; `/son`'a Olay eklenir |
| S12 `item="Market"` | Kaldırılır |
| S13 Kendine harcama | **İPTAL** (Kişi alanı yok) |
| S14 Olay listesi | Kod sabiti `OLAYLAR` |
| S15 Takvim aralığı | 2017–2100 |
| S16 Test ortamı (2026-12-08, önceki karar geri alındı) | Ayrı test spreadsheet'i ve `TEST_MODE` provası yok; işlemler prod'da, tek koşul mevcut verinin bozulmaması. Yedek: `GİDER VERİTABANI` + `telegram_queue` sekme kopyaları, adlandırılmış sürüm, kurulumun `ss.copy()` adımı |
| S17 Döviz kuralı | `7153609` ile zaten eklendi (AMOUNT & CURRENCY RULES); v2'de aynen korunur |
| S18 `/son` sıralaması | Kapsam dışı, ayrı iş |
| S19 Eval koşucusu | Apps Script, TEST profili, parti parti elle |
| Token | Şimdilik optimizasyon yok; öncelik doğru çıktı; `Örnekler` prompt'a dahil |
| S20 Alıcı bilgisi (2026-12-08, önceki karar geri alındı) | **Kişi alanı, `Kişiler` sekmesi, `{PEOPLE}`, `kisiKanonik_` ve `person` parametresi yok.** Alıcı `7153609`'daki kuralla `note`'a yazılmaya devam eder (`note` ayrıca döviz izi, bağlam ve açık "açıklama:" yönergesi için). Kişi bazlı analiz gerekirse `note` metninden sonradan çıkarılır; ihtiyaç doğarsa serbest metin Kişi kolonu L olarak sonradan eklenebilir. Gerekçe: bakım yükü ve prompt/şema karmaşıklığı, kategori doğruluğu öncelikli |
| S21 Firma tanıma | Son 800 satırdan (`F3:G802`) benzersiz firma + kategori, Script Properties'te tarihli önbellek (14 günde bir tembel yenileme); **her istekte kod en olası ≤5 adayı seçip prompt'a yalnız onları ekler** (kelime-önek eşleşmesi, regex yok); firma için büyük harf normalizasyonu yok, takma ad/bulanık eşleşme/uyarı/ölçüm yok (Bölüm 11) |

Uygulamaya geçiş ayrıca kullanıcının açık onayını gerektirir.

---

## 11. Firma tanıma: karar (2026-12-07, aday ön eleme ile güncellendi)

> Kullanıcı isteği (2026-11-29). Açık sorular 2026-12-07'de kullanıcı yanıtlarıyla kapatıldı; aşağıdaki tasarım nihaidir.
> Önceki taslakların "tüm firma listesini prompt'a gönder" yaklaşımı **kaldırıldı**. Yerine: firma listesi Script Properties'te tarihli
> önbellekte durur; her istekte **kod**, mesaja göre en olası **en fazla 5 firmayı** seçip yalnızca onları prompt'a ekler (Bölüm 11.2/11.3).

### 11.1 Problem

Dil modeli yerel işletme adlarını (ör. "Yıldız Market", butik bir kahveci) tanımayabiliyor: adı `merchant`'a yazmıyor, Türkçe
hâl ekini atamıyor ("kotondan" → "Koton") ya da yazımı tutarsız bırakıyor. Kullanıcı her seferinde "firma: X" yazmak istemiyor.
Çözüm: `GİDER VERİTABANI`'ndaki doğru yazılmış firma adlarını modele "bilinen firmalar" olarak vermek. Kullanıcı firma
adlarını tabloda gözden geçirdi; **mevcut F kolonu artık doğru**, listenin kaynağı olarak güvenilir.

### 11.2 Karar

| Konu | Karar |
|---|---|
| Kaynak | Ana tablonun son **800 veri satırı**: `F3:G802` (F=Firma, G=Tür; tablo tarihe göre azalan sıralı → en yeni satırlar). Boşlar atılır, benzersizleştirilir. Kullanıcı ölçümü: ilk 400 satırda 140 firma; 800'de ~200 beklenir. Ayrı Firmalar sekmesi **yok** (Bölüm 12.1 madde 8 kararı değişmez). |
| Saklama | Script Properties `FIRMA_LISTESI`: hesaplama tarihi + firmalar (kompakt metin, satır başına `Ad\tKategori`; ~200 firma ≈ 5 KB, 9 KB sınırının altında). Normal istekler yalnızca bu kaydı okur; tabloya dokunmaz. |
| Yenileme | Kayıt yoksa ya da **14 günden eskiyse** `firmaKatalogu_()` listeyi tablodan yeniden üretip yazar (tembel, ilk gelen istekte). **Periyodik trigger yok** (tasarım tercihi). Editörden elle `firmaListesiniYenile()` ile de yenilenebilir. |
| Yeni firma | Kullanıcı yeni firmayı dış bilgi olarak bilir ve AI'a istek atarken adı doğru yazar. Tabloya girdikten sonra liste en geç 14 gün içinde (ya da elle yenilemeyle) bunu öğrenir. |
| Prompt içeriği | **Tüm liste gönderilmez.** Her istekte `firmaAdaylari_(mesaj, liste)` mesajdaki kelimelere göre **en fazla 5** aday seçer; yalnızca bunlar `{MERCHANT_CANDIDATES}` olarak prompt'a girer, biçim: `Koton (Giyim)`. Aday yoksa bölüm "No candidate merchants." olur (model yine mesajdaki adı yazabilir; bugünkü davranıştan kötü değil). Kategori ipucu: firmanın satırlarındaki en sık kategori; eşitlikte tabloda önce görünen; aktif yaprak adı değilse yazılmaz. Malzeme ipucu yok. |
| Aday seçimi | Regex yerine basit kelime-önek eşleşmesi (kullanıcının "karmaşık regex olmasın" tercihine uygun): mesaj ve firma adı `toLocaleLowerCase("tr-TR")` ile küçültülür (**yalnızca bu fonksiyonda**, eşleşme için gerekli), mesaj harf/rakam dışından kelimelere ayrılır (`Migros'tan` → `migros`, `tan`). Firmanın **ilk kelimesi** (≥3 harf) bir mesaj kelimesinin öneki ise (`kotondan`.startsWith(`koton`)) aday olur. Puan = eşleşen önek uzunluğu; firmanın diğer kelimeleri de mesajda geçiyorsa (`yıldız` + `market`) +bonus. Puan sırasına göre ilk 5; eşitlikte listedeki sıra (daha yeni). Genel kelime çakışması (ör. firma "Mavi" ↔ "mavi tişört") yanlış aday üretebilir; zararsızdır, çünkü adaylar "olası"dır ve model yalnızca mesajda işlem tarafı olarak geçiyorsa kullanır. Yazım hatası (bulanık eşleşme) ve takma ad **yok**. |
| Kategori önceliği | İpucu **zayıf**tır. Kullanıcı mesajda kategoriyi açıkça belirtirse (ya da malzeme/amaç başka bir kategoriyi gösteriyorsa) kullanıcı esas alınır. |
| Büyük/küçük harf | Firma adına büyük harf normalizasyonu **uygulanmaz**; model listedeki yazımı verir, kod olduğu gibi (`trim`) yazar. Bugün `harfBuyukYap_(args.firma)` kullanan iki yer (`harcamaEkle`, `taksitliHarcamaEkle`) firma için değişir; diğer alanlar etkilenmez. |
| Takma ad | Desteklenmez. Eşleşme yalnızca listedeki ada (ekleri atılmış yazım) yapılır. |
| Listede olmayan firma | Mesajda işlem tarafı olarak açıkça geçiyorsa mesajdaki yazımla (ekleri atılmış) `merchant`'a yazılır; yoksa `merchant` gönderilmez. **"Firma algılanmadı" uyarısı yok** (firma zorunlu değil). |
| Hatalı ad pekiştirme | Şimdilik önlem yok. |
| Gizlilik | Firma adlarının Groq'a gitmesi sorun değil (kullanıcı kararı). |
| Ölçüm / eval metriği | Şimdilik yok. |

### 11.3 Davranış kuralları (prompt'a girer)

- `MERCHANT_CANDIDATES`'taki firma, mesajda **işlemin karşı tarafı** olarak geçiyorsa `merchant` adayın yazımıyla verilir:
  `"yıldız marketten süt aldım"` → `merchant: "Yıldız Market"`; `"kotondan pantolon aldım"` → `merchant: "Koton"`
  (`kotondan` biçimi firma ya da malzeme alanına yazılmaz). Bu eşleme listede bulunan her ad için, yalnızca adın mesajda
  geçmesi koşuluyla yapılır; mesajda geçmeyen firma uydurulmaz.
- Aday listesinde bulunmak tek başına işlem tarafı olduğunu kanıtlamaz: `"ibbnin tenis kortunu kiraladım"` cümlesinde yalnızca kortun
  İBB'ye ait olmasından hareketle `merchant` doldurulmaz (mevcut "genel yer kelimeleri merchant değildir" kuralı korunur).
- Kategori ipucu yalnız kategori seçerken yardımcıdır; mesajın kendisi (malzeme, amaç, açık kategori) ipucuyla çelişirse mesaj kazanır.

### 11.4 Plana etkisi

- **Faz 2:** yeni `Firmalar.js`: `firmaKatalogu_()` (Properties oku → yoksa/bayatsa hesapla-yaz → hata olursa eski listeyle devam,
  eski de yoksa boş liste; mesaj akışı asla firma listesi yüzünden hata vermez), `firmaListesiniYenile()` (editörden),
  `firmaAdaylari_(mesaj, liste)` (saf fonksiyon, Bölüm 11.2 kuralı, en fazla 5). Aynı execution içinde katalog global değişkende tutulur.
- **Faz 3:** `Expenses.js`'te firma için `harfBuyukYap_` kaldırılır (iki yer); `trim` yeterli.
- **Faz 4 / Bölüm 6.1:** `{MERCHANT_CANDIDATES}` yer tutucusu **dinamik kuyrukta**, `{MESSAGE_TIME}`'dan hemen önce (her istekte değiştiği için
  statik bölümlerin önbellek önekini bozmaz; boşsa "No candidate merchants."), FIELD RULES'a Bölüm 11.3'teki kurallar, iki yeni örnek.
  `buildSystemInstruction_` mesaj metnini zaten aldığı için aday seçimi orada yapılır.
- **Faz 5:** birim test (benzersiz/boş atma, 14 gün eşiği, hata durumunda eski listeye düşme, boyut sınırı; `firmaAdaylari_`: ek/büyük harf (`kotondan`, `Migros'tan`, `İBB`), çok kelimeli firma, 5 sınırı, eşitlik sırası, aday yok, genel kelime çakışması); `teshisKategorizasyon()`
  firma listesinin tarihi, adedi ve JSON boyutunu raporlar (salt-okunur).
- **Boyut sınırı:** Script Properties değer başına 9 KB sınırı vardır. ~200 firma ≈ 5 KB; kayıt 8000 karakteri aşarsa tablo
  sırasıyla (en yeni) firmalar korunup kalanı kırpılır ve teşhis bunu raporlar (kabul edilen sınır; aşılırsa aralık küçültülür).
- Eşzamanlı iki yenileme aynı sonucu yazar; kilit kullanılmaz.

### 11.5 Kapsam dışı (bilinçli)

Takma ad desteği, bulanık (yazım hatası) eşleşme, firma büyük harf mantığı, hatalı adların pekiştirilmesine karşı önlem, "firma algılanmadı" uyarısı, firma
tanıma ölçümü/eval metriği, ayrı Firmalar sekmesi, malzeme adı ipuçları, periyodik trigger.

Kod değişikliği ve canlıya alma yalnızca kullanıcının ayrıca açık onayıyla yapılır.

---

## 12. Ek: kategori tanımları, tasarım ilkeleri, karar kuralları ve senaryolar (ön plandan taşındı, 2026-12-08)

> Bu bölüm silinen `KATEGORIZASYON_MIMARISI_PLANLAMA.md` dosyasının uygulama için gereken içeriğidir; artık bu plan tek kaynaktır.
> Ön plandaki **Kişi** alanına ilişkin her ifade S20 kararına göre uyarlandı (alıcı `note`'ta), Büyük Alım eşiği S6'ya göre
> kaldırıldı, Kurban Bayramı aralığı S8'e göre 9–13 Zilhicce yapıldı. Yaprak ve grup **adları kesindir**; tanımlar kurulum
> sırasında netleştirilebilir ama adlar değiştirilmez.

### 12.1 Onaylanmış tasarım ilkeleri

1. **`Tür` kolonunda yalnızca yaprak kategori bulunur.** Grup hiçbir satıra yazılmaz; `Kategoriler` tablosundaki yaprak → grup
   eşlemesinden türetilir (grupları sonradan değiştirmek veriye dokunmaz, grup yaprakla çelişemez).
2. **Grup adı hiçbir yaprak adıyla aynı olamaz** (lookup çakışması). Kurulum bunu doğrular (Bölüm 5.2, adım 4).
3. **Yaprak adları kalıcıdır** (bir kez seçilir, değişmez). Virgül ya da eğik çizgi içermez. Türkçe karakter kullanılabilir,
   ancak `Zekat` bilinçli olarak `â` olmadan yazılır (eşleşme güvenliği).
4. **İlke:** yaprak, 20 yıl sonra da anlamlı kalan bir **amaçtır**. İnsan, olay ve dönem yaprağa girmez:
   - ne için → `Tür` (yaprak) · hangi yaşam olayı → `Olay` · büyük/dayanıklı alım mı → `Büyük Alım`
   - kime → **kayıt altına alınmaz** (S20); gerekirse `note` metninde kalır
   - hangi yaşam evresi → tarihten türetilir (`Dönemler`) · hicri dönem → tarihten türetilir (`Takvim`)
5. **Kayıt anında yakalanması gerekenler** (sonradan geri doldurması zor): `Tür`, `Olay`, `Büyük Alım`. **Tarihten
   türetilebilenler** (Dönem, Hicri dönem, Endeks) istenen an eklenir ve tüm geçmişe uygulanır.
6. **LLM yalnızca yaprağı seçer**; grubu kod/tablo türetir. İki adımlı (önce grup sonra yaprak) sınıflandırma yapılmaz
   (hata birikir, 29 yaprakta getirisi yok). Prompt'ta yapraklar grup başlıkları altında listelenir.
7. **Ana veri tablosu temiz kalır** (bot satır ekler); türetilmiş kolonlar ayrı **Analiz** sayfasında hesaplanır.
   (Bot her eklemede sıralama yaptığı için tablo "yalnızca eklemeli" değildir, bkz. Bölüm 2 madde 7.)
8. **Destek tabloları** (4): `Kategoriler`, `Dönemler`, `Takvim`, `Endeks`. Firmalar, Malzeme sözlüğü, Bütçe, Para birimi
   tabloları **eklenmez** (firma listesi Script Properties'te tutulur, Bölüm 11). Ayarlar (eşik vb.) için ayrı tablo açılmaz:
   Script Properties ya da kod sabiti.
9. **Büyük Alım bayrağı** dayanıklı varlık alımlarını (araç, konut peşinatı, mobilya/beyaz eşya, cihaz) işaretler; böylece
   "araç işletme maliyeti" (bayraksız) ve "toplam sahiplik maliyeti" (bayraklı dahil) ayrı sorgulanır. **Sayısal eşik ve eşik
   uyarısı yoktur** (S6).
10. **Faiz:** faiz/gecikme faizi için yaprak yok. Konut kredisi taksiti doğrudan `Konut Ödemesi` girer; banka dökümüyle faiz
    ayrıştırması yapılmaz.
11. **Mehir ve alyans** ayrı yaprak değil: `Tören ve Organizasyon` + `Olay=Evlilik`, ayrıntı `item`/`note`'ta.
12. **Kandiller** için takvim kaydı tutulmaz (tek günlük, gürültülü); kandil lokması gibi harcamalar metinden kategorilenir.
13. **Küçük gelir faaliyetlerinin giderleri bu sistemde tutulur:** kişisel web sitesinden satış, reklam, hosting gibi küçük
    getiri işleri için yapılan harcamalar `Gelir Faaliyeti` grubundaki tek yaprak **`Faaliyet Gideri`**'ne girer. Yaprak
    "gelir elde etme amacı" gibi kalıcı bir amaçtır; iş modeli ya da proje adı yaprağa gömülmez, `note`'a yazılır (S10).
14. **Gelir tarafı bu sistemde tutulmaz, gelir tablosu eklenmez.** Bir getiri modeli belirli kazanç eşiklerini aştığında
    kullanıcı o modelin tüm kayıtlarını ayrı bir iş/cari sistemine taşıyacak; o noktadan sonra o modelin harcamaları bu
    tabloya girmez. Birden fazla proje için ayrı yaprak, tablo ya da proje kolonu **açılmaz**; tek yaprak + `note`'taki model
    adı yeterlidir. Resmî belge/fatura takibi ve vergi yükümlülükleri kapsam dışıdır.

### 12.2 Kategori tanımları (29 yaprak, 10 grup) — `KATEGORI_TOHUM` kaynağı

Her satır `Kategoriler` sekmesine şu eşlemeyle tohumlanır: **Yaprak** = kalın ad, **Grup** = başlık, **Dahil** / **Hariç** = tablo
sütunları (Türkçe, olduğu gibi). **Kısa Tanım** ve **Örnekler** ön planda yoktu, tohumlama sırasında şöyle üretilir:
*Kısa Tanım* = yaprağın amacını söyleyen tek cümle (Dahil'in ilk öğelerinden yazılır); *Örnekler* = Dahil'deki ilk 4–6
somut öğe virgülle. `Sıra` = aşağıdaki sıra (1–29); `Aktif` = TRUE. Tablolardaki `Büyük Alım` ve `Kişi` geçişleri S6/S20'ye göre uyarlanmıştır.

#### Gıda
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Market** | Süpermarket, bakkal, manav, kasap, pazar, eve alınan gıda ve su, ekmek, toplu stok alışverişi. Tek tutarda karışık market alışverişi. | Hazır yemek/restoran (Yemek), kafe (Cafe). |
| **Yemek** | Restoran, lokanta, fast food, kurye yemek siparişi, dışarıdayken anlık tüketilen atıştırmalık/içecek, restoranda iftar. | Kafe mekânı (Cafe), eve alınan gıda (Market). |
| **Cafe** | Kafe/kahve zinciri/pastane-kafe mekânında yapılan her harcama, ürün ne olursa. (Mekân belirleyicidir.) | Restoran (Yemek). |

#### Konut
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Konut Ödemesi** | Kira, aidat, konut kredisi taksiti, konut peşinatı. KYK/öğrenci yurdu gibi barınma amaçlı ödemeler (S9). | Fatura, ev eşyası. |
| **Fatura** | Elektrik, su, doğalgaz, internet, mobil hat, telefon, TV/altyapı sağlayıcı faturaları (hat/altyapı sağlayıcı). | Yazılım/içerik platformu abonelikleri (Dijital). |
| **Ev Eşyası** | Mobilya, beyaz eşya, klima, robot süpürge, ev tekstili, mutfak gereçleri, dekorasyon, aydınlatma armatürü. | Bilgisayar/telefon (Elektronik). |
| **Ev Bakım** | Tadilat, tamir, boya, tesisat, temizlik malzemesi, ampul, yapıştırıcı/silikon, dolap mekanizması vb. | Gıda (Market), mobilya (Ev Eşyası). |

#### Ulaşım ve Taşıt
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Araç** | Kullanıcının kendi aracına ait yakıt, bakım, yedek parça, lastik, yıkama, otopark, HGS/OGS, muayene, araç alımı (Büyük Alım bayrağıyla), araç için alınmış sürücü ekipmanı (kask, eldiven). | Sigorta (Sigorta), MTV/trafik cezası (Vergi Harç ve Banka Ücreti), spor amaçlı kask (Spor). |
| **Ulaşım** | Toplu taşıma, taksi, uçak/otobüs/tren bileti, araç kiralama, scooter/bisiklet kiralama, kendi aracı olmayan ulaşım. | Konaklama (Seyahat), kendi aracının masrafı (Araç). |

#### Sağlık ve Kişisel
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Sağlık** | Doktor, hastane, tahlil/tomografi, ilaç, vitamin/mineral/takviye, diş, gözlük, psikolog, tedavi. | Sporcu gıdası (Spor), kozmetik (Kişisel). |
| **Kişisel** | Kozmetik, kişisel bakım, hijyen, berber/kuaför, tıraş, parfüm. | Kırtasiye (Eğitim), ilaç/vitamin (Sağlık). |
| **Giyim** | Günlük ve resmî giyim, ayakkabı, bayramlık, aksesuar (çanta, kemer). | Spor amaçlı giyim/ayakkabı (Spor). |

#### Gelişim
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Eğitim** | Kurs, okul/kreş/üniversite harcı, kitap, **kırtasiye**, sınav ücreti. | Bakıcı/temizlikçi (Bakım Hizmeti), öğrenci yurdu (Konut Ödemesi, S9). |

#### Yaşam
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Eğlence** | Sinema, konser, müze, etkinlik/gösteri bileti, hobi, park/plaj girişi. | Dijital içerik/oyun (Dijital). |
| **Spor** | Salon üyeliği, yarış/maraton kaydı, spor ekipmanı/giyimi/ayakkabısı, tenis kortu, sporcu gıdası (protein bar, enerji jeli). | Vitamin/ilaç (Sağlık). |
| **Dijital** | Kişisel kullanım için abonelikler (Spotify, Netflix, yapay zeka servisleri, bulut depolama), yazılım, hosting/domain, oyun ve uygulama içi satın alma, e-kitap. | İnternet/telefon hat faturası (Fatura). Gelir elde etme amacıyla yapılan hosting/domain/yazılım (Faaliyet Gideri; kural 14). |
| **Elektronik** | Fiziksel cihaz: telefon, bilgisayar ve bileşenleri, kulaklık, şarj aleti, akıllı saat, modem. | Klima/robot süpürge gibi ev cihazları (Ev Eşyası), yazılım (Dijital). |
| **Seyahat** | Konaklama (otel, apart), tur/paket, vize ve yurt dışı çıkış harcı. | Ulaşım bileti (Ulaşım); seyahat sırasındaki yemek normal kategorisine gider. |

#### Aile ve Sosyal
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Destek** | Vesilesiz harçlık, maddi yardım, **karşılıksız** borç, açıkça "ihtiyacı için/yardım" niyetiyle alınan ürün. Alıcı `note`'ta. | Zekat/sadaka (Dinî grup), vesileli verilenler (Hediye). Geri dönmesi beklenen borç **kaydedilmez** (alacaktır, gider değil). |
| **Hediye** | **Vesileli** verilenler: bayram harçlığı/hediyesi, düğün/nikah takısı ve hediyesi (misafir olarak), doğum günü, doğum/ziyaret hediyesi, çiçek/çikolata/tatlı ikramı, iftar davetine götürülen. | Kendi düzenlediği organizasyon (Tören ve Organizasyon). |
| **Tören ve Organizasyon** | Kullanıcının/ailenin **kendi** düzenlediği düğün, nikah, kına, sünnet, doğum günü organizasyonu; cenaze/mevlid/hatim masrafı ve ikramı; salon, catering, davetiye, foto/video; mehir ve alyans. | Misafir olarak verilen takı/hediye (Hediye). |
| **Bakım Hizmeti** | Bakıcı, temizlikçi/ev yardımcısı, evde yaşlı/hasta bakımı, çocuk bakıcısı. | Kreş/okul (Eğitim). |

#### Dinî Sorumluluk
| Yaprak | Dahil | Not |
|---|---|---|
| **Zekat** | Zekat olarak verilen nakit/altın. | Kullanıcı "zekat" dediğinde kategori budur (niyet belirler). Alıcı belirtilmişse `note`'ta. |
| **Fitre** | Fitre, fidye, kefaret. | Genelde Ramazan'da. |
| **Kurban** | Kurban bedeli/vekalet bağışı, adak kurbanı, akika kurbanı, şükür kurbanı, hisse. | Akika **yemeği/organizasyonu** Tören ve Organizasyon'dadır. |
| **Sadaka ve Bağış** | Nafile sadaka, cami/vakıf/dernek/yardım kuruluşu bağışı, ihtiyaç sahibine verilen (niyet sadaka/bağış ise). | Niyet belirtilmeden yoksula/tanımadığa verilen para için kullanıcıya **sor** (Sadaka mı Destek mi). |

#### Finans ve Resmî
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Sigorta** | Kasko, trafik, motosiklet sigortası, DASK, sağlık, hayat, seyahat sigortası. | Araç sigortası da dahil olmak üzere **tüm sigortalar** buradadır (Araç'a girmez). |
| **Vergi Harç ve Banka Ücreti** | MTV, emlak vergisi, trafik/idari para cezası, noter/tapu/pasaport harcı, EFT/havale ücreti, hesap ve kart ücretleri. | Muayene (Araç). Faiz kategorisi yoktur. |

#### Gelir Faaliyeti
| Yaprak | Dahil | Hariç |
|---|---|---|
| **Faaliyet Gideri** | Kullanıcının gelir elde etme amacıyla yaptığı küçük harcamalar: satış yapılan web sitesinin hosting/domain/yazılım gideri, reklam harcaması, kargo, ambalaj, platform/ödeme komisyonu, satılacak ürün/stok alımı, işe özel araç-gereç. Hangi iş/model için olduğu `note`'a yazılır. Dayanıklı iş ekipmanı için `Büyük Alım` bayrağı da kullanılabilir. | Kullanıcı gelir faaliyetini **belirtmemişse** harcama kişisel kabul edilir (ör. belirtilmemiş hosting → Dijital). Gelirler bu sistemde tutulmaz. |

Sıra (1–29, grup sırasıyla): Market, Yemek, Cafe, Konut Ödemesi, Fatura, Ev Eşyası, Ev Bakım, Araç, Ulaşım, Sağlık, Kişisel, Giyim,
Eğitim, Eğlence, Spor, Dijital, Elektronik, Seyahat, Destek, Hediye, Tören ve Organizasyon, Bakım Hizmeti, Zekat, Fitre, Kurban,
Sadaka ve Bağış, Sigorta, Vergi Harç ve Banka Ücreti, Faaliyet Gideri. Grup adları: Gıda, Konut, Ulaşım ve Taşıt, Sağlık ve Kişisel,
Gelişim, Yaşam, Aile ve Sosyal, Dinî Sorumluluk, Finans ve Resmî, Gelir Faaliyeti.

### 12.3 Karar kuralları (prompt "Disambiguation rules" yerine geçer)

Her çakışma tek bir net soruyla çözülür:

1. **Niyet kelimesi kategoriyi belirler:** kullanıcı "zekat", "fitre", "kurban", "sadaka", "bağış" derse ilgili Dinî yaprak
   seçilir. Alıcı belirtilmişse `note`'a yazılır.
2. **Destek vs Hediye (vesile sorusu):** bayram, düğün, nikah, doğum günü, doğum gibi bir **vesile** varsa **Hediye**. Vesilesiz
   harçlık/yardım/karşılıksız borç **Destek**. Bayram harçlığı ve düğün takısı (misafir olarak) Hediye'dir.
3. **Harçlık** vesilesizse her zaman Destek; eşe, çocuğa, torunlara, anneye fark etmez. Kimin için olduğu `note`'tadır.
4. **Ürün/hizmet alımı kendi kategorisine** gider, alıcı `note`'a yazılır ("çocuğa mont" → Giyim, note "çocuğa"). Yalnızca
   "ihtiyacı için/yardım" niyeti açıksa Destek.
5. **Hane içi/dışı ayrımı kural olarak kullanılmaz** (yaşam evresine göre değiştiği için kırılgan).
6. **Market vs Yemek vs Cafe:** eve alınan gıda → Market; dışarıda restoran/kurye/anlık tüketim → Yemek; mekân kafeyse → Cafe.
7. **Ev Eşyası vs Elektronik:** ev için cihaz/eşya (klima, robot süpürge, beyaz eşya) → Ev Eşyası; kişisel dijital cihaz
   (telefon, bilgisayar) → Elektronik.
8. **Fatura vs Dijital:** hat/altyapı sağlayıcısı → Fatura; içerik/yazılım/abonelik platformu → Dijital.
9. **Araç vs Ulaşım:** kendi aracı → Araç; diğer ulaşım ve araç kiralama → Ulaşım.
10. **Sigorta ve vergiler Araç'a girmez:** sigorta → Sigorta, MTV/ceza → Vergi Harç ve Banka Ücreti. Muayene Araç'tadır.
11. **Ulaşım vs Seyahat:** bilet → Ulaşım; konaklama/tur/vize → Seyahat.
12. **Giyim vs Spor, Kişisel vs Sağlık vs Eğitim:** spor amaçlıysa Spor; sporcu gıdası Spor, vitamin/ilaç Sağlık;
    kozmetik/bakım Kişisel; kırtasiye ve kurs Eğitim.
13. **Tören ve Organizasyon vs Hediye:** kendi düzenlediği organizasyon → Tören ve Organizasyon; misafir olarak götürülen/verilen → Hediye.
14. **Faaliyet Gideri (niyet kelimesi, zekat mantığıyla aynı):** kullanıcı harcamanın bir **gelir elde etme faaliyeti** için
    olduğunu belirtirse ("satış sitem için", "işim için", "projem için", "satış yapmak için reklam") kategori `Faaliyet Gideri`
    olur; hosting/reklam/kargo gibi nitelik `item`'a, hangi iş/model için olduğu `note`'a (note'un başında, S10) yazılır. Gelir
    faaliyeti belirtilmemişse harcama **kişisel kabul edilir** ve doğal kategorisine gider (ör. belirtilmemiş hosting → `Dijital`).
    Bu bir belirsizlik sayılmaz; her hosting faturasında soru sorulmaz.
15. **Belirsizlik:** mevcut "MANDATORY CLARITY RULE" aynen geçerli: belirsiz kalan kategori için araç çağırma, Türkçe soru sor.
    "Diğer" kategorisi **yoktur** ve eklenmeyecek.

### 12.4 Yeni alanların kuralları (ön plan Bölüm 5, S20/S6'ya göre)

| Alan | Tür | Kim atar | Kural |
|---|---|---|---|
| **Olay** (J) | liste (kontrollü, `OLAYLAR`) | LLM | Yalnızca yaşam olayları ve yalnızca mesajda açıkça belirtilmişse ya da net ima ediliyorsa. Liste: `Evlilik`, `Yeni Ev`, `Doğum`, `Hac ve Umre`, `Cenaze`, `Tatil`, `Taşınma`. Ramazan/bayram **Olay'da yoktur**, `Takvim`'den tarihle türetilir. Liste tek yerde: `Config.js > OLAYLAR` (Faz 3). |
| **Büyük Alım** (K) | onay kutusu (boolean) | LLM | Bölüm 6.1 madde 4'teki kapalı varlık türü listesine göre; sayısal eşik yok. Taksitli alımda her taksit satırı bayraklı olur. |

Şema: `event` ve `major_purchase` opsiyoneldir; değer yoksa parametre hiç gönderilmez (`null`/boş string yok).

### 12.5 Örnek senaryolar (tasarımın sınaması; Bölüm 7.3 kabul kriteri 3)

| Senaryo | Kayıt şekli |
|---|---|
| Yeni araç | Tür=`Araç`, Büyük Alım ✓. İşletme maliyeti bayraksız, toplam sahiplik bayraklı sorgulanır. |
| Evlilik | Salon/nikah/mehir/alyans → `Tören ve Organizasyon`; gelinlik → `Giyim`; balayı → `Seyahat`; mobilya → `Ev Eşyası`; hepsine `Olay=Evlilik`. |
| Yeni ev kurulumu | `Ev Eşyası`, `Elektronik`, `Ev Bakım` + `Olay=Yeni Ev`; peşinat/kredi taksiti `Konut Ödemesi` (+ Büyük Alım). |
| Çocuk doğumu | `Sağlık`, bebek ihtiyaçları (`Market`/`Kişisel`), bakıcı `Bakım Hizmeti`, akika `Kurban`; `Olay=Doğum`. |
| Torunlara harçlık | `Destek`, note "torunlara"; bayramda `Hediye`. |
| Dostlara karşılıksız borç | `Destek`, note'ta kime verildiği. (Geri dönmesi beklenen borç kaydedilmez.) |
| Anne-babaya destek | `Destek`, note "anneme/babama". |
| "16.000 TL zekat verdim" | `Zekat`; alıcı belirtilmişse `note`'ta. |
| "Lif satan teyzeye 1000 tl verdim" | Niyet belirsiz → araç çağrısı yok, kullanıcıya sor (Sadaka ve Bağış mı, Destek mi). |
| "Satış sitem için 500 tl reklam verdim" | `Faaliyet Gideri`, item=reklam, note="Satış sitesi". |
| "Satış sitemin hostingini yeniledim 1200 tl" | `Faaliyet Gideri`, item=hosting, note="Satış sitesi". |
| "Hosting yeniledim 600 tl" (gelir faaliyeti belirtilmemiş) | `Dijital` (kişisel kabul edilir). |
| Bir getiri modeli eşiği aştı | O modelin `Faaliyet Gideri` satırları `note`'taki model adına göre süzülüp ayrı iş/cari sistemine taşınır; bu tabloya artık yazılmaz (Bölüm 8.3). |

### 12.6 Geçiş döneminde ön plandan kalanlar (özet)

Eski veri göçü bu planın konusu değildir (kullanıcı eski veriyi paralelde uyarlıyor, S2). Göç fonksiyonları için bırakılan kanca:
`Kategoriler` tohumu idempotenttir ve eski kategori adları için pasif satır eklenmez; Analiz'deki `⚠ Bilinmeyen` grup değeri
uyarlanmamış satırları gösterir (Bölüm 8.2). `Faaliyet Gideri` dışa aktarımı Bölüm 8.3'te doğrulanmıştır.
