import SwiftUI
import Charts

struct Home:View {
    @EnvironmentObject var store:Store
    @EnvironmentObject var nav:Router
    @State private var slide=0
    @State private var day=6
    @State private var breakdown=0
    @ScaledMetric private var slideHeight=246.0
    @AppStorage("haptics") private var haptics=true
    @AppStorage("hideAmounts") private var hide=false
    var days:[Row]{store.model.rows("days")}
    var accounts:[Row]{store.model.rows("accounts")}
    var body:some View {Page{
        Button {nav.show("wallet")} label:{HStack(spacing:12){Avatar(profile:store.records.child("profile"));Text(greeting).font(.title.bold());Spacer();Image(systemName:"chevron.right").font(.footnote)}}.buttonStyle(.plain)
        Card {
            HStack {Text(["Last 7 days","7-day progress","This month"][slide]).font(.title3.bold());Spacer()
                HStack(spacing:4){ForEach(0..<3){i in Capsule().fill(i==slide ? Style.olive : Color.secondary.opacity(0.35)).frame(width:i==slide ? 13:5,height:5)}}.accessibilityHidden(true)
            }
            TabView(selection:$slide){
                VStack(alignment:.leading,spacing:10){
                    Chart(days){r in
                        LineMark(x:.value("Day",r.id),y:.value("Income",hide ? 0:r.number("income")),series:.value("Series","Income")).foregroundStyle(Style.olive)
                        LineMark(x:.value("Day",r.id),y:.value("Bills paid",hide ? 0:r.number("bills")),series:.value("Series","Bills")).foregroundStyle(.secondary).lineStyle(.init(dash:[3,4]))
                    }.chartXAxis(.hidden).chartYAxis(.hidden)
                    dayPicker
                    if days.indices.contains(day){HStack{stat("Income",days[day].number("income"));Spacer();stat("Bills paid",days[day].number("bills"))}}
                }.tag(0)
                VStack(alignment:.leading,spacing:16){Figure("Income over seven days",total(days,"income"))
                    HStack(spacing:5){ForEach(Array(days.enumerated()),id:\.element.id){i,r in
                        Button{day=i} label:{VStack{Capsule().fill(r.number("income")>0 ? Style.olive:Color.secondary.opacity(0.2)).frame(height:12);Text(parseDay(r.id).formatted(.dateTime.weekday(.narrow))).font(.caption)}}.frame(maxWidth:.infinity).accessibilityLabel(dateText(r.id))
                    }}
                    if days.indices.contains(day){HStack{Text(dateText(days[day].id));Spacer();Money(days[day].number("income")).bold()}}
                }.tag(1)
                VStack(alignment:.leading,spacing:14){Figure("Net cash flow",store.model.child("month").number("net"));Drill(title:"Money in",rows:store.model.child("month").rows("incoming"));Divider();Drill(title:"Money out",rows:store.model.child("month").rows("outgoing"))}.tag(2)
            }.tabViewStyle(.page(indexDisplayMode:.never)).frame(height:slideHeight)
        }.sensoryFeedback(.selection,trigger:slide){_,_ in haptics}
        if !store.model["due"].isEmpty {Payday()}
        if !accounts.isEmpty {
            TabView {ForEach(accounts){a in Card {Text(a["name"]).font(.headline);Figure(a["type"],a["display"]=="—" ? nil:a.number("balance"));NavigationLink("View activity"){AccountDetail(id:a.id)}}.padding(.bottom,24)}}
                .tabViewStyle(.page(indexDisplayMode:accounts.count>1 ? .always:.never)).frame(height:205)
        }
        Card {Text("Monthly breakdown").font(.title3.bold());Picker("Breakdown",selection:$breakdown){Text("Income").tag(0);Text("Bills").tag(1)}.pickerStyle(.segmented)
            let b=store.model.child("breakdown")
            Drill(title:breakdown==0 ? "Amazon Flex":"Bills paid",rows:b.rows(breakdown==0 ? "flex":"paid"));Divider()
            Drill(title:breakdown==0 ? "Other income":"Still due",rows:b.rows(breakdown==0 ? "other":"due"))
        }
        AccountList()
        Card {Text("Budget").font(.headline);if let bill=store.model.rows("bills").first(where:{ $0.raw["paid"] as? Bool != true }) {NavigationLink{BillDetail(id:bill.id)}label:{LabeledContent(bill["name"]){Money(bill.number("amount"))}}} else {Button("Add a bill"){nav.show("bill")}}}
        Card {Text("Amazon Flex").font(.headline);HStack{stat("Today",total(store.records.rows("routes").filter{$0["date"]==dayKey()},"pay"));Spacer();stat("This week",total(weekRoutes(store),"pay"))};Button("View routes"){nav.tab=1}}
    }.navigationBarTitleDisplayMode(.inline)}
    var greeting:String {let name=store.records.child("profile")["name"];return name.isEmpty ? "Home":"Hi, "+name}
    var dayPicker:some View {HStack(spacing:0){ForEach(Array(days.enumerated()),id:\.element.id){i,r in Button{day=i} label:{Text(parseDay(r.id).formatted(.dateTime.weekday(.abbreviated))).font(.caption.weight(.semibold)).frame(maxWidth:.infinity,minHeight:32).background(i==day ? Style.olive.opacity(0.15):.clear,in:Capsule())}.accessibilityLabel(dateText(r.id))}}}
    func stat(_ label:String,_ value:Double)->some View {VStack(alignment:.leading){Text(label).font(.caption).foregroundStyle(.secondary);Money(value).font(.title3.bold())}}
}
