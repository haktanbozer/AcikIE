using Microsoft.Win32;

namespace AcikIE
{
    /// <summary>
    /// WebBrowser denetiminin taklit edeceği IE sürümü. MSHTML bu değeri işlem başına bir kez okur;
    /// bu yüzden denetim oluşturulmadan önce yazılır, sürüm değişince program yeniden başlatılır.
    /// </summary>
    internal static class IeMode
    {
        private const string Root = @"Software\Microsoft\Internet Explorer\Main\FeatureControl\";

        public static void Apply(int version, string exeName)
        {
            if (version < 7 || version > 11) version = 11;
            // 7000/8000/... : sayfanın kendi DOCTYPE bildirimine uyar.
            Set("FEATURE_BROWSER_EMULATION", exeName, version * 1000);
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
