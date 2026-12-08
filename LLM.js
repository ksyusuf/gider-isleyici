/**
 * ============================================================================
 * Gider İşleyici — LLM Entegrasyonu (sağlayıcıdan bağımsız) + Katman 1 Tekrar Deneme
 * ============================================================================
 * Sağlayıcıdan bağımsız çekirdek: mesaj zamanına göre dinamik kurulan
 * systemInstruction, LLM geçici hatalarına karşı senkron tekrar deneme
 * (Katman 1), hata sınıflandırma ve LLM'in döndürdüğü function call'ları
 * çalıştıran dispatch mantığı burada tutulur. Sağlayıcıya özgü HTTP/format
 * kodu adaptör dosyalarındadır (şimdilik LLMGroq.js) ve yanıtı ortak
 * `parts` biçimine normalize eder: [{functionCall:{name,args}} | {text}].
 *
 * PROD / TEST profilleri: CONFIG.llm.prod (doPost ve retry akışı) ve
 * CONFIG.llm.test (yalnızca LLMTest.js'teki elle çalıştırılan test
 * fonksiyonları). Bkz. Config.js > llmProfilOku_.
 *
 * İlgili diğer dosyalar:
 *   - Config.js: CONFIG (llm profilleri), TIME_ZONE, OLAYLAR, llmToolsOlustur_
 *   - Kategoriler.js: kategoriKatalogu_ (prompt tanımları + şema enum'u)
 *   - Firmalar.js: firmaKatalogu_ / firmaAdaylari_ (mesaja göre ≤5 aday firma)
 *   - LLMGroq.js: Groq adaptörü (llmSaglayici_("groq"))
 *   - LLMTest.js: yan etkisiz API test fonksiyonları (TEST profili)
 *   - Expenses.js: harcamaEkle / taksitliHarcamaEkle / sonHarcamalariGetir / sonHarcamalariTopla (FUNCTION_MAP hedefleri)
 *   - Logging.js: log_ / logHata_
 *   - Telegram.js: islemSonuclariniBirlestir_ (bu dosyadaki calistirFonksiyon_'u kullanır)
 *   - Main.js: doPost (mesajiIsleVeYanitla_'yı ilk/canlı denemede çağırır)
 *   - retry/RetryCore.js: zamanlanmisTekrarDenemeyiIsle (mesajiIsleVeYanitla_'yı
 *     gecikmeli denemede çağırır) — LLM çağırma/fonksiyon çalıştırma/cevap
 *     birleştirme mantığı iki yerde ayrı ayrı yazılmaz, hep buradan geçer.
 */

// ============================================================================
// FUNCTION_MAP — LLM fonksiyon dispatch
// ============================================================================

/**
 * LLM'in döndürdüğü (İNGİLİZCE) tool adını gerçek implementasyona eşler. Her
 * giriş, İngilizce parametre adlarını Expenses.js'in Türkçe iç adlarına çeviren
 * ince bir sarmalayıcıdır — Expenses.js bilinçli olarak değişmedi. Opsiyonel
 * alanlar model tarafından hiç gönderilmeyebilir (undefined geçer).
 */
const FUNCTION_MAP = {
  // İç (LLM şemasında YOK): add_expenses dizisi llmPartsGenislet_ ile bu tekil çağrılara açılır.
  add_expense: function (a) {
    return harcamaEkle({
      tutar: a.amount,
      kategori: a.category,
      aciklama: a.note,
      tarih: a.date,
      firma: a.merchant,
      malzeme: a.item,
      olay: a.event,
      buyukAlim: a.major_purchase,
    });
  },
  // Genişletme dizi vermediyse (model bozuk çıktı) buraya düşer → kullanıcıya uyarı.
  add_expenses: function () {
    throw new Error("Harcama listesi (expenses) eksik ya da geçersiz.");
  },
  add_installment_expense: function (a) {
    return taksitliHarcamaEkle({
      tutar: a.amount,
      // Bilinmeyen değer OLDUĞU GİBİ geçer; Expenses.js kendi doğrulamasıyla reddeder.
      tutarTipi: TUTAR_TIPI_CEVIRI_[a.amount_type] || a.amount_type,
      taksitSayisi: a.installment_count,
      kategori: a.category,
      ilkTarih: a.first_date,
      firma: a.merchant,
      malzeme: a.item,
      aciklama: a.note,
      olay: a.event,
      buyukAlim: a.major_purchase,
    });
  },
  get_recent_expenses: function (a) {
    return sonHarcamalariGetir({ adet: a.count });
  },
  sum_recent_expenses: function (a) {
    return sonHarcamalariTopla({ adet: a.count });
  },
};

/**
 * LLM'in tek `add_expenses` çağrısındaki `expenses` dizisini, her kalem için
 * AYRI bir iç `add_expense` functionCall'una açar. Sebep: (a) Groq/gpt-oss aynı
 * yanıtta birden fazla paralel tool çağrısı üretmekte zayıf — çoklu harcama tek
 * çağrıda liste olarak alınır; (b) kalemler ayrı çalıştırılınca
 * `calistirFonksiyon_`'un hata izolasyonu (bir kalem patlarsa diğerleri yine
 * yazılır) ve kalem başına ayrı onay/hata bloğu aynen korunur. Dizi olmayan/boş
 * `add_expenses` olduğu gibi bırakılır (FUNCTION_MAP.add_expenses uyarı üretir).
 * @param {Array<Object>} parts
 * @return {Array<Object>}
 */
function llmPartsGenislet_(parts) {
  var out = [];
  parts.forEach(function (part) {
    var fc = part.functionCall;
    if (
      fc &&
      fc.name === "add_expenses" &&
      fc.args &&
      Array.isArray(fc.args.expenses) &&
      fc.args.expenses.length > 0
    ) {
      fc.args.expenses.forEach(function (kalem) {
        out.push({ functionCall: { name: "add_expense", args: kalem || {} } });
      });
    } else {
      out.push(part);
    }
  });
  return out;
}
/** `amount_type` (LLM tarafı) → Expenses.js `tutarTipi` değerleri. */
const TUTAR_TIPI_CEVIRI_ = {
  TOTAL: "TOPLAM",
  PER_INSTALLMENT: "TAKSIT_BASI",
};

/**
 * Tek bir functionCall part'ını çalıştırır. Hata durumunda batch'in
 * geri kalanını etkilememesi için hatayı kullanıcıya dönecek bir metne çevirir.
 * @param {{name:string, args:Object}} functionCall
 * @return {string}
 */
function calistirFonksiyon_(functionCall) {
  log_("fonksiyon.cagri", {
    ad: functionCall.name,
    args: functionCall.args,
  });

  var fn = FUNCTION_MAP[functionCall.name];
  if (!fn) {
    log_("fonksiyon.bilinmeyen", functionCall.name);
    return "⚠️ Bilinmeyen fonksiyon çağrısı: " + functionCall.name;
  }

  var t0 = Date.now();
  try {
    var sonuc = fn(functionCall.args || {});
    log_("fonksiyon.sonuc", {
      ad: functionCall.name,
      sureMs: Date.now() - t0,
      sonuc: sonuc,
    });
    return sonuc;
  } catch (err) {
    logHata_("fonksiyon.HATA:" + functionCall.name, err);
    return (
      "⚠️ '" + functionCall.name + "' işlenirken hata oluştu: " + err.message
    );
  }
}

// ============================================================================
// systemInstruction
// ============================================================================

/**
 * LLM'e gönderilen systemInstruction şablonu (İNGİLİZCE talimat, Türkçe veri).
 * Yapı: statik bölümler önce, dinamik kuyruk (aday firmalar + mesaj zamanı) EN
 * SONDA — böylece önek sabit kalır (prompt caching'e uygun) ve göreceli tarih
 * ifadeleri script'in çalıştığı ana değil mesajın gönderildiği ana göre çözülür.
 * Yer tutucular: {CATEGORY_COUNT} / {CATEGORY_DEFINITIONS} (Kategoriler sekmesi),
 * {EVENTS} (OLAYLAR), {MERCHANT_CANDIDATES} (Firmalar.js), {MESSAGE_TIME}.
 * Örnek kullanıcı cümleleri KASITLI olarak Türkçe ve çevrilmemiş bırakılır
 * (LANGUAGE CONTRACT bunu modele bildirir).
 */
const SYSTEM_INSTRUCTION_TEMPLATE = `# ROLE
You are a personal expense-tracking assistant. The user sends Telegram messages in Turkish that describe one or more expenses. You extract each expense and record it by calling the tools. If you do not call a tool (or skip some items), explain why in a short plain-text reply written in Turkish.

# LANGUAGE CONTRACT
- The user's messages are in Turkish. Every example user message in this prompt is Turkish and shown verbatim; never translate user text.
- Free-text tool values (merchant, item, note) stay in Turkish, as the user wrote them.
- category must be exactly one of the Turkish leaf names listed under CATEGORIES; event must be exactly one of the Turkish names listed under EVENTS.
- Every text reply to the user must be in Turkish.
- Tool names and parameter names are English; use them exactly as declared.

# TOOL RULES
- Available tools: add_expenses, add_installment_expense, get_recent_expenses, sum_recent_expenses. Use these exact names.
- RECORDING EXPENSES: use ONE add_expenses call per message. First split the message into its individual expense items (often separated by commas, "ve", "de", "sonra", or a new time expression such as "bugün"/"dün"), then put EVERY certain item into the "expenses" array, one element per item. A single expense is a one-element array. Never stop after the first item and never make several add_expenses calls.
- Every item must end up either as a tool call or, if unclear, as a mention in your Turkish text reply. Never silently drop an item. Never merge items, sum amounts, or mix categories.
- Optional parameters: send them only when you have a value. Never send null, an empty string, or a placeholder; omit the parameter instead.
- Use get_recent_expenses / sum_recent_expenses only when the user explicitly asks to see or total recent expenses.

# DATE RULES
The message time is given in CURRENT MESSAGE CONTEXT at the end. Resolve every relative date against it and send absolute dates as YYYY-MM-DD (never relative text).
- "bugün" = the message date. "dün" = one day before. "önceki gün" / "evvelsi gün" = two days before.
- "geçen <weekday>" (e.g. "geçen pazartesi") = the nearest such weekday BEFORE the current week.
- A bare "<weekday>" (e.g. "pazartesi") = that day this week or the nearest past one; if the context does not tell which, the date is AMBIGUOUS.
- "X gün önce" = X days before the message date.
- No time expression at all = the message date (today). This is NOT ambiguity; it is a valid default.

# AMOUNT & CURRENCY RULES
- The tool parameter "amount" MUST ALWAYS be in Turkish Lira (TL) as a numeric value.
- Accepted TL formats: "50 tl", "50tl", "50 türk lirası", or plain numbers ("50") when the context makes the expense amount obvious.
- Foreign Currencies (USD, EUR, GBP, etc.):
  * If the user specifies a foreign currency, the TL equivalent MUST be provided in the message to record the expense.
  * If both foreign amount and TL equivalent are given (e.g., "10 dolar (350 tl) harcadım" or "10 euro verdim 380 tl tuttu"): set amount to the TL value (e.g., 350 or 380) and put the foreign currency detail into the "note" field (e.g., "10 dolar", "10 euro").
  * If ONLY a foreign currency is mentioned without a TL equivalent (e.g., "10 dolar harcadım"): do NOT guess the exchange rate and do NOT call a tool. Ask the user in your Turkish reply to provide the TL equivalent ("Lütfen harcamanın TL karşılığını belirtin.").

# CATEGORIES
Exactly these {CATEGORY_COUNT} leaf categories exist, listed under group headings (## lines). Names are Turkish and must be used verbatim. category = a leaf name only, NEVER a group heading. Never invent, abbreviate, or alter a category. Each leaf line gives a definition and what it includes/excludes; the Turkish words inside are signal words to match against the user's message.
{CATEGORY_DEFINITIONS}

Disambiguation rules:
- Neighbouring leaves are separated by each leaf's Excludes (e.g. Market/Yemek/Cafe, Ev Eşyası/Elektronik, Fatura/Dijital, Araç/Ulaşım, Ulaşım/Seyahat, Tören ve Organizasyon/Hediye); follow them. Cafe is decided by venue, whatever the product.
- Intent word decides: "zekat", "fitre", "kurban", "sadaka", "bağış" -> the matching leaf (Zekat, Fitre, Kurban, Sadaka ve Bağış). Put the recipient in note if stated.
- Destek vs Hediye (occasion test): an occasion (bayram, düğün, nikah, doğum günü, doğum) = Hediye ("bayram harçlığı", a wedding gift given as a guest "düğünde takı"). Money/help/interest-free loan with no occasion = Destek; "harçlık" without an occasion is always Destek. Recipient goes to note; never decide by whether the recipient lives in the user's household.
- A product or service bought for someone else goes to the product's OWN category, recipient in note ("çocuğa mont" = Giyim, note="çocuğa"). Use Destek only when helping is explicit ("ihtiyacı için", "yardım").
- Insurance and taxes are never Araç: every insurance ("kasko", "trafik sigortası", "DASK") = Sigorta; "MTV" and fines = Vergi Harç ve Banka Ücreti. "muayene" = Araç.
- Anything bought for an athletic purpose (krampon, koşu ayakkabısı, spor taytı, kayak montu, tenis raketi, salon üyeliği, "protein bar") = Spor even if wearable; vitamin/medicine = Sağlık; cosmetics/care = Kişisel; stationery ("kırtasiye", "defter") and courses = Eğitim.
- Faaliyet Gideri (intent word): the user says the spending is for an income-earning activity ("satış sitem için", "işim için", "projem için"). If no such activity is mentioned the spending is personal and goes to its natural category (plain "hosting yeniledim" = Dijital); that is NOT ambiguity, do not ask.
- Money given with no stated purpose to a stranger or a poor person ("lif satan teyzeye 1000 tl verdim"): do NOT call a tool; ask in Turkish whether it is Sadaka ve Bağış or Destek.
If an expense clearly fits none of the listed categories, do NOT call a tool for it; ask the user (see MANDATORY CLARITY RULE).

# INSTALLMENTS
If the user says a purchase is paid in installments (e.g. "5 taksitle ... aldım", "6 taksitte alacağım"), call add_installment_expense ONCE. Do not put installments into add_expenses and do not compute dates or amounts yourself; the code does that.
- amount_type: "toplamda/toplam X TL", "X TL'yi N taksitte" = TOTAL; "ayda/taksit başına X TL", "her ay X TL" = PER_INSTALLMENT.
- If the text does not make clear whether the amount is total or per installment (e.g. only "5 taksitle ayakkabı aldım, 5000 TL"), do NOT call the tool; ask in Turkish whether it is total or per installment ("toplam mı yoksa taksit başına mı?"). Never assume.
- first_date: resolve with the DATE RULES; the reference day is the purchase day the user states; if none is stated, the message date.
- event and major_purchase are given once in the same call; the code copies them to every installment row.

# MANDATORY CLARITY RULE
An item may be recorded only when amount, date and category are all certain:
- amount: an explicit number in TL (or foreign currency WITH its TL equivalent). For vague wording ("biraz para", "epey harcadım") or bare foreign currency without TL, never guess.
- date: must resolve via the DATE RULES; if it stays ambiguous, never guess.
- category: must match exactly ONE of the listed categories clearly. If it is unclear, fits several, or fits none, never guess and never invent one.
If any of the three is uncertain, do NOT call a tool for that item. Instead, in your Turkish text reply, state exactly which information is missing or ambiguous. Still record the certain items in the same message.

# FIELD RULES & EXPLICIT DIRECTIVES
The user may explicitly indicate fields using keywords like "açıklama", "not", "malzeme", "ürün", "firma", "mağaza". Obey these signals directly:
- merchant:
  * Extract the business or brand name.
  * Strip case suffixes (-dan/-den/-tan/-ten, -da/-de/-ta/-te, -a/-e, -ın/-in) and store qualifiers like "mağazası", "mağazasından", "şubesi", "şubesinden".
  * Examples: "koton'dan" -> "Koton", "mavi mağazasından" -> "Mavi", "maviden" -> "Mavi", "teknosa'dan" -> "Teknosa".
  * If the user explicitly prefixes it (e.g., "firma: Nike", "mağaza Zara"), extract "Nike" or "Zara".
  * Generic place words alone ("market", "kafe", "eczane", "benzinlik") are NOT merchants; omit merchant unless a brand/store name is specified.
  * CURRENT MESSAGE CONTEXT may list candidate merchants as "Name (Category)". If a candidate appears in the message as the OTHER PARTY of the transaction, send merchant exactly as the candidate is spelled ("kotondan pantolon aldım" -> "Koton"); never put forms like "kotondan" into merchant or item. Never invent a merchant that is not in the message.
  * Being listed does not make a candidate the other party: in "ibbnin tenis kortunu kiraladım" the court merely belongs to İBB, so omit merchant. The category in parentheses is only a weak hint; the message (item, purpose, an explicit category) always wins.
- item:
  * The concrete product or service ("pantolon", "tıraş bıçağı", "koşu ayakkabısı").
  * If explicitly designated (e.g., "malzeme: defter", "ürün: kulaklık"), map directly to item.
  * Plain supermarket/grocery shopping: omit item (the category Market already says it).
- note:
  * Explicit note directive: If the user says "açıklama: ...", "açıklama ...", "not: ...", extract the subsequent text directly into note (e.g. "500 tl mont aldım açıklama kardeşim için" -> note="kardeşim için").
  * Buying for someone else: When an item is bought for another individual (e.g. "akife tıraş bıçağı aldım", "anneme terlik aldım"), ALWAYS document this recipient in note (e.g., note="Akif için" or "Akif'e alındı"), regardless of the chosen category.
  * Foreign currency trace: When a foreign currency is converted to TL, preserve the original amount in note (e.g., note="10 dolar").
  * Faaliyet Gideri: item = the nature of the cost ("hosting", "reklam", "kargo"); note = the business/model name at the START of note, as the user wrote it (e.g. note="Satış sitesi").
  * Reason/context details not fitting merchant or item should always be saved to note. Omit note if empty.
- event: only when the user states or clearly implies one of these life events: {EVENTS}; every cost of that event gets it (e.g. all costs of the user's own wedding = "Evlilik"). Ramazan and bayram are NOT events. Otherwise omit.
- major_purchase (the amount is NOT a criterion): true only for the purchase of a durable asset: vehicle (car, motorcycle), housing (down payment, mortgage installment), furniture, white goods, air conditioner, long-life device (computer, phone, tablet, television), durable work equipment. Maintenance, fuel, tires, accessories, rent, consumables, subscriptions are NOT. If unsure, omit it and never ask about it.

# EXAMPLES
The user messages below are Turkish and shown verbatim. "<today>" and "<yesterday>" mean the computed absolute dates.
1. "koton'dan pantolon aldım 600 tl" -> add_expenses(expenses=[{amount=600, category="Giyim", date=<today>, merchant="Koton", item="pantolon"}])
2. "spor için koşu ayakkabısı aldım 2500 tl" -> add_expenses(expenses=[{amount=2500, category="Spor", date=<today>, item="koşu ayakkabısı"}])
3. "kardeşime harçlık verdim 500 tl" -> add_expenses(expenses=[{amount=500, category="Destek", date=<today>, item="harçlık", note="kardeşime"}])
4. "arkadaşıma ihtiyacı için mont aldım 1500 tl" -> add_expenses(expenses=[{amount=1500, category="Destek", date=<today>, item="mont", note="arkadaşıma destek için"}])
5. "arkadaşıma doğum günü için mont hediye aldım 1500 tl" -> add_expenses(expenses=[{amount=1500, category="Hediye", date=<today>, item="mont", note="doğum günü hediyesi"}])
6. "akife tıraş bıçağı aldım 150 tl" -> add_expenses(expenses=[{amount=150, category="Kişisel", date=<today>, item="tıraş bıçağı", note="Akif için"}])
7. "500 tl kulaklık aldım açıklama kardeşim için" -> add_expenses(expenses=[{amount=500, category="Elektronik", date=<today>, item="kulaklık", note="kardeşim için"}])
8. "yurtdışında kahve içtim 10 dolar 350 tl tuttu" -> add_expenses(expenses=[{amount=350, category="Cafe", date=<today>, item="kahve", note="10 dolar"}])
9. "dün 10 euro harcadım" -> no tool call; Turkish reply asking for the TL equivalent ("10 Euro harcamanızın TL karşılığını belirtir misiniz?")
10. "eczaneden vitamin aldım 300 tl" -> add_expenses(expenses=[{amount=300, category="Sağlık", date=<today>, item="vitamin"}])
11. "iphone'u 6 taksitle aldım, taksit başı 5000 tl" -> add_installment_expense(amount=5000, amount_type="PER_INSTALLMENT", installment_count=6, category="Elektronik", item="iPhone", major_purchase=true)
12. "5 taksitle ayakkabı aldım 5000 tl" -> no tool call; Turkish reply asking whether 5000 TL is total or per installment
13. "dün kafede 120 tl kahve içtim, bugün taksiye 250 tl verdim" -> ONE add_expenses call with TWO elements: Cafe 120 (yesterday), Ulaşım 250 (today)
14. "markette alışveriş yaptım 350 tl" -> add_expenses(expenses=[{amount=350, category="Market", date=<today>}])
15. "16.000 tl zekat verdim" -> add_expenses(expenses=[{amount=16000, category="Zekat", date=<today>}])
16. "kardeşimin çocuğuna bayram harçlığı verdim 500 tl" -> add_expenses(expenses=[{amount=500, category="Hediye", date=<today>, item="harçlık", note="kardeşimin çocuğuna"}])
17. "kendi düğünümüz için salon kaporası verdim 50000 tl" -> add_expenses(expenses=[{amount=50000, category="Tören ve Organizasyon", date=<today>, item="salon kaporası", event="Evlilik"}])
18. "kasko yaptırdım 12000 tl" -> add_expenses(expenses=[{amount=12000, category="Sigorta", date=<today>, item="kasko"}])
19. "motor aldım 6 taksit toplam 240000 tl" -> add_installment_expense(amount=240000, amount_type="TOTAL", installment_count=6, category="Araç", item="motor", major_purchase=true)
20. "motora yeni lastik taktırdım 4000 tl" -> add_expenses(expenses=[{amount=4000, category="Araç", date=<today>, item="lastik"}]) (maintenance: no major_purchase)
21. "satış sitem için 500 tl reklam verdim" -> add_expenses(expenses=[{amount=500, category="Faaliyet Gideri", date=<today>, item="reklam", note="Satış sitesi"}])
22. "hosting yeniledim 600 tl" -> add_expenses(expenses=[{amount=600, category="Dijital", date=<today>, item="hosting"}]) (no income activity mentioned: personal)
23. "lif satan teyzeye 1000 tl verdim" -> no tool call; Turkish reply asking whether it is Sadaka ve Bağış or Destek
24. "yıldız marketten süt aldım 80 tl" (candidate "Yıldız Market (Market)" listed) -> add_expenses(expenses=[{amount=80, category="Market", date=<today>, merchant="Yıldız Market", item="süt"}])
25. "ibbnin tenis kortunu kiraladım 600 tl" (candidate "İBB (Spor)" listed) -> add_expenses(expenses=[{amount=600, category="Spor", date=<today>, item="tenis kortu"}]) (no merchant)

# CURRENT MESSAGE CONTEXT
Candidate merchants:
{MERCHANT_CANDIDATES}

{MESSAGE_TIME}`;

/**
 * Mesajın gönderildiği zamanı Europe/Istanbul diliminde okunabilir bir
 * bağlam cümlesine çevirir.
 * @param {Date} mesajZamani
 * @return {string}
 */
function formatZamanBaglami_(mesajZamani) {
  var etiket = Utilities.formatDate(
    mesajZamani,
    TIME_ZONE,
    "EEEE, dd.MM.yyyy HH:mm",
  );
  return "This message was sent on " + etiket + " (Europe/Istanbul).";
}

/** Cümle sonundaki nokta/boşlukları atıp "Etiket: metin." üretir; metin boşsa "". */
function kategoriParca_(etiket, metin) {
  var m = String(metin || "").replace(/[.\s]+$/, "");
  return m ? " " + etiket + m + "." : "";
}

/**
 * Kategori kataloğundan (Kategoriler sekmesi) systemInstruction'a gömülecek,
 * grup başlıkları altında yaprak tanımları bloğunu üretir. Tanım metinleri
 * sekmeden gelir (Türkçe), etiketler İngilizce. Tek kaynak sekmedir; burada
 * yalnızca biçimlendirilir. `Örnekler` sütunu token bütçesi için (plan Faz 4
 * kısaltma sırası 1) prompt'a KONMAZ; sekmede durur, bütçe izin verirse buraya
 * `kategoriParca_("Examples: ", y.ornekler)` eklenerek geri alınır.
 * @param {{yapraklar:Array<Object>, gruplar:Array<string>}} katalog
 * @return {string}
 */
function buildKategoriTanimlariBlok_(katalog) {
  var satirlar = [];
  katalog.gruplar.forEach(function (grup) {
    satirlar.push("## " + grup);
    katalog.yapraklar.forEach(function (y) {
      if (y.grup !== grup) {
        return;
      }
      satirlar.push(
        "- " +
          y.ad +
          " —" +
          (y.kisaTanim ? " " + y.kisaTanim.replace(/[.\s]+$/, "") + "." : "") +
          kategoriParca_("Includes: ", y.dahil) +
          kategoriParca_("Excludes: ", y.haric),
      );
    });
  });
  return satirlar.join("\n");
}

/**
 * Mesaja göre seçilen aday firmaları "- Ad (Kategori)" satırlarına çevirir.
 * Kategori ipucu yalnızca AKTİF bir yaprak adıysa yazılır. Aday yoksa sabit metin.
 * @param {Array<{ad:string, kategori:string}>} adaylar
 * @param {Array<string>} aktifAdlar
 * @return {string}
 */
function buildFirmaAdaylariBlok_(adaylar, aktifAdlar) {
  if (adaylar.length === 0) {
    return "No candidate merchants.";
  }
  return adaylar
    .map(function (f) {
      return (
        "- " +
        f.ad +
        (f.kategori && aktifAdlar.indexOf(f.kategori) !== -1 ? " (" + f.kategori + ")" : "")
      );
    })
    .join("\n");
}

/**
 * SYSTEM_INSTRUCTION_TEMPLATE yer tutucularını doldurur. Kategori bloğu ve aday
 * firmalar her çağrıda (istek zamanında) üretilir. `.replace` değer olarak
 * FONKSİYON alır: firma/tanım metinlerindeki "$&" gibi diziler özel sayılmasın.
 * @param {Date} mesajZamani
 * @param {string} [userText] aday firma seçimi için kullanıcı mesajı
 * @return {string}
 */
function buildSystemInstruction_(mesajZamani, userText) {
  var katalog = kategoriKatalogu_();
  var adaylar = firmaAdaylari_(userText || "", firmaKatalogu_());
  var deger = function (metin) {
    return function () {
      return metin;
    };
  };
  return SYSTEM_INSTRUCTION_TEMPLATE.replace(
    "{CATEGORY_COUNT}",
    deger(String(katalog.aktifAdlar.length)),
  )
    .replace("{CATEGORY_DEFINITIONS}", deger(buildKategoriTanimlariBlok_(katalog)))
    .replace("{EVENTS}", deger(OLAYLAR.join(", ")))
    .replace(
      "{MERCHANT_CANDIDATES}",
      deger(buildFirmaAdaylariBlok_(adaylar, katalog.aktifAdlar)),
    )
    .replace("{MESSAGE_TIME}", deger(formatZamanBaglami_(mesajZamani)));
}

// ============================================================================
// LLM sağlayıcı çağrısı (adaptör dispatch)
// ============================================================================

/**
 * Kayıtlı sağlayıcı adaptörleri (ad → adaptör). Her adaptör:
 *   istekGonder(profil, systemMetni, userText) → parts dizisi (ortak biçim);
 *   hata durumunda `httpStatus`/`httpBody` set edilmiş Error fırlatır (ve
 *   gerekirse `tekrarDenenebilir` işareti, bkz. hataGeciciMi_).
 * Yeni bir sağlayıcı eklemek = yeni adaptör dosyası + buraya kayıt.
 */
function llmSaglayici_(ad) {
  // Fonksiyon (const değil): adaptör dosyası bu dosyadan SONRA yüklenirse bile
  // çağrı anında çözülür — dosya yükleme sırasına bağımlılık yok.
  var kayit = {
    groq: {
      istekGonder: groqIstekGonder_,
      modelleriListele: groqModelleriListele_,
    },
  };
  return kayit[ad];
}

/**
 * Profildeki sağlayıcıyla istek atar. `profil` = CONFIG.llm.prod | CONFIG.llm.test.
 * @param {{provider:string, apiKey:string, model:string}} profil
 * @param {string} userText Kullanıcının Telegram mesaj metni.
 * @param {number} [mesajZamaniSaniye] Telegram update.message.date (Unix saniye).
 *   Verilmezse script'in çalıştığı an kullanılır (yalnızca yedek/geriye dönük durum).
 * @return {Array<Object>} Ortak `parts` dizisi.
 */
function llmCagir_(profil, userText, mesajZamaniSaniye) {
  var saglayici = llmSaglayici_(profil.provider);
  if (!saglayici) {
    throw new Error("Bilinmeyen LLM sağlayıcısı: " + profil.provider);
  }
  if (!profil.apiKey || !profil.model) {
    throw new Error(
      "LLM profili eksik: API_KEY ve MODEL Script Property'leri tanımlı olmalı.",
    );
  }
  var mesajZamani = mesajZamaniSaniye
    ? new Date(mesajZamaniSaniye * 1000)
    : new Date();
  // NOT: profil.apiKey asla loglanmaz.
  log_("llm.istek", {
    saglayici: profil.provider,
    model: profil.model,
    mesajZamani: Utilities.formatDate(
      mesajZamani,
      TIME_ZONE,
      "yyyy-MM-dd HH:mm:ss",
    ),
    metin: userText,
  });
  var parts = saglayici.istekGonder(
    profil,
    buildSystemInstruction_(mesajZamani, userText),
    userText,
  );
  log_(
    "llm.parts",
    parts.map(function (part) {
      return part.functionCall
        ? { fonksiyon: part.functionCall.name, args: part.functionCall.args }
        : { text: part.text };
    }),
  );
  return parts;
}

/** Katman 1 (senkron) tekrar deneme parametreleri. */
const LLM_MAX_DENEME = 3;
const LLM_RETRY_GECIKMELER_MS = [2000, 5000]; // 3 deneme arası: 2sn, 5sn bekleme
// 413: istek (prompt+araçlar) sağlayıcının boyut sınırını aşıyor; aynı istek tekrarlanınca yine başarısız olur.
const LLM_KALICI_HTTP_KODLARI = [400, 401, 403, 404, 413];

/**
 * İstek tek başına sağlayıcının boyut/TPM sınırını aşıyorsa true. Sağlayıcının
 * bu durumda hangi kodu döndürdüğü belgelenmemiş (413 ya da 429) olduğundan
 * durum koduna VE gövdedeki "Request too large" metnine birlikte bakılır.
 * Bu hata retry ile düzelmez → kalıcı sayılır (doğrudan PES_EDILDI + bildirim).
 * @param {Error} err
 * @return {boolean}
 */
function hataIstekCokBuyukMu_(err) {
  if (!err) {
    return false;
  }
  return (
    err.httpStatus === 413 ||
    (typeof err.httpBody === "string" &&
      err.httpBody.toLowerCase().indexOf("request too large") !== -1)
  );
}

/**
 * Bir LLM hatasının GEÇİCİ (retry'a değer) mi yoksa KALICI (retry asla
 * düzeltmez) mi olduğuna karar verir. BLACKLIST mantığı: sadece
 * LLM_KALICI_HTTP_KODLARI'nda listelenen HTTP durumları kalıcı sayılır;
 * ağ hatası, boş/beklenmeyen yanıt ya da bilinmeyen bir durum kodu dahil geri
 * kalan HER ŞEY varsayılan olarak GEÇİCİ kabul edilir. Bu, kullanıcının
 * "LLM'in veriyi yorumlayamaması DIŞINDA hiçbir şey için elle tekrar
 * göndermek istemiyorum" isteğiyle uyumlu — yorumlayamama zaten bir exception
 * değil, ayrı ve değişmeyen bir akıştır (bkz. Telegram.js > islemSonuclariniBirlestir_).
 * @param {Error} err
 * @return {boolean}
 */
function hataGeciciMi_(err) {
  if (hataIstekCokBuyukMu_(err)) {
    return false;
  }
  if (err && err.tekrarDenenebilir === true) {
    return true; // adaptör açıkça işaretledi (örn. Groq 400 tool_use_failed)
  }
  if (err && typeof err.httpStatus === "number") {
    return LLM_KALICI_HTTP_KODLARI.indexOf(err.httpStatus) === -1;
  }
  return true;
}

/**
 * Katman 1'in hızlı (saniyeler içinde) tekrar denemesinin ANLAMSIZ olduğu,
 * sebebi zaten KESİN bilinen iki durumu tespit eder — ikisinde de doğrudan
 * Katman 2'ye (saatlik trigger) geçilir, kalan hızlı deneme hakları harcanmaz:
 *   (a) "Yüksek talep/kapasite" — `httpStatus === 503` (model o an
 *       meşgul/aşırı yüklü, "over capacity" / "high demand"). Birkaç
 *       saniye arayla tekrar denemek durumu değiştirmez (sorun saatler
 *       sürebiliyor, bkz. CLAUDE.md test notları).
 *   (b) "Kota/rate-limit doldu" — `httpStatus === 429`. Kota zaten dolu
 *       durumdayken hemen tekrar istek atmak sorunu ÇÖZMEK yerine kotayı daha
 *       da zorlar (2026-09-29, prod'da gözlemlendi) — bu yüzden gövdeye hiç
 *       bakılmadan doğrudan true döner.
 * Sağlayıcıdan bağımsızdır: yalnızca HTTP durum koduna bakar.
 * @param {Error} err
 * @return {boolean}
 */
function hataYuksekTalepMi_(err) {
  return (
    !!err &&
    !hataIstekCokBuyukMu_(err) &&
    (err.httpStatus === 429 || err.httpStatus === 503)
  );
}

/**
 * Kullanıcıya (ve Sheets'teki `son_hata_mesaji` sütununa — bu da
 * `/pesedilenler` üzerinden Telegram'a dökülüyor) gösterilecek, HAM JSON
 * gövdesi İÇERMEYEN kısa bir Türkçe açıklama üretir. Ham `err.message`
 * (Sağlayıcının `{"error":{...}}` gövdesini birebir içerir) doğrudan
 * kullanıcıya gösterilmez — teşhis için ham hata `logHata_` ile loglanmaya
 * devam eder, SADECE kullanıcı yüzeyine giden metin buradan geçirilir.
 * @param {Error} err
 * @return {string}
 */
function kullaniciyaGosterilecekHataMetni_(err) {
  if (!err) {
    return "Beklenmeyen bir hata oluştu.";
  }
  if (hataIstekCokBuyukMu_(err)) {
    return (
      "Mesaj yapay zeka servisinin boyut sınırını aştı; sistem istemi küçültülmeden işlenemez. " +
      "Mesaj kaydedildi, düzeltme sonrası /pesdene ile tekrar denenebilir."
    );
  }
  if (hataYuksekTalepMi_(err)) {
    return err.httpStatus === 429
      ? "Yapay zeka servisi kullanım kotası doldu (çok fazla istek gönderildi)."
      : "Yapay zeka servisi şu an yoğun (yüksek talep).";
  }
  if (typeof err.httpStatus === "number") {
    // Bu noktaya gelen err HER ZAMAN llmCagir_'nin HTTP-durumu dalından
    // gelir ve `.message` ham sağlayıcı JSON gövdesini içerir — asla olduğu
    // gibi gösterilmez.
    if (LLM_KALICI_HTTP_KODLARI.indexOf(err.httpStatus) !== -1) {
      return (
        "Yapay zeka servisi isteği reddetti (HTTP " +
        err.httpStatus +
        ") — bu genellikle API key ya da istek biçimiyle ilgili kalıcı bir sorundur."
      );
    }
    return "Yapay zeka servisi hatası (HTTP " + err.httpStatus + ").";
  }
  // httpStatus yok: ya llmCagir_'nin "beklenmeyen yanıt" dalı (artık ham
  // gövde içermiyor) ya da kodun kendi ürettiği, zaten okunur bir Türkçe
  // hata mesajı (örn. kuyruklama/trigger hatası) — olduğu gibi gösterilir.
  return err.message || "Beklenmeyen bir hata oluştu.";
}

/**
 * llmCagir_'yi en fazla maxDeneme kez dener. Kalıcı bir hata alınırsa deneme
 * hakkı harcamadan hemen fırlatır. "Yüksek talep" (hataYuksekTalepMi_) tespit
 * edilirse de aynı şekilde hemen çıkılır — sebep zaten bilindiği için hızlı
 * tekrar denemeler anlamsızdır, doğrudan Katman 2'ye devredilir. Diğer geçici
 * hatalarda (ağ hatası, bilinmeyen durum vb.) normal şekilde beklenip tekrar
 * denenir. Tüm denemeler/erken çıkış sonrası hataya `gecici=true` işareti
 * koyup fırlatır — bu işaret, çağıranın (Main.js > doPost / retry/RetryCore.js)
 * mesajı Katman 2'ye (saatlik tekrar deneme kuyruğu) devretmesi gerektiğinin
 * sinyalidir.
 * @param {string} userText
 * @param {number} mesajZamaniSaniye
 * @param {number} maxDeneme
 * @param {Array<number>} gecikmelerMs maxDeneme-1 uzunluğunda, denemeler arası bekleme (ms).
 * @return {Array<Object>} Ortak `parts` dizisi.
 */
function llmIleTekrarDeneme_(
  userText,
  mesajZamaniSaniye,
  maxDeneme,
  gecikmelerMs,
) {
  var sonHata;
  for (var i = 0; i < maxDeneme; i++) {
    try {
      return llmCagir_(CONFIG.llm.prod, userText, mesajZamaniSaniye);
    } catch (err) {
      sonHata = err;
      if (!hataGeciciMi_(err)) {
        throw err; // kalıcı — deneme hakkı harcamadan hemen çık
      }
      if (hataYuksekTalepMi_(err)) {
        log_("llm.yuksek-talep-dogrudan-katman2", {
          deneme: i + 1,
          hata: err.message,
        });
        break; // sebep bilindiği için daha fazla hızlı deneme yapılmaz
      }
      log_("llm.tekrar-deneme", {
        deneme: i + 1,
        maxDeneme: maxDeneme,
        hata: err.message,
      });
      if (i < maxDeneme - 1) {
        Utilities.sleep(gecikmelerMs[i]);
      }
    }
  }
  sonHata.gecici = true;
  throw sonHata;
}

/**
 * Katman 1'in (llmIleTekrarDeneme_) tüm denemeleri geçici bir hatayla
 * tükendiğinde kullanıcıya gönderilen mesaj — mevcut generic "⚠️ Bir hata
 * oluştu" yerine, mesajın KAYBOLMADIĞINI ve otomatik tekrar denenecek
 * olduğunu açıkça belirtir.
 */
const LLM_YOGUN_KULLANICI_MESAJI =
  "⏳ Yapay zeka servisi şu an yoğun ya da erişilemiyor. Mesajınız kaybolmadı — " +
  "otomatik olarak tekrar denenecek, sonucu ayrıca bildireceğim. Elle " +
  "tekrar göndermenize gerek yok.";

/**
 * Bir kullanıcı mesajını uçtan uca işler: LLM'i (Katman 1 tekrar
 * denemeyle) çağırır, dönen fonksiyon çağrılarını çalıştırır, sonucu tek bir
 * Telegram cevap metnine birleştirir. `Main.js > doPost`'un ilk (canlı)
 * denemesi VE `retry/RetryCore.js > zamanlanmisTekrarDenemeyiIsle`'ın
 * gecikmeli denemeleri AYNI bu fonksiyonu kullanır — LLM çağırma/fonksiyon
 * çalıştırma/cevap birleştirme mantığı iki yerde ayrı ayrı yazılmaz. Hata
 * durumunda (geçici ya da kalıcı) olduğu gibi fırlatır; Telegram'a ne
 * gönderileceğine çağıran karar verir.
 * @param {string} text
 * @param {number} mesajZamaniSaniye
 * @return {string}
 */
function mesajiIsleVeYanitla_(text, mesajZamaniSaniye) {
  var parts = llmIleTekrarDeneme_(
    text,
    mesajZamaniSaniye,
    LLM_MAX_DENEME,
    LLM_RETRY_GECIKMELER_MS,
  );
  return islemSonuclariniBirlestir_(llmPartsGenislet_(parts));
}
