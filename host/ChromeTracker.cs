using System;
using System.Drawing;

namespace AcikIE
{
    /// <summary>Chrome penceresini ve içindeki sayfa alanının ekrandaki yerini izler.</summary>
    internal sealed class ChromeTracker : IDisposable
    {
        private const string TopLevelClassPrefix = "Chrome_WidgetWin_";
        private const string PageClass = "Chrome_RenderWidgetHostHWND";
        private const uint GA_ROOT = 2;

        // Temsilci, kanca yaşadığı sürece çöp toplayıcıdan korunmalı.
        private readonly NativeMethods.WinEventProc callback;
        private IntPtr hook;

        public IntPtr Window { get; private set; }
        public event Action Moved;

        public ChromeTracker() { callback = OnWinEvent; }

        public bool Attach(IntPtr window)
        {
            if (window != IntPtr.Zero) window = NativeMethods.GetAncestor(window, GA_ROOT);
            if (window == IntPtr.Zero || !NativeMethods.IsWindow(window)) return false;
            if (window == Window) return true;
            Unhook();
            Window = window;
            uint pid;
            NativeMethods.GetWindowThreadProcessId(window, out pid);
            hook = NativeMethods.SetWinEventHook(NativeMethods.EVENT_OBJECT_LOCATIONCHANGE,
                NativeMethods.EVENT_OBJECT_LOCATIONCHANGE, IntPtr.Zero, callback, pid, 0, 0);
            var error = hook == IntPtr.Zero ? System.Runtime.InteropServices.Marshal.GetLastWin32Error() : 0;
            Log.Info("chrome", "bağlandı 0x" + window.ToInt64().ToString("X") + (error == 0 ? "" : " kanca hatası=" + error));
            return true;
        }

        /// <summary>
        /// Sekmenin taşındığı Chrome penceresini bulur. Pencere başlığı etkin sekmenin başlığıyla başlar;
        /// birden çok pencere uyarsa öndeki seçilir. Odak yeni pencereye geç gelebildiği için eski
        /// pencere ancak allowSame ile (bir süre bekledikten sonra) kabul edilir.
        /// </summary>
        public IntPtr FindMovedTo(IntPtr from, string title, bool allowSame)
        {
            uint pid = 0;
            if (NativeMethods.IsWindow(from)) NativeMethods.GetWindowThreadProcessId(from, out pid);
            var matches = new System.Collections.Generic.List<IntPtr>();
            if (pid != 0 && title.Length > 0)
            {
                NativeMethods.EnumWindows((window, _) =>
                {
                    if (NativeMethods.IsWindowVisible(window) && IsBrowser(window, pid) &&
                        NativeMethods.Title(window).StartsWith(title, StringComparison.Ordinal)) matches.Add(window);
                    return true;
                }, IntPtr.Zero);
            }

            var front = NativeMethods.GetForegroundWindow();
            var found = matches.Count == 1 ? matches[0]
                : front != IntPtr.Zero && IsBrowser(front, pid) && (matches.Count == 0 || matches.Contains(front)) ? front
                : IntPtr.Zero;
            return found != from || allowSame ? found : IntPtr.Zero;
        }

        /// <summary>pid 0 ise herhangi bir Chromium penceresi; değilse aynı tarayıcı olmalı.</summary>
        private static bool IsBrowser(IntPtr window, uint pid)
        {
            uint owner;
            NativeMethods.GetWindowThreadProcessId(window, out owner);
            return (pid == 0 || owner == pid) &&
                   NativeMethods.ClassName(window).StartsWith(TopLevelClassPrefix, StringComparison.Ordinal);
        }

        /// <summary>Sayfa alanının sol üst köşesi (fiziksel piksel). expected: eklentinin bildirdiği boyut.</summary>
        public Point? PageOrigin(Size expected)
        {
            if (!NativeMethods.IsWindow(Window) || NativeMethods.IsIconic(Window)) return null;

            NativeMethods.RECT client;
            var corner = new NativeMethods.POINT();
            if (!NativeMethods.GetClientRect(Window, out client) || !NativeMethods.ClientToScreen(Window, ref corner)) return null;

            // Chromium her görünür sayfanın üstüne aynı boyutta bir pencere koyar; DevTools veya yan panel
            // açıkken doğru yeri yalnızca o bilir. Ama sekme taşınınca ya da (Brave) bilgi çubuğu kapanınca
            // eski yerini bildirebiliyor; bu yüzden ancak boyutu ve yeri tutarlıysa güven.
            Point? exact = null, nearest = null;
            var best = int.MaxValue;
            NativeMethods.EnumChildWindows(Window, (child, _) =>
            {
                NativeMethods.RECT r;
                if (!NativeMethods.IsWindowVisible(child) || NativeMethods.ClassName(child) != PageClass ||
                    !NativeMethods.GetWindowRect(child, out r)) return true;
                var inside = r.Left >= corner.X - 1 && r.Top >= corner.Y - 1 &&
                             r.Right <= corner.X + client.Width + 1 && r.Bottom <= corner.Y + client.Height + 1;
                // Sayfanın üstünde sekme şeridi olmalı (tam ekran hariç).
                var underTabs = r.Top > corner.Y + 1 || expected.Height >= client.Height - 10;
                if (!inside || !underTabs) return true;

                var diff = Math.Abs(r.Width - expected.Width) + Math.Abs(r.Height - expected.Height);
                if (diff >= best) return true;
                best = diff;
                nearest = new Point(r.Left, r.Top);
                if (diff <= 2) exact = nearest;
                return true;
            }, IntPtr.Zero);
            if (exact != null) return exact;

            // Yanında panel yoksa sayfa yatayda ortalı ve alta yaslıdır (Edge altta da yanlardaki kadar boşluk bırakır).
            var side = client.Width - expected.Width;
            if (side > 40 && nearest != null) return nearest;
            var margin = Math.Max(0, side / 2);
            return new Point(corner.X + margin, corner.Y + Math.Max(0, client.Height - expected.Height - margin));
        }

        private void OnWinEvent(IntPtr h, uint evt, IntPtr hwnd, int idObject, int idChild, uint thread, uint time)
        {
            if (idObject != 0 || hwnd == IntPtr.Zero) return; // Yalnızca pencereler; imleç ve düğmeler değil.
            if (hwnd != Window && NativeMethods.ClassName(hwnd) != PageClass) return;
            var handler = Moved;
            if (handler != null) handler();
        }

        private void Unhook()
        {
            if (hook == IntPtr.Zero) return;
            NativeMethods.UnhookWinEvent(hook);
            hook = IntPtr.Zero;
        }

        public void Dispose() { Unhook(); }
    }
}
