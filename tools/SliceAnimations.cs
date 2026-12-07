using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

/// <summary>
/// Slice Brodiro animation sheet (3x4) and align frames per sequence.
/// </summary>
public static class SliceAnimations {
  public static void Run(string sheetPath, string outRoot, int bgThresh) {
    string[][] names = {
      new[] { "fly/brodiro_fly_01", "fly/brodiro_fly_02", "fly/brodiro_fly_03", "fly/brodiro_fly_04" },
      new[] { "run/brodiro_run_01", "run/brodiro_run_02", "run/brodiro_run_03", "run/brodiro_run_04" },
      new[] { "hit/brodiro_hit_01", "hit/brodiro_hit_02", "hit/brodiro_hit_03", "hit/brodiro_hit_04" },
    };

    Directory.CreateDirectory(Path.Combine(outRoot, "fly"));
    Directory.CreateDirectory(Path.Combine(outRoot, "run"));
    Directory.CreateDirectory(Path.Combine(outRoot, "hit"));

    using (var src = new Bitmap(sheetPath)) {
      int w = src.Width, h = src.Height;
      var rect = new Rectangle(0, 0, w, h);
      var data = src.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      int stride = data.Stride;
      byte[] orig = new byte[stride * h];
      Marshal.Copy(data.Scan0, orig, 0, orig.Length);
      src.UnlockBits(data);

      bool[] mask = BuildSolidMask(orig, stride, w, h, bgThresh);

      int cols = 4, rows = 3;
      double cellW = w / (double)cols;
      double cellH = h / (double)rows;
      double gutter = 0.015;

      for (int row = 0; row < rows; row++) {
        var crops = new List<Crop>();
        for (int col = 0; col < cols; col++) {
          int x0 = (int)Math.Floor(col * cellW + cellW * gutter);
          int x1 = (int)Math.Floor((col + 1) * cellW - cellW * gutter);
          int y0 = (int)Math.Floor(row * cellH + cellH * gutter);
          int y1 = (int)Math.Floor((row + 1) * cellH - cellH * gutter);
          // Soft expand for overflow into gutters (wings/stars)
          int soft = (int)(Math.Min(cellW, cellH) * 0.04);
          x0 = Math.Max(0, x0 - soft);
          y0 = Math.Max(0, y0 - soft);
          x1 = Math.Min(w, x1 + soft);
          y1 = Math.Min(h, y1 + soft);

          int minX = x1, minY = y1, maxX = x0, maxY = y0;
          bool found = false;
          long sx = 0, sy = 0, count = 0;
          var pixels = new List<Point>();
          for (int y = y0; y < y1; y++) {
            for (int x = x0; x < x1; x++) {
              int gi = y * w + x;
              if (!mask[gi]) continue;
              found = true;
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
              sx += x; sy += y; count++;
              pixels.Add(new Point(x, y));
            }
          }
          if (!found || count < 50) {
            Console.WriteLine("WARN empty " + names[row][col]);
            continue;
          }

          // Secondary: drop pixels that are clearly closer to a neighbor cell center
          // and far from this content cluster — skip for simplicity; use bbox of all

          minX = Math.Max(0, minX - 1);
          minY = Math.Max(0, minY - 1);
          maxX = Math.Min(w - 1, maxX + 1);
          maxY = Math.Min(h - 1, maxY + 1);

          int cw = maxX - minX + 1, ch = maxY - minY + 1;
          var cropBuf = new byte[cw * ch * 4];
          for (int i = 0; i < cropBuf.Length; i++) cropBuf[i] = 0;
          double ax = 0, ay = 0; int ac = 0;
          for (int y = minY; y <= maxY; y++) {
            for (int x = minX; x <= maxX; x++) {
              if (!mask[y * w + x]) continue;
              // Assign to nearest cell to reduce neighbor bleed
              int bestRow = (int)Math.Min(rows - 1, Math.Max(0, Math.Floor(y / cellH)));
              int bestCol = (int)Math.Min(cols - 1, Math.Max(0, Math.Floor(x / cellW)));
              // If near gutter, keep if within this cell's soft area
              bool inCore = x >= col * cellW + cellW * 0.05 && x < (col + 1) * cellW - cellW * 0.05
                         && y >= row * cellH + cellH * 0.05 && y < (row + 1) * cellH - cellH * 0.05;
              if (!inCore && (bestRow != row || bestCol != col)) continue;

              int sp = y * stride + x * 4;
              int op = ((y - minY) * cw + (x - minX)) * 4;
              cropBuf[op] = orig[sp];
              cropBuf[op + 1] = orig[sp + 1];
              cropBuf[op + 2] = orig[sp + 2];
              byte a = orig[sp + 3];
              if (a < 32) a = 255;
              cropBuf[op + 3] = a >= 250 ? (byte)255 : a;
              if (cropBuf[op + 3] < 16) cropBuf[op + 3] = 255;
              ax += x - minX; ay += y - minY; ac++;
            }
          }
          if (ac == 0) continue;
          // Seal holes in crop
          SealCrop(cropBuf, cw, ch);

          crops.Add(new Crop {
            Name = names[row][col],
            Buf = cropBuf,
            W = cw,
            H = ch,
            AnchorX = ax / ac,
            AnchorY = ay / ac,
          });
          Console.WriteLine("  crop " + names[row][col] + " " + cw + "x" + ch);
        }

        // Align sequence to common canvas using average centroid as anchor
        AlignAndSave(crops, outRoot);
      }
    }
  }

  class Crop {
    public string Name;
    public byte[] Buf;
    public int W, H;
    public double AnchorX, AnchorY;
  }

  static void AlignAndSave(List<Crop> crops, string outRoot) {
    if (crops.Count == 0) return;

    // Place each frame so its centroid lands on the same canvas point
    int minX = int.MaxValue, minY = int.MaxValue, maxX = int.MinValue, maxY = int.MinValue;
    foreach (var c in crops) {
      int ox = (int)Math.Round(-c.AnchorX);
      int oy = (int)Math.Round(-c.AnchorY);
      minX = Math.Min(minX, ox);
      minY = Math.Min(minY, oy);
      maxX = Math.Max(maxX, ox + c.W);
      maxY = Math.Max(maxY, oy + c.H);
    }
    int canvasW = maxX - minX + 4;
    int canvasH = maxY - minY + 4;
    int originX = -minX + 2;
    int originY = -minY + 2;

    foreach (var c in crops) {
      int destX = originX - (int)Math.Round(c.AnchorX);
      int destY = originY - (int)Math.Round(c.AnchorY);
      using (var bmp = new Bitmap(canvasW, canvasH, PixelFormat.Format32bppArgb)) {
        var rect = new Rectangle(0, 0, canvasW, canvasH);
        var data = bmp.LockBits(rect, ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
        byte[] obuf = new byte[data.Stride * canvasH];
        for (int i = 0; i < obuf.Length; i++) obuf[i] = 0;
        for (int y = 0; y < c.H; y++) {
          for (int x = 0; x < c.W; x++) {
            int sp = (y * c.W + x) * 4;
            if (c.Buf[sp + 3] < 8) continue;
            int dx = destX + x, dy = destY + y;
            if (dx < 0 || dy < 0 || dx >= canvasW || dy >= canvasH) continue;
            int op = dy * data.Stride + dx * 4;
            obuf[op] = c.Buf[sp];
            obuf[op + 1] = c.Buf[sp + 1];
            obuf[op + 2] = c.Buf[sp + 2];
            obuf[op + 3] = c.Buf[sp + 3];
          }
        }
        Marshal.Copy(obuf, 0, data.Scan0, obuf.Length);
        bmp.UnlockBits(data);

        // Trim shared empty margins identically? Keep same canvas for all in sequence — already same size.
        string dest = Path.Combine(outRoot, c.Name + ".png");
        Directory.CreateDirectory(Path.GetDirectoryName(dest));
        bmp.Save(dest, ImageFormat.Png);
        Console.WriteLine("  OK " + c.Name + ".png  " + canvasW + "x" + canvasH + " anchor=(" + originX + "," + originY + ")");
      }
    }
  }

  static bool[] BuildSolidMask(byte[] orig, int stride, int w, int h, int bgThresh) {
    bool[] vivid = new bool[w * h];
    for (int y = 0; y < h; y++)
      for (int x = 0; x < w; x++) {
        int p = y * stride + x * 4;
        byte b = orig[p], g = orig[p + 1], r = orig[p + 2], a = orig[p + 3];
        if (a < 8) continue;
        vivid[y * w + x] = IsVivid(r, g, b, bgThresh);
      }
    bool[] mask = (bool[])vivid.Clone();
    int[] dx = { 1, -1, 0, 0, 1, 1, -1, -1 };
    int[] dy = { 0, 0, 1, -1, 1, -1, 1, -1 };
    for (int pass = 0; pass < 3; pass++) {
      bool[] next = (bool[])mask.Clone();
      for (int y = 1; y < h - 1; y++)
        for (int x = 1; x < w - 1; x++) {
          int i = y * w + x;
          if (mask[i]) continue;
          int p = y * stride + x * 4;
          if (orig[p + 3] < 8) continue;
          byte b = orig[p], g = orig[p + 1], r = orig[p + 2];
          if (!(r <= 55 && g <= 55 && b <= 55)) continue;
          for (int k = 0; k < 8; k++)
            if (mask[(y + dy[k]) * w + (x + dx[k])]) { next[i] = true; break; }
        }
      mask = next;
    }
    FillHoles(mask, w, h);
    return mask;
  }

  static bool IsVivid(byte r, byte g, byte b, int bgThresh) {
    if (r > bgThresh + 6 || g > bgThresh + 6 || b > bgThresh + 6) return true;
    int max = Math.Max(r, Math.Max(g, b));
    int min = Math.Min(r, Math.Min(g, b));
    if (max >= 18 && (max - min) >= 10) return true;
    if (max >= 28) return true;
    return false;
  }

  static void FillHoles(bool[] mask, int w, int h) {
    bool[] seen = new bool[w * h];
    var q = new Queue<int>();
    for (int y = 0; y < h; y++)
      for (int x = 0; x < w; x++) {
        int s = y * w + x;
        if (mask[s] || seen[s]) continue;
        q.Clear(); q.Enqueue(s); seen[s] = true;
        var region = new List<int>();
        bool border = false;
        while (q.Count > 0) {
          int cur = q.Dequeue(); region.Add(cur);
          int cx = cur % w, cy = cur / w;
          if (cx == 0 || cy == 0 || cx == w - 1 || cy == h - 1) border = true;
          int[] xo = { 1, -1, 0, 0 }; int[] yo = { 0, 0, 1, -1 };
          for (int k = 0; k < 4; k++) {
            int nx = cx + xo[k], ny = cy + yo[k];
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            int ni = ny * w + nx;
            if (seen[ni] || mask[ni]) continue;
            seen[ni] = true; q.Enqueue(ni);
          }
        }
        if (!border) foreach (var i in region) mask[i] = true;
      }
  }

  static void SealCrop(byte[] buf, int w, int h) {
    // Fill enclosed transparent holes
    bool[] opaque = new bool[w * h];
    for (int y = 0; y < h; y++)
      for (int x = 0; x < w; x++)
        opaque[y * w + x] = buf[(y * w + x) * 4 + 3] >= 16;
    bool[] seen = new bool[w * h];
    var q = new Queue<int>();
    for (int y = 0; y < h; y++)
      for (int x = 0; x < w; x++) {
        int s = y * w + x;
        if (opaque[s] || seen[s]) continue;
        q.Clear(); q.Enqueue(s); seen[s] = true;
        var region = new List<int>();
        bool border = false;
        while (q.Count > 0) {
          int cur = q.Dequeue(); region.Add(cur);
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
        if (border) continue;
        foreach (var i in region) {
          int cx = i % w, cy = i / w;
          int p = (cy * w + cx) * 4;
          byte r = 40, g = 30, b = 20;
          for (int rad = 1; rad <= 6; rad++) {
            bool found = false;
            for (int oy = -rad; oy <= rad && !found; oy++)
              for (int ox = -rad; ox <= rad && !found; ox++) {
                int nx = cx + ox, ny = cy + oy;
                if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
                if (!opaque[ny * w + nx]) continue;
                int np = (ny * w + nx) * 4;
                b = buf[np]; g = buf[np + 1]; r = buf[np + 2]; found = true;
              }
            if (found) break;
          }
          buf[p] = b; buf[p + 1] = g; buf[p + 2] = r; buf[p + 3] = 255;
          opaque[i] = true;
        }
      }
  }
}
