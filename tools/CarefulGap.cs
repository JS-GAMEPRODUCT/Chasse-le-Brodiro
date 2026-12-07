using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public static class CarefulGap {
  public static void Run(string path, int maxWidth, double maxYFrac) {
    byte[] buf;
    int w, h, stride;
    using (var src = new Bitmap(path)) {
      w = src.Width;
      h = src.Height;
      var rect = new Rectangle(0, 0, w, h);
      var data = src.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      stride = data.Stride;
      buf = new byte[stride * h];
      Marshal.Copy(data.Scan0, buf, 0, buf.Length);
      src.UnlockBits(data);
    }

    int yMax = (int)(h * maxYFrac);
    int filled = 0;
    for (int pass = 0; pass < 8; pass++) {
      int f = 0;
      for (int y = 1; y < yMax; y++) {
        int first = -1, last = -1;
        for (int x = 0; x < w; x++) {
          if (buf[y * stride + x * 4 + 3] == 255) {
            if (first < 0) first = x;
            last = x;
          }
        }
        if (first < 0) continue;

        int col = first;
        while (col <= last) {
          if (buf[y * stride + col * 4 + 3] != 0) { col++; continue; }
          int x0 = col;
          while (col <= last && buf[y * stride + col * 4 + 3] == 0) col++;
          int x1 = col - 1;
          if (x1 - x0 + 1 > maxWidth) continue;

          int mid = (x0 + x1) / 2;
          bool up = false, down = false;
          for (int yy = y - 1; yy >= Math.Max(0, y - 8); yy--) {
            if (buf[yy * stride + mid * 4 + 3] == 255) { up = true; break; }
          }
          for (int yy = y + 1; yy <= Math.Min(h - 1, y + 8); yy++) {
            if (buf[yy * stride + mid * 4 + 3] == 255) { down = true; break; }
          }
          if (!(up && down)) continue;

          int sampleX = -1, sampleY = -1;
          for (int rad = 1; rad <= 8 && sampleX < 0; rad++) {
            for (int oy = -rad; oy <= rad && sampleX < 0; oy++) {
              for (int ox = -rad; ox <= rad && sampleX < 0; ox++) {
                int nx = mid + ox, ny = y + oy;
                if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
                if (buf[ny * stride + nx * 4 + 3] != 255) continue;
                sampleX = nx; sampleY = ny;
              }
            }
          }
          if (sampleX < 0) continue;
          int sp = sampleY * stride + sampleX * 4;
          for (int xx = x0; xx <= x1; xx++) {
            int p = y * stride + xx * 4;
            buf[p] = buf[sp];
            buf[p + 1] = buf[sp + 1];
            buf[p + 2] = buf[sp + 2];
            buf[p + 3] = 255;
            f++;
          }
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
      string tmp = path + ".cg.png";
      if (File.Exists(tmp)) File.Delete(tmp);
      bmp.Save(tmp, ImageFormat.Png);
      File.Copy(tmp, path, true);
      File.Delete(tmp);
    }
    Console.WriteLine(Path.GetFileName(path) + " filled=" + filled);
  }
}
