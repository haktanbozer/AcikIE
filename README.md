# AcikIE

Internet Explorer ve ActiveX isteyen eski sayfaları (DVR/NVR, IP kamera, kurumsal paneller) Chrome, Edge veya
Brave sekmesinin içinde açan, ücretsiz ve açık kaynaklı araç. **Durum: 0.4.1.**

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

- Cihazın sayfasındayken **AcikIE simgesine** tıklayıp **Bu sayfayı IE ile aç** deyin veya bir bağlantıya sağ tıklayın.
- İlk açılışta cihaz için onay istenir. Onayladığınız cihazın adresine sonraki gidişlerinizde sayfa **kendiliğinden**
  AcikIE'de açılır. Bunu cihaz başına kapatabilirsiniz.
- Simgeye tıklayınca **cihaz listeniz** çıkar. İsim vermek ve ayarlar için **Cihazlar** düğmesini kullanın.
- **⛶** veya F11 tam ekran yapar. Çıkmak için Esc'e basın ya da fareyi ekranın en üstüne götürün.
- Görüntü odaktayken Ctrl+T, Ctrl+W, Ctrl+N, Ctrl+L, Ctrl+Tab, Ctrl+1–9 ve F11 tarayıcıda çalışır.
- Sayfa bozuk görünürse üst çubuktan başka bir **IE sürümü** seçin; seçim o site için hatırlanır.
- Cihaz ActiveX eklentisi isterse, üreticinin verdiği kurulum dosyasını (`.exe`) yönetici olarak kurup sayfayı yenileyin.
  Üst çubuktaki **?** adımları gösterir. Eklenti 64 bit ise **64 bit** seçin.

Çalıştığı bildirilen cihazlar: [CIHAZLAR.md](CIHAZLAR.md). Sizinkini de
[bildirebilirsiniz](https://github.com/haktanbozer/AcikIE/issues/new?template=cihaz.yml).

## Nasıl çalışır

```
Chrome sekmesi (extension/viewer.html)
   │  Native Messaging: adres, alanın konumu, görünürlük
   ▼
AcikIE.Host.exe / AcikIE.Host64.exe  (her sekme için ayrı işlem; varsayılan 32 bit)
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
- Otomatik açma için eklenti, sekmelerin gittiği adresleri yerel olarak denetler (`webNavigation` izni). Hiçbir adres
  saklanmaz veya gönderilmez; yalnızca cihaz listenizdekiler tanınır.
- Genel IE güvenlik ayarları değiştirilmez. IE'de açık olup bu denetimde varsayılan olarak kapalı duran korumalar
  yalnızca bu program için açılır.

Bilmediğiniz siteleri onaylamayın ve cihazlarınızı internete doğrudan açmayın.

## Bilinen kısıtlar

- Windows Server'da 64 bit ActiveX varsayılan güvenlik ayarlarıyla betikten çağrılamaz; Windows 10/11'de bu kısıt yoktur.
- Kendi iş parçacığında çalışan bazı kamera eklentileri odaktayken kısayollar çalışmayabilir.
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
