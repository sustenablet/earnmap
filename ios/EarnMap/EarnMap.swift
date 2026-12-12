import SwiftUI

@main struct EarnMapApp: App {
    @UIApplicationDelegateAdaptor(LaunchDelegate.self) private var launchDelegate
    @StateObject private var store=Store()
    @StateObject private var router=Router()
    @Environment(\.scenePhase) private var phase
    var body:some Scene {WindowGroup {PrivacyGate{Root()}.environmentObject(store).environmentObject(router).tint(Style.olive)
        .task {await store.sync()}
        .onChange(of:phase){_,p in if p == .active {store.refresh();Task{await store.sync()}}}
        .onOpenURL{url in if url.scheme=="earnmap",let kind=url.host,["route","expense","income"].contains(kind){router.show(kind)}}
    }}
}
struct Root:View {
    @Environment(\.scenePhase) private var phase
    func openPending(){
        let prefs=UserDefaults.standard
        if let kind=prefs.string(forKey:"pendingQuickAction"){
            prefs.removeObject(forKey:"pendingQuickAction");nav.show(kind)
        }
        if let id=prefs.string(forKey:"pendingReminder"){
            prefs.removeObject(forKey:"pendingReminder");nav.tab=2
            if id=="paycheck" && !store.model["due"].isEmpty{nav.show("receive",store.records.child("paycheck"))}
            else if let bill=store.model.rows("bills").first(where:{$0.id==id && $0.raw["paid"] as? Bool != true}){nav.show("payment",bill)}
        }
    }
    @EnvironmentObject var store:Store
    @EnvironmentObject var nav:Router
    @AppStorage("haptics") private var haptics=true
    var body:some View {TabView(selection:$nav.tab){
        NavigationStack{floating(Home())}.tabItem{Label("Home",systemImage:"house")}.tag(0)
        NavigationStack{floating(Routes())}.tabItem{Label("Routes",systemImage:"point.topleft.down.to.point.bottomright.curvepath")}.tag(1)
        NavigationStack{floating(Budget())}.tabItem{Label("Budget",systemImage:"wallet.bifold")}.tag(2)
        NavigationStack{floating(Reports())}.tabItem{Label("Analytics",systemImage:"chart.bar")}.tag(3)
    }.onAppear{openPending()}.onChange(of:phase){_,p in if p == .active{openPending()}}
      .onReceive(NotificationCenter.default.publisher(for:.earnMapAction)){_ in openPending()}
      .sheet(item:$nav.sheet){item in SheetHost(item:item)}
      .alert("EarnMap",isPresented:Binding(get:{!store.message.isEmpty},set:{if !$0{store.message=""}})){Button("OK"){store.message=""}} message:{Text(store.message)}
    }
    func floating<V:View>(_ page:V)->some View {page.overlay(alignment:.bottomTrailing){
        Button {nav.show("quick")} label:{Image(systemName:"plus").font(.title2.weight(.semibold)).frame(width:54,height:54).background(.primary,in:Circle()).foregroundStyle(Color(uiColor:.systemBackground))}
        .accessibilityLabel("Quick actions").shadow(color:.black.opacity(0.16),radius:8,y:4).padding(16)
    }}
}
struct SheetHost:View {
    let item:Intent
    var body:some View {NavigationStack{
        if item.kind=="quick" {QuickMenu()} else if item.kind=="wallet"{Wallet()} else {Editor(kind:item.kind,row:item.row)}
    }.presentationDragIndicator(.visible).presentationDetents(item.kind=="quick" ? [.medium,.large]:[.large])}
}
struct QuickMenu:View {
    var body:some View {Page {
        action("Add income","plus","income",Style.income)
        action("Add expense","minus","expense",Style.expense)
    }.navigationTitle("Quick actions")}
    func action(_ title:String,_ symbol:String,_ kind:String,_ color:Color)->some View {NavigationLink{Editor(kind:kind,row:Row())} label:{
        HStack(spacing:16){Image(systemName:symbol).font(.title2.bold()).frame(width:44,height:44).background(color.opacity(0.12),in:Circle());Text(title).font(.headline);Spacer();Image(systemName:"chevron.right").font(.footnote)}
        .foregroundStyle(color).padding(16).background(Color(uiColor:.secondarySystemGroupedBackground),in:RoundedRectangle(cornerRadius:18))
    }}
}
