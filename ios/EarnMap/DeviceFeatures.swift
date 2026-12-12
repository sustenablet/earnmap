import SwiftUI
import LocalAuthentication
import UserNotifications

struct PrivacyGate<Content:View>:View {
    @ViewBuilder var content:Content
    @AppStorage("deviceLock") private var enabled=false
    @Environment(\.scenePhase) private var phase
    @State private var unlocked=false
    @State private var authenticating=false
    @State private var reason=""
    var body:some View {
        ZStack{
            if !enabled || unlocked {content}
            if enabled && (!unlocked || phase != .active){
                VStack(spacing:18){Image(systemName:"lock.fill").font(.largeTitle).foregroundStyle(Style.olive)
                    Text("EarnMap is locked").font(.title2.bold())
                    Button("Unlock"){Task{await unlock()}}.buttonStyle(.borderedProminent)
                    if !reason.isEmpty{Text(reason).font(.footnote)}
                }.padding().frame(maxWidth:.infinity,maxHeight:.infinity).background(Color(uiColor:.systemBackground))
            }
        }.task{if enabled{await unlock()}}
        .onChange(of:phase){_,p in if p == .background {unlocked=false};if p == .active && enabled && !unlocked{Task{await unlock()}}}
        .onChange(of:enabled){_,value in unlocked=false;if value{Task{await unlock()}}}
    }
    func unlock() async {
        guard !authenticating else{return};authenticating=true;defer{authenticating=false}
        do{unlocked=try await LAContext().evaluatePolicy(.deviceOwnerAuthentication,localizedReason:"Open your EarnMap wallet.");reason=""}catch{reason=error.localizedDescription}
    }
}
@MainActor enum Reminders {
    static func authorize() async throws -> Bool {
        try await UNUserNotificationCenter.current().requestAuthorization(options:[.alert,.sound])
    }
    static func update(model:Row,enabled:Bool) {
        let center=UNUserNotificationCenter.current()
        center.removeAllPendingNotificationRequests()
        guard enabled else{return}
        var entries=model.rows("bills").filter{!$0["due"].isEmpty && $0.raw["paid"] as? Bool != true}.map{($0.id,$0["due"],"Bill reminder","Review your scheduled bill in EarnMap.")}
        if !model["next"].isEmpty {entries.append(("paycheck",model["next"],"Payday reminder","Review your expected paycheck in EarnMap."))}
        for (id,day,title,body) in entries.sorted(by:{$0.1<$1.1}).prefix(60){
            var fields=Calendar.current.dateComponents([.year,.month,.day],from:parseDay(day))
            fields.hour=9;fields.minute=0
            guard let fire=Calendar.current.date(from:fields),fire>Date() else{continue}
            let content=UNMutableNotificationContent();content.title=title;content.body=body;content.sound = .default
            content.userInfo=["entry":id]
            center.add(UNNotificationRequest(identifier:id,content:content,trigger:UNCalendarNotificationTrigger(dateMatching:fields,repeats:false)),withCompletionHandler:nil)
        }
    }
}
final class LaunchDelegate:NSObject,UIApplicationDelegate,UNUserNotificationCenterDelegate {
    func application(_ application:UIApplication,didFinishLaunchingWithOptions launchOptions:[UIApplication.LaunchOptionsKey:Any]?=nil)->Bool {
        UNUserNotificationCenter.current().delegate=self
        application.shortcutItems=[("route","Log a block","point.topleft.down.to.point.bottomright.curvepath"),("income","Add income","plus.circle"),("expense","Add expense","minus.circle")].map{UIApplicationShortcutItem(type:$0.0,localizedTitle:$0.1,localizedSubtitle:nil,icon:UIApplicationShortcutIcon(systemImageName:$0.2),userInfo:nil)}
        return true
    }
    func application(_ application:UIApplication,configurationForConnecting session:UISceneSession,options:UIScene.ConnectionOptions)->UISceneConfiguration{
        if let kind=options.shortcutItem?.type{UserDefaults.standard.set(kind,forKey:"pendingQuickAction")}
        let config=UISceneConfiguration(name:nil,sessionRole:session.role);config.delegateClass=ShortcutScene.self;return config
    }
    func userNotificationCenter(_ center:UNUserNotificationCenter,didReceive response:UNNotificationResponse,withCompletionHandler completionHandler:@escaping ()->Void){
        if let id=response.notification.request.content.userInfo["entry"] as? String{UserDefaults.standard.set(id,forKey:"pendingReminder");NotificationCenter.default.post(name:.earnMapAction,object:nil)}
        completionHandler()
    }
}
extension Notification.Name {static let earnMapAction=Notification.Name("earnmap.openAction")}
final class ShortcutScene:NSObject,UIWindowSceneDelegate {
    func windowScene(_ windowScene:UIWindowScene,performActionFor item:UIApplicationShortcutItem,completionHandler:@escaping (Bool)->Void){
        UserDefaults.standard.set(item.type,forKey:"pendingQuickAction");NotificationCenter.default.post(name:.earnMapAction,object:nil);completionHandler(true)
    }
}
