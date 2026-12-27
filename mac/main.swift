import Cocoa
import WebKit

@MainActor final class App: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var awake: NSObjectProtocol?
    let updater = Updater()
    let quiet = ProcessInfo.processInfo.environment["DGP_SELFTEST"] != nil || ProcessInfo.processInfo.environment["DGP_UPDATETEST"] != nil // tests run without showing a window

    func applicationDidFinishLaunching(_ note: Notification) {
        let conf = WKWebViewConfiguration()
        if quiet { conf.websiteDataStore = .nonPersistent() } // the test never touches saved progress
        if #available(macOS 14.0, *), quiet { conf.preferences.inactiveSchedulingPolicy = .none }
        if quiet { // keep the test at full speed even while the screen is locked
            for k in ["hiddenPageDOMTimerThrottlingEnabled", "hiddenPageDOMTimerThrottlingAutoIncreases", "pageVisibilityBasedProcessSuppressionEnabled"] where conf.preferences.responds(to: Selector("_set" + k.prefix(1).uppercased() + k.dropFirst() + ":")) { conf.preferences.setValue(false, forKey: k) }
            awake = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .latencyCritical], reason: "self-test")
        }
        conf.mediaTypesRequiringUserActionForPlayback = []
        web = WKWebView(frame: .zero, configuration: conf)
        updater.web = web
        web.navigationDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 820),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "Deadly good poker"
        window.minSize = NSSize(width: 420, height: 640)
        window.backgroundColor = NSColor(red: 0.09, green: 0.15, blue: 0.2, alpha: 1)
        window.collectionBehavior = [.fullScreenPrimary]
        window.contentView = web
        window.center()
        window.setFrameAutosaveName("main")
        window.isReleasedWhenClosed = false
        let dir = Bundle.main.resourceURL!.appendingPathComponent("game")
        web.loadFileURL(dir.appendingPathComponent("index.html"), allowingReadAccessTo: dir)
        if quiet { return }
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(web)
        NSApp.activate(ignoringOtherApps: true)
    }
    func applicationDidBecomeActive(_ note: Notification) { Task { await updater.checkIfDue() } }
    func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }

    // Self-test: DGP_SELFTEST=1 plays one hand inside the app, prints what happened, then quits.
    func webView(_ web: WKWebView, didFinish nav: WKNavigation!) {
        guard ProcessInfo.processInfo.environment["DGP_SELFTEST"] != nil else { updater.start(); return }
        let js = """
        const keep = { ...localStorage }, errs = []; addEventListener('error', e => errs.push(e.message));
        const f = document.getElementById('s-fast'); if (!f.checked) f.click();
        document.querySelector('[data-mode=one]').click(); let ticks = 0; const end = Date.now() + 60000;
        while (document.getElementById('review').hidden || !document.querySelector('.big100')) {
          if (Date.now() > end) { const state = 'timed out ' + JSON.stringify({ errs, ticks, hidden: document.hidden, acts: document.getElementById('acts').innerHTML.slice(0, 500), coach: !document.getElementById('coach').hidden, turn: __dgp.S && __dgp.S.g && __dgp.S.g.turn }); localStorage.clear(); Object.assign(localStorage, keep); return state; } ticks++; await new Promise(r => setTimeout(r, 50));
          const b = [...document.querySelectorAll('#acts [data-v=ok],#acts [data-v=strong],#acts [data-v=go],#acts [data-do=call]')].find(x => x.offsetParent && !x.disabled); if (b) b.click();
        }
        const s = document.querySelector('.big100 b').textContent; localStorage.clear(); Object.assign(localStorage, keep);
        return 'score ' + s + ', graded ' + __dgp.S.recs.length + ', errors ' + errs.length;
        """
        web.callAsyncJavaScript(js, arguments: [:], in: nil, in: .page) { r in
            print("selftest:", r); fflush(stdout); NSApp.terminate(nil)
        }
    }
}

let app = NSApplication.shared
let delegate = MainActor.assumeIsolated { App() }
app.delegate = delegate
MainActor.assumeIsolated { _ = app.setActivationPolicy(delegate.quiet ? .prohibited : .regular) }
let bar = NSMenu(), appItem = NSMenuItem(), winItem = NSMenuItem()
bar.addItem(appItem); bar.addItem(winItem)
let m = NSMenu()
m.addItem(withTitle: "About Deadly good poker", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
let up = m.addItem(withTitle: "Check for Updates…", action: #selector(Updater.checkNow(_:)), keyEquivalent: "")
MainActor.assumeIsolated { up.target = delegate.updater }
m.addItem(.separator())
m.addItem(withTitle: "Hide", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
m.addItem(withTitle: "Quit Deadly good poker", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
appItem.submenu = m
let w = NSMenu(title: "Window")
w.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
let fs = w.addItem(withTitle: "Enter full screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
fs.keyEquivalentModifierMask = [.command, .control]
w.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
winItem.submenu = w
app.mainMenu = bar
app.run()
