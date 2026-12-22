using System;
using System.Collections.Generic;

namespace AcikIE
{
    /// <summary>
    /// IE motorunun hangi adresleri açabileceğine karar verir. Yalnızca kullanıcının onayladığı
    /// sunucular (port fark etmez; DVR'lar genelde birden çok port kullanır) yüklenir.
    /// </summary>
    internal sealed class SitePolicy
    {
        private readonly HashSet<string> hosts = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        public void Allow(string host)
        {
            if (!string.IsNullOrWhiteSpace(host)) hosts.Add(Normalize(host));
        }

        public static bool IsWebUrl(string url)
        {
            Uri uri;
            return Uri.TryCreate(url, UriKind.Absolute, out uri) &&
                   (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);
        }

        public bool IsAllowed(string url)
        {
            if (string.IsNullOrEmpty(url)) return true;
            if (IsWebUrl(url)) return hosts.Contains(Normalize(new Uri(url).IdnHost));
            return url.StartsWith("about:", StringComparison.OrdinalIgnoreCase) ||
                   // Sayfanın kendi betikleri zaten çalışabildiği için ek yetki vermez.
                   url.StartsWith("javascript:", StringComparison.OrdinalIgnoreCase) ||
                   // IE'nin yerleşik hata sayfaları.
                   url.StartsWith("res://ieframe.dll/", StringComparison.OrdinalIgnoreCase);
        }

        private static string Normalize(string host)
        {
            return host.Trim().Trim('[', ']').TrimEnd('.');
        }
    }
}
