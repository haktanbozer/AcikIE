using System;
using System.Runtime.InteropServices;
using System.Text;

namespace AcikIE
{
    internal static class NativeMethods
    {
        public const uint EVENT_OBJECT_LOCATIONCHANGE = 0x800B;
        public const uint SWP_NOACTIVATE = 0x0010, SWP_NOZORDER = 0x0004, SWP_SHOWWINDOW = 0x0040, SWP_HIDEWINDOW = 0x0080;
        public const uint SWP_NOMOVE = 0x0002, SWP_NOSIZE = 0x0001;

        [StructLayout(LayoutKind.Sequential)]
        public struct RECT { public int Left, Top, Right, Bottom; public int Width { get { return Right - Left; } } public int Height { get { return Bottom - Top; } } }
        [StructLayout(LayoutKind.Sequential)]
        public struct POINT { public int X, Y; }

        public delegate bool EnumProc(IntPtr hwnd, IntPtr param);
        public delegate void WinEventProc(IntPtr hook, uint evt, IntPtr hwnd, int idObject, int idChild, uint thread, uint time);

        [DllImport("user32.dll")] [return: MarshalAs(UnmanagedType.Bool)] public static extern bool IsWindow(IntPtr h);
        [DllImport("user32.dll")] [return: MarshalAs(UnmanagedType.Bool)] public static extern bool IsIconic(IntPtr h);
        [DllImport("user32.dll")] [return: MarshalAs(UnmanagedType.Bool)] public static extern bool IsWindowVisible(IntPtr h);
        [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] [return: MarshalAs(UnmanagedType.Bool)] public static extern bool SetForegroundWindow(IntPtr h);
        [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flags);
        [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
        [DllImport("user32.dll")] [return: MarshalAs(UnmanagedType.Bool)] public static extern bool GetWindowRect(IntPtr h, out RECT r);
        [DllImport("user32.dll")] [return: MarshalAs(UnmanagedType.Bool)] public static extern bool GetClientRect(IntPtr h, out RECT r);
        [DllImport("user32.dll")] [return: MarshalAs(UnmanagedType.Bool)] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
        [DllImport("user32.dll")] [return: MarshalAs(UnmanagedType.Bool)] public static extern bool EnumChildWindows(IntPtr h, EnumProc proc, IntPtr param);
        [DllImport("user32.dll")] [return: MarshalAs(UnmanagedType.Bool)]
        public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hgt, uint flags);
        [DllImport("user32.dll", SetLastError = true)]
        public static extern IntPtr SetWinEventHook(uint min, uint max, IntPtr module, WinEventProc proc, uint pid, uint tid, uint flags);
        [DllImport("user32.dll")] [return: MarshalAs(UnmanagedType.Bool)] public static extern bool UnhookWinEvent(IntPtr hook);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetClassNameW(IntPtr h, StringBuilder text, int max);
        [DllImport("user32.dll")] [return: MarshalAs(UnmanagedType.Bool)] private static extern bool AttachThreadInput(uint from, uint to, bool attach);
        [DllImport("user32.dll")] private static extern int SetWindowLongW(IntPtr h, int index, int value);
        [DllImport("user32.dll")] private static extern IntPtr SetWindowLongPtrW(IntPtr h, int index, IntPtr value);

        [DllImport("user32.dll")] private static extern IntPtr GetWindow(IntPtr h, uint command);
        [DllImport("user32.dll")] private static extern int GetWindowLongW(IntPtr h, int index);

        /// <summary>Pencereyi sahibinin hemen üstüne koyar; başka uygulamaların önüne geçirmez.</summary>
        public static void PlaceAbove(IntPtr window, IntPtr owner)
        {
            const uint GW_HWNDPREV = 3, SWP_NOOWNERZORDER = 0x0200;
            const int GWL_EXSTYLE = -20, WS_EX_TOPMOST = 8;
            var above = GetWindow(owner, GW_HWNDPREV);
            if (above == window) return;
            // En üstte sabit bir pencerenin ardına konan pencere de sabitlenir; onun yerine HWND_TOP.
            if (above != IntPtr.Zero && (GetWindowLongW(above, GWL_EXSTYLE) & WS_EX_TOPMOST) != 0) above = IntPtr.Zero;
            SetWindowPos(window, above, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER);
        }

        [DllImport("user32.dll")] [return: MarshalAs(UnmanagedType.Bool)] public static extern bool EnumWindows(EnumProc proc, IntPtr param);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowTextW(IntPtr h, StringBuilder text, int max);

        public static string Title(IntPtr h)
        {
            var text = new StringBuilder(1024);
            GetWindowTextW(h, text, text.Capacity);
            return text.ToString();
        }

        public static string ClassName(IntPtr h)
        {
            var text = new StringBuilder(256);
            GetClassNameW(h, text, text.Capacity);
            return text.ToString();
        }

        public static void SetOwner(IntPtr window, IntPtr owner)
        {
            const int GWLP_HWNDPARENT = -8;
            if (IntPtr.Size == 8) SetWindowLongPtrW(window, GWLP_HWNDPARENT, owner);
            else SetWindowLongW(window, GWLP_HWNDPARENT, owner.ToInt32());

            // Sahiplik, iki programın girdi kuyruğunu birleştirir: kilitlenen bir ActiveX, Chrome'un
            // fare ve klavyesini de durdururdu. Kuyrukları yeniden ayır.
            uint pid;
            var detached = AttachThreadInput(GetWindowThreadProcessId(window, out pid), GetWindowThreadProcessId(owner, out pid), false);
            Log.Info("sahip", "kuyruk ayrıldı=" + detached);
        }
    }
}
