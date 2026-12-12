import SwiftUI
import Charts

enum Style {
    static let olive = Color("Olive")
    static let income = Color("Income")
    static let expense = Color("Expense")
}
func dayKey(_ d: Date = .now) -> String {
    let c = Calendar(identifier:.gregorian).dateComponents([.year,.month,.day],from:d)
    return String(format:"%04d-%02d-%02d",c.year!,c.month!,c.day!)
}
func parseDay(_ s: String) -> Date {
    let n=s.split(separator:"-").compactMap{Int($0)}
    guard n.count==3 else {return .now}
    return Calendar(identifier:.gregorian).date(from:DateComponents(year:n[0],month:n[1],day:n[2],hour:12)) ?? .now
}
func dateText(_ s: String) -> String { parseDay(s).formatted(.dateTime.month(.abbreviated).day().year()) }
func dollars(_ cents: Double) -> String { (cents/100).formatted(.currency(code:"USD")) }
func hours(_ minutes: Double) -> String { (minutes/60).formatted(.number.precision(.fractionLength(0...2)))+" h" }
func total(_ rows:[Row],_ key:String="amount")->Double { rows.reduce(0){$0+$1.number(key)} }

struct Money: View {
    let value: Double?
    init(_ value: Double?) { self.value=value }
    @AppStorage("hideAmounts") private var hidden=false
    var body: some View { Text(hidden ? "••••" : value.map(dollars) ?? "—").monospacedDigit().lineLimit(1).minimumScaleFactor(0.65) }
}
struct Card<Content:View>: View {
    @ViewBuilder var content:Content
    var body: some View { VStack(alignment:.leading,spacing:14){content}.frame(maxWidth:.infinity,alignment:.leading).padding(18).background(Color(uiColor:.secondarySystemGroupedBackground),in:RoundedRectangle(cornerRadius:22,style:.continuous)) }
}
struct Page<Content:View>: View {
    @ViewBuilder var content:Content
    var body: some View { ScrollView { LazyVStack(alignment:.leading,spacing:18){content}.padding(.horizontal,16).padding(.top,8).padding(.bottom,82) }.background(Color(uiColor:.systemGroupedBackground)) }
}
struct Figure:View {
    let title:String; let value:Double?
    init(_ title:String,_ value:Double?){self.title=title;self.value=value}
    var body:some View {VStack(alignment:.leading,spacing:5){Text(title).font(.subheadline).foregroundStyle(.secondary);Money(value).font(.system(.largeTitle,design:.rounded,weight:.bold))}}
}
struct Entries: View {
    let rows:[Row]
    var body:some View { if rows.isEmpty {Text("No entries in this period").foregroundStyle(.secondary)} else {
        ForEach(Array(rows.enumerated()),id:\.offset){index,r in
            if index>0 {Divider()}
            HStack{VStack(alignment:.leading){Text(r["label"]).font(.headline);Text([dateText(r["date"]),r["detail"].isEmpty ? r["meta"]:r["detail"]].filter{ !$0.isEmpty }.joined(separator:" · ")).font(.caption).foregroundStyle(.secondary)};Spacer();Money(r.number("amount"))}
        }
    }}
}
struct Drill:View {
    let title:String;let rows:[Row]
    var body:some View {NavigationLink {Page{Card{Entries(rows:rows.sorted{$0["date"]>$1["date"]})}}.navigationTitle(title)} label:{HStack{Text(title);Spacer();Money(total(rows)).bold();Image(systemName:"chevron.right").font(.caption).foregroundStyle(.secondary)}}.buttonStyle(.plain)}
}
struct Intent:Identifiable {
    let id=UUID(), kind:String, row:Row
    init(_ kind:String,_ row:Row=Row()){self.kind=kind;self.row=row}
}
@MainActor final class Router:ObservableObject { @Published var sheet:Intent?; @Published var tab=0
    func show(_ kind:String,_ row:Row=Row()){sheet=Intent(kind,row)}
}
