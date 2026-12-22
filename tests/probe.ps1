# Windows testlerinin pencere aracı. Sonucu JSON olarak yazar.
param([Parameter(Mandatory)][ValidateSet('list','move','track','minimize','restore','shot','responsive','type','resize','gui','foreground')][string]$Action,
      [long]$Window, [int]$X, [int]$Y, [string]$Path, [string]$Text)
$ErrorActionPreference = 'Stop'
Add-Type -ReferencedAssemblies System.Drawing @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text; using System.Diagnostics; using System.Threading;
public class Win { public long hwnd; public long owner; public string cls; public string title; public string process; public int pid; public bool visible; public bool iconic; public int x,y,w,h; public int clientX,clientBottom,clientW; }
public static class Probe {
  delegate bool EP(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] struct R { public int l,t,r,b; }
  [DllImport("user32")] static extern bool EnumWindows(EP p, IntPtr l);
  [DllImport("user32")] static extern bool EnumChildWindows(IntPtr h, EP p, IntPtr l);
  [DllImport("user32",CharSet=CharSet.Unicode)] static extern int GetWindowTextW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32",CharSet=CharSet.Unicode)] static extern int GetClassNameW(IntPtr h, StringBuilder s, int n);
  [DllImport("user32")] static extern bool GetWindowRect(IntPtr h, out R r);
  [DllImport("user32")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32")] static extern IntPtr GetWindow(IntPtr h, uint c);
  [DllImport("user32")] static extern uint GetWindowThreadProcessId(IntPtr h, out int pid);
  [DllImport("user32")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32")] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int g, uint f);
  [StructLayout(LayoutKind.Sequential)] struct P { public int x,y; }
  [DllImport("user32")] static extern bool GetClientRect(IntPtr h, out R r);
  [DllImport("user32")] static extern bool ClientToScreen(IntPtr h, ref P p);
  static Win Info(IntPtr h) { R k; GetClientRect(h, out k); P q = new P(); ClientToScreen(h, ref q); R r; GetWindowRect(h, out r); int pid; GetWindowThreadProcessId(h, out pid);
    var t = new StringBuilder(300); GetWindowTextW(h, t, 300); var c = new StringBuilder(200); GetClassNameW(h, c, 200); string p = ""; try { p = Process.GetProcessById(pid).ProcessName; } catch {}
    return new Win { hwnd=(long)h, owner=(long)GetWindow(h,4), cls=c.ToString(), title=t.ToString(), process=p, pid=pid, visible=IsWindowVisible(h), iconic=IsIconic(h), x=r.l, y=r.t, w=r.r-r.l, h=r.b-r.t, clientX=q.x, clientBottom=q.y+k.b, clientW=k.r }; }
  public static Win[] List() { var o = new List<Win>(); EnumWindows((h,l)=>{ var i=Info(h);
      if (i.process.StartsWith("AcikIE.Host") || (i.visible && i.cls.StartsWith("Chrome_WidgetWin_"))) { o.Add(i);
        if (i.cls.StartsWith("Chrome_WidgetWin_")) EnumChildWindows(h,(k,m)=>{ var j=Info(k); if (j.cls=="Chrome_RenderWidgetHostHWND") { j.owner=(long)h; o.Add(j);} return true; },IntPtr.Zero); }
      return true; }, IntPtr.Zero); return o.ToArray(); }
  public static void Move(long h, int x, int y) { SetWindowPos((IntPtr)h, IntPtr.Zero, x, y, 0, 0, 0x15); }
  [DllImport("user32")] static extern IntPtr SendMessageTimeoutW(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint ms, out IntPtr r);
  [DllImport("user32")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32")] static extern void mouse_event(uint f, int x, int y, int d, IntPtr e);
  // Pencerenin mesaja yanıt süresi (ms), ardından gerçek fare tıklaması.
  public static double Responsive(long h, int x, int y) { var w=Stopwatch.StartNew(); IntPtr r; var ok=SendMessageTimeoutW((IntPtr)h,0,IntPtr.Zero,IntPtr.Zero,0,4000,out r)!=IntPtr.Zero; var ms=w.Elapsed.TotalMilliseconds;
    SetCursorPos(x,y); Thread.Sleep(50); mouse_event(2,0,0,0,IntPtr.Zero); mouse_event(4,0,0,0,IntPtr.Zero); return ok ? Math.Round(ms,1) : -1; }
  [DllImport("user32")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint f);
  [DllImport("user32")] public static extern int GetGuiResources(IntPtr p, int f);
  [DllImport("user32")] public static extern IntPtr GetForegroundWindow();
  // Hızlı boyutlandırma: 60 adım, sonunda ilk boyut.
  public static void Storm(long h) { R r; GetWindowRect((IntPtr)h, out r); for (int i=0;i<=60;i++) { int d = i==60 ? 0 : (i%12)*20; SetWindowPos((IntPtr)h, IntPtr.Zero, r.l, r.t, r.r-r.l-d, r.b-r.t-d, 0x14); Thread.Sleep(15); } }
  // Chrome penceresini gezdirir, IE alanının yetişme süresini (ms) ölçer.
  public static double[] Track(long chrome) { var host = Array.Find(List(), i => i.process.StartsWith("AcikIE.Host") && i.visible && i.owner==chrome); if (host==null) return new double[0];
    R c0,h0; GetWindowRect((IntPtr)chrome,out c0); GetWindowRect((IntPtr)host.hwnd,out h0); var o = new List<double>();
    for (int n=1;n<=12;n++) { Move(chrome,c0.l+n*7,c0.t+n*5); var w=Stopwatch.StartNew(); double ms=-1;
      while (w.ElapsedMilliseconds<2000) { R c,h; GetWindowRect((IntPtr)chrome,out c); GetWindowRect((IntPtr)host.hwnd,out h);
        if (c.l!=c0.l && h.l-c.l==h0.l-c0.l && h.t-c.t==h0.t-c0.t) { ms=w.Elapsed.TotalMilliseconds; break; } Thread.Sleep(1); }
      o.Add(Math.Round(ms,1)); Thread.Sleep(70); }
    Move(chrome,c0.l,c0.t); return o.ToArray(); }
}
'@
switch ($Action) {
    'list'     { ConvertTo-Json -Compress -InputObject @([Probe]::List()) }
    'track'    { ConvertTo-Json -Compress -InputObject @([Probe]::Track($Window)) }
    'type'     { Add-Type -AssemblyName System.Windows.Forms; [Windows.Forms.SendKeys]::SendWait($Text); 'null' }
    'gui'      { ConvertTo-Json -Compress @{ gdi = [Probe]::GetGuiResources((Get-Process -Id $X).Handle, 0); user = [Probe]::GetGuiResources((Get-Process -Id $X).Handle, 1) } }
    'resize'   { [Probe]::Storm($Window); 'null' }
    'foreground' { ConvertTo-Json -Compress ([long][Probe]::GetForegroundWindow()) }
    'responsive' { ConvertTo-Json -Compress ([Probe]::Responsive($Window, $X, $Y)) }
    'move'     { [Probe]::Move($Window, $X, $Y); 'null' }
    'minimize' { [void][Probe]::ShowWindow([IntPtr]$Window, 6); 'null' }
    'restore'  { [void][Probe]::ShowWindow([IntPtr]$Window, 9); 'null' }
    'shot' {
        Add-Type -AssemblyName System.Windows.Forms, System.Drawing
        $b = [Windows.Forms.SystemInformation]::VirtualScreen
        $image = New-Object Drawing.Bitmap $b.Width, $b.Height
        $g = [Drawing.Graphics]::FromImage($image)
        $g.CopyFromScreen($b.Left, $b.Top, 0, 0, $image.Size)
        $image.Save($Path)
        if ($env:SHOTS_IN_LOG) {
            $small = New-Object Drawing.Bitmap $image, ([int]($b.Width * 0.75)), ([int]($b.Height * 0.75))
            $small.Save("$Path.jpg", [Drawing.Imaging.ImageFormat]::Jpeg)
            [Console]::Error.WriteLine("SHOT $([IO.Path]::GetFileName($Path)) " + [Convert]::ToBase64String([IO.File]::ReadAllBytes("$Path.jpg")))
        }
        # Test ActiveX denetiminin rengi kaç noktada görünüyor?
        function Measure-Red($Bitmap) {
            $n = 0
            for ($i = 0; $i -lt $Bitmap.Width; $i += 8) { for ($j = 0; $j -lt $Bitmap.Height; $j += 8) {
                $p = $Bitmap.GetPixel($i, $j); if ($p.R -eq 200 -and $p.G -eq 0 -and $p.B -eq 0) { $n++ } } }
            $n
        }
        $red = Measure-Red $image
        $covered = $false
        $front = [Probe]::List() | Where-Object { $_.process -like 'AcikIE.Host*' -and $_.visible -and $_.title -eq 'AcikIE' -and $_.w -gt 100 } | Select-Object -First 1
        if ($red -eq 0 -and $front) {
            # Test makinesinin kendi ekranları (ilk kurulum, güvenlik duvarı) üstü kaplayabiliyor; pencereyi doğrudan oku.
            $own = New-Object Drawing.Bitmap $front.w, $front.h
            $og = [Drawing.Graphics]::FromImage($own); $dc = $og.GetHdc()
            [void][Probe]::PrintWindow([IntPtr]$front.hwnd, $dc, 2); $og.ReleaseHdc($dc)
            $red = Measure-Red $own
            $covered = $red -gt 0
        }
        ConvertTo-Json -Compress @{ width = $b.Width; height = $b.Height; red = $red; covered = $covered }
    }
}
