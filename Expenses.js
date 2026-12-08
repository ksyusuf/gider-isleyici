/**
 * ============================================================================
 * Gider İşleyici — Harcama Verisi: Sheets Erişimi ve İş Mantığı
 * ============================================================================
 * Google Sheets D:K sütunlarına (TARİH, TUTAR, FİRMA, TÜR, MALZEME, AÇIKLAMA,
 * OLAY, BÜYÜK ALIM) okuma/yazma yapan yardımcı fonksiyonlar ve LLM'in çağıracağı asıl iş
 * mantığı fonksiyonları (harcamaEkle, sonHarcamalariGetir, sonHarcamalariTopla)
 * burada tutulur.
 *
 * İlgili diğer dosyalar:
 *   - Config.js: CONFIG, SHEET_LAYOUT, OLAYLAR, llmToolsOlustur_ (LLM function declarations)
 *   - Kategoriler.js: kategoriKatalogu_ (kategori doğrulaması)
 *   - Main.js: LLM/Telegram entegrasyonu, doPost giriş noktası, FUNCTION_MAP
 */

// ============================================================================
// Sheets erişim yardımcıları
// ============================================================================

/**
 * Hedef spreadsheet'i döndürür. Test modunda (Script Properties: TEST_MODE=true)
 * prod tabloya dokunmamak için ayrı bir test spreadsheet ID'si kullanılır.
 * @return {GoogleAppsScript.Spreadsheet.Spreadsheet}
 */
function getTargetSpreadsheet_() {
  if (CONFIG.testMode) {
    if (!CONFIG.testSpreadsheetId) {
      throw new Error(
        "TEST_MODE aktif ama Script Properties içinde TEST_SPREADSHEET_ID tanımlı değil.",
      );
    }
    log_("sheets.hedef", { mod: "TEST", id: CONFIG.testSpreadsheetId });
    return SpreadsheetApp.openById(CONFIG.testSpreadsheetId);
  }

  var aktif = SpreadsheetApp.getActiveSpreadsheet();
  if (!aktif) {
    // Script bir Google Sheets dosyasına bağlı (container-bound) değilse
    // getActiveSpreadsheet() null döner. Aksi halde bir satır aşağıda
    // anlaşılması zor bir "null.getSheetByName" TypeError'ı alınırdı.
    throw new Error(
      "Aktif spreadsheet bulunamadı: bu Apps Script projesi bir Google Sheets " +
        "dosyasına bağlı değil (standalone). Script'i tablonun Uzantılar > Apps " +
        "Script menüsünden açın ya da TEST_MODE=true + TEST_SPREADSHEET_ID kullanın.",
    );
  }
  log_("sheets.hedef", { mod: "PROD", id: aktif.getId() });
  return aktif;
}

/**
 * Ana harcama sayfasını (tab) döndürür: yalnızca ANA_SAYFA_ADI adıyla aranır,
 * ilk sekmeye düşülmez (yeni sekmeler eklense de yanlış sayfaya yazılmaz).
 * @param {GoogleAppsScript.Spreadsheet.Spreadsheet} spreadsheet
 * @return {GoogleAppsScript.Spreadsheet.Sheet}
 */
function getTargetSheet_(spreadsheet) {
  var sheet = spreadsheet.getSheetByName(ANA_SAYFA_ADI);
  if (!sheet) {
    throw new Error("'" + ANA_SAYFA_ADI + "' adında bir sayfa bulunamadı.");
  }
  return sheet;
}

/**
 * SHEET_LAYOUT.START_ROW'dan başlayarak TARİH sütununda ilk boş satırı bulur.
 * Orijinal Sheets REST API'nin "append" davranışının yerel karşılığıdır.
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sheet
 * @return {number} 1-indeksli satır numarası
 */
function findNextDataRow_(sheet) {
  var startRow = SHEET_LAYOUT.START_ROW;
  var lastRow = sheet.getLastRow();
  if (lastRow < startRow) {
    return startRow;
  }
  var values = sheet
    .getRange(startRow, SHEET_LAYOUT.START_COL, lastRow - startRow + 1, 1)
    .getValues();
  for (var i = 0; i < values.length; i++) {
    if (values[i][0] === "" || values[i][0] === null) {
      log_("sheets.hedefSatir", { satir: startRow + i, sebep: "ilk-bos-hucre" });
      return startRow + i;
    }
  }
  log_("sheets.hedefSatir", { satir: lastRow + 1, sebep: "blok-sonu" });
  return lastRow + 1;
}

/**
 * SHEET_LAYOUT.START_ROW'dan lastRow'a kadar olan veri bloğunu TARİH sütununa
 * göre azalan sıralar (orijinal Python akışındaki sortRange batchUpdate'in karşılığı).
 * En güncel tarih her zaman en üstte kalır.
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sheet
 * @param {number} lastRow
 */
function sortByDateDescending_(sheet, lastRow) {
  var startRow = SHEET_LAYOUT.START_ROW;
  if (lastRow <= startRow) {
    return;
  }
  var numCols = Math.max(
    sheet.getLastColumn(),
    SHEET_LAYOUT.START_COL + SHEET_LAYOUT.NUM_COLS - 1,
  );
  var range = sheet.getRange(startRow, 1, lastRow - startRow + 1, numCols);
  range.sort({ column: SHEET_LAYOUT.START_COL, ascending: false });
}

/**
 * "YYYY-MM-DD" metnini yerel bir Date nesnesine çevirir. Öğlen saatine (12:00)
 * sabitlenir; bunun nedeni, gece yarısına yakın saatlerde olası DST/UTC
 * kaymasının tarihi bir gün geriye/ileriye kaydırmasını önlemektir.
 * @param {string} tarihStr "YYYY-MM-DD" formatında ya da boş.
 * @return {Date}
 */
function parseTarih_(tarihStr) {
  if (!tarihStr) {
    return new Date();
  }
  var parcalar = tarihStr.split("-");
  if (parcalar.length !== 3) {
    return new Date();
  }
  var yil = parseInt(parcalar[0], 10);
  var ay = parseInt(parcalar[1], 10);
  var gun = parseInt(parcalar[2], 10);
  if (!isFinite(yil) || !isFinite(ay) || !isFinite(gun)) {
    return new Date();
  }
  return new Date(yil, ay - 1, gun, 12, 0, 0);
}

/**
 * Verilen metni kelime kelime baş harfi büyük biçime çevirir (orijinal Python
 * akışındaki .capitalize() davranışının karşılığı).
 * @param {string} text
 * @return {string}
 */
function harfBuyukYap_(text) {
  if (!text) {
    return "";
  }
  return text
    .toString()
    .trim()
    .split(/\s+/)
    .map(function (kelime) {
      return (
        kelime.charAt(0).toLocaleUpperCase("tr") +
        kelime.slice(1).toLocaleLowerCase("tr")
      );
    })
    .join(" ");
}

/**
 * Tutarı Türkiye yerel ayarına göre biçimlendirir: binlik ayracı ".",
 * ondalık ayracı "," (ör. 1234.5 -> "1.234,50"). Telegram'a dönen TÜM
 * parasal gösterimlerde (`toFixed(2)` yerine) kullanılır.
 * @param {number} tutar
 * @return {string}
 */
function paraFormatla_(tutar) {
  return Number(tutar).toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * `date` tarihine `ay` ay ekler. Hedef ayda `date`'in günü yoksa (ör. 31 Ocak
 * + 1 ay → Şubat'ta 31 yok) o ayın SON gününe çeker (kullanıcı kararı — bkz.
 * apps-script/CLAUDE.md, taksitli harcama tasarımı). `new Date(y, m+1, 0)`
 * tekniği "m ayının son günü"nü verir; JS Date ay taşmasını (ör. 13 → bir
 * sonraki yılın 1. ayı) kendiliğinden doğru normalize eder.
 * @param {Date} date
 * @param {number} ay
 * @return {Date}
 */
function ayEkle_(date, ay) {
  var yil = date.getFullYear();
  var hedefAyIndex = date.getMonth() + ay;
  var hedefAyinSonGunu = new Date(yil, hedefAyIndex + 1, 0).getDate();
  var hedefGun = Math.min(date.getDate(), hedefAyinSonGunu);
  return new Date(yil, hedefAyIndex, hedefGun, 12, 0, 0);
}

/**
 * Tutarın pozitif, geçerli bir sayı olduğunu doğrular.
 * @param {number} tutar
 */
function dogrulaTutar_(tutar) {
  if (!isFinite(tutar) || tutar <= 0) {
    throw new Error("Geçersiz tutar: harcama tutarı pozitif bir sayı olmalı.");
  }
}

/**
 * `tur`un `Kategoriler` sekmesindeki AKTİF yaprak adlarından biriyle BİREBİR
 * (`===`) eşleştiğini doğrular. Üçüncü zorlama katmanı (enum + prompt'a ek):
 * modelin şemaya/prompta uyacağına güvenilmez. Kategoriye harf normalizasyonu
 * UYGULANMAZ ("Tören ve Organizasyon" gibi adlar bozulurdu).
 * @param {string} tur
 */
function dogrulaKategori_(tur) {
  var adlar = kategoriKatalogu_().aktifAdlar;
  if (adlar.indexOf(tur) === -1) {
    throw new Error(
      "Geçersiz kategori: '" +
        tur +
        "'. Kategori şu listeden biri olmalı: " +
        adlar.join(", ") +
        ".",
    );
  }
}

/**
 * Olay verilmişse OLAYLAR'dan biriyle birebir eşleştiğini doğrular; boşsa "" döner.
 * @param {*} olay
 * @return {string}
 */
function dogrulaOlay_(olay) {
  var o = (olay || "").toString().trim();
  if (o && OLAYLAR.indexOf(o) === -1) {
    throw new Error(
      "Geçersiz olay: '" + o + "'. Olay şu listeden biri olmalı: " + OLAYLAR.join(", ") + ".",
    );
  }
  return o;
}

/** Büyük Alım bayrağını boolean'a çevirir (yalnızca açıkça true ise true). */
function buyukAlimMi_(deger) {
  return deger === true || deger === "true";
}

/** Onay metnine eklenen Olay / Büyük Alım etiketleri (yalnızca dolu olanlar). */
function ekEtiketler_(olay, buyukAlim) {
  return (olay ? " · 🎉 " + olay : "") + (buyukAlim ? " · 🏷️ Büyük alım" : "");
}

/**
 * Tek bir harcama satırını hedef sayfada ilk boş satıra yazar ve tabloyu
 * tarihe göre azalan sıralar. `harcamaEkle` ve `taksitliHarcamaEkle`
 * arasında paylaşılan ortak yazma mantığı.
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sheet
 * @param {Array<*>} satirDegerleri [tarihDate, tutar, firma, tur, malzeme, aciklama, olay, buyukAlim]
 * @return {number} Yazılan satırın 1-indeksli numarası.
 */
function satirYaz_(sheet, satirDegerleri) {
  var hedefSatir = findNextDataRow_(sheet);
  sheet
    .getRange(hedefSatir, SHEET_LAYOUT.START_COL, 1, SHEET_LAYOUT.NUM_COLS)
    .setValues([satirDegerleri]);
  var sonSatir = Math.max(sheet.getLastRow(), hedefSatir);
  sortByDateDescending_(sheet, sonSatir);
  return hedefSatir;
}

/**
 * adet parametresini güvenli bir pozitif tam sayıya normalize eder.
 * @param {*} adet
 * @return {number}
 */
function normalizeAdet_(adet) {
  var n = Number(adet);
  if (!isFinite(n) || n <= 0) {
    return 5;
  }
  return Math.floor(n);
}

/**
 * Veri bloğunun en üstünden (en güncel tarihli) en fazla `adet` satırı okur.
 * @param {GoogleAppsScript.Spreadsheet.Sheet} sheet
 * @param {number} adet
 * @return {Array<Array<*>>}
 */
function readTopRows_(sheet, adet) {
  var startRow = SHEET_LAYOUT.START_ROW;
  var lastRow = sheet.getLastRow();
  if (lastRow < startRow) {
    return [];
  }
  var mevcutSatirSayisi = lastRow - startRow + 1;
  var okunacakSatir = Math.min(adet, mevcutSatirSayisi);
  return sheet
    .getRange(
      startRow,
      SHEET_LAYOUT.START_COL,
      okunacakSatir,
      SHEET_LAYOUT.NUM_COLS,
    )
    .getValues();
}

// ============================================================================
// İş mantığı fonksiyonları
// ============================================================================

/**
 * Yeni bir harcama satırı ekler ve tabloyu tarihe göre azalan sıralar.
 * @param {{tutar:number, kategori:string, aciklama?:string, tarih?:string, firma?:string, malzeme?:string, olay?:string, buyukAlim?:boolean}} args
 * @return {string} Kullanıcıya gösterilecek onay metni.
 */
function harcamaEkle(args) {
  args = args || {};

  var tutar = Number(args.tutar);
  dogrulaTutar_(tutar);

  var kategoriGirdi = (args.kategori || "").toString().trim();
  if (!kategoriGirdi) {
    throw new Error("Kategori/tür bilgisi eksik.");
  }

  var tarihDate = parseTarih_(args.tarih);
  // Firma olduğu gibi (trim) yazılır: model bilinen firma listesindeki yazımı verir.
  var firma = (args.firma || "").toString().trim();
  var tur = kategoriGirdi;
  dogrulaKategori_(tur);
  var olay = dogrulaOlay_(args.olay);
  var buyukAlim = buyukAlimMi_(args.buyukAlim);

  var malzeme = args.malzeme ? harfBuyukYap_(args.malzeme) : "";
  var aciklama = harfBuyukYap_(args.aciklama || "");

  log_("harcamaEkle.cozumlenen", {
    tutar: tutar,
    tur: tur,
    tarih: Utilities.formatDate(tarihDate, TIME_ZONE, "yyyy-MM-dd"),
    firma: firma,
    malzeme: malzeme,
    aciklama: aciklama,
    olay: olay,
    buyukAlim: buyukAlim,
  });

  var t0 = Date.now();
  var spreadsheet = getTargetSpreadsheet_();
  var sheet = getTargetSheet_(spreadsheet);
  var hedefSatir = satirYaz_(sheet, [
    tarihDate,
    tutar,
    firma,
    tur,
    malzeme,
    aciklama,
    olay,
    buyukAlim,
  ]);
  log_("harcamaEkle.bitti", { satir: hedefSatir, sureMs: Date.now() - t0 });

  var tarihEtiketi = Utilities.formatDate(tarihDate, TIME_ZONE, "dd.MM.yyyy");
  var ozet =
    "✅ " + paraFormatla_(tutar) + " ₺ - " + tur + " (" + tarihEtiketi + ")";
  if (aciklama) {
    ozet += " - " + aciklama;
  }
  return ozet + ekEtiketler_(olay, buyukAlim);
}

/**
 * En son eklenen (tablonun en üstündeki) N harcamayı okunabilir metne çevirir.
 * @param {{adet?:number}} args
 * @return {string}
 */
function sonHarcamalariGetir(args) {
  args = args || {};
  var adet = normalizeAdet_(args.adet);

  var spreadsheet = getTargetSpreadsheet_();
  var sheet = getTargetSheet_(spreadsheet);
  var satirlar = readTopRows_(sheet, adet);
  log_("sonHarcamalariGetir", { istenen: adet, okunan: satirlar.length });

  if (satirlar.length === 0) {
    return "Henüz kayıtlı harcama yok.";
  }

  var satirMetinleri = satirlar.map(function (row) {
    var tarih = Utilities.formatDate(new Date(row[0]), TIME_ZONE, "dd.MM.yyyy");
    var tutar = paraFormatla_(Number(row[1] || 0));
    var tur = row[3] || "-";
    var aciklama = row[5] || "";
    var olay = row[6] || "";
    var satir = "📅 " + tarih + " | 💰 " + tutar + " ₺ | " + tur;
    if (olay) {
      satir += " | 🎉 " + olay;
    }
    if (aciklama) {
      satir += " | " + aciklama;
    }
    return satir;
  });

  return "Son " + satirlar.length + " harcama:\n" + satirMetinleri.join("\n");
}

/**
 * En son eklenen N harcamanın toplam tutarını hesaplar.
 * @param {{adet:number}} args
 * @return {string}
 */
function sonHarcamalariTopla(args) {
  args = args || {};
  var adet = normalizeAdet_(args.adet);

  var spreadsheet = getTargetSpreadsheet_();
  var sheet = getTargetSheet_(spreadsheet);
  var satirlar = readTopRows_(sheet, adet);
  log_("sonHarcamalariTopla", { istenen: adet, okunan: satirlar.length });

  if (satirlar.length === 0) {
    return "Henüz kayıtlı harcama yok.";
  }

  var toplam = satirlar.reduce(function (acc, row) {
    return acc + Number(row[1] || 0);
  }, 0);

  return (
    "Son " +
    satirlar.length +
    " harcamanın toplamı: " +
    paraFormatla_(toplam) +
    " ₺"
  );
}

/**
 * Taksitli bir harcamayı `taksitSayisi` kadar ayrı satıra böler: her satır
 * ilgili ayın aynı gününde (ay sonu çakışmasında `ayEkle_` ile o ayın son
 * gününe çekilir) ve açıklamasında "k/N" etiketiyle yazılır. Taksit
 * matematiği (tutar bölme, tarih hesaplama, numaralandırma) KASITLI olarak
 * kodda yapılır, LLM'e bırakılmaz — modelin çok adımlı aritmetikte
 * (N kez ay ekleme, doğru sıralama) hata yapma riski yüksektir.
 * Olay / Büyük Alım her taksit satırına aynen kopyalanır.
 * @param {{tutar:number, tutarTipi:string, taksitSayisi:number, kategori:string, ilkTarih?:string, firma?:string, malzeme?:string, aciklama?:string, olay?:string, buyukAlim?:boolean}} args
 * @return {string} Tüm taksitleri özetleyen TEK bir onay metni.
 */
function taksitliHarcamaEkle(args) {
  args = args || {};

  var tutar = Number(args.tutar);
  dogrulaTutar_(tutar);

  var tutarTipi = (args.tutarTipi || "").toString().trim().toUpperCase();
  if (tutarTipi !== "TOPLAM" && tutarTipi !== "TAKSIT_BASI") {
    throw new Error(
      "Geçersiz tutarTipi: '" +
        args.tutarTipi +
        "'. 'TOPLAM' ya da 'TAKSIT_BASI' olmalı.",
    );
  }

  var taksitSayisi = Math.floor(Number(args.taksitSayisi));
  if (!isFinite(taksitSayisi) || taksitSayisi < 2) {
    throw new Error("Geçersiz taksitSayisi: en az 2 olmalı.");
  }

  var kategoriGirdi = (args.kategori || "").toString().trim();
  if (!kategoriGirdi) {
    throw new Error("Kategori/tür bilgisi eksik.");
  }
  var tur = kategoriGirdi;
  dogrulaKategori_(tur);
  var olay = dogrulaOlay_(args.olay);
  var buyukAlim = buyukAlimMi_(args.buyukAlim);

  var ilkTarihDate = parseTarih_(args.ilkTarih);
  var firma = (args.firma || "").toString().trim();
  var malzeme = args.malzeme ? harfBuyukYap_(args.malzeme) : "";
  var kullaniciAciklamasi = harfBuyukYap_(args.aciklama || "");

  var birTaksitTutari = tutarTipi === "TOPLAM" ? tutar / taksitSayisi : tutar;
  birTaksitTutari = Math.round(birTaksitTutari * 100) / 100;
  var toplamTutar =
    tutarTipi === "TOPLAM" ? tutar : birTaksitTutari * taksitSayisi;

  log_("taksitliHarcamaEkle.cozumlenen", {
    tutar: tutar,
    tutarTipi: tutarTipi,
    taksitSayisi: taksitSayisi,
    birTaksitTutari: birTaksitTutari,
    tur: tur,
    ilkTarih: Utilities.formatDate(ilkTarihDate, TIME_ZONE, "yyyy-MM-dd"),
  });

  var t0 = Date.now();
  var spreadsheet = getTargetSpreadsheet_();
  var sheet = getTargetSheet_(spreadsheet);

  var taksitler = [];
  for (var i = 0; i < taksitSayisi; i++) {
    var taksitTarihi = ayEkle_(ilkTarihDate, i);
    var etiket = i + 1 + "/" + taksitSayisi;
    var aciklama = kullaniciAciklamasi
      ? kullaniciAciklamasi + " (" + etiket + ")"
      : "(" + etiket + ")";
    satirYaz_(sheet, [
      taksitTarihi,
      birTaksitTutari,
      firma,
      tur,
      malzeme,
      aciklama,
      olay,
      buyukAlim,
    ]);
    taksitler.push({ etiket: etiket, tarih: taksitTarihi });
  }

  log_("taksitliHarcamaEkle.bitti", {
    yazilanSatir: taksitler.length,
    sureMs: Date.now() - t0,
  });

  var ozetBasligi =
    "✅ Taksitli harcama eklendi: " +
    tur +
    ", " +
    taksitSayisi +
    " taksit, taksit başı " +
    paraFormatla_(birTaksitTutari) +
    " ₺ (toplam " +
    paraFormatla_(toplamTutar) +
    " ₺)" +
    ekEtiketler_(olay, buyukAlim);
  var taksitMetinleri = taksitler.map(function (t) {
    return (
      t.etiket +
      " — " +
      Utilities.formatDate(t.tarih, TIME_ZONE, "dd.MM.yyyy")
    );
  });

  return ozetBasligi + "\n" + taksitMetinleri.join("\n");
}
