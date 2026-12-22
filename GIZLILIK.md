# Gizlilik

*Son güncelleme: 22 Aralık 2026*

AcikIE **hiçbir veri toplamaz, satmaz veya paylaşmaz.** Sunucusu, kullanım ölçümü ve reklamı yoktur.

## Bilgisayarınızda saklananlar

| Ne | Nerede | Neden |
|---|---|---|
| Onayladığınız cihazların adresi, ismi ve ayarları | Tarayıcının eklenti deposu | Cihaz listesi ve otomatik açma |
| Hata günlüğü: zaman, cihazın sunucu adı veya IP adresi, teknik hata bilgisi | `%LOCALAPPDATA%\AcikIE\host.log`, en çok yaklaşık 512 KB | Sorun giderme |
| IE sürüm ve koruma ayarları | Kullanıcının kayıt defterinde, yalnızca AcikIE programı için | Sayfanın doğru açılması |

Günlüğe sayfa yolları, form içeriği ve parolalar yazılmaz.

## Erişilen ama saklanmayanlar

- **Gezinme adresleri** (`webNavigation`): Otomatik açma için sekmenin gittiği adres, cihaz listenizle bilgisayarınızda
  karşılaştırılır. Saklanmaz, hiçbir yere gönderilmez.
- **Klavye kısayolları:** IE alanı odaktayken yalnızca Ctrl+T gibi tarayıcı kısayolları tanınır. Yazdıklarınız kaydedilmez.

## Açtığınız sayfalar

Onayladığınız cihazlar ve onların ActiveX eklentileri kendi kurallarıyla çalışır; AcikIE bunları denetleyemez. IE motoru,
açtığı sayfalar için Windows'un kendi çerez, önbellek ve geçmişini kullanır.

## Silme

Eklentiyi tarayıcıdan kaldırınca cihaz listesi silinir. Günlüğü silmek için `%LOCALAPPDATA%\AcikIE` klasörünü silin.

Sorularınız için: [GitHub kayıtları](https://github.com/haktanbozer/AcikIE/issues)
