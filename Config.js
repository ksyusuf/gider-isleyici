/**
 * ============================================================================
 * Gider İşleyici — Konfigürasyon ve LLM Tool Şeması
 * ============================================================================
 * Sır/ortam bilgileri (CONFIG), sheet düzeni sabitleri (SHEET_LAYOUT), sekme
 * adları, olay listesi (OLAYLAR) ve LLM'e gönderilen function-calling şemaları
 * (llmToolsOlustur_) burada tutulur. Kategoriler artık kodda DEĞİL, `Kategoriler`
 * sekmesindedir (bkz. Kategoriler.js).
 *
 * İlgili diğer dosyalar:
 *   - Expenses.js: Sheets erişim yardımcıları + harcamaEkle / sonHarcamalariGetir / sonHarcamalariTopla
 *   - Main.js: doPost giriş noktası; LLM.js: FUNCTION_MAP, LLM entegrasyonu
 */

// ============================================================================
// CONFIG / SHEET_LAYOUT
// ============================================================================

/**
 * Bir LLM profilini Script Properties'ten okur. Öneke göre:
 * <ONEK>_PROVIDER (varsayılan "groq"), <ONEK>_API_KEY, <ONEK>_MODEL,
 * <ONEK>_REASONING_EFFORT (opsiyonel).
 * Model adı kodda sabit DEĞİL — değiştirmek için redeploy gerekmez.
 * @param {string} onek "LLM_PROD" | "LLM_TEST"
 * @return {{provider:string, apiKey:?string, model:?string}}
 */
function llmProfilOku_(onek) {
  var p = PropertiesService.getScriptProperties();
  return {
    provider: p.getProperty(onek + "_PROVIDER") || "groq",
    apiKey: p.getProperty(onek + "_API_KEY"),
    model: p.getProperty(onek + "_MODEL"),
    // Opsiyonel: reasoning_effort ("low"|"medium"|"high"). Doğruluk öncelikli olduğundan prod/test için "medium" önerilir; boşsa gönderilmez (modelin varsayılanı).
    reasoningEffort: p.getProperty(onek + "_REASONING_EFFORT") || null,
  };
}

/** Sır/ortam bilgileri — asla kod içine sabit yazılmaz, Script Properties'ten okunur. */
const CONFIG = {
  // LLM profilleri: prod (doPost + retry akışı) ve test (yalnızca LLMTest.js).
  llm: {
    prod: llmProfilOku_("LLM_PROD"),
    test: llmProfilOku_("LLM_TEST"),
  },
  telegramToken:
    PropertiesService.getScriptProperties().getProperty("TELEGRAM_TOKEN"),
  chatId: PropertiesService.getScriptProperties().getProperty("CHAT_ID"),
  // Test modu: prod tabloya dokunmadan geliştirme/test yapabilmek için.
  testMode:
    PropertiesService.getScriptProperties().getProperty("TEST_MODE") === "true",
  testSpreadsheetId: PropertiesService.getScriptProperties().getProperty(
    "TEST_SPREADSHEET_ID",
  ),
  // Web App deployment'ının /exec URL'i. ScriptApp.getService().getUrl() editörden
  // elle çalıştırıldığında (gerçek bir web isteği bağlamı olmadan) güvenilir biçimde
  // /exec değil /dev (test deployment) URL'i döndürebiliyor; bu yüzden deploy sonrası
  // gerçek /exec URL'i buraya Script Property olarak girilip kurulumWebhook() bu
  // değeri önceliklendiriyor. Bkz. Main.js > kurulumWebhook().
  webAppUrl: PropertiesService.getScriptProperties().getProperty("WEBAPP_URL"),
};

/** Saat dilimi: tarih biçimlendirme ve göreceli tarih hesapları için sabit. */
const TIME_ZONE = "Europe/Istanbul";

/** Ana harcama sekmesinin adı (koda sabit; ilk sekmeye/SHEET_NAME'e düşme yok). */
const ANA_SAYFA_ADI = "GİDER VERİTABANI";

/** Çalışma anında kategori kaynağı olan sekme (bkz. Kategoriler.js). */
const KATEGORI_SAYFA_ADI = "Kategoriler";

/**
 * Yaşam olayları — TEK KAYNAK. Şema enum'u (llmToolsOlustur_) ve kurulumdaki
 * veri doğrulaması buradan üretilir. Değiştirmek = kod + deploy +
 * `kurulumDogrulamalariYenile()`. Ramazan/bayram olay DEĞİLDİR (Takvim'den türetilir).
 */
const OLAYLAR = [
  "Evlilik",
  "Yeni Ev",
  "Doğum",
  "Hac ve Umre",
  "Cenaze",
  "Tatil",
  "Taşınma",
];

/**
 * Sheet'teki veri bloğunun konumu: A=TARİH, B=TUTAR, C=FİRMA, D=TÜR, E=MALZEME,
 * F=AÇIKLAMA, G=OLAY, H=BÜYÜK ALIM. Başlık 1. satırda, veri 2. satırdan başlar
 * (2026-12-08'de eski D3 düzeninden taşındı; taşıma `Kurulum.js > kurulumAnaTabloTasi_`).
 */
const SHEET_LAYOUT = {
  START_ROW: 2,
  START_COL: 1, // A sütunu
  NUM_COLS: 8, // A..H
};

// ============================================================================
// TOOLS — LLM function declarations
// ============================================================================

/**
 * `category`/`event`/`major_purchase` ve serbest metin alanlarının şeması; iki
 * ekleme aracı (add_expenses elemanı, add_installment_expense) aynı alanları paylaşır.
 */
function llmOrtakAlanSemasi_(aktifAdlar) {
  return {
    category: {
      type: "STRING",
      enum: aktifAdlar,
      description: "Exactly one leaf category name; never a group name.",
    },
    merchant: {
      type: "STRING",
      description: "Optional. Specific business name, Turkish suffixes removed.",
    },
    item: {
      type: "STRING",
      description: "Optional. Concrete product/item bought.",
    },
    note: {
      type: "STRING",
      description:
        "Optional. Relevant extra info that fits no other field. Omit if none.",
    },
    event: {
      type: "STRING",
      enum: OLAYLAR,
      description: "Optional life event; omit unless stated or clearly implied.",
    },
    major_purchase: {
      type: "BOOLEAN",
      description:
        "Optional. true only for durable-asset purchases per the rules.",
    },
  };
}

/**
 * LLM'e her istekte gönderilen fonksiyon şemaları. Kategori enum'u `Kategoriler`
 * sekmesinden gelen aktif yapraklardır (bu yüzden sabit değil fonksiyon). Tool/
 * parametre adları ve description'lar İNGİLİZCE (Türkçe bitişik adlar modelde
 * bozuluyordu); `category`/`event` enum değerleri TÜRKÇE (sheet'e literal yazılır).
 * Kurallar systemInstruction'da (LLM.js) TEK yerde tutulur. Türkçe iç adlara
 * çeviri: LLM.js > FUNCTION_MAP.
 * @param {{aktifAdlar:Array<string>}} katalog kategoriKatalogu_() sonucu
 * @return {Array<Object>}
 */
function llmToolsOlustur_(katalog) {
  var ortak = llmOrtakAlanSemasi_(katalog.aktifAdlar);
  var kalemOzellikleri = {
    amount: {
      type: "NUMBER",
      description: "Amount in TL as a plain number (e.g. 150).",
    },
    date: {
      type: "STRING",
      description:
        "Absolute date YYYY-MM-DD, resolved against the message time. " +
        "Omit only if the user gave no date (today is then used).",
    },
  };
  Object.keys(ortak).forEach(function (k) {
    kalemOzellikleri[k] = ortak[k];
  });

  var taksitOzellikleri = {
    amount: {
      type: "NUMBER",
      description:
        "Amount in TL as stated by the user; its meaning is given by amount_type.",
    },
    amount_type: {
      type: "STRING",
      enum: ["TOTAL", "PER_INSTALLMENT"],
      description:
        "TOTAL if amount is the whole price, PER_INSTALLMENT if it is one installment.",
    },
    installment_count: {
      type: "NUMBER",
      description: "Number of installments, at least 2.",
    },
    first_date: {
      type: "STRING",
      description:
        "Date of the first installment, absolute YYYY-MM-DD, resolved like the expenses[].date field.",
    },
  };
  Object.keys(ortak).forEach(function (k) {
    taksitOzellikleri[k] = ortak[k];
  });

  return [
    {
      name: "add_expenses",
      description:
        "Record one or more expense items in a SINGLE call: put EVERY expense of the " +
        "message in the `expenses` array, one element per item (a single expense = a " +
        "one-element array). Include only items whose amount, date and category are " +
        "unambiguous; for the others do not add an element and ask the user (in Turkish).",
      parameters: {
        type: "OBJECT",
        properties: {
          expenses: {
            type: "ARRAY",
            description: "One element per expense item, in the order they appear.",
            items: {
              type: "OBJECT",
              properties: kalemOzellikleri,
              required: ["amount", "category"],
            },
          },
        },
        required: ["expenses"],
      },
    },
    {
      name: "add_installment_expense",
      description:
        "Add ONE purchase paid in installments; the code splits it into rows, do NOT " +
        "compute dates or amounts yourself. Call only when amount, amount_type, " +
        "installment_count and category are unambiguous; otherwise ask the user (in Turkish).",
      parameters: {
        type: "OBJECT",
        properties: taksitOzellikleri,
        required: ["amount", "amount_type", "installment_count", "category"],
      },
    },
    {
      name: "get_recent_expenses",
      description: "List the most recently added expenses.",
      parameters: {
        type: "OBJECT",
        properties: {
          count: {
            type: "NUMBER",
            description: "How many to list. Optional, default 5.",
          },
        },
        required: [],
      },
    },
    {
      name: "sum_recent_expenses",
      description: "Sum the amounts of the N most recently added expenses.",
      parameters: {
        type: "OBJECT",
        properties: {
          count: {
            type: "NUMBER",
            description: "How many recent expenses to sum.",
          },
        },
        required: ["count"],
      },
    },
  ];
}
