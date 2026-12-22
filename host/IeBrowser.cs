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
        public event Action<string> Blocked;
        public event Action CloseRequested;

        public IeBrowser(SitePolicy policy)
        {
            this.policy = policy;
            Dock = DockStyle.Fill;
            // Silent=true, betik hatalarının yanında oturum açma ve ActiveX kurulum
            // pencerelerini de gizler; betik hataları aşağıda ayrıca susturuluyor.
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
                e.Cancel = true;
                RaiseBlocked(url);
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
                RaiseBlocked(url);
                return;
            }
            SuppressScriptErrors();
            ApplyZoom();
            base.OnNavigated(e);
        }

        protected override void OnDocumentCompleted(WebBrowserDocumentCompletedEventArgs e)
        {
            SuppressScriptErrors();
            ApplyZoom();
            base.OnDocumentCompleted(e);
        }

        private void RaiseBlocked(string url)
        {
            var handler = Blocked;
            if (handler != null) handler(url);
        }

        private void SuppressScriptErrors()
        {
            try
            {
                if (Document == null || Document.Window == null) return;
                Document.Window.Error -= OnScriptError;
                Document.Window.Error += OnScriptError;
            }
            catch (Exception ex)
            {
                // Belge değişirken erişim COM hatası verebilir; sayfayı etkilemez.
                Log.Info("script", ex.GetType().Name);
            }
        }

        private static void OnScriptError(object sender, HtmlElementErrorEventArgs e)
        {
            e.Handled = true;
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

        protected override void CreateSink()
        {
            base.CreateSink();
            cookie = new AxHost.ConnectionPointCookie(ActiveXInstance, new Sink(this), typeof(IWebBrowserEvents));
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
                    owner.RaiseBlocked(url);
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
