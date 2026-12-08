/**
 * ============================================================================
 * Gider İşleyici — Kategorizasyon v2 Kurulum Fonksiyonları (editörden elle çalıştırılır)
 * ============================================================================
 * Giriş noktaları (argümansız):
 *   kurulumKategorizasyonKuru()      kuru çalıştırma: HİÇBİR ŞEY YAZMAZ, yapılacakları listeler
 *   kurulumKategorizasyonUygula()    yedek (ss.copy) + tüm kurulum
 *   kurulumTakvimUzat()              Takvim'i TAKVIM_HEDEF_BITIS_YILI'na kadar tamamlar
 *   kurulumDogrulamalariYenile()     yalnızca veri doğrulamalarını yeniden kurar
 *
 * Ana tablo düzeni: eski düzen başlık D2:I2 / veri D3'ten, yeni düzen başlık A1:F1 /
 * veri A2'den (SHEET_LAYOUT). `tasima` adımı eski düzeni, A:C ve 1. satır BOŞSA, bu
 * sütun/satırları silerek yeni düzene çevirir (veri değerleri aynen korunur; öncesi/sonrası
 * karşılaştırılır). A:C ya da 1. satır doluysa kurulum DURUR. Eski düzenli bot kodu
 * taşımadan sonra yanlış sütuna yazar: kurulumdan hemen sonra deploy edin, arada mesaj atmayın.
 * Güvence: `telegram_queue`'ya yazılmaz; başlık uyuşmazlığında / yeni sütunlar (Olay, Büyük
 * Alım) doluyken kurulum DURUR. Idempotent: var olan sekme yeniden oluşturulmaz, tohum yalnızca
 * eksik yaprakları ekler. Yeni sekmeler sona eklenir. Yalnızca SpreadsheetApp ve Intl kullanılır.
 * Görünüm (başlık rengi #7030a0, yazı tipi Nunito) `gorunum` adımında uygulanır.
 * Formüller `setFormula` ile yazılır: Apps Script formülü HER ZAMAN İngilizce fonksiyon adı ve
 * virgülle ister; Türkçe yerel ayarlı tabloda Sheets bunu kendisi ";" ve Türkçe adlarla gösterir.
 * Yerel ayara bağlı olan tek şey sayı/tarih BİÇİMİdir: tarihler gg.aa.yyyy (dd.mm.yyyy) yazılır.
 * Bu dosyadaki fonksiyonlar ajan tarafından uzaktan ÇALIŞTIRILMAZ (yalnız teshis*).
 */

const KURULUM_ANA_BASLIKLAR = ["TARİH", "TUTAR", "FİRMA", "TÜR", "MALZEME", "AÇIKLAMA"]; // A1:F1
const KURULUM_YENI_BASLIKLAR = ["Olay", "Büyük Alım"]; // G1:H1
const TAKVIM_BASLANGIC_YILI = 2017;
const TAKVIM_HEDEF_BITIS_YILI = 2100;
const KURULUM_KORUMA_ACIKLAMASI = "Kategoriler: yaprak adları kalıcıdır (gider-isleyici kurulumu)";
const KURULUM_BASLIK_RENGI = "#7030a0";
const KURULUM_YAZI_TIPI = "Nunito";
const KURULUM_TARIH_BICIMI = "dd.mm.yyyy";

/**
 * Kandil gecesinin başladığı günün (akşam) tarihi tutulur; iddef.org (Diyanet takvimiyle
 * uyumlu) 2027 listesi + 2026 Regaip ile doğrulanmış değerler: [ad, hicri yıl, yyyy-mm-dd].
 * Üretilen tarih bunlardan saparsa üretim durur (Intl'in Apps Script'te farklı davranması).
 */
const KANDIL_DOGRULANMIS = [
  ["Regaip Kandili", 1448, "2026-12-10"],
  ["Miraç Kandili", 1448, "2027-01-04"],
  ["Berat Kandili", 1448, "2027-01-22"],
  ["Kadir Gecesi", 1448, "2027-03-05"],
  ["Mevlid Kandili", 1449, "2027-08-13"],
  ["Regaip Kandili", 1449, "2027-12-02"],
];

/** Fonksiyon (const değil): diğer dosyalardaki sabitlere yükleme sırasında bağımlı olmasın. */
function kurulumSayfalar_() {
  return {
  kategoriler: { ad: KATEGORI_SAYFA_ADI, basliklar: KATEGORI_BASLIKLARI },
  donemler: { ad: "Dönemler", basliklar: ["Başlangıç", "Bitiş", "Yaşam Evresi", "Not"] },
  takvim: {
    ad: "Takvim",
    basliklar: ["Hicri Dönem", "Hicri Yıl", "Başlangıç", "Bitiş", "Elle Düzeltme"],
  },
  kandiller: { ad: "Kandiller", basliklar: ["Kandil", "Hicri Yıl", "Tarih", "Elle Düzeltme"] },
  endeks: { ad: "Endeks", basliklar: ["Yıl", "TÜFE Endeksi", "Gram Altın TL"] },
  analiz: {
    ad: "Analiz",
    basliklar: [
      "Tarih", "Tutar", "Firma", "Tür", "Malzeme", "Açıklama", "Olay", "Büyük Alım",
      "Grup", "Yaşam Evresi", "Hicri Dönem", "Kandil", "Yıl", "Reel Tutar", "Gram Altın Karşılığı", "Uyarı",
    ],
    baslikSatiri: 2,
  },
  };
}

/**
 * Kategoriler tohumu (29 yaprak, 10 grup; plan Bölüm 12.2). Sütunlar:
 * [Yaprak, Grup, Kısa Tanım, Dahil, Hariç, Örnekler]. Yaprak adları KESİNDİR.
 * Yalnızca kurulumda kullanılır; çalışma anında kaynak `Kategoriler` sekmesidir.
 */
const KATEGORI_TOHUM = [
  ["Market", "Gıda", "Eve alınan gıda ve günlük market alışverişi",
    "Süpermarket, bakkal, manav, kasap, pazar, eve alınan gıda ve su, ekmek, toplu stok alışverişi. Tek tutarda karışık market alışverişi.",
    "Hazır yemek/restoran (Yemek), kafe (Cafe).",
    "süpermarket, bakkal, manav, kasap, pazar, ekmek"],
  ["Yemek", "Gıda", "Dışarıda yenen ya da sipariş edilen yemek",
    "Restoran, lokanta, fast food, kurye yemek siparişi, dışarıdayken anlık tüketilen atıştırmalık/içecek, restoranda iftar.",
    "Kafe mekânı (Cafe), eve alınan gıda (Market).",
    "restoran, lokanta, fast food, yemek siparişi, atıştırmalık"],
  ["Cafe", "Gıda", "Kafe mekânında yapılan harcama",
    "Kafe/kahve zinciri/pastane-kafe mekânında yapılan her harcama, ürün ne olursa. (Mekân belirleyicidir.)",
    "Restoran (Yemek).",
    "kahve, çay, tost, tatlı, kafe"],
  ["Konut Ödemesi", "Konut", "Barınma için düzenli ödemeler",
    "Kira, aidat, konut kredisi taksiti, konut peşinatı. KYK/öğrenci yurdu gibi barınma amaçlı ödemeler.",
    "Fatura, ev eşyası.",
    "kira, aidat, konut kredisi taksiti, peşinat, KYK yurdu"],
  ["Fatura", "Konut", "Hat ve altyapı sağlayıcılarına yapılan zorunlu düzenli ödemeler",
    "Elektrik, su, doğalgaz, internet, mobil hat, telefon, TV/altyapı sağlayıcı faturaları (hat/altyapı sağlayıcı).",
    "Yazılım/içerik platformu abonelikleri (Dijital).",
    "elektrik, su, doğalgaz, internet, mobil hat"],
  ["Ev Eşyası", "Konut", "Eve alınan eşya ve cihazlar",
    "Mobilya, beyaz eşya, klima, robot süpürge, ev tekstili, mutfak gereçleri, dekorasyon, aydınlatma armatürü.",
    "Bilgisayar/telefon (Elektronik).",
    "mobilya, beyaz eşya, klima, robot süpürge, ev tekstili"],
  ["Ev Bakım", "Konut", "Evin bakım, onarım ve temizlik giderleri",
    "Tadilat, tamir, boya, tesisat, temizlik malzemesi, ampul, yapıştırıcı/silikon, dolap mekanizması vb.",
    "Gıda (Market), mobilya (Ev Eşyası).",
    "tadilat, tamir, boya, tesisat, temizlik malzemesi"],
  ["Araç", "Ulaşım ve Taşıt", "Kullanıcının kendi aracına ait giderler",
    "Kullanıcının kendi aracına ait yakıt, bakım, yedek parça, lastik, yıkama, otopark, HGS/OGS, muayene, araç alımı (Büyük Alım bayrağıyla), araç için alınmış sürücü ekipmanı (kask, eldiven).",
    "Sigorta (Sigorta), MTV/trafik cezası (Vergi Harç ve Banka Ücreti), spor amaçlı kask (Spor).",
    "yakıt, bakım, yedek parça, lastik, otopark, HGS"],
  ["Ulaşım", "Ulaşım ve Taşıt", "Kendi aracı dışındaki ulaşım",
    "Toplu taşıma, taksi, uçak/otobüs/tren bileti, araç kiralama, scooter/bisiklet kiralama, kendi aracı olmayan ulaşım.",
    "Konaklama (Seyahat), kendi aracının masrafı (Araç).",
    "otobüs, metro, akbil, taksi, uçak bileti, araç kiralama"],
  ["Sağlık", "Sağlık ve Kişisel", "Sağlık ve tedavi harcamaları",
    "Doktor, hastane, tahlil/tomografi, ilaç, vitamin/mineral/takviye, diş, gözlük, psikolog, tedavi.",
    "Sporcu gıdası (Spor), kozmetik (Kişisel).",
    "doktor, hastane, ilaç, vitamin, diş, gözlük"],
  ["Kişisel", "Sağlık ve Kişisel", "Kişisel bakım ve hijyen",
    "Kozmetik, kişisel bakım, hijyen, berber/kuaför, tıraş, parfüm.",
    "Kırtasiye (Eğitim), ilaç/vitamin (Sağlık).",
    "kozmetik, berber, kuaför, tıraş bıçağı, parfüm"],
  ["Giyim", "Sağlık ve Kişisel", "Günlük ve resmî giyim",
    "Günlük ve resmî giyim, ayakkabı, bayramlık, aksesuar (çanta, kemer).",
    "Spor amaçlı giyim/ayakkabı (Spor).",
    "pantolon, gömlek, mont, günlük ayakkabı, çanta"],
  ["Eğitim", "Gelişim", "Eğitim, öğrenim ve kırtasiye",
    "Kurs, okul/kreş/üniversite harcı, kitap, kırtasiye, sınav ücreti.",
    "Bakıcı/temizlikçi (Bakım Hizmeti), öğrenci yurdu (Konut Ödemesi).",
    "kurs, okul harcı, kitap, kırtasiye, sınav ücreti"],
  ["Eğlence", "Yaşam", "Eğlence ve boş zaman etkinlikleri",
    "Sinema, konser, müze, etkinlik/gösteri bileti, hobi, park/plaj girişi.",
    "Dijital içerik/oyun (Dijital).",
    "sinema, konser, müze, gösteri bileti, hobi"],
  ["Spor", "Yaşam", "Sporla ilgili her harcama",
    "Salon üyeliği, yarış/maraton kaydı, spor ekipmanı/giyimi/ayakkabısı, tenis kortu, sporcu gıdası (protein bar, enerji jeli).",
    "Vitamin/ilaç (Sağlık).",
    "salon üyeliği, koşu ayakkabısı, tenis kortu, protein bar"],
  ["Dijital", "Yaşam", "Kişisel dijital abonelik ve yazılım harcamaları",
    "Kişisel kullanım için abonelikler (Spotify, Netflix, yapay zeka servisleri, bulut depolama), yazılım, hosting/domain, oyun ve uygulama içi satın alma, e-kitap.",
    "İnternet/telefon hat faturası (Fatura). Gelir elde etme amacıyla yapılan hosting/domain/yazılım (Faaliyet Gideri).",
    "Netflix, Spotify, yapay zeka aboneliği, bulut depolama, hosting"],
  ["Elektronik", "Yaşam", "Fiziksel elektronik cihaz alımı",
    "Fiziksel cihaz: telefon, bilgisayar ve bileşenleri, kulaklık, şarj aleti, akıllı saat, modem.",
    "Klima/robot süpürge gibi ev cihazları (Ev Eşyası), yazılım (Dijital).",
    "telefon, bilgisayar, kulaklık, şarj aleti, akıllı saat"],
  ["Seyahat", "Yaşam", "Konaklama ve seyahat paketleri",
    "Konaklama (otel, apart), tur/paket, vize ve yurt dışı çıkış harcı.",
    "Ulaşım bileti (Ulaşım); seyahat sırasındaki yemek normal kategorisine gider.",
    "otel, apart, tur, vize, yurt dışı çıkış harcı"],
  ["Destek", "Aile ve Sosyal", "Karşılıksız maddi destek",
    "Vesilesiz harçlık, maddi yardım, karşılıksız borç, açıkça \"ihtiyacı için/yardım\" niyetiyle alınan ürün. Alıcı note'ta.",
    "Zekat/sadaka (Dinî grup), vesileli verilenler (Hediye). Geri dönmesi beklenen borç kaydedilmez.",
    "harçlık, maddi yardım, karşılıksız borç, ihtiyacı için alınan ürün"],
  ["Hediye", "Aile ve Sosyal", "Vesileli verilen hediye ve harçlıklar",
    "Vesileli verilenler: bayram harçlığı/hediyesi, düğün/nikah takısı ve hediyesi (misafir olarak), doğum günü, doğum/ziyaret hediyesi, çiçek/çikolata/tatlı ikramı, iftar davetine götürülen.",
    "Kendi düzenlediği organizasyon (Tören ve Organizasyon).",
    "bayram harçlığı, düğün takısı, doğum günü hediyesi, çiçek, çikolata"],
  ["Tören ve Organizasyon", "Aile ve Sosyal", "Kendi düzenlenen tören ve organizasyon giderleri",
    "Kullanıcının/ailenin kendi düzenlediği düğün, nikah, kına, sünnet, doğum günü organizasyonu; cenaze/mevlid/hatim masrafı ve ikramı; salon, catering, davetiye, foto/video; mehir ve alyans.",
    "Misafir olarak verilen takı/hediye (Hediye).",
    "düğün salonu, catering, davetiye, mehir, alyans, mevlid ikramı"],
  ["Bakım Hizmeti", "Aile ve Sosyal", "Bakıcı ve ev yardımcısı hizmetleri",
    "Bakıcı, temizlikçi/ev yardımcısı, evde yaşlı/hasta bakımı, çocuk bakıcısı.",
    "Kreş/okul (Eğitim).",
    "bakıcı, temizlikçi, ev yardımcısı, yaşlı bakımı"],
  ["Zekat", "Dinî Sorumluluk", "Zekat olarak verilen para",
    "Zekat olarak verilen nakit/altın. Kullanıcı \"zekat\" dediğinde kategori budur (niyet belirler). Alıcı belirtilmişse note'ta.",
    "",
    "zekat, nakit zekat, altın zekatı"],
  ["Fitre", "Dinî Sorumluluk", "Fitre, fidye ve kefaret",
    "Fitre, fidye, kefaret. Genelde Ramazan'da.",
    "",
    "fitre, fidye, kefaret"],
  ["Kurban", "Dinî Sorumluluk", "Kurban ve benzeri adak/akika kurbanları",
    "Kurban bedeli/vekalet bağışı, adak kurbanı, akika kurbanı, şükür kurbanı, hisse.",
    "Akika yemeği/organizasyonu (Tören ve Organizasyon).",
    "kurban bedeli, vekalet bağışı, adak kurbanı, akika kurbanı, hisse"],
  ["Sadaka ve Bağış", "Dinî Sorumluluk", "Sadaka ve bağışlar",
    "Nafile sadaka, cami/vakıf/dernek/yardım kuruluşu bağışı, ihtiyaç sahibine verilen (niyet sadaka/bağış ise).",
    "Niyet belirtilmeden yoksula/tanımadığa verilen para için kullanıcıya sor (Sadaka mı Destek mi).",
    "sadaka, cami bağışı, vakıf bağışı, dernek bağışı"],
  ["Sigorta", "Finans ve Resmî", "Tüm sigortalar",
    "Kasko, trafik, motosiklet sigortası, DASK, sağlık, hayat, seyahat sigortası. Araç sigortası da dahil olmak üzere tüm sigortalar buradadır (Araç'a girmez).",
    "",
    "kasko, trafik sigortası, DASK, sağlık sigortası, hayat sigortası"],
  ["Vergi Harç ve Banka Ücreti", "Finans ve Resmî", "Vergi, resmî harç, para cezası ve banka ücretleri",
    "MTV, emlak vergisi, trafik/idari para cezası, noter/tapu/pasaport harcı, EFT/havale ücreti, hesap ve kart ücretleri.",
    "Muayene (Araç). Faiz kategorisi yoktur.",
    "MTV, emlak vergisi, trafik cezası, noter harcı, EFT ücreti"],
  ["Faaliyet Gideri", "Gelir Faaliyeti", "Gelir elde etme amacıyla yapılan küçük harcamalar",
    "Kullanıcının gelir elde etme amacıyla yaptığı küçük harcamalar: satış yapılan web sitesinin hosting/domain/yazılım gideri, reklam harcaması, kargo, ambalaj, platform/ödeme komisyonu, satılacak ürün/stok alımı, işe özel araç-gereç. Hangi iş/model için olduğu note'a yazılır.",
    "Kullanıcı gelir faaliyetini belirtmemişse harcama kişisel kabul edilir (ör. belirtilmemiş hosting → Dijital). Gelirler bu sistemde tutulmaz.",
    "hosting/domain, reklam, kargo, ambalaj, stok alımı, komisyon"],
];

// ============================================================================
// Ortak yardımcılar
// ============================================================================

function kurulumKayit_(ctx, adim, eylem, ayrinti) {
  ctx.islemler.push({ adim: adim, eylem: eylem, ayrinti: ayrinti });
  console.log("[kurulum." + adim + "] " + eylem + (ayrinti ? " — " + ayrinti : ""));
}

/** 1-indeksli kolon numarasını harfe çevirir (1→A). */
function kolonHarfi_(n) {
  var harf = "";
  while (n > 0) {
    var kalan = (n - 1) % 26;
    harf = String.fromCharCode(65 + kalan) + harf;
    n = Math.floor((n - 1) / 26);
  }
  return harf;
}

/** Ana tablo düzeni → konum: ESKI = başlık D2:I2 / veri D3; YENI = başlık A1:F1 / veri A2 (SHEET_LAYOUT). */
function kurulumKonum_(duzen) {
  return duzen === "ESKI"
    ? { baslikSatiri: 2, ilkSatir: 3, ilkKol: 4 }
    : { baslikSatiri: SHEET_LAYOUT.START_ROW - 1, ilkSatir: SHEET_LAYOUT.START_ROW, ilkKol: SHEET_LAYOUT.START_COL };
}

/** Başlıklar A1:F1'de ise "YENI", D2:I2'de ise "ESKI"; ikisi de değilse hata. */
function kurulumDuzenTespit_(sheet) {
  var eslesir = function (duzen) {
    var k = kurulumKonum_(duzen);
    var v = sheet.getRange(k.baslikSatiri, k.ilkKol, 1, 6).getValues()[0];
    return KURULUM_ANA_BASLIKLAR.every(function (b, i) {
      return String(v[i]).trim().toLocaleUpperCase("tr") === b.toLocaleUpperCase("tr");
    });
  };
  if (eslesir("YENI")) {
    return "YENI";
  }
  if (eslesir("ESKI")) {
    return "ESKI";
  }
  throw new Error(
    "Ana tablo başlıkları ne A1:F1 (yeni) ne D2:I2 (eski) düzeninde beklenenle (" +
      KURULUM_ANA_BASLIKLAR.join(", ") + ") uyuşuyor.",
  );
}

/** Ana tablo 6 veri sütununun metin özeti (kurulum öncesi/sonrası karşılaştırma; düzenden bağımsız). */
function kurulumAnaTabloOzeti_(ctx) {
  var k = kurulumKonum_(ctx.duzen);
  var son = ctx.anaSayfa.getLastRow();
  if (son < k.ilkSatir) {
    return "[]";
  }
  return JSON.stringify(
    ctx.anaSayfa.getRange(k.ilkSatir, k.ilkKol, son - k.ilkSatir + 1, 6).getValues(),
  );
}

/**
 * Sekmeyi yoksa SONA ekler (başlık yazar, başlık satırını dondurur); varsa
 * başlıkları karşılaştırır, uyuşmuyorsa HATA verip durur.
 * @return {?GoogleAppsScript.Spreadsheet.Sheet} kuru modda var olmayan sekme için null
 */
function kurulumSayfaOlustur_(ctx, tanim) {
  var satir = tanim.baslikSatiri || 1;
  var sheet = ctx.ss.getSheetByName(tanim.ad);
  if (!sheet) {
    if (ctx.kuru) {
      kurulumKayit_(ctx, "sayfa", "OLUŞTUR", tanim.ad + " (kuru çalıştırma, yazılmadı)");
      return null;
    }
    sheet = ctx.ss.insertSheet(tanim.ad, ctx.ss.getNumSheets());
    sheet.getRange(satir, 1, 1, tanim.basliklar.length).setValues([tanim.basliklar]);
    sheet.setFrozenRows(satir);
    kurulumKayit_(ctx, "sayfa", "OLUŞTUR", tanim.ad);
    return sheet;
  }
  var mevcut = sheet.getRange(satir, 1, 1, tanim.basliklar.length).getValues()[0];
  var uyusuyor = tanim.basliklar.every(function (b, i) {
    return String(mevcut[i]).trim() === b;
  });
  if (!uyusuyor) {
    throw new Error(
      "'" + tanim.ad + "' sekmesi var ama başlıkları beklenenle uyuşmuyor: " +
        JSON.stringify(mevcut) + " ≠ " + JSON.stringify(tanim.basliklar),
    );
  }
  kurulumKayit_(ctx, "sayfa", "ATLA", tanim.ad + " zaten var, başlıklar uyuşuyor");
  return sheet;
}

// ============================================================================
// Adımlar
// ============================================================================

function kurulumOnKontrol_(ctx) {
  if (!ctx.anaSayfa) {
    throw new Error("'" + ANA_SAYFA_ADI + "' sekmesi bulunamadı.");
  }
  ctx.duzen = kurulumDuzenTespit_(ctx.anaSayfa);
  var k = kurulumKonum_(ctx.duzen);
  var yeniKolonlar = ctx.anaSayfa.getRange(k.baslikSatiri, k.ilkKol + 6, 1, 2).getValues()[0];
  KURULUM_YENI_BASLIKLAR.forEach(function (beklenen, i) {
    var v = String(yeniKolonlar[i]).trim();
    if (v !== "" && v !== beklenen) {
      throw new Error(
        "Ana tabloda " + kolonHarfi_(k.ilkKol + 6 + i) + k.baslikSatiri + " dolu ve beklenenden farklı: '" + v + "'.",
      );
    }
  });
  var son = ctx.anaSayfa.getLastRow();
  if (ctx.duzen === "ESKI") {
    // Yeni sütunlar veri taşımamalı; taşıma A:C ve 1. satırı SİLECEĞİ için onlar da boş olmalı.
    if (son >= k.ilkSatir) {
      var jk = ctx.anaSayfa.getRange(k.ilkSatir, k.ilkKol + 6, son - k.ilkSatir + 1, 2).getValues();
      if (jk.some(function (r) { return r[0] !== "" || r[1] !== ""; })) {
        throw new Error("Ana tabloda J/K veri hücreleri boş değil; kurulum durduruldu.");
      }
    }
    var bosMu = function (aralik) {
      var f = aralik.getFormulas();
      return aralik.getValues().every(function (satir, i) {
        return satir.every(function (v, j) { return v === "" && f[i][j] === ""; });
      });
    };
    if (!bosMu(ctx.anaSayfa.getRange(1, 1, Math.max(son, 2), 3))) {
      throw new Error("Ana tabloda A:C sütunlarında içerik var; silinemez, kurulum durduruldu. Önce elle boşaltın/taşıyın.");
    }
    if (!bosMu(ctx.anaSayfa.getRange(1, 1, 1, ctx.anaSayfa.getLastColumn()))) {
      throw new Error("Ana tabloda 1. satırda içerik var; silinemez, kurulum durduruldu. Önce elle boşaltın/taşıyın.");
    }
  }
  var sayfalar = kurulumSayfalar_();
  Object.keys(sayfalar).forEach(function (k) {
    var ad = sayfalar[k].ad;
    if (ad === QUEUE_SHEET_NAME || ad === ANA_SAYFA_ADI) {
      throw new Error("Hedef sekme adı mevcut bir sekmeyle çakışıyor: " + ad);
    }
  });
  kurulumKayit_(ctx, "onKontrol", "TAMAM", "ana sekme düzeni: " + ctx.duzen + "; başlıklar ve yeni sütunlar uygun");
}

/**
 * Eski düzeni (başlık D2:I2, veri D3) yeni düzene (A1 / A2) çevirir: 1. satırı ve A:C'yi
 * siler (ön kontrol boş olduklarını doğruladı). Silme diğer sekmelerdeki/grafiklerdeki
 * başvuruları kendisi günceller. Veri değerleri değişmez (adım sonu özet karşılaştırması).
 */
function kurulumAnaTabloTasi_(ctx) {
  if (ctx.duzen === "YENI") {
    kurulumKayit_(ctx, "tasima", "ATLA", "ana tablo zaten A1 düzeninde");
    return;
  }
  if (!ctx.kuru) {
    ctx.anaSayfa.deleteRow(1);
    ctx.anaSayfa.deleteColumns(1, 3);
    ctx.anaSayfa.setFrozenRows(1);
    ctx.duzen = "YENI";
  }
  kurulumKayit_(ctx, "tasima", "GÜNCELLE", "1. satır ve A:C silinir: başlık A1:F1, veri A2'den başlar" + (ctx.kuru ? " (kuru çalıştırma, yazılmadı)" : ""));
}

function kurulumYedekAl_(ctx) {
  if (ctx.kuru) {
    kurulumKayit_(ctx, "yedek", "ATLA", "kuru çalıştırma; gerçek çalıştırmada ss.copy() ile tam kopya alınır");
    return;
  }
  var ad =
    ctx.ss.getName() + " yedek " + Utilities.formatDate(new Date(), TIME_ZONE, "yyyy-MM-dd HH:mm");
  var kopya;
  try {
    kopya = ctx.ss.copy(ad);
  } catch (err) {
    throw new Error("Yedek alınamadı, kurulum durduruldu: " + err.message);
  }
  kurulumKayit_(ctx, "yedek", "OLUŞTUR", kopya.getName());
}

function kurulumDestekSayfalari_(ctx) {
  ["kategoriler", "donemler", "takvim", "kandiller", "endeks"].forEach(function (k) {
    kurulumSayfaOlustur_(ctx, kurulumSayfalar_()[k]);
  });
}

function kurulumKategorileriTohumla_(ctx) {
  var adlar = {};
  KATEGORI_TOHUM.forEach(function (t) {
    if (adlar[t[0]]) {
      throw new Error("Tohumda kopya yaprak adı: " + t[0]);
    }
    adlar[t[0]] = true;
    if (t[0].indexOf(",") !== -1 || t[0].indexOf("/") !== -1) {
      throw new Error("Yaprak adında virgül/eğik çizgi olamaz: " + t[0]);
    }
  });
  KATEGORI_TOHUM.forEach(function (t) {
    if (adlar[t[1]]) {
      throw new Error("Grup adı bir yaprak adıyla aynı olamaz: " + t[1]);
    }
  });

  var sheet = ctx.ss.getSheetByName(KATEGORI_SAYFA_ADI);
  var mevcut = {};
  if (sheet && sheet.getLastRow() >= 2) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues().forEach(function (r) {
      mevcut[String(r[0]).trim()] = String(r[1]).trim();
    });
  }
  var eksikler = [];
  KATEGORI_TOHUM.forEach(function (t, i) {
    if (mevcut[t[0]] === undefined) {
      eksikler.push(t.concat([true, i + 1]));
    } else if (mevcut[t[0]] !== t[1]) {
      kurulumKayit_(ctx, "tohum", "FARK", t[0] + ": sekmede grup '" + mevcut[t[0]] + "', tohumda '" + t[1] + "' (dokunulmadı)");
    }
  });
  if (eksikler.length === 0) {
    kurulumKayit_(ctx, "tohum", "ATLA", "tüm yapraklar zaten var");
    return;
  }
  if (!ctx.kuru) {
    sheet.getRange(sheet.getLastRow() + 1, 1, eksikler.length, 8).setValues(eksikler);
  }
  kurulumKayit_(ctx, "tohum", "OLUŞTUR", eksikler.length + " yaprak eklenecek/eklendi");
}

function kurulumAnaTabloKolonlari_(ctx) {
  if (ctx.duzen !== "YENI") {
    kurulumKayit_(ctx, "anaKolonlar", "GÜNCELLE", "G1:H1 = Olay, Büyük Alım (taşımadan sonra; kuru çalıştırma, yazılmadı)");
    return;
  }
  var aralik = ctx.anaSayfa.getRange(SHEET_LAYOUT.START_ROW - 1, SHEET_LAYOUT.START_COL + 6, 1, 2);
  var mevcut = aralik.getValues()[0];
  if (mevcut[0] === KURULUM_YENI_BASLIKLAR[0] && mevcut[1] === KURULUM_YENI_BASLIKLAR[1]) {
    kurulumKayit_(ctx, "anaKolonlar", "ATLA", "G1:H1 başlıkları zaten doğru");
    return;
  }
  if (!ctx.kuru) {
    aralik.setValues([KURULUM_YENI_BASLIKLAR]); // biçimi `gorunum` adımı verir
  }
  kurulumKayit_(ctx, "anaKolonlar", "GÜNCELLE", "G1:H1 = Olay, Büyük Alım");
}

// --- Takvim ---------------------------------------------------------------

/** Verilen UTC gün başlangıcının (ms) Umm al-Qura karşılığı: [yıl, ay, gün]. */
function kurulumHicriGun_(bicimleyici, ms) {
  var h = {};
  bicimleyici.formatToParts(new Date(ms)).forEach(function (p) {
    h[p.type] = parseInt(p.value, 10);
  });
  return [h.year, h.month, h.day];
}

/** UTC gün başlangıcı (ms) → betik saat diliminde o günün 00:00 Date'i. */
function kurulumYerelTarih_(ms) {
  var d = new Date(ms);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** Umm al-Qura biçimleyicisi + bilinen tarihlerde (±1 gün) öz-denetim; desteklenmiyorsa fırlatır. */
function kurulumHicriBicimleyici_() {
  var bicimleyici;
  try {
    bicimleyici = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
      year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC",
    });
  } catch (err) {
    throw new Error("Intl umalqura takvimi desteklenmiyor; Takvim üretilemedi: " + err.message);
  }
  [
    [2024, 3, 11, [1445, 9, 1]],
    [2024, 4, 10, [1445, 10, 1]],
    [2024, 6, 16, [1445, 12, 10]],
  ].forEach(function (b) {
    var tamam = [-1, 0, 1].some(function (ofset) {
      var h = kurulumHicriGun_(bicimleyici, Date.UTC(b[0], b[1] - 1, b[2] + ofset));
      return h[0] === b[3][0] && h[1] === b[3][1] && h[2] === b[3][2];
    });
    if (!tamam) {
      throw new Error("Takvim öz-denetimi başarısız (" + b.slice(0, 3).join("-") + "); üretim durduruldu.");
    }
  });
  return bicimleyici;
}

/**
 * Kandil gecelerini üretir: Regaip = Receb'in ilk Cuma gecesi (Perşembe akşamı); Miraç = 26
 * Receb, Berat = 14 Şaban, Kadir = 26 Ramazan, Mevlid = 11 Rebiülevvel akşamı (gece ertesi
 * Hicri günün başında olduğu için Hicri tarihten bir önceki Miladi gün). Dönen: sıralı
 * [{ad, yil (Hicri), ms}].
 */
function kurulumKandilleriHesapla_(bicimleyici, basYil, bitYil) {
  var gunMs = 86400000;
  var sonuc = [];
  var regaipVar = {};
  for (var ms = Date.UTC(basYil, 0, 1); ms <= Date.UTC(bitYil, 11, 31); ms += gunMs) {
    var h = kurulumHicriGun_(bicimleyici, ms);
    var ad = null;
    var kandilMs = ms;
    if (h[1] === 7 && h[2] === 26) {
      ad = "Miraç Kandili";
    } else if (h[1] === 8 && h[2] === 14) {
      ad = "Berat Kandili";
    } else if (h[1] === 9 && h[2] === 26) {
      ad = "Kadir Gecesi";
    } else if (h[1] === 3 && h[2] === 11) {
      ad = "Mevlid Kandili";
    } else if (h[1] === 7 && new Date(ms).getUTCDay() === 5 && !regaipVar[h[0]]) {
      ad = "Regaip Kandili"; // Receb'in ilk Cuması; gece bir önceki Perşembe akşamı başlar
      kandilMs = ms - gunMs;
      regaipVar[h[0]] = true;
    }
    if (ad) {
      sonuc.push({ ad: ad, yil: h[0], ms: kandilMs });
    }
  }
  return sonuc;
}

function kurulumKandillerUret_(ctx, basYil, bitYil) {
  var tanim = kurulumSayfalar_().kandiller;
  var sheet = ctx.ss.getSheetByName(tanim.ad);
  if (!sheet && !ctx.kuru) {
    throw new Error("Kandiller sekmesi yok (önce sayfa adımı çalışmalı).");
  }
  var kandiller = kurulumKandilleriHesapla_(kurulumHicriBicimleyici_(), basYil, bitYil);

  // Kaynak (iddef.org) ile çapraz denetim: aralığa düşen doğrulanmış her kayıt birebir eşleşmeli.
  KANDIL_DOGRULANMIS.forEach(function (d) {
    var u = kandiller.filter(function (k) {
      return k.ad === d[0] && k.yil === d[1];
    })[0];
    var uretilen = u ? new Date(u.ms).toISOString().slice(0, 10) : null;
    var aralikta = parseInt(d[2].slice(0, 4), 10) >= basYil && parseInt(d[2].slice(0, 4), 10) <= bitYil;
    if (aralikta && uretilen !== d[2]) {
      throw new Error("Kandil denetimi başarısız: " + d[0] + " " + d[1] + " üretilen " + uretilen + " ≠ doğrulanmış " + d[2] + "; üretim durduruldu.");
    }
  });

  var mevcut = {};
  if (sheet && sheet.getLastRow() >= 2) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues().forEach(function (r) {
      mevcut[r[0] + "|" + r[1]] = true;
    });
  }
  var yeniler = kandiller
    .filter(function (k) {
      return !mevcut[k.ad + "|" + k.yil];
    })
    .map(function (k) {
      return [k.ad, k.yil, kurulumYerelTarih_(k.ms), false];
    });
  if (yeniler.length === 0) {
    kurulumKayit_(ctx, "kandiller", "ATLA", "tüm kandiller zaten var (" + basYil + "–" + bitYil + ")");
    return;
  }
  if (!ctx.kuru) {
    var ilk = sheet.getLastRow() + 1;
    sheet.getRange(ilk, 1, yeniler.length, 4).setValues(yeniler);
    sheet.getRange(ilk, 3, yeniler.length, 1).setNumberFormat(KURULUM_TARIH_BICIMI);
  }
  kurulumKayit_(ctx, "kandiller", "OLUŞTUR", yeniler.length + " kandil satırı (" + basYil + "–" + bitYil + ")");
}

function kurulumKandiller_(ctx) {
  kurulumKandillerUret_(ctx, TAKVIM_BASLANGIC_YILI, TAKVIM_HEDEF_BITIS_YILI);
}

function kurulumTakvimUret_(ctx, basYil, bitYil) {
  var sheet = ctx.ss.getSheetByName(kurulumSayfalar_().takvim.ad);
  if (!sheet && !ctx.kuru) {
    throw new Error("Takvim sekmesi yok (önce sayfa adımı çalışmalı).");
  }
  var bicimleyici = kurulumHicriBicimleyici_();

  var donemler = {};
  var sira = [];
  var gunMs = 86400000;
  for (var ms = Date.UTC(basYil, 0, 1); ms <= Date.UTC(bitYil, 11, 31); ms += gunMs) {
    var h = kurulumHicriGun_(bicimleyici, ms);
    var ad = null;
    if (h[1] === 9) {
      ad = "Ramazan"; // arife Ramazan'da kalır
    } else if (h[1] === 10 && h[2] <= 3) {
      ad = "Ramazan Bayramı";
    } else if (h[1] === 12 && h[2] >= 9 && h[2] <= 13) {
      ad = "Kurban Bayramı"; // arife dahil
    }
    if (!ad) {
      continue;
    }
    var anahtar = ad + "|" + h[0];
    if (!donemler[anahtar]) {
      donemler[anahtar] = { ad: ad, yil: h[0], bas: ms, bit: ms };
      sira.push(anahtar);
    }
    donemler[anahtar].bit = ms;
  }

  var mevcut = {};
  if (sheet && sheet.getLastRow() >= 2) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues().forEach(function (r) {
      mevcut[r[0] + "|" + r[1]] = true;
    });
  }
  var yeniler = sira
    .filter(function (k) {
      return !mevcut[k];
    })
    .map(function (k) {
      var d = donemler[k];
      return [d.ad, d.yil, kurulumYerelTarih_(d.bas), kurulumYerelTarih_(d.bit), false];
    });
  if (yeniler.length === 0) {
    kurulumKayit_(ctx, "takvim", "ATLA", "tüm dönemler zaten var (" + basYil + "–" + bitYil + ")");
    return;
  }
  if (!ctx.kuru) {
    var ilk = sheet.getLastRow() + 1;
    sheet.getRange(ilk, 1, yeniler.length, 5).setValues(yeniler);
    sheet.getRange(ilk, 3, yeniler.length, 2).setNumberFormat(KURULUM_TARIH_BICIMI);
  }
  kurulumKayit_(ctx, "takvim", "OLUŞTUR", yeniler.length + " dönem satırı (" + basYil + "–" + bitYil + ")");
}

function kurulumTakvim_(ctx) {
  kurulumTakvimUret_(ctx, TAKVIM_BASLANGIC_YILI, TAKVIM_HEDEF_BITIS_YILI);
}

// --- Doğrulamalar ---------------------------------------------------------

function kurulumDogrulamalar_(ctx) {
  var kategoriler = ctx.ss.getSheetByName(KATEGORI_SAYFA_ADI);
  var takvim = ctx.ss.getSheetByName(kurulumSayfalar_().takvim.ad);
  var kandiller = ctx.ss.getSheetByName(kurulumSayfalar_().kandiller.ad);
  if (ctx.kuru || !kategoriler || !takvim || !kandiller) {
    kurulumKayit_(ctx, "dogrulamalar", "GÜNCELLE", "Tür (D2:D), Olay (G2:G), Büyük Alım (H2:H), Kategoriler Aktif, Takvim/Kandiller Elle Düzeltme (kuru çalıştırma, yazılmadı)");
    return;
  }
  if (ctx.duzen !== "YENI") {
    kurulumKayit_(ctx, "dogrulamalar", "ATLA", "ana tablo henüz A1 düzeninde değil; önce tasima adımı");
    return;
  }
  // Hepsi uyarı modunda (setAllowInvalid(true)): yazımı engellemez, işaretler.
  var kural = function (b) {
    return b.setAllowInvalid(true).build();
  };
  var dv = function () {
    return SpreadsheetApp.newDataValidation();
  };
  ctx.anaSayfa.getRange("D2:D").setDataValidation(kural(dv().requireValueInRange(kategoriler.getRange("A2:A"), true)));
  ctx.anaSayfa.getRange("G2:G").setDataValidation(kural(dv().requireValueInList(OLAYLAR, true)));
  ctx.anaSayfa.getRange("H2:H").setDataValidation(kural(dv().requireCheckbox()));
  kategoriler.getRange("G2:G").setDataValidation(kural(dv().requireCheckbox()));
  takvim.getRange("E2:E").setDataValidation(kural(dv().requireCheckbox()));
  kandiller.getRange("D2:D").setDataValidation(kural(dv().requireCheckbox()));
  kurulumKayit_(ctx, "dogrulamalar", "GÜNCELLE", "6 doğrulama kuralı (uyarı modu)");
}

// --- Analiz ---------------------------------------------------------------

/**
 * Formülü verildiği biçimle (İngilizce fonksiyon adı, ";" ayırıcı — Türkçe yerel ayar) yazar;
 * Sheets ayrıştıramazsa (#ERROR! / Türkçe #HATA!) "," ayırıcılı biçimle bir kez daha dener,
 * hangisinin tuttuğunu kaydeder. shortcut: ";"→"," çevirisi formüllerde metin içi ";" olmadığını
 * varsayar; böyle bir metin eklenirse bu yedek yol bozulur.
 */
function kurulumFormulYaz_(ctx, hucre, adres, formul) {
  var hatali = function () {
    SpreadsheetApp.flush();
    return /^#(ERROR|HATA)!/.test(String(hucre.getDisplayValue()));
  };
  hucre.setFormula(formul);
  if (!hatali()) {
    return;
  }
  hucre.setFormula(formul.replace(/;/g, ","));
  if (hatali()) {
    throw new Error("Analiz " + adres + " formülü ne ';' ne ',' ayırıcısıyla ayrıştırılabildi.");
  }
  kurulumKayit_(ctx, "analiz", "FARK", adres + " formülü ',' ayırıcısıyla yazıldı (tablo yerel ayarı: " + ctx.ss.getSpreadsheetLocale() + ")");
}

function kurulumAnaliz_(ctx) {
  var sheet = kurulumSayfaOlustur_(ctx, kurulumSayfalar_().analiz);
  var endeks = ctx.ss.getSheetByName(kurulumSayfalar_().endeks.ad);
  if (ctx.kuru || !sheet || !endeks) {
    kurulumKayit_(ctx, "analiz", "OLUŞTUR", "baz yıl hücresi, ENDEKS_BAZ_YILI, FILTER + türetilmiş kolon formülleri (kuru çalıştırma, yazılmadı)");
    return;
  }
  if (ctx.duzen !== "YENI") {
    kurulumKayit_(ctx, "analiz", "ATLA", "ana tablo henüz A1 düzeninde değil; önce tasima adımı");
    return;
  }
  // Formüller (satır 3) Analiz'in satır sayısı kadar yayılabilsin diye ana sekmeyle aynı boyut.
  if (sheet.getMaxRows() < ctx.anaSayfa.getMaxRows()) {
    sheet.insertRowsAfter(sheet.getMaxRows(), ctx.anaSayfa.getMaxRows() - sheet.getMaxRows());
  }
  // Tek ayar hücresi (formüller Script Properties okuyamaz).
  if (sheet.getRange("A1").getValue() === "") {
    sheet.getRange("A1").setValue("Endeks Baz Yılı");
  }
  if (sheet.getRange("B1").getValue() === "") {
    sheet.getRange("B1").setValue(new Date().getFullYear());
  }
  var adlandirilmis = ctx.ss.getNamedRanges().some(function (n) {
    return n.getName() === "ENDEKS_BAZ_YILI";
  });
  if (!adlandirilmis) {
    ctx.ss.setNamedRange("ENDEKS_BAZ_YILI", sheet.getRange("B1"));
  }

  // Endeks kolonları başlık adıyla aranır (sağa yeni seri eklenebilir).
  var endeksBasliklari = endeks.getRange(1, 1, 1, endeks.getLastColumn()).getValues()[0];
  var kolon = function (ad) {
    var i = endeksBasliklari.indexOf(ad);
    if (i === -1) {
      throw new Error("Endeks sekmesinde '" + ad + "' başlığı yok.");
    }
    return "'Endeks'!" + kolonHarfi_(i + 1) + "2:" + kolonHarfi_(i + 1);
  };
  var yilKolonu = kolon("Yıl");
  var tufe = kolon("TÜFE Endeksi");
  var altin = kolon("Gram Altın TL");
  var donem = function (sayfa, basKol, bitKol, deger) {
    // Aralıklar çakışmaz; "eşit ya da küçük en yakın Başlangıç" + Bitiş kontrolü.
    var x = function (sonucKol) {
      return "XLOOKUP(INT(A3:A);'" + sayfa + "'!" + basKol + "2:" + basKol + ";'" + sayfa + "'!" + sonucKol + "2:" + sonucKol + ";NA();-1)";
    };
    return '=ARRAYFORMULA(IF(A3:A="";"";IFERROR(IF(INT(A3:A)<=' + x(bitKol) + ";" + x(deger) + ';"");"")))';
  };
  // Formüller İngilizce fonksiyon adlarıyla ve ";" ayırıcıyla yazılır (Türkçe yerel ayar);
  // kabul edilmezse kurulumFormulYaz_ "," ile yeniden dener.
  // Analiz A:H ana tablonun A:H'siyle aynı harflerdedir (A=Tarih, B=Tutar, D=Tür).
  var formuller = {
    A3: "=FILTER('" + ANA_SAYFA_ADI + "'!A2:H;'" + ANA_SAYFA_ADI + "'!A2:A<>\"\")",
    I3: '=ARRAYFORMULA(IF(A3:A="";"";IFERROR(VLOOKUP(D3:D;\'Kategoriler\'!A:B;2;FALSE);"⚠ Bilinmeyen")))',
    J3: donem("Dönemler", "A", "B", "C"),
    K3: donem("Takvim", "C", "D", "A"),
    L3: '=ARRAYFORMULA(IF(A3:A="";"";IFERROR(XLOOKUP(INT(A3:A);\'Kandiller\'!C2:C;\'Kandiller\'!A2:A);"")))',
    M3: '=ARRAYFORMULA(IF(A3:A="";"";YEAR(A3:A)))',
    N3:
      '=ARRAYFORMULA(IF(A3:A="";"";IFERROR(B3:B*XLOOKUP(ENDEKS_BAZ_YILI;' + yilKolonu + ";" + tufe +
      ")/XLOOKUP(M3:M;" + yilKolonu + ";" + tufe + ');"")))',
    O3: '=ARRAYFORMULA(IF(A3:A="";"";IFERROR(B3:B/XLOOKUP(M3:M;' + yilKolonu + ";" + altin + ');"")))',
    P3: '=ARRAYFORMULA(IF(A3:A="";"";IF(I3:I="⚠ Bilinmeyen";"Bilinmeyen kategori";"")))',
  };
  var yazilan = 0;
  Object.keys(formuller).forEach(function (adres) {
    var hucre = sheet.getRange(adres);
    var mevcut = hucre.getFormula();
    var norm = function (f) {
      return f.replace(/\s+/g, "").replace(/;/g, ","); // "," ve ";" biçimleri eşdeğer sayılır
    };
    if (!mevcut) {
      kurulumFormulYaz_(ctx, hucre, adres, formuller[adres]);
      yazilan++;
    } else if (norm(mevcut) !== norm(formuller[adres])) {
      // Kullanıcının düzenlemesi EZİLMEZ; fark raporlanır.
      kurulumKayit_(ctx, "analiz", "FARK", adres + " formülü beklenenden farklı (dokunulmadı)");
    }
  });
  kurulumKayit_(ctx, "analiz", yazilan ? "OLUŞTUR" : "ATLA", yazilan + " formül yazıldı");
}

// --- Görünüm --------------------------------------------------------------

/**
 * Başlık satırlarını mor (#7030a0, beyaz kalın yazı) boyar ve ana sekme + kurulum
 * sekmelerinin tümünde yazı tipini Nunito yapar. Yalnızca biçim; değerlere dokunmaz.
 * `telegram_queue` kapsam dışıdır. Tekrar çalıştırmak zararsızdır.
 */
function kurulumGorunum_(ctx) {
  if (ctx.kuru || ctx.duzen !== "YENI") {
    kurulumKayit_(ctx, "gorunum", "GÜNCELLE", "başlık rengi " + KURULUM_BASLIK_RENGI + ", yazı tipi " + KURULUM_YAZI_TIPI + " (kuru çalıştırma/taşıma öncesi, yazılmadı)");
    return;
  }
  var hedefler = [{ sheet: ctx.anaSayfa, satir: SHEET_LAYOUT.START_ROW - 1, kolon: SHEET_LAYOUT.NUM_COLS }];
  var sayfalar = kurulumSayfalar_();
  Object.keys(sayfalar).forEach(function (k) {
    var s = ctx.ss.getSheetByName(sayfalar[k].ad);
    if (s) {
      hedefler.push({ sheet: s, satir: sayfalar[k].baslikSatiri || 1, kolon: sayfalar[k].basliklar.length });
    }
  });
  hedefler.forEach(function (h) {
    h.sheet.getRange(1, 1, h.sheet.getMaxRows(), h.sheet.getMaxColumns()).setFontFamily(KURULUM_YAZI_TIPI);
    h.sheet
      .getRange(h.satir, 1, 1, h.kolon)
      .setBackground(KURULUM_BASLIK_RENGI)
      .setFontColor("#ffffff")
      .setFontWeight("bold")
      .setHorizontalAlignment("center")
      .setVerticalAlignment("middle");
  });
  kurulumKayit_(ctx, "gorunum", "GÜNCELLE", hedefler.length + " sekmede başlık rengi + Nunito");
}

// --- Korumalar ------------------------------------------------------------

function kurulumKorumalar_(ctx) {
  var sheet = ctx.ss.getSheetByName(KATEGORI_SAYFA_ADI);
  if (!sheet) {
    kurulumKayit_(ctx, "korumalar", "OLUŞTUR", "Kategoriler!A:A uyarı modunda koruma (kuru çalıştırma, yazılmadı)");
    return;
  }
  var zatenVar = sheet.getProtections(SpreadsheetApp.ProtectionType.RANGE).some(function (p) {
    return p.getDescription() === KURULUM_KORUMA_ACIKLAMASI;
  });
  if (zatenVar) {
    kurulumKayit_(ctx, "korumalar", "ATLA", "Kategoriler!A:A koruması zaten var");
    return;
  }
  if (!ctx.kuru) {
    // Uyarı modu: yaprak adını değiştirmeden önce onay ister, engellemez.
    sheet.getRange("A:A").protect().setDescription(KURULUM_KORUMA_ACIKLAMASI).setWarningOnly(true);
  }
  kurulumKayit_(ctx, "korumalar", "OLUŞTUR", "Kategoriler!A:A uyarı modunda koruma");
}

// ============================================================================
// Orkestratör + giriş noktaları
// ============================================================================

/**
 * @param {{kuru?:boolean, adimlar?:Array<string>}} secenekler
 * @return {{kuru:boolean, anaTabloDegismedi:?boolean, islemler:Array<Object>}}
 */
function kurulumKategorizasyon_(secenekler) {
  var ss = getTargetSpreadsheet_();
  var ctx = {
    kuru: !!secenekler.kuru,
    ss: ss,
    anaSayfa: ss.getSheetByName(ANA_SAYFA_ADI),
    islemler: [],
  };
  var sirali = [
    ["onKontrol", kurulumOnKontrol_],
    ["yedek", kurulumYedekAl_],
    ["tasima", kurulumAnaTabloTasi_],
    ["sayfalar", kurulumDestekSayfalari_],
    ["tohum", kurulumKategorileriTohumla_],
    ["anaKolonlar", kurulumAnaTabloKolonlari_],
    ["takvim", kurulumTakvim_],
    ["kandiller", kurulumKandiller_],
    ["dogrulamalar", kurulumDogrulamalar_],
    ["analiz", kurulumAnaliz_],
    ["gorunum", kurulumGorunum_],
    ["korumalar", kurulumKorumalar_],
  ];
  var secili = secenekler.adimlar || null;
  var oncesi = null;
  var hata = null;
  console.log("[kurulum] mod: " + (ctx.kuru ? "KURU ÇALIŞTIRMA" : "UYGULA") + ", ana sekme: " + ANA_SAYFA_ADI);
  try {
    for (var i = 0; i < sirali.length; i++) {
      if (secili && sirali[i][0] !== "onKontrol" && secili.indexOf(sirali[i][0]) === -1) {
        continue;
      }
      sirali[i][1](ctx);
      if (sirali[i][0] === "onKontrol") {
        oncesi = kurulumAnaTabloOzeti_(ctx);
      }
    }
  } catch (err) {
    hata = err;
    kurulumKayit_(ctx, "HATA", "HATA", err.message);
  }
  var degismedi = oncesi === null ? null : oncesi === kurulumAnaTabloOzeti_(ctx);
  if (degismedi === false) {
    kurulumKayit_(ctx, "ozet", "HATA", "Ana tablo veri hücreleri kurulum sırasında değişti (bot o sırada yazmış olabilir; kontrol edin).");
  } else if (degismedi) {
    kurulumKayit_(ctx, "ozet", "TAMAM", "Ana tablo 6 veri sütunu (TARİH..AÇIKLAMA) kurulum öncesi ve sonrası birebir aynı.");
  }
  if (ctx.kuru) {
    console.log("[kurulum] Uygulamak için kurulumKategorizasyonUygula() çalıştırın.");
  }
  var sonuc = { kuru: ctx.kuru, anaTabloDegismedi: degismedi, islemler: ctx.islemler };
  if (hata) {
    throw new Error("Kurulum durdu: " + hata.message);
  }
  return sonuc;
}

function kurulumKategorizasyonKuru() {
  return kurulumKategorizasyon_({ kuru: true });
}

function kurulumKategorizasyonUygula() {
  return kurulumKategorizasyon_({ kuru: false });
}

function kurulumTakvimUzat() {
  return kurulumKategorizasyon_({ kuru: false, adimlar: ["takvim", "kandiller"] });
}

/** Başlık rengi + yazı tipini yeniden uygular (yeni sekme/sütun eklenince). */
function kurulumGorunumuYenile() {
  return kurulumKategorizasyon_({ kuru: false, adimlar: ["gorunum"] });
}

function kurulumDogrulamalariYenile() {
  return kurulumKategorizasyon_({ kuru: false, adimlar: ["dogrulamalar"] });
}
