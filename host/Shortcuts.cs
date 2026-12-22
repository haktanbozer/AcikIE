using System;
using System.Windows.Forms;

namespace AcikIE
{
    /// <summary>
    /// Klavye odağı IE alanındayken tarayıcı kısayollarını yakalar. Yalnızca adı eklentiye gönderilir;
    /// başka hiçbir tuş okunmaz veya saklanmaz.
    /// </summary>
    internal sealed class Shortcuts : IMessageFilter
    {
        private const int WM_KEYDOWN = 0x0100, WM_SYSKEYDOWN = 0x0104;
        private readonly Form form;
        private readonly Action<string> pressed;

        /// <summary>Esc yalnızca tam ekranda bize ait; normalde sayfanındır.</summary>
        public bool Fullscreen { get; set; }

        public Shortcuts(Form form, Action<string> pressed)
        {
            this.form = form;
            this.pressed = pressed;
        }

        public bool PreFilterMessage(ref Message m)
        {
            const uint GA_ROOT = 2;
            if (m.Msg != WM_KEYDOWN && m.Msg != WM_SYSKEYDOWN) return false;
            var name = Name((Keys)(int)(m.WParam.ToInt64() & 0xFFFF), Control.ModifierKeys);
            // Açılır pencereler (kayıt izleme vb.) sekme değildir; kısayollar onlarda sayfaya kalır.
            if (name == null || NativeMethods.GetAncestor(m.HWnd, GA_ROOT) != form.Handle) return false;
            // Tuş basılı tutulunca art arda sekme açılmasın/kapanmasın (bit 30: zaten basılıydı).
            if ((m.LParam.ToInt64() & 0x40000000) == 0) pressed(name);
            return true;
        }

        private string Name(Keys key, Keys modifiers)
        {
            if (modifiers == Keys.None)
            {
                if (key == Keys.F11) return "fullscreen";
                if (key == Keys.F6) return "address";
                return key == Keys.Escape && Fullscreen ? "exit-fullscreen" : null;
            }
            if (modifiers == Keys.Alt) return key == Keys.D ? "address" : null;
            // Alt da basılıysa AltGr'dir (@, €, ₺ yazılıyor); dokunma.
            if (modifiers == (Keys.Control | Keys.Shift)) return key == Keys.Tab ? "previous-tab" : null;
            if (modifiers != Keys.Control) return null;
            if (key >= Keys.D1 && key <= Keys.D9) return "tab-" + (key - Keys.D0);
            switch (key)
            {
                case Keys.T: return "new-tab";
                case Keys.W:
                case Keys.F4: return "close-tab";
                case Keys.N: return "new-window";
                case Keys.L: return "address";
                case Keys.Tab:
                case Keys.PageDown: return "next-tab";
                case Keys.PageUp: return "previous-tab";
                default: return null;
            }
        }
    }
}
