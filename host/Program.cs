using System;
using System.Globalization;
using System.Threading;
using System.Windows.Forms;

namespace AcikIE
{
    internal static class Program
    {
        /// <summary>
        /// Chrome bu programı her IE sekmesi için ayrı başlatır:
        /// AcikIE.Host.exe chrome-extension://.../ --parent-window=123456
        /// </summary>
        [STAThread]
        private static void Main(string[] args)
        {
            // Başlat menüsünden veya kurulumdan açıldı: son adımı ve yardımı göster.
            if (!Array.Exists(args, a => a.StartsWith("chrome-extension://", StringComparison.Ordinal)))
            {
                OpenGuide();
                return;
            }

            // ActiveX kaynaklı hatalarda Chrome'un üstünde pencere açmak yerine
            // günlüğe yazıp kapan; eklenti bağlantının koptuğunu gösterir.
            Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
            Application.ThreadException += (s, e) => Log.Error("ui", e.Exception);
            AppDomain.CurrentDomain.UnhandledException += (s, e) =>
            {
                Log.Error("fatal", e.ExceptionObject as Exception);
                Environment.Exit(1);
            };
            Application.EnableVisualStyles();

            var channel = new NativeChannel(Console.OpenStandardInput(), Console.OpenStandardOutput());
            using (var form = new HostForm(channel, ParseParentWindow(args)))
            {
                // Pencere tutamacını görünür yapmadan oluştur; BeginInvoke buna ihtiyaç duyar.
                var handle = form.Handle;
                var reader = new Thread(() => ReadLoop(channel, form)) { IsBackground = true, Name = "stdin" };
                reader.Start();
                Application.Run();
            }
        }

        private static void OpenGuide()
        {
            var guide = System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "kurulum.html");
            try { System.Diagnostics.Process.Start(guide); }
            catch (Exception ex)
            {
                Log.Error("kilavuz", ex);
                MessageBox.Show("Kurulum adımları açılamadı:\n" + guide, "AcikIE", MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
        }

        private static void ReadLoop(NativeChannel channel, HostForm form)
        {
            try
            {
                System.Collections.Generic.Dictionary<string, object> message;
                while ((message = channel.Read()) != null)
                {
                    var current = message;
                    form.BeginInvoke(new Action(() => form.HandleMessage(current)));
                }
            }
            catch (Exception ex)
            {
                Log.Error("stdin", ex);
            }

            // Sekme kapandı. Bir ActiveX arayüzü kilitlediyse bile işlem geride kalmamalı.
            try { form.BeginInvoke(new Action(form.HandOver)); }
            catch (InvalidOperationException) { }
            Thread.Sleep(3000);
            // Environment.Exit, kilitli bir eklentinin kapanış kodunu bekleyip takılabilir.
            System.Diagnostics.Process.GetCurrentProcess().Kill();
        }

        private static IntPtr ParseParentWindow(string[] args)
        {
            const string prefix = "--parent-window=";
            foreach (var arg in args)
            {
                long value;
                if (arg.StartsWith(prefix, StringComparison.Ordinal) &&
                    long.TryParse(arg.Substring(prefix.Length), NumberStyles.Integer, CultureInfo.InvariantCulture, out value))
                {
                    // Pencere tutamaçları 64 bit Windows'ta da 32 bite sığar.
                    return new IntPtr(unchecked((int)value));
                }
            }
            return IntPtr.Zero;
        }
    }
}
