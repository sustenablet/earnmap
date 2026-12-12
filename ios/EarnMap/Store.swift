import Foundation
import SwiftUI
import JavaScriptCore

typealias Object = [String: Any]

struct Row: Identifiable {
    let raw: Object
    init(_ raw: Object = [:]) { self.raw = raw }
    subscript(_ key: String) -> String { raw[key] as? String ?? "" }
    func number(_ key: String) -> Double { (raw[key] as? NSNumber)?.doubleValue ?? 0 }
    func rows(_ key: String) -> [Row] { (raw[key] as? [Object] ?? []).map(Row.init) }
    func child(_ key: String) -> Row { Row(raw[key] as? Object ?? [:]) }
    var id: String { self["id"] }
}
extension String: @retroactive LocalizedError { public var errorDescription: String? { self } }

final class Engine {
    private let js = JSContext()!
    init() {
        for file in ["SharedCore","Ledger"] {
            let url = Bundle.main.url(forResource: file, withExtension: "js")!
            js.evaluateScript(try! String(contentsOf: url, encoding: .utf8))
            precondition(js.exception == nil, "Invalid ledger resource")
        }
    }
    func call(_ name: String, _ args: [Any] = []) throws -> JSValue {
        js.exception = nil
        let result = js.objectForKeyedSubscript(name)?.call(withArguments: args)
        if let error = js.exception { throw error.toString() ?? "Ledger error" }
        guard let result else { throw "Could not read ledger." }
        return result
    }
    func object(_ name: String, _ args: [Any] = []) throws -> Object {
        guard let result = try call(name,args).toDictionary() as? Object else { throw "Invalid ledger result." }
        return result
    }
}

@MainActor final class Store: ObservableObject {
    private let engine = Engine()
    private(set) var state: Object = [:], base: Object = [:]
    @Published private(set) var model = Row()
    @Published var message = ""
    @Published var status = "Saved on iPhone"
    @Published private(set) var user = ""
    @Published private(set) var busy = false
    @Published var period = "week"
    @Published var offset = 0
    private var owner = "guest", revision = 0, dirty = false, blocked = false
    private var generation = 0
    private let folder: URL
    private let endpoint = URL(string: "https://earnmap.vercel.app/api/account")!
    var records: Row { Row(state) }
    init() {
        folder = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("EarnMap")
        owner = UserDefaults.standard.string(forKey:"activeLedger") ?? "guest"
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try open(owner, fallback: engine.object("blankLedger"))
        } catch { blocked = true; message = error.localizedDescription; status = "Storage needs attention" }
    }
    func refresh() { do { model = Row(try engine.object("readModel",[state,period,offset])); Reminders.update(model:model,enabled:UserDefaults.standard.bool(forKey:"reminders")) } catch { message = error.localizedDescription } }
    func report(_ period: String, _ offset: Int) { self.period=period; self.offset=offset; refresh() }
    private func file(_ id: String) -> URL { folder.appendingPathComponent(id + ".json") }
    private func open(_ id: String, fallback: Object) throws {
        var current=fallback, baseline=fallback, rev=0, pending=false, name=""
        if FileManager.default.fileExists(atPath:file(id).path) {
            let raw = try JSONSerialization.jsonObject(with: Data(contentsOf:file(id)))
            guard let doc=raw as? Object, let s=doc["state"] as? Object, let b=doc["base"] as? Object,
                  let v=doc["revision"] as? Int, let d=doc["dirty"] as? Bool,
                  try engine.call("valid",[s]).toBool(), try engine.call("valid",[b]).toBool() else { throw "Saved ledger could not be verified." }
            current=s; baseline=b; rev=v; pending=d; name=doc["user"] as? String ?? ""
        }
        owner=id; state=current; base=baseline; revision=rev; dirty=pending; user=name; generation+=1
        UserDefaults.standard.set(id,forKey:"activeLedger"); refresh()
        status = id=="guest" ? "Saved on iPhone" : pending ? "Changes waiting to sync" : "Saved on iPhone"
    }
    private func persist(_ current: Object, _ baseline: Object, _ rev: Int, _ pending: Bool) throws {
        let doc: Object=["state":current,"base":baseline,"revision":rev,"dirty":pending,"user":user]
        try JSONSerialization.data(withJSONObject:doc).write(to:file(owner),options:[.atomic,.completeFileProtection])
        state=current; base=baseline; revision=rev; dirty=pending; refresh()
    }
    func edit(_ fields: Object) throws {
        guard !blocked else { throw "Storage needs attention." }
        var f=fields; f["newID"]=UUID().uuidString
        let next=try engine.object("change",[state,f])
        try persist(next,base,revision,owner != "guest")
        status = dirty ? "Saved on iPhone · waiting to sync" : "Saved on iPhone"
        if dirty { Task { await sync() } }
    }
    func preview(_ data: Data) throws -> (Object, String) {
        let raw=try JSONSerialization.jsonObject(with:data)
        guard var incoming=raw as? Object else { throw "Choose an EarnMap JSON backup." }
        if incoming["version"] as? Int != 2 { incoming=try engine.object("migrate",[incoming]) }
        let result=try engine.object("mergeEarnmapBackup",[state,incoming])
        let counts=result["added"] as? [String:Int] ?? [:]
        return (incoming,counts.sorted{$0.key<$1.key}.map{"\($0.key.capitalized): \($0.value)"}.joined(separator:" · ")+" · Skipped: \(result["skipped"] ?? 0)")
    }
    private func request(_ action: String, _ fields: Object = [:]) async throws -> Object {
        var req=URLRequest(url:endpoint); req.httpMethod="POST"; req.timeoutInterval=18; req.cachePolicy = .reloadIgnoringLocalCacheData
        req.setValue("https://earnmap.vercel.app",forHTTPHeaderField:"Origin")
        req.setValue("application/json",forHTTPHeaderField:"Content-Type")
        var payload=fields; payload["action"]=action
        req.httpBody=try JSONSerialization.data(withJSONObject:payload)
        let (data,response)=try await URLSession.shared.data(for:req)
        let result=try JSONSerialization.jsonObject(with:data) as? Object ?? [:]
        let code=(response as? HTTPURLResponse)?.statusCode ?? 0
        guard code==200 else { throw NSError(domain:"EarnMap",code:code,userInfo:[NSLocalizedDescriptionKey:result["error"] ?? "Connection failed."]) }
        return result
    }
    func connect(_ action: String,_ fields: Object) async throws -> String {
        guard !busy else { throw "Wait for the current save." }
        busy=true; defer { busy=false }
        let result=try await request(action,fields), account=Row(result["account"] as? Object ?? [:])
        guard !account.id.isEmpty else { throw "Sign-in failed." }
        // Activate only after the corresponding account snapshot has been fetched.
        let remote=try await request("load"), blank=try engine.object("blankLedger")
        let snapshot=remote["state"] as? Object ?? blank
        guard try engine.call("valid",[snapshot]).toBool() else { throw "Unsupported cloud ledger." }
        try open(account.id,fallback:blank); user=account["username"]
        if !dirty { try persist(snapshot,snapshot,remote["revision"] as? Int ?? 0,false) }
        blocked=false; status=dirty ? "Changes waiting to sync" : "Saved to your account"
        return result["recovery"] as? String ?? ""
    }
    private func verifySession() async throws {
        let (data,_) = try await URLSession.shared.data(from:endpoint)
        let response=try JSONSerialization.jsonObject(with:data) as? Object
        guard (response?["account"] as? Object)?["id"] as? String == owner else { throw "Sign in again to sync this account." }
    }
    func sync() async {
        guard !blocked, !busy, owner != "guest" else { return }
        busy=true; defer { busy=false };status="Syncing…"
        do {
            try await verifySession()
            var attempts=0
            while attempts<5 {
                attempts+=1
                let remote=try await request("load"), rev=remote["revision"] as? Int ?? 0
                let cloud=try (remote["state"] as? Object) ?? engine.object("blankLedger")
                guard try engine.call("valid",[cloud]).toBool() else { throw "Unsupported cloud ledger." }
                if !dirty { try persist(cloud,cloud,rev,false);status="Saved to your account";return }
                let merged=try engine.object("reconcile",[base,state,cloud])
                try persist(merged,cloud,rev,true)
                do {
                    let ack=try await request("save",["state":merged,"revision":rev])
                    let unchanged=NSDictionary(dictionary:merged).isEqual(to:state)
                    try persist(state,merged,ack["revision"] as? Int ?? rev+1,!unchanged)
                    if unchanged { status="Saved to your account";return }
                } catch let error as NSError where error.domain=="EarnMap" && error.code==409 { continue }
            }
            status="Changes waiting to sync"
        } catch { status="Saved on iPhone · "+error.localizedDescription }
    }
    func signOut() async throws {
        guard !busy,!dirty else { throw "Sync pending changes before signing out." }
        busy=true; defer {busy=false}
        _=try await request("signout");try open("guest",fallback:engine.object("blankLedger"))
    }
}
