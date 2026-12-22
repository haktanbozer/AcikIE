using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Web.Script.Serialization;

namespace AcikIE
{
    /// <summary>Chrome Native Messaging: 4 bayt uzunluk (little-endian) + UTF-8 JSON.</summary>
    internal sealed class NativeChannel
    {
        private const int MaxIncoming = 1024 * 1024;
        private readonly Stream input;
        private readonly Stream output;
        private readonly object writeGate = new object();

        public NativeChannel(Stream input, Stream output)
        {
            this.input = input;
            this.output = output;
        }

        /// <summary>Akış kapandığında null döner.</summary>
        public Dictionary<string, object> Read()
        {
            var header = ReadExactly(4);
            if (header == null) return null;
            var length = BitConverter.ToInt32(header, 0);
            if (length <= 0 || length > MaxIncoming)
                throw new InvalidDataException("Geçersiz mesaj uzunluğu: " + length);
            var body = ReadExactly(length);
            if (body == null) return null;
            return new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(Encoding.UTF8.GetString(body));
        }

        public void Send(string type, params object[] pairs)
        {
            var message = new Dictionary<string, object> { { "type", type } };
            for (var i = 0; i + 1 < pairs.Length; i += 2) message[(string)pairs[i]] = pairs[i + 1];
            var body = Encoding.UTF8.GetBytes(new JavaScriptSerializer().Serialize(message));
            try
            {
                lock (writeGate)
                {
                    output.Write(BitConverter.GetBytes(body.Length), 0, 4);
                    output.Write(body, 0, body.Length);
                    output.Flush();
                }
            }
            catch (IOException) { /* Chrome kapanmış; stdin döngüsü programı sonlandırır. */ }
        }

        private byte[] ReadExactly(int count)
        {
            var buffer = new byte[count];
            var offset = 0;
            while (offset < count)
            {
                var read = input.Read(buffer, offset, count - offset);
                if (read == 0) return null;
                offset += read;
            }
            return buffer;
        }
    }
}
