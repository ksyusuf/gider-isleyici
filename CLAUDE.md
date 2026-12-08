# gider-isleyici — Proje Notları (Claude için)

`gider-isleyici`, Telegram'a Türkçe doğal dille yazılan harcama mesajlarını
Google Gemini function calling ile ayrıştırıp doğrudan bir Google Sheets
tablosuna (D:I sütunları) yazan bir Google Apps Script Web App'idir. Proje
eskiden bir Google Docs + Python/Flask akışı olarak başlamıştı; o akış
tamamen kaldırıldı (bkz. "Geçmiş" bölümü) ve bu proje artık tek başına bu
Apps Script akışından ibaret. Dosyaların çoğu repo kökünde; `retry/` alt
dizini SADECE Katman 2 (otomatik tekrar deneme) dosyalarını gruplar (bkz.
aşağıdaki "Ne yapıldı" ve "Script'lerin modülerleştirilmesi" bölümleri) —
Apps Script tüm dosyaları aynı global scope'ta çalıştırdığı için alt dizin
kullanımının çalışma zamanı etkisi yoktur, sadece organizasyoneldir. Detaylı
kurulum için `README.md`'ye bakın.

## Önemli Kurallar

**Geliştirici AÇIKÇA istemedikçe `clasp` (push/deploy/pull dahil) ve GitHub
(`git push` dahil) ile yayın/gönderme işlemi YAPMA.** Kod değişikliği yapmak,
push/deploy etmek anlamına gelmez; "deploy et", "github'a gönder" gibi açık bir
talimat yoksa kod yalnızca yerelde kalır ve push/deploy/commit adımı kullanıcıya
bırakılır. Bir oturumda verilen izin sonraki oturumlara ya da başka bir işleme
GENİŞLEMEZ. Kısıtlar:

- **`clasp pull` YALNIZCA git değişiklikleri `git stash` ile kenara alındıktan sonra
  kullanılabilir.** Çünkü `clasp pull` yerel dosyaları uzaktaki sürümle ÜZERİNE YAZAR;
  stash'lenmemiş commit edilmemiş değişiklikler kalıcı olarak kaybolabilir. Uzak
  durumu yalnızca doğrulamak için pull gerekiyorsa boş bir geçici dizinde (kopyalanmış
  `.clasp.json` ile) çalıştırmak çok daha güvenlidir.
- **Git komutları geçmişi/durumu OKUMAK için serbesttir** (`git log`, `git status`,
  `git diff`, `git show`, `git blame`, `git remote -v`, `git branch` vb.). Depoyu
  DEĞİŞTİREN komutlar (add, commit, push, rm, mv, reset, checkout/switch ile dosya
  değiştirme, stash dahil, rebase, merge) yalnızca geliştirici açıkça isterse çalışır.
- Salt-okunur clasp komutları (`clasp show-authorized-user`, `clasp list-deployments`,
  `clasp list-versions`) durum kontrolü için kullanılabilir; yayın etkisi olan her şey
  (push, deploy/create-deployment, create-version, login/logout) yine yalnızca açık
  istekle.

- **Ajan teşhis istisnası (2026-10-12):** `clasp run-function` YALNIZCA adı `teshis` ile
  başlayan salt-okunur fonksiyonlar için serbesttir (`Teshis.js`, bkz. "Retry hatası kök
  sebebi + ajan teşhis fonksiyonları"). Başka hiçbir fonksiyon uzaktan çalıştırılmaz —
  veri silme/yazma kabul edilemez.

**Deploy betiği açıklaması ve zaman damgası (kullanıcı kuralı, 2026-12-01):**
`deploy.ps1` içindeki `$DEPLOY_ACIKLAMASI` ve `$SON_DEPLOY_ZAMANI` yalnızca
geliştirici açıkça deploy istediğinde güncellenir. Sıradan bir kod/dosya
değişikliği veya agentic çalışmanın tamamlanması bu değerleri değiştirme yetkisi
vermez; açık deploy talebi yoksa ikisi de aynen korunur. Bu metadata'yı
güncellemek de tek başına deploy izni değildir. Deploy açıkça istendiğinde
açıklama yapılan işi özetler, 200 karakteri aşmaz ve boş bırakılmaz; zaman
`yyyy-MM-dd HH:mm` dakika hassasiyetinde ayarlanır. Geliştirici commit ve deploy
işlemlerini birlikte açıkça isterse `$SON_DEPLOY_ZAMANI` commit'in tarih/saatine
ayarlanır. Google, Apps Script API'sinde dağıtım `description` alanı için bir
üst sınır yayımlamıyor (resmi `DeploymentConfig` referansında yalnızca "The
description for this deployment." yazıyor; sınırı denemek canlı dağıtıma yeni
versiyon bastığı için denenmedi) — 200 karakter bu yüzden kullanıcı kararıyla
seçilmiş okunabilirlik sınırıdır ve betik fazlasını `...` ile kırpar.

## Hafıza (memory) bootstrap — başka bilgisayar / yeni oturum için

Claude'un kalıcı hafızası (`~/.claude/projects/<proje-yolu-slug>/memory/`) **makineye
özeldir**; repoyla birlikte taşınmaz, bu CLAUDE.md taşınır. Bu yüzden: **her agentic
çalışma başlarken, oturumun hafıza dizininde aşağıdaki dosyalar (ada göre) yoksa
Claude bunları AŞAĞIDAKİ içerikle oluşturur ve `MEMORY.md` indeksine tek satırlık
işaretçi ekler; varsa içeriği aşağıdakiyle karşılaştırıp eskiyse günceller.** Bu
kural kullanıcının açık isteğidir (2026-10-12): başka bir bilgisayarda çalışıldığında
o cihazın hafızasına da bu önemli bilgiler kaydedilsin. Bu bloğu değiştiren her
karar burada da güncellenmeli (kanonik kopya: `gider-isleyici/CLAUDE.md`;
`Fitness/CLAUDE.md` aynı bloğun kopyasını taşır).

Yalnızca repoda zaten yazılı olmayan, kullanıcıya özgü kurallar hafızaya alınır
(kod yapısı/geçmiş bilgisi CLAUDE.md'dedir, hafızaya KOPYALANMAZ).

**1) `yayin-islemleri-sadece-acik-istekle.md`** (type: feedback)

```markdown
---
name: yayin-islemleri-sadece-acik-istekle
description: clasp (push/deploy/pull) ve git push/commit gibi yayın işlemleri yalnızca geliştirici açıkça isterse; clasp pull öncesi stash; git okuma serbest; deploy açıklaması ≤200 karakter özet; clasp run-function yalnızca teshis* (salt-okunur)
metadata:
  type: feedback
---

Geliştirici açıkça belirtmedikçe `clasp` ile push/deploy yapma ve GitHub'a push/commit gönderme. Git komutları geçmişi/durumu okumak için serbest (log, status, diff, show). `clasp pull` yerel kodu ezdiği için yalnızca git değişiklikleri stash edildikten sonra (ya da boş geçici dizinde) kullanılır. Deploy yapıldığında açıklama, yapılan işin kelimesel özeti olacak şekilde en fazla 200 karakter verilir. Salt-okunur teşhis için tek istisna: `clasp run-function` yalnızca adı `teshis` ile başlayan fonksiyonlar için (gider-isleyici/Teshis.js); bunun dışında hiçbir fonksiyon uzaktan çalıştırılmaz (veri silme/yazma kabul edilemez).

**Why:** Kullanıcı kodun canlıya gitmesini ve repo geçmişini kendi kontrolünde tutmak istiyor; `clasp pull` commit edilmemiş işi sessizce silebilir. Bir oturumdaki izin diğerlerine geçmez.

**How to apply:** Kod değişikliğini yerelde bırak, "deploy et / github'a gönder" gibi açık bir talimat gelmeden push/deploy/commit çalıştırma. Deploy gerekince `gider-isleyici/deploy.ps1 -Aciklama "<özet>"` kullan. Kurallar iki projenin CLAUDE.md dosyasında da yazılı. İlgili: [[gider-isleyici-deploy-akisi]], [[tasarim-tercihleri]].
```

**2) `gider-isleyici-deploy-akisi.md`** (type: reference)

```markdown
---
name: gider-isleyici-deploy-akisi
description: gider-isleyici deploy betiği (deploy.ps1), mevcut dağıtımı güncelleme kuralı, UTF-8 BOM uyarısı; Fitness'te yalnız @HEAD var
metadata:
  type: reference
---

gider-isleyici canlı Web App'i tek bir versiyonlu dağıtımdır (ID CLAUDE.md'de; webhook bu /exec URL'ine kayıtlı). Yeni dağıtım OLUŞTURULMAZ, hep aynı ID'ye yeni versiyon basılır: `powershell -File .\deploy.ps1 -Aciklama "<≤200 karakter özet>"` (login kontrolü, en yüksek @N dağıtımı bulma, clasp push + deploy -i). `deploy.ps1` UTF-8 BOM ile kaydedilmeli (Windows PowerShell 5.1 aksi halde Türkçe karakterleri bozar). Dağıtım açıklaması "/" ile başlamamalı (Git Bash yol çevirisi). Fitness projesinde yalnız @HEAD dağıtımı var, tetikleyiciler onu çalıştırır; orada yalnız `clasp push` gerekir. Bunların hepsi yalnızca geliştirici açıkça isterse çalıştırılır: [[yayin-islemleri-sadece-acik-istekle]].
```

**3) `tasarim-tercihleri.md`** (type: feedback)

```markdown
---
name: tasarim-tercihleri
description: Kullanıcının kod tasarım tercihleri - komut tabanlı spor girişi, regex/büyük-küçük harf mantığından kaçınma, periyodik trigger istememe, log'ları Telegram'a dökmeme
metadata:
  type: feedback
---

Spor modülü elle yazılan metni yorumlamaz; her şey tıklanabilir komutlarla (`/spor_<gun>_off`, `/spor_<gun>_<blok>`) ve `/spornotu` ile yapılır. Gereksiz karmaşık regex ve büyük/küçük harf (lowercase) normalizasyonu istenmez; sadece gerekli yerde, mümkünse `startsWith`/`===` ile eşleştir. Gider-isleyici'ye sürekli/periyodik trigger EKLEME (yalnızca olay sonucu kurulan tek seferlik trigger'lar, sızıntıya karşı handler adına göre temizlik zorunlu). Logları Telegram'a dökme önerisi reddedildi, tekrar önerme. Yeni bir kullanıcıya dönük davranış (süre, bildirim vb.) konusunda varsayılanı kendin seçmek yerine seçenekleri sor.

**Why:** Kullanıcı basit, öngörülebilir ve hataya kapalı akışları tercih ediyor; elle yazılan metin hata kaynağıydı, periyodik trigger kota ve karmaşıklık getirir.

**How to apply:** Yeni özellik tasarlarken önce komut/buton tabanlı çözümü, sonra sıkı ve basit eşleşmeyi düşün; trigger gerekiyorsa tek seferlik ve kendini silen olsun. İlgili: [[yayin-islemleri-sadece-acik-istekle]].
```

## CLAUDE.md bakım disiplini

Her agentic çalışma **başlamadan önce** bu dosyadaki kuralları kontrol eder ve
hafıza dizininde "Hafıza (memory) bootstrap" bölümündeki dosyaların bulunduğunu doğrular
(eksikse oluşturur).
Her agentic çalışma **bitiminde**, yapılan işleri ve alınan kararları bir
sonraki oturumun buradan doğrudan öğrenebileceği şekilde bu dosyaya işler
(yeni bölüm ekler, "Sonraki oturum için açık sorular" bölümünü günceller,
çözülen bir sorunu ilgili bölümden kaldırıp özetler vb.). Bu güncelleme
token maliyeti göz ardı edilerek **her zaman** yapılır — bu dosyanın güncel
kalması, tasarruf edilecek token'dan daha önceliklidir.

## Geçmiş: eski Python/Flask + Google Docs akışı (kaldırıldı)

Proje başlangıçta `index.py` + `services/*.py` (Flask) ile Google Docs'a
serbest-biçimli-ama-kurallı metinle girilen harcamaları ayrıştırıp aynı
Google Sheets veri sözleşmesine yazıyordu. Bu akış 2026-09-06'da tamamen
kaldırıldı (kod, `templates/`, `static/`, `requirements.txt`, `.env*`,
`keys/`, `venv/` dahil) — kullanıcı apps-script akışını tamamladı ve eski
akışa ihtiyaç kalmadı. GCP service-account anahtarları ve Netlify bağlantısı
(repo içinde hiç iz bırakmamıştı) kullanıcı tarafından harici olarak
kapatıldı/kapatılacak. Aşağıdaki "Ne yapıldı" bölümündeki
`services/SheetsGoogle.py` referansı artık repoda olmayan bu eski koda işaret
ediyor — yalnızca D:I sütun sözleşmesinin kökeni olarak tarihsel bilgi
değeri taşıyor.

## Ne yapıldı

- Kod, sorumluluklarına göre 9 dosyaya bölündü (Apps Script'te tüm dosyalar
  aynı global scope'u paylaştığı için fonksiyon adları dosyalar arası
  sorunsuz erişilebilir — fonksiyon bildirimleri proje genelinde hoisted
  olur; `retry/` bir alt dizin olsa da bu paylaşımı DEĞİŞTİRMEZ, bkz.
  "Script'lerin modülerleştirilmesi (2026-09-26)" bölümü):
  - `Config.js`: `CONFIG`, `TIME_ZONE`, `SHEET_LAYOUT`, `TOOLS` (Gemini
    function declarations şeması).
  - `Expenses.js`: Sheets D:I yazma/okuma/sıralama yardımcıları +
    `harcamaEkle` / `sonHarcamalariGetir` / `sonHarcamalariTopla`.
  - `Logging.js`: ortak loglama (`log_`, `logHata_`) — her dosyanın
    kullandığı cross-cutting altyapı.
  - `Gemini.js`: `FUNCTION_MAP`, Gemini REST entegrasyonu (v1beta
    `generateContent`, function calling, her istekte mesajın Telegram'a
    gönderildiği ana göre dinamik kurulan bir `systemInstruction`), Katman 1
    (senkron) tekrar deneme, `mesajiIsleVeYanitla_`.
  - `Telegram.js`: Telegram gönderim (`sendTelegramMessage_`), `/` komut
    işleme (`islemKomut_`), Gemini sonuçlarını cevaba birleştirme
    (`islemSonuclariniBirlestir_`).
  - `Main.js`: `update_id` bazlı dedup (`isYeniUpdate_`) ve `doPost` webhook
    giriş noktası, geliştirici yardımcı fonksiyonları (`kurulumWebhook`,
    `webhookDurumu`, `webhookSil`).
  - `Queue.js`: Fitness projesiyle paylaşılan Telegram mesaj kuyruğu
    (`kuyrugaEkle_`, bkz. aşağıdaki "Fitness projesiyle paylaşılan Telegram
    mesaj kuyruğu" bölümü).
  - `retry/RetryCore.js`: Gemini API geçici/kalıcı hatalarına karşı Katman 2
    — otomatik motor: mesaj bazlı, tek seferlik trigger'larla saatlik tekrar
    deneme (bkz. aşağıdaki "Gemini API geçici/kalıcı hatalarına karşı
    Katman 2" bölümü).
  - `retry/RetryCommands.js`: Katman 2'nin manuel komut yüzeyi
    (`/pesedilenler`, `/pesdene`) ve teşhis (`yenidenDenemeKuyruguDurumu`).
- Sheets sütun sözleşmesi repo kökündeki `services/SheetsGoogle.py`'den
  (eski Python/Flask akışı) tespit edildi: `D=TARİH, E=TUTAR, F=FİRMA, G=TÜR,
H=MALZEME, I=AÇIKLAMA`, veri `D3`'ten başlıyor, her eklemede TARİH'e göre
  azalan sıralanıyor. `SHEET_LAYOUT` sabiti (`Config.js` başında) bu
  varsayımı tek yerde topluyor.
- `appsscript.json`, `README.md` eklendi. Repo kökündeki `.gitignore`'a
  `.clasp.json` eklendi (scriptId ortam-özel); `appsscript.json` bilinçli
  olarak repoda tutuldu (sır içermiyor, `clasp push` için gerekli).

## Test durumu

**Uçtan uca çalışıyor (2026-08-30, kullanıcı onayı).** Gerçek Telegram bot
token'ı, gerçek Gemini API key'i ve gerçek spreadsheet ile deploy edildi;
selamlaşma ve harcama kaydı akışları doğrulandı.

- `CONFIG.geminiModel = "gemini-3.5-flash"` **gerçek ve çalışan bir model adı**
  olarak doğrulandı (önceki not bunun var olup olmadığından şüpheliydi).
  Yoğunluk anlarında HTTP 503 "high demand" dönebiliyor; bu geçici bir durum,
  yanlış model adı değil.

Hâlâ manuel koşulmayı bekleyen senaryolar: çoklu harcama + göreceli tarih,
belirsizlik reddi, karma senaryo (kısmi ekleme + kısmi netleştirme), yetkisiz
`chat.id`, hatalı payload.

## Tekrar teslim edilen update'ler (çözüldü — 2026-08-30)

İlk gerçek uçtan uca testte kullanıcı tek bir Telegram mesajı attı ve arka
arkaya birden fazla bot cevabı aldı; zinciri durdurmak için `webhookSil()`
çalıştırmak zorunda kaldı.

**Teşhis (Apps Script Executions logundan):** tek mesaj için 4 ayrı `doPost`
execution'ı, hepsi "Tamamlandı" (5.9 / 8.2 / 17.8 / 33.6 sn). Execution'lar hiç
örtüşmüyor ve aralar her execution bittikten sonra tam olarak **1 sn → 2 sn →
4 sn** — Telegram'ın üstel geri çekilmeli retry imzası. Yani Telegram yanıtı
her seferinde aldı, başarısız saydı ve aynı `update_id`'yi yeniden gönderdi.

**Elenen hipotezi not etmek gerekir:** "bot kendi mesajını duyuyor" geçersiz.
Telegram Bot API bir bota kendi gönderdiği mesajları update olarak geri vermez;
`sendMessage` → `doPost` şeklinde bir yankı zinciri kurulamaz.

Telegram'ın yanıtı neden başarısız saydığı iki adaydan biri — yanıtın yeterince
hızlı dönmemesi, ya da Apps Script `/exec`'in POST'a döndürdüğü **302 redirect**
(bilinen bir Apps Script webhook problemi). Bu ayrım loglardan yapılamıyor;
`webhookDurumu()`'nun `last_error_message` alanı söyler. **Çözüm her iki durumda
da aynı olduğu için** ayrım beklenmeden uygulandı.

**Uygulanan çözüm (`Main.js`):**

- `isYeniUpdate_(updateId)` — `CacheService.getScriptCache()` (script kapsamlı,
  anonim execution'lar arasında paylaşılır) + `LockService.getScriptLock()`.
  İki tasarım kararı kritik ve değiştirilmemeli:
  **(a)** işaret işin BAŞINDA atılır — tekrar teslim ilk execution hâlâ
  çalışırken gelebiliyor, sonda işaretlense ikisi de işi yapardı;
  **(b)** kilit yalnızca cache oku/yaz kritik bölümünü sarar, Gemini çağrısını
  değil — aksi halde tüm istekler seri hale gelirdi.
- Anahtar mesaj metni DEĞİL `update_id`; metin saklansaydı kullanıcı aynı metni
  bilerek iki kez yazdığında ikincisi yutulurdu.
- `webhookDurumu()` — `getWebhookInfo` teşhis yardımcısı.
- `kurulumWebhook()` artık `allowed_updates: ["message"]` gönderiyor.
- `doPost`, `e.postData` yoksa sessizce 200 dönüyor: Web App `ANYONE_ANONYMOUS`
  olduğu için URL'e gelen herhangi bir tarama isteği eskiden `JSON.parse`
  hatasına düşüp catch bloğu üzerinden **kullanıcıya Telegram'dan hata mesajı
  gönderiyordu**.

**Doğrulandı (2026-08-30):** düzeltme gerçek Telegram trafiğiyle çalışıyor;
tekrar eden mesajlar tamamen kesildi.

**Yol boyunca çıkan iki tuzak (tekrar yaşanmaması için):**

- **`clasp push` tek başına yetmiyor.** Web App `/exec`, dondurulmuş bir
  **sürüm** anlık görüntüsünü sunar; push yalnızca editördeki HEAD'i günceller.
  Manage deployments → Version: **New version** yapılmazsa `/exec` eski kodu
  çalıştırmaya devam eder. Bu bir kez atlandı ve düzeltme yayında sanılırken
  hata sürdü. Teşhis ipucu: Executions'taki **sürüm sütunu** ("Sürüm 1"), bir de
  `clasp versions` çıktısı. Editörden elle çalıştırılan fonksiyonlar (`kurulum
  Webhook` vb.) HEAD'i kullandığı için bu asimetri yanıltıcıdır.
- **Config dosyasının adı `.clasp.json`** (baştaki nokta şart). `clasp.json`
  olarak duruyordu ve `clasp push` "Project settings not found" veriyordu.

### İkinci raunt: kök sebep 302 redirect'miş (2026-08-30)

Dedup arka arkaya gelen tekrarları durdurdu ama tek bir harcama **~11 dakikada
bir** yeniden kaydedilmeye devam etti (16:38 → 16:49 → 17:00 → 17:11 → 17:22).

**Aritmetiği:** dedup işareti `CacheService`'te 600 sn duruyordu. Executions
logu adım adım gösteriyor: 16:38:00'de ilk işleme (5.383 sn) işareti koyuyor;
16:38–16:47 arası 11 retry dedup'a takılıyor (0.88–2.1 sn); işaret 16:48:00'de
doluyor ve 16:48:52'deki retry "yeni" sayılıp ikinci kaydı yazıyor (6.348 sn).
Her döngüde işaret 10 dk daha tazeleniyor. Telegram ise başarısız saydığı
teslimatı **saatlerce** yeniden dener — yani TTL retry penceresinden kısaydı.

**Ama asıl bulgu şu:** dedup'a takılan execution'lar **0.9 saniyede** 2XX
dönüyordu ve Telegram yine de tekrar deniyordu. Bu, ilk raunttan kalan "yanıt
çok yavaş" hipotezini kesin olarak eledi: Telegram yanıtı alıyor ama **kabul
etmiyordu**.

**Kök sebep:** `respondOk_()` içindeki `ContentService.createTextOutput()`.
Apps Script Web App'e gelen POST önce bir Google front-end sunucusuna düşer;
`ContentService` çıktısında bu sunucu `302 Found` + `Location` ile
`script.googleusercontent.com`'a yönlendirir. Telegram doğrudan 2XX bekler ve
**redirect'i takip etmez** → başarısız teslimat → saatlerce retry.

**Uygulanan düzeltme:**

- `respondOk_()` artık `HtmlService.createHtmlOutput("OK")` döndürüyor.
  **`ContentService`'e geri dönülmemeli** — fonksiyonun başındaki uyarı bunu
  anlatıyor.
- `isYeniUpdate_` savunma katmanı olarak kaldı ama `CacheService` yerine
  `PropertiesService`'te süresi dolmayan tek bir sayı (`SON_UPDATE_ID`)
  tutuyor. `update_id` kesin artan olduğu için anahtar kümesi gereksiz:
  gelen id saklanan işaretten büyük değilse atlanır. TTL deliği tamamen kapandı;
  CacheService'in "süresi dolmadan da tahliye edilebilir" riski de ortadan
  kalktı.

**Doğrulama sinyali:** `webhookDurumu()` çıktısında `last_error_message`
OLMAMALI ve `pending_update_count` 0 olmalı.

**⚠️ Bakım notu:** bot token'ı değişirse `update_id` sayacı sıfırlanır; Script
Properties'ten `SON_UPDATE_ID` elle silinmeli, aksi halde yeni botun tüm
mesajları "eski" sayılıp atlanır.

### Plan B — webhook yerine polling (İSTENMEDİ, ileride başvurulabilir)

Kullanıcı bunu **şimdilik istemedi**; ileride benzer bir teslimat sorunu
çıkarsa değerlendirmek üzere not edildi. Yani `HtmlService` düzeltmesi bir
şekilde yetmezse ya da Apps Script tarafında yanıt davranışı yine değişirse
başvurulacak mimari alternatif budur.

`setWebhook` tamamen kaldırılır (`webhookSil()`), yerine zamanlı bir tetikleyici
(`ScriptApp.newTrigger(...).timeBased().everyMinutes(n)`) `getUpdates` çağırır.

Neden sorunu kökten bitirir: webhook'ta teslimatı Telegram'ın "yanıtı beğenip
beğenmemesi" belirler. Polling'de böyle bir şey yoktur — **Telegram'ın kendi
`offset` mekanizması** onaylama görevini üstlenir: `getUpdates` bir sonraki
turda `offset = son_update_id + 1` ile çağrılınca eski update'ler sunucu
tarafında kapanır ve bir daha dönmez. Yani retry kavramı da, özel dedup
ihtiyacı da (`isYeniUpdate_` dahil) tamamen ortadan kalkar.

Bedeli:

- **Gecikme:** Apps Script zamanlı tetikleyicilerinin tabanı ~1 dakika; mesaj
  anında değil, en fazla o kadar sonra işlenir.
- **Kota:** bot hiç kullanılmasa bile tetikleyici sürekli çalışır ve günlük
  Apps Script çalışma süresi kotasını yer. Sık aralıklarda (1 dk) bu ciddi bir
  tüketim; 5 dk daha güvenli ama daha laggy.
- `getUpdates` ile `setWebhook` **birbirini dışlar** — webhook kuruluyken
  `getUpdates` çalışmaz, önce `webhookSil()` gerekir.

Referans: [Telegram Bot API](https://core.telegram.org/bots/api),
[GramIO getUpdates](https://gramio.dev/telegram/methods/getupdates).

## Fitness projesiyle paylaşılan Telegram mesaj kuyruğu (2026-09-04)

> **Güncelleme (2026-09-26):** Bu sekmenin şeması genişletildi — `retry/RetryCore.js`
> (Katman 2 tekrar deneme, bkz. "Script'lerin modülerleştirilmesi" bölümü)
> kendi sekmesini AÇMAK YERİNE bu `telegram_queue`
> sekmesine E:K kolonları ekledi (kullanıcı kararı). A:D (aşağıdaki
> `QUEUE_HEADERS`in ilk 4 elemanı) Fitness için DEĞİŞMEDEN sabit kalıyor;
> detay için aşağıdaki "Gemini API geçici/kalıcı hatalarına karşı Katman 2"
> bölümüne bakın.

**Problem:** Bu bot (`gider-isleyici`) ile ayrı bir Apps Script projesi olan
`Fitness` AYNI Telegram bot token'ını paylaşıyor. Fitness kendi tetikleyicisinde
(günde 3 kez) doğrudan Telegram `getUpdates` çağırıyordu. Ama Telegram bir bota
aynı anda hem webhook hem `getUpdates` polling kullanılmasına izin vermiyor
("This method will not work if an outgoing webhook is set up" — bkz. yukarıdaki
"Plan B" bölümü, resmi dokümantasyondan doğrulandı). Bu webhook burada aktif
olduğu için Fitness'in `getUpdates` çağrısı hep `ok:false` dönüyordu; Fitness'in
kodu bunu sessizce yutuyordu (hiçbir log yok), yani kullanıcının Fitness'e
yönelik mesajları (örn. "off") hiç işlenmemiş gibi kayboluyordu. Gerçek bir
vakada doğrulandı: kullanıcı bir "off" mesajı gönderdi, Fitness'in bir sonraki
tetikleyicisi bunu hiç görmedi, gün yanlışlıkla ACTIVE kaydedildi.

**Çözüm (`Queue.js`):** `setWebhook` kaldırılmadı, bu proje Telegram'ın TEK
tüketicisi olarak kaldı (Fitness'i de webhook'a taşımak ayrıca değerlendirildi
ve reddedildi — Telegram bir bota birden fazla webhook kaydına izin vermiyor,
`setWebhook` ikinci çağrıda öncekini SESSİZCE değiştirir, bu da hangi projenin
kazanacağı deploy sırasına bağlı, daha da öngörülemez bir "race condition"
yaratırdı). Bunun yerine `Main.js > doPost`, mesaj başarıyla parse edildikten
hemen sonra (`/` komut kontrolünden ÖNCE) `kuyrugaEkle_(update.update_id,
chatId, text, message.date)` çağırır — bu, harcama/spor konusu fark etmeksizin
her metin mesajını `getTargetSpreadsheet_()`'in döndürdüğü spreadsheet'teki
`telegram_queue` sekmesine (`update_id, chat_id, text, date` kolonları) ham
olarak ekler. Hiçbir sınıflandırma yapılmaz — kuyruk yazımı bilinçli olarak
"dümdüz" tutuldu, çünkü Fitness zaten kendi `tekMesajiIsle` fonksiyonunda
off/blok içermeyen mesajları sessizce eleyen bir filtreye sahip.

Fitness tarafında `yeniTelegramMesajlariniGetir` artık Telegram'a hiç
gitmiyor; `CONFIG.queueSpreadsheetId` (Script Properties: `QUEUE_SPREADSHEET_ID`)
ile bu sekmeyi okuyor. Kendi `update_id` cursor + today/yesterday/stale
etiketleme mantığı DEĞİŞMEDİ — sadece veri kaynağı değişti. Aynı tetikleyici
aralığında birden fazla farklı niyetli mesaj (örn. "bugün off" + ayrı bir
mesajda "yarın hacim") de desteklenir: Fitness zaten TÜM yeni mesajları
`update_id` sırasıyla tek tek işliyordu (sadece sonuncusunu almıyordu), bu
davranış veri kaynağı değişse de korunur.

**Kurulum adımı (bir kez, elle):** Bu proje deploy edildikten sonra Apps
Script editöründen `kuyrukSpreadsheetIdYazdir()` çalıştırılıp döndürdüğü ID,
Fitness projesinin Script Properties'ine `QUEUE_SPREADSHEET_ID` olarak
girilmeli. Fitness `SpreadsheetApp.openById()` ile bu spreadsheet'i (kendi
container-bound sheet'inden AYRI, harici bir spreadsheet olarak) açtığı için
Fitness'in bir sonraki çalıştırmasında yeni bir Google OAuth izin ekranı
çıkabilir (daha geniş Sheets erişim kapsamı gerekir) — normal, kabul edilmeli.

**Açık nokta → ÇÖZÜLDÜ (2026-10-05), bkz. aşağıdaki "Fitness mesajları
`/spor` ile işaretlenir" bölümü.**

## Fitness mesajları `/spor` ile işaretlenir (2026-10-05)

> **TARİHSEL (2026-10-12):** aşağıdaki elle yazılan `/spor <metin>` akışı kaldırıldı; güncel mimari için "Spor modülü yalnızca komutlarla çalışır" bölümüne bakın.

**Problem:** Fitness kuyruğu kelime eşleşmesiyle (`off` / blok adı alt-string'i)
filtreliyordu; eşleşen harcama mesajları (ör. "sırt çantası aldım 800 tl")
sporcu notu olarak yazılıyordu. Ters yön de vardı: spor mesajları bu projede
LLM'e gidip gereksiz netleştirme cevabı üretebiliyordu.

**Çözüm (kullanıcı kararı, yeniden tartışılmadan korunmalı):** spor bildirimi
`/spor <mesaj>` ile TEK SATIRDA yazılır (alt satır gerekmez).
- `Telegram.js > sporMesajiMi_` + `Main.js > doPost`: `kuyrugaEkle_`'den SONRA,
  `/` komut bloğundan ÖNCE `/spor` ise log atıp `respondOk_()` döner — LLM yok,
  "Komut bulunamadı" yok. Argümanlı `/spor ...` tamamen sessiz; **İSTİSNA
  (2026-10-05, kullanıcı isteği):** argümansız çıplak `/spor`
  (`sporMesajiBosMu_`) kullanım açıklaması (`SPOR_KULLANIM_METNI`, Markdown,
  örnekler backtick içinde) gönderir — kullanıcı komutu nasıl kullanacağını
  öğrensin. Fitness boş içerikli satırı zaten atlıyor. Kuyruğa yazım değişmedi
  (ham metin `/spor off` olarak A:D'ye gider).
- Fitness `durumYonetimi.js > yeniTelegramMesajlariniGetir_`: yalnızca
  `/^\/spor(?:@\w+)?\s+([\s\S]+)$/i` eşleşen satırları işler, ön eki söker,
  ön eksizleri atlar (cursor ilerler). Kural iki projede AYNI olmalı.
- `KOMUT_LISTESI_METNI`'ne spor satırı eklendi ama `/spor` BACKTICK içinde:
  Telegram çıplak `/spor`'u tıklanabilir komut yapar, yanlışlıkla boş `/spor`
  gönderilmesin diye code span kullanıldı (dokunmak sadece kopyalar). Çıplak
  `/spor` bu listede hiçbir yerde yazılmamalı.
- Düz "spor ..." öneki bilinçli reddedildi ("spor ayakkabısı aldım 2500 tl"
  ile çakışır). Harcamaya işaret koymak da reddedildi (sık akışa yük).
- Kenar durum: kullanıcı `/spor` unutursa mesaj harcama olarak LLM'e gider,
  Fitness işlemez; yeniden `/spor ...` yazılmalı. Çıplak "off" artık çalışmaz.
- Eski yanlış sporcu notları (Script Properties `gun_sporcu_notu`,
  `spor_gecmis` not sütunu) otomatik temizlenmedi — elle kontrol edilmeli.
- **Doğrulama:** `node --check` 4 dosyada geçti; regex tablo testi 11/11 PASS.
  Gerçek Telegram testi YAPILMADI; deploy (iki proje) sonrası: `/spor off` →
  bot sessiz, `telegram_queue`'da satır, Fitness bir sonraki çalışmada işler;
  `/komutlar`'daki `/spor` dokununca mesaj göndermemeli; "sırt çantası aldım
  800 tl" → harcama yazılır, Fitness'te not oluşmaz.

**Henüz yapılmadı / açık:**
- O 4 execution prod tabloya mükerrer satır yazmış olabilir. `❓ Netleştirilmesi
  gerekenler` başlığı (bkz. `islemSonuclariniBirlestir_`) yalnızca en az bir
  `harcamaEkle` başarılı olduğunda ekleniyor — kullanıcı bu başlığı gördüğüne
  göre her tekrar bir satır yazmış olabilir. Tablo elle kontrol edilmeli.
- Hızlı-ack + asenkron işleme (`doPost` hemen 200 döner, iş tek seferlik
  `ScriptApp.newTrigger().timeBased().after(1)` ile arka planda yapılır)
  bilinçli olarak yapılmadı: tetikleyici kotası ve belirgin karmaşıklık
  getiriyor, loglar timeout'tan çok backoff'lu retry'a işaret ediyor.
  `webhookDurumu()` çıktısı timeout gösterirse yeniden değerlendirilmeli.

## Gemini API geçici/kalıcı hatalarına karşı Katman 2: mesaj bazlı tekrar deneme (retry/RetryCore.js, 2026-09-25)

**Problem:** `callGemini_` (Gemini.js) Gemini'nin yoğun olduğu saatlerde (HTTP 503
"high demand", bkz. yukarıdaki "Test durumu" bölümü) sık sık hata veriyordu ve
bu hata hiç retry edilmeden doğrudan kullanıcıya "⚠️ Bir hata oluştu" olarak
gidiyordu — harcama Sheets'e hiç yazılmadan kayboluyordu, kullanıcı mesajı elle
tekrar göndermek zorunda kalıyordu. Kullanıcının isteği: Gemini'nin
yorumlayamaması (ZORUNLU NETLİK KURALI'nın netleştirme sorması) DIŞINDA hiçbir
durumda elle tekrar göndermeye gerek kalmamalı; Gemini'nin yoğun olduğu
periyotlar saatler sürebildiği için (5-10 dk'lık kısa retry'lar yetersiz) hem
hızlı hem de saatlik ölçekte bir tekrar deneme mekanizması gerekiyor.

**İki katmanlı çözüm:**

- **Katman 1 (senkron, `Gemini.js`):** `callGeminiIleTekrarDeneme_` her Gemini
  çağrısını en fazla `GEMINI_MAX_DENEME` (3) kez dener, denemeler arası kısa
  bekleme (`GEMINI_RETRY_GECIKMELER_MS`: 2sn, 5sn). Hata sınıflandırması
  `hataGeciciMi_` ile **blacklist** mantığında: sadece `GEMINI_KALICI_HTTP_KODLARI`
  (400/401/403/404) **kalıcı** sayılır ve deneme hakkı harcamadan hemen
  fırlatılır; ağ hatası, boş/beklenmeyen yanıt, bilinmeyen durum kodu dahil
  geri kalan HER ŞEY varsayılan olarak **geçici** kabul edilir (kullanıcının
  "yorumlanamaması DIŞINDA" isteğiyle uyumlu — yorumlayamama zaten bir
  exception değil, `islemSonuclariniBirlestir_`'in normal metin-cevap akışı).
  3 deneme de geçici hatayla tükenirse son hataya `err.gecici = true` işareti
  konur — bu, `doPost`'un mesajı Katman 2'ye devretme kararının sinyalidir.
  `doPost`'un ve `retry/RetryCore.js`'in Gemini çağırma + fonksiyon çalıştırma +
  cevap birleştirme mantığı **tek bir ortak fonksiyonda** (`Gemini.js >
  mesajiIsleVeYanitla_`) toplanır — iki yerde ayrı ayrı yazılmaz.

- **Katman 2 (mesaj bazlı, tek seferlik trigger'lar — `retry/RetryCore.js`):** Katman 1
  tükendiğinde **o mesaja özel, tek seferlik** bir Apps Script trigger kurulur.
  **Kasıtlı olarak sürekli/periyodik bir trigger YOK** (kullanıcı kararı, ilk
  önerilen "tek kalıcı periyodik tarayıcı" tasarımı reddedildi) — her trigger,
  bir mesajın gerçekten başarısız kalmasının doğal bir sonucu olarak kurulur.
  Aşama gecikmeleri `RETRY_BACKOFF_DAKIKA = [10, 20, 40, 60, 60, 120, 120,
  240]` (dakika, 8 aşama, toplam ~11 saat 10 dakika — 2026-09-29'da ilk üç
  aşama olarak 10-20-40 dakika eklendi, kullanıcı kararı: kısa/hızlı geçici
  blipler için önceki "1 saatte başla" çok yavaştı). Trigger ateşlendiğinde
  yine Katman 1 (3 hızlı deneme)
  çalışır; başarısızsa BİR SONRAKİ aşama için yeni trigger kurulur ve
  ÖNCEKİ (artık ateşlenmiş) trigger silinir — Apps Script'in tek seferlik
  (`after`) trigger'ları ateşlendikten sonra KENDİLİĞİNDEN silinmediği için bu
  temizlik atlanırsa proje trigger kotası (~20) sessizce tükenir.

  **Ayrı bir sekme YOK — `telegram_queue` (Queue.js) yeniden kullanılıyor
  (2026-09-26, kullanıcı kararı — ilk sürümde ayrı bir `yeniden_deneme_kuyrugu`
  sekmesi vardı, kullanıcı bunu istemedi: "mevcut kolon yapısının üzerine
  devam et").** `Queue.js > QUEUE_HEADERS` artık 12 kolon: `update_id, chat_id,
  text, date` (Fitness'in okuduğu SABİT A:D sözleşmesi, hiç değişmedi) +
  `durum, deneme_asamasi, sonraki_deneme_zamani, ilk_hata_zamani,
  son_deneme_zamani, son_hata_mesaji, trigger_id, message_id` (E:L,
  gider-isleyici'nin KENDİ retry bookkeeping'i — Fitness bunları hiç okumaz;
  `message_id` 2026-09-29'da `/sonmesajisil` için eklendi, bkz. aşağıdaki
  "2026-09-29" bölümü). `doPost` zaten HER
  metin mesajı için Gemini'den ÖNCE `kuyrugaEkle_`'yi çağırıyordu (A:D'yi
  doldurur); Gemini başarısız olduğunda `retry/RetryCore.js > kuyrukSatiriniUpdateIdIleBul_`
  AYNI satırı `update_id` ile bulup E:L'yi doldurur — YENİ bir satır asla
  eklenmez (bulunamazsa, olmaması gereken bir durum için savunma amaçlı yeni
  satır eklenir). Mevcut (retry kolonları eklenmeden önce oluşmuş, 4 kolonlu)
  production sekmesi için `getOrCreateQueueSheet_` başlık satırını sessizce
  E:L ile genişletir (tek seferlik, idempotent göç, A:D'deki veriye
  dokunmaz). Bu sekmedeki satırların TÜMÜ retry-takipli DEĞİLDİR — `durum`
  boşsa mesaj normal işlendi (ya da hiç Gemini'ye gitmedi, örn. komut).

  **8. (son, 4 saatlik) aşama da başarısız olursa sistem PES EDER** — 9. bir
  trigger KURULMAZ. Satır `durum=PES_EDILDI` olarak işaretlenir (**ASLA
  SİLİNMEZ** — bkz. aşağıdaki "FIFO temizlik" notu) ve kullanıcıya hem o
  mesaja özel bir bildirim hem de kuyrukta biriken TÜM `PES_EDILDI`
  satırlarının toplu bir özeti gönderilir (`pesEdildiBildirimGonder_`).
  Kalıcı bir HTTP hatası (400/401/403/404) alınırsa hiç retry denenmeden aynı
  PES_EDILDI yoluna girilir (`pesEdildiKuyruguEkleVeBildir_`, `doPost`'taki
  ikinci catch dalı). Sistemin en fazla ~11 saat içinde ya çözüleceği ya da
  pes edeceği garanti olduğundan, önceki taslaktaki "1 hafta sonra özel
  bildirim" fikri gereksiz hale geldi ve uygulanmadı — PES_EDILDI + toplu
  bildirim onun doğrudan yerini aldı.

  **"Yüksek talep" kısayolu (2026-09-26, kullanıcı isteği; 429 eklendi
  2026-09-29) — bkz. aşağıdaki "2026-09-29" bölümü:** Gemini'nin yaşanan
  gerçek hatalarının büyük çoğunluğu şu spesifik gövdeyle geliyor:
  `{"error":{"code":503,"message":"This model is currently experiencing high
  demand...","status":"UNAVAILABLE"}}`. Bu durumda sebep zaten KESİN olarak
  biliniyor (model o an aşırı yüklü) ve birkaç saniye arayla 3 kez hızlı
  tekrar denemek (Katman 1) bunu değiştirmez — sorun saatler sürebiliyor.
  `Gemini.js > hataYuksekTalepMi_` gövdedeki `error.status === "UNAVAILABLE"`
  alanını YA DA `httpStatus === 429`'u (kota/rate-limit dolu) tespit eder;
  tespit edilirse `callGeminiIleTekrarDeneme_` HİÇ beklemeden (sleep yok,
  kalan deneme hakları harcanmadan) doğrudan Katman 2'ye devreder. Gövde
  parse edilemez ya da farklı bir 503/geçici hata ise (örn. ağ zaman aşımı)
  normal 3-denemeli Katman 1 akışı aynen çalışmaya
  devam eder — bu kısayol SADECE bu spesifik, kesin-teşhisli duruma özeldir.

  **FIFO temizlik ve "asla unutma" ilkesi (2026-09-26, kullanıcı düzeltmesi
  — kritik, yeniden gevşetilmemeli):** İlk sürümde `eskiKayitlariTemizle_` 5
  günden eski TÜM satırları (durumu ne olursa olsun) siliyordu — bu, bir
  `PES_EDILDI` satırın (yani hiçbir yere kaydedilmemiş bir harcamanın) 5 gün
  sonra sessizce ve kalıcı olarak kaybolması demekti. Kullanıcı bunu açıkça
  reddetti: **"pes edilen mesajlar asla silinmemeli, harcamaları unutup da
  kayıt altına almamak olmaz."** Düzeltme: `BEKLIYOR`/`ISLENIYOR` (hâlâ aktif
  iş) ve `PES_EDILDI` (kullanıcının elle kaydetmesi gereken bir harcama) yaşı
  ne olursa olsun ASLA silinmez — bu kural `telegram_queue`'ya taşındıktan
  sonra da (aşağıya bkz.) DEĞİŞMEDEN korunuyor. Bunun doğal sonucu: başarıyla
  işlenen bir satır artık HEMEN silinmiyor — `TAMAMLANDI`'ya geçiyor ve ancak
  5 gün sonra temizleniyor. `yenidenDenemeKuyruguDurumu()` `tamamlanan`
  sayısını da raporluyor.

  **Silme mi, sadece kolon boşaltma mı? (2026-09-26, iki adımlı karar):**
  `telegram_queue` paylaşılan sekmeye taşınınca önce en güvenli yolu seçip
  `eskiKayitlariTemizle_`'yi satırı SİLMEYECEK, sadece E:K'yı boşaltacak
  şekilde yazdım (Fitness'in de okuduğu bir satırı silmenin onun cursor/geçmiş
  mantığını bilmediğimiz şekilde bozabileceği riskiyle). Kullanıcı bunu
  netleştirdi: **Fitness günde 3 kez çalışıp SADECE aynı günün mesajlarıyla
  ilgileniyor, 5 günden eski satırların silinmesi onun için sorun DEĞİL.**
  Bu bilgiyle `eskiKayitlariTemizle_` son haline geldi: `durum` boş (retry'a
  hiç girmemiş sıradan mesajlar) ya da `TAMAMLANDI` olan ve `date` sütunundan
  itibaren **10 günden** (kullanıcı kararıyla 5'ten 10'a çıkarıldı) eski
  satırlar **gerçekten silinir** (`sheet.deleteRow`).
  `BEKLIYOR`/`ISLENIYOR`/`PES_EDILDI` kuralı (yukarıdaki paragraf) bu
  netleşmeden BAĞIMSIZ ve DEĞİŞMEDEN duruyor — o üç durumun asla silinmemesi
  Fitness'ten değil, "bir harcamayı unutma" ilkesinden kaynaklanıyor.

  **Temizlik ne zaman tetiklenir? (2026-09-26, ikinci düzeltme):** İlk
  sürümde `eskiKayitlariTemizle_` SADECE üç retry-özel giriş noktasından
  (`yenidenDenemeKuyruguEkle_`, `pesEdildiKuyruguEkleVeBildir_`,
  `zamanlanmisTekrarDenemeyiIsle`) çağrılıyordu — yani sadece bir Gemini
  hatası yaşandığında. Bunun dürüst sonucu: **Gemini hiç hata vermezse
  temizlik de hiç çalışmaz**, `telegram_queue` sınırsız büyür — ki bu tam
  olarak kullanıcının "o sayfa gereksiz çok şişmesin" isteğiyle çelişirdi.
  Düzeltme: `retry/RetryCore.js > eskiKayitlariTemizleKilitli_` (diğer üç giriş
  noktasıyla AYNI script kilidini kullanan bir sarmalayıcı) artık
  `Queue.js > kuyrugaEkle_`'den de çağrılıyor — bu, konusu/başarısı fark
  etmeksizin HER metin mesajında çalıştığı için, Gemini hiç hata vermese
  bile temizlik düzenli fırsat bulur. Sürekli bir trigger kurulmadı (madde
  hâlâ geçerli) — bunun yerine zaten var olan, her mesajda çalışan bir
  fonksiyona (kuyrugaEkle_) ucuz bir ek adım eklendi.

  Gecikmeli başarıda cevaba "⏳ Gecikmeli işlendi (X saat önce gönderilmişti):"
  notu eklenir (kullanıcı kararı — hangi eski mesajın cevaplandığı belli olsun).

**FIFO silme toplu (batch) hale getirildi (2026-09-26, prod'da bulunan
sorun):** `eskiKayitlariTemizle_` ilk sürümde silinecek her satır için AYRI
bir `sheet.deleteRow(...)` çağırıyordu (N satır → N çağrı). Kullanıcı bunu
prod'da fark etti ve düzeltilmesini istedi. Düzeltme: silinecek satır
numaraları ardışık aralıklara gruplanıp her aralık için TEK bir
`sheet.deleteRows(start, sayi)` çağrılıyor — FIFO'da eski satırlar tipik
olarak sheet'in üst kısmında bitişik durduğundan bu genelde 1-2 çağrıya iner.
Aralıklar en alttakinden (satır no'su en büyük) başlanarak silinir, aksi
halde bir aralığı silmek henüz silinmemiş daha ÜSTTEKİ aralıkların satır
numaralarını kaydırırdı.

**Prod'da gerçek bir 503/UNAVAILABLE mesajı hiç kuyruklanmadı — kök sebep ve
düzeltme (2026-09-26):** Kullanıcı deploy sonrası gerçek bir Gemini 503
("high demand"/`UNAVAILABLE`) hatası aldı ama kullanıcıya beklenen
`GEMINI_YOGUN_KULLANICI_MESAJI` YERİNE generic "⚠️ Bir hata oluştu, işlem
tamamlanamadı: Gemini API hatası..." mesajı gitti VE `telegram_queue`'da o
satırın `durum`'u hiç güncellenmedi (retry hiç kuyruklanmadı).

**Teşhis:** `doPost`'un `mesajHatasi.gecici` dalındaki
`yenidenDenemeKuyruguEkle_` çağrısı bir hata fırlattığında (`catch
(kuyrukHatasi)`), kod `kuyrukHatasi`'yi SADECE loglayıp (Stackdriver'a — ki bu
proje GCP'ye bağlı değil, bkz. "Bilinen varsayımlar" bölümündeki "Logları
göremiyorum" notu, yani kullanıcı bu logu HİÇ göremez) `mesajHatasi`'yi (yani
orijinal Gemini hatasını) yeniden fırlatıyordu — bu, kullanıcının Telegram'da
gördüğü mesajın neden orijinal Gemini hata metniyle BİREBİR aynı olduğunu
açıklıyor: gerçek arıza (kuyruklama/trigger hatası) tamamen maskeleniyordu.

Gerçek arızanın kendisi muhtemelen `yenidenDenemeKuyruguEkle_ >
zamanliTetikleyiciKur_`'daki `ScriptApp.newTrigger(...).create()` çağrısının
başarısız olmasıydı (kullanıcının kendi hipotezi, doğru çıktı): trigger
oluşturma `script.scriptapp` OAuth kapsamını gerektirir; bu kapsam Retry.js
eklenmeden önce projede HİÇ kullanılmıyordu (Sheets/LockService kapsamları
zaten Queue.js/isYeniUpdate_'ten beri kullanımdaydı). **Kritik nokta: `clasp
push`/`clasp deploy` kod içindeki yeni kapsam ihtiyacını Web App'in ("Execute
as: Me") önceden verilmiş yetkilendirme onayına EKLEMEZ** — sahibinin Apps
Script editöründen HERHANGİ bir fonksiyonu bir kez elle çalıştırıp çıkan
"Review permissions" ekranını (artık trigger yönetimini de içeren güncel
kapsam listesiyle) onaylaması gerekir. Bu onay proje+kullanıcı bazlıdır, belirli
bir deployment'a bağlı değildir — bir kez verilince tüm deployment'lar (Web
App dahil) aynı onayı kullanır.

**Uygulanan iki düzeltme:**
1. `retry/RetryCore.js > yenidenDenemeKuyruguEkle_`: `zamanliTetikleyiciKur_`
   çağrısı artık kilit/sheet işlemlerinden ÖNCE ve ayrı denenir; başarısız
   olursa `zamanlanmisTekrarDenemeyiIsle`'daki AYNI "trigger kurulamadı → PES
   ET" deseniyle doğrudan `pesEdildiKuyruguEkleVeBildir_`'e devredilir —
   mesaj artık bu spesifik arızada da asla sessizce kaybolmuyor/generic hataya
   düşmüyor, doğrudan `PES_EDILDI` + kullanıcı bildirimi alıyor.
2. `Main.js > doPost`'taki HER İKİ `catch (kuyrukHatasi)` bloğu artık
   `mesajHatasi`'yi (orijinal Gemini hatasını) DEĞİL, `kuyrukHatasi.message`'ı
   da içeren birleşik bir hata fırlatıyor — bu SADECE beklenmeyen/başka bir
   kuyruklama arızasında (kilit zaman aşımı vb.) devreye girer ve artık
   kullanıcının Telegram'da gördüğü mesaj gerçek sebebi gösteriyor; GCP
   bağlanmadan Stackdriver'a bakılamadığı için bu, kullanıcının tek
   görünürlük kanalı.

**Kullanıcı için sonraki adım (deploy + yetkilendirme):** kod düzeltildi ama
prod'da hâlâ ESKİ (arızalı) kod çalışıyor — `clasp push` + mevcut deployment
ID'ye `clasp deploy -i <id>` ile yeni versiyon basılmalı. Ayrıca (kod
düzeltmesinden BAĞIMSIZ olarak, çünkü asıl trigger yetkisi sorunu hâlâ
sürüyor olabilir) editörden herhangi bir fonksiyon (`webhookDurumu` gibi) bir
kez elle çalıştırılıp izin ekranı onaylanmalı — bu adım atlanırsa trigger
kurulumu yine başarısız olur, ama artık en azından mesaj kaybolmaz
(PES_EDILDI'ye düşer, kullanıcı bilgilendirilir).

**İkinci, bağımsız bir gözlem (henüz doğrulanmadı):** `clasp deployments` bu
projede 2 deployment gösteriyor — biri `@HEAD`, biri versiyon numarasına
pinlenmiş (kullanıcının bu turda `clasp deploy -i <id>` ile güncellediği).
Telegram webhook'unun HANGİ deployment'ın URL'ine kayıtlı olduğu (yani
`CONFIG.webAppUrl` Script Property'sinin hangi ID'yi işaret ettiği)
doğrulanmalı — `webhookDurumu()` çıktısındaki `url` alanı bu ID'yi verir.
Eşleşmiyorsa (webhook eski/başka bir deployment'a kayıtlıysa) bu kod
düzeltmesi push edilse bile prod'a hiç yansımaz; bu durumda `WEBAPP_URL`
Script Property'si doğru deployment ID'sine güncellenip `kurulumWebhook()`
yeniden çalıştırılmalı.

**Bilinçli kabul edilen kısıt:** periyodik bir "self-heal" tarayıcı olmadığı
için, bir satırın `ISLENIYOR`'da takılı kalması (execution ortasında kesinti)
teorik olarak mümkün — bu, yalnızca BAŞKA bir mesaj kuyruklandığında/trigger
ateşlendiğinde (`eskiKayitlariTemizle_` çağrısı üzerinden değil, elle fark
edilip düzeltilmesi gereken bir durum olarak) ortaya çıkar. `PES_EDILDI`
satırlar için böyle bir "gecikme" riski YOK artık — onlar zaten hiçbir zaman
otomatik silinmiyor (bkz. yukarıdaki FIFO notu), sonsuza kadar (ya da
kullanıcı elle müdahale edene kadar) kuyrukta kalırlar, bu KASITLI. Kişisel/
düşük hacimli tek kullanıcılık bot için `ISLENIYOR` takılma riski kabul
edilebilir bulundu — `yenidenDenemeKuyruguDurumu()` (webhookDurumu() deseniyle
tutarlı, elle çalıştırılan teşhis fonksiyonu) `isleniyor` sayısının 0'dan
büyük görünmesini böyle bir takılmanın sinyali olarak yorumlar.

**Doğrulama:** Repo'da otomatik test altyapısı yok; mevcut projede yerleşik
"Node üzerinde mock Apps Script globalleriyle doğrulandı" deseniyle (scratch,
commit edilmeyen bir harness) uçtan uca doğrulandı — 38/38 kontrol PASS:
`telegram_queue` başlık göçü (4→11 kolon, A:D verisi korunarak) ve
`kuyrugaEkle_`'nin sadece A:D yazdığı, `sonrakiGecikmeSaat_`/`sonAsamaMi_`'nin
1-1-2-2-4 dizisi, `hataGeciciMi_` tablo testi, "yüksek talep" kısayolunun tek
çağrıda (sleep'siz) çıktığı, `doPost`'ta geçici/kalıcı hatanın `kuyrugaEkle_`'nin
AZ ÖNCE eklediği AYNI satırı bulup güncellediği (yeni satır oluşmadığı — bu
kontrol özellikle gerçekçi/"şimdi"ye yakın mesaj tarihleriyle yapıldı, çünkü
eski sabit bir test tarihi `eskiKayitlariTemizleKilitli_`'nin satırı erken
silip savunma-amaçlı "bulunamadı" dalını tetikleyip sonucu yanlışlıkla
maskeleyebiliyordu), tam 5 aşamalık escalation zinciri (paylaşılan sekme
üzerinde, her aşamada doğru gecikme + son aşamada PES_EDILDI + trigger
sızıntısı olmaması), erken başarı senaryosu (TAMAMLANDI'ya geçer, silinmez),
FIFO'nun TAMAMLANDI/boş-durumlu 10 günden eski satırları GERÇEKTEN sildiği
ama PES_EDILDI/BEKLIYOR/ISLENIYOR'u yaşı ne olursa olsun hiç silmediği,
`kuyrugaEkle_`'nin Gemini'ye hiç gidilmeden de (sıradan bir mesajda) temizliği
tetikledigi, toplu pes-edildi bildirimi, ve
`/pesedilenler`+`/pesdene` komutları. **Gerçek Telegram trafiğiyle uçtan uca
smoke-test henüz yapılmadı** — deploy (`clasp push` + Manage deployments →
New version, kullanıcı tarafından) sonrası gerçek bir 503/429 senaryosuyla ya
da geçici olarak `CONFIG.geminiModel`'i geçersiz bir isimle değiştirip 404
alarak doğrulanmalı.

> **Not (2026-09-29):** yukarıdaki "1-1-2-2-4 saat, 5 aşama" ifadesi bu
> doğrulamanın YAPILDIĞI ANA ait tarihsel bir kayıttır — aşama dizisi o
> tarihten SONRA `RETRY_BACKOFF_DAKIKA` olarak 8 aşamaya (10-20-40dk,
> 1-1-2-2-4sa) genişletildi, bkz. aşağıdaki "2026-09-29" bölümü.

**Sonraki oturum için not:** bu tasarımın kabul edilmeden önceki bir sürümünde
(kullanıcı tarafından reddedildi) tek bir kalıcı periyodik tarayıcı trigger
öneriliyordu; kullanıcı açıkça "sürekli bir trigger istemiyorum... her
başarısız ai isteği sonrası [mesaja özel] trigger kurulacak" dedi — bu karar
yeniden tartışılmadan korunmalı.

## Retry sistemi iyileştirmeleri v2 (2026-09-29)

Prod'da bir süre çalıştıktan sonra kullanıcı 4 ayrı iyileştirme istedi; hepsi
uygulandı, henüz `clasp push`/`deploy` edilmedi (kullanıcı tarafından
yapılmalı).

1. **`/sonmesajisil` komutu** (`Telegram.js > islemKomut_` → `retry/RetryCommands.js
   > sonMesajiSil_`): bu chat'e ait, komutun kendi satırı HARİÇ en son satırı
   bulur; `BEKLIYOR`/`ISLENIYOR` ise kurulu trigger'ı iptal eder
   (`zamanliTetikleyiciSil_`), durumu `RETRY_DURUM.SILINDI` yapar (TAMAMLANDI
   gibi FIFO'ya bırakılır, ASLA "unutulmuş harcama" sayılmaz — bilerek iptal
   edildi), ve Telegram'daki mesajı silmeyi DENER (`Telegram.js >
   telegramMesajiSil_`, `deleteMessage` API'si — özel sohbette bot kendisine
   gelen mesajları silebiliyor, AMA sadece gönderildikten sonraki 48 saat
   içinde; bu pencere dışında sessizce başarısız olur, sadece sistemdeki kayıt
   iptal edilmiş olarak kalır). Bunun için `Queue.js > QUEUE_HEADERS`'a 12.
   kolon olarak `message_id` (Telegram `update.message.message_id` —
   `update_id`'den FARKLI bir alan) eklendi; `kuyrugaEkle_` bunu A:D'nin
   `appendRow`'undan SONRA ayrı bir `setValue` ile L kolonuna yazıyor (A:D
   sözleşmesi/Fitness etkilenmedi). **KAPSAM DIŞI (bilinçli):** Expenses (D:I)
   harcama tablosuna DOKUNMAZ — taksitli harcama nedeniyle "hangi satır en son
   yazıldı" güvenilir bilinemiyor (aynı sebeple `/iptal` fikri de askıya
   alınmıştı, bkz. Geliştirme fikirleri madde 3).
2. **429 (kota/rate-limit) artık "yüksek talep" gibi ele alınıyor** —
   `Gemini.js > hataYuksekTalepMi_`'ye `httpStatus === 429` kontrolü eklendi;
   429 alındığında Katman 1'in kalan senkron denemeleri (kısa aralıklarla
   Gemini'yi tekrar yorması, kotayı daha da kötüleştirebilirdi) harcanmadan
   doğrudan Katman 2'ye geçiliyor. **Ayrıca kullanıcı kararıyla backoff dizisi
   genişletildi:** `RETRY_BACKOFF_SAAT = [1,1,2,2,4]` (saat) yerine
   `RETRY_BACKOFF_DAKIKA = [10,20,40,60,60,120,120,240]` (dakika, 8 aşama,
   toplam ~11sa10dk) — "1-1-2-2-4" dizisinin BAŞINA 10-20-40 dakikalık kısa
   aşamalar eklendi (kısa/geçici blipler artık ilk denemede 1 saat değil 10
   dakika sonra tekrar denenir). Bu, TÜM escalation yollarını (normal 3-deneme
   tükenmesi, 503 kısayolu, 429 kısayolu) aynı şekilde etkiler — hepsi aşama
   1'den (10dk) başlar. Yeni `RetryCore.js > gecenSureyiIfadeEt_(ms)` yardımcı
   fonksiyonu "X dakika"/"X saat" ifadesini dinamik üretir (`zamanlanmisTekrarDenemeyiIsle`
   ve `pesEdilenleriListele_` artık bunu kullanıyor — eskiden her şey saate
   yuvarlanırdı, 10 dakikalık bir gecikme yanlışlıkla "1 saat önce"
   gösterilirdi).

   **429/döngü teşhis sonucu (kullanıcı "kota bir anda tükeniyor mu"
   sorusuna cevaben):** Gerçek bir "sonsuz döngü" bulunamadı. Ama YUKARIDAKİ
   429 düzeltmesi gerçek bir riski gideriyor: önceden 429 alındığında Katman
   1 yine de 2sn/5sn aralıklarla 3 kez tekrar deniyordu — dolu bir kotanın
   üstüne istek atmak durumu kötüleştirebilirdi. İkincil, düşük olasılıklı
   bir teorik risk not edildi (kod değişikliği YAPILMADI, bkz. "Bilinen
   varsayımlar" bölümü): `RETRY_MAX_SATIR_PER_TETIKLEME` (5) sınırını aşacak
   şekilde 6+ mesajın trigger'ı TAM AYNI ANDA ateşlenirse, sınırı aşanlar
   claim edilmeden trigger'ları "tükenir" ve BEKLIYOR'da kalıcı takılabilir —
   kişisel/düşük hacimli kullanım için pratikte imkansıza yakın.
3. **Ham API/JSON hata metinleri artık kullanıcıya sızmıyor** — yeni
   `Gemini.js > kullaniciyaGosterilecekHataMetni_(err)` JSON gövdeyi ASLA
   içermeyen kısa bir Türkçe açıklama üretir (429/503/kalıcı-HTTP/bilinmeyen-
   HTTP/ağ-hatası için ayrı ayrı). `callGemini_`'nin "beklenmeyen yanıt" hata
   mesajı da artık ham `govde`yi içermiyor (detay zaten `log_` ile loglanıyor).
   Bu fonksiyon kullanıcıya/Sheets'e (`son_hata_mesaji` — `/pesedilenler`
   üzerinden zaten Telegram'a dökülüyor) giden HER yerde kullanılıyor: `doPost`
   (3 yer), `zamanlanmisTekrarDenemeyiIsle` (2 yer), `pesEdilenleriTekrarDene_`
   (1 yer). Loglar (`logHata_`) DEĞİŞMEDİ — hâlâ ham/detaylı hata basılıyor,
   sadece kullanıcı yüzeyine giden metin temizleniyor. `httpStatus`'u OLMAYAN
   hatalar (kendi ürettiğimiz Türkçe mesajlar — kuyruklama/trigger hataları
   gibi) bu fonksiyondan olduğu gibi geçer, YENİDEN yazılmaz.
4. **Kullanıcı mesajları artık backtick ile alıntılanıyor** (kullanıcı
   isteği — botun kendi metniyle karışmasın diye; kapsam SADECE alıntılanan
   kullanıcı mesajları, botun/Gemini'nin ürettiği diğer serbest metinler
   DEĞİŞMEDEN düz kaldı, regresyon riski yok). Yeni `Telegram.js >
   telegramAlinti_(metin)` backtick'e sarar (içindeki literal backtick'i tek
   tırnakla değiştirir). `sendTelegramMessage_` artık opsiyonel 3. parametre
   `parseMode` alıyor; kullanılırsa `parse_mode` gönderiliyor VE gönderim
   başarısız olursa (dengesiz `*`/`_`/backtick "can't parse entities" 400
   verebilir) aynı metin parseMode OLMADAN bir kez daha deneniyor (güvenlik
   ağı — biçimlendirme asla mesajın hiç gitmemesine yol açmamalı). `"Markdown"`
   SADECE 3 çağrıya eklendi: `doPost`'un komut-cevabı gönderimi, ve
   `pesEdildiBildirimGonder_`'ın 2 çağrısı — bunların hepsi ya tamamen bizim
   şablonlarımız ya da alıntılanmış kullanıcı metni içeriyor, Gemini'nin
   serbest metnini İÇERMİYOR (düşük risk).

**Fitness'e dokunulmadı:** `c:\Users\Lenovo\Documents\YusufKisisel\Fitness`
bu turda workspace'e eklendi ama kullanıcı açıkça "fitness modülümde
düzenleme yapma" dedi — hiçbir Fitness dosyası okunmadı/değiştirilmedi. Yeni
`message_id` kolonu Fitness'in okuduğu A:D'ye dokunmuyor.

**Doğrulama:** Saf fonksiyonlar (`sonrakiGecikmeDakika_`, `sonAsamaMi_`,
`gecenSureyiIfadeEt_`, `hataYuksekTalepMi_`, `kullaniciyaGosterilecekHataMetni_`,
`telegramAlinti_`) scratchpad'te izole bir Node scriptiyle 33/33 PASS
doğrulandı (JSON'un hiçbir hata metninde GÖRÜNMEDİĞİ teyit edildi). Fonksiyon
envanteri (tüm dosyalardaki `function`/`const` isimleri) tekrar taranıp
çakışma/eksik olmadığı doğrulandı, `node --check` her dosyada geçti. Sheet/
trigger/Telegram etkileşimli kısımlar (`/sonmesajisil`, 429 escalation,
Markdown gönderim) bu oturumda mock'lanmadı — yukarıdaki "Az-token doğrulama
rehberi" tablosuna eklenen yeni satırlarla kullanıcı tarafından gerçek
ortamda test edilmeli. **`clasp push` + AYNI deployment ID'ye `clasp deploy
-i <id>` gerekiyor.**

## Sahipsiz (orphan) trigger temizliği (2026-09-29, ikinci tur)

**Problem:** Kullanıcı prod'da sistemin kurduğu bazı trigger'ları
temizlemeyi unuttuğunu fark etti (Apps Script projesindeki Triggers
listesinde birikiyorlardı). Kod incelemesinde İKİ ayrı kök sebep bulundu:

1. **Trigger kuruldu ama hiçbir satıra bağlanamadı.**
   `yenidenDenemeKuyruguEkle_` ve `zamanlanmisTekrarDenemeyiIsle`'ın aşama-
   atlama dalı önce `zamanliTetikleyiciKur_` ile trigger kuruyor, SONRA satırı
   güncelliyor; bu ikinci adım (kilit zaman aşımı, Sheets hatası vb.)
   başarısız olursa kurulan trigger hiçbir satırın `trigger_id`'sinde
   görünmüyor — eski temizlik mantığı SADECE satırlardan yola çıktığı için bu
   sahipsiz trigger'ı asla bulamıyordu.
2. **Bir satır dıştan (elle) silinirse/değişirse.** O satıra ait trigger
   ateşlendiğinde `zamanlanmisTekrarDenemeyiIsle` sadece "vadesi gelmiş
   BEKLIYOR satırları" tarıyordu; satır artık yoksa trigger için HİÇBİR ŞEY
   yapılmıyordu — trigger listede kalıyordu (Apps Script'in tek seferlik
   trigger'ları ateşlendikten sonra kendiliğinden silinmiyor) ve bir daha da
   ateşlenmeyeceği için sonsuza dek "ölü" kalıyordu.

**Uygulanan iki parçalı çözüm:**

1. **Compensating delete (senkron, race'siz) — kök sebep (1)'i baştan
   önlüyor.** `yenidenDenemeKuyruguEkle_`'nin lock/sheet-yazma bloğu artık bir
   dış `try/catch`'e alındı; yazma BAŞARISIZ olursa YENİ KURULAN trigger
   `zamanliTetikleyiciSil_` ile hemen geri silinip hata yeniden fırlatılır
   (mevcut `doPost > catch (kuyrukHatasi)` akışı değişmeden devreye girer).
   `zamanlanmisTekrarDenemeyiIsle`'ın escalation dalında da aynı desen:
   `yeniTriggerId` dış scope'a taşındı, `satiriGuncelle_` hata verirse
   PES_EDILDI'ye düşmeden ÖNCE o trigger geri silinir.
2. **Sahipsiz-trigger taraması (sweep) — kök sebep (2)'yi temizliyor.** Yeni
   `retry/RetryCore.js > sahipsizTetikleyicileriTemizle_(sheet)`:
   `RETRY_HANDLER_FN_ADI`'na kayıtlı TÜM trigger'ları alır, sadece `BEKLIYOR`
   satırların referans verdiği `trigger_id`'leri "meşru" sayar, kalanını
   GERÇEKTEN siler (disable değil). Sadece kendi handler'ımıza ait
   trigger'lara dokunur. Yeni `bakimYap_(sheet, simdi)` bunu
   `eskiKayitlariTemizle_` (FIFO) ile birlikte çağırır; eski
   `eskiKayitlariTemizleKilitli_` → `bakimYapKilitli_` olarak yeniden
   adlandırılıp içeride `bakimYap_`'ı çağıracak şekilde güncellendi.
   `Queue.js > kuyrugaEkle_` (HER mesajda) ve `yenidenDenemeKuyruguEkle_` /
   `pesEdildiKuyruguEkleVeBildir_` / `zamanlanmisTekrarDenemeyiIsle`'daki
   (zaten kilit altında olan) doğrudan çağrılar `bakimYap_`'a güncellendi —
   yani sweep hem retry trigger'ı ateşlendiğinde hem her gelen mesajda
   çalışıyor (kullanıcı kararı: defense-in-depth, mevcut FIFO temizliğiyle
   aynı desen).

**Kabul edilen kalıntı risk (kullanıcı onayı):** Trigger kurulup satıra
YAZILMADAN önceki çok kısa pencerede, BAŞKA bir execution (örn. aynı anda
gelen farklı bir Telegram mesajı) sweep'i tam o anda çalıştırırsa, henüz
hiçbir satıra bağlanmamış bu yeni trigger'ı "sahipsiz" sanıp silebilir —
mesaj o zaman BEKLIYOR'da ölü bir `trigger_id` ile kalabilir. Kişisel/düşük
hacimli kullanım için pratikte ihmal edilebilir (iki execution'ın milisaniye
hassasiyetinde çakışması gerekir) — kullanıcı basit çözümü seçti, ek önlem
(kilit sıralamasını değiştirip tam atomik hale getirmek) alınmadı.

**Bu, `RETRY_MAX_SATIR_PER_TETIKLEME` aşımı riskinden FARKLI ve onu
ÇÖZMÜYOR** (bkz. "Bilinen varsayımlar" bölümündeki 2026-09-29 notu): o
senaryoda trigger zaten ateşlenip "tükenmiş" ama satır hâlâ o trigger_id'yi
taşıyor — sweep bunu "meşru" sayıp SİLMEZ (doğru davranış, silinirse satır
bir daha hiç denenmezdi), ama trigger da bir daha ateşlenmeyeceği için satır
yine BEKLIYOR'da takılı kalır. Bu ayrı, çözülmemiş bir kenar durum.

**Doğrulama:** `sahipsizTetikleyicileriTemizle_`'in meşru/sahipsiz ayrım
mantığı scratchpad'te izole bir Node scriptiyle 6/6 PASS doğrulandı (BEKLIYOR
satırın trigger'ı korunuyor; satır yokken/PES_EDILDI/ISLENIYOR/SILINDI/
TAMAMLANDI satırların eski trigger_id'leri asla meşru sayılmıyor; başka bir
handler'a ait trigger'a hiç dokunulmuyor). `node --check` ve fonksiyon
envanteri diff'i tüm dosyalarda tekrarlandı. Gerçek trigger silme/Sheets
etkileşimi kullanıcı tarafından gerçek ortamda test edilmeli — bkz. aşağıdaki
"Az-token doğrulama rehberi"ne eklenen satır.

## Takılı BEKLIYOR satırı: PES_EDILDI'ye düşür, görünür kıl (2026-10-05)

**Vaka (prod):** `BEKLIYOR | aşama 1 | sonraki 11:09:35 | ilk_hata 10:59:35 |
son_deneme 10:59:35 | "…kota doldu…" | trigger_id dolu` — trigger hiç başarılı
tekrar deneme yapmadı (aşama 1 + `son_deneme == ilk_hata`), Triggers listesinde
de yoktu. Satır `/pesedilenler`'de görünmediği için (yalnızca `PES_EDILDI`'ye
bakıyor) harcama unutulacaktı.

**Olası sebepler (log olmadığı için hangisi kesinleşmedi; kod incelemesi):**
- **A. Sweep yarışı:** `yenidenDenemeKuyruguEkle_` trigger'ı kilit DIŞINDA
  kurup satırı kilit içinde yazıyor; arada başka bir execution
  `sahipsizTetikleyicileriTemizle_`'yi çalıştırırsa yeni trigger "sahipsiz"
  sanılıp silinir (29 Eylül'deki "kabul edilen kalıntı risk" — GERÇEKLEŞMİŞ
  olabilir).
- **B. Zaman kayması:** `sonraki_deneme_zamani` trigger kurulduktan SONRA
  hesaplanıyor; trigger tam zamanında ateşlenince satır "vadesi gelmedi"
  sayılıp tek seferlik trigger boşa harcanıyordu.
- **C. Kilit zaman aşımı:** trigger ateşlendi ama `waitLock` 10 sn'de
  alınamadı, fonksiyon sessizce döndü.

**Karar (kullanıcı, yeniden tartışılmadan korunmalı):** satırı otomatik
kurtarmak (yeni trigger kurmak) ya da atomik kurulum (A'yı baştan önleme)
YAPILMADI — "sistem sessizce susmasın, harcamayı unutmayayım" yeterli,
karmaşıklık istenmedi. Tekrarlanırsa atomik kurulum (trigger kurma + satır
yazma aynı kilit altında) ve otomatik yeniden kurma değerlendirilecek.

**Uygulanan (`retry/RetryCore.js`, `retry/RetryCommands.js`):**
1. `RETRY_VADE_TOLERANSI_MS` (90 sn): `zamanlanmisTekrarDenemeyiIsle` vade
   filtresi `sonrakiMs <= simdi + tolerans` (B ve C'yi kapatır).
2. `RETRY_TAKILI_ESIK_MS` (15 dk) + `takiliBekleyenleriPesEt_(sheet, simdi)`:
   vadesi eşikten fazla geçmiş BEKLIYOR satır → ölü trigger silinir, satır
   `PES_EDILDI` ("Otomatik tekrar deneme zamanında tetiklenmedi."). Ağ çağrısı
   yok, yeni trigger yok. Çağrıldığı yerler: `bakimYapKilitli_` (her `doPost`'ta
   `kuyrugaEkle_` üzerinden), `zamanlanmisTekrarDenemeyiIsle` başı — ikisinde
   de kilit bırakıldıktan SONRA `takiliBekleyenleriBildir_` mevcut
   `pesEdildiBildirimGonder_` ile Telegram bildirimi yollar; ayrıca
   `/pesedilenler` ve `/pesdene` komutları başta `takiliBekleyenleriKilitliPesEt_`
   çağırır (bildirimsiz; komut çıktısı zaten listeler), yani kullanıcı
   kontrol ettiği anda takılı satır görünür/tekrar denenebilir.
3. `yenidenDenemeKuyruguDurumu()` çıktısına `takili` (eşikten fazla geçmiş
   BEKLIYOR sayısı, salt okuma) eklendi — tekrar sıklığı izlenebilir.

**Ek (kullanıcı önerisi, aynı gün): kilit bırakılmadan önce `flush`.** Apps
Script dokümantasyonu, sheet'e yazan bir execution'ın `releaseLock()`'tan ÖNCE
`SpreadsheetApp.flush()` çağırmasını gerektirir; aksi halde kilidi hemen alan
başka bir execution henüz commit edilmemiş eski satır verisini okuyabilir.
Bu, yukarıdaki A adayını (sweep'in yeni `trigger_id`'yi görmeyip trigger'ı
sahipsiz sanması) doğrudan besleyebilecek bir mekanizma — yani sebep olabilir.
`RetryCore.js > kilidiBirak_(lock)` (flush + `releaseLock`) eklendi ve dosyadaki
5 `releaseLock()` çağrısının hepsi buna çevrildi. **Yeni kilit kullanımlarında
`lock.releaseLock()` doğrudan çağrılmamalı, `kilidiBirak_` kullanılmalı.**
`Main.js > isYeniUpdate_` kilidi yalnızca PropertiesService'i sardığı için
(sheet yazımı yok) bilerek değiştirilmedi.

**Kalan sınırlama:** kullanıcı hiç mesaj atmaz VE `/pesedilenler`'i hiç
çalıştırmazsa dönüşüm tetiklenmez (periyodik trigger yok kararı korunuyor).
`PES_EDILDI` satırlar hiçbir zaman otomatik silinmez (mevcut kural).

**Doğrulama:** `node --check` iki dosyada geçti; izole Node harness'ı 5/5 PASS
(yalnız 20 dk gecikmiş BEKLIYOR dönüşür, 5 dk gecikmiş/gelecek/TAMAMLANDI/
ISLENIYOR/PES_EDILDI/boş-durum satırlarına dokunulmaz, ölü trigger silinir).
Gerçek ortam testi YAPILMADI — deploy sonrası mevcut takılı satır bir sonraki
mesaj ya da `/pesedilenler` ile PES_EDILDI olarak görünmeli. **`clasp push` +
AYNI deployment ID'ye `clasp deploy -i <id>` gerekiyor (kullanıcı yapar).**

## Gemini → generic LLM katmanı (Groq) geçişi (2026-09-29)

Gemini API sık 503/429 verdiği için kullanıcı Groq'a geçti. **Gemini kodu
tamamen kaldırıldı** (kullanıcı kararı); kod sağlayıcıdan bağımsız (`LLM` öneki)
yazıldı, tek adaptör Groq. **Bu dosyadaki diğer bölümlerde geçen `Gemini.js`,
`callGemini_`, `GEMINI_*`, `CONFIG.geminiApiKey` adları TARİHSELDİR** — güncel
karşılıkları:

| Eski | Yeni |
| --- | --- |
| `Gemini.js` | `LLM.js` (çekirdek) + `LLMGroq.js` (adaptör) + `LLMTest.js` (test) |
| `callGemini_` | `llmCagir_(profil, metin, zaman)` → `llmSaglayici_(ad).istekGonder` |
| `callGeminiIleTekrarDeneme_` | `llmIleTekrarDeneme_` (hep `CONFIG.llm.prod`) |
| `GEMINI_MAX_DENEME` / `_RETRY_GECIKMELER_MS` / `_KALICI_HTTP_KODLARI` / `_YOGUN_KULLANICI_MESAJI` | `LLM_...` |
| `CONFIG.geminiApiKey/geminiModel`, `GEMINI_API_KEY` | `CONFIG.llm.prod/.test` = `{provider, apiKey, model}` |

**Profiller (Script Properties, model adı kodda sabit DEĞİL):** `LLM_PROD_PROVIDER`
(varsayılan `groq`) / `LLM_PROD_API_KEY` / `LLM_PROD_MODEL` — `doPost` + retry
akışı; `LLM_TEST_*` aynı üçlü — YALNIZCA `LLMTest.js` (kullanıcı kararı; `doPost`
asla test profilini kullanmaz, `TEST_MODE`'dan bağımsız). Eski `GEMINI_API_KEY`
artık okunmaz. (Tool/parametre adları da değişti — bkz. aşağıdaki "Prompt + tool yeniden yazımı".)

**İç ortak format değişmedi:** adaptör yanıtı `parts` dizisine normalize eder
(`{functionCall:{name,args}}` / `{text}`) → `Telegram.js > islemSonuclariniBirlestir_`
ve `retry/*` DOKUNULMADI. Yeni sağlayıcı = yeni `LLM<Ad>.js` adaptörü +
`llmSaglayici_` kaydı. `llmSaglayici_` bilerek fonksiyon (const değil): Apps
Script dosya yükleme sırasına bağımlılık olmasın.

**Groq'a özgü hata kuralları (`LLM.js`):** `hataYuksekTalepMi_` artık sadece
HTTP 429 veya 503 (doğrudan Katman 2). Groq `400 tool_use_failed` (model tool
adını bozuyor — testte `haracamaEkle` görüldü) kalıcı SAYILMAZ:
`err.tekrarDenenebilir=true` → `hataGeciciMi_` geçici sayar, Katman 1 tekrar dener
(bozuk argüman JSON'u ve boş yanıt da aynı şekilde). Diğer 400/401/403/404
kalıcı. Adaptör `null` argümanları (`aciklama: null`) atar. Kullanıcıya giden
metinler "Yapay zeka servisi ..." (JSON yok).

**Test fonksiyonları (editörden, yan etkisiz — Sheets/trigger/Telegram yok,
fonksiyon çalıştırmaz):** `llmTest()` (örnek "dün teknosadan telefon aldım 50000
tl", gerçek systemInstruction+TOOLS, okunaklı blok çıktı, normalize `parts`'ı
gösterir), `llmModelleriListele()`.

**Model bulguları (elle testler):** `llama-3.3-70b-versatile` hesapta yok (404);
hesapta tool'a uygun adaylar `openai/gpt-oss-120b`, `openai/gpt-oss-20b`,
`qwen/qwen3.8-27b`. 120b iki denemede tool adını bozdu (`haracamaEkle`) ve
firmayı tutarsız yazdı; 20b tek denemede doğruydu — küçük örneklem, kesin
hüküm YOK (ileride N-deneme başarı oranı testi eklenebilir).

**Doğrulama:** `node --check` tüm dosyalarda geçti; saf fonksiyonlar (hata
sınıflandırma, Groq normalize, tip küçültme, temiz hata metni) izole Node
harness'ıyla 12/12 PASS. Gerçek Groq/prod akışı BU OTURUMDA denenmedi.
**Kullanıcı adımları:** Script Properties'e `LLM_PROD_*` ve `LLM_TEST_*` gir →
`llmModelleriListele()` → `llmTest()` → `clasp push` + AYNI deployment ID'ye
`clasp deploy -i` (uzakta eski `Gemini.js` kalırsa editörden sil) → gerçek
Telegram mesajıyla uçtan uca doğrula.

### Prompt + tool yeniden yazımı: İngilizce talimat, Türkçe veri (2026-09-29)

Sebep: Groq testlerinde Türkçe tool adı bozuluyordu (`haracamaEkle`/`harçamaEkle` → 400
`tool_use_failed`; 120b'de 5/5), `aciklama:null` Groq sunucu şema doğrulamasında 400 veriyordu,
firma adı Türkçe hâl ekiyle bozuluyordu ("teknosadan" → "Teknos") ve istek ~4679 token'dı
(Groq ücretsiz TPM 8000 → 429).

- **Tool adları (İngilizce, `Config.js > TOOLS`):** `harcamaEkle`→`add_expenses` (liste; içte kalem başına `add_expense` — bkz. çoklu harcama kararı),
  `taksitliHarcamaEkle`→`add_installment_expense`, `sonHarcamalariGetir`→`get_recent_expenses`,
  `sonHarcamalariTopla`→`sum_recent_expenses`. **Parametreler:** tutar→`amount`,
  kategori→`category`, aciklama→`note`, tarih→`date`, firma→`merchant`, malzeme→`item`,
  tutarTipi→`amount_type` (`TOTAL`|`PER_INSTALLMENT`), taksitSayisi→`installment_count`,
  ilkTarih→`first_date`, adet→`count`. `category` enum değerleri TÜRKÇE kaldı (sheet'e literal).
- **`Expenses.js` DEĞİŞMEDİ:** Türkçe iç fonksiyon/arg adları orada; `LLM.js > FUNCTION_MAP` artık
  İngilizce→Türkçe çeviren sarmalayıcılar (`TUTAR_TIPI_CEVIRI_`: TOTAL→TOPLAM,
  PER_INSTALLMENT→TAKSIT_BASI; bilinmeyen değer aynen geçer, Expenses doğrulaması reddeder).
- **Prompt (`LLM.js > SYSTEM_INSTRUCTION_TEMPLATE`, İngilizce):** statik bölümler önce, mesaj zamanı
  (`{MESSAGE_TIME}`) EN SONDA (prefix sabit → caching'e uygun). Bölümler: ROLE, LANGUAGE CONTRACT
  (kullanıcı mesajları ve tüm örnekler Türkçe/çevrilmemiş; merchant/item/note Türkçe; category Türkçe
  enum; kullanıcıya cevap Türkçe), TOOL RULES (tam ad; optional alanı HİÇ gönderme, asla null/boş),
  DATE RULES, CATEGORIES (+ karışabilen çiftler — kararlar değişmedi), INSTALLMENTS,
  MANDATORY CLARITY RULE, FIELD RULES (**yeni:** merchant'tan Türkçe hâl eklerini at, harfleri koru),
  EXAMPLES (17 few-shot, Türkçe girdiler), CURRENT MESSAGE CONTEXT. Kurallar prompt'ta TEK yerde;
  TOOLS description'ları kısa (enum/required şema zorlaması + `dogrulaKategori_` kod doğrulaması kalır).
- **`KATEGORILER[].kapsar/kapsamaz` İngilizce** (Türkçe sinyal kelimeler tırnakta: "takı", "akbil"…);
  `ad`/`anahtar` değişmedi. Blok etiketleri "Includes:/Excludes:".
- **`LLMGroq.js`:** `temperature: 0`; opsiyonel `reasoning_effort` (Script Property
  `LLM_PROD_REASONING_EFFORT` / `LLM_TEST_REASONING_EFFORT`; doğruluk öncelikli olduğu için `medium` önerilir (kullanıcı kararı 2026-09-29, `low` önerisi geri alındı); boşsa
  gönderilmez); yanıttaki `usage` (prompt/completion token) döner ve loglanır.
- **`LLMTest.js`:** `llmTest(mesaj)` (token'ı da basar) + harcama tipi başına TEK istek atan fonksiyonlar
  (editörden birer birer çalıştır; TPM 8000 → 429'a takılmamak için ard arda değil): `llmTest_tek`,
  `llmTest_coklu`, `llmTest_coklu3`, `llmTest_taksit`, `llmTest_taksitBelirsiz`, `llmTest_belirsizTutar`,
  `llmTest_kismi`, `llmTest_kategoriYemek`, `llmTest_kategoriDijital`, `llmTest_selam`, `llmTest_ozel`.
  (Toplu `llmPromptTest` kaldırıldı — kullanıcı kararı: test aracının amacı farklı harcama tiplerinde
  API yanıt biçimini/tutarlılığını görmek, 429 zaten prodda üst katmanda ele alınıyor.)
- **Çoklu harcama bulgusu ve KARAR (20b/Groq):** "markette 200 tl alışveriş yaptım, otobüse 15 lira
  verdim" → modelin `reasoning` alanı iki kalemi de doğru planlıyor ("call add_expense twice") ama API
  yanıtındaki `tool_calls` dizisinde YALNIZCA İLK çağrı var (3 denemede aynı; prompt güçlendirme ve
  `parallel_tool_calls:true` işe yaramadı) → gpt-oss'un Groq'ta paralel tool çağrısı zayıflığı.
  **Çözüm (best practice: paralel çağrıya güvenme, tek çağrıda liste):** LLM'e görünen tool artık
  `add_expenses(expenses: [{amount,category,date,merchant,item,note}, ...])` (tekil harcama = 1 elemanlı
  liste; `add_expense` şemadan KALDIRILDI). `LLM.js > llmPartsGenislet_` bu diziyi kalem başına iç
  `add_expense` functionCall'larına açar (`mesajiIsleVeYanitla_` içinde, `islemSonuclariniBirlestir_`'den
  önce) → kalem başı hata izolasyonu ve ayrı onay blokları korunur. `FUNCTION_MAP.add_expense` iç
  kullanım için kalır; `FUNCTION_MAP.add_expenses` yalnızca bozuk çıktıda ("expenses" dizi değil/boş)
  uyarı fırlatır. `merchant` için "generic yer kelimeleri (market/kafe/eczane) merchant değildir" kuralı da
  eklendi. **Doğrulanmadı** — `llmTest_coklu()` / `llmTest_coklu3()` gerçek Groq'ta çalıştırılmalı
  (izole Node harness'ı genişletme/hata izolasyonu/şema dönüşümünü 12/12 doğruladı).- **Doğrulama:** `node --check` hepsi geçti; izole harness'ta 11/11 PASS (yer tutucu kalmadı, 17 kategori,
  zaman bağlamı sonda, FUNCTION_MAP↔TOOLS adları, arg çevirileri). Prompt+tools tahmini ≈3,3–3,7k token
  (referans: eski 4679) — GERÇEK ölçüm ve model davranışı kullanıcının `llmPromptTest()` çalıştırmasına
  bağlı, bu oturumda Groq'a istek atılmadı.
- **Bilinçli kapsam dışı:** 429'da Katman 1'de kısa bekleme ("try again in Xs" — Katman 2 ilk aşaması
  10 dk), `failed_generation` kurtarma/fuzzy ad eşleştirme (İngilizce adlar yetmezse).

## Bilinen varsayımlar / kırılgan noktalar

- `SHEET_LAYOUT` (`START_ROW=3`, `START_COL=4`/D, `NUM_COLS=6`) tamamen
  `services/SheetsGoogle.py`'deki `D3:I3` sabitinden türetildi; gerçek
  spreadsheet'te başlık satırı sayısı ya da sütun offseti farklıysa bu
  sabitler güncellenmeli.
- `findNextDataRow_` / `readTopRows_` / `sortByDateDescending_`,
  `sheet.getLastRow()` ve D sütunundaki ilk boş hücreyi baz alıyor. D:I
  dışındaki sütunlarda (A:C ya da I sonrası) veri D:I'den daha aşağıya
  taşıyorsa (örn. bir footer/not satırı) bu sezgi yanılabilir.
- `sortByDateDescending_` tüm sheet genişliğini (`getLastColumn()`) sıralama
  kapsamına alıyor — orijinal Python kodu da A sütunundan itibaren
  sıralıyordu, böylece A:C'de satıra bağlı içerik varsa (formül, not) satırla
  birlikte hareket eder. Gerçek tabloda A:C boşsa zararsızdır.
- `doPost` tek bir `CHAT_ID` allowlist kontrolü yapıyor (tek kullanıcılık bot
  varsayımı). Birden fazla kullanıcı desteklenmek istenirse bu kontrol bir
  listeye genişletilmeli.
- İkinci bir Gemini round-trip yok: fonksiyon sonuçları modele geri
  gönderilmiyor, doğrudan biçimlendirilip Telegram'a yollanıyor (kullanıcının
  orijinal spesifikasyonu buydu). Daha "insansı" özet cevaplar isteniyorsa bu
  tasarım kararı gözden geçirilebilir.
- Loglama: `Logging.js`'teki `log_(etiket, veri)` / `logHata_(etiket, err)`
  yardımcıları tüm akışı `[etiket] gövde` biçiminde basar (doPost, dedup,
  Gemini istek/yanıt/parts, fonksiyon çağrıları, Telegram yanıtı, Sheets
  hedefi/satırı). **Sır asla loglanmaz** — Gemini istek URL'i API key, Telegram
  URL'i bot token içerdiği için ikisi de bilinçli olarak basılmıyor; yeni log
  eklerken bu korunmalı.
- **Ama bu loglar varsayılan olarak GÖRÜNMÜYOR:** Apps Script, anonim
  çağıranlarca (Telegram) tetiklenen Web App execution'larının Cloud
  günlüklerini, projeye standart bir GCP projesi bağlanmadıkça sahibine
  göstermiyor. Executions listesinde `doPost` satırı görünür ama açılıp log
  okunamaz; `Execute as: Me` bunu değiştirmez. Çözüm: Project Settings → GCP
  Project. GCP bağlanmadan okunabilenler: execution sayısı, süreleri ve
  **durum sütunu** (Tamamlandı/Başarısız).
- Logları Telegram'a dökme fikri denendi ve kullanıcı tarafından **reddedildi**
  (istenen yalnızca `console.log` eklemekti) — tekrar önerilmemeli.
- `parseTarih_` fonksiyonu argüman gelmezse `new Date()` (script'in çalıştığı
  an) döner — bu sadece bir yedek/geriye dönük durumdur; asıl "bugün" mantığı
  Gemini'nin `systemInstruction`'daki ZAMAN BAĞLAMI kurallarına göre mesaj
  zamanını mutlak tarihe çevirip göndermesine dayanır.
- `retry/RetryCore.js` script başına en fazla 1 canlı trigger/aktif (BEKLIYOR) mesaj
  varsayımıyla tasarlandı (bkz. "Gemini API geçici/kalıcı hatalarına karşı
  Katman 2" bölümü) — Apps Script'in ~20 trigger kotasına tek kullanıcılık
  düşük hacimli kullanımda pratikte hiç yaklaşılmaz, ama Gemini saatlerce
  kesik kalıp kullanıcı bu süre içinde çok sayıda mesaj gönderirse teorik
  olarak yaklaşılabilir; o noktada `zamanliTetikleyiciKur_` başarısız olursa
  kod mesajı sessizce kaybetmek yerine PES_EDILDI'ye düşürüp kullanıcıyı
  bilgilendirir (veri kaybı yok, sadece otomatik retry durur).
- **(2026-09-29 teşhis notu)** `zamanlanmisTekrarDenemeyiIsle` aynı
  ateşlenişte en fazla `RETRY_MAX_SATIR_PER_TETIKLEME` (5) satırı claim eder.
  Eğer 6+ mesajın trigger'ı TAM AYNI ANDA ateşlenirse, sınırı aşan satırlar
  claim edilmez ama tetikleyen tek-seferlik trigger'ları yine de "tükenir"
  (bir daha ateşlenmez) — bu satırlar BEKLIYOR'da, artık ölü bir `trigger_id`
  ile kalıcı olarak takılı kalabilir (kod değişikliği YAPILMADI, kabul edilen
  bir kısıt). Kişisel/düşük hacimli kullanım için pratikte imkansıza yakın
  (farklı mesajların backoff'larının milisaniye hassasiyetinde çakışması
  gerekir) — `yenidenDenemeKuyruguDurumu()`'nda `bekleyen` sayısının
  `kayitliTriggerSayisi`'nden yüksek görünmesi bu duruma işaret eder.

## Geliştirme fikirleri (öneriler)

Sistem mevcut haliyle amacına hizmet ediyor (kullanıcı onayı). Aşağıdakiler
hiçbiri implement edilmedi — sadece değerlendirilmesi için not edildi,
efor/etkiye göre gruplanmış. Kullanıcı önceliklendirirse ayrıca planlanabilir.

### Kolay ve değerli (önce bunlar)

1. **Telegram komut menüsü (`setMyCommands`)** — Bot API'nin `setMyCommands`
   metoduyla (`POST https://api.telegram.org/bot<TOKEN>/setMyCommands`, body:
   `{"commands":[{"command":"son","description":"..."}]}`) kayıt yapılırsa
   Telegram istemcisinde mesaj kutusunun yanındaki "/" menüsünde açıklamalı,
   otomatik tamamlanan bir komut listesi belirir (BotFather'daki
   `/setcommands` ile aynı sonucu programatik veriyor — token BotFather'a
   gerek kalmadan buradan da ayarlanabilir). `kurulumWebhook()`'a benzer bir
   `kurulumKomutlar()` fonksiyonu eklenip önerilen komutlar kaydedilebilir:
   - `/son` — son 5 harcamayı listeler (`sonHarcamalariGetir`)
   - `/toplam` — son N harcamanın toplamı (`sonHarcamalariTopla`)
   - `/iptal` — en son eklenen harcamayı geri alır (bkz. madde 3)
   - `/yardim` — botun nasıl kullanılacağını, örnek mesaj formatlarını
     anlatan statik bir metin döner
2. **`doPost`'ta `/` ile başlayan komutları Gemini'ye göndermeden doğrudan
   işlemek** — **UYGULANDI (2026-08-31, genişletildi 2026-09-26 ve
   2026-09-29):** `Telegram.js > islemKomut_` + `doPost`'taki erken-çıkış
   dalı. Komutlar: `/son [N]`, `/toplam [N]`, `/pesedilenler`, `/pesdene`,
   `/sonmesajisil`, `/komutlar` (komut listesi); tanınmayan `/xxx` → "Komut
   bulunamadı" + aynı liste (`KOMUT_LISTESI_METNI`). `/pesedilenler` ve
   `/pesdene` (`retry/RetryCommands.js`) kullanıcının açık isteğiyle eklendi —
   sırasıyla `PES_EDILDI` (bkz. "Gemini API geçici/kalıcı hatalarına karşı
   Katman 2" bölümü) mesajları listeler ve
   hepsini topluca (Katman 1 ile, yeni trigger KURMADAN) şimdi tekrar dener;
   başarılı olanlar `TAMAMLANDI`'ya geçer, başarısız kalanlar `PES_EDILDI`'de
   kalır (silinmez). `/sonmesajisil` (`sonMesajiSil_`, bkz. "Retry sistemi
   iyileştirmeleri v2" bölümü) bir önceki mesajı iptal eder/silmeyi dener.
   **İstisna:** `/pesdene` diğer komutların aksine Gemini'ye gider (bilinçli,
   kullanıcı talebiyle tetiklenen manuel bir toplu deneme). Diğer komutlar
   sıfır Gemini API çağrısı/maliyeti — Node üzerinde mock Sheets/Apps Script
   globalleriyle doğrulandı.
3. **`/iptal` — son eklenen harcamayı geri alma** — **ASKIYA ALINDI
   (2026-08-31, kullanıcı kararı).** Orijinal fikir "son eklenen satır =
   `SHEET_LAYOUT.START_ROW`" varsayımına dayanıyordu; bu artık geçerli
   değil çünkü **taksitli harcama** özelliği (bkz. madde 12) GELECEK
   tarihli satırlar yazıyor ve tablo tarihe göre sıralandığı için bu
   satırlar en üstte görünebiliyor — yani "en üstteki satır" fiilen "en
   son eklenen" ile aynı şey değil. Bu özelliği ileride hayata geçirmek
   için önce bir işaretleme/saklama mekanizması (ör. her yazılan satırın
   `update_id`'sini veya sıra numarasını ayrı bir yerde tutmak) gerekiyor.

### Orta vadeli

4. **Fiş/fatura fotoğrafından harcama ekleme (Gemini Vision)** — Telegram bir
   fotoğraf mesajı (`message.photo`) gönderdiğinde, Telegram'ın `getFile` +
   dosya indirme URL'i ile fotoğraf çekilip base64'e çevrilip Gemini'ye
   `inlineData` (`image/jpeg`) part'ı olarak `TOOLS` ile birlikte
   gönderilebilir. Aynı ZORUNLU NETLİK KURALI mantığı (tutar/tarih/tür net
   değilse sor) fiş okumada da geçerli olur. Muhtemelen en yüksek etkili
   tekil geliştirme — kullanıcı deneyimini "yaz" seviyesinden "fotoğrafla"
   seviyesine çıkarır.
5. **Sesli mesajdan harcama ekleme** — Telegram `message.voice` alanı da
   benzer şekilde (dosya indir → base64 → Gemini'ye audio input) desteklene-
   bilir; Gemini ses girdisini native olarak anlıyor. Fotoğraf özelliğinden
   sonra değerlendirilebilir.
6. **Haftalık/aylık otomatik özet** — `ScriptApp.newTrigger(...).timeBased()`
   ile zaman tetikleyicisi kurup (örn. her Pazartesi sabahı), o haftanın/ayın
   kategoriye göre kırılımını hesaplayıp `CONFIG.chatId`'ye proaktif olarak
   gönderen bir fonksiyon. Kullanıcı hiçbir şey sormadan düzenli bir
   "harcama raporu" alır.
7. **Bütçe uyarısı** — Script Properties'e `BUTCE_<KATEGORI>` gibi aylık
   limitler tanımlanıp, `harcamaEkle` her çağrıldığında o kategorinin ay-içi
   toplamı hesaplanıp limit aşılırsa onay mesajına bir uyarı satırı
   eklenebilir.

### İleri seviye / dikkatli değerlendirilmeli

8. ~~**Aynı update'in iki kez işlenmesine karşı koruma**~~ — **UYGULANDI**,
   bkz. yukarıdaki "Tekrar teslim edilen update'ler" bölümü.
9. **Sheet içinde ayrı bir "Log" sekmesi** — şu an hatalar sadece
   `console.error` ile Stackdriver'a düşüyor (Apps Script > Executions'tan
   bakılması gerekiyor). Eski Python akışındaki `GoogleDriveLogger`'a benzer,
   basit "her önemli olay bir satır" mantığıyla ayrı bir Sheets sekmesine log
   yazmak, teknik olmayan bir kullanıcı için de görünürlük sağlar.
10. **Few-shot örnekleriyle `systemInstruction`'ı güçlendirme** — mevcut
    prompt kural-tabanlı; `Gemini.js`'teki `SYSTEM_INSTRUCTION_TEMPLATE`'e 2-3
    somut örnek (özellikle "kısmi ekleme + kısmi netleştirme" ve "çoklu
    harcama" senaryoları için input → beklenen fonksiyon çağrıları)
    eklenmesi, modelin kuralları — özellikle ZORUNLU NETLİK KURALI'nı — daha
    tutarlı uygulamasını sağlayabilir. Gerçek kullanım sonrası modelin hatalı
    davrandığı örnekler biriktirilip buraya eklenebilir.
11. **Sabit kategori kümesi + kategori ayrım (disambiguation) prompt'u**
    — kullanıcının açık isteği (2026-08-30). **UYGULANDI (2026-08-31):**
    `Config.js` (`KATEGORILER` sabiti + `TOOLS.kategori.enum`), `Gemini.js`
    (`buildKategoriTanimlariBlok_` + systemInstruction'a KATEGORİLER/
    KARIŞABİLEN KATEGORİLER/ÖRNEKLER blokları) ve `Expenses.js`
    (`harcamaEkle`'de üçüncü katman kod-seviyesi doğrulama) güncellendi.
    Mock Apps Script globalleriyle Node üzerinde doğrulandı: enum 17
    kategoriyi doğru sırayla veriyor, `buildSystemInstruction_` her iki yer
    tutucuyu da dolduruyor, kod-seviyesi doğrulama eski/geçersiz isimleri
    ("kırtasiye", "Dijital Abonelik") doğru reddediyor. Gerçek Telegram
    sohbetiyle uçtan uca smoke-test henüz yapılmadı (bkz. plan dosyasındaki
    Doğrulama Planı) — deploy öncesi TEST_MODE ile çalıştırılmalı.

    **Hedef:** kullanıcının kendi sabit kategorileri API isteğine dahil
    edilecek ve Gemini'nin döndürdüğü `kategori` **kesinlikle** o kümeden biri
    olacak. Şu an `kategori` serbest metin; zamanla "Yemek", "yemek", "Gıda"
    gibi varyasyonlar birikiyor. Eski açık soru ("kategori listesi nerede?")
    çözüldü: kanonik liste artık burada (aşağıda) sabitlendi; koda
    `Config.js`'e tek kaynak (`KATEGORILER` sabiti) olarak taşınacak.

    **Kesinleşen 17 kategori** (her biri kapsar/kapsamaz ile tanımlı —
    systemInstruction'a sadece isim değil bu tanımlar da girmeli, aksi halde
    model metindeki sinyallerden doğru kategoriyi çıkaramaz):

    1. **Ev** — Ev eşyası/mobilya/tadilat-bakım VE market/gıda alışverişi
       (kullanıcı kararı: ayrı "Market" kategorisi yok; market alışverişi
       Ev'e girer, `malzeme` alanına "Market" yazılır).
    2. **Yemek** — Dışarıda yenilen/sipariş edilen yemekler. Kapsamaz:
       kafede yenilen/içilen HER ŞEY (mekan kafeyse ürün ne olursa olsun
       kategori Cafe'dir — eski "kafede tost yedim → ?" sorusu bununla
       çözüldü).
    3. **Cafe** — Sohbet/vakit geçirme amaçlı kafe harcamaları.
    4. **Spor** — Sportif faaliyetlerin tümü (üyelik, ders, ekipman).
       Kapsamaz: spor kıyafeti/ayakkabısı (bkz. Giyim).
    5. **Elektronik** — Fiziksel elektronik cihaz satın alımı. Kapsamaz:
       yazılım/dijital hizmet (bkz. Dijital).
    6. **Araç** — Kendi aracının bakım/gideri: yakıt, bakım, sigorta,
       muayene, otopark. Kapsamaz: araç kiralama (bkz. Kiralama), araç dışı
       ulaşım (bkz. Ulaşım).
    7. **Kişisel** — Kişisel bakım/kozmetik VE kırtasiye/küçük ofis-ev
       malzemesi (kullanıcı kararı: ayrı Kırtasiye kategorisi kaldırıldı,
       buraya katıldı).
    8. **Destek** — Karşılıksız verilen paralar: düğün/davet takı-nakit,
       sadaka, zekat, karşılıksız borç. Kapsamaz: somut hediye eşyası
       (bkz. Hediye).
    9. **Giyim** — Giyim eşyası (spor kıyafeti dahil).
    10. **Eğlence** — Sinema/konser/oyun bileti gibi organize etkinlikler.
        Kapsamaz: kafede sohbet (bkz. Cafe).
    11. **Ulaşım** — Kendi aracı DIŞINDAKİ ulaşım: otobüs, metro, akbil,
        taksi/uber, uçak/tren bileti.
    12. **Hastane** — Sağlık/tıbbi harcamalar (doktor, eczane/ilaç/vitamin,
        tedavi). Kapsamaz: kozmetik ürün (bkz. Kişisel).
    13. **Hediye** — Somut hediye eşyaları. Kapsamaz: nakit/altın karşılıksız
        yardım (bkz. Destek).
    14. **Eğitim** — Eğitim, kurs, ders kitabı vb.
    15. **Kiralama** — Araç/ev/başka bir şeyin kiralanması (ev kirası dahil).
    16. **Fatura** — Elektrik/su/doğalgaz/internet/telefon HATTI faturaları
        (altyapı/hat sağlayıcısına zorunlu düzenli ödeme). Kapsamaz:
        içerik/yazılım platformu abonelikleri (bkz. Dijital).
    17. **Dijital** — Netflix/Spotify/bulut depolama/yazılım-uygulama
        abonelikleri, dijital oyun/uygulama satın alımı. Kapsamaz: fiziksel
        cihaz (bkz. Elektronik), altyapı/hat faturası (bkz. Fatura).

    **"Diğer/Çeşitli" yedek kategori YOK** (kullanıcı kararı) — hiçbiri net
    oturmayan harcamada model mevcut ZORUNLU NETLİK KURALI ile sorar,
    uydurmaz.

    **Fatura/Dijital neden iki ayrı kategori:** faturalar zorunlu/sabit
    gider, dijital abonelikler isteğe bağlı/yaşam tarzı gideri — bu ayrım
    "abonelik takibi" (kullanıcının orijinal isteği) için gerekli; ikisi
    birleştirilseydi abonelik-şişmesi (subscription creep) görünürlüğü
    kaybolurdu.

    **Karışabilen çiftler/üçlüler — öncelik kuralları:**
    - Yemek ↔ Cafe: **mekan bazlı** — mekan kafeyse ürün ne olursa olsun
      Cafe.
    - Fatura ↔ Dijital: **sağlayıcı tipi bazlı** — altyapı/hat sağlayıcısı
      → Fatura; içerik/yazılım platformu → Dijital.
    - Elektronik ↔ Dijital: **fiziksel mi dijital mi** — cihaz →
      Elektronik; hizmet/yazılım/dijital içerik → Dijital.
    - Araç ↔ Ulaşım ↔ Kiralama: **kimin aracı + mülkiyet mi kiralama mı** —
      kendi aracı bakım/gideri → Araç; kendi aracı dışı ulaşım → Ulaşım;
      araç/ev kiralama → Kiralama.
    - Destek ↔ Hediye: **nakit/altın mı eşya mı** — nakit/altın karşılıksız
      yardım → Destek; somut eşya → Hediye.
    - Kişisel ↔ Hastane ↔ Giyim ↔ Eğitim ↔ Spor: kozmetik/bakım/kırtasiye →
      Kişisel; sağlık amaçlı (vitamin dahil) → Hastane; giyilen her şey
      (spor kıyafeti dahil) → Giyim; kurs/ders kitabı → Eğitim;
      ekipman/üyelik/ders ücreti (kıyafet hariç) → Spor.

    **Üç katmanlı zorlama** (mevcut tasarım felsefesiyle uyumlu — bkz.
    `Config.js > TOOLS` yorumu: "tek başına systemInstruction'a güvenilmez"):
    - `TOOLS`'taki `kategori` parametresine JSON Schema `enum` eklemek
      (Gemini'nin OpenAPI-subset şeması `enum` destekliyor) — model şema
      seviyesinde kısıtlanır. **Ama enum TEK BAŞINA yetersiz** — sadece isim
      listesi verir, ayrım için kapsar/kapsamaz bilgisi taşımaz.
    - `systemInstruction`'a (a) yukarıdaki 17 kategori tanımı, (b)
      karışabilen çift/üçlü öncelik kuralları, (c) sınır-vaka odaklı
      few-shot örnekleri (bkz. madde 10) eklemek — kategori tanımları
      `KATEGORILER` sabitinden dinamik üretilip tek kaynak korunmalı.
    - **Üçüncü katman olarak kodda doğrulama:** `harcamaEkle`, listede
      olmayan bir `kategori` gelirse yazmayı reddedip netleştirme istemeli.
      Modelin şemaya uyacağına güvenilmemeli. Not: mevcut `harfBuyukYap_`
      normalizasyonu bu durumda yerini kanonik listeye birebir eşlemeye
      bırakmalı.
    - Model hiçbir koşulda bu 17'nin dışında bir kategori üretmemeli;
      hiçbiri güvenle oturmuyorsa **tahmin etmek yerine sormalı** (ZORUNLU
      NETLİK KURALI'nın doğal uzantısı).

    **Takas:** sabit küme, kullanıcının serbestçe yeni kategori açma
    esnekliğini kısıtlar. Yeni kategori eklemek `Config.js` düzenlemesi +
    redeploy gerektirir.

    **Kapsam dışı bırakılanlar (bilinçli):** sheet'teki mevcut eski
    serbest-metin TÜR değerlerinin ("Market", "Gıda" vb.) yeni kanonik
    listeye migrasyonu yapılmayacak (yalnızca ileriye dönük zorlama);
    `sonHarcamalariGetir`/`sonHarcamalariTopla`'ya kategori bazlı
    filtreleme/gruplama eklenmiyor (bkz. madde 6/7, ayrı ve henüz
    onaylanmamış özellikler).

    **Ek karar — Ev ↔ Yemek bağlam kuralı (2026-09-01, kullanıcıyla
    netleştirildi — yeniden tartışılmadan korunmalı):** gerçek bir kullanım
    vakasında "dün spor sonrası atıştırmalık aldım 105tl" mesajı yanlışlıkla
    `tür=Ev` olarak kaydedildi. Kök sebep: "Ev" tanımı market/gıda
    alışverişini genel olarak kapsıyordu ve `KARIŞABİLEN KATEGORİLER`
    listesinde Ev↔Yemek çifti hiç yoktu, "Spor" ise kasıtlı olarak
    ekipman/üyelik/ders ücretiyle sınırlı (gıda kapsamıyor, bu değişmedi).
    Kullanıcı **bağlam bazlı** bir kural istedi (Yemek↔Cafe'deki "mekan
    bazlı karar" desenine benzer): dışarıdayken/bir aktivite sırasında ya da
    sonrasında anlık tüketmek için alınan atıştırmalık/içecek → Yemek;
    markette toplu/stoklamak amacıyla alınan gıda → Ev (değişmedi). Bu kural
    `Config.js > KATEGORILER` (Ev'in yeni `kapsamaz`'ı, Yemek'in genişletilen
    `kapsar`/`kapsamaz`'ı) ve `Gemini.js > SYSTEM_INSTRUCTION_TEMPLATE`'e
    (KARIŞABİLEN KATEGORİLER'e yeni madde + iki yeni ÖRNEK satırı) işlendi.
12. **Taksitli harcama ayrıştırma** — kullanıcının açık isteği
    (2026-08-31). **UYGULANDI:** `Config.js > TOOLS`'a `taksitliHarcamaEkle`
    fonksiyonu eklendi (`tutar`, `tutarTipi` enum `["TOPLAM","TAKSIT_BASI"]`,
    `taksitSayisi`, `kategori`, `ilkTarih`, `firma`, `malzeme`, `aciklama`).

    **Tasarım kararı:** taksit matematiği (ay ekleme, tutar bölme, "k/N"
    numaralandırma) KASITLI olarak Gemini'ye değil KODA yaptırılıyor —
    Gemini sadece alanları TEK çağrıda çıkarır, N satırı yazma tamamen
    deterministik (`Expenses.js > taksitliHarcamaEkle`). Gerekçe: LLM'e çok
    adımlı aritmetik (N kez ay ekleme, doğru sıralama) yaptırmak hataya çok
    açık; kodda %100 doğru ve ucuz.

    **Kullanıcı kararları (yeniden tartışılmadan korunmalı):**
    - İlk taksidin referans günü = kullanıcının belirttiği satın alma günü
      (mevcut ay içinde geçmiş/gelecek bir gün belirtilse bile o gün aynen
      kullanılır) — `harcamaEkle`'nin `tarih` alanıyla AYNI ZAMAN BAĞLAMI
      çözümlemesi (`parseTarih_`), farklı bir kural yok.
    - Ay sonu çakışmasında (ör. 31 Ocak + 1 ay → Şubat'ta 31 yok) hedef ayın
      SON gününe çekilir — bkz. `Expenses.js > ayEkle_`
      (`new Date(yil, ay+1, 0)` tekniğiyle "ayın son günü" bulunur).
    - Toplam mı taksit başı mı tutar verildiği metinden net çıkarılamıyorsa
      ZORUNLU NETLİK KURALI'nın AYNISI uygulanır: fonksiyon çağrılmaz,
      kullanıcıya açıkça sorulur — asla varsayım yapılmaz.
    - Telegram'a dönen onay TEK bir mesajdır ama her taksidin tarihini tek
      tek listeler (kısa özet değil) — kullanıcı taksitli harcamayı sık
      yapmadığı için netlik tercih edildi.

    **Kod tekrarını önlemek için refactor:** `harcamaEkle`'nin satır-yazma
    mantığı (`findNextDataRow_` + `setValues` + `sortByDateDescending_`)
    ortak `Expenses.js > satirYaz_` yardımcısına çıkarıldı; tutar/kategori
    doğrulaması da `dogrulaTutar_`/`dogrulaKategori_` olarak ayrıştırılıp
    her iki fonksiyon arasında paylaşıldı.

    Node üzerinde mock Sheets ile doğrulandı: ay sonu çakışması (31 Ocak →
    28 Şubat → 31 Mart → 30 Nisan), TOPLAM/TAKSIT_BASI tutar hesaplaması,
    geçersiz `tutarTipi`/`taksitSayisi`/`kategori` reddi, ve `harcamaEkle`
    refactor sonrası regresyon kontrolü.

    **Kapsam dışı:** ilgili spreadsheet satırlarını geriye dönük bulup
    silme/güncelleme (`/iptal`, bkz. madde 3 — bu özellikle çakıştığı için
    askıya alındı); `sonHarcamalariGetir`/`sonHarcamalariTopla`'ya taksit
    bazlı özel gösterim eklenmedi (mevcut genel "son N satır" mantığı
    aynen kullanılıyor).
13. **Bot'un kendi gönderdiği (özellikle "❓ Netleştirilmesi gerekenler")
    mesajlarını otomatik temizleme** — kullanıcı isteği: eski/işi biten
    netleştirme mesajlarının sohbette birikmesini istemiyor. Telegram'ın
    `deleteMessage` metodu bunu teknik olarak destekliyor ama iki sert kısıtı
    var:
    - **48 saat sınırı**: Bot API üzerinden bir mesaj ancak gönderildikten
      sonraki 48 saat içinde silinebilir — daha eski mesajlar hiçbir kodla
      silinemez (Telegram platform kısıtı, aşılamaz). Yani "son 5 günü
      temizle" gibi bir istek literal olarak karşılanamaz; kapsam en fazla
      "son 48 saat" olabilir.
    - **Geçmişe dönük arama yok**: Telegram bot'lara "kendi gönderdiğim
      mesajları listele" diye bir API vermiyor; `sendTelegramMessage_`
      şu an gönderdiği mesajın `message_id`'sini hiç saklamıyor. Bu yüzden
      bu özellik ancak **ileriye dönük** çalışabilir: `sendTelegramMessage_`
      (Telegram.js) Telegram'ın `sendMessage` yanıtından dönen `message_id`'yi
      - gönderim zamanını + mesaj tipini (örn. "netlestirme" vs "harcama
        onayı") bir yere (Script Properties ya da gizli bir Sheets sekmesi)
        kaydetmeli; ardından bir `/temizle` komutu veya zamanlı bir tetikleyici
        bu kayıtları tarayıp 48 saatten yeni ve tipi "netlestirme" olanları
        `deleteMessage` ile silmeli. Şu ana kadar test sırasında gönderilmiş
        mesajlar için (geriye dönük, `message_id` kaydı olmadığı ve muhtemelen
        48 saati de geçmiş olduğu için) kod tarafından yapılacak bir şey yok —
        kullanıcı Telegram istemcisinde elle silebilir.

## Az-token doğrulama rehberi (başka bilgisayar / yeni agentic oturum için)

Bu proje için ağır bir Node mock-Apps-Script harness'ı geliştirme sırasında
scratchpad'te (repo dışında, kalıcı değil) yazıldı — başka bir bilgisayarda ya
da yeni bir oturumda o harness'a erişim YOK ve yeniden kurmak ciddi token
harcar. Kullanıcı elle/gözle doğrulama isterse aşağıdaki tablo, doğrudan Apps
Script editöründen (sıfır Node/mock maliyeti) hangi fonksiyonun nasıl
kontrol edileceğini özetler — bu satırın ötesine geçip yeniden büyük bir test
harness'ı kurmaya ÇALIŞILMAMALI, önce bu tablo denenmeli.

| Kontrol edilecek | Nasıl (editörden elle çalıştır / Logger'a bak) |
| --- | --- |
| Aşama gecikmeleri (`RETRY_BACKOFF_DAKIKA`) | `sonrakiGecikmeDakika_(3)` çalıştır → `RETRY_BACKOFF_DAKIKA[2]` (10) ile aynı değeri döner (dizi değişirse referans da değişir, sabit sayı değil) |
| Son aşama tespiti | `sonAsamaMi_(RETRY_BACKOFF_DAKIKA.length)` → `true`; bir eksiği → `false` |
| Hata sınıflandırması | `hataGeciciMi_({httpStatus:404})` → `false`; `hataGeciciMi_({})` → `true` |
| "Yüksek talep"/kota tespiti | `hataYuksekTalepMi_({httpBody:'{"error":{"status":"UNAVAILABLE"}}'})` → `true`; `hataYuksekTalepMi_({httpStatus:429})` → `true` |
| Temiz hata metni JSON içermiyor | `kullaniciyaGosterilecekHataMetni_({httpStatus:503, httpBody:'{"error":{"status":"UNAVAILABLE"}}'})` çalıştır → sonuçta `{`/`}` OLMAMALI |
| Süre ifadesi | `gecenSureyiIfadeEt_(9*60000)` → `"9 dakika"`; `gecenSureyiIfadeEt_(125*60000)` → `"2 saat"` |
| Alıntı escape | `telegramAlinti_("ic\`kart")` → içindeki backtick tek tırnağa döner, dışı backtick'li kalır |
| Kuyruğun canlı özeti | `yenidenDenemeKuyruguDurumu()` çalıştır, Logger'daki `bekleyen`/`pesEdilen`/`tamamlanan`/`kayitliTriggerSayisi` alanlarına bak |
| Escalation zinciri (uçtan uca, gerçek) | `CONFIG.geminiModel`'i geçici olarak geçersiz bir isimle değiştir, gerçek bir Telegram mesajı gönder; `telegram_queue`'da o satırın `durum`/`deneme_asamasi`/`sonraki_deneme_zamani` sütunlarının dakika/saatlerle ilerleyişini izle |
| FIFO temizlik | Sheet'e elle `RETRY_TEMIZLIK_ESIK_MS`'den eski bir tarih + `durum=TAMAMLANDI` satırı ekle, herhangi bir mesaj gönderip `kuyrugaEkle_`'yi tetikle, satırın silindiğini gör |
| `/pesedilenler`, `/pesdene`, `/komutlar` | Doğrudan Telegram'dan gönder, cevabı oku — listelenen mesaj metinlerinin backtick içinde göründüğünü gözle doğrula |
| `/sonmesajisil` | Bir test mesajı gönder, hemen ardından `/sonmesajisil` gönder; queue'da o satırın `durum=SILINDI` olduğunu VE (48 saat içindeyse) Telegram'daki mesajın silindiğini doğrula. `BEKLIYOR` bir mesajda denenirse `yenidenDenemeKuyruguDurumu()`'nda `kayitliTriggerSayisi`'nin de düştüğünü kontrol et |
| Sahipsiz trigger temizliği | Gemini'yi geçici olarak bozup bir mesajın `BEKLIYOR`'a düşmesini sağla (bir trigger kurulur), sonra o satırı Sheets'te ELLE sil; trigger ateşlenene kadar bekle (en kısa aşama ~10dk); `yenidenDenemeKuyruguDurumu()`'ndaki `kayitliTriggerSayisi`'nin 0'a düştüğünü ve Apps Script editörü → Triggers listesinde o trigger'ın artık GÖRÜNMEDİĞİNİ doğrula |
| Takılı BEKLIYOR | `yenidenDenemeKuyruguDurumu()` → `takili` alanı > 0 ise takılı satır var; `/pesedilenler` çalıştır → o satır PES_EDILDI olarak listelenmeli, `/pesdene` ile tekrar denenir |
| `/spor` yönlendirmesi | Telegram'dan tek satırda `/spor off` gönder → bot HİÇ cevap vermemeli, `telegram_queue`'da satır oluşmalı; `/komutlar` çıktısındaki `/spor` kısmına dokununca mesaj gönderilmemeli (kopyalanmalı); "sırt çantası aldım 800 tl" normal harcama olarak yazılmalı |

Kod satır numaralarına referans VERİLMEDİ (kod değiştikçe kayar) — yalnızca
fonksiyon adları, çünkü onlar kararlı.

## Spor modülü yalnızca komutlarla çalışır: hızlı komutlar + `/spornotu` (2026-10-12)

> Bu bölüm "Fitness mesajları `/spor` ile işaretlenir (2026-10-05)" bölümündeki
> elle yazılan `/spor off` / `/spor yarın göğüs` / `/spor dün sırt, ...` akışının
> YERİNİ ALDI — o bölüm tarihseldir. Elle yazılan `/spor <metin>` artık
> işlenmez (kullanıcı kararı: "spor komutlarını asla elle göndermeyeceğiz").

**Telegram kısıtı (kararın nedeni, yeniden tartışılmamalı):** tıklanabilir olan
yalnızca `/komut` kısmıdır (Latin harf/rakam/`_`, en çok 32 karakter), boşluktan
sonraki argüman linke dahil değildir → `/spor dün off` tek dokunuşla
gönderilemez. Düz bir komutu yazı alanına koyup bekletme özelliği de yok (sadece
inline-mode butonları yapar; bot başına inline mode + `@botadı` öneki gerektirir,
reddedildi). Çözüm: gün ve hedef komut ADINA gömülür.

**Komut dili (`Fitness/sporKomutlari.js`, regex YOK):**
- `/spor_<gun>_off` — `gun` = `bugun|dun|yarin`.
- `/spor_<gun>_<blok>` — `<blok>` = aktif programdaki bloğun ASCII slug'ı
  (`BLOK GÖĞÜS` → `gogus`, `BLOK ALT GRUP` → `alt_grup`; `blokSlug_`, karakter
  koduyla küçültme). Slug'lar komutu tutan bir tabloda saklanmaz: her işlemde aktif
  programın bloklarından yeniden üretilip karşılaştırılır (`blokKomutListesi_`).
  Çakışan / 32 karakteri aşan / boş / `off` ile çakışan bloklar komut ALMAZ (log).
  Ay değişince eski bildirimdeki blok komutu eşleşmez ve yok sayılır (kabul edilen kısıt).
- Eşleşme büyük/küçük harf DUYARLIDIR (`/i` ve `toLowerCase` bilerek yok).
- Her bildirimin (sabah, ikindi, akşam) sonuna `hizliKomutBlogu_("BUGUN"|"YARIN")`
  eklenir: üç günlük off + (sabah/ikindi: bugünün, akşam: yarının) blok değiştirme
  komutları + `/spornotu`. HTML'de `<code>` içine ALINMAZ (code span tıklanamaz).
  Program okunamazsa yalnız off komutları gösterilir. Hata bildirimine eklenmez.
  Off/blok komutuna dokununca bot SESSİZ kalır (kullanıcı kararı).
- Silinen elle-yazma mantığı: `gunOnekiTespitEt_`, `blokAnahtariniMetindenBul_`
  (kelime puanlama), `BLOK_KELIME_ESANLAMLILAR`, `mesajdanEkNotCikar_`,
  `toLocaleLowerCase`, `/spor <metin>` regex'leri.

**`/spornotu` (serbest not, iki biçim):**
- `/spornotu açıklama` tek mesajda; ya da çıplak `/spornotu` → bot hemen "bir sonraki
  mesajın spor notu olarak kaydedilecek, iptal: /sporiptal" der ve **bekleme
  moduna** girer (`gider-isleyici/SporNot.js`). Beklemedeyken gelen düz mesaj
  (komut aranmadan) kuyruğa `/spornotu <metin>` olarak yazılır (ham metin değil),
  bekleme biter, kısa onay gider. `/sporiptal` beklemeyi iptal eder. Bekleme
  sırasında gelen başka `/komut` normal işlenir ve beklemeyi bozmaz.
- Bekleme durumu gider-isleyici'dedir (anlık cevap verebilen tek taraf; Fitness
  günde 3 kez çalışır): Script Property `SPOR_NOT_BEKLEME` = `{baslangicMs, chatId}`.
  **10 dk** sonra düşer ve bot "⏱️ süre doldu, normal moda dönüldü" bildirir.
- **Trigger güvenliği (kritik, gevşetilmemeli):** süre dolma bildirimi tek seferlik
  `after(10dk)` trigger'ı ile (`sporNotBeklemeSuresiDoldu`); periyodik trigger yok.
  Sızıntı önlemleri: trigger id SAKLANMAZ, temizlik handler adına göre TÜM
  trigger'ları siler (en fazla 1 canlı, sahipsiz kalamaz); handler ilk iş kendini
  siler (`e.triggerUid`); trigger kurulamazsa bekleme yine başlar ve bildirim
  sonraki mesajda tembel yoldan gelir; süre kontrolü HER ZAMAN zaman damgasıyla;
  "süresi doldu mu → temizle" kilit altında atomik (`sporNotBeklemeSuresiniDoldur_`),
  trigger ve tembel yol yarışsa da bildirim bir kez. Retry sisteminin
  sahipsiz-trigger taraması yalnız `RETRY_HANDLER_FN_ADI`'ye baktığı için bu
  trigger'a dokunmaz. Sıra önemli: not yakalanınca ÖNCE kuyruğa yaz, SONRA bekleme
  temizle (yazım hata verirse bekleme korunur, not kaybolmaz).
- **Fitness tarafı:** `sporNotunuIsle_` yeni bir Gemini sorgusuyla
  (`sporNotuGunuAiIleBul_`) YALNIZCA notun gününü (`dun|bugun|yarin`, mesaj tarihine
  göre) bulur; AI'ın metni kullanılmaz, kullanıcının metni olduğu gibi yazılır.
  AI hata verir/geçersiz dönerse not mesaj gününe (`bugun`) bağlanır (log'lanır).
  Hedef gün MUTLAK tarihe çevrilir (mesaj tarihi + ofset; `stale` kuralı notlara
  uygulanmaz): bugün (gün kapanmadıysa) → `GUN_SPORCU_NOTU`; bugün ama gün
  kapanmışsa (`FINALIZE_EDILEN_TARIH`, 22:00 sonrası) → spor_gecmis not hücresi
  (aksi halde not ertesi günün kararına sızardı); yarın → `YARIN_SPORCU_NOTU(_TARIHI)`;
  geçmiş → spor_gecmis (`gecmisNotunuGuncelle_`: yalnız not hücresi, durum/blok
  ezilmez); yarından ilerisi → loglanıp atlanır. Aynı güne ikinci not `" | "` ile eklenir.
  Not tüketicileri (AI prompt'u, `finalizeGunSonu_`, `yarinNotunuGununeTasiyaCalis_`)
  DEĞİŞMEDİ. Editörden yan etkisiz test: `sporNotuAiTest_("dün dizim ağrıdı")`.

**gider-isleyici tarafı:** `Telegram.js > sporMesajiMi_` = `startsWith("/spor")`
(regex yok; hangi komutun geçerli olduğuna Fitness karar verir). `sporMesajiBosMu_` =
tam `/spor` (kullanım metni, `SPOR_KULLANIM_METNI`). `sporNotuKomutuTuru_` →
`bos|icerikli|iptal`. `Main.js > doPost`: bekleme kontrolü `kuyrugaEkle_`'den ÖNCE;
çıplak `/spor`, `/spornotu`, `/sporiptal` ve not yakalama dışındaki tüm `/spor...`
mesajları sessiz. `Main.js > kurulumKomutlar()` (editörden bir kez çalıştırılır):
`setMyCommands` ile "/" menüsünü kaydeder (spor, spornotu, sporiptal dahil).

**Bilinen kısıtlar:**
- Gün, komutun GÖNDERİLDİĞİ tarihe göre çözülür; off/blok komutlarına bildirimden
  2+ gün sonra dokunulursa "stale" sayılıp yok sayılır (notlar hariç).
- `/sonmesajisil` bir spor satırını Fitness okumadan iptal etmez (Fitness `durum`
  kolonuna bakmıyor; bu kısıt tüm `/spor` satırları için geçerliydi).
- Sabah kararı verildikten sonra gelen "bugün" notu o günün AI kararını etkilemez
  (yalnız geçmişe yazılır).
- Beklemede kullanıcı yanlışlıkla bir harcama yazarsa not olarak kaydolur
  (10 dk penceresi ve açık bilgilendirme ile sınırlı).

**Doğrulama:** `node --check` tüm dosyalarda geçti. Scratchpad'te (commit
edilmeyen) mock-Apps-Script harness'ları: Fitness 71/71 PASS (slug tablosu,
komut→çözümleme round-trip, çakışma/uzunluk atlama, bildirim bloğu sabah/akşam,
`tekMesajiIsle_` off/blok/dün/devir/stale, not hedef-gün tablosu, kuyruk
`startsWith` filtresi, silinen fonksiyonlara referans yok), gider-isleyici 56/56 PASS
(çıplak `/spornotu` akışı, spam'de tek trigger, `/sporiptal`, tek mesajda not,
trigger handler + tembel yol çift bildirim yok, erken/geç trigger, trigger
kurulamama, kuyruk hatasında bekleme korunur, handler Telegram hatasında trigger
sızmaz, sahipsiz trigger süpürme + retry trigger'ına dokunmama). **Gerçek Telegram
ve gerçek Gemini testi YAPILMADI.**

**Deploy (kullanıcı yapar):** Fitness `clasp push` (yalnız @HEAD; yeni dosya
`sporKomutlari.js` dahil). gider-isleyici `clasp push` + AYNI deployment ID'ye
`clasp deploy -i <id>`; ardından editörden `kurulumKomutlar()` bir kez. Sıra
önemsiz (satır kuyruğa her halükârda yazılıyor). Gerçek test: bildirim sonunda
komutlar tıklanabilir görünmeli, dokununca bot sessiz kalmalı, kuyrukta satır
oluşmalı, sonraki Fitness çalışmasında işlenmeli; `sporNotuAiTest_("dün dizim
ağrıdı")` → `dun`; çıplak `/spornotu` → bilgilendirme, 10 dk sonra "süre doldu"
bildirimi ve Triggers listesinde `sporNotBeklemeSuresiDoldu` kalmaması; `/spor` →
yeni kullanım metni.

## Retry hatası kök sebebi + ajan teşhis fonksiyonları (2026-10-12)

**Belirti:** LLM yoğunken mesaj BEKLIYOR'a düşüyor, 10 dk sonra işlenmiyor, satır
BEKLIYOR kalıyor ve ~1 gün sonra (bir sonraki mesajda, takılı-satır bakımıyla)
PES_EDILDI oluyor ("Otomatik tekrar deneme zamanında tetiklenmedi."). 2026-10-05'te
aynı belirti "olası sweep yarışı" diye yorumlanmıştı; asıl sebep deterministik çıktı.

**Kök sebep (K1, mock testle doğrulandı):** `retry/RetryCore.js >
yenidenDenemeKuyruguEkle_` yeni trigger'ı kurup kilit alınca `bakimYap_`
çalıştırıyordu; bakımın `sahipsizTetikleyicileriTemizle_` adımı, henüz hiçbir
BEKLIYOR satır o trigger'ı göstermediği için YENİ trigger'ı "sahipsiz" sayıp
siliyordu → satır BEKLIYOR + ölü `trigger_id` ile yazılıyordu. Tek execution'da,
yarış olmadan, her ilk denemede oluyordu. Sweep 2026-09-29'da eklenmişti; o
tarihten beri ilk-aşama retry fiilen çalışmıyordu. Test deseni: olay sırası
`trigger kuruldu → sahipsiz-trigger-temizlendi → trigger silindi`.

**Düzeltme:** `yenidenDenemeKuyruguEkle_` içindeki `bakimYap_` çağrısı kaldırıldı
(zaten aynı doPost'ta `kuyrugaEkle_ > bakimYapKilitli_` trigger'dan ÖNCE çalışıyor).
**DERS (gevşetilmemeli): bir trigger kurulduktan sonra, satıra yazılmadan önce
sahipsiz-trigger taraması (ya da onu çağıran `bakimYap_`) çalıştırılmamalı.**
İkinci küçük düzeltme: `takiliBekleyenleriPesEt_` artık `ISLENIYOR` + 15 dk'dan eski
`son_deneme_zamani` satırlarını da PES_EDILDI'ye düşürür ("yarıda kaldı") — eskiden
ISLENIYOR'da kalan satır sonsuza dek görünmezdi.

**Bilinçli yapılmayanlar (tek kullanıcılı kişisel bot, kullanıcı kararı —
karmaşıklık artmasın):** handler'da LLM sonrası yazımlar için kilitli
"update_id ile satırı yeniden bul" (FIFO `deleteRows` sırasında eski `satirNo` ile
yanlış satıra yazma riski mock testle görüldü, saniyelik pencere), handler'da trigger
kurma-yazma arası kilit (sweep yarışı), kilit alınamayınca yedek trigger, otomatik
yeniden kurma sayacı, Telegram gönderim hatasında mükerrer harcama önlemi
(`mesajiIsleVeYanitla_` başarılı + `sendTelegramMessage_` hata → aşama ertelenir →
aynı harcama tekrar yazılır). Tekrarlanırsa ayrı ele alınır.

### Ajan teşhis fonksiyonları (`Teshis.js`) — SALT-OKUNUR

Ajan, sorun tespiti için aşağıdaki fonksiyonları `clasp run-function <ad> [-p
'[args]']` ile çalıştırabilir (ya da kullanıcı Apps Script editöründen çalıştırıp
çıktıyı yapıştırır). Hepsi JSON nesnesi döner ve `console.log` ile de basar
(Logger kullanılmaz — kullanıcı kararı).

| Fonksiyon | Ne verir |
| --- | --- |
| `teshisRapor()` | Ana rapor: kuyruk durum sayacı + son 10 mesaj, trigger listesi, tutarlılık bulguları, spor-not bekleme, ayarların "tanımlı mı" bayrakları |
| `teshisMesajlar(n)` | Kuyruğun son n (varsayılan 30, en çok 100) satırı; metin ≤100 karakter |
| `teshisRetry()` | durumu dolu tüm retry satırları (aşama, vade, hata, trigger_id) + durum sayacı |
| `teshisTriggerlar()` | Projedeki tüm trigger'lar (handler, uid, tip, kaynak) |
| `teshisTutarlilik()` | Çapraz kontroller (aşağıdaki bulgu kodları) |
| `teshisWebhook()` | Telegram `getWebhookInfo` (GET): url'nin yalnız son 8 karakteri, bekleyen update, son hata, `WEBAPP_URL` ile eşleşme |
| `teshisHarcamalar(n)` | Harcama tablosunun son n satırı (D:I) + muhtemel mükerrer adayları |

**Bulgu kodları (`teshisTutarlilik`):** T-01 BEKLIYOR satırın trigger'ı yok/silinmiş
(ölü trigger — yukarıdaki K1 belirtisi) · T-02 hiçbir BEKLIYOR satırın göstermediği
retry trigger'ı (sahipsiz) · T-03 vadesi 15 dk+ geçmiş BEKLIYOR (takılı) · T-04 15 dk+
ISLENIYOR · T-05 PES_EDILDI adedi/yaşı · T-06 aynı update_id birden çok satırda ·
T-07 spor-notu bekleme/trigger tutarsızlığı (süresi dolmuş kayıt, >1 trigger, kayıt
yokken trigger) · T-08 toplam trigger ≥15 (kota ≈20) · T-09 kuyruk kolon sayısı ≠
beklenen · T-10 (bilgi) SON_UPDATE_ID ↔ kuyruktaki en büyük update_id · T-11 (bilgi)
BEKLIYOR sayısı ≠ retry trigger sayısı. Seviyeler: HATA / UYARI / BILGI.

**Salt-okunur güvence (silme/yazma ASLA):**
- `Teshis.js` yalnızca okuma API'leri kullanır (sheet'e `getSheetByName` ile erişir —
  `getOrCreateQueueSheet_` sekmeyi oluşturup genişletebildiği için KULLANILMAZ —
  `getValues`, `getProperty`, `getProjectTriggers`, Telegram GET). Yazma/silme/ekleme,
  mesaj gönderme, kilit alma, POST yok. Çıktıya sır yazılmaz (token/API anahtarı/
  Script Property değerleri yok, yalnız "tanımlı mı").
- Kontrol: scratchpad'te (commit edilmeyen) mock harness `Teshis.js` kaynağında
  yasak jetonları (setValue, appendRow, delete*, setProperty, newTrigger,
  deleteTrigger, sendMessage, LockService, Logger, "post" …) tarar ve her `teshis*`
  fonksiyonunu yazma-casuslu ortamda çalıştırıp SIFIR yazma doğrular (64 kontrol
  PASS). `Teshis.js` değişirse bu kontrol yeniden yapılmalı.
- **AJAN KURALI:** `clasp run-function` YALNIZCA adı `teshis` ile başlayan
  fonksiyonlar için kullanılır. Başka hiçbir fonksiyon uzaktan çalıştırılmaz
  (harcamaEkle, sonHarcamalari*, kurulumWebhook/webhookSil, kurulumKomutlar, doPost,
  retry handler/komut backend'leri, LLM test fonksiyonları; Fitness'te de
  `yeniTelegramMesajlariniGetir_` gibi imleç değiştirenler dahil) — veri silme/
  yazma kabul edilemez. Bu, "clasp yalnızca açık istekle" kuralına tanınan TEK
  istisnadır; push/deploy/login yine yalnızca açık istekle. (`_` ile biten iç
  fonksiyonlar API'den zaten çalıştırılamıyor: "Unable to run script function".)

**`clasp run-function` durumu:** 2026-10-12'de `webhookDurumu` vb. public fonksiyonlar
`We're sorry, a server error occurred while reading from storage. Error code
NOT_FOUND` verdi (≈ `StorageExecutableService.GetExecutable NOT_FOUND`: script'in
API'den çalıştırılabilir "executable"ı yok); `clasp list-apis` projede GCP kimliği
olmadığını söyledi. Bunun için `appsscript.json`'a `"executionApi": {"access":
"MYSELF"}` eklendi (additive, Web App'i etkilemez). **`oauthScopes` EKLENMEZ** — açık
kapsam listesi otomatik algılamayı kapatıp canlı Web App'i bozabilir. Bu değişiklik
ve `Teshis.js` canlıda ancak `clasp push` sonrası görünür (`run-function` en son
kaydedilmiş HEAD'i çalıştırır). **İlk deneme (push sonrası):** `clasp run-function
teshisTriggerlar`. Hâlâ NOT_FOUND ise sırayla kullanıcıyla konuşulacak seçenekler:
(1) ayrı bir API-executable dağıtımı (Web App dağıtımına dokunmaz), (2) projeye
standart GCP bağlamak (ayrıca `clasp tail-logs` ile bugün göremediğimiz Cloud log'ları
açar). Ajan bunları kendi başına yapmaz. Son çare: kullanıcı editörden çalıştırıp
çıktıyı yapıştırır.

## Kategorizasyon v2 uygulandı — YALNIZCA YEREL KOD (2026-12-08); kurulum + deploy BEKLİYOR

Kullanıcı "planı uygula" dedi (`PLAN_KATEGORIZASYON_ENTEGRASYONU.md`); plan o dosyada,
kararlar orada (S1–S21). **Commit/push/clasp/deploy YAPILMADI**, Sheets'te ve canlı
sistemde hiçbir değişiklik yok. Bu bölüm planın yerine geçmez, yalnızca uygulamada
**plandan sapılan/yeni bulunan** noktaları ve sıradaki adımları yazar.

**Yeni/değişen dosyalar:** `Kategoriler.js` (`kategoriKatalogu_`: `Kategoriler` sekmesi,
aynı execution'da önbellekli), `Firmalar.js` (Script Properties `FIRMA_LISTESI`, 14 gün
tembel yenileme, `firmaAdaylari_` ≤5 aday, asla hata fırlatmaz), `Kurulum.js`
(`kurulumKategorizasyonKuru/Uygula/TakvimUzat/DogrulamalariYenile`, `KATEGORI_TOHUM`),
`Config.js` (`KATEGORILER` ve `TOOLS` sabitleri KALDIRILDI → `llmToolsOlustur_(katalog)`,
`ANA_SAYFA_ADI`, `OLAYLAR`, `SHEET_LAYOUT.NUM_COLS=8`, `CONFIG.sheetName` kalktı),
`Expenses.js` (sabit ana sekme adı, kategori `===` doğrulaması ve `harfBuyukYap_` artık
kategori/firmaya UYGULANMAZ, `dogrulaOlay_`, J/K yazımı, onay metni ve `/son`'a Olay),
`LLM.js` (yeni şablon, `buildSystemInstruction_(mesajZamani, userText)` — imza değişti,
`FUNCTION_MAP`'e `event`/`major_purchase`, 413 + "Request too large" kalıcı sınıflaması:
`hataIstekCokBuyukMu_`), `LLMGroq.js`/`LLMTest.js` (yeni imza + 10 yeni `llmTest_*`),
`Teshis.js` (`teshisKategorizasyon()`, `teshisHarcamalar` 8 kolon), `README.md`.

**Plandan sapmalar / bilinçli yorumlar (yeniden tartışılmadan korunmalı, gerekçeli):**
- **Prompt'tan `Örnekler` sütunu ÇIKARILDI** (planın token kapısı kısaltma sırası #1; sütun
  sekmede duruyor, `buildKategoriTanimlariBlok_` içindeki not geri ekleme yerini gösterir).
  Ayrıca 3 örnek çıkarıldı (mavi, cups clouds, düğün takısı), uyuşmazlık kuralları sıkıştırıldı
  (komşu yapraklar her yaprağın Hariç'iyle ayrılıyor).
- **TOKEN SINIRI: tek sınır Groq'un 8K'sıdır (kullanıcı kararı, 2026-12-08).** Plandaki "giriş ≤ ~5,5k"
  hedefi bir YAPAY ZEKÂ ÖNERİSİYDİ, resmi bir sınır değil; KALDIRILDI, canlıya geçişi engellemez.
  Eski ölçüm: prompt+araçlar 4,4k token; yeni **gerçek ölçüm (llmTest, 2026-12-08): girdi 7451–7460**,
  çıktı 136–302. İstek başına ≈7,7k → dakikada 8000 TPM sınırının neredeyse tamamı: art arda iki istek
  (<~60 sn) 429 alır. Kullanıcı bunu kabul etti ("istekler tekil çalışıyor"); 429 Katman 2'ye düşer
  (artık ilk tekrar 2 dk sonra, bkz. aşağı). Kalan risk: uzun/çok kalemli mesaj tek başına 8000'i
  aşarsa 413 → kalıcı hata → PES_EDILDI (`/pesdene` ile, prompt kısaltıldıktan sonra tekrar denenir).
  Sonradan kısaltmak gerekirse sıra: (a) Kısa Tanım'ı prompt'tan çıkar (~300 token), (b) örnek sayısını
  azalt, (c) `Kategoriler` sekmesindeki Dahil/Hariç metinlerini kısalt (deploy gerekmez).
- **llmTest sonuçları (gpt-oss-20b, 2026-12-08, 6/6 doğru):** teknosadan telefon → Elektronik,
  merchant "Teknosa" (aday firma çalıştı), 07.12, büyük alım=true; "markette 200, otobüse 15" → tek
  `add_expenses`'te 2 kalem (Market, Ulaşım); düğün salon kaporası → Tören ve Organizasyon + Evlilik;
  motor 6 taksit toplam 240000 → taksitli, TOTAL, Araç, büyük alım; "lif satan teyzeye 1000 tl" → çağrı
  yok, "Sadaka ve Bağış mı Destek mi?" diye sordu; hosting → Dijital. Not: telefon "büyük alım" sayıldı
  (model "dayanıklı varlık" dedi) — istenmiyorsa prompt'taki varlık listesinden çıkarılmalı; `item` market/
  otobüs/hosting'de boş geldi (isteğe bağlı alan, hata değil).
- Analiz: `Dönemler`/`Takvim` aramaları planın dediği `XLOOKUP(...,-1)` ile, tarih `INT()` ile
  (ana tablodaki Tarih 12:00 saatli yazılıyor; gün sınırı karşılaştırması bozulmasın). XLOOKUP'ın
  `ARRAYFORMULA` içinde dizi anahtarla çalışması gerçek Sheets'te DOĞRULANMADI (plan V5 ailesi).
- Analiz formülü hücresi doluysa ve beklenenden farklıysa kurulum DURMAZ, ezmez, `FARK` raporlar
  (planda HATA idi; Sheets'in formülü yeniden biçimlendirmesi yüzünden ikinci çalıştırmada yanlış
  durma riski vardı). Analiz sekmesi ana sekmeyle aynı satır sayısına büyütülür (FILTER taşması).
- Kurulum ön kontrolü başlıkları (`TARİH, TUTAR, FİRMA, TÜR, MALZEME, AÇIKLAMA`) `toLocaleUpperCase("tr")`
  ile karşılaştırır ve düzeni tespit eder (A1:F1 = YENİ, D2:I2 = ESKİ; ikisi de değilse durur).
  Kurulum öncesi/sonrası 6 veri sütununun özeti JSON olarak karşılaştırılır (düzenden bağımsız).
- `KURULUM_SAYFALAR` const değil fonksiyon (`kurulumSayfalar_()`): Apps Script dosya yükleme sırasına
  bağımlılık olmasın (proje kuralı).

**Doğrulama:** `node --check` tüm dosyalarda geçti. Scratchpad'te (commit edilmeyen) mock-Apps-Script
harness'ı **115/116 PASS** (tek başarısız: `Teshis.js` yorumundaki "Logger" kelimesi — kod değil, önceden
vardı): kuru çalıştırmada SIFIR yazma; uygulama + ikinci çalıştırmanın tamamen ATLA olması; sekmelerin
sona eklenmesi; 29 yaprak (3 çok kelimeli ad dahil) kabul, grup/eski adlar red; Takvim çakışmasız
(Ramazan 1445 = 2024-03-11..04-09, Ramazan Bayramı 04-10..12, Kurban 06-15..19; Node ICU ile — Apps
Script V8'de Intl umalqura desteği DOĞRULANMADI, öz-denetim desteklenmiyorsa üretimi durdurur);
8 kolon yazımı, her taksitte Olay/Büyük Alım; şema; FUNCTION_MAP; prompt (yer tutucu kalmadı, zaman en
sonda); `firmaAdaylari_` tablosu, 14 gün eşiği, hata→eski liste; hata sınıflaması; `teshisKategorizasyon`
sıfır yazma. **Gerçek Sheets/Groq/Telegram testi YAPILMADI.**

**Kullanıcı adımları (sıra önemli; A1 taşıması için aşağıdaki "Ana tablo A1 düzeni" bölümüne de bakın — kurulumdan sonra HEMEN deploy):** (1) elle yedek (sekme kopyaları + adlandırılmış sürüm);
(2) editörden `kurulumKategorizasyonKuru()` → çıktıyı oku; (3) `kurulumKategorizasyonUygula()` — bu
adımı **kod deploy'undan ÖNCE** yapın: yeni kod `Kategoriler` sekmesi yokken her mesajda hata verir
(geçici sayılıp retry'a girer, kaybolmaz ama gecikir); eski kod yeni sekme/kolonları yok sayar, kurulum
güvenlidir; (4) `llmTest()` ile token ölç (kapı), `llmTest_*` senaryoları, `teshisKategorizasyon()`;
(5) ancak sonra açık talimatla `clasp push` + `deploy.ps1`. `TEST_MODE` AÇILMAMALI. Deploy
yapılmadığı için `deploy.ps1` içindeki `$DEPLOY_ACIKLAMASI`/`$SON_DEPLOY_ZAMANI` DEĞİŞTİRİLMEDİ.
Kurulum sonrası kullanıcının eski veriyi paralelde uyarlaması (Plan 8.2) ve ilk gerçek mesajla
doğrulamanın script yazımını engellemediği (V1) kontrol edilmeli.

### Ana tablo A1 düzeni, görünüm, Kandiller (2026-12-08, kullanıcı isteği)

- **Ana tablo A1'e taşındı (kod + kurulum adımı `tasima`).** Eski: başlık D2:I2, veri D3, J/K yeni sütunlar.
  Yeni: **başlık A1:H1, veri A2'den; A=TARİH, B=TUTAR, C=FİRMA, D=TÜR, E=MALZEME, F=AÇIKLAMA, G=Olay,
  H=Büyük Alım** (`SHEET_LAYOUT` = {2, 1, 8}; başka kod değişmedi, hepsi sabite bağlı). Bu başlığın
  yukarıdaki bölümlerde geçen "D:I", "D3", "J/K", "J2:K2" ifadeleri TARİHSELDİR. `kurulumAnaTabloTasi_`
  1. satırı ve A:C'yi SİLER (içerik varsa kurulum durur; formül içeren hücre de "dolu" sayılır), Sheets
  diğer sekmelerdeki başvuruları kendisi kaydırır. Analiz FILTER'ı `A2:H`, doğrulamalar D2:D / G2:G / H2:H.
  **UYARI:** taşıma sonrası eski bot kodu yanlış sütuna yazar → kurulumdan hemen sonra deploy, arada mesaj yok.
  Yarıda kalırsa (satır silindi, sütunlar silinmedi) `ss.copy()` yedeğinden dönülür.
- **Görünüm:** başlıklar `#7030a0` zemin + beyaz kalın yazı, ana sekme + kurulum sekmelerinin tümünde
  yazı tipi Nunito (`kurulumGorunum_`, `kurulumGorunumuYenile()`); `telegram_queue` dokunulmaz.
- **Yerel ayar (TR) — kullanıcı kararı (2026-12-08):** Analiz formülleri kaynakta İngilizce fonksiyon adları +
  ";" ayırıcıyla yazılıdır. `kurulumFormulYaz_` önce bunu yazar; hücre `#ERROR!`/`#HATA!` verirse "," ile
  yeniden dener ve log'a "FARK" yazar (ikisi de olmazsa kurulum durur). İlk denemede "," yazmak
  (Apps Script belgesindeki varsayım) kullanıcı tarafından reddedildi; hangisinin gerçekten geçerli olduğu
  gerçek tabloda DOĞRULANMADI, yedek yol bu yüzden var. Tarih biçimi `dd.mm.yyyy` (`KURULUM_TARIH_BICIMI`).
- **Kandiller (yeni `Kandiller` sekmesi: Kandil, Hicri Yıl, Tarih, Elle Düzeltme):** Regaip (Receb'in ilk
  Cuma gecesi = Perşembe akşamı), Miraç (26 Receb), Berat (14 Şaban), Kadir (26 Ramazan), Mevlid (11
  Rebiülevvel); Tarih = gecenin BAŞLADIĞI akşamın günü (kaynakların listelediği gün). Takvim'den AYRI
  sekme çünkü Kadir Gecesi Ramazan'ın içinde (Takvim aralıkları çakışmaz varsayımıyla çalışır); Analiz'e
  `L=Kandil` sütunu eklendi (tam gün eşleşmesi, `XLOOKUP(INT(tarih), Kandiller!C:C, Kandiller!A:A)`; Yıl→M,
  Reel→N, Gram Altın→O, Uyarı→P). Üretim Umm al-Qura (`Intl`) ile, 2017–2100.
  **Doğrulama:** iddef.org 2027 listesi + 2026 Regaip ile 6/6 birebir (`KANDIL_DOGRULANMIS` sabiti; saparsa
  üretim durur); ek olarak 2025–2026 değerleri Diyanet takvimiyle hafızadan uyumlu ama kaynaktan teyit EDİLMEDİ.
  **diyanet.gov.tr/dini-gun-geceler çapraz kontrolü YAPILAMADI:** sayfa tarihleri JavaScript ile yüklüyor,
  indirilen HTML'de tarih yok. Diyanet takvimi Umm al-Qura'dan ±1 gün sapabilir; `Elle Düzeltme` sütunu ve
  Tarih hücresi elle düzeltilebilir (kurulum var olan satırı ezmez).
- **Doğrulama:** `node --check` geçti; mock harness 141/142 PASS (tek başarısız eski "Logger" yorumu):
  taşıma (veri aynen, A:C/1. satır doluyken durma, kuru çalıştırmada sıfır yazma, ikinci çalıştırmada tekrar
  taşımama), başlık #7030a0 + Nunito (telegram_queue hariç), Analiz 16 başlık/formüllerde ";" yok, 11 kandil
  tarihi (2025–2027), Regaip hep Perşembe, kandil günleri benzersiz. **Gerçek Sheets'te denenmedi**
  (deleteRow/deleteColumns, Nunito'nun listede olması, Analiz formülleri).

### Retry dizisi 10 aşamaya çıktı (2026-12-08, kullanıcı kararı)

`RETRY_BACKOFF_DAKIKA = [2, 4, 10, 20, 40, 60, 60, 120, 120, 240]` (dakika, **10 aşama**, toplam ≈11 sa 16 dk).
Başına 2 ve 4 dakika eklendi: Groq'un dakikalık 8000 TPM sınırına takılan (429) istekler ilk 2–4 dakikada
çözülsün. Bu başlığın üstündeki bölümlerde geçen "8 aşama", "10-20-40 dk ile başlar", "ilk tekrar 10 dk"
ifadeleri TARİHSELDİR. Son aşama (10.) da başarısızsa PES_EDILDI (değişmedi). `RETRY_VADE_TOLERANSI_MS`
(90 sn) korundu: 2 dk'lık aşamada satır en fazla 90 sn erken işlenebilir, zararsız. `gecenSureyiIfadeEt_`
dakikaları zaten dinamik ifade eder. Eşzamanlı trigger sayısı artmaz (mesaj başına 1). Doğrulama:
`sonrakiGecikmeDakika_(1)=2`, `sonAsamaMi_(10)=true`, `sonAsamaMi_(9)=false` (Node'da izole kontrol).
**Deploy hazırlığı (2026-12-08):** kullanıcı "deploy aşamalarına geçebiliriz" dedi; `deploy.ps1` içinde `$DEPLOY_ACIKLAMASI` (162 karakter) ve `$SON_DEPLOY_ZAMANI` (2026-12-08 13:27) güncellendi. Betik `Read-Host` ile "onay" beklediği için ajan çalıştıramaz; kullanıcı `powershell -File .\deploy.ps1` ile kendisi çalıştırır. Kurulum (`kurulumKategorizasyonUygula`) bu tarihten ÖNCE çalıştırıldı; canlı bot deploy edilene kadar yeni tablo düzeniyle uyumsuzdu. Commit + GitHub push 2026-12-08'de kullanıcının açık isteğiyle yapıldı (dal `kategorizasyon-v2-plan`; `main`'e birleştirme/PR yapılmadı).

**Prompt/Kategoriler metin ayarı (2026-12-08):** "Kuzen ziyaretinde tatlı aldım 500tl" Market yazılıyordu; `Kategoriler` sekmesinde Hediye'nin Dahil'ine (ziyarete/ikram için götürülen tatlı/çiçek) ve Market'in Hariç'ine ekleme yapıldı (yalnız sekme, kodda yok) → artık Hediye yazıyor (kullanıcı doğruladı). Karşı yön ("markette tatlı aldım" → Market) henüz denenmedi.

## Sonraki oturum için açık sorular

- **⏰ HATIRLATMA (kullanıcı isteği, 2026-12-08) — yeni oturum açılınca ilk iş kullanıcıya hatırlat:** kullanıcı `GİDER VERİTABANI` sekmesindeki ESKİ kayıtların TÜR (kategori) değerlerini yeni 29 yaprak kategoriye elle geçirecek (Plan 8.2, "eski veriyi paralelde kendisi uyarlıyor"). Bu işlem bitmeden: eski adlı kayıtlar Analiz'de "⚠ Bilinmeyen" grup görür ve `Firmalar.js` firma→kategori ipucu (son 800 satır) eski adları taşıyabilir. Bittiğinde: `firmaListesiniYenile()` çalıştır (ipuçları güncellensin), Analiz'de "⚠ Bilinmeyen" kalmadığını kontrol et, `Endeks` (TÜFE, gram altın) ve `Dönemler`'in doldurulduğunu sor, bu notu sil.

- **Kategorizasyon v2 (2026-11-29): KOD YEREL OLARAK UYGULANDI (2026-12-08), kurulum/deploy bekliyor — bkz. yukarıdaki "Kategorizasyon v2 uygulandı" bölümü; aşağıdaki "kod değişikliği YOK" ifadeleri plan aşamasına ait tarihsel notlardır.** Ön plan
  `KATEGORIZASYON_MIMARISI_PLANLAMA.md` (2026-12-08'de silindi, git `15cdf4a`'da; artık yalnız aşağıdaki uygulama planı geçerli) (29 yaprak / 10 grup, Olay-Büyük Alım alanları, 4 destek sekmesi +
  Analiz; ön plandaki Kişi alanı/Kişiler sekmesi 2026-12-08'de çıkarıldı), uygulama planı `PLAN_KATEGORIZASYON_ENTEGRASYONU.md`. Kullanıcı kararları planın 10. bölümüne işlendi
  (özet: Kategoriler sekmesi çalışma anında tek kaynak; ana sekme adı "GİDER VERİTABANI" koda sabit; yeni kolonlar
  J=Olay, K=Büyük Alım; Büyük Alım'da SAYISAL EŞİK YOK, LLM varlık türü listesine göre işaretler; eski/yeni
  kayıt ayrımı ve pasif kategori satırı YOK, kullanıcı eski veriyi paralelde kendisi uyarlıyor; token optimizasyonu
  şimdilik yok, öncelik doğru çıktı). Plan main `7153609` ("prompt iyileştirme": döviz kuralı, açık alan
  yönergeleri, yeni örnekler) ile karşılaştırılıp güncellendi; bu prompt bölümleri v2'de korunur. S20 kararı (2026-12-08, önceki
  karar geri alındı): Kişi alanı/tablosu/`person` parametresi YOK; alıcı `7153609`'daki kuralla `note`'a yazılmaya
  devam eder, kişi bazlı analiz gerekirse `note` metninden sonradan çıkarılır (gerekirse serbest metin Kişi kolonu L olarak eklenir).
  **Firma tanıma tartışması KAPANDI (2026-12-07, plan Bölüm 11'e işlendi; önceki ⛔ engel kalktı):** son 800 satırdan (`F3:G802`) benzersiz
  firma + en sık kategori ipucu (`Koton (Giyim)`), Script Properties `FIRMA_LISTESI`'nde tarihli önbellek (normal istek
  yalnız Properties okur; 14 günden eskiyse tembel yenileme, periyodik trigger yok, elle `firmaListesiniYenile()`),
  her istekte KOD mesaja göre en olası ≤5 firma adayını (kelime-önek eşleşmesi, regex yok) seçip yalnız onları prompt'a ekler (tüm liste gönderilmez), firma için `harfBuyukYap_` KALKAR, takma ad/"firma algılanmadı" uyarısı/hatalı ad pekiştirme/ölçüm YOK, kullanıcı açık
  kategori belirtirse o esas, gizlilik sorun değil. Uygulama için yine de kullanıcının açık onayı gerekir.
  Planlama sırasında bulunan kritik nokta: `harcamaEkle`/`taksitliHarcamaEkle` kategoriyi `harfBuyukYap_` ile
  normalize ettiği için "Tören ve Organizasyon" gibi içinde "ve" geçen adlar `dogrulaKategori_`'de reddedilir.
  Uygulamada kategori doğrulaması `===` ile yapılmalı.
  **Test ortamı kararı (2026-12-08, plan S16):** ayrı test spreadsheet'i ve `TEST_MODE` provası YOK; kurulum/kod doğrudan
  prod spreadsheet'inde çalışır, tek koşul mevcut verinin bozulmaması. Yedek: kullanıcı `GİDER VERİTABANI` ve `telegram_queue`
  sekmelerinin kopyasını alır + adlandırılmış sürüm; kurulum ayrıca `ss.copy()` yapar. `TEST_MODE` Script Property'si açılmamalı
  (canlı Web App de okur).

- **[GEÇİCİ NOT — iş bitince SİL] `clasp run-function` kurulumu bekliyor:** `clasp run teshisRapor`
  şu an "Unable to run script function" veriyor (Teshis.js + executionApi uzakta mevcut; büyük olasılıkla
  token kapsamları/GCP). Kullanıcı standart GCP projesi bağlayınca: Apps Script API'yi aç → OAuth "Desktop"
  istemcisi indir (`creds.json`, repo DIŞINDA) → editörde Project Settings > GCP Project'e proje numarasını gir
  (sonra editörden bir fonksiyon çalıştırıp izinleri yenile, botun çalıştığını doğrula) → `appsscript.json`'a
  `oauthScopes`: spreadsheets, script.external_request, script.scriptapp ekle (kod başka servis kullanmıyor;
  canlı Web App'i bozmadığı doğrulanmadan deploy etme) → `clasp login --creds creds.json --use-project-scopes`
  → `clasp run-function teshisTriggerlar`. Çalışırsa bu notu kaldır ve "clasp run-function durumu" bölümünü güncelle.

- **DEPLOY YAPILDI (2026-10-12): retry düzeltmesi + `Teshis.js` + `executionApi`.** GitHub: gider-isleyici
  `0e35489`, Fitness `bf44826`. Webhook dağıtımı `AKfycbxf7f…` **@22** (`deploy.ps1`). Henüz gerçek-ortam
  doğrulaması YAPILMADI: LLM modelini geçici bozup mesaj at → Triggers listesinde
  `zamanlanmisTekrarDenemeyiIsle` 10 dk durmalı, `teshisTutarlilik()` T-01 vermemeli. `clasp run` GCP
  kurulumunu bekliyor (yukarıdaki geçici not).
- **DEPLOY YAPILDI (2026-10-12): spor komut dili + `/spornotu`.** GitHub'a gönderildi
  (gider-isleyici `06b0f9a`, Fitness `23de4e5`). Webhook'a bağlı dağıtım `AKfycbxf7f…qBPZqmBdmqQ`
  **@21**'e güncellendi (`deploy.ps1` ile; uzaktan `clasp pull` ile SporNot.js ve yeni
  Telegram.js doğrulandı); Fitness `clasp push` yapıldı (yalnız @HEAD dağıtımı var, yeni
  dağıtım oluşturulmadı). Hâlâ yapılacak: editörden `kurulumKomutlar()` bir kez + gerçek
  Telegram/Gemini testi (bkz. "Spor modülü yalnızca komutlarla çalışır" bölümü sonu).
- **`deploy.ps1` (gider-isleyici kökü):** login kontrolü (oturum yoksa `clasp login`),
  en yüksek `@N` versiyonlu dağıtımı bulur (`@HEAD` hariç; yoksa yeni dağıtım
  OLUŞTURMADAN durur), `clasp push` + `clasp deploy -i <id>` yapar, sonucu listeler.
  Kullanım: `powershell -File .\deploy.ps1 -Aciklama "<özet>"` (opsiyonel
  `-DeploymentId`). `-Aciklama` ≤200 karakter, boşsa `$DEPLOY_ACIKLAMASI`
  kullanılır (bkz. "Deploy betiği açıklaması ve zaman damgası" kuralı, en üstte).
  **Dosya UTF-8 BOM ile kaydedilmeli:** Windows PowerShell 5.1 BOM'suz dosyayı ANSI
  okuyup Türkçe karakterleri bozar (doğrulandı: `ü` → `Ǭ`); editör/araç BOM'u
  silerse yeniden eklenmeli. Tarih doğrulamasında `TryParseExact` için `[ref]`
  değişkeni `[datetime]` tipinde başlatılmalı; `$null` ile başlatmak Windows
  PowerShell 5.1'de overload eşleşmesini bozuyor. Betik, son deploy zamanından
  en az bir dakika geçmesini dakika hassasiyetinde denetler. Not: bu betik
  Fitness için GEREKMEZ.

- **DEPLOY DURUMU (2026-10-05, kullanıcının açık isteğiyle yapıldı):** `clasp
  push` + `clasp deploy -i AKfycbxf7f…qBPZqmBdmqQ` ile webhook'a bağlı
  dağıtım **@20**'ye güncellendi (yeni dağıtım/link OLUŞTURULMADI, mevcut
  silinmedi). Bu sürüm şunları içerir: Groq/LLM geçişi sonrası düzeltmeler,
  `/spor` yönlendirmesi + argümansız `/spor` kullanım metni, takılı BEKLIYOR →
  PES_EDILDI, vade toleransı, `kilidiBirak_` (flush). Aşağıdaki "deploy
  edilmedi" notları TARİHSELDİR. **Tuzak:** Git Bash (MSYS) `-d "/spor ..."`
  gibi `/` ile başlayan argümanı dosya yoluna çevirir ("C:/Program
  Files/Git/spor…") — açıklamayı `/` ile BAŞLATMAYIN (@19 bu yüzden bozuk
  açıklamayla basıldı, @20 ile düzeltildi). Fitness projesi AYRI Apps Script
  projesi: aynı gün (2026-10-05, kullanıcı isteğiyle) `Fitness/` dizininden
  `clasp push` yapıldı (8 dosya, `/spor` önek filtresi dahil). Fitness'te
  yalnızca `@HEAD` dağıtımı var ve zaman tetikleyicileri HEAD'i çalıştırır →
  ayrıca `clasp deploy` GEREKMEZ/yapılmadı; yeni dağıtım oluşturulmamalı. Deploy sonrası
  hâlâ yapılacak: gerçek Telegram'da `/spor off`, `/komutlar`, `/spor`
  (çıplak) ve takılı satır doğrulaması.

- Gerçek spreadsheet'in başlık/sütun düzeni `SHEET_LAYOUT` varsayımıyla
  birebir uyuşuyor mu?
- Tek kullanıcı (`CHAT_ID`) yeterli mi, yoksa birden fazla kişi/chat mi
  desteklenecek?
- `gemini-3.5-flash` gerçekten kullanılabilir bir model adı mı, yoksa çalışan
  güncel bir model adıyla mı değiştirilmeli?
- **Prod'da 2026-09-26 deploy'unda (versiyon 13) bulunan 2 sorun +
  2026-09-29'da istenen 4 iyileştirme HENÜZ push/deploy edilmedi** — hepsi
  aynı sıradaki `clasp push` + AYNI deployment ID'ye (`AKfycbxf7fYiksz8ZUNR_ymZKG-k-v0cJCQE3U_eHibUUK_q9NDvXmUFJ9mGT0nqBPZqmBdmqQ`)
  `clasp deploy -i <id>` ile gönderilecek (yeni bir deployment YARATMAYIN —
  webhook'un işaret ettiği URL değişmeden kalır, yeni kod hiç çalışmaz).
  Detaylar: 2026-09-26 düzeltmeleri (FIFO toplu silme, trigger-kurulamadı
  fallback'i, hata-maskeleme düzeltmesi) yukarıdaki "Gemini API geçici/kalıcı
  hatalarına karşı Katman 2" bölümünde; 2026-09-29 iyileştirmeleri
  (`/sonmesajisil`, 429 koruması + genişletilmiş backoff, temiz hata
  metinleri, backtick alıntılama) yukarıdaki "Retry sistemi iyileştirmeleri
  v2" bölümünde. Deploy sonrası sırayla doğrulanmalı:
  1. Apps Script editöründen `webhookDurumu()` çalıştırıp `url` alanındaki
     deployment ID'nin yukarıdaki ID ile eşleştiği doğrulanmalı (`clasp
     deployments` çıktısında 2 deployment var — biri `@HEAD`, biri bu
     versiyonlu ID; hangisi webhook'a kayıtlı olduğu netleşmeli). Aynı
     çalıştırma trigger yetkisi ("script.scriptapp") için "Review
     permissions" ekranını da tetikleyip onaylatmalı (push/deploy bunu
     otomatik yapmaz).
  2. Gerçek bir 503/429 ya da geçici `CONFIG.geminiModel` bozarak (404)
     uçtan uca doğrulanmalı; `yenidenDenemeKuyruguDurumu()` çıktısı ve
     `telegram_queue`'daki satırın `durum`/aşama sütunları kontrol edilmeli.
  3. `/sonmesajisil`, backtick alıntılama ve Markdown gönderimi yukarıdaki
     "Az-token doğrulama rehberi" tablosundaki adımlarla test edilmeli.