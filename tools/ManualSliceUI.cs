using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

/// <summary>
/// Deterministic crops for UI sheet — measured from CC dump + forced splits.
/// </summary>
public static class ManualSliceUI {
  struct R {
    public string Name; public int X, Y, W, H;
    public R(string n, int x, int y, int w, int h) { Name = n; X = x; Y = y; W = w; H = h; }
  }

  public static void Main(string[] args) {
    string root = args.Length > 0 ? args[0] : Directory.GetCurrentDirectory();
    string sheetPath = Path.Combine(root, "assets", "sprites", "interface et boutons.png");
    string outDir = Path.Combine(root, "assets", "ui");
    Directory.CreateDirectory(outDir);

    // Exact-ish crops from component dump (1536x1024 sheet)
    R[] regions = new R[] {
      new R("btn_green", 13, 21, 482, 185),
      new R("panel_gold", 504, 20, 511, 189),
      new R("btn_red", 1023, 20, 503, 186),
      // Forced split of left stack — keep top buttons out of wood
      new R("btn_wood", 10, 228, 820, 125),
      new R("timer_frame", 10, 370, 820, 150),
      // CC #1 green banner
      new R("banner_green", 782, 226, 734, 169),
      // thin gold fill
      new R("bar_gold", 800, 384, 573, 28),
      // trophy + medals + star (CC #5,#10,#9,#8,#11)
      new R("trophy", 48, 560, 369, 249),
      new R("medal_gold", 466, 563, 197, 240),
      new R("medal_silver", 725, 563, 202, 239),
      new R("medal_bronze", 979, 562, 204, 240),
      new R("star_gold", 1231, 574, 242, 224),
      // icons from CC centers (cy~914), w~184
      new R("icon_pause", 14, 820, 184, 188),
      new R("icon_play", 205, 820, 183, 188),
      new R("icon_sound_on", 393, 820, 183, 188),
      new R("icon_sound_off", 581, 820, 184, 187),
      // merged 372x187 @ cx955 → two icons ~186 each
      new R("icon_home", 769, 820, 186, 188),
      new R("icon_restart", 955, 820, 186, 188),
      new R("icon_share", 1142, 820, 186, 188),
      new R("icon_settings", 1332, 820, 186, 188),
    };

    using (var src = new Bitmap(sheetPath)) {
      int w = src.Width, h = src.Height;
      var data = src.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      byte[] buf = new byte[data.Stride * h];
      Marshal.Copy(data.Scan0, buf, 0, buf.Length);
      int stride = data.Stride;
      src.UnlockBits(data);

      foreach (var r in regions) {
        var box = Tighten(buf, stride, w, h, r.X, r.Y, r.W, r.H);
        Save(buf, stride, w, h, outDir, r.Name, box);
      }
    }

    string sprites = Path.Combine(root, "assets", "sprites");
    File.Copy(Path.Combine(sprites, "menu pc.png"), Path.Combine(sprites, "menu_pc.png"), true);
    File.Copy(Path.Combine(sprites, "menu mobile.png"), Path.Combine(sprites, "menu_mobile.png"), true);
    Console.WriteLine("Copied menu backgrounds");
    Console.WriteLine("Done.");
  }

  struct Box { public int MinX, MinY, MaxX, MaxY; }

  static Box Tighten(byte[] buf, int stride, int w, int h, int x, int y, int rw, int rh) {
    int x0 = Math.Max(0, x), y0 = Math.Max(0, y);
    int x1 = Math.Min(w - 1, x + rw - 1), y1 = Math.Min(h - 1, y + rh - 1);
    int minx = x1, miny = y1, maxx = x0, maxy = y0;
    bool any = false;
    for (int yy = y0; yy <= y1; yy++) {
      for (int xx = x0; xx <= x1; xx++) {
        if (buf[yy * stride + xx * 4 + 3] <= 24) continue;
        any = true;
        if (xx < minx) minx = xx;
        if (yy < miny) miny = yy;
        if (xx > maxx) maxx = xx;
        if (yy > maxy) maxy = yy;
      }
    }
    if (!any) return new Box { MinX = x0, MinY = y0, MaxX = x1, MaxY = y1 };
    return new Box { MinX = minx, MinY = miny, MaxX = maxx, MaxY = maxy };
  }

  static void Save(byte[] buf, int stride, int w, int h, string outDir, string name, Box box) {
    int pad = 4;
    int minx = Math.Max(0, box.MinX - pad);
    int miny = Math.Max(0, box.MinY - pad);
    int maxx = Math.Min(w - 1, box.MaxX + pad);
    int maxy = Math.Min(h - 1, box.MaxY + pad);
    int cw = maxx - minx + 1, ch = maxy - miny + 1;
    if (cw < 4 || ch < 4) { Console.WriteLine("SKIP " + name); return; }

    string path = Path.Combine(outDir, name + ".png");
    string tmp = Path.Combine(Path.GetTempPath(), "brodiro_ui_" + name + ".png");
    using (var bmp = new Bitmap(cw, ch, PixelFormat.Format32bppArgb)) {
      var rect = new Rectangle(0, 0, cw, ch);
      var data = bmp.LockBits(rect, ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
      byte[] ob = new byte[data.Stride * ch];
      for (int i = 0; i < ob.Length; i++) ob[i] = 0;
      for (int y = miny; y <= maxy; y++) {
        for (int x = minx; x <= maxx; x++) {
          int p = y * stride + x * 4;
          byte a = buf[p + 3];
          if (a < 8) continue;
          int op = (y - miny) * data.Stride + (x - minx) * 4;
          ob[op] = buf[p]; ob[op + 1] = buf[p + 1]; ob[op + 2] = buf[p + 2]; ob[op + 3] = a;
        }
      }
      Marshal.Copy(ob, 0, data.Scan0, ob.Length);
      bmp.UnlockBits(data);
      bmp.Save(tmp, ImageFormat.Png);
    }
    File.Copy(tmp, path, true);
    try { File.Delete(tmp); } catch { }
    Console.WriteLine("Wrote " + name + " " + cw + "x" + ch);
  }
}
