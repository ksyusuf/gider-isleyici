# gider-isleyici — Telegram Harcama Botu

`gider-isleyici`, Google Apps Script tabanlı bir Telegram harcama botudur.
Telegram'a Türkçe doğal dille yazılan harcama mesajları LLM (Groq) function
calling ile ayrıştırılıp, bu Apps Script projesinin bağlı olduğu Google
Sheets tablosuna doğrudan yazılır.

## Gerekli Script Properties

Apps Script editöründe **Project Settings → Script Properties** kısmından
ekleyin:

| Anahtar               | Zorunlu                       | Açıklama                                                                                                                                                |
| --------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LLM_PROD_API_KEY`    | ✅                            | Prod LLM (Groq) API anahtarı — `doPost` ve retry akışı bunu kullanır                                                                                    |
| `LLM_PROD_MODEL`      | ✅                            | Prod model adı (örn. `openai/gpt-oss-20b`); hesabın erişebildiği adlar için `llmModelleriListele()`                                                     |
| `LLM_PROD_REASONING_EFFORT` / `LLM_TEST_REASONING_EFFORT` | opsiyonel | `low` / `medium` / `high`. Önerilen: `medium` (doğruluk öncelikli); boşsa gönderilmez (modelin varsayılanı) |
| `LLM_PROD_PROVIDER`   | opsiyonel                     | Sağlayıcı adaptörü; varsayılan `groq`                                                                                                                   |
| `LLM_TEST_API_KEY` / `LLM_TEST_MODEL` / `LLM_TEST_PROVIDER` | test için | Aynı üçlü, yalnızca `llmTest()` / `llmModelleriListele()` (LLMTest.js) için; prod akışına dokunmaz                                     |
| `TELEGRAM_TOKEN`      | ✅                            | BotFather'dan alınan bot token'ı                                                                                                                        |
| `CHAT_ID`             | önerilir                      | Botu kullanacak kişinin Telegram chat id'si. Boş bırakılırsa **herkes** webhook URL'ine mesaj gönderip botu kullanabilir                                |
| `TEST_MODE`           | opsiyonel                     | `"true"` verilirse prod tablo yerine `TEST_SPREADSHEET_ID` kullanılır                                                                                   |
| `TEST_SPREADSHEET_ID` | `TEST_MODE=true` iken zorunlu | Test/kopya spreadsheet ID'si                                                                                                                            |
| `SHEET_NAME`          | KULLANILMAZ                   | Artık okunmaz: ana sekme koda sabit `GİDER VERİTABANI` (kullanıcı silebilir)                                                                            |
| `WEBAPP_URL`          | önerilir                      | Deploy sonrası **Manage deployments**'tan kopyaladığınız `/exec` URL'i. `kurulumWebhook()`'un doğru URL'i kullanmasını garantiler (bkz. Kurulum adım 4) |

## Kurulum

1. Bu repoyu bir Apps Script projesine bağlayın:

   ```bash
   cp .clasp.json.example .clasp.json
   # .clasp.json içindeki scriptId'yi kendi Apps Script projenizle değiştirin
   clasp push
   ```

2. Yukarıdaki Script Properties'i girin.
3. Apps Script editöründen **Deploy → New deployment → Web app** seçip
   `Execute as: Me`, `Who has access: Anyone` ayarlarıyla deploy edin.
4. Editörden `kurulumWebhook` fonksiyonunu bir kez elle çalıştırarak Telegram
   webhook'unu bu deployment URL'ine bağlayın (loglarda Telegram'ın
   `{"ok":true, ...}` yanıtını görmelisiniz).
5. Botu Telegram'dan test edin. Webhook'u kaldırmak isterseniz `webhookSil`
   fonksiyonunu çalıştırın.

### Kategorizasyon v2 kurulumu (kod deploy'undan ÖNCE, bir kez)

Kategoriler artık kodda değil `Kategoriler` sekmesindedir; kod `Kategoriler`
sekmesi yokken hata verir. Sırayla, Apps Script editöründen:

1. Elle yedek: `GİDER VERİTABANI` ve `telegram_queue` sekme kopyaları + Sürüm
   geçmişinde adlandırılmış sürüm.
2. `kurulumKategorizasyonKuru()` — hiçbir şey yazmaz, yapılacakları ve olası
   hataları (başlık uyuşmazlığı vb.) listeler.
3. `kurulumKategorizasyonUygula()` — `ss.copy()` yedeği alır; ana tabloyu eski
   düzenden (başlık D2, veri D3) yeni düzene (başlık A1, veri A2) taşır (1. satır
   ve A:C **boşsa** siler, doluysa durur; veri değerleri korunur ve karşılaştırılır);
   6 sekmeyi (Kategoriler, Dönemler, Takvim, Kandiller, Endeks, Analiz) sona ekler,
   G1:H1 başlıklarını (`Olay`, `Büyük Alım`), doğrulamaları, korumayı ve görünümü
   (başlık rengi #7030a0, yazı tipi Nunito) kurar. Tekrar çalıştırmak güvenlidir.
4. **Taşıma sonrası eski bot kodu yanlış sütuna yazar:** 3. adımdan hemen sonra
   (arada Telegram'dan mesaj atmadan) `clasp push` + `deploy.ps1` (kullanıcı açıkça isterse).

Yardımcılar: `kurulumTakvimUzat()` (Takvim'i 2100'e tamamlar),
`kurulumDogrulamalariYenile()` (`OLAYLAR` değişince / sayfa büyüyünce),
`kurulumGorunumuYenile()` (başlık rengi + Nunito'yu yeniden uygular),
`firmaListesiniYenile()` (bilinen firma listesini hemen yeniler),
`teshisKategorizasyon()` (salt-okunur tutarlılık raporu).

## Sorun giderme — `webhookDurumu()`

Bot **aynı cevabı tekrar tekrar gönderiyorsa** ya da **hiç cevap vermiyorsa**,
ilk bakılacak yer editörden elle çalıştırılan `webhookDurumu()` fonksiyonudur.
Telegram'ın `getWebhookInfo` çıktısını loglar; önemli alanlar:

| Alan                   | Ne anlama gelir                                                                                                    |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `url`                  | Webhook'un bağlı olduğu adres. Boşsa webhook kurulu değil; `/dev` ile bitiyorsa yanlış (anonim çağrılarda 401 verir) |
| `pending_update_count` | Teslim edilememiş, kuyrukta bekleyen update sayısı. Sıfırdan büyükse teslimat tıkanmış demektir                     |
| `last_error_message`   | Telegram'ın teslimatı neden başarısız saydığı — yanıt zaman aşımı mı, 2XX olmayan bir yanıt mı                      |

### Tekrar eden mesajlar

Telegram, webhook isteğine 2XX dışı bir yanıt aldığında **aynı update'i üstel
geri çekilmeyle saatlerce yeniden gönderir**. Bot kendi mesajlarını asla geri
almaz — tekrar eden mesajların sebebi her zaman budur, bir yankı döngüsü değil.

**Kök sebep ve düzeltmesi:** Apps Script Web App'e gelen POST önce bir Google
front-end sunucusuna düşer ve `ContentService` çıktısında bu sunucu `302 Found`
ile yönlendirme yapar. Telegram doğrudan 2XX bekler, redirect'i takip etmez ve
teslimatı başarısız sayar. Bu yüzden `respondOk_()` **`HtmlService.
createHtmlOutput()`** kullanır — `ContentService`'e geri dönülmemelidir.

**Savunma katmanı:** `doPost` ayrıca `update_id` bazlı dedup uygular
(`isYeniUpdate_`, `Main.js`): işlenmiş en yüksek `update_id`, işlemin
**başında** Script Properties'e (`SON_UPDATE_ID`) yazılır. `update_id` kesin
artan olduğu için gelen id bu işaretten büyük değilse update sessizce atlanır.
Süresi dolmaz, büyümez. Yani bir mesaj **en fazla bir kez** işlenir: tek cevap,
tabloda tek satır.

> ⚠️ Bot token'ı değişirse `update_id` sayacı sıfırlanır. Script
> Properties'ten `SON_UPDATE_ID`'yi **elle silin**, aksi halde yeni botun tüm
> mesajları "eski" sayılıp atlanır.

Doğru çalıştığının kanıtı `webhookDurumu()` çıktısıdır: `last_error_message`
**olmamalı**, `pending_update_count` **0** olmalı. Executions listesinde de bir
mesaj için tek bir `doPost` görünmelidir.

### Logları göremiyorum

Apps Script, **anonim çağıranlar** tarafından tetiklenen Web App
execution'larının Cloud günlüklerini, projeye standart bir GCP projesi
bağlanmadıkça sahibine göstermez. Telegram anonim bir çağıran olduğu için
Executions listesinde `doPost` satırları **görünür ama açılıp log okunamaz** —
`Execute as: Me` olması bunu değiştirmez.

Logları görmek için Project Settings → **Google Cloud Platform (GCP) Project**
kısmından standart bir GCP projesi bağlayın; ardından loglar Cloud Logging'de
(Logs Explorer) tam olarak görünür.

Bu yapılmadan da doğrulanabilecek iki şey var ve bunlar her zaman görünür:
execution **sayısı** ve **süreleri**, bir de **durum sütunu** (Tamamlandı /
Başarısız). Cevapsız kalan bir mesajda durum sütunu tek başına çok şey söyler.

## Dosya yapısı

Kod, sorumluluklarına göre 9 dosyaya ayrılmıştır (Apps Script'te tüm proje
dosyaları aynı global scope'u paylaşır, dosya sırası önemli değildir; `retry/`
bir alt dizin olsa da bunu değiştirmez — clasp `rootDir: ""` +
`skipSubdirectories: false` ile alt dizinleri de push eder):

| Dosya                     | İçerik                                                                                                                 |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `Config.js`               | `CONFIG`, `TIME_ZONE`, `SHEET_LAYOUT`, `ANA_SAYFA_ADI`, `OLAYLAR`, `llmToolsOlustur_` (LLM function declarations)    |
| `Kategoriler.js`          | `kategoriKatalogu_()`: `Kategoriler` sekmesinden aktif yapraklar (prompt, şema enum'u ve doğrulamanın tek kaynağı)     |
| `Firmalar.js`             | Bilinen firma listesi (Script Properties önbelleği, 14 gün) + `firmaAdaylari_` (mesaja göre ≤5 aday)                   |
| `Kurulum.js`              | Kategorizasyon v2 kurulum fonksiyonları (`kurulumKategorizasyonKuru/Uygula`, `KATEGORI_TOHUM`)                         |
| `Teshis.js`               | Salt-okunur teşhis fonksiyonları (`teshis*`, `teshisKategorizasyon`)                                                   |
| `Expenses.js`             | Sheets A:H yazma/okuma/sıralama yardımcıları + `harcamaEkle` / `taksitliHarcamaEkle` / `sonHarcamalariGetir` / `sonHarcamalariTopla` |
| `Logging.js`              | Ortak loglama (`log_`, `logHata_`)                                                                                     |
| `LLM.js`                  | `FUNCTION_MAP`, sağlayıcıdan bağımsız LLM çekirdeği (systemInstruction, Katman 1 tekrar deneme, hata sınıflandırma, `mesajiIsleVeYanitla_`) |
| `LLMGroq.js`              | Groq adaptörü (OpenAI uyumlu `chat/completions`; yanıtı ortak `parts` biçimine normalize eder)                          |
| `LLMTest.js`              | Yan etkisiz API testi: `llmTest()`, `llmTest()` / `llmTest_coklu()` gibi harcama tipi başına tek-istek fonksiyonları, `llmModelleriListele()` (TEST profili)                                              |
| `Telegram.js`             | Telegram gönderim (`sendTelegramMessage_`), `/` komut işleme (`islemKomut_`), LLM sonuçlarını cevaba birleştirme (`islemSonuclariniBirlestir_`) |
| `Main.js`                 | `update_id` dedup (`isYeniUpdate_`), `doPost` webhook giriş noktası, `kurulumWebhook`/`webhookDurumu`/`webhookSil`     |
| `Queue.js`                | Fitness projesiyle paylaşılan Telegram mesaj kuyruğu (`kuyrugaEkle_`, `telegram_queue` sekmesi)                        |
| `retry/RetryCore.js`      | LLM geçici/kalıcı hatalarında Katman 2 — otomatik motor: mesaj bazlı, tek seferlik trigger'larla dakika/saat ölçekli tekrar deneme (`telegram_queue` sekmesinin E:L kolonları) |
| `retry/RetryCommands.js`  | Katman 2'nin manuel komut yüzeyi (`/pesedilenler`, `/pesdene`), teşhis: `yenidenDenemeKuyruguDurumu()`                 |

## Sheets sütun sözleşmesi

`A:H` sütunları → `TARİH, TUTAR, FİRMA, TÜR, MALZEME, AÇIKLAMA, OLAY, BÜYÜK ALIM`; başlık 1. satırda, veri
`Config.js` içindeki `SHEET_LAYOUT.START_ROW` (varsayılan `2`) satırından
itibaren yazılır ve her eklemeden sonra tablo TARİH sütununa göre azalan
sıralanır (en güncel tarih her zaman en üstte). Kendi tablonuz farklı bir
satır/sütundan başlıyorsa `Config.js` içindeki `SHEET_LAYOUT` sabitini
güncellemeniz yeterlidir.

## Test modu

`clasp push` sonrası kendi hesabınızda boş bir "test spreadsheet" oluşturup
ID'sini `TEST_SPREADSHEET_ID`'ye, `TEST_MODE`'u `"true"`'ya ayarlarsanız bot
gerçek tabloya hiç dokunmadan çalışır. Prod'a almadan önce `TEST_MODE`'u
kaldırmayı (veya `"false"` yapmayı) unutmayın. **Kategorizasyon v2 için bu mod
kullanılmaz** (karar S16): `TEST_MODE`'u açmayın; canlı Web App de onu okur ve
gerçek harcamaları yanlış tabloya yazar.

## clasp.json

{
"scriptId": "SCRIPT_ID",
"rootDir": "",
"scriptExtensions": [".js", ".gs"],
"htmlExtensions": [".html"],
"jsonExtensions": [".json"],
"filePushOrder": [],
"skipSubdirectories": false
}
