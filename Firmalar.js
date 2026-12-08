/**
 * ============================================================================
 * Gider İşleyici — Firma Tanıma (bilinen firma listesi + aday seçimi)
 * ============================================================================
 * Ana tablonun son FIRMA_SATIR_SAYISI satırındaki firma adları (F) ve en sık
 * kategorisi (G) Script Properties'te tarihli bir önbellekte tutulur
 * (`FIRMA_LISTESI`). Normal istek yalnızca Properties okur; kayıt yoksa ya da
 * FIRMA_BAYAT_MS'den eskiyse listeyi tablodan tembel olarak yeniler (periyodik
 * trigger YOK). Her istekte `firmaAdaylari_` mesaja göre en fazla 5 firma seçer
 * ve yalnız onlar prompt'a girer. Firma akışı mesajı ASLA hataya düşürmez.
 *
 * Kayıt biçimi (Property değeri): 1. satır ISO tarih, sonraki her satır `Ad\tKategori`.
 */

const FIRMA_LISTESI_KEY = "FIRMA_LISTESI";
const FIRMA_SATIR_SAYISI = 800;
const FIRMA_BAYAT_MS = 14 * 24 * 60 * 60 * 1000;
const FIRMA_MAX_ADAY = 5;
/** Script Properties değer başına 9 KB sınırı; güvenlik payıyla. */
const FIRMA_KAYIT_MAX_KARAKTER = 8000;

/**
 * Property'den kayıtlı listeyi OKUR (yazmaz; Teshis.js de kullanır).
 * @return {?{tarih:Date, firmalar:Array<{ad:string, kategori:string}>, karakter:number}}
 */
function firmaListesiOku_() {
  var ham = PropertiesService.getScriptProperties().getProperty(FIRMA_LISTESI_KEY);
  if (!ham) {
    return null;
  }
  var satirlar = ham.split("\n");
  var tarih = new Date(satirlar[0]);
  if (isNaN(tarih.getTime())) {
    return null;
  }
  var firmalar = satirlar.slice(1).filter(Boolean).map(function (s) {
    var p = s.split("\t");
    return { ad: p[0], kategori: p[1] || "" };
  });
  return { tarih: tarih, firmalar: firmalar, karakter: ham.length };
}

/**
 * Ana tablonun son FIRMA_SATIR_SAYISI satırından benzersiz firmaları + en sık
 * kategoriyi üretir (tablo tarihe göre azalan sıralı → en yeni satırlar üstte).
 * Eşitlikte tabloda önce görünen kategori kazanır. Boyut sınırını aşan kısım
 * (daha eski firmalar) kırpılır.
 * @return {Array<{ad:string, kategori:string}>}
 */
function firmaListesiTablodanUret_() {
  var sheet = getTargetSheet_(getTargetSpreadsheet_());
  var son = sheet.getLastRow();
  if (son < SHEET_LAYOUT.START_ROW) {
    return [];
  }
  var adet = Math.min(FIRMA_SATIR_SAYISI, son - SHEET_LAYOUT.START_ROW + 1);
  var satirlar = sheet
    .getRange(SHEET_LAYOUT.START_ROW, SHEET_LAYOUT.START_COL + 2, adet, 2)
    .getValues(); // C (firma), D (tür)
  var sira = [];
  var sayac = {}; // ad -> {kategori: adet}
  var ilkGorulen = {}; // ad -> {kategori: ilk satır indeksi}
  satirlar.forEach(function (r, i) {
    var ad = String(r[0]).trim();
    var kat = String(r[1]).trim();
    if (!ad) {
      return;
    }
    if (!sayac[ad]) {
      sayac[ad] = {};
      ilkGorulen[ad] = {};
      sira.push(ad);
    }
    sayac[ad][kat] = (sayac[ad][kat] || 0) + 1;
    if (ilkGorulen[ad][kat] === undefined) {
      ilkGorulen[ad][kat] = i;
    }
  });
  var firmalar = [];
  var toplam = 30; // tarih satırı payı
  for (var k = 0; k < sira.length; k++) {
    var a = sira[k];
    var enIyi = "";
    Object.keys(sayac[a]).forEach(function (kat) {
      if (
        enIyi === "" ||
        sayac[a][kat] > sayac[a][enIyi] ||
        (sayac[a][kat] === sayac[a][enIyi] && ilkGorulen[a][kat] < ilkGorulen[a][enIyi])
      ) {
        enIyi = kat;
      }
    });
    toplam += a.length + enIyi.length + 2;
    if (toplam > FIRMA_KAYIT_MAX_KARAKTER) {
      log_("firma.liste-kirpildi", { alinan: firmalar.length, toplam: sira.length });
      break;
    }
    firmalar.push({ ad: a, kategori: enIyi });
  }
  return firmalar;
}

/**
 * Listeyi tablodan yenileyip Property'ye yazar. Editörden elle de çalıştırılabilir.
 * @return {number} yazılan firma adedi
 */
function firmaListesiniYenile() {
  var firmalar = firmaListesiTablodanUret_();
  var kayit = [new Date().toISOString()]
    .concat(
      firmalar.map(function (f) {
        return f.ad + "\t" + f.kategori;
      }),
    )
    .join("\n");
  PropertiesService.getScriptProperties().setProperty(FIRMA_LISTESI_KEY, kayit);
  console.log("[firmaListesiniYenile] " + firmalar.length + " firma, " + kayit.length + " karakter");
  return firmalar.length;
}

/**
 * Bilinen firma listesi (kayıt yoksa/bayatsa tembel yenileme). Hata olursa eski
 * listeyle, o da yoksa boş listeyle devam eder; asla fırlatmaz.
 * @return {Array<{ad:string, kategori:string}>}
 */
function firmaKatalogu_() {
  var kayit = null;
  try {
    kayit = firmaListesiOku_();
    if (!kayit || Date.now() - kayit.tarih.getTime() > FIRMA_BAYAT_MS) {
      firmaListesiniYenile();
      kayit = firmaListesiOku_();
    }
  } catch (err) {
    logHata_("firma.katalog", err);
  }
  return kayit ? kayit.firmalar : [];
}

/** Eşleşme için küçültür ve harf/rakam dışından kelimelere ayırır. */
function firmaKelimeleri_(metin) {
  return String(metin)
    .toLocaleLowerCase("tr-TR")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/**
 * Mesaja göre en olası en fazla FIRMA_MAX_ADAY firmayı seçer (saf fonksiyon).
 * Firmanın İLK kelimesi (≥3 harf) bir mesaj kelimesinin öneki ise aday olur
 * (`kotondan`.startsWith(`koton`)); puan = önek uzunluğu, firmanın diğer
 * kelimeleri de mesajda öneklenmişse kelime başına +10. Eşitlikte listedeki sıra.
 * Bulanık eşleşme/takma ad yok.
 * @param {string} mesaj
 * @param {Array<{ad:string, kategori:string}>} liste
 * @return {Array<{ad:string, kategori:string}>}
 */
function firmaAdaylari_(mesaj, liste) {
  var mesajKelimeleri = firmaKelimeleri_(mesaj);
  var oneklenmis = function (kelime) {
    return mesajKelimeleri.some(function (m) {
      return m.indexOf(kelime) === 0;
    });
  };
  var puanli = [];
  liste.forEach(function (f, sira) {
    var k = firmaKelimeleri_(f.ad);
    if (k.length === 0 || k[0].length < 3 || !oneklenmis(k[0])) {
      return;
    }
    var puan = k[0].length;
    k.slice(1).forEach(function (diger) {
      if (oneklenmis(diger)) {
        puan += 10;
      }
    });
    puanli.push({ firma: f, puan: puan, sira: sira });
  });
  puanli.sort(function (a, b) {
    return b.puan - a.puan || a.sira - b.sira;
  });
  return puanli.slice(0, FIRMA_MAX_ADAY).map(function (p) {
    return p.firma;
  });
}
