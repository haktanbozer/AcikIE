using System;
using System.Threading;
using Microsoft.Win32;

namespace AcikIE
{
    /// <summary>
    /// WebBrowser denetiminin taklit edeceği IE sürümü. MSHTML bu değeri işlem başına bir kez, ilk
    /// belgede okur; değer ise exe adına göre ortaktır. Aynı anda açılan sekmeler birbirinin değerini
    /// ezmesin diye yazma ile ilk belge arası kilitlenir (Dispose kilidi bırakır).
    /// </summary>
    internal sealed class IeMode : IDisposable
    {
        private const string Root = @"Software\Microsoft\Internet Explorer\Main\FeatureControl\";

        // IE'nin kendisinde açık olup WebBrowser denetiminde varsayılan olarak kapalı duran korumalar.
        private static readonly string[] Protections =
        {
            "FEATURE_LOCALMACHINE_LOCKDOWN", "FEATURE_ZONE_ELEVATION", "FEATURE_BLOCK_LMZ_SCRIPT",
            "FEATURE_BLOCK_LMZ_OBJECT", "FEATURE_BLOCK_LMZ_IMG", "FEATURE_BLOCK_CROSS_PROTOCOL_FILE_NAVIGATION",
            "FEATURE_SAFE_BINDTOOBJECT", "FEATURE_OBJECT_CACHING", "FEATURE_DISABLE_MK_PROTOCOL",
            "FEATURE_UNC_SAVEDFILECHECK", "FEATURE_WINDOW_RESTRICTIONS",
        };

        private Mutex mutex;

        /// <summary>Kilidi alan iş parçacığında Dispose edilmelidir.</summary>
        public IeMode(int version, string exeName)
        {
            mutex = new Mutex(false, @"Local\AcikIE.IeMode");
            var owned = false;
            try { owned = mutex.WaitOne(8000); }
            catch (AbandonedMutexException) { owned = true; } // Önceki işlem çökmüş; kilit bizde.
            if (!owned)
            {
                Log.Info("mod", "kilit alınamadı");
                mutex.Dispose();
                mutex = null;
            }

            if (version < 7 || version > 11) version = 11;
            // 7000/8000/... : sayfanın kendi DOCTYPE bildirimine uyar.
            Set("FEATURE_BROWSER_EMULATION", exeName, version * 1000);
            foreach (var feature in Protections) Set(feature, exeName, 1);
        }

        public void Dispose()
        {
            if (mutex == null) return;
            mutex.ReleaseMutex();
            mutex.Dispose();
            mutex = null;
        }

        private static void Set(string feature, string exeName, int value)
        {
            using (var key = Registry.CurrentUser.CreateSubKey(Root + feature))
            {
                if (key != null) key.SetValue(exeName, value, RegistryValueKind.DWord);
            }
        }
    }
}
