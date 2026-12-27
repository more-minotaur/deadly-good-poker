import Cocoa // draws the app icon: a pixel spade on a tilted card over a red and blue field
let n = 1024, rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: n, pixelsHigh: n, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
func c(_ h: Int) -> NSColor { NSColor(red: CGFloat(h >> 16 & 255) / 255, green: CGFloat(h >> 8 & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: 1) }
NSBezierPath(roundedRect: NSRect(x: 100, y: 100, width: 824, height: 824), xRadius: 185, yRadius: 185).addClip()
for y in stride(from: 0, to: n, by: 32) { for x in stride(from: 0, to: n, by: 32) {
  let u = Double(x - 512) / 512, v = Double(y - 512) / 512, d = (u * u + v * v).squareRoot(), a = atan2(v, u) + 2.4 * (1 - d), s = sin(a * 2)
  c(s > 0.35 ? 0xF4504A : s > 0.1 ? 0x9A2523 : s > -0.35 ? 0x17303F : 0x1192F0).setFill(); NSRect(x: x, y: y, width: 32, height: 32).fill() } }
let t = NSAffineTransform(); t.translateX(by: 512, yBy: 512); t.rotate(byDegrees: 8); t.concat()
c(0x101A1E).setFill(); NSBezierPath(roundedRect: NSRect(x: -210, y: -322, width: 420, height: 588), xRadius: 40, yRadius: 40).fill()
c(0xF7F3E8).setFill(); NSBezierPath(roundedRect: NSRect(x: -210, y: -290, width: 420, height: 588), xRadius: 40, yRadius: 40).fill()
c(0x2F3A56).setFill()
let p = ["....X....", "...XXX...", "..XXXXX..", ".XXXXXXX.", "XXXXXXXXX", "XXXXXXXXX", ".XX.X.XX.", "....X....", "...XXX..."]
for (j, r) in p.enumerated() { for (i, ch) in r.enumerated() where ch == "X" { NSRect(x: -162 + i * 36, y: 130 - j * 36, width: 37, height: 37).fill() } }
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
