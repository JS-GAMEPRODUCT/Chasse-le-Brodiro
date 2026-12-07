$ErrorActionPreference = 'Stop'
$spritesDir = Join-Path (Split-Path $PSScriptRoot -Parent) 'assets\sprites\cut'
Add-Type -AssemblyName System.Drawing

$code = @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public static class ScrubPink {
  static bool IsPink(byte r, byte g, byte b) {
    // Only clear pink/magenta artifacts: R high, G≈B, not yellow beak (high G) nor brown (low B)
    if (r < 160) return false;
    if (b < 120) return false;
    if (r < g + 25) return false;
    int gbDiff = g > b ? g - b : b - g;
    return gbDiff <= 20; // G and B very close → pink/lilac, not brown/orange
  }

  public static void Run(string path) {
    byte[] buf; int w, h, stride;
    using (var src = new Bitmap(path)) {
      w = src.Width; h = src.Height;
      var rect = new Rectangle(0, 0, w, h);
      var data = src.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      stride = data.Stride; buf = new byte[stride * h];
      Marshal.Copy(data.Scan0, buf, 0, buf.Length); src.UnlockBits(data);
    }

    int fixedN = 0;
    for (int pass = 0; pass < 4; pass++) {
      int f = 0;
      byte[] next = (byte[])buf.Clone();
      for (int y = 0; y < h; y++) {
        for (int x = 0; x < w; x++) {
          int p = y * stride + x * 4;
          if (buf[p + 3] < 255) continue;
          byte b = buf[p], g = buf[p + 1], r = buf[p + 2];
          if (!IsPink(r, g, b)) continue;

          int sr = 0, sg = 0, sb = 0, n = 0;
          for (int rad = 1; rad <= 8; rad++) {
            for (int oy = -rad; oy <= rad; oy++)
              for (int ox = -rad; ox <= rad; ox++) {
                int nx = x + ox, ny = y + oy;
                if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
                int np = ny * stride + nx * 4;
                if (buf[np + 3] < 255) continue;
                byte bb = buf[np], gg = buf[np + 1], rr = buf[np + 2];
                if (IsPink(rr, gg, bb)) continue;
                // prefer brown/dark feather tones
                sb += bb; sg += gg; sr += rr; n++;
              }
            if (n >= 6) break;
          }
          if (n == 0) {
            // fallback dark brown
            next[p] = 35; next[p + 1] = 28; next[p + 2] = 45; next[p + 3] = 255;
          } else {
            next[p] = (byte)(sb / n);
            next[p + 1] = (byte)(sg / n);
            next[p + 2] = (byte)(sr / n);
            next[p + 3] = 255;
          }
          f++;
        }
      }
      buf = next;
      fixedN += f;
      if (f == 0) break;
    }

    using (var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
      var rect = new Rectangle(0, 0, w, h);
      var data = bmp.LockBits(rect, ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
      Marshal.Copy(buf, 0, data.Scan0, buf.Length); bmp.UnlockBits(data);
      string tmp = path + ".scrub.png";
      if (File.Exists(tmp)) File.Delete(tmp);
      bmp.Save(tmp, ImageFormat.Png);
      File.Copy(tmp, path, true);
      File.Delete(tmp);
    }
    Console.WriteLine(Path.GetFileName(path) + " scrubbedPink=" + fixedN);
  }
}
'@

Add-Type -TypeDefinition $code -ReferencedAssemblies System.Drawing
Get-ChildItem -LiteralPath $spritesDir -Filter 'brodiro_*.png' | ForEach-Object {
  [ScrubPink]::Run($_.FullName)
}
Write-Host 'Scrub done.'
