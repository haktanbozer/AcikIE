using System;
using System.IO;

namespace AcikIE
{
    /// <summary>%LOCALAPPDATA%\AcikIE\host.log. Adres yolları ve sorguları yazılmaz (parola içerebilir).</summary>
    internal static class Log
    {
        private const long MaxBytes = 512 * 1024;
        private static readonly object Gate = new object();
        private static readonly int Pid = System.Diagnostics.Process.GetCurrentProcess().Id;

        public static void Info(string area, string text) { Write(area, text); }

        public static void Error(string area, Exception ex)
        {
            Write(area, "HATA " + (ex == null ? "bilinmiyor" : ex.ToString()));
        }

        private static void Write(string area, string text)
        {
            try
            {
                lock (Gate)
                {
                    var dir = Path.Combine(
                        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AcikIE");
                    Directory.CreateDirectory(dir);
                    var file = Path.Combine(dir, "host.log");
                    var info = new FileInfo(file);
                    if (info.Exists && info.Length > MaxBytes) info.Delete();
                    File.AppendAllText(file, string.Format("{0:yyyy-MM-dd HH:mm:ss.fff} [{1}] {2}: {3}{4}",
                        DateTime.Now, Pid, area, text, Environment.NewLine));
                }
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }
}
