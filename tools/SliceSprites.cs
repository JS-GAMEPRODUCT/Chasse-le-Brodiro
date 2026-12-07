using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;

/// <summary>
/// Robust sprite slicer for black-background sheets with dark character regions.
/// Avoids "see-through" holes caused by flood-fill leaking through black outlines.
/// </summary>
public static class SliceSprites {
  class Comp {
    public List<int> Pixels = new List<int>();
    public int MinX, MinY, MaxX, MaxY;
    public double Cx, Cy;
    public int Area { get { return Pixels.Count; } }
  }

  public static void Run(string sheetPath, string[] names, string outDir, int bgThresh) {
    using (var src = new Bitmap(sheetPath)) {
      int w = src.Width, h = src.Height;
      var rect = new Rectangle(0, 0, w, h);
      var data = src.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      int stride = data.Stride;
      byte[] buf = new byte[stride * h];
      Marshal.Copy(data.Scan0, buf, 0, buf.Length);
      src.UnlockBits(data);

      // Keep a pristine copy of colors
      byte[] orig = (byte[])buf.Clone();

      bool[] mask = BuildSolidMask(orig, stride, w, h, bgThresh);

      // Apply mask → transparent outside, restore original colors inside
      for (int y = 0; y < h; y++) {
        for (int x = 0; x < w; x++) {
          int gi = y * w + x;
          int p = y * stride + x * 4;
          if (!mask[gi]) {
            buf[p] = 0; buf[p + 1] = 0; buf[p + 2] = 0; buf[p + 3] = 0;
          } else {
            buf[p] = orig[p];
            buf[p + 1] = orig[p + 1];
            buf[p + 2] = orig[p + 2];
            // Force full opacity for solid interior (anti-aliased edge kept if already partial)
            if (orig[p + 3] < 8) buf[p + 3] = 255;
            else buf[p + 3] = orig[p + 3] >= 250 ? (byte)255 : orig[p + 3];
            if (buf[p + 3] < 32) buf[p + 3] = 255;
          }
        }
      }

      bool[] bg = new bool[w * h];
      for (int i = 0; i < bg.Length; i++) bg[i] = !mask[i];

      var comps = BuildComponents(buf, stride, w, h, bg);
      int n = names.Length;
      var ordered = comps.OrderByDescending(c => c.Area).ToList();
      if (ordered.Count < n) {
        Console.WriteLine("ERROR: only " + ordered.Count + " components for " + n + " names in " + Path.GetFileName(sheetPath));
        return;
      }
      var anchors = ordered.Take(n).ToList();
      foreach (var ex in ordered.Skip(n)) {
        Comp best = null; double bestD = double.MaxValue;
        foreach (var a in anchors) {
          double d = DistBoxes(ex, a);
          if ((ex.Cy < h * 0.5) != (a.Cy < h * 0.5)) d += 200;
          if (d < bestD) { bestD = d; best = a; }
        }
        if (best != null && bestD < 140) {
          best.Pixels.AddRange(ex.Pixels);
          FinalizeComp(best, w);
        }
      }

      anchors.Sort((a, b) => {
        int ra = a.Cy < h * 0.48 ? 0 : 1;
        int rb = b.Cy < h * 0.48 ? 0 : 1;
        if (ra != rb) return ra.CompareTo(rb);
        return a.Cx.CompareTo(b.Cx);
      });

      Console.WriteLine("Sheet: " + Path.GetFileName(sheetPath) + " anchors=" + anchors.Count);
      for (int i = 0; i < n; i++) {
        var c = anchors[i];
        // Per-sprite hole fill on its own bitmap crop of original colors
        ExportSprite(orig, stride, w, h, c, Path.Combine(outDir, names[i] + ".png"), bgThresh);
      }
    }
  }

  /// <summary>
  /// Vivid seeds → dilate into dark → fill enclosed holes. Prevents see-through heads.
  /// </summary>
  static bool[] BuildSolidMask(byte[] orig, int stride, int w, int h, int bgThresh) {
    bool[] vivid = new bool[w * h];
    for (int y = 0; y < h; y++) {
      for (int x = 0; x < w; x++) {
        int p = y * stride + x * 4;
        byte b = orig[p], g = orig[p + 1], r = orig[p + 2], a = orig[p + 3];
        if (a < 8) continue;
        vivid[y * w + x] = IsVivid(r, g, b, bgThresh);
      }
    }

    // Dilate vivid into near-black neighbors (reclaim outlines + dark feathers)
    bool[] mask = (bool[])vivid.Clone();
    int dilatePasses = 3;
    int[] dx = { 1, -1, 0, 0, 1, 1, -1, -1 };
    int[] dy = { 0, 0, 1, -1, 1, -1, 1, -1 };
    for (int pass = 0; pass < dilatePasses; pass++) {
      bool[] next = (bool[])mask.Clone();
      for (int y = 1; y < h - 1; y++) {
        for (int x = 1; x < w - 1; x++) {
          int i = y * w + x;
          if (mask[i]) continue;
          int p = y * stride + x * 4;
          byte b = orig[p], g = orig[p + 1], r = orig[p + 2], a = orig[p + 3];
          if (a < 8) continue;
          // Only grow into dark / outline pixels, not into empty if somehow colored bg
          bool darkish = r <= 55 && g <= 55 && b <= 55;
          if (!darkish && !IsNearBlack(r, g, b, bgThresh + 8)) continue;
          for (int k = 0; k < 8; k++) {
            if (mask[(y + dy[k]) * w + (x + dx[k])]) { next[i] = true; break; }
          }
        }
      }
      mask = next;
    }

    // Fill holes: background CC that do not touch the border → foreground
    FillInteriorHoles(mask, w, h);

    // One more light dilate to seal hairline gaps
    {
      bool[] next = (bool[])mask.Clone();
      for (int y = 1; y < h - 1; y++) {
        for (int x = 1; x < w - 1; x++) {
          int i = y * w + x;
          if (mask[i]) continue;
          int p = y * stride + x * 4;
          if (orig[p + 3] < 8) continue;
          byte b = orig[p], g = orig[p + 1], r = orig[p + 2];
          if (!(r <= 40 && g <= 40 && b <= 40)) continue;
          int n = 0;
          for (int k = 0; k < 4; k++) if (mask[(y + dy[k]) * w + (x + dx[k])]) n++;
          if (n >= 2) next[i] = true;
        }
      }
      mask = next;
      FillInteriorHoles(mask, w, h);
    }

    return mask;
  }

  static bool IsNearBlack(byte r, byte g, byte b, int thresh) {
    return r <= thresh && g <= thresh && b <= thresh;
  }

  /// <summary>True for pixels that clearly belong to art (not flat black plate).</summary>
  static bool IsVivid(byte r, byte g, byte b, int bgThresh) {
    if (!IsNearBlack(r, g, b, bgThresh)) {
      // Any visibly non-black
      if (r > bgThresh + 6 || g > bgThresh + 6 || b > bgThresh + 6) return true;
    }
    // Chromatic dark (iridescent head greens/blues) even if dark
    int max = Math.Max(r, Math.Max(g, b));
    int min = Math.Min(r, Math.Min(g, b));
    if (max >= 18 && (max - min) >= 10) return true;
    // Mid greys that aren't pure bg
    if (max >= 28 && max <= 70 && (max - min) <= 8) return true;
    return false;
  }

  static void FillInteriorHoles(bool[] mask, int w, int h) {
    // Visit all !mask pixels; if a CC never touches border, mark as mask
    bool[] seen = new bool[w * h];
    var q = new Queue<int>();
    for (int y = 0; y < h; y++) {
      for (int x = 0; x < w; x++) {
        int start = y * w + x;
        if (mask[start] || seen[start]) continue;
        q.Clear();
        q.Enqueue(start);
        seen[start] = true;
        var region = new List<int>();
        bool touchesBorder = false;
        while (q.Count > 0) {
          int cur = q.Dequeue();
          region.Add(cur);
          int cx = cur % w, cy = cur / w;
          if (cx == 0 || cy == 0 || cx == w - 1 || cy == h - 1) touchesBorder = true;
          // 4-connect for hole fill stability
          int[] nxo = { 1, -1, 0, 0 }; int[] nyo = { 0, 0, 1, -1 };
          for (int k = 0; k < 4; k++) {
            int nx = cx + nxo[k], ny = cy + nyo[k];
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            int ni = ny * w + nx;
            if (seen[ni] || mask[ni]) continue;
            seen[ni] = true; q.Enqueue(ni);
          }
        }
        if (!touchesBorder) {
          foreach (var i in region) mask[i] = true;
        }
      }
    }
  }

  static void ExportSprite(byte[] orig, int stride, int w, int h, Comp c, string dest, int bgThresh) {
    int pad = 2;
    int minX = Math.Max(0, c.MinX - pad);
    int minY = Math.Max(0, c.MinY - pad);
    int maxX = Math.Min(w - 1, c.MaxX + pad);
    int maxY = Math.Min(h - 1, c.MaxY + pad);
    int cw = maxX - minX + 1, ch = maxY - minY + 1;

    // Local mask from component pixels + hole fill inside crop
    bool[] local = new bool[cw * ch];
    var set = new HashSet<int>(c.Pixels);
    for (int y = minY; y <= maxY; y++) {
      for (int x = minX; x <= maxX; x++) {
        int gi = y * w + x;
        bool take = set.Contains(gi);
        if (!take) {
          // include near fringe of component if dark outline / vivid
          int p = y * stride + x * 4;
          byte b = orig[p], g = orig[p + 1], r = orig[p + 2];
          if (IsVivid(r, g, b, bgThresh) || IsNearBlack(r, g, b, 45)) {
            for (int oy = -2; oy <= 2 && !take; oy++)
              for (int ox = -2; ox <= 2 && !take; ox++) {
                int nx = x + ox, ny = y + oy;
                if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
                if (set.Contains(ny * w + nx)) take = true;
              }
          }
        }
        if (take) local[(y - minY) * cw + (x - minX)] = true;
      }
    }
    FillInteriorHoles(local, cw, ch);

    using (var outBmp = new Bitmap(cw, ch, PixelFormat.Format32bppArgb)) {
      var orect = new Rectangle(0, 0, cw, ch);
      var odata = outBmp.LockBits(orect, ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
      byte[] obuf = new byte[odata.Stride * ch];
      for (int i = 0; i < obuf.Length; i++) obuf[i] = 0;

      for (int y = 0; y < ch; y++) {
        for (int x = 0; x < cw; x++) {
          if (!local[y * cw + x]) continue;
          int sp = (minY + y) * stride + (minX + x) * 4;
          int op = y * odata.Stride + x * 4;
          obuf[op] = orig[sp];
          obuf[op + 1] = orig[sp + 1];
          obuf[op + 2] = orig[sp + 2];
          byte a = orig[sp + 3];
          // Solidify near-black interior that belonged to art
          if (a < 32) a = 255;
          if (IsNearBlack(orig[sp + 2], orig[sp + 1], orig[sp], 40) && local[y * cw + x]) a = 255;
          obuf[op + 3] = a >= 250 ? (byte)255 : a;
          if (obuf[op + 3] < 16) obuf[op + 3] = 255;
        }
      }
      Marshal.Copy(obuf, 0, odata.Scan0, obuf.Length);
      outBmp.UnlockBits(odata);

      using (var trimmed = TrimOpaque(outBmp)) {
        Bitmap save = trimmed != null ? trimmed : outBmp;
        // Final safety: fill any remaining interior alpha holes on exported sprite
        SealHoles(save);
        save.Save(dest, ImageFormat.Png);
        Console.WriteLine("  OK " + Path.GetFileName(dest) + "  " + save.Width + "x" + save.Height + "  area=" + c.Area);
      }
    }
  }

  /// <summary>Last-pass seal: transparent pixels fully surrounded by opaque → copy neighbor color.</summary>
  static void SealHoles(Bitmap bmp) {
    int w = bmp.Width, h = bmp.Height;
    var rect = new Rectangle(0, 0, w, h);
    var data = bmp.LockBits(rect, ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
    int stride = data.Stride;
    byte[] buf = new byte[stride * h];
    Marshal.Copy(data.Scan0, buf, 0, buf.Length);

    bool[] opaque = new bool[w * h];
    for (int y = 0; y < h; y++)
      for (int x = 0; x < w; x++)
        opaque[y * w + x] = buf[y * stride + x * 4 + 3] >= 20;

    // holes = transparent CC not touching border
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
        if (border) continue;
        foreach (var i in region) {
          int cx = i % w, cy = i / w;
          int p = cy * stride + cx * 4;
          // sample nearest opaque color
          byte r = 20, g = 20, b = 20;
          for (int rad = 1; rad <= 6; rad++) {
            bool found = false;
            for (int oy = -rad; oy <= rad && !found; oy++)
              for (int ox = -rad; ox <= rad && !found; ox++) {
                int nx = cx + ox, ny = cy + oy;
                if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
                if (!opaque[ny * w + nx]) continue;
                int np = ny * stride + nx * 4;
                b = buf[np]; g = buf[np + 1]; r = buf[np + 2];
                found = true;
              }
            if (found) break;
          }
          buf[p] = b; buf[p + 1] = g; buf[p + 2] = r; buf[p + 3] = 255;
          opaque[i] = true;
        }
      }
    }

    Marshal.Copy(buf, 0, data.Scan0, buf.Length);
    bmp.UnlockBits(data);
  }

  static List<Comp> BuildComponents(byte[] buf, int stride, int w, int h, bool[] bg) {
    int[] label = new int[w * h];
    var list = new List<Comp>();
    int next = 1;
    for (int y = 0; y < h; y++) {
      for (int x = 0; x < w; x++) {
        int i = y * w + x;
        if (bg[i] || label[i] != 0) continue;
        if (buf[y * stride + x * 4 + 3] < 20) continue;
        var c = new Comp();
        var q = new Queue<int>();
        q.Enqueue(i); label[i] = next;
        while (q.Count > 0) {
          int cur = q.Dequeue();
          c.Pixels.Add(cur);
          int cx = cur % w, cy = cur / w;
          for (int oy = -1; oy <= 1; oy++)
            for (int ox = -1; ox <= 1; ox++) {
              if (ox == 0 && oy == 0) continue;
              int nx = cx + ox, ny = cy + oy;
              if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
              int ni = ny * w + nx;
              if (label[ni] != 0 || bg[ni]) continue;
              if (buf[ny * stride + nx * 4 + 3] < 20) continue;
              label[ni] = next; q.Enqueue(ni);
            }
        }
        next++;
        FinalizeComp(c, w);
        if (c.Area >= 80) list.Add(c);
      }
    }
    return list;
  }

  static void FinalizeComp(Comp c, int w) {
    c.MinX = int.MaxValue; c.MinY = int.MaxValue; c.MaxX = 0; c.MaxY = 0;
    long sx = 0, sy = 0;
    foreach (var p in c.Pixels) {
      int x = p % w, y = p / w;
      if (x < c.MinX) c.MinX = x; if (x > c.MaxX) c.MaxX = x;
      if (y < c.MinY) c.MinY = y; if (y > c.MaxY) c.MaxY = y;
      sx += x; sy += y;
    }
    c.Cx = (double)sx / c.Pixels.Count;
    c.Cy = (double)sy / c.Pixels.Count;
  }

  static double DistBoxes(Comp a, Comp b) {
    int dx = 0, dy = 0;
    if (a.MaxX < b.MinX) dx = b.MinX - a.MaxX;
    else if (b.MaxX < a.MinX) dx = a.MinX - b.MaxX;
    if (a.MaxY < b.MinY) dy = b.MinY - a.MaxY;
    else if (b.MaxY < a.MinY) dy = a.MinY - b.MaxY;
    return Math.Sqrt(dx * dx + dy * dy);
  }

  static Bitmap TrimOpaque(Bitmap bmp) {
    int w = bmp.Width, h = bmp.Height;
    var rect = new Rectangle(0, 0, w, h);
    var data = bmp.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
    int stride = data.Stride;
    byte[] buf = new byte[stride * h];
    Marshal.Copy(data.Scan0, buf, 0, buf.Length);
    bmp.UnlockBits(data);
    int minX = w, minY = h, maxX = -1, maxY = -1;
    for (int y = 0; y < h; y++)
      for (int x = 0; x < w; x++) {
        if (buf[y * stride + x * 4 + 3] < 10) continue;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    if (maxX < 0) return null;
    if (minX <= 1 && minY <= 1 && maxX >= w - 2 && maxY >= h - 2) return null;
    int cw = maxX - minX + 1, ch = maxY - minY + 1;
    var outBmp = new Bitmap(cw, ch, PixelFormat.Format32bppArgb);
    var odata = outBmp.LockBits(new Rectangle(0, 0, cw, ch), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
    byte[] obuf = new byte[odata.Stride * ch];
    for (int y = 0; y < ch; y++)
      Buffer.BlockCopy(buf, (minY + y) * stride + minX * 4, obuf, y * odata.Stride, cw * 4);
    Marshal.Copy(obuf, 0, odata.Scan0, obuf.Length);
    outBmp.UnlockBits(odata);
    return outBmp;
  }
}
