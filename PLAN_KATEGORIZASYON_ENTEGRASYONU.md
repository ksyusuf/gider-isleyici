# Kategorizasyon v2 Entegrasyon Planı

> Kaynak: `KATEGORIZASYON_MIMARISI_PLANLAMA.md` (ön plan; yazan oturum kodu görmedi).
> Bu dosya ön planı gerçek kodla karşılaştırır, kullanıcı kararlarını işler ve uygulama adımlarını verir.
> **Durum (2026-11-29): plan, kullanıcı kararları işlendi (Bölüm 10).** Kod, Sheets, Script Properties ve canlı sistemde
> hiçbir değişiklik yapılmadı. Uygulamaya geçmek için kullanıcının açık onayı gerekir.
> **⛔ ENGEL:** Bölüm 11'deki "firma tanıma" tartışması netleşmeden geliştiricinin uygulama onayı **kabul edilmez**
> (kullanıcı kuralı, 2026-11-29). Onay gelse bile önce Bölüm 11 tartışılıp kararlar bu dosyaya işlenir.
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
  **Kullanıcı kararı:** şimdilik token optimizasyonu yapılmaz, öncelik doğru çıktı. 429 hatası retry mekanizmasıyla karşılanıyor.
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
| 5 | J–K içeriği bilinmiyor | ✅ Kullanıcı teyit etti: **J ve K boş.** Yeni kolonlar J, K, L. |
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
- **K6: Alıcı bilgisi için iki yer olacaktı.** `7153609`'daki FIELD RULES, başkası için alınan her şeyde alıcının **her zaman
  `note`'a** yazılmasını istiyor ("Akif için"). v2'deki `person` alanı bu bilginin yerini alıyor. Karar (S20): alıcı yalnızca
  `person`'a yazılır, `note`'taki bu kural kaldırılır.

---

## 3. Fark analizi (mevcut → hedef)

| Konu | Bugün | Hedef | Değişiklik |
|---|---|---|---|
| Kategori kaynağı | `Config.js > KATEGORILER` | `Kategoriler` sekmesi (çalışma anında tek kaynak) | Okuma katmanı + dinamik prompt/şema/doğrulama |
| Kategori sayısı | 17, düz liste | 29 yaprak, 10 grup | Tohum verisi, gruplu prompt bloğu |
| Grup | Yok | Yalnızca `Kategoriler`'de; satıra yazılmaz | Analiz'de türetilir |
| Prompt sabitleri | "17" iki yerde, eski çakışma kuralları, eski örnekler | Dinamik sayı, yeni kurallar, yeni örnekler | `SYSTEM_INSTRUCTION_TEMPLATE` hedefli düzenleme |
| Yeni alanlar | Yok | `Kişi`, `Olay`, `Büyük Alım` | Şema + FUNCTION_MAP + Expenses + J/K/L |
| Kişi çözümleme | Yok (bilgi `note`'a gidiyor) | `Kişiler` sekmesi, takma ad → Ad | `{PEOPLE}` + kodda kanonikleştirme |
| Olay listesi | Yok | Kontrollü liste | Kod sabiti `OLAYLAR` + enum |
| Büyük Alım | Yok | Varlık türüne göre LLM bayrağı, **sayısal eşik yok** | Prompt kuralı + boolean parametre |
| Kategori doğrulama | `harfBuyukYap_` + birebir eşleşme | Aktif yapraklarla birebir (`===`) eşleşme | K1 düzeltmesi |
| Ana sekme seçimi | `SHEET_NAME` / ilk sekme | Sabit `"GİDER VERİTABANI"` | `getTargetSheet_` |
| Ana tablo yazımı | D:I (6 kolon) | D:L (9 kolon) | `SHEET_LAYOUT.NUM_COLS`, `satirYaz_` |
| Destek tabloları | Yok | Kategoriler, Kişiler, Dönemler, Takvim, Endeks | Kurulum fonksiyonları |
| Analiz | Yok | Türetilmiş görünüm | Formül tabanlı Analiz sekmesi |
| Sheets doğrulamaları | Kod koymuyor | Tür/Kişi/Olay listeleri, Büyük Alım onay kutusu | Kurulum |
| Değerlendirme (eval) | Yok | Düzeltilmiş eski veriden test seti | Tasarım notu (Bölüm 7.2) |
| Teşhis | Kategori kontrolü yok | Tablo tutarlılığı | `teshisKategorizasyon()` (salt-okunur) |

---

## 4. Uygulama planı (fazlar)

Efor: **K** ≈ 1–2 saat, **O** ≈ yarım gün, **B** ≈ 1 gün (ajan + kullanıcı doğrulaması dahil, kaba tahmin).

### Faz 0: Ön hazırlık (salt-okunur, kod yok) — K

1. Prod spreadsheet'in **kopyası** test spreadsheet'i olarak hazırlanır (`TEST_SPREADSHEET_ID`); kopyada ana sekme adı da
   `"GİDER VERİTABANI"` olmalı. Bütün kurulum ve kod denemeleri önce burada yapılır.
2. Sayfadaki mevcut veri doğrulamaları ve `maxRows` kullanıcı tarafından gözle kontrol edilir.
3. Bugünkü prompt'un token sayısı `llmTest()` ile ölçülüp yalnızca not edilir (sınır değil, karşılaştırma tabanı).
4. Apps Script V8'de `Intl.DateTimeFormat(..., {calendar: "islamic-umalqura"})` desteği editörde tek satırlık bir denemeyle
   kontrol edilir (Takvim yöntemi buna bağlı, Bölüm 5.3).

### Faz 1: Kurulum fonksiyonları (`Kurulum.js`, yeni dosya) — B
Ayrıntı Bölüm 5. Önce test spreadsheet'inde kuru çalıştırma, sonra gerçek çalıştırma. Bağımlılık: Faz 0.

### Faz 2: Kategori kataloğu ve sekme seçimi — O
- **Sekme adı sabiti:** `Config.js`'e `ANA_SAYFA_ADI = "GİDER VERİTABANI"`. `Expenses.js > getTargetSheet_` yalnızca bu adla arar,
  bulamazsa anlaşılır hata fırlatır. `CONFIG.sheetName` ve ilk sekmeye düşme davranışı kaldırılır (varsa `SHEET_NAME` property'si
  artık okunmaz; kullanıcı isterse siler). Test modunda da aynı ad kullanılır.
- Yeni dosya `Kategoriler.js`:
  - `kategoriKatalogu_()`: `Kategoriler` sekmesini tek `getValues()` ile okur, `{yapraklar:[{ad, grup, kisaTanim, dahil, haric, ornekler, aktif, sira}], aktifAdlar:[], gruplar:[]}` döndürür.
    Sonuç aynı execution içinde global bir değişkende tutulur; prompt, şema ve doğrulama aynı okumayı paylaşır. CacheService yok (basitlik).
  - `kisilerKatalogu_()`: `Kişiler` sekmesini aynı yöntemle okur (yalnızca aktif kişiler; Ad, Takma Adlar, İlişki).
  - Hata davranışı: sekme yoksa ya da aktif yaprak yoksa anlaşılır Türkçe hata. Bu hata `httpStatus` taşımadığı için geçici sayılır
    ve retry'a girer; mesaj kaybolmaz (Risk R2).
- `Config.js`: `KATEGORILER` sabiti kaldırılır. Tohum verisi `Kurulum.js > KATEGORI_TOHUM` olur; yalnızca kurulumda kullanılır.
- `Config.js`: `TOOLS` sabiti → `llmToolsOlustur_(katalog)`. Enum = aktif yaprak adları (`Sıra`'ya göre).
- `LLMGroq.js > groqIstekGonderHam_` ve `LLMTest.js`: `TOOLS` yerine `llmToolsOlustur_(kategoriKatalogu_())`.
- `Expenses.js > dogrulaKategori_`: yalnızca **aktif** yaprak adlarıyla `trim` sonrası birebir (`===`) eşleşme.
  **`harfBuyukYap_` kategoriye artık uygulanmaz** (K1). Enum doğru yazımı zorladığı için harf normalizasyonuna gerek yok.
- Bağımlılık: Faz 1 (sekmeler var olmalı).

### Faz 3: Yeni alanlar (Kişi, Olay, Büyük Alım) — O
- `Config.js`: `OLAYLAR = ["Evlilik", "Yeni Ev", "Doğum", "Hac ve Umre", "Cenaze", "Tatil", "Taşınma"]`. Tek kaynak; şema enum'u ve
  kurulumdaki doğrulama listesi buradan üretilir. Listeyi değiştirmek = kod + deploy + `kurulumDogrulamalariYenile()`.
- `SHEET_LAYOUT.NUM_COLS`: 6 → 9 (J=Kişi, K=Olay, L=Büyük Alım).
- `llmToolsOlustur_`: `add_expenses.expenses[]` ve `add_installment_expense`'e opsiyonel alanlar:
  - `person` (STRING): "PEOPLE listesindeki Ad; listede yoksa kullanıcının yazdığı ad, ekleri atılmış"
  - `event` (STRING, enum = `OLAYLAR`)
  - `major_purchase` (BOOLEAN): "yalnızca MAJOR PURCHASE türlerinden birinde true; değilse gönderme"
- `LLM.js > FUNCTION_MAP`: `person→kisi`, `event→olay`, `major_purchase→buyukAlim` (iki fonksiyonda).
- `Expenses.js`:
  - `kisiKanonik_(ham, kisiler)`: `Ad` ile birebir eşleşirse Ad; `Takma Adlar` içinde eşleşirse karşılık gelen Ad; hiçbiri değilse
    **olduğu gibi yazılır** ve onay mesajına "⚠️ 'X' Kişiler tablosunda yok" uyarısı eklenir. Tabloya otomatik ekleme yapılmaz.
  - `dogrulaOlay_`: `OLAYLAR` dışındaki değer kalemi reddeder (kategori doğrulamasıyla aynı desen).
  - `buyukAlim`: yeni satırlara `true` ya da `false` (boolean) yazılır; onay kutusuyla uyumlu.
  - `satirYaz_` 9 değerlik dizi yazar. `taksitliHarcamaEkle` aynı Kişi/Olay/Büyük Alım değerlerini **her taksit satırına** kopyalar.
  - Onay metni yalnızca dolu alanları gösterir: `✅ 1.000,00 ₺ - Destek (29.11.2026) · 👤 Anne · 🎉 Evlilik · 🏷️ Büyük alım`.
- `readTopRows_` 9 kolon okur; `/son` çıktısına Kişi eklenir. `sonHarcamalariTopla` etkilenmez (`row[1]`).
- Bağımlılık: Faz 2.

### Faz 4: Prompt değişiklikleri — O
Ayrıntı Bölüm 6. Bağımlılık: Faz 2–3.

### Faz 5: Test, teşhis ve eval hazırlığı — O
- `LLMTest.js`: kategori değişikliklerine göre güncellenen `llmTest_*` örnekleri + yeni senaryolar (Bölüm 7.1).
- `Teshis.js`: `teshisKategorizasyon()` (salt-okunur) ve `teshisHarcamalar`'ın 9 kolonu göstermesi. Yasak jeton taraması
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
- **Hedef:** spreadsheet `getTargetSpreadsheet_()` (TEST_MODE'da test kopyası), ana sekme `ANA_SAYFA_ADI`. Çıktı hangi modda ve
  sekmede çalışıldığını yazar (ID yazmaz).
- **Idempotent:** var olan sekme yeniden oluşturulmaz; başlıklar uyuşuyorsa ATLA, uyuşmuyorsa **HATA verip durur** (üzerine yazmaz).
  Tohum verisi yalnızca eksik yaprakları ekler, kullanıcının düzenlediği tanımlara dokunmaz, farkları raporlar.
- **Dokunmama garantileri:** ana tablonun veri satırlarına (D3 ve altı) ve `telegram_queue`'ya hiçbir şey yazılmaz.
  Ana tabloda yalnızca J2:L2 başlıkları ve veri doğrulamaları değiştirilir. Kullanıcının paralel yürüttüğü veri uyarlamasıyla çakışmaz.
- **Sekme sırası:** yeni sekmeler `insertSheet(ad, ss.getNumSheets())` ile **sona** eklenir.
- **Yetki:** yalnızca `SpreadsheetApp` (mevcut kapsam), yeni OAuth kapsamı gerekmez; `DriveApp` kullanılmaz.

### 5.2 Fonksiyonlar ve çağrı sırası

| Sıra | Fonksiyon | Sorumluluk | Girdi → Çıktı |
|---|---|---|---|
| 1 | `kurulumOnKontrol_(ctx)` | `ANA_SAYFA_ADI` sekmesini bulur; başlık satırını (2) okur; D..I başlıklarını beklenenle karşılaştırır; J2:L2'nin boş ya da zaten doğru olduğunu ve J/K/L veri hücrelerinin boş olduğunu doğrular; hedef sekme adlarının `telegram_queue` ile çakışmadığını kontrol eder. Beklenmeyen içerikte **tüm kurulumu durdurur**. | ctx → ctx |
| 2 | `kurulumYedekAl_(ctx)` | Kuru modda atlanır. `ss.copy("<ad> yedek yyyy-MM-dd HH:mm")` ile tam dosya kopyası (kopyalanan bağlı script tetikleyici/webhook taşımaz). Kopya başarısızsa kurulum durur. Kullanıcı ayrıca Sürüm geçmişinde adlandırılmış bir sürüm oluşturur. | ctx → kopya adı |
| 3 | `kurulumSayfaOlustur_(ctx, ad, basliklar)` | Genel yardımcı: sekme yoksa sona ekler, başlığı yazar, başlık satırını dondurur; varsa başlıkları karşılaştırır. Kategoriler, Kişiler, Dönemler, Takvim, Endeks, Analiz için. | → OLUŞTUR/ATLA/HATA |
| 4 | `kurulumKategorileriTohumla_(ctx)` | `KATEGORI_TOHUM` (29 yaprak; ad, grup, kısa tanım, Dahil, Hariç, Örnekler; Türkçe) içinden eksik yaprakları `Aktif=TRUE` ile ekler. Kurallar doğrulanır: yaprak adı benzersiz; virgül/eğik çizgi yok; **hiçbir grup adı bir yaprak adıyla aynı değil**. Eski kategori adları için pasif satır **eklenmez** (kullanıcı kararı). | → eklenen/atlanan/fark listesi |
| 5 | `kurulumAnaTabloKolonlari_(ctx)` | J2:L2'ye `Kişi`, `Olay`, `Büyük Alım` başlıklarını yazar. Veri hücrelerine dokunmaz. | → OLUŞTUR/ATLA |
| 6 | `kurulumTakvimUret_(ctx, basYil, bitYil)` | Bölüm 5.3. Var olan satırları `(Hicri Dönem, Hicri Yıl)` anahtarıyla eşler; `Elle Düzeltme` işaretli satırların üzerine yazmaz; eksikleri tek `setValues` ile ekler. | → eklenen/atlanan |
| 7 | `kurulumDogrulamalar_(ctx)` | Bölüm 5.5. | → kurulan kural listesi |
| 8 | `kurulumAnaliz_(ctx)` | Bölüm 5.4: baz yıl hücresi, adlandırılmış aralık, formüller. Formül hücresi doluysa ve farklıysa HATA verir (kullanıcının düzenlemesini ezmez). | → OLUŞTUR/ATLA/HATA |
| 9 | `kurulumKorumalar_(ctx)` | `Kategoriler!A:A` (Yaprak) için **uyarı modunda** koruma (`setWarningOnly(true)`): yaprak adları kalıcı olduğu için değiştirmeden önce onay ister, engellemez. | → OLUŞTUR/ATLA |
| 10 | `kurulumRaporla_(ctx)` | Özet: adım, eylem, ayrıntı; kuru modda "uygulamak için `kurulumKategorizasyonUygula()`". | → nesne + log |

**Sekme başlıkları:**

- `Kategoriler`: Yaprak · Grup · Kısa Tanım · Dahil · Hariç · Örnekler · Aktif · Sıra (tanımlar **Türkçe**)
- `Kişiler`: Ad · Takma Adlar · İlişki · Doğum Yılı · Aktif (İlişki listesi: kendim, eş, çocuk, torun, anne, baba, kardeş, akraba, arkadaş, iş arkadaşı, diğer)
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
  - `A3`: `=FILTER('GİDER VERİTABANI'!D3:L, 'GİDER VERİTABANI'!D3:D<>"")`: ana veriyi tek formülle aynalar (Tarih … Büyük Alım).
  - Türetilmiş kolonlar, her biri tek `ARRAYFORMULA`:
    - `Grup`: `VLOOKUP(Tür, Kategoriler!A:B, 2, FALSE)`, bulunamazsa `⚠ Bilinmeyen`
    - `İlişki`: Kişiler'den `VLOOKUP`
    - `Yaşam Evresi`: Dönemler'den "eşit ya da küçük en yakın Başlangıç" araması (`XLOOKUP(..., -1)`)
    - `Hicri Dönem`: Takvim'den aynı yöntemle, ardından `Tarih <= Bitiş` kontrolü
    - `Yıl`, `Reel Tutar` (= Tutar × TÜFE[baz yıl] / TÜFE[yıl]), `Gram Altın Karşılığı` (= Tutar / Altın[yıl]); endeks yoksa boş
    - `Uyarı`: bilinmeyen kategori, Kişiler'de olmayan kişi
  - Büyük Alım için **eşik veya eşik uyarısı yok** (kullanıcı kararı).
- **Tek ayar hücresi:** Analiz 1. satırda `ENDEKS_BAZ_YILI` adlandırılmış aralığı (ayrı tablo değil; formüller property okuyamaz, K4).
- **Performans (20–60 bin satır):** ~60k × ~17 kolon ≈ 1M hücre (sınır 10M). Bot her yazdığında yeniden hesaplanır.
  Doğrulama: test kopyasında satırlar sentetik olarak 60k'ya çoğaltılıp bot yazma süresi (`harcamaEkle.bitti sureMs`) ölçülür.
  Yavaşsa yedek: Analiz'i elle çalıştırılan bir `analizYenile()` fonksiyonuyla statik değer olarak üretmek. **Periyodik tetikleyici kullanılmaz.**

### 5.5 Veri doğrulamaları

Hepsi **uyarı modunda** (`setAllowInvalid(true)`): reddetmez, işaretler. Script'in `setValues` yazımlarının doğrulamaya takılmadığı
test kopyasında doğrulanır (V1).

| Hedef | Kural |
|---|---|
| Ana tablo Tür (G3:G) | `requireValueInRange(Kategoriler!A2:A)` |
| Ana tablo Kişi (J3:J) | `requireValueInRange(Kişiler!A2:A)` |
| Ana tablo Olay (K3:K) | `requireValueInList(OLAYLAR)` |
| Ana tablo Büyük Alım (L3:L) | `requireCheckbox()` |
| Kategoriler Aktif, Kişiler Aktif, Takvim Elle Düzeltme | `requireCheckbox()` |
| Kişiler İlişki | `requireValueInList([...])` |

Eski adlar uyarlanana kadar Tür kolonundaki eski değerler uyarı işaretiyle görünür; bu beklenen ve geçici bir durum.
Aralıklar sayfa sonuna kadar açık kurulur (`G3:G`). Sayfa büyüdüğünde yeni satırlara kuralın uzayıp uzamadığı test edilir (V3);
uzamıyorsa `kurulumDogrulamalariYenile()` gerektiğinde **elle** çalıştırılır.

---

## 6. Prompt ve araç şeması değişiklik planı

### 6.1 Şablon değişiklikleri (`LLM.js > SYSTEM_INSTRUCTION_TEMPLATE`)

Korunacaklar: ROLE, LANGUAGE CONTRACT (yalnızca person/event satırı eklenir), TOOL RULES, DATE RULES,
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
3. **"Disambiguation rules":** ön planın Bölüm 4'teki 15 kuralla değiştirilir (niyet kelimesi; vesile sorusu Destek/Hediye;
   vesilesiz harçlık Destek; ürün kendi kategorisine + person; Market/Yemek/Cafe; Ev Eşyası/Elektronik; Fatura/Dijital;
   Araç/Ulaşım; sigorta ve vergi Araç değil, muayene Araç; Ulaşım/Seyahat; Spor/Giyim/Sağlık/Kişisel/Eğitim; Tören/Hediye;
   Faaliyet Gideri niyet kuralı; niyeti belirtilmeden verilen para → sor). Hane içi/dışı ayrımı kural olarak **yazılmaz**.
   Üslup mevcutla aynı: İngilizce talimat + tırnak içinde Türkçe sinyal kelimeleri.
   `7153609` ile gelen kuralların akıbeti:
   - **Giyim vs Spor:** içerik v2 ile aynı; mevcut metin ve örnek ürünler (krampon, koşu ayakkabısı, spor taytı…) korunur.
   - **Destek vs Hediye:** mevcut metin "başkasının kişisel kullanımı/ihtiyacı için alınan ürün = Destek" diyor. v2'de ürün
     **kendi kategorisine** gider ve `person` alıcıyı söyler; Destek yalnızca "ihtiyacı için/yardım" niyeti açıksa seçilir. Hediye
     ise "vesile" sorusuyla belirlenir (bayram harçlığı ve misafir olarak düğün takısı Hediye). Metin v2 kurallarıyla değiştirilir.
     Mevcut örnekler (ihtiyacı için mont → Destek, doğum günü için mont → Hediye, Akif'e tıraş bıçağı → Kişisel) v2 ile uyumlu.
   - **Kişisel / Hastane / Eğitim:** Kişisel / **Sağlık** / Eğitim olarak güncellenir; kırtasiye Kişisel'den Eğitim'e geçer.
   - **Ev vs Yemek, Araç/Ulaşım/Kiralama:** v2'deki Market/Yemek/Cafe ve Araç/Ulaşım kurallarıyla değiştirilir (Ev ve Kiralama v2'de yok).
   - "If an expense clearly fits none of the 17 categories" → "none of the listed categories".
4. **FIELD RULES'a eklenecekler:**
   - `person`: kime olduğu açıkça belirtilmişse; PEOPLE listesindeki Ad (takma ad eşleşirse karşılık gelen Ad); ekleri at
     ("Akif'e" → "Akif"). Belirsizse (ör. birden çok çocuk varken "çocuğa") gönderme. **Kullanıcının kendisi için gönderme.**
     İlişkiyi tahmin etme (Kişiler tablosundan gelir).
   - `event`: yalnızca EVENTS listesindeki yaşam olayları, yalnızca açıkça söylenmiş ya da net ima edilmişse. Ramazan/bayram olay değildir.
   - `major_purchase` (**sayısal eşik yok, tutar ölçüt değil**): yalnızca harcama şu dayanıklı varlık türlerinden birinin alımıysa
     `true`: taşıt (araba, motosiklet), konut (peşinat, konut kredisi taksiti), mobilya, beyaz eşya ve klima, uzun ömürlü cihaz
     (bilgisayar, telefon, tablet, televizyon), dayanıklı iş ekipmanı. Bakım, yakıt, aksesuar, kira, sarf malzemesi ve
     abonelik değildir. Emin değilsen gönderme; bu bir belirsizlik sayılmaz, soru sorma. Taksitli alımda tek çağrıda verilir,
     kod her taksite kopyalar. Liste prompt'ta tek yerde durur; gelir düzeyi değişse de güncelleme gerektirmez.
   - `note`: mevcut "Buying for someone else → ALWAYS document the recipient in note" kuralı **kaldırılır** (S20); alıcı yalnızca
     `person`'a yazılır. `note` döviz izi, bağlam/sebep ve açık "açıklama: …" yönergesi için kalır. Açık yönerge her durumda
     `note`'a gider (örnek: "kulaklık aldım açıklama kardeşim için" → note "kardeşim için"; kişi açıkça belli olduğu için `person` da doldurulur).
   - Faaliyet Gideri: `item` = nitelik (hosting, reklam…), `note` = iş/modelin adı, **note'un başında**, kullanıcının yazdığı şekliyle
     (serbest metin; sabit model listesi yok).
   - Market alışverişinde `item="Market"` alışkanlığı kaldırılır (kategori zaten Market).
5. **Yeni yer tutucular:** `{PEOPLE}` (aktif Kişiler: `Ad (ilişki; takma: a, b)` satırları; boşsa "No known people.") ve `{EVENTS}`
   (`OLAYLAR`). İkisi de statik bölümde, `{MESSAGE_TIME}`'dan önce. Doğum yılı prompt'a gönderilmez.
6. **EXAMPLES güncellemesi:**
   - Mevcut 15 örnek (`7153609`) korunur, şu değişikliklerle:
     - 4 "kardeşime harçlık", 5 "arkadaşıma ihtiyacı için mont", 6 "doğum günü için mont hediye", 7 "akife tıraş bıçağı",
       8 "kulaklık … açıklama kardeşim için": kategoriler aynı kalır, alıcı `person`'a yazılır. 4–7'de `note`'taki alıcı
       ifadeleri ("kardeşime", "Akif için" …) çıkarılır (S20); 5 ve 6'da niyet/vesile bilgisi ("destek için", "doğum günü hediyesi")
       `note`'ta kalabilir; 8'deki açık "açıklama" yönergesi `note`'ta kalır.
     - 11 "eczaneden vitamin": `Hastane` → **`Sağlık`**, `merchant=null` çıkarılır (K5).
     - 13 "iphone'u 6 taksitle": `major_purchase=true` eklenir.
     - 1, 2, 3, 9, 10, 12, 14, 15 değişmez (Giyim, Spor, Cafe, Ulaşım adları v2'de de var).
   - Eklenecek: "markette alışveriş yaptım 350 tl" → **Market** (item yok) · "16.000 tl zekat verdim" → Zekat ·
     "kardeşimin çocuğuna bayram harçlığı 500 tl" → Hediye + person · "düğünde çeyrek taktım 4000 tl" → Hediye · "kendi düğünümüz için salon
     kaporası 50000" → Tören ve Organizasyon + event Evlilik · "kasko yaptırdım 12000" → Sigorta · "motor aldım 6 taksit toplam
     240000" → installment + Araç + major_purchase · "motora yeni lastik taktırdım 4000" → Araç, major_purchase yok (karşıt örnek) ·
     "satış sitem için 500 tl reklam verdim" → Faaliyet Gideri, item reklam, note "Satış sitesi" · "hosting yeniledim 600 tl" →
     **Dijital** (karşıt örnek) · "lif satan teyzeye 1000 tl verdim" → araç çağrısı yok, Sadaka ve Bağış mı Destek mi diye sor.
   - Token bütçesi şimdilik sınırlayıcı değil; her kural için en az bir örnek bulunur.

### 6.2 Şema (`llmToolsOlustur_`)

- `category.enum` = aktif yapraklar (29). `description`: "Exactly one leaf category name; never a group name."
- Opsiyonel `person`, `event` (enum), `major_purchase` (BOOLEAN), iki ekleme aracında da. `required` listeleri değişmez.
- "Optional parameters: never send null/empty" kuralı geçerli; `groqNullTemizle_` `null`'ları zaten atıyor.

### 6.3 Değişmeyenler

`get_recent_expenses`, `sum_recent_expenses`, `amount_type`, tarih alanları, Katman 1/2 hata akışı.

---

## 7. Test ve doğrulama planı

### 7.1 Birim / entegrasyon (Node mock, scratchpad'te; repoya girmez)

- `kategoriKatalogu_` / `kisilerKatalogu_`: başlık eşleme, pasif satırların dışlanması, eksik sekmede anlaşılır hata.
- `getTargetSheet_`: yalnızca `"GİDER VERİTABANI"` seçilir; sekme sırası değişse de doğru sekme; sekme yoksa hata.
- `dogrulaKategori_`: 29 yaprağın hepsi kabul (özellikle K1'deki üç çok kelimeli ad), grup adları ve eski adlar red.
- `buildSystemInstruction_`: hiç `{…}` yer tutucu kalmaması, grup başlık sırası, "17" ifadesinin kalmaması, `{MESSAGE_TIME}`'ın en sonda olması.
- `llmToolsOlustur_`: enum = aktif adlar; yeni alanlar opsiyonel; `groqKucukTip_` sonrası `boolean`.
- `FUNCTION_MAP` + `llmPartsGenislet_`: `person/event/major_purchase` çevirisi, çoklu kalemde kalem başına doğru aktarım.
- `harcamaEkle` / `taksitliHarcamaEkle` (mock sheet): 9 kolon yazımı, her taksitte aynı Kişi/Olay/Büyük Alım, takma ad → Ad,
  bilinmeyen kişi uyarısı, geçersiz olay reddi, onay metni.
- `readTopRows_` / `/son` / `/toplam`: 9 kolonla regresyon.
- Kurulum: kuru modda **sıfır yazma** (yazma-casuslu mock); iki kez üst üste uygulamada ikinci çalıştırmanın tamamen ATLA olması;
  başlık uyuşmazlığında ve J/K/L'de veri bulunduğunda durma; sekmelerin sona eklenmesi; Takvim öz-denetim tarihleri ve çakışmasızlık.
- `teshisKategorizasyon`: yasak jeton taraması + sıfır yazma.

### 7.2 Değerlendirme (eval) yaklaşımı (tasarım; bu planın uygulanması için gerekli değil)

- **Test seti:** kullanıcının uyarlayıp düzelttiği eski kayıtlar (öncelik: en yüksek tutarlı ~300) + Bölüm 7.1 senaryoları.
  Her vaka: `mesaj`, `mesajTarihi`, beklenen `category`, `person`, `event`, `major_purchase`, beklenen "soru sorulmalı" bayrağı.
- **Saklama:** prod'da değil; **test spreadsheet'inde** bir `eval` sekmesi (5 destek tablosu sınırını etkilemez).
- **Koşucu:** Apps Script'te `llmEvalParti(baslangic, adet)`. TEST profilini kullanır, fonksiyon çalıştırmaz, sonuçları test
  spreadsheet'ine yazar. TPM ve 6 dakikalık çalışma sınırı nedeniyle **parti parti, elle** çalıştırılır. Periyodik tetikleyici yok.
- **Metrikler:** kategori doğruluğu (yaprak ve grup), karışıklık matrisi (Destek/Hediye, Market/Yemek, Dijital/Faaliyet Gideri),
  person/event/major_purchase doğruluğu, "sormalıydı ama kaydetti" oranı (en tehlikeli hata), geçersiz tool çağrısı oranı, prompt token'ı.
- Prompt değişikliği karşılaştırması: aynı set eski ve yeni prompt ile çalıştırılıp fark raporu çıkarılır.

### 7.3 Kabul kriterleri

1. Kurulum test kopyasında kuru + gerçek + ikinci gerçek çalıştırmada beklenen çıktıyı veriyor; ana tablonun veri hücreleri (D3:I)
   kurulum öncesi ve sonrası **birebir aynı** (kurulumun başında ve sonunda salt-okunur özet karşılaştırması).
2. 29 yaprağın her biri bir `llmTest_*` ile en az bir kez doğru kaydediliyor (test spreadsheet'inde gerçek yazımla).
3. Ön planın Bölüm 7 senaryolarının tümü beklenen kayıt şekliyle sonuçlanıyor (niyetsiz para → soru; belirtilmemiş hosting → Dijital).
4. Büyük Alım yalnızca listedeki varlık türlerinde işaretleniyor; karşıt örneklerde (lastik, yakıt, kulaklık aksesuarı) işaretlenmiyor.
5. Eski özellik regresyonu yok: tarih, taksit, çoklu harcama, kısmi netleştirme, `/son`, `/toplam`, retry akışı.
6. `teshisKategorizasyon()` HATA seviyesinde bulgu vermiyor.
7. Prompt token sayısı ölçülüp not ediliyor (sınır değil; ileride optimizasyon için referans).

---

## 8. Geçiş, canlıya alma ve geri alma

### 8.1 Canlıya alma sırası

1. **Test spreadsheet'inde tam prova** (`TEST_MODE=true`): kurulum → kod (`clasp push` ile HEAD; editörden test) → Bölüm 7.3.
   **Dikkat:** `TEST_MODE` bir Script Property olduğu için canlı Web App de (dondurulmuş versiyon dahil) çalışma anında okur ve
   test tablosuna yazar. Prova kısa bir pencerede yapılır; bu süre boyunca bot kullanılmaz. Prova bitince `TEST_MODE` kapatılır.
2. Prod'da yedek (kurulumun yedek adımı + Sürüm geçmişinde adlandırılmış sürüm).
3. **Prod'da kurulum** (`kurulumKategorizasyonUygula()`). Eski kod çalışmaya devam eder: D:I'ye yazar, J/K/L'yi boş bırakır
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
- **Sheet:** yeni sekmeler silinebilir, J2:L2 başlıkları ve doğrulamalar kaldırılabilir. En kötü durumda yedek kopyadan ya da
  Sürüm geçmişinden geri dönülür (o andan sonra yazılan satırlar elle taşınır).
- **Prompt:** kodla birlikte döner. `Kategoriler` sekmesindeki bir tanım düzenlemesi sekmenin Sürüm geçmişinden geri alınır.

---

## 9. Riskler ve açık noktalar

| # | Risk | Etki | Önlem |
|---|---|---|---|
| R1 | K1: çok kelimeli kategoriler `harfBuyukYap_` yüzünden reddedilir | 3 kategori kaydedilemez | Faz 2'de doğrulamada `===`, birim testle kilitlenir |
| R2 | `Kategoriler` sekmesinin elle bozulması (silme, ad değişikliği, boş Aktif) | Prompt/enum bozulur ya da tüm mesajlar hata verir (retry'a girer, kaybolmaz, ama saatlerce gecikebilir) | Uyarı modunda koruma, `teshisKategorizasyon`, okuma katmanında anlaşılır hata |
| R3 | Prompt büyümesi | Daha sık 429; retry ile 10 dk+ gecikme | Kullanıcı kararıyla kabul edildi; token sayısı ölçülüp izlenir, optimizasyon sonraya |
| R4 | Büyük Alım'ın sınır durumları (ör. pahalı ama kısa ömürlü ürün, tek parça küçük mobilya) | Tutarsız bayrak | Kapalı varlık türü listesi + karşıt örnekler; eval'de ayrı metrik; liste prompt'ta tek yerde, gerektiğinde güncellenir |
| R5 | Büyük tabloda sıralama/formül maliyeti (taksit başına ayrı sıralama + Analiz yeniden hesaplama) | `doPost` süresi uzar | 60k satır provası; gerekirse taksitte tek sıralama (ayrı küçük iyileştirme) |
| R6 | Kişi listesinin Groq'a gönderilmesi | Ad/ilişki bilgisi dış sağlayıcıya gider (mesajlarda zaten gidiyor) | Yalnızca Ad/takma ad/ilişki; doğum yılı gönderilmez |
| R7 | Intl umalqura desteği yok ya da sapma var | Takvim üretilemez | Öz-denetim, durma, kullanıcıya sorma |
| R8 | `TEST_MODE` provasının canlı botu da test tablosuna yönlendirmesi | Prova sırasında gelen gerçek harcamalar test tablosuna yazılır | Kısa prova penceresi, bu sürede bot kullanılmaz |
| R9 | Kurulum–deploy arasında eski kodla yazılan satırlar | Eski adlarla kalırlar | Uyarlama deploy sonrası bir kez daha kontrol edilir (Bölüm 8.2) |
| R10 | `get_recent_expenses` "en son eklenen" yerine "en büyük tarihli" satırları veriyor | Mevcut davranış | Kapsam dışı; ayrı iş olarak ele alınacak |

Doğrulama maddeleri (V): V1 uyarı modundaki doğrulamanın script yazımını engellememesi · V2 Intl umalqura · V3 sayfa büyüyünce
doğrulama aralığının yeni satırları kapsaması · V4 `ss.copy()`'nin yalnızca spreadsheets kapsamıyla çalışması ·
V5 `FILTER`/`ARRAYFORMULA` sonucunun satır yetmediğinde sekmeyi otomatik büyütmesi · V6 60k satırda yazma süresi.

Gizli bilgi notu: okunan dosyalarda sır yok (anahtarlar Script Properties'ten okunuyor). `.clasp.json` script kimliği içeriyor
(sır değil, repoya girmiyor). Bu plana kimlik/ID yazılmadı.

---

## 10. Kullanıcı kararları (2026-11-29)

| Konu | Karar |
|---|---|
| S1 Kategori kaynağı | `Kategoriler` sekmesi çalışma anında tek kaynak |
| S2 Eski kategori değerleri | Pasif satır **yok**; eski/yeni ayrımı **yok**. Kullanıcı eski verileri paralelde uyarlayıp sheet'te güncelleyecek |
| S3 Yeni kolonlar | J ve K boş; yeni kolonlar J=Kişi, K=Olay, L=Büyük Alım |
| S4 Sekme adı | `"GİDER VERİTABANI"` koda sabit yazılır (`SHEET_NAME`/ilk sekme mantığı kaldırılır) |
| S5 Bilinmeyen kişi | Olduğu gibi yazılır, onay mesajında uyarılır; tabloya otomatik eklenmez |
| S6 Büyük Alım | Kalır; **sayısal eşik yok**. LLM kapalı bir varlık türü listesine göre işaretler; Analiz'de eşik uyarısı yok |
| Kişi ve Olay | İkisi de kalır (Kişi: kişi bazlı analiz; Olay: yaşam olayı toplamları) |
| S7 Tanım dili | `Kategoriler` tanımları Türkçe |
| S8 Arife | Ramazan Bayramı arifesi Ramazan'da (Bayram 1–3 Şevval); Kurban Bayramı arifesi bayramda (9–13 Zilhicce) |
| S9 Varsayılanlar | Kask/eldiven araç için alınmışsa Araç (spor amaçlıysa Spor); KYK yurdu Eğitim'den çıkar, barınma olarak Konut Ödemesi'ne not (veride yok); sporcu gıdası Spor; bilet Ulaşım; konaklama Seyahat |
| S10 Faaliyet Gideri model adı | note'un başında, serbest metin; sabit liste yok |
| S11 Onay mesajı | Kişi/Olay/Büyük Alım onay mesajında gösterilir; `/son`'a Kişi eklenir |
| S12 `item="Market"` | Kaldırılır |
| S13 Kendine harcama | Kişi boş kalır |
| S14 Olay listesi | Kod sabiti `OLAYLAR` |
| S15 Takvim aralığı | 2017–2100 |
| S16 Test provası | Kısa pencerede `TEST_MODE` ile; prova sırasında bot kullanılmaz |
| S17 Döviz kuralı | `7153609` ile zaten eklendi (AMOUNT & CURRENCY RULES); v2'de aynen korunur |
| S18 `/son` sıralaması | Kapsam dışı, ayrı iş |
| S19 Eval koşucusu | Apps Script, TEST profili, parti parti elle |
| Token | Şimdilik optimizasyon yok; öncelik doğru çıktı; `Örnekler` prompt'a dahil |

| S20 Alıcı bilgisi | Yalnızca `person`'a yazılır; `note`'a alıcı yazdıran kural kaldırılır (`note` döviz izi, bağlam ve açık "açıklama:" yönergesi için kalır) |

**Uygulama onayı ENGELLİ:** Bölüm 11'deki firma tanıma tartışması netleşip kararları bu dosyaya işlenmeden geliştiricinin uygulama
onayı kabul edilmez (kullanıcı kuralı). Sıra: Bölüm 11 tartışması → kararların işlenmesi → açık onay → Faz 0.

---

## 11. Tartışma konusu: firma tanıma ve kendini geliştiren firma listesi (⛔ engelleyici, netleşmedi)

> Kullanıcı isteği (2026-11-29). Bu bölüm henüz bir tasarım değil, **tartışma gündemidir**. Aşağıdaki sorular kullanıcıyla
> konuşulup kararlar 11.6'ya yazılmadan uygulamaya geçilmez.

### 11.1 Problem

- Kullanıcı yerel işletmelerden (ör. İstanbul'da butik bir kahveci) sık alışveriş yapıyor. Dil modeli global olduğu için bu özel
  adları tanımayabiliyor: adı `merchant`'a yazmıyor, ekini doğru atamıyor ya da genel bir kelime sanıp atlıyor.
- Bugün bunun tek yolu kullanıcının adı tırnakla ya da "firma: X" yönergesiyle belirtmesi. Kullanıcı bunu her seferinde yapmak istemiyor.
- Fikir: `GİDER VERİTABANI`'nın Firma (F) kolonuna doğru yazılmış benzersiz firma adlarının bir kısmı her istekte prompt'a
  "bilinen firmalar" olarak verilir. Kullanıcı bir firmayı birkaç kez düzgün kaydettikten sonra model o adı tanır. Liste veriyle
  birlikte büyüdüğü için sistem zamanla kendini geliştirir.

### 11.2 Mevcut durumla ilişkisi

- Ön planın 2.8 kararı **"Firmalar tablosu eklenmeyecek"** diyor. Bu fikir yeni bir sekme açmadan, listeyi ana tablonun F
  kolonundan türeterek bu kararla uyumlu kurulabilir. Ayrı bir sekme istenirse 2.8 kararının açıkça değiştirilmesi gerekir.
- Benzer bir mekanizma `Kişiler` için zaten planda var (`{PEOPLE}`); fark, Kişiler'in elle bakılan bir tablo, firma listesinin ise
  veriden türetilmesi.
- Prompt'ta `7153609` ile gelen "firma: X" / "mağaza X" açık yönergesi var. Bu, ilk kayıt için doğal bir yol: ilk seferde
  "firma: X" yazılır, sonraki seferlerde liste sayesinde gerekmez.
- Eski verinin %46'sında Firma boş ve yazımlar tutarsız. Kullanıcının paralel yürüttüğü veri uyarlaması Firma kolonunu da
  temizlerse liste ilk günden işe yarar.

### 11.3 Netleştirilecek sorular

**Tartışmaya başlanacak sorular (diğerleri büyük ölçüde bunlara bağlı):**
- **B1. Liste nereden gelsin?** F kolonundan otomatik türetilsin mi, yoksa elle bakılan ayrı bir kaynak mı olsun (ön planın
  "Firmalar tablosu eklenmeyecek" kararının değişmesi gerekir)? → aşağıdaki 1. soru
- **B2. Hangi firmalar gönderilsin?** Ör. en az 2 kez geçmiş olanlar arasından sıklık ve yakınlığa göre ilk N. N kaç? → 2. soru
- **B3. Firma adının yanında olağan kategorisi de verilsin mi** ("Cups Clouds → Cafe")? Kategori doğruluğunu artırabilir, ama
  aynı firmadan farklı türde alışverişte modeli yanıltabilir. → 5. soru

**Kullanıcının ilk düşündüğü seçenekler (2026-11-29, tartışmaya açık, karar değil):**
- **Seçenek A:** her istekte Firma kolonunun benzersiz değerleri alınır, ilk 50 tanesi prompt'a verilir.
- **Seçenek B:** liste Script Properties'e kaydedilir ve her 10–20 istekte bir güncellenir; aradaki isteklerde kayıtlı liste kullanılır.
- Tartışılacak ayrıntılar: A'da "ilk 50"nin sıralama ölçütü (sıklık, yakınlık, alfabetik değil) ve 60 bin satırda her istekte
  okuma süresi; B'de istek sayacının nerede tutulacağı (Script Property, eşzamanlı isteklerde kilit gerekip gerekmediği),
  Script Property boyut sınırı (değer başına ~9 KB; 50 firma adı + kategori ipucu buna sığar) ve yeni bir firmanın listeye en geç
  kaç istek sonra gireceği. Her iki seçenek de periyodik tetikleyici gerektirmiyor (kullanıcı kuralıyla uyumlu).

**Tüm sorular:**

1. **Kaynak:** Liste F kolonundan çalışma anında mı türetilsin (yeni sekme yok), yoksa elle bakılan ayrı bir kaynak mı olsun
   (2.8 kararının değişmesi gerekir)? Ya da ikisinin karışımı (türetilmiş liste + Script Property'de küçük bir "her zaman dahil et" listesi)?
2. **Hangi "bir kısmı":** 60 yılda binlerce firma birikir; hepsi gönderilemez. Seçim ölçütü ne olsun?
   - en sık kullanılan N firma (N kaç: 50, 100, 200?)
   - son X ayda kullanılanlar (yakınlık)
   - sıklık ve yakınlığın birleşimi
   - en az kaç kez geçmiş olmalı (tek seferlik yazım hatalarının listeye girmemesi için, ör. ≥2)
3. **Yazım varyantları ve kanonik ad:** "Cups Clouds", "Cups&Clouds", "Cupsclouds" aynı firma. `harfBuyukYap_` her kelimenin
   baş harfini büyüttüğü için bazı markaların doğal yazımı da değişiyor ("MediaMarkt" → "Mediamarkt"). Model, mesajda listedeki
   bir ada yakın bir ifade görünce listedeki yazımı mı kullansın? Kod tarafında büyük/küçük harfe duyarsız birebir eşleşmeyle
   kanonik yazıma çevirme yapılsın mı? `harfBuyukYap_`'ın firma adına uygulanması sürsün mü?
4. **Takma adlar:** Kullanıcı bir yeri farklı adlarla anabilir ("bizim kahveci", kısaltmalar). Bunlar desteklenecek mi?
   Desteklenecekse nerede tutulur (yeni tablo yok kuralı varken)?
5. **Firma → olağan kategori ipucu:** Listede firma adının yanında o firmada en sık kullanılan kategori de verilsin mi
   ("Cups Clouds → Cafe")? Kategori doğruluğuna katkısı büyük olabilir, ama aynı firmadan farklı kategoride alışveriş
   (Migros'tan market ya da ev eşyası) modeli yanlış yönlendirebilir. Yalnızca "ipucu, kural değil" olarak mı verilsin?
6. **Hatalı adın kendini pekiştirmesi:** Model bir kez yanlış bir ad yazarsa ("Teknos") ve bu listeye girerse sonraki kayıtları da
   etkiler. Önlem ne olsun: en az geçme sayısı, kullanıcının F kolonunu düzenli temizlemesi, bir teşhis fonksiyonunun benzer adları
   (olası varyantları) raporlaması?
7. **Soğuk başlangıç:** Model adı tanımayıp `merchant`'ı boş bırakırsa ad listeye hiç girmez. Kullanıcı bu kaydı sheet'te elle
   düzeltirse liste öğrenir. Bu yeterli mi, yoksa bot "firma algılanmadı" gibi bir geri bildirim mi vermeli?
8. **Okuma maliyeti ve tazelik:** F kolonu her istekte okunursa 60 bin satırda gecikme artar. Seçenekler: her istekte okumak,
   CacheService ile birkaç saatlik önbellek, ya da yazım anında güncellenen küçük bir özet (Script Property). Periyodik tetikleyici
   kullanılmaz (kullanıcı kuralı). Hangi tazelik yeterli?
9. **Prompt'taki yeri ve boyutu:** `{KNOWN_MERCHANTS}` yer tutucusu statik bölümde, `{MESSAGE_TIME}`'dan önce durur. Liste veriyle
   değiştiği için önek önbelleklemesi azalır; token şu an öncelik değil, ama liste boyutu bir üst sınırla tutulmalı.
10. **Genel kelime kuralıyla ilişkisi:** "market", "kafe", "eczane" tek başına firma değil. Listede adı genel bir kelime içeren
    yerel firmalar ("Yıldız Market", "Köşe Kafe") bu kuralla çakışır mı?
11. **Gizlilik:** Firma listesi her istekte Groq'a gider. Kullanıcı için sorun mu? (Mesajlarda zaten gidiyor.)
12. **Kapsam ve sıra:** Bu özellik v2'nin parçası mı olsun (Faz 2 katalog katmanı + Faz 4 prompt), yoksa v2 canlıya alındıktan
    ve Firma kolonu temizlendikten sonra ayrı bir faz mı?
13. **Ölçüm:** Eval setine yerel firma adı içeren vakalar eklenip "merchant doğru yakalandı mı" metriği takip edilsin mi
    (listeyle ve listesiz karşılaştırma)?

### 11.4 Ajanın ilk görüşü (tartışma için, karar değil)

- Kaynak olarak yeni sekme açmadan F kolonundan türetme, mevcut kararlarla en uyumlu ve en basit yol.
- Seçim için "en az 2 kez geçmiş, sıklık + yakınlık sırasına göre ilk N" makul bir başlangıç; N eval ile ayarlanır.
- Kanonik yazım için kod tarafında büyük/küçük harfe duyarsız birebir eşleşme yeterli; bulanık eşleşme (fuzzy) ilk sürümde gereksiz karmaşıklık.
- Kategori ipucu değerli görünüyor, ama "ipucu" olarak etiketlenmeli ve eval ile ölçülmeli.
- Uygulama sırası olarak v2 kategori geçişinden sonra ayrı bir faz daha güvenli: iki değişikliğin etkisi ayrı ölçülür.

### 11.5 Plana olası etkileri (karara göre)

- Faz 2: `firmaKatalogu_()` (F kolonundan türetme, seçim, önbellek).
- Faz 3: `merchant` için kanonik yazıma çevirme (11.3-3 kararına göre).
- Faz 4: `{KNOWN_MERCHANTS}` yer tutucusu ve FIELD RULES'ta "bilinen firma" kuralı.
- Faz 5: `teshisKategorizasyon()`'a firma varyant raporu; eval'e yerel firma vakaları.
- Bölüm 2.8 kararı (yalnızca ayrı kaynak seçilirse) ve Bölüm 9 riskleri.

### 11.6 Kararlar

_Henüz yok. Tartışma sonrası buraya yazılacak; ardından ilgili fazlar güncellenecek ve bu bölümün engel notu kaldırılacak._ Önerilen başlangıç: Faz 0 (test kopyası + Intl denemesi),
ardından Faz 1–5 yerelde ve test kopyasında; canlıya alma (Faz 7) ayrıca onaylanır.
