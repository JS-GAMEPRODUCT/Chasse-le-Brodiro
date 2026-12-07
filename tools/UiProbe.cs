using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

class UiProbe {
  static void Main() {
    string path = @"C:\Users\Utilisateur\Desktop\Chasse au brodiro\assets\sprites\interface et boutons.png";
    using (var src = new Bitmap(path)) {
      int w = src.Width, h = src.Height;
      var data = src.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      byte[] buf = new byte[data.Stride * h];
      Marshal.Copy(data.Scan0, buf, 0, buf.Length);
      int stride = data.Stride;
      src.UnlockBits(data);
      Console.WriteLine("Sheet " + w + "x" + h);
      Console.WriteLine("Row density x0-900:");
      for (int y = 180; y <= 560; y += 5) {
        int fg = 0, n = 0;
        for (int x = 0; x <= 900; x += 3) {
          n++;
          if (buf[y * stride + x * 4 + 3] > 24) fg++;
        }
        int pct = fg * 100 / n;
        Console.WriteLine("y=" + y + " " + pct + "%");
      }
      Console.WriteLine("Icon gaps y840-1010:");
      for (int x = 0; x < w; x += 8) {
        int fg = 0, n = 0;
        for (int y = 840; y < h; y += 3) {
          n++;
          if (buf[y * stride + x * 4 + 3] > 24) fg++;
        }
        int pct = fg * 100 / n;
        Console.Write(pct < 8 ? "." : "#");
      }
      Console.WriteLine();
    }
  }
}
