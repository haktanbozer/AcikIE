using System;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace AcikIE
{
    internal sealed class NewWindowArgs
    {
        public string Url;
        /// <summary>Sayfanın açtığı pencereyi barındıracak denetim.</summary>
        public IeBrowser Target;
    }

    /// <summary>
    /// WinForms WebBrowser (MSHTML) + WinForms'un açmadığı olaylar: hedef adresli yeni pencere ve
    /// pencerenin kendini kapatması.
    /// </summary>
    internal sealed class IeBrowser : WebBrowser
    {
        private const int OLECMDID_OPTICAL_ZOOM = 63;
        private const int OLECMDEXECOPT_DONTPROMPTUSER = 2;

        private readonly SitePolicy policy;
        private AxHost.ConnectionPointCookie cookie;
        private int zoomPercent = 100;

        public event Action<NewWindowArgs> NewWindowRequested;
        /// <summary>Adres ve sayfanın içeriği mi (çerçeve, betik) yoksa ana gezinme mi olduğu.</summary>
        public event Action<string, bool> Blocked;
        public event Action CloseRequested;
        /// <summary>Son ana gezinmeden beri görülen betik hatası sayısı.</summary>
        public int ScriptErrors { get; private set; }

        public IeBrowser(SitePolicy policy)
        {
            this.policy = policy;
            Dock = DockStyle.Fill;
            // Silent=true, betik hatalarının yanında oturum açma ve ActiveX kurulum
            // pencerelerini de gizler; betik hatalarını yalnızca DocHost.Exec susturur.
            ScriptErrorsSuppressed = false;
            AllowWebBrowserDrop = false;
            WebBrowserShortcutsEnabled = true;
        }

        public void SetZoom(int percent)
        {
            percent = Math.Max(10, Math.Min(1000, percent));
            if (percent == zoomPercent) return;
            zoomPercent = percent;
            ApplyZoom();
        }

        protected override void OnNavigating(WebBrowserNavigatingEventArgs e)
        {
            // Çerçeveler (frame) dahil her gezinme buradan geçer.
            var url = e.Url == null ? "" : e.Url.ToString();
            if (!policy.IsAllowed(url))
            {
                e.Cancel = true; // Bildirimi, çerçeveyi ayırt edebilen Sink.BeforeNavigate2 yapar.
                return;
            }
            base.OnNavigating(e);
        }

        protected override void OnNavigated(WebBrowserNavigatedEventArgs e)
        {
            // Sunucu yönlendirmeleri OnNavigating'e uğramadan başka siteye gidebilir.
            var url = e.Url == null ? "" : e.Url.ToString();
            if (!policy.IsAllowed(url))
            {
                Stop();
                Navigate("about:blank");
                RaiseBlocked(url, false);
                return;
            }
            ApplyZoom();
            base.OnNavigated(e);
        }

        protected override void OnDocumentCompleted(WebBrowserDocumentCompletedEventArgs e)
        {
            ApplyZoom();
            base.OnDocumentCompleted(e);
        }

        /// <summary>Tek sayfa onlarca işlem için sorabilir; aynı sunucuyu iki saniyede bir kez bildir.</summary>
        private void OnActionDenied(string url)
        {
            var host = new Uri(url).Host;
            if (host == deniedHost && deniedClock.ElapsedMilliseconds < 2000) return;
            deniedHost = host;
            deniedClock.Restart();
            // Motor bu çağrının içinden yanıt bekliyor; bildirimi çağrı bittikten sonra yap.
            if (IsHandleCreated) BeginInvoke(new Action(() => RaiseBlocked(url, true)));
        }

        private string deniedHost;
        private readonly System.Diagnostics.Stopwatch deniedClock = new System.Diagnostics.Stopwatch();

        private void RaiseBlocked(string url, bool content)
        {
            var handler = Blocked;
            if (handler != null) handler(url, content);
        }

        private void ApplyZoom()
        {
            if (zoomPercent == 100 && !zoomApplied) return;
            var ax = ActiveXInstance;
            if (ax == null) return;
            try
            {
                ax.GetType().InvokeMember("ExecWB", BindingFlags.InvokeMethod, null, ax,
                    new object[] { OLECMDID_OPTICAL_ZOOM, OLECMDEXECOPT_DONTPROMPTUSER, zoomPercent, null });
                zoomApplied = true;
            }
            catch (Exception ex)
            {
                // Belge hazır değilse başarısız olur; sayfa tamamlanınca yeniden denenir.
                Log.Info("zoom", (ex.InnerException ?? ex).GetType().Name);
            }
        }

        private bool zoomApplied;

        protected override void WndProc(ref Message m)
        {
            const int WM_PARENTNOTIFY = 0x0210, WM_DESTROY = 0x0002;
            const uint GA_PARENT = 1;
            // window.close(), WindowClosing olayı göndermeden IE denetimini yok edebiliyor.
            // Yalnızca doğrudan alt pencereye bak: gezinirken iç pencereler de yok edilir.
            var closed = m.Msg == WM_PARENTNOTIFY && ((long)m.WParam & 0xFFFF) == WM_DESTROY &&
                         !Disposing && !IsDisposed && NativeMethods.GetAncestor(m.LParam, GA_PARENT) == Handle;
            base.WndProc(ref m);
            var handler = CloseRequested;
            if (closed && handler != null && IsHandleCreated) BeginInvoke(handler);
        }

        protected override WebBrowserSiteBase CreateWebBrowserSiteBase()
        {
            return new DocHost(this);
        }

        /// <summary>
        /// MSHTML betik hatası penceresini açmadan önce buraya sorar. Eski cihaz sayfalarında hata
        /// yaygındır ve pencere, kapatılana kadar sayfayı kilitler.
        /// </summary>
        private sealed class DocHost : WebBrowserSite, IOleCommandTarget, IServiceProvider
        {
            private const uint OLECMDID_SHOWSCRIPTERROR = 40;
            private const int S_OK = 0;
            private const int OLECMDERR_E_NOTSUPPORTED = unchecked((int)0x80040100);
            private const int OLECMDERR_E_UNKNOWNGROUP = unchecked((int)0x80040104);
            private static readonly Guid DocHostCommands = new Guid("F38BC242-B950-11D1-8918-00C04FC2C836");

            private readonly IeBrowser owner;
            private readonly SecurityManager security;

            public DocHost(IeBrowser host) : base(host)
            {
                owner = host;
                security = new SecurityManager(host.policy, host.OnActionDenied);
            }

            public int QueryService(ref Guid service, ref Guid riid, out IntPtr result)
            {
                result = IntPtr.Zero;
                if (service != typeof(IInternetSecurityManager).GUID) return unchecked((int)0x80004002); // E_NOINTERFACE
                var unknown = Marshal.GetIUnknownForObject(security);
                try { return Marshal.QueryInterface(unknown, ref riid, out result); }
                finally { Marshal.Release(unknown); }
            }

            public int QueryStatus(IntPtr group, uint count, IntPtr commands, IntPtr text)
            {
                return OLECMDERR_E_NOTSUPPORTED;
            }

            public int Exec(IntPtr group, uint id, uint option, IntPtr input, IntPtr output)
            {
                if (group == IntPtr.Zero) return OLECMDERR_E_NOTSUPPORTED;
                if ((Guid)Marshal.PtrToStructure(group, typeof(Guid)) != DocHostCommands) return OLECMDERR_E_UNKNOWNGROUP;
                if (id != OLECMDID_SHOWSCRIPTERROR) return OLECMDERR_E_NOTSUPPORTED;
                owner.ScriptErrors++;
                // true: sayfadaki diğer betikler çalışmaya devam etsin.
                if (output != IntPtr.Zero) Marshal.GetNativeVariantForObject(true, output);
                return S_OK;
            }
        }

        [ComImport, Guid("6D5140C1-7436-11CE-8034-00AA006009FA"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        private interface IServiceProvider
        {
            [PreserveSig] int QueryService(ref Guid service, ref Guid riid, out IntPtr result);
        }

        [ComImport, Guid("B722BCCB-4E68-101B-A2BC-00AA00404770"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        private interface IOleCommandTarget
        {
            [PreserveSig] int QueryStatus(IntPtr group, uint count, IntPtr commands, IntPtr text);
            [PreserveSig] int Exec(IntPtr group, uint id, uint option, IntPtr input, IntPtr output);
        }

        protected override void CreateSink()
        {
            cookie = new AxHost.ConnectionPointCookie(ActiveXInstance, new Sink(this), typeof(IWebBrowserEvents));
            base.CreateSink();
        }

        protected override void DetachSink()
        {
            if (cookie != null)
            {
                cookie.Disconnect();
                cookie = null;
            }
            base.DetachSink();
        }

        [ComImport, Guid("34A715A0-6587-11D0-924A-0020AFC7AC4D"),
         InterfaceType(ComInterfaceType.InterfaceIsIDispatch), TypeLibType(TypeLibTypeFlags.FHidden)]
        private interface IWebBrowserEvents
        {
            [DispId(250)]
            void BeforeNavigate2([In, MarshalAs(UnmanagedType.IDispatch)] object pDisp, [In] ref object url,
                [In] ref object flags, [In] ref object targetFrameName, [In] ref object postData,
                [In] ref object headers, [In, Out] ref bool cancel);

            [DispId(263)]
            void WindowClosing([In] bool isChildWindow, [In, Out] ref bool cancel);

            [DispId(273)]
            void NewWindow3([In, Out, MarshalAs(UnmanagedType.IDispatch)] ref object ppDisp, [In, Out] ref bool cancel,
                [In] uint flags, [In, MarshalAs(UnmanagedType.BStr)] string urlContext,
                [In, MarshalAs(UnmanagedType.BStr)] string url);
        }

        [ClassInterface(ClassInterfaceType.None)]
        private sealed class Sink : StandardOleMarshalObject, IWebBrowserEvents
        {
            private readonly IeBrowser owner;
            public Sink(IeBrowser owner) { this.owner = owner; }

            public void BeforeNavigate2(object pDisp, ref object url, ref object flags, ref object targetFrameName,
                ref object postData, ref object headers, ref bool cancel)
            {
                var address = url as string;
                var top = ReferenceEquals(pDisp, owner.ActiveXInstance);
                if (owner.policy.IsAllowed(address))
                {
                    if (top) owner.ScriptErrors = 0;
                    return;
                }
                cancel = true;
                owner.RaiseBlocked(address, !top);
            }

            public void WindowClosing(bool isChildWindow, ref bool cancel)
            {
                cancel = true; // "Pencere kapatılsın mı?" sorusunu engelle, kararı biz verelim.
                var handler = owner.CloseRequested;
                if (handler != null) owner.BeginInvoke(handler);
            }

            public void NewWindow3(ref object ppDisp, ref bool cancel, uint flags, string urlContext, string url)
            {
                if (!owner.policy.IsAllowed(url))
                {
                    cancel = true;
                    owner.RaiseBlocked(url, false);
                    return;
                }
                var args = new NewWindowArgs { Url = url };
                var handler = owner.NewWindowRequested;
                if (handler != null) handler(args);
                if (args.Target == null)
                {
                    cancel = true;
                    return;
                }
                // window.opener ilişkisi bozulmasın diye pencereyi sayfaya geri ver.
                ppDisp = args.Target.ActiveXInstance;
            }
        }
    }
}
