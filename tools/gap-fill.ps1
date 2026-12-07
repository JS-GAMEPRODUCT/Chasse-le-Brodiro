$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$spritesDir = Join-Path $root 'assets\sprites'

$cs = @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public static class GapFill {
  public static void Run(string path) {
    byte[] buf;
    int w, h, stride;
    using (var src = new Bitmap(path)) {
      w = src.Width; h = src.Height;
      var rect = new Rectangle(0, 0, w, h);
      var data = src.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      stride = data.Stride;
      buf = new byte[stride * h];
      Marshal.Copy(data.Scan0, buf, 0, buf.Length);
      src.UnlockBits(data);
    }

    int filled = 0;
    for (int pass = 0; pass < 10; pass++) {
      int f = 0;
      for (int y = 1; y < h - 1; y++) {
        for (int x = 1; x < w - 1; x++) {
          int p = y * stride + x * 4;
          if (buf[p + 3] != 0) continue;

          bool left = false, right = false;
          for (int xx = x - 1; xx >= 0; xx--) {
            byte a = buf[y * stride + xx * 4 + 3];
            if (a == 255) { left = true; break; }
          }
          for (int xx = x + 1; xx < w; xx++) {
            byte a = buf[y * stride + xx * 4 + 3];
            if (a == 255) { right = true; break; }
          }
          bool up = false, down = false;
          for (int yy = y - 1; yy >= Math.Max(0, y - 8); yy--) {
            if (buf[yy * stride + x * 4 + 3] == 255) { up = true; break; }
          }
          for (int yy = y + 1; yy <= Math.Min(h - 1, y + 8); yy++) {
            if (buf[yy * stride + x * 4 + 3] == 255) { down = true; break; }
          }
          if (!(left && right && up && down)) continue;

          byte r = 50, g = 35, b = 25;
          for (int rad = 1; rad <= 10; rad++) {
            bool found = false;
            int best = -1;
            for (int oy = -rad; oy <= rad; oy++)
              for (int ox = -rad; ox <= rad; ox++) {
                int nx = x + ox, ny = y + oy;
                if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
                int np = ny * stride + nx * 4;
                if (buf[np + 3] != 255) continue;
                int score = buf[np] + buf[np + 1] + buf[np + 2];
                if (score > best) {
                  best = score; b = buf[np]; g = buf[np + 1]; r = buf[np + 2]; found = true;
                }
              }
            if (found) break;
          }
          buf[p] = b; buf[p + 1] = g; buf[p + 2] = r; buf[p + 3] = 255;
          f++;
        }
      }
      filled += f;
      if (f == 0) break;
    }

    using (var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
      var rect = new Rectangle(0, 0, w, h);
      var data = bmp.LockBits(rect, ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
      Marshal.Copy(buf, 0, data.Scan0, buf.Length);
      bmp.UnlockBits(data);
      string outPath = path + ".new.png";
      if (File.Exists(outPath)) File.Delete(outPath);
      bmp.Save(outPath, ImageFormat.Png);
    }

    // Replace with retries (file may be briefly locked by browser)
    for (int i = 0; i < 20; i++) {
      try {
        File.Copy(path + ".new.png", path, true);
        File.Delete(path + ".new.png");
        break;
      } catch {
        System.Threading.Thread.Sleep(100);
        if (i == 19) throw;
      }
    }
    Console.WriteLine(Path.GetFileName(path) + " filled=" + filled);
  }
}
'@

Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition $cs -ReferencedAssemblies System.Drawing

Get-ChildItem -LiteralPath $spritesDir -Filter 'brodiro_*.png' | ForEach-Object {
  if ($_.Name -like '*.new.png') { return }
  [GapFill]::Run($_.FullName)
}
Write-Host 'Gap fill done.'
