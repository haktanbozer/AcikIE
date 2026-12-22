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

            // Chrome her görünür sayfanın üstüne aynı boyutta bir pencere koyar. DevTools veya yan
            // panel açıksa birden çok olur; boyutu en yakın olanı seç.
            var best = int.MaxValue;
            var origin = Point.Empty;
            NativeMethods.EnumChildWindows(Window, (child, _) =>
            {
                NativeMethods.RECT r;
                if (NativeMethods.IsWindowVisible(child) && NativeMethods.ClassName(child) == PageClass &&
                    NativeMethods.GetWindowRect(child, out r))
                {
                    // Sekme yeni pencereye taşınınca bu pencere bir süre sol üst köşede kalır.
                    // Sayfanın üstünde sekme şeridi olması gerekiyorsa o konum eskidir.
                    if (r.Top <= corner.Y + 1 && expected.Height < client.Height - 10) return true;
                    var diff = Math.Abs(r.Width - expected.Width) + Math.Abs(r.Height - expected.Height);
                    if (diff < best)
                    {
                        best = diff;
                        origin = new Point(r.Left, r.Top);
                    }
                }
                return true;
            }, IntPtr.Zero);
            if (best != int.MaxValue) return origin;

            // Yedek yol: sayfa yatayda ortalı ve alta yaslıdır (Edge altta da yanlardaki kadar boşluk bırakır).
            var margin = Math.Max(0, (client.Width - expected.Width) / 2);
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
