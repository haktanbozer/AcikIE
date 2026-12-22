using System;
using System.Collections;
using System.Collections.Generic;
using System.Drawing;
using System.Globalization;
using System.IO;
using System.Windows.Forms;

namespace AcikIE
{
    /// <summary>Chrome sekmesindeki boş alanın tam üstünde duran çerçevesiz IE penceresi.</summary>
    internal sealed class HostForm : Form
    {
        private readonly NativeChannel channel;
        private readonly SitePolicy policy = new SitePolicy();
        private readonly ChromeTracker tracker = new ChromeTracker();
        private readonly Timer rehostTimer = new Timer { Interval = 150 };
        private int rehostAttempts;
        private IntPtr rehostFrom;     // Sekmenin ayrıldığı pencere.
        private string rehostTitle = "";

        // Kanca olayı kaçırılırsa (ör. sayfa penceresi geç oluşursa) konumu düzeltir.
        private readonly Timer placeTimer = new Timer { Interval = 200 };

        // Sayfalar eklenti uyarısını çoğunlukla yüklendikten sonra betikle yazar; biraz bekleyip bak.
        private readonly Timer healthTimer = new Timer { Interval = 2000 };
        private readonly Shortcuts shortcuts;

        private IeBrowser browser;
        private Rectangle bounds;      // Sayfa alanına göre, fiziksel piksel.
        private Size viewport;         // Sayfa alanının tamamı, fiziksel piksel.
        private bool wantVisible;
        private string pendingUrl;     // Motor hazır olana kadar istenen son adres.
        private int zoom = 100;

        public HostForm(NativeChannel channel, IntPtr chromeWindow)
        {
            this.channel = channel;
            AutoScaleMode = AutoScaleMode.None;
            FormBorderStyle = FormBorderStyle.None;
            StartPosition = FormStartPosition.Manual;
            ShowInTaskbar = false;
            BackColor = Color.White;
            Text = "AcikIE";

            shortcuts = new Shortcuts(this, OnShortcut);
            Application.AddMessageFilter(shortcuts);
            healthTimer.Tick += (s, e) => ReportHealth();
            tracker.Moved += Place;
            placeTimer.Tick += (s, e) => Place();
            placeTimer.Start();
            rehostTimer.Tick += (s, e) => TryRehost();
            // İlk açılışta Chrome tutamacı verir; vermezse öndeki pencereden bulunur.
            if (tracker.Attach(chromeWindow)) NativeMethods.SetOwner(Handle, tracker.Window);
            else StartRehost("");
        }

        protected override bool ShowWithoutActivation { get { return true; } }

        protected override CreateParams CreateParams
        {
            get
            {
                var cp = base.CreateParams;
                cp.ExStyle |= 0x80;        // WS_EX_TOOLWINDOW: Alt+Tab'da görünme.
                cp.Style |= 0x02000000;    // WS_CLIPCHILDREN: video alanı titremesin.
                return cp;
            }
        }

        public void HandleMessage(Dictionary<string, object> m)
        {
            try
            {
                switch (Str(m, "type"))
                {
                    case "open": Open(m); break;
                    case "bounds": SetBounds(m); break;
                    case "visibility":
                        wantVisible = Bool(m, "visible");
                        Place();
                        break;
                    case "allow": policy.Allow(Str(m, "host")); break;
                    case "navigate": NavigateTo(Str(m, "url")); break;
                    case "back": if (browser != null) browser.GoBack(); break;
                    case "forward": if (browser != null) browser.GoForward(); break;
                    case "refresh": if (browser != null) browser.Refresh(WebBrowserRefreshOption.Completely); break;
                    case "fullscreen": shortcuts.Fullscreen = Bool(m, "on"); break;
                    case "stop": if (browser != null) browser.Stop(); break;
                    case "rehost": StartRehost(Str(m, "title")); break;
                }
            }
            catch (Exception ex)
            {
                Log.Error("mesaj", ex);
                channel.Send("error", "message", ex.Message);
            }
        }

        private void Open(Dictionary<string, object> m)
        {
            if (browser != null) return;
            var hosts = Get(m, "allowedHosts") as IEnumerable;
            if (hosts != null) foreach (var host in hosts) policy.Allow(host as string);

            var mode = Int(m, "ieMode", 11);
            var modeLock = new IeMode(mode, Path.GetFileName(Application.ExecutablePath));

            try { StartBrowser(mode, modeLock, Str(m, "url")); }
            catch { modeLock.Dispose(); throw; } // Diğer sekmeler kilidi beklemesin.
        }

        private void StartBrowser(int mode, IeMode modeLock, string url)
        {
            pendingUrl = url;
            browser = new IeBrowser(policy);
            browser.SetZoom(zoom);
            browser.DocumentTitleChanged += (s, e) => channel.Send("title", "text", browser.DocumentTitle);
            browser.Navigated += (s, e) =>
            {
                SendState();
                RestartHealth();
            };
            browser.DocumentCompleted += (s, e) =>
            {
                SendState();
                RestartHealth();
            };
            browser.CanGoBackChanged += (s, e) => SendState();
            browser.CanGoForwardChanged += (s, e) => SendState();
            browser.Blocked += SendBlocked;
            browser.CloseRequested += () => channel.Send("closed");
            browser.NewWindowRequested += OnNewWindow;
            Controls.Add(browser);
            Place();

            Log.Info("open", "IE" + mode + " " + IntPtr.Size * 8 + " bit motor=" + browser.Version);
            channel.Send("ready", "version", Application.ProductVersion, "engine", browser.Version.ToString(),
                "bits", IntPtr.Size * 8);

            // Önce boş belge: IE sürümü burada okunur. Yavaş bir cihazı beklerken kilit tutulmaz.
            WebBrowserDocumentCompletedEventHandler first = null;
            first = (s, e) =>
            {
                browser.DocumentCompleted -= first;
                modeLock.Dispose();
                var next = pendingUrl;
                pendingUrl = null;
                HandleMessage(new Dictionary<string, object> { { "type", "navigate" }, { "url", next } });
            };
            browser.DocumentCompleted += first;
            browser.Navigate("about:blank");
        }

        private void NavigateTo(string url)
        {
            if (browser == null) return;
            if (!SitePolicy.IsWebUrl(url)) throw new ArgumentException("Yalnızca http ve https adresleri açılabilir.");
            if (!policy.IsAllowed(url))
            {
                SendBlocked(url, false);
                return;
            }
            if (pendingUrl != null)
            {
                pendingUrl = url; // Kullanıcı açılışı beklemeden başka adres istedi.
                return;
            }
            Log.Info("git", new Uri(url).Host);
            try { browser.Navigate(url); }
            catch (System.Runtime.InteropServices.COMException ex)
            {
                const int Busy = unchecked((int)0x800700AA); // IE'nin bir uyarı penceresi açık.
                if (ex.ErrorCode != Busy) throw;
                channel.Send("error", "message", "IE bir uyarı penceresi gösteriyor. Önce onu kapatıp yeniden deneyin.");
            }
        }

        private void SendBlocked(string url, bool content)
        {
            channel.Send("blocked", "url", url, "content", content);
        }

        /// <summary>
        /// Odak bizdeyken kapanırsak Windows sıradaki herhangi bir programı öne getirebiliyor; odağı
        /// önce tarayıcıya geri ver.
        /// </summary>
        public void HandOver()
        {
            uint pid;
            NativeMethods.GetWindowThreadProcessId(NativeMethods.GetForegroundWindow(), out pid);
            if (pid == System.Diagnostics.Process.GetCurrentProcess().Id && NativeMethods.IsWindow(tracker.Window))
                NativeMethods.SetForegroundWindow(tracker.Window);
            Application.Exit();
        }

        protected override void OnActivated(EventArgs e)
        {
            base.OnActivated(e);
            channel.Send("focus", "on", true);
        }

        protected override void OnDeactivate(EventArgs e)
        {
            base.OnDeactivate(e);
            channel.Send("focus", "on", false);
        }

        private void OnShortcut(string name)
        {
            // Klavye tarayıcıya geçsin; yoksa yeni sekmede yazılanlar IE alanına giderdi.
            NativeMethods.SetForegroundWindow(tracker.Window);
            channel.Send("shortcut", "name", name);
        }

        /// <summary>
        /// Yalnızca sayfanın tamamlanmasına bağlanmaz: eklenti açılamayınca IE'nin gösterdiği uyarı penceresi,
        /// kapatılana kadar sayfayı "tamamlanmadı" durumunda bekletir; yardım tam o sırada gerekir.
        /// </summary>
        private void RestartHealth()
        {
            healthTimer.Stop();
            healthTimer.Start();
        }

        private void ReportHealth()
        {
            healthTimer.Stop();
            if (browser.Url == null || !SitePolicy.IsWebUrl(browser.Url.ToString())) return;
            try
            {
                var health = PageHealth.Inspect(browser.Document);
                channel.Send("health", "url", browser.Url.ToString(), "errors", browser.ScriptErrors,
                    "blank", health.Blank, "missing", health.Missing, "otherBits", health.OtherBits,
                    "asks", health.Asks, "file", health.File, "link", health.Link);
            }
            catch (Exception ex)
            {
                // Sayfa o anda değişiyorsa okunamaz; yeni sayfa tamamlanınca yeniden bakılır.
                Log.Info("saglik", ex.GetType().Name);
            }
        }

        private void SendState()
        {
            channel.Send("state", "url", browser.Url == null ? "" : browser.Url.ToString(),
                "canGoBack", browser.CanGoBack, "canGoForward", browser.CanGoForward, "busy", browser.IsBusy);
        }

        private void OnNewWindow(NewWindowArgs args)
        {
            var popup = new PopupForm(policy, zoom);
            popup.Browser.NewWindowRequested += OnNewWindow;
            popup.Browser.Blocked += SendBlocked;
            popup.Show();
            args.Target = popup.Browser;
        }

        private void SetBounds(Dictionary<string, object> m)
        {
            bounds = new Rectangle(Int(m, "x", 0), Int(m, "y", 0),
                Math.Max(0, Int(m, "width", 0)), Math.Max(0, Int(m, "height", 0)));
            viewport = new Size(Int(m, "viewportWidth", 0), Int(m, "viewportHeight", 0));
            zoom = Int(m, "zoom", 100);
            if (browser != null) browser.SetZoom(zoom);
            Place();
        }

        private void Place()
        {
            if (!IsHandleCreated || IsDisposed) return;
            const uint keep = NativeMethods.SWP_NOACTIVATE | NativeMethods.SWP_NOZORDER;
            var shown = NativeMethods.IsWindowVisible(Handle);

            // Chrome simge durumundaysa da origin null olur ve pencere gizlenir.
            // Yeni pencere bulunana kadar eski pencerenin üstünde kalma.
            // Motor hazır değilken de gösterme: eklentinin "başlatılıyor" yazısı görünsün.
            var origin = wantVisible && browser != null && !rehostTimer.Enabled && bounds.Width > 0 && bounds.Height > 0 ? tracker.PageOrigin(viewport) : null;
            if (origin == null)
            {
                if (shown)
                    NativeMethods.SetWindowPos(Handle, IntPtr.Zero, 0, 0, 0, 0,
                        keep | NativeMethods.SWP_NOMOVE | NativeMethods.SWP_NOSIZE | NativeMethods.SWP_HIDEWINDOW);
                return;
            }

            // Önce taşı, sonra göster: eski yerinde bir an görünmesin.
            var target = new Rectangle(origin.Value.X + bounds.X, origin.Value.Y + bounds.Y, bounds.Width, bounds.Height);
            NativeMethods.RECT now;
            if (!NativeMethods.GetWindowRect(Handle, out now) ||
                now.Left != target.X || now.Top != target.Y || now.Width != target.Width || now.Height != target.Height)
                NativeMethods.SetWindowPos(Handle, IntPtr.Zero, target.X, target.Y, target.Width, target.Height, keep);
            if (shown) return;
            if (!Visible) Visible = true; // WinForms alt denetimleri ancak böyle oluşturur.
            if (!NativeMethods.IsWindowVisible(Handle))
                NativeMethods.SetWindowPos(Handle, IntPtr.Zero, 0, 0, 0, 0,
                    keep | NativeMethods.SWP_NOMOVE | NativeMethods.SWP_NOSIZE | NativeMethods.SWP_SHOWWINDOW);
            NativeMethods.PlaceAbove(Handle, tracker.Window);
        }

        private void StartRehost(string title)
        {
            rehostAttempts = 0;
            rehostFrom = tracker.Window;
            rehostTitle = title;
            rehostTimer.Start();
            Place();
        }

        private void TryRehost()
        {
            var last = ++rehostAttempts >= 40;
            var found = tracker.FindMovedTo(rehostFrom, rehostTitle, rehostAttempts > 7);
            if (found == IntPtr.Zero && !last) return;

            rehostTimer.Stop();
            if (tracker.Attach(found) || NativeMethods.IsWindow(tracker.Window))
            {
                NativeMethods.SetOwner(Handle, tracker.Window);
                Place();
                // Sahip değişince Windows sırayı kendisi düzeltmez.
                NativeMethods.PlaceAbove(Handle, tracker.Window);
            }
            else channel.Send("error", "message", "Chrome penceresi bulunamadı. Sekmeyi yenileyin.");
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            // Alt+F4 yalnızca IE alanını kapatıp boş bir sekme bırakmasın; sekmeyi eklenti kapatır.
            if (e.CloseReason == CloseReason.UserClosing)
            {
                e.Cancel = true;
                channel.Send("closed");
            }
            base.OnFormClosing(e);
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                Application.RemoveMessageFilter(shortcuts);
                healthTimer.Dispose();
                tracker.Dispose();
                rehostTimer.Dispose();
                placeTimer.Dispose();
            }
            base.Dispose(disposing);
        }

        private static object Get(Dictionary<string, object> m, string key)
        {
            object value;
            return m.TryGetValue(key, out value) ? value : null;
        }
        private static string Str(Dictionary<string, object> m, string key) { return Get(m, key) as string ?? ""; }
        private static bool Bool(Dictionary<string, object> m, string key) { return Get(m, key) as bool? ?? false; }
        private static int Int(Dictionary<string, object> m, string key, int fallback)
        {
            var value = Get(m, key);
            return value == null ? fallback
                : (int)Math.Round(Convert.ToDouble(value, CultureInfo.InvariantCulture));
        }
    }
}
