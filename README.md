# AcikIE

Internet Explorer ve ActiveX isteyen eski sayfaları **Chrome, Brave veya Edge sekmesinin içinde** açan, ücretsiz ve
açık kaynaklı Windows programı. Eski DVR/NVR kayıt cihazları, IP kameralar ve kurumsal paneller için yapıldı.

[![Test](https://github.com/haktanbozer/AcikIE/actions/workflows/test.yml/badge.svg)](https://github.com/haktanbozer/AcikIE/actions/workflows/test.yml)

![Cihazlar sayfası: isim, adres, otomatik açma, IE sürümü ve bit ayarları](docs/cihazlar.png)

**İçindekiler:** [Özellikler](#özellikler) · [Gereksinimler](#gereksinimler) · [Kurulum](#kurulum) ·
[Kullanım](#kullanım) · [Sorun giderme](#sorun-giderme) · [Güvenlik](#güvenlik) · [Güncelleme ve kaldırma](#güncelleme-ve-kaldırma) ·
[Toplu kurulum](#toplu-kurulum) · [Nasıl çalışır](#nasıl-çalışır) · [Geliştirme](#geliştirme)

## Özellikler

- Sayfayı gerçek IE motoruyla (MSHTML) sekmenin içinde açar; IE 7, 8, 9, 10 ve 11 modları vardır.
- 32 ve 64 bit ActiveX eklentilerini çalıştırır, yanlış olan seçiliyse doğrusunu önerir.
- Onayladığınız cihazın adresine gidince sayfayı kendiliğinden açar.
- Cihazlarınızı isimleriyle listeler: "Depo kamerası", "Ev DVR"...
- Tam ekran izleme ve tarayıcı kısayolları (Ctrl+T, Ctrl+W, F11...).
- Eksik eklenti, boş sayfa ve betik hatasında ne yapacağınızı Türkçe anlatır.
- Onaylamadığınız sitelerin IE motorunda çalışmasını engeller.
- Her sekme ayrı işlemdir: bir kamera eklentisi çökerse tarayıcı ve diğer sekmeler etkilenmez.

## Gereksinimler

| | |
|---|---|
| İşletim sistemi | 64 bit Windows 10 veya Windows 11 |
| Tarayıcı | Chrome, Brave veya Edge (116 ve üstü) |
| Yetki | Kurulum için yönetici izni; kullanım için gerekmez |
| Ek program | Yok. .NET Framework 4.8 güncel Windows'ta hazır gelir |

Kameranızın kendi ActiveX eklentisi (ör. `IE_Plugins.exe`) AcikIE'ye dahil değildir; cihazdan veya üreticiden alınır.

## Kurulum

### 1. Programı kurun

1. [Sürümler sayfasından](https://github.com/haktanbozer/AcikIE/releases) `AcikIE-1.0.0.msi` dosyasını indirin.
2. Dosyaya çift tıklayın ve yönetici iznini onaylayın.
3. Windows "bilinmeyen yayımcı" uyarısı gösterebilir, çünkü paket henüz dijital olarak imzalı değildir. Dosyayı yalnızca
   bu depodan indirdiyseniz **Ek bilgi → Yine de çalıştır** deyin. Dosyanın değişmediğini
   [doğrulayabilirsiniz](#indirilen-dosyayı-doğrulama).

Program bilgisayara bir kez kurulur ve tüm Windows kullanıcılarında çalışır. Kurulum bitince kalan adımı gösteren bir sayfa
açılır; aynı sayfaya Başlat menüsündeki **AcikIE** kısayolundan da ulaşabilirsiniz.

### 2. Eklentiyi tarayıcıya ekleyin

Her Windows kullanıcısı bunu kendi tarayıcısında bir kez yapar:

1. Adres çubuğuna yazın: Chrome için `chrome://extensions`, Brave için `brave://extensions`, Edge için `edge://extensions`.
2. **Geliştirici modu**nu açın.
3. **Paketlenmemiş öğe yükle** düğmesine basıp şu klasörü seçin:
   `C:\Program Files (x86)\AcikIE\extension`
4. Yapboz simgesine tıklayıp AcikIE'yi iğneleyin.

Chrome'da 2. ve 3. adımın yerleri (Brave ve Edge'de sayfanın görünümü biraz farklı olabilir):

![Chrome uzantılar sayfası: sağ üstte Geliştirici modu (2), sol üstte Paketlenmemiş öğe yükle (3)](docs/kurulum-uzantilar.png)

Eklenti doğru yüklendiyse listede şu kart görünür:

<img src="docs/kurulum-eklendi.png" width="432" alt="Uzantılar listesinde AcikIE kartı">

### Betikle kurulum

MSI kullanmak istemezseniz `AcikIE.zip` dosyasını tamamen çıkarıp `install.cmd` dosyasına çift tıklayın. Sonuç aynıdır,
yalnızca "Program ekle veya kaldır" listesinde görünmez. MSI, betikle kurulmuş bir sürümün üzerine kurulabilir.

### İndirilen dosyayı doğrulama

PowerShell'de çalıştırıp çıkan değeri sürüm sayfasındaki `SHA256SUMS.txt` ile karşılaştırın:

```powershell
Get-FileHash .\AcikIE-1.0.0.msi
```

## Kullanım

1. Kameranızın sayfasını açın, örneğin `http://192.168.1.108`.
2. **AcikIE simgesine** tıklayıp **Bu sayfayı IE ile aç** deyin.
3. Cihazı tanıyorsanız **Onayla ve aç** düğmesine basın. Bu cihaz artık adresi yazınca kendiliğinden açılır.

### Üst çubuk

| Düğme | Ne yapar |
|---|---|
| ← → ↻ | Geri, ileri, yenile |
| IE 11 | Sayfa bozuksa başka IE sürümü seçin; cihaz için hatırlanır |
| 32 bit | ActiveX türü. Kameraların çoğu 32 bittir |
| ⛶ | Tam ekran. Çıkmak için Esc ya da fareyi ekranın en üstüne götürün |
| ? | Görüntü gelmiyorsa yapılacaklar |
| Normal sekmede aç | Aynı adresi IE olmadan açar |
| Cihazlar | İsim verme, ekleme, otomatik açma, kaldırma |

### Cihaz listesi

AcikIE simgesine tıklayınca cihazlarınız listelenir. **Cihaz ekle veya düzenle** ile isim verebilir, otomatik açmayı cihaz
başına kapatabilirsiniz.

![Cihaz listesi](docs/liste.png)

### Kısayollar

Görüntü odaktayken de çalışır: `Ctrl+T` yeni sekme, `Ctrl+W` sekmeyi kapat, `Ctrl+N` yeni pencere, `Ctrl+L` adres çubuğu,
`Ctrl+Tab` ve `Ctrl+1–9` sekme değiştir, `F11` tam ekran, `Esc` tam ekrandan çık.

## Sorun giderme

| Belirti | Çözüm |
|---|---|
| Sayfa `IE_Plugins.exe`, `web.cab` veya "ActiveX" kurulmasını istiyor | Üreticinin eklentisini cihazdan, CD'den veya üreticinin resmi sitesinden alıp sağ tıklayarak **Yönetici olarak çalıştırın**, sayfayı yenileyin. Rastgele sitelerden indirmeyin |
| "Yayımcı doğrulanamadı", `web.cab` engellendi | Önce **32 bit** seçili mi bakın. Güvenlik ayarlarını düşürmeyin |
| Sayfa boş veya bozuk | IE sürümünü 9, 8, 7 olarak deneyin |
| "Yardımcı program bulunamadı" | MSI'ı yeniden kurun, tarayıcıyı tamamen kapatıp açın |
| Bilgisayar açıldıktan sonraki ilk açılış yavaş | Normaldir, birkaç saniye sürebilir. Sonrakiler yarım saniye civarındadır |
| Eklenti kurulu ama görüntü yok | **?** düğmesindeki adımları izleyin, sonra 64 biti deneyin |
| "IE penceresi kapandı" | Kamera eklentisi çökmüştür. **Yeniden aç** deyin |

Çözülmezse [sorun bildirin](https://github.com/haktanbozer/AcikIE/issues). Cihazın marka ve modelini, Windows ve tarayıcı
sürümünü, ekran ölçeğini yazın. Günlük dosyası `%LOCALAPPDATA%\AcikIE\host.log` konumundadır; cihazların **IP adreslerini**
içerir, parola içermez. Herkese açık bir kayda eklemeden önce IP adreslerini silin.

Çalıştığı bildirilen cihazlar: [CIHAZLAR.md](CIHAZLAR.md) ·
[Cihazınızı bildirin](https://github.com/haktanbozer/AcikIE/issues/new?template=cihaz.yml)

### Bilinen kısıtlar

- Yalnızca Windows'ta çalışır. ActiveX'in macOS, Linux veya telefonda karşılığı yoktur.
- Tarayıcının bazı menü ve bildirimleri IE alanının altında kalabilir.
- Kendi iş parçacığında çalışan bazı kamera eklentileri odaktayken kısayollar çalışmayabilir.
- Windows Server'da 64 bit ActiveX varsayılan güvenlik ayarlarıyla betikten çağrılamaz.
- Microsoft, IE modunu [en az 2029 sonuna kadar](https://learn.microsoft.com/lifecycle/faq/internet-explorer-microsoft-edge)
  destekliyor. Yeni cihaz alırken ActiveX istemeyen, ONVIF/RTSP destekli modelleri seçin.

## Güvenlik

ActiveX eklentileri, oturum açan kullanıcının yetkisiyle program çalıştırabilir. AcikIE bu riski azaltır ama yok edemez.

**AcikIE'nin yaptıkları**

- Yalnızca onayladığınız sunucular açılır. Çerçeve veya yönlendirmeyle gelen onaysız sayfalarda betik ve ActiveX
  çalıştırılmaz. Onaylı sayfanın onaysız sunucudan aldığı betikler de engellenir; resimler yüklenir.
- Yardımcı programı yalnızca AcikIE eklentisinin kimliği çağırabilir. Program yönetici yetkisiyle çalışmaz.
- Genel IE güvenlik ayarlarını değiştirmez; IE'de açık olup bu denetimde kapalı gelen korumaları kendisi için açar.
- Veri toplamaz, hiçbir yere bağlanmaz. Ayrıntılar: [GIZLILIK.md](GIZLILIK.md)

**Sizin yapmanız gerekenler**

- Yalnızca kendi cihazlarınızı onaylayın. Onay IP adresine verilir; başka bir ağda aynı IP'de başka cihaz olabilir.
- Kayıt cihazını internete doğrudan açmayın; uzaktan erişim için VPN kullanın.
- Fabrika parolasını değiştirin. HTTP kullanan cihazlarda parola ağda şifresiz gider.

Güvenlik açığı bulursanız herkese açık kayıt yerine
[özel bildirim](https://github.com/haktanbozer/AcikIE/security/advisories/new) kullanın.

## Güncelleme ve kaldırma

**Güncelleme:** Yeni MSI'ı çalıştırın; eskisinin yerine geçer, cihazlarınız korunur. Açık IE sekmeleri kapanabilir. Sonra
tarayıcının uzantılar sayfasında AcikIE'nin **yenile** simgesine basın.

**Kaldırma:** Windows Ayarlar → Uygulamalar → AcikIE → Kaldır. Eklentiyi tarayıcının uzantılar sayfasından ayrıca kaldırın.
Betikle kurduysanız `uninstall.cmd` dosyasını çalıştırın. Kameranızın kendi eklentisine dokunulmaz.

## Toplu kurulum

MSI sessiz kurulabilir; Intune veya Grup İlkesi ile dağıtılabilir:

```bat
msiexec /i AcikIE-1.0.0.msi /qn /norestart
```

```bat
msiexec /x AcikIE-1.0.0.msi /qn /norestart
```

Eklenti şimdilik her kullanıcı tarafından elle eklenir. Web Store'da yayımlandığında `ExtensionInstallForcelist` ilkesiyle
merkezden kurulabilecek.

## Nasıl çalışır

Chrome ActiveX çalıştıramaz. AcikIE bu yüzden iki parçadır:

```
Tarayıcı sekmesi (extension/viewer.html)
   │  Native Messaging: adres, alanın konumu, görünürlük
   ▼
AcikIE.Host.exe / AcikIE.Host64.exe   her sekme için ayrı işlem
   └─ MSHTML (IE motoru) penceresi, sekmedeki boş alanın tam üstünde durur
```

| Klasör | İçerik |
|---|---|
| `extension/` | Tarayıcı eklentisi (Manifest V3) |
| `host/` | Yardımcı program (C#, .NET Framework 4.8) |
| `packaging/` | MSI tanımı ve kurulum sonrası sayfa |
| `install/` | Betikle kurulum ve kaldırma |
| `tests/` | Eklenti, Windows ve MSI testleri |

**İzinler:** `nativeMessaging` yardımcı programla konuşmak, `storage` cihaz listesini saklamak, `contextMenus` sağ tık menüsü,
`activeTab` simgeye tıkladığınız sayfanın adresi, `webNavigation` onaylı cihaza gidildiğini anlamak için gerekir.

## Geliştirme

.NET 8 SDK, Python 3 ve MSI için `wixl` (`apt install wixl`) gerekir. Linux'ta derlenir:

```bash
./build.sh
```

Çıktılar `dist/` klasöründedir: MSI, `AcikIE.zip`, `AcikIE-webstore.zip` ve `SHA256SUMS.txt`. Eklenti testleri:

```bash
npm install && npx playwright install chromium && npm run test:extension
```

Windows testleri her gönderimde GitHub Actions'ta çalışır: MSI kurulumu, yükseltme ve kaldırma; IE 7–11; 32 ve 64 bit ActiveX;
Chrome, Brave ve Edge; ekran ölçeği, klavye, tam ekran; kilitlenen ve çöken eklentiler; bellek ve uzun kullanım. Gerçek kamera
eklentileri otomatik testlere dahil değildir.

Yeni sürüm çıkarma ve mağaza adımları: [docs/YAYIN.md](docs/YAYIN.md) · Değişiklikler: [CHANGELOG.md](CHANGELOG.md)

## Lisans

[MIT](LICENSE). AcikIE bağımsız bir projedir; Microsoft, Google veya Brave ile bağlantısı yoktur. Internet Explorer ve ActiveX,
Microsoft'un ticari markalarıdır.
