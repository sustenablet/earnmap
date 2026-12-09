import SwiftUI
import Charts

func weekStart(_ date:Date)->Date {
    let c=Calendar(identifier:.gregorian), weekday=c.component(.weekday,from:date)
    return c.date(byAdding:.day,value:-((weekday+5)%7),to:c.startOfDay(for:date))!
}
func shifted(_ date:Date,_ value:Int,_ unit:Calendar.Component = .day)->Date { Calendar(identifier:.gregorian).date(byAdding:unit,value:value,to:date)! }
@MainActor func weekRoutes(_ store:Store,back:Int=0)->[Row]{
    let start=shifted(weekStart(.now),back*7)
    return store.records.rows("routes").filter{$0["date"]>=dayKey(start)&&$0["date"]<=dayKey(shifted(start,6))}
}
struct RouteStats:View {
    let rows:[Row]
    var body:some View {HStack{VStack(alignment:.leading){Text("Pay");Money(total(rows,"pay")).bold()};Spacer();VStack(alignment:.leading){Text("Hours");Text(hours(total(rows,"minutes"))).bold()};Spacer();VStack(alignment:.leading){Text("Blocks");Text("\(rows.count)").bold()}}.font(.subheadline)}
}
struct RouteRows:View {
    let rows:[Row]
    @EnvironmentObject var nav:Router
    var body:some View {if rows.isEmpty{Text("No blocks logged").foregroundStyle(.secondary)}else{
        ForEach(Array(rows.enumerated()),id:\.element.id){i,row in
            Button{nav.show("route",row)}label:{HStack{Image(systemName:"point.topleft.down.to.point.bottomright.curvepath").foregroundStyle(Style.olive);VStack(alignment:.leading){Text("Route #\(i+1)").bold();Text(hours(row.number("minutes"))).font(.caption).foregroundStyle(.secondary)};Spacer();Money(row.number("pay"));Image(systemName:"chevron.right").font(.caption)}}.buttonStyle(.plain)
            if i+1<rows.count{Divider()}
        }
    }}
}
struct Routes:View {
    @EnvironmentObject var store:Store
    @EnvironmentObject var nav:Router
    @AppStorage("hideAmounts") var hidden=false
    var body:some View {let today=store.records.rows("routes").filter{$0["date"]==dayKey()}, week=weekRoutes(store)
        Page{Card{HStack{Text("Today’s earnings");Spacer();Text(Date.now.formatted(.dateTime.month(.abbreviated).day()))}.font(.subheadline);Money(total(today,"pay")).font(.system(.largeTitle,design:.rounded,weight:.bold));Text("\(hours(total(today,"minutes"))) worked · \(today.count) blocks");Button{nav.show("route")} label:{Label("Log a block",systemImage:"plus").frame(maxWidth:.infinity)}.buttonStyle(.borderedProminent).controlSize(.large)}
            Card{Text("This week").font(.title3.bold());RouteStats(rows:week);Chart(0..<7,id:\.self){i in let d=shifted(weekStart(.now),i);BarMark(x:.value("Day",d,unit:.day),y:.value("Pay",hidden ? 0:total(week.filter{$0["date"]==dayKey(d)},"pay"))).foregroundStyle(Style.olive.gradient).cornerRadius(4)}.frame(height:96).chartYAxis(.hidden)
                Divider();let last=weekRoutes(store,back:-1).filter{$0["date"]<=dayKey(shifted(.now,-7))}
                LabeledContent("Last week through today"){Money(total(last,"pay"))};Text(hours(total(last,"minutes"))+" worked last week").font(.caption).foregroundStyle(.secondary)
            };Card{Text("Today’s blocks").font(.headline);RouteRows(rows:today)}
        }.navigationTitle("Routes").toolbar{NavigationLink("History"){History()}}
    }
}
struct History:View {
    @EnvironmentObject var store:Store
    @State private var period="Month"
    @State private var offset=0
    @State private var calendar=false
    @State private var selected=Date.now
    var anchor:Date {shifted(.now,offset,period=="Week" ? .weekOfYear:.month)}
    var bounds:(String,String) {
        if period=="All time"{return ("0000","9999")}
        let start=period=="Week" ? weekStart(anchor):Calendar.current.dateInterval(of:.month,for:anchor)!.start
        let end=period=="Week" ? shifted(start,6):shifted(shifted(start,1,.month),-1)
        return(dayKey(start),dayKey(end))
    }
    var rows:[Row]{store.records.rows("routes").filter{$0["date"]>=bounds.0 && $0["date"]<=bounds.1}}
    var body:some View {Page{
        Card{Picker("Period",selection:$period){ForEach(["Week","Month","All time"],id:\.self){Text($0)}}.pickerStyle(.segmented).onChange(of:period){_,_ in offset=0;selected = .now}
            HStack{if period != "All time"{Button{offset-=1;selected=anchor}label:{Image(systemName:"chevron.left")}};Spacer();Text(period=="All time" ? period:period=="Week" ? dateText(bounds.0):anchor.formatted(.dateTime.month(.wide).year())).font(.headline);Spacer();if period != "All time"{Button{offset+=1;selected=anchor}label:{Image(systemName:"chevron.right")}.disabled(offset>=0)}}
            RouteStats(rows:rows)}
        HStack{Text("Blocks").font(.title2.bold());Spacer();Button{calendar.toggle()}label:{Label(calendar ? "List":"Calendar",systemImage:calendar ? "list.bullet":"calendar")}.buttonStyle(.bordered)}
        if calendar {
            Card{CalendarGrid(selected:$selected,days:Set(rows.map{$0["date"]}),start:period=="All time" ? min(parseDay("1970-01-01"),parseDay(rows.map{$0["date"]}.min() ?? dayKey())):Calendar.current.startOfDay(for:parseDay(bounds.0)),end:period=="All time" ? max(shifted(.now,1,.year),parseDay(rows.map{$0["date"]}.max() ?? dayKey())):shifted(Calendar.current.startOfDay(for:parseDay(bounds.1)),1).addingTimeInterval(-1)).frame(minHeight:360);RouteRows(rows:rows.filter{$0["date"]==dayKey(selected)})}
        } else {
            if rows.isEmpty {Card{Text("No blocks logged in this period")}}
            ForEach(Set(rows.map{$0["date"]}).sorted(by:>),id:\.self){day in Card{Text(dateText(day)).font(.headline);RouteRows(rows:rows.filter{$0["date"]==day})}}
        }
    }.navigationTitle("Route history")}
}
