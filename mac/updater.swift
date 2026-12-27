import Cocoa
import CryptoKit
import Security
import WebKit

/// Looks for a newer release on GitHub, tells the page about it, and swaps the app for the new one when the player says so.
@MainActor final class Updater: NSObject {
    struct Asset: Decodable { let name: String; let browser_download_url: URL; let digest: String? }
    struct Release: Decodable { let tag_name: String; let body: String?; let assets: [Asset] }
    struct Problem: LocalizedError { let errorDescription: String?; init(_ s: String) { errorDescription = s } }

    weak var web: WKWebView?
    private let feed = URL(string: Bundle.main.object(forInfoDictionaryKey: "DGPFeed") as? String ?? "")
    private let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"
    private let session = URLSession(configuration: .ephemeral)
    private let bar = Bundle.main.url(forResource: "update", withExtension: "js").flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? ""
    private var found: Release?, busy = false, last = Date.distantPast, timer: Timer?

    func start() {
        Task { await check(asked: false) }
        timer = Timer.scheduledTimer(withTimeInterval: 1800, repeats: true) { [weak self] _ in Task { @MainActor in await self?.checkIfDue() } }
    }
    func checkIfDue() async { if Date().timeIntervalSince(last) > 1700 { await check(asked: false) } }

    @objc func checkNow(_ sender: Any?) { Task { await check(asked: true) } }

    func check(asked: Bool) async {
        guard !busy, let feed else { return }
        last = Date()
        do {
            var q = URLRequest(url: feed, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20); q.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
            let (data, r) = try await session.data(for: q)
            if let h = r as? HTTPURLResponse, h.statusCode != 200 { throw Problem("GitHub answered \(h.statusCode)") }
            let release = try JSONDecoder().decode(Release.self, from: data)
            if number(release).compare(version, options: .numeric) == .orderedDescending, zip(release) != nil {
                let new = found?.tag_name != release.tag_name; found = release; NSApp.dockTile.badgeLabel = "1"
                if new || asked { say(["state": "new", "version": number(release), "now": version, "notes": release.body ?? "", "asked": asked]) }
            } else if asked { say(["state": "current", "now": version, "asked": true]) }
        } catch { if asked { say(["state": "error", "text": "Couldn't check for updates. Are you online?", "asked": true]) } }
    }
    private func number(_ r: Release) -> String { r.tag_name.hasPrefix("v") ? String(r.tag_name.dropFirst()) : r.tag_name }
    private func zip(_ r: Release) -> Asset? { r.assets.first { $0.name == "Deadly-good-poker-mac.zip" } }

    private let testing = ProcessInfo.processInfo.environment["DGP_UPDATETEST"] != nil
    private func log(_ t: String) { if testing { print("update:", t); fflush(stdout) } }
    /// Shows the bar. The page's answer comes back when a button is pressed.
    private func say(_ info: [String: Any]) {
        log("\(info["state"] ?? "") \(info["version"] ?? "") \(info["text"] ?? "")")
        web?.callAsyncJavaScript("if (!window.__update) { \(bar) }\nreturn await window.__update(info);", arguments: ["info": info], in: nil, in: .page) { [weak self] r in
            if case .success(let v) = r, v as? String == "install" { self?.begin() }
        }
        if testing, info["state"] as? String == "new" { web?.evaluateJavaScript("document.querySelector('#upd [data-u=install]').click(); 'clicked'") { r, e in self.log("\(r ?? "") \(e.map { "\($0)" } ?? "")") } }
    }

    private func begin() {
        guard let release = found, !busy else { return }
        busy = true; say(["state": "busy", "version": number(release), "asked": true])
        Task {
            do { try await install(release) } catch { busy = false; say(["state": "error", "text": (error as? Problem)?.errorDescription ?? "The update didn't work, so nothing was changed. Try again later.", "retry": true, "asked": true]) }
        }
    }

    private func install(_ release: Release) async throws {
        let fm = FileManager.default, here = Bundle.main.bundleURL
        if here.path.contains("/AppTranslocation/") || !fm.isWritableFile(atPath: here.deletingLastPathComponent().path) { throw Problem("Move the app into your Applications folder, open it from there, then update.") }
        guard let asset = zip(release), let feed else { throw Problem("That update has no download.") }
        // Only ever download from this project's own releases.
        if !feed.isFileURL { guard asset.browser_download_url.absoluteString.hasPrefix("https://github.com/more-minotaur/deadly-good-poker/releases/download/") else { throw Problem("That update points somewhere unexpected, so it was ignored.") } }
        let (file, r) = try await session.download(from: asset.browser_download_url)
        if let h = r as? HTTPURLResponse, h.statusCode != 200 { throw Problem("The download didn't work. Try again later.") }
        let temp = try fm.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: here, create: true); defer { try? fm.removeItem(at: temp) }
        let archive = temp.appendingPathComponent("update.zip"); try fm.moveItem(at: file, to: archive)
        if let d = asset.digest, d.hasPrefix("sha256:") {
            let sum = SHA256.hash(data: try Data(contentsOf: archive)).map { String(format: "%02x", $0) }.joined()
            guard d == "sha256:" + sum else { throw Problem("The download was damaged, so nothing was changed. Try again.") }
        }
        let out = temp.appendingPathComponent("new"); try fm.createDirectory(at: out, withIntermediateDirectories: true)
        try await run("/usr/bin/ditto", ["-x", "-k", archive.path, out.path])
        guard let fresh = try fm.contentsOfDirectory(at: out, includingPropertiesForKeys: nil).first(where: { $0.pathExtension == "app" }), let b = Bundle(url: fresh),
              b.bundleIdentifier == Bundle.main.bundleIdentifier, b.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String == number(release), intact(fresh)
        else { throw Problem("The download wasn't a proper copy of the app, so nothing was changed.") }
        _ = try fm.replaceItemAt(here, withItemAt: fresh)
        // Wait for this copy to close, then open the new one.
        let p = Process(); p.executableURL = URL(fileURLWithPath: "/bin/sh")
        p.arguments = ["-c", "while kill -0 \"$0\" 2>/dev/null; do sleep 0.2; done; open $2 \"$1\"", String(ProcessInfo.processInfo.processIdentifier), here.path, testing ? "-gj" : ""]
        try p.run(); NSApp.terminate(nil)
    }
    private func intact(_ app: URL) -> Bool {
        var code: SecStaticCode?
        guard SecStaticCodeCreateWithPath(app as CFURL, [], &code) == errSecSuccess, let code else { return false }
        return SecStaticCodeCheckValidity(code, SecCSFlags(rawValue: kSecCSCheckAllArchitectures | kSecCSStrictValidate), nil) == errSecSuccess
    }
    private func run(_ tool: String, _ args: [String]) async throws {
        try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, Error>) in
            let p = Process(); p.executableURL = URL(fileURLWithPath: tool); p.arguments = args
            p.terminationHandler = { $0.terminationStatus == 0 ? c.resume() : c.resume(throwing: Problem("The download couldn't be opened, so nothing was changed.")) }
            do { try p.run() } catch { c.resume(throwing: error) }
        }
    }
}
