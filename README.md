# AcikIE

Internet Explorer ve ActiveX isteyen eski sayfaları (DVR/NVR, IP kamera, kurumsal paneller) Chrome, Edge veya
Brave sekmesinin içinde açan, ücretsiz ve açık kaynaklı araç. **Durum: 0.3 prototip.**

## Kurulum

Gerekenler: Windows 10/11 ve yönetici izni. Program bilgisayara bir kez kurulur, tüm Windows kullanıcılarında çalışır.

1. `AcikIE.zip` dosyasını bir klasöre **tamamen** çıkarın.
2. `install.cmd` dosyasına çift tıklayın ve yönetici iznini onaylayın.
3. Her kullanıcı, tarayıcısında bir kez:
   `chrome://extensions` → **Geliştirici modu** → **Paketlenmemiş öğe yükle** →
   `C:\Program Files (x86)\AcikIE\extension`

Brave'de `brave://extensions`, Edge'de `edge://extensions` adresini kullanın.

Eklenti Web Store'da yayımlanınca 3. adım kalkacak. Kaldırmak için `uninstall.cmd` dosyasını çalıştırın.

## Kullanım

- Cihazın sayfasındayken **AcikIE simgesine** tıklayın veya bir bağlantıya sağ tıklayıp **Bağlantıyı IE ile aç** deyin.
- İlk açılışta site için onay istenir. Onaylar **Siteler** düğmesinden yönetilir.
- Sayfa bozuk görünürse üst çubuktan başka bir **IE sürümü** seçin; seçim o site için hatırlanır.
- Cihaz ActiveX eklentisi isterse, üreticinin verdiği kurulum dosyasını (`.exe`) yönetici olarak kurup sayfayı yenileyin.

## Nasıl çalışır

```
Chrome sekmesi (extension/viewer.html)
   │  Native Messaging: adres, alanın konumu, görünürlük
   ▼
AcikIE.Host.exe  (her sekme için ayrı, 32 bit işlem)
   └─ MSHTML (IE motoru) penceresi, sekmedeki boş alanın tam üstünde durur
```

| Klasör | İçerik |
|---|---|
| `extension/` | Chrome/Edge eklentisi (Manifest V3) |
| `host/` | Yardımcı program (C#, .NET Framework 4.8) |
| `install/` | Bilgisayar geneli kurulum ve kaldırma |
| `tests/` | Eklenti testleri (sahte yardımcı programla) |

## Güvenlik

ActiveX, oturum açan kullanıcının yetkisiyle program çalıştırabilir. Bu yüzden:

- Yalnızca onayladığınız sunucular açılır. Çerçeve veya yönlendirmeyle gelen onaysız sayfalarda betik ve ActiveX
  çalıştırılmaz. Onaylı bir sayfanın onaysız sunucudan aldığı betikler de engellenir ve onayınız istenir; resimler
  yüklenir.
- Yardımcı programı yalnızca bu eklentinin kimliği çağırabilir.
- Genel IE güvenlik ayarları değiştirilmez. IE'de açık olup bu denetimde varsayılan olarak kapalı duran korumalar
  yalnızca bu program için açılır.

Bilmediğiniz siteleri onaylamayın ve cihazlarınızı internete doğrudan açmayın.

## Bilinen kısıtlar

- Yalnızca 32 bit ActiveX eklentileri çalışır.
- Klavye odağı IE alanındayken Ctrl+T gibi Chrome kısayolları çalışmaz.
- Chrome'un bazı menü ve bildirimleri IE alanının altında kalabilir.
- Pencere hızlı taşınırken IE alanı kısa bir gecikmeyle takip edebilir.

## Testler

Her gönderimde GitHub Actions, gerçek Windows'ta kurulumu, IE 7–11 modlarını, 32 bit ActiveX'i, pencere takibini,
%125/%150 ölçeği, Edge ve Brave'i, kilitlenen ve çöken eklentileri, eşzamanlı sekmeleri, klavye girişini
ve beş dakikalık sürekli kullanımı dener.
Gerçek kamera eklentileri bu testlere dahil değildir.

## Sorun bildirme

Günlük: `%LOCALAPPDATA%\AcikIE\host.log`. Sunucu adlarını içerir, adres yollarını ve parolaları içermez.
Cihazın marka/modelini, Windows sürümünü ve ekran ölçeğini (%100, %125...) de yazın.

## Geliştirme

```bash
./build.sh                      # dist/AcikIE.zip (.NET 8 SDK gerekir)
```

```bash
node tests/extension.test.js    # Playwright gerekir (Linux)
```

Eklenti kimliği `manifest.json` içindeki `key` ile sabittir. Web Store farklı bir kimlik verirse
`install/common.psm1` içindeki `$ExtensionId` güncellenmelidir.

## Lisans

MIT
