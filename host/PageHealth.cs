using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using System.Windows.Forms;
using Microsoft.Win32;

namespace AcikIE
{
    /// <summary>
    /// Yüklenen sayfaya bakıp kullanıcıya yardımcı olacak ipuçlarını toplar: kurulu olmayan ActiveX,
    /// yanlış bit sürümü, sayfanın istediği kurulum dosyası, boş sayfa. Sayfayı değiştirmez.
    /// </summary>
    internal sealed class PageHealth
    {
        private const int MaxText = 20000;
        private const int MaxScript = 200000;
        private const int MaxDocuments = 20;
        private static readonly Regex ClassId = new Regex(
            @"classid\s*=\s*\\?[""']?\s*clsid:\s*\{?([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})", RegexOptions.IgnoreCase);
        private static readonly Regex Installer = new Regex(@"[\w.\-]{1,60}\.(?:exe|cab|msi)\b", RegexOptions.IgnoreCase);
        private static readonly Regex AsksInstall = new Regex(
            @"(install|download|kur|yükle|indir|安装|下载)", RegexOptions.IgnoreCase);
        private static readonly Regex AboutPlugin = new Regex(
            @"(active\s*-?x|plug-?ins?|\bocx\b|eklenti|控件|插件)", RegexOptions.IgnoreCase);

        /// <summary>Hiçbir bit sürümünde kurulu olmayan denetim var.</summary>
        public bool Missing { get; private set; }
        /// <summary>Denetim kurulu ama yalnızca diğer bit sürümünde (32 veya 64); yoksa 0.</summary>
        public int OtherBits { get; private set; }
        /// <summary>Sayfa metni açıkça eklenti kurulmasını istiyor.</summary>
        public bool Asks { get; private set; }
        public string File { get; private set; }
        public string Link { get; private set; }
        public bool Blank { get; private set; }

        public static PageHealth Inspect(HtmlDocument top)
        {
            var health = new PageHealth { File = "", Link = "", Blank = true };
            var seen = 0;
            health.Visit(top, ref seen);
            return health;
        }

        private void Visit(HtmlDocument document, ref int seen)
        {
            if (document == null || document.Body == null || ++seen > MaxDocuments) return;

            foreach (HtmlElement element in document.GetElementsByTagName("object"))
            {
                Blank = false;
                var match = ClassId.Match(element.OuterHtml ?? "");
                if (match.Success) CheckControl(match.Groups[1].Value, true);
            }

            // Birçok DVR sayfası denetimi betikle yazar, açılamazsa kaldırır. Betikte adı geçen denetim
            // yalnızca diğer bit sürümünde kuruluysa bu güçlü bir ipucudur; kurulu değilse bir şey söylemez.
            foreach (HtmlElement script in document.GetElementsByTagName("script"))
            {
                var code = script.OuterHtml ?? "";
                if (code.Length > MaxScript) code = code.Substring(0, MaxScript);
                foreach (Match match in ClassId.Matches(code)) CheckControl(match.Groups[1].Value, false);
            }

            var text = document.Body.InnerText ?? "";
            if (text.Length > MaxText) text = text.Substring(0, MaxText);
            if (text.Trim().Length > 0) Blank = false;
            foreach (var tag in new[] { "img", "embed", "input", "canvas", "svg", "video", "button" })
                if (Blank && document.GetElementsByTagName(tag).Count > 0) Blank = false;

            var file = Installer.Match(text);
            if (AsksInstall.IsMatch(text) && AboutPlugin.IsMatch(text))
            {
                if (file.Success)
                {
                    Asks = true;
                    if (File.Length == 0) File = file.Value;
                }
            }
            foreach (HtmlElement link in document.Links)
            {
                Uri uri;
                if (Link.Length > 0 || !Uri.TryCreate(link.GetAttribute("href"), UriKind.Absolute, out uri)) continue;
                var name = Installer.Match(uri.AbsolutePath);
                if (!SitePolicy.IsWebUrl(uri.AbsoluteUri) || !name.Success) continue;
                Link = uri.AbsoluteUri;
                if (File.Length == 0) File = name.Value;
            }

            var frames = document.Window == null ? null : document.Window.Frames;
            if (frames == null) return;
            foreach (HtmlWindow frame in frames)
            {
                try { Visit(frame.Document, ref seen); }
                catch (UnauthorizedAccessException) { Blank = false; } // Başka sunucunun çerçevesi okunamaz.
            }
        }

        private void CheckControl(string clsid, bool onPage)
        {
            var own = Environment.Is64BitProcess ? RegistryView.Registry64 : RegistryView.Registry32;
            var other = Environment.Is64BitProcess ? RegistryView.Registry32 : RegistryView.Registry64;
            if (IsRegistered(clsid, own)) return;
            if (Environment.Is64BitOperatingSystem && IsRegistered(clsid, other)) OtherBits = Environment.Is64BitProcess ? 32 : 64;
            else if (onPage) Missing = true;
        }

        private static bool IsRegistered(string clsid, RegistryView view)
        {
            using (var root = RegistryKey.OpenBaseKey(RegistryHive.ClassesRoot, view))
            {
                foreach (var server in new[] { "InprocServer32", "LocalServer32" })
                    using (var key = root.OpenSubKey(@"CLSID\{" + clsid + @"}\" + server))
                        if (key != null) return true;
            }
            return false;
        }
    }
}
