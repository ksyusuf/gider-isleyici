/**
 * ============================================================================
 * Gider İşleyici — Kategori Kataloğu (`Kategoriler` sekmesi, çalışma anında tek kaynak)
 * ============================================================================
 * Prompt'taki kategori tanımları, LLM şemasındaki `category` enum'u ve
 * `Expenses.js > dogrulaKategori_` AYNI okumayı paylaşır. Sekme kurulumda
 * `Kurulum.js > KATEGORI_TOHUM` ile doldurulur; sonrasında kullanıcı sekmeden
 * düzenler (tanım, Aktif, Sıra). Yaprak adları kalıcıdır.
 *
 * Sonuç aynı execution içinde global bir değişkende tutulur (CacheService yok).
 * Hata durumunda `httpStatus`'suz Türkçe hata fırlatılır → geçici sayılır ve
 * mesaj retry'a girer, kaybolmaz.
 */

/** Sekmenin başlık satırı (1. satır) beklenen sütun adları. */
const KATEGORI_BASLIKLARI = [
  "Yaprak",
  "Grup",
  "Kısa Tanım",
  "Dahil",
  "Hariç",
  "Örnekler",
  "Aktif",
  "Sıra",
];

var kategoriKatalogOnbellek_ = null;

/**
 * `Kategoriler` sekmesini okur.
 * @return {{yapraklar:Array<Object>, aktifAdlar:Array<string>, gruplar:Array<string>}}
 *   yapraklar: yalnızca AKTİF olanlar, `Sıra`'ya göre (sırasız olanlar sayfa sırasıyla sona).
 */
function kategoriKatalogu_() {
  if (kategoriKatalogOnbellek_) {
    return kategoriKatalogOnbellek_;
  }
  var sheet = getTargetSpreadsheet_().getSheetByName(KATEGORI_SAYFA_ADI);
  if (!sheet) {
    throw new Error(
      "'" + KATEGORI_SAYFA_ADI + "' sekmesi bulunamadı; önce kurulumKategorizasyonUygula() çalıştırılmalı.",
    );
  }
  var degerler = sheet.getDataRange().getValues();
  var baslik = (degerler[0] || []).map(function (b) {
    return String(b).trim();
  });
  var kolon = {};
  KATEGORI_BASLIKLARI.forEach(function (ad) {
    kolon[ad] = baslik.indexOf(ad);
    if (kolon[ad] === -1) {
      throw new Error("'" + KATEGORI_SAYFA_ADI + "' sekmesinde '" + ad + "' başlığı yok.");
    }
  });

  var yapraklar = [];
  for (var i = 1; i < degerler.length; i++) {
    var r = degerler[i];
    var ad = String(r[kolon["Yaprak"]]).trim();
    var aktif = r[kolon["Aktif"]];
    if (!ad || !(aktif === true || String(aktif).toUpperCase() === "TRUE")) {
      continue;
    }
    var sira = Number(r[kolon["Sıra"]]);
    yapraklar.push({
      ad: ad,
      grup: String(r[kolon["Grup"]]).trim(),
      kisaTanim: String(r[kolon["Kısa Tanım"]]).trim(),
      dahil: String(r[kolon["Dahil"]]).trim(),
      haric: String(r[kolon["Hariç"]]).trim(),
      ornekler: String(r[kolon["Örnekler"]]).trim(),
      sira: r[kolon["Sıra"]] === "" || !isFinite(sira) ? Infinity : sira,
      sayfaSirasi: i,
    });
  }
  if (yapraklar.length === 0) {
    throw new Error("'" + KATEGORI_SAYFA_ADI + "' sekmesinde aktif kategori yok.");
  }
  yapraklar.sort(function (a, b) {
    return a.sira - b.sira || a.sayfaSirasi - b.sayfaSirasi;
  });

  var gruplar = [];
  yapraklar.forEach(function (y) {
    if (gruplar.indexOf(y.grup) === -1) {
      gruplar.push(y.grup);
    }
  });
  kategoriKatalogOnbellek_ = {
    yapraklar: yapraklar,
    aktifAdlar: yapraklar.map(function (y) {
      return y.ad;
    }),
    gruplar: gruplar,
  };
  return kategoriKatalogOnbellek_;
}
