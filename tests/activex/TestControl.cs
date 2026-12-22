using System;
using System.Drawing;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;

[assembly: AssemblyVersion("1.0.0.0")]
[assembly: ComVisible(false)]

namespace AcikIE.TestControl
{
    [ComVisible(true), Guid("7A0C1D52-6A53-4E0B-9C5E-2F6C1B7E4D10"), InterfaceType(ComInterfaceType.InterfaceIsDual)]
    public interface ICamera
    {
        [DispId(1)] string Login(string device);
        [DispId(2)] int Bits { get; }
        [DispId(3)] void Hang(int ms);
    }

    /// <summary>Kamera eklentisi yerine geçen, 32 bit görsel test denetimi (kırmızı alan).</summary>
    [ComVisible(true), Guid("7A0C1D52-6A53-4E0B-9C5E-2F6C1B7E4D11"), ProgId("AcikIE.TestCamera"),
     ClassInterface(ClassInterfaceType.None), ComDefaultInterface(typeof(ICamera))]
    public class Camera : UserControl, ICamera, IObjectSafety
    {
        public Camera() { BackColor = Color.FromArgb(200, 0, 0); }
        public string Login(string device) { return "baglandi:" + device; }
        public int Bits { get { return IntPtr.Size * 8; } }

        /// <summary>Cihaza bağlanırken arayüzü kilitleyen eklentileri taklit eder.</summary>
        [DllImport("kernel32")] private static extern void Sleep(int ms); // Thread.Sleep COM mesajlarını işletir.
        public void Hang(int ms) { Sleep(ms); }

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
