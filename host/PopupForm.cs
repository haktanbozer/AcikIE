using System;
using System.Drawing;
using System.Windows.Forms;

namespace AcikIE
{
    /// <summary>Sayfanın window.open ile açtığı pencere (ör. kayıt izleme, ayarlar).</summary>
    internal sealed class PopupForm : Form
    {
        public readonly IeBrowser Browser;

        public PopupForm(SitePolicy policy, int zoom)
        {
            AutoScaleMode = AutoScaleMode.None;
            Text = "AcikIE";
            ClientSize = new Size(1024, 720);
            StartPosition = FormStartPosition.CenterScreen;
            Browser = new IeBrowser(policy);
            Controls.Add(Browser);
            Browser.SetZoom(zoom);
            // Başlığı sayfa belirler; kullanıcı gerçek sunucuyu da görsün.
            Browser.DocumentTitleChanged += (s, e) => UpdateTitle();
            Browser.Navigated += (s, e) => UpdateTitle();
            Browser.CloseRequested += Close;
        }

        private void UpdateTitle()
        {
            var host = Browser.Url == null ? "" : Browser.Url.Host;
            Text = (host.Length > 0 ? "[" + host + "] " : "") + Browser.DocumentTitle;
        }
    }
}
