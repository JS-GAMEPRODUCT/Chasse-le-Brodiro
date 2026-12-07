using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;

/// <summary>
/// Slice UI sheet using alpha channel; split merged bbox rows; export transparent PNGs.
/// </summary>
public static class SliceUI {
  class Comp {
    public int MinX, MinY, MaxX, MaxY, Area;
    public double Cx, Cy;
    public int W { get { return MaxX - MinX + 1; } }
    public int H { get { return MaxY - MinY + 1; } }
    public HashSet<int> Pixels;
  }

  public static void Main(string[] args) {
    string root = args.Length > 0 ? args[0] : Directory.GetCurrentDirectory();
    string sheet = Path.Combine(root, "assets", "sprites", "interface et boutons.png");
    string outDir = Path.Combine(root, "assets", "sprites", "ui");
    Directory.CreateDirectory(outDir);
    foreach (var f in Directory.GetFiles(outDir, "*.png")) File.Delete(f);
    Run(sheet, outDir);
  }

  public static void Run(string sheetPath, string outDir) {
    using (var src = new Bitmap(sheetPath)) {
      int w = src.Width, h = src.Height;
      var rect = new Rectangle(0, 0, w, h);
      var data = src.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      int stride = data.Stride;
      byte[] orig = new byte[stride * h];
      Marshal.Copy(data.Scan0, orig, 0, orig.Length);
      src.UnlockBits(data);

      bool[] fg = new bool[w * h];
      for (int y = 0; y < h; y++) {
        for (int x = 0; x < w; x++) {
          int p = y * stride + x * 4;
          fg[y * w + x] = orig[p + 3] > 24;
        }
      }

      var comps = BuildComponents(fg, w, h).Where(c => c.Area >= 600).OrderByDescending(c => c.Area).ToList();
      Console.WriteLine("Components: " + comps.Count);
      foreach (var c in comps.OrderBy(c => c.Cy).ThenBy(c => c.Cx))
        Console.WriteLine(string.Format("  area={0} {1}x{2} @({3}-{4},{5}-{6}) cx={7:0} cy={8:0}",
          c.Area, c.W, c.H, c.MinX, c.MaxX, c.MinY, c.MaxY, c.Cx, c.Cy));

      // Split vertically-gapped merged components (wood+timer style)
      var expanded = new List<Comp>();
      foreach (var c in comps) {
        var parts = SplitVerticalGaps(c, fg, w, h, minGap: 8, minPartArea: 500);
        if (parts.Count > 1) {
          Console.WriteLine("  split " + c.W + "x" + c.H + " -> " + parts.Count + " parts");
          expanded.AddRange(parts);
        } else expanded.Add(c);
      }
      comps = expanded;

      // Also split horizontally-gapped wide components (merged icons)
      expanded = new List<Comp>();
      foreach (var c in comps) {
        var parts = SplitHorizontalGaps(c, fg, w, h, minGap: 6, minPartArea: 400);
        if (parts.Count > 1 && c.Cy > h * 0.75) {
          Console.WriteLine("  h-split icons " + c.W + "x" + c.H + " -> " + parts.Count);
          expanded.AddRange(parts);
        } else expanded.Add(c);
      }
      comps = expanded.OrderByDescending(c => c.Area).ToList();

      var map = AssignNames(comps, w, h);
      foreach (var kv in map) {
        string path = Path.Combine(outDir, kv.Key + ".png");
        Export(orig, stride, w, h, kv.Value, path);
        Console.WriteLine("Wrote " + kv.Key + " " + kv.Value.W + "x" + kv.Value.H);
      }

      // Copy menu backgrounds with clean names (preserve originals)
      string spritesDir = Path.GetDirectoryName(sheetPath);
      TryCopy(Path.Combine(spritesDir, "menu pc.png"), Path.Combine(spritesDir, "menu_pc.png"));
      TryCopy(Path.Combine(spritesDir, "menu mobile.png"), Path.Combine(spritesDir, "menu_mobile.png"));
    }
  }

  static void TryCopy(string a, string b) {
    if (File.Exists(a)) {
      File.Copy(a, b, true);
      Console.WriteLine("Copied " + Path.GetFileName(b));
    }
  }

  static List<Comp> SplitVerticalGaps(Comp c, bool[] fg, int w, int h, int minGap, int minPartArea) {
    // Find rows inside bbox with no fg from this component's x-range
    bool[] rowHas = new bool[c.H];
    for (int y = c.MinY; y <= c.MaxY; y++) {
      for (int x = c.MinX; x <= c.MaxX; x++) {
        if (fg[y * w + x]) { rowHas[y - c.MinY] = true; break; }
      }
    }
    var ranges = new List<int[]>();
    int start = -1, gap = 0;
    for (int i = 0; i < rowHas.Length; i++) {
      if (rowHas[i]) {
        if (start < 0) start = i;
        gap = 0;
      } else if (start >= 0) {
        gap++;
        if (gap >= minGap) {
          ranges.Add(new[] { start, i - gap });
          start = -1; gap = 0;
        }
      }
    }
    if (start >= 0) ranges.Add(new[] { start, rowHas.Length - 1 });
    if (ranges.Count <= 1) return new List<Comp> { c };

    var parts = new List<Comp>();
    foreach (var r in ranges) {
      int y0 = c.MinY + r[0], y1 = c.MinY + r[1];
      var part = ExtractSub(fg, w, h, c.MinX, y0, c.MaxX, y1);
      if (part != null && part.Area >= minPartArea) parts.Add(part);
    }
    return parts.Count > 0 ? parts : new List<Comp> { c };
  }

  static List<Comp> SplitHorizontalGaps(Comp c, bool[] fg, int w, int h, int minGap, int minPartArea) {
    bool[] colHas = new bool[c.W];
    for (int x = c.MinX; x <= c.MaxX; x++) {
      for (int y = c.MinY; y <= c.MaxY; y++) {
        if (fg[y * w + x]) { colHas[x - c.MinX] = true; break; }
      }
    }
    var ranges = new List<int[]>();
    int start = -1, gap = 0;
    for (int i = 0; i < colHas.Length; i++) {
      if (colHas[i]) {
        if (start < 0) start = i;
        gap = 0;
      } else if (start >= 0) {
        gap++;
        if (gap >= minGap) {
          ranges.Add(new[] { start, i - gap });
          start = -1; gap = 0;
        }
      }
    }
    if (start >= 0) ranges.Add(new[] { start, colHas.Length - 1 });
    if (ranges.Count <= 1) return new List<Comp> { c };

    var parts = new List<Comp>();
    foreach (var r in ranges) {
      int x0 = c.MinX + r[0], x1 = c.MinX + r[1];
      var part = ExtractSub(fg, w, h, x0, c.MinY, x1, c.MaxY);
      if (part != null && part.Area >= minPartArea) parts.Add(part);
    }
    return parts.Count > 0 ? parts : new List<Comp> { c };
  }

  static Comp ExtractSub(bool[] fg, int w, int h, int x0, int y0, int x1, int y1) {
    var pixels = new HashSet<int>();
    int minx = int.MaxValue, miny = int.MaxValue, maxx = 0, maxy = 0;
    double sx = 0, sy = 0;
    for (int y = y0; y <= y1; y++) {
      for (int x = x0; x <= x1; x++) {
        if (!fg[y * w + x]) continue;
        pixels.Add(y * w + x);
        if (x < minx) minx = x; if (y < miny) miny = y;
        if (x > maxx) maxx = x; if (y > maxy) maxy = y;
        sx += x; sy += y;
      }
    }
    if (pixels.Count == 0) return null;
    return new Comp {
      Pixels = pixels, Area = pixels.Count,
      MinX = minx, MinY = miny, MaxX = maxx, MaxY = maxy,
      Cx = sx / pixels.Count, Cy = sy / pixels.Count
    };
  }

  static Dictionary<string, Comp> AssignNames(List<Comp> comps, int w, int h) {
    var map = new Dictionary<string, Comp>();
    var pool = comps.OrderByDescending(c => c.Area).Take(30).ToList();

    // Icons: lower band, roughly square
    var icons = pool.Where(c =>
      c.Cy > h * 0.78 &&
      Math.Min(c.W, c.H) > 70 &&
      (double)Math.Max(c.W, c.H) / Math.Min(c.W, c.H) < 1.45
    ).OrderBy(c => c.Cx).ToList();

    string[] iconNames = {
      "icon_pause", "icon_play", "icon_sound_on", "icon_sound_off",
      "icon_home", "icon_restart", "icon_share", "icon_settings"
    };
    for (int i = 0; i < Math.Min(icons.Count, iconNames.Length); i++)
      map[iconNames[i]] = icons[i];

    var used = new HashSet<Comp>(map.Values);
    var rest = pool.Where(c => !used.Contains(c)).ToList();

    // Top buttons row
    var top = rest.Where(c => c.Cy < h * 0.22 && c.W > 200).OrderBy(c => c.Cx).ToList();
    string[] topNames = { "btn_green", "panel_gold", "btn_red", "btn_wood" };
    // If only 3, wood may be lower — handle below
    for (int i = 0; i < Math.Min(top.Count, topNames.Length); i++) {
      map[topNames[i]] = top[i];
      used.Add(top[i]);
    }

    rest = rest.Where(c => !used.Contains(c)).ToList();

    // Classify remaining by aspect / size / position
    // Timer: wide with stopwatch — high aspect, mid-upper
    // Banner green: wide mid, duck emblem
    // Bar gold: very thin high aspect
    // Wood: if not in top, rustic mid-left
    // Trophy: left mid-lower tallish
    // Medals + star: round mid-lower

    var thin = rest.Where(c => (double)c.W / c.H > 8 && c.H < 60).OrderByDescending(c => c.W).ToList();
    if (thin.Count > 0) { map["bar_gold"] = thin[0]; used.Add(thin[0]); }

    rest = rest.Where(c => !used.Contains(c)).ToList();

    // Wide bars
    var wides = rest.Where(c => (double)c.W / c.H > 2.5 && c.W > 400).OrderBy(c => c.Cy).ToList();
    foreach (var c in wides) {
      if (!map.ContainsKey("btn_wood") && c.Cy < h * 0.45 && LooksWoody(c)) {
        map["btn_wood"] = c; used.Add(c); continue;
      }
      if (!map.ContainsKey("timer_frame") && c.Cy < h * 0.55) {
        map["timer_frame"] = c; used.Add(c); continue;
      }
      if (!map.ContainsKey("banner_green")) {
        map["banner_green"] = c; used.Add(c); continue;
      }
      if (!map.ContainsKey("btn_wood")) {
        map["btn_wood"] = c; used.Add(c);
      }
    }

    rest = rest.Where(c => !used.Contains(c)).ToList();

    // If wood still missing, take leftover mid-upper wide-ish
    if (!map.ContainsKey("btn_wood")) {
      var cand = rest.Where(c => c.Cy < h * 0.5 && c.W > 300).OrderByDescending(c => c.W).FirstOrDefault();
      if (cand != null) { map["btn_wood"] = cand; used.Add(cand); }
    }

    rest = rest.Where(c => !used.Contains(c)).ToList();

    // Trophy = leftmost large in mid band
    var mid = rest.Where(c => c.Cy > h * 0.5 && c.Cy < h * 0.8).OrderBy(c => c.Cx).ToList();
    if (mid.Count > 0) {
      map["trophy"] = mid[0]; used.Add(mid[0]);
      mid.RemoveAt(0);
    }

    // Remaining mid: medals then star — order by cx; star often rightmost or more pointy (taller bbox vs medals)
    mid = mid.OrderBy(c => c.Cx).ToList();
    string[] medals = { "medal_gold", "medal_silver", "medal_bronze", "star_gold" };
    for (int i = 0; i < Math.Min(mid.Count, medals.Length); i++) {
      map[medals[i]] = mid[i];
      used.Add(mid[i]);
    }

    // Fix medal order by Cx for first 3
    if (map.ContainsKey("medal_gold") && map.ContainsKey("medal_silver") && map.ContainsKey("medal_bronze")) {
      var ordered = new[] { map["medal_gold"], map["medal_silver"], map["medal_bronze"] }.OrderBy(c => c.Cx).ToList();
      map["medal_gold"] = ordered[0];
      map["medal_silver"] = ordered[1];
      map["medal_bronze"] = ordered[2];
    }

    // Swap banner/timer if needed: timer usually has higher aspect and includes round stopwatch (taller on left)
    if (map.ContainsKey("banner_green") && map.ContainsKey("timer_frame")) {
      var a = map["banner_green"]; var b = map["timer_frame"];
      double aa = (double)a.W / a.H, ba = (double)b.W / b.H;
      // green banner is more rectangular mid-height; timer often wider relative or has stopwatch making H larger on left
      // Prefer naming: object with duck chevrons is greener mid — use Cy: banner often left, timer right
      if (a.Cx > b.Cx) {
        // swap if banner assigned to right-side timer
        map["banner_green"] = b;
        map["timer_frame"] = a;
      }
    }

    Console.WriteLine("Assigned:");
    foreach (var kv in map.OrderBy(k => k.Value.Cy).ThenBy(k => k.Value.Cx))
      Console.WriteLine("  " + kv.Key + " " + kv.Value.W + "x" + kv.Value.H + " cx=" + kv.Value.Cx.ToString("0") + " cy=" + kv.Value.Cy.ToString("0"));
    return map;
  }

  static bool LooksWoody(Comp c) {
    // heuristic placeholder — wood sign is wide and not extremely flat
    return c.H > 80 && c.H < 220 && (double)c.W / c.H < 5;
  }

  static List<Comp> BuildComponents(bool[] fg, int w, int h) {
    bool[] seen = new bool[w * h];
    var list = new List<Comp>();
    int[] qx = new int[w * h];
    int[] qy = new int[w * h];
    int[] dx8 = { -1, 0, 1, -1, 1, -1, 0, 1 };
    int[] dy8 = { -1, -1, -1, 0, 0, 1, 1, 1 };

    for (int y = 0; y < h; y++) {
      for (int x = 0; x < w; x++) {
        int i0 = y * w + x;
        if (!fg[i0] || seen[i0]) continue;
        int qs = 0, qe = 0;
        qx[qe] = x; qy[qe] = y; qe++;
        seen[i0] = true;
        int minx = x, miny = y, maxx = x, maxy = y, area = 0;
        double sx = 0, sy = 0;
        var pixels = new HashSet<int>();
        while (qs < qe) {
          int cx = qx[qs], cy = qy[qs]; qs++;
          int gi = cy * w + cx;
          pixels.Add(gi);
          area++; sx += cx; sy += cy;
          if (cx < minx) minx = cx; if (cy < miny) miny = cy;
          if (cx > maxx) maxx = cx; if (cy > maxy) maxy = cy;
          for (int k = 0; k < 8; k++) {
            int nx = cx + dx8[k], ny = cy + dy8[k];
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            int ni = ny * w + nx;
            if (seen[ni] || !fg[ni]) continue;
            seen[ni] = true;
            qx[qe] = nx; qy[qe] = ny; qe++;
          }
        }
        list.Add(new Comp {
          Pixels = pixels, Area = area,
          MinX = minx, MinY = miny, MaxX = maxx, MaxY = maxy,
          Cx = sx / area, Cy = sy / area
        });
      }
    }
    return list;
  }

  static void Export(byte[] orig, int stride, int w, int h, Comp c, string path) {
    int pad = 6;
    int cw = c.W + pad * 2;
    int ch = c.H + pad * 2;
    using (var bmp = new Bitmap(cw, ch, PixelFormat.Format32bppArgb)) {
      var rect = new Rectangle(0, 0, cw, ch);
      var data = bmp.LockBits(rect, ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
      byte[] buf = new byte[data.Stride * ch];
      // transparent
      for (int i = 0; i < buf.Length; i++) buf[i] = 0;

      var set = c.Pixels ?? BuildPixelSet(c, orig, stride, w, h);
      foreach (int gi in set) {
        int x = gi % w, y = gi / w;
        int p = y * stride + x * 4;
        byte a = orig[p + 3];
        if (a < 8) continue;
        int dx = x - c.MinX + pad;
        int dy = y - c.MinY + pad;
        int op = dy * data.Stride + dx * 4;
        buf[op] = orig[p];
        buf[op + 1] = orig[p + 1];
        buf[op + 2] = orig[p + 2];
        buf[op + 3] = a;
      }

      Marshal.Copy(buf, 0, data.Scan0, buf.Length);
      bmp.UnlockBits(data);
      bmp.Save(path, ImageFormat.Png);
    }
  }

  static HashSet<int> BuildPixelSet(Comp c, byte[] orig, int stride, int w, int h) {
    var set = new HashSet<int>();
    for (int y = c.MinY; y <= c.MaxY; y++) {
      for (int x = c.MinX; x <= c.MaxX; x++) {
        if (orig[y * stride + x * 4 + 3] > 24) set.Add(y * w + x);
      }
    }
    return set;
  }
}
