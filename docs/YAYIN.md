# Yayın kontrol listesi

## GitHub sürümü

- [ ] `main` dalındaki testlerin hepsi yeşil.
- [ ] MSI gerçek bir cihazda denendi.
- [ ] Sürüm `extension/manifest.json` ve `CHANGELOG.md` içinde güncellendi.
- [ ] `v1.0.0` biçiminde etiket gönderildi. **Sürüm** iş akışı paketleri taslak olarak ekler.
- [ ] Taslaktaki MSI indirilip denendi, ardından **Publish release** denildi.
- [ ] Depo ayarlarında **Security → Private vulnerability reporting** açıldı.

## Chrome Web Store

- [ ] Geliştirici hesabı açıldı (tek seferlik kayıt ücreti ve iki adımlı doğrulama gerekir).
- [ ] `dist/AcikIE-webstore.zip` yüklendi.
- [ ] Gizlilik adresi: `https://github.com/haktanbozer/AcikIE/blob/main/GIZLILIK.md`
- [ ] Ekran görüntüleri eklendi (1280×800): `docs/magaza-cihazlar.png`, `docs/magaza-yardim.png`.
- [ ] İnceleme notuna yardımcı programın indirme adresi yazıldı.
- [ ] Mağazanın verdiği eklenti kimliği `packaging/*.json` ve `install/common.psm1` içine **eklendi** ve yeni MSI yayımlandı.
      Bu yapılmadan mağazadaki eklenti yardımcı programa bağlanamaz.

### Hazır metinler

**Kısa açıklama:** Internet Explorer ve ActiveX isteyen eski DVR/NVR, IP kamera ve kurumsal sayfaları sekme içinde açar.

**Tek amaç:** Kullanıcının onayladığı eski sayfaları, bilgisayara ayrıca kurulan açık kaynaklı yardımcı program aracılığıyla IE
motoruyla sekme içinde göstermek.

| İzin | Gerekçe |
|---|---|
| `nativeMessaging` | IE motorunu barındıran yardımcı programla konuşmak |
| `storage` | Onaylı cihaz listesini ve ayarlarını saklamak |
| `contextMenus` | "Bağlantıyı IE ile aç" menüsü |
| `activeTab` | Simgeye tıklanan sayfanın adresini almak |
| `webNavigation` | Onaylı cihazın adresine gidildiğinde sayfayı kendiliğinden açmak |

## Kod imzası

İmzasız MSI'da Windows uyarı gösterir. Açık kaynak projeler için [SignPath Foundation](https://signpath.org/) ücretsiz imza
başvurusu alıyor; kabul koşulları kendi sayfalarındadır. Ücretli seçenek bir sertifika sağlayıcısından kod imzalama
sertifikasıdır. İmzada hem iki `exe` hem MSI imzalanmalıdır.
