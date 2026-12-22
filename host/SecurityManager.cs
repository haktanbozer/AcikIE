using System;
using System.Runtime.InteropServices;

namespace AcikIE
{
    /// <summary>
    /// IE motoru betik, ActiveX, indirme gibi her işlemden önce buraya sorar. Onaysız sunucudan gelen
    /// belgede hepsi reddedilir. Gezinme olayları tek başına yetmez: sunucu yönlendirmesinde olay,
    /// sayfanın betiği çalıştıktan sonra gelebiliyor. Dış betikler için betiğin kendi adresi sorulur;
    /// onaysız sunucunun betiği onaylı sayfada da çalışmaz. Resim ve stiller etkilenmez.
    /// </summary>
    internal sealed class SecurityManager : IInternetSecurityManager
    {
        private const int S_FALSE = 1;
        private const int INET_E_DEFAULT_ACTION = unchecked((int)0x800C0011); // Kullanıcının IE ayarları geçerli.
        private const int URLPOLICY_DISALLOW = 3;
        private readonly SitePolicy policy;
        private readonly Action<string> denied;

        public SecurityManager(SitePolicy policy, Action<string> denied)
        {
            this.policy = policy;
            this.denied = denied;
        }

        public int ProcessUrlAction(string url, uint action, IntPtr result, uint resultSize,
            IntPtr context, uint contextSize, uint flags, uint reserved)
        {
            if (!SitePolicy.IsWebUrl(url) || policy.IsAllowed(url)) return INET_E_DEFAULT_ACTION;
            if (result != IntPtr.Zero && resultSize >= 4) Marshal.WriteInt32(result, URLPOLICY_DISALLOW);
            denied(url);
            return S_FALSE;
        }

        public int SetSecuritySite(IntPtr site) { return INET_E_DEFAULT_ACTION; }
        public int GetSecuritySite(out IntPtr site) { site = IntPtr.Zero; return INET_E_DEFAULT_ACTION; }
        public int MapUrlToZone(string url, out uint zone, uint flags) { zone = 0; return INET_E_DEFAULT_ACTION; }
        public int GetSecurityId(string url, IntPtr id, IntPtr size, IntPtr reserved) { return INET_E_DEFAULT_ACTION; }
        public int QueryCustomPolicy(string url, ref Guid key, IntPtr result, IntPtr resultSize,
            IntPtr context, uint contextSize, uint reserved) { return INET_E_DEFAULT_ACTION; }
        public int SetZoneMapping(uint zone, string pattern, uint flags) { return INET_E_DEFAULT_ACTION; }
        public int GetZoneMappings(uint zone, IntPtr result, uint flags) { return INET_E_DEFAULT_ACTION; }
    }

    [ComImport, Guid("79EAC9EE-BAF9-11CE-8C82-00AA004BA90B"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IInternetSecurityManager
    {
        [PreserveSig] int SetSecuritySite(IntPtr site);
        [PreserveSig] int GetSecuritySite(out IntPtr site);
        [PreserveSig] int MapUrlToZone([MarshalAs(UnmanagedType.LPWStr)] string url, out uint zone, uint flags);
        [PreserveSig] int GetSecurityId([MarshalAs(UnmanagedType.LPWStr)] string url, IntPtr id, IntPtr size, IntPtr reserved);
        [PreserveSig] int ProcessUrlAction([MarshalAs(UnmanagedType.LPWStr)] string url, uint action, IntPtr result,
            uint resultSize, IntPtr context, uint contextSize, uint flags, uint reserved);
        [PreserveSig] int QueryCustomPolicy([MarshalAs(UnmanagedType.LPWStr)] string url, ref Guid key, IntPtr result,
            IntPtr resultSize, IntPtr context, uint contextSize, uint reserved);
        [PreserveSig] int SetZoneMapping(uint zone, [MarshalAs(UnmanagedType.LPWStr)] string pattern, uint flags);
        [PreserveSig] int GetZoneMappings(uint zone, IntPtr result, uint flags);
    }
}
