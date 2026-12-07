using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

/// <summary>
/// Seals see-through cracks/bays that connect to the border through thin channels.
/// </summary>
public static class RepairSpriteAlpha {
  public static void RepairFile(string path) {
    Bitmap bmp;
    using (var src = new Bitmap(path)) {
      int sw = src.Width, sh = src.Height;
      bmp = new Bitmap(sw, sh, PixelFormat.Format32bppArgb);
      var srect = new Rectangle(0, 0, sw, sh);
      var sdata = src.LockBits(srect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      var ddata = bmp.LockBits(srect, ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
      byte[] tmpBuf = new byte[sdata.Stride * sh];
      Marshal.Copy(sdata.Scan0, tmpBuf, 0, tmpBuf.Length);
      Marshal.Copy(tmpBuf, 0, ddata.Scan0, tmpBuf.Length);
      src.UnlockBits(sdata);
      bmp.UnlockBits(ddata);
    }

    try {
      int w = bmp.Width, h = bmp.Height;
      var rect = new Rectangle(0, 0, w, h);
      var data = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
      int stride = data.Stride;
      byte[] buf = new byte[stride * h];
      Marshal.Copy(data.Scan0, buf, 0, buf.Length);

      bool[] opaque = new bool[w * h];
      for (int y = 0; y < h; y++)
        for (int x = 0; x < w; x++)
          opaque[y * w + x] = buf[y * stride + x * 4 + 3] >= 8;

      bool[] originalOpaque = (bool[])opaque.Clone();

      // 1) Morphological closing
      bool[] closed = Erode(Dilate(opaque, w, h, 5), w, h, 5);
      for (int i = 0; i < opaque.Length; i++) opaque[i] = originalOpaque[i] || closed[i];

      // 2) Classic enclosed hole fill
      FillHoles(opaque, w, h);

      // 3) Iteratively fill "deep" transparent pixels (mostly surrounded)
      for (int iter = 0; iter < 40; iter++) {
        int filled = 0;
        bool[] next = (bool[])opaque.Clone();
        for (int y = 3; y < h - 3; y++) {
          for (int x = 3; x < w - 3; x++) {
            int i = y * w + x;
            if (opaque[i]) continue;
            int op = 0, n = 0;
            // 7x7 neighborhood
            for (int oy = -3; oy <= 3; oy++)
              for (int ox = -3; ox <= 3; ox++) {
                n++;
                if (opaque[(y + oy) * w + (x + ox)]) op++;
              }
            // Also count 4-neighbors heavily
            int n4 = 0;
            if (opaque[y * w + x + 1]) n4++;
            if (opaque[y * w + x - 1]) n4++;
            if (opaque[(y + 1) * w + x]) n4++;
            if (opaque[(y - 1) * w + x]) n4++;

            if (op >= (int)(n * 0.55) || n4 >= 3) {
              next[i] = true;
              filled++;
            }
          }
        }
        opaque = next;
        if (filled == 0) break;
      }

      FillHoles(opaque, w, h);

      // Apply mask to buffer
      for (int y = 0; y < h; y++) {
        for (int x = 0; x < w; x++) {
          int i = y * w + x;
          int p = y * stride + x * 4;
          if (!opaque[i]) {
            buf[p] = 0; buf[p + 1] = 0; buf[p + 2] = 0; buf[p + 3] = 0;
            continue;
          }
          if (originalOpaque[i] && buf[p + 3] >= 8) {
            buf[p + 3] = 255;
            continue;
          }
          // New pixel: sample nearest original color
          byte r = 50, g = 35, b = 25;
          bool found = false;
          for (int rad = 1; rad <= 12 && !found; rad++) {
            int bestScore = -1;
            byte br = r, bg = g, bb = b;
            for (int oy = -rad; oy <= rad; oy++)
              for (int ox = -rad; ox <= rad; ox++) {
                int nx = x + ox, ny = y + oy;
                if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
                if (!originalOpaque[ny * w + nx]) continue;
                int np = ny * stride + nx * 4;
                byte bb0 = buf[np], bg0 = buf[np + 1], br0 = buf[np + 2];
                int score = br0 + bg0 + bb0; // prefer non-black body
                if (score > bestScore) {
                  bestScore = score; br = br0; bg = bg0; bb = bb0; found = true;
                }
              }
            if (found) { r = br; g = bg; b = bb; }
          }
          buf[p] = b; buf[p + 1] = g; buf[p + 2] = r; buf[p + 3] = 255;
        }
      }

      Marshal.Copy(buf, 0, data.Scan0, buf.Length);
      bmp.UnlockBits(data);

      string tmp = path + ".tmp.png";
      if (File.Exists(tmp)) File.Delete(tmp);
      bmp.Save(tmp, ImageFormat.Png);
      File.Delete(path);
      File.Move(tmp, path);

      // Count remaining deep empties for log
      int deep = CountDeepEmpty(path);
      Console.WriteLine("Repaired " + Path.GetFileName(path) + " deepEmptyLeft=" + deep);
    } finally {
      bmp.Dispose();
    }
  }

  static int CountDeepEmpty(string path) {
    using (var bmp = new Bitmap(path)) {
      int w = bmp.Width, h = bmp.Height;
      var rect = new Rectangle(0, 0, w, h);
      var data = bmp.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      int stride = data.Stride;
      byte[] buf = new byte[stride * h];
      Marshal.Copy(data.Scan0, buf, 0, buf.Length);
      bmp.UnlockBits(data);
      int deep = 0;
      const int margin = 8;
      for (int y = margin; y < h - margin; y++)
        for (int x = margin; x < w - margin; x++) {
          if (buf[y * stride + x * 4 + 3] != 0) continue;
          int op = 0, n = 0;
          for (int oy = -5; oy <= 5; oy++)
            for (int ox = -5; ox <= 5; ox++) {
              int nx = x + ox, ny = y + oy;
              if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
              n++;
              if (buf[ny * stride + nx * 4 + 3] == 255) op++;
            }
          if (n > 0 && op > n * 0.7) deep++;
        }
      return deep;
    }
  }

  static bool[] Dilate(bool[] src, int w, int h, int radius) {
    bool[] dst = new bool[w * h];
    for (int y = 0; y < h; y++)
      for (int x = 0; x < w; x++) {
        bool on = false;
        for (int oy = -radius; oy <= radius && !on; oy++)
          for (int ox = -radius; ox <= radius && !on; ox++) {
            int nx = x + ox, ny = y + oy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            if (src[ny * w + nx]) on = true;
          }
        dst[y * w + x] = on;
      }
    return dst;
  }

  static bool[] Erode(bool[] src, int w, int h, int radius) {
    bool[] dst = new bool[w * h];
    for (int y = 0; y < h; y++)
      for (int x = 0; x < w; x++) {
        bool on = true;
        for (int oy = -radius; oy <= radius && on; oy++)
          for (int ox = -radius; ox <= radius && on; ox++) {
            int nx = x + ox, ny = y + oy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) { on = false; break; }
            if (!src[ny * w + nx]) on = false;
          }
        dst[y * w + x] = on;
      }
    return dst;
  }

  static void FillHoles(bool[] opaque, int w, int h) {
    bool[] seen = new bool[w * h];
    var q = new Queue<int>();
    for (int y = 0; y < h; y++) {
      for (int x = 0; x < w; x++) {
        int s = y * w + x;
        if (opaque[s] || seen[s]) continue;
        q.Clear();
        q.Enqueue(s);
        seen[s] = true;
        var region = new List<int>();
        bool border = false;
        while (q.Count > 0) {
          int cur = q.Dequeue();
          region.Add(cur);
          int cx = cur % w, cy = cur / w;
          if (cx == 0 || cy == 0 || cx == w - 1 || cy == h - 1) border = true;
          int[] xo = { 1, -1, 0, 0 }; int[] yo = { 0, 0, 1, -1 };
          for (int k = 0; k < 4; k++) {
            int nx = cx + xo[k], ny = cy + yo[k];
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            int ni = ny * w + nx;
            if (seen[ni] || opaque[ni]) continue;
            seen[ni] = true; q.Enqueue(ni);
          }
        }
        if (!border) foreach (var i in region) opaque[i] = true;
      }
    }
  }
}
