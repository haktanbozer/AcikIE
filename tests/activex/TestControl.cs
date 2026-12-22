using System;
using System.Drawing;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;

[assembly: AssemblyVersion("1.0.0.0")]
[assembly: ComVisible(false)]

namespace AcikIE.TestControl
{
    internal static class Ids
    {
        // Yalnızca kendi bit sürümünde kayıtlı iki ayrı denetim.
#if X64
        public const string Interface = "7A0C1D52-6A53-4E0B-9C5E-2F6C1B7E6410", Class = "7A0C1D52-6A53-4E0B-9C5E-2F6C1B7E6411", Name = "AcikIE.TestCamera64";
#else
        public const string Interface = "7A0C1D52-6A53-4E0B-9C5E-2F6C1B7E4D10", Class = "7A0C1D52-6A53-4E0B-9C5E-2F6C1B7E4D11", Name = "AcikIE.TestCamera";
#endif
    }

    [ComVisible(true), Guid(Ids.Interface), InterfaceType(ComInterfaceType.InterfaceIsDual)]
    public interface ICamera
    {
        [DispId(1)] string Login(string device);
        [DispId(2)] int Bits { get; }
        [DispId(3)] void Hang(int ms);
        [DispId(4)] void Play();
        [DispId(5)] int Frames { get; }
    }

    /// <summary>Kamera eklentisi yerine geçen, 32 bit görsel test denetimi (kırmızı alan).</summary>
    [ComVisible(true), Guid(Ids.Class), ProgId(Ids.Name),
     ClassInterface(ClassInterfaceType.None), ComDefaultInterface(typeof(ICamera))]
    public class Camera : UserControl, ICamera, IObjectSafety
    {
        public Camera() { BackColor = Color.FromArgb(200, 0, 0); }
        public string Login(string device) { return "baglandi:" + device; }
        public int Bits { get { return IntPtr.Size * 8; } }

        /// <summary>Cihaza bağlanırken arayüzü kilitleyen eklentileri taklit eder.</summary>
        [DllImport("kernel32")] private static extern void Sleep(int ms); // Thread.Sleep COM mesajlarını işletir.
        public void Hang(int ms) { Sleep(ms); }

        private Timer timer;
        private int frames;
        public int Frames { get { return frames; } }

        /// <summary>Canlı görüntü gibi saniyede yaklaşık 25 kare çizer.</summary>
        public void Play()
        {
            if (timer != null) return;
            timer = new Timer { Interval = 40 };
            timer.Tick += (s, e) =>
            {
                frames++;
                using (var g = CreateGraphics())
                using (var image = new Bitmap(Math.Max(1, Width), Math.Max(1, Height)))
                {
                    using (var c = Graphics.FromImage(image))
                    {
                        c.Clear(BackColor);
                        c.FillRectangle(Brushes.White, frames * 3 % image.Width, 20, 30, 30);
                    }
                    g.DrawImageUnscaled(image, 0, 0);
                }
            };
            timer.Start();
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing && timer != null) timer.Dispose();
            base.Dispose(disposing);
        }

        // Gerçek kamera eklentileri gibi "betikten kullanmak güvenli" bildirir.
        public int GetInterfaceSafetyOptions(ref Guid riid, out int supported, out int enabled) { supported = enabled = 3; return 0; }
        public int SetInterfaceSafetyOptions(ref Guid riid, int mask, int options) { return 0; }
    }

    [ComImport, Guid("CB5BDC81-93C1-11CF-8F20-00805F2CD064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    public interface IObjectSafety
    {
        [PreserveSig] int GetInterfaceSafetyOptions(ref Guid riid, out int supported, out int enabled);
        [PreserveSig] int SetInterfaceSafetyOptions(ref Guid riid, int mask, int options);
    }
}
