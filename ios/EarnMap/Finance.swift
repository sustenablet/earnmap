import SwiftUI
import Charts

struct AccountList:View {
    var period:Row?=nil
    @EnvironmentObject var store:Store
    @EnvironmentObject var nav:Router
    var body:some View {let accounts=store.model.rows("accounts"),tracked=accounts.filter{$0.raw["opening"] is NSNumber}
        Card{HStack{Text("Accounts").font(.title3.bold());Spacer();Button{nav.show("account")}label:{Label("Add",systemImage:"plus")}}
            LabeledContent("Total net worth"){Money(tracked.isEmpty ? nil:total(tracked,"balance")).bold()}.font(.subheadline)
            if tracked.count<accounts.count {Text("Excludes accounts with unset balances").font(.caption).foregroundStyle(.secondary)}
            ForEach(accounts){a in Divider();NavigationLink{AccountDetail(id:a.id)}label:{HStack(spacing:12){Image(systemName:a["type"]=="Investments" ? "chart.line.uptrend.xyaxis":"creditcard").frame(width:34,height:34).background(Style.olive.opacity(0.12),in:Circle());VStack(alignment:.leading){Text(a["name"]).bold();if let period{HStack(spacing:3){Money(total(a.rows("activity").filter{$0["date"]>=period["a"] && $0["date"]<=period["finish"]}));Text("in period")}.font(.caption).foregroundStyle(.secondary)}else{Text(a["type"]).font(.caption).foregroundStyle(.secondary)}};Spacer();Money(a["display"]=="—" ? nil:a.number("balance"));Image(systemName:"chevron.right").font(.caption)}}.buttonStyle(.plain)}
        }
    }
}
struct AccountDetail:View {
    let id:String
    @EnvironmentObject var store:Store
    @EnvironmentObject var nav:Router
    var body:some View {if let a=store.model.rows("accounts").first(where:{$0.id==id}){
        Page{Card{Figure(a["type"]+" balance",a["display"]=="—" ? nil:a.number("balance"));HStack{Button("Correct balance"){nav.show("balance",a)};Spacer();Button("Rename"){nav.show("account",a)}}}
            Card{Button("Transfer"){nav.show("transfer",a)};Divider();Button("Record spending"){nav.show("expense",a)};Divider();Button(store.records["flex"]==id ? "Flex deposits here":"Set for Flex deposits"){do{try store.edit(["kind":"flex","account":id])}catch{store.message=error.localizedDescription}}.disabled(store.records["flex"]==id)}
            Card{Text("Activity").font(.headline);Entries(rows:a.rows("activity"))}
        }.navigationTitle(a["name"])
    }}
}
struct Payday:View {
    @EnvironmentObject var store:Store
    @EnvironmentObject var nav:Router
    var body:some View {let p=store.records.child("paycheck"),due=store.model["due"]
        Card {HStack{Label("Paycheck",systemImage:"calendar.badge.clock").font(.headline);Spacer();Button(p.id.isEmpty ? "Set up":"Edit"){nav.show("paycheck",p)}}
            if !p.id.isEmpty {Figure(p["name"],p.number("estimate"));Text((due.isEmpty ? "Expected ":"Available to confirm · ")+dateText(store.model["next"])).foregroundStyle(.secondary)
                if !due.isEmpty{Button("Review paycheck"){nav.show("receive",p)}.buttonStyle(.borderedProminent)}
            }
        }
    }
}
struct BillDetail:View {
    let id:String
    @EnvironmentObject var store:Store
    @EnvironmentObject var nav:Router
    @Environment(\.dismiss) var dismiss
    @State private var confirm=false
    var body:some View {if let b=store.model.rows("bills").first(where:{$0.id==id}) {
        Page{Card{Figure(b["name"],b.number("amount"));Text(b.raw["paid"] as? Bool == true ? "Paid":"Due "+dateText(b["due"]));Text(b["repeat"]=="monthly" ? "Repeats monthly":"One-time bill").foregroundStyle(.secondary)
            if b.raw["paid"] as? Bool != true{Button("Record payment"){nav.show("payment",b)}.buttonStyle(.borderedProminent)}
            Button("Edit bill"){nav.show("bill",b)}
            Button("Remove schedule",role:.destructive){confirm=true}
        }}.navigationTitle("Bill").confirmationDialog("Remove this bill schedule?",isPresented:$confirm){Button("Remove schedule",role:.destructive){do{try store.edit(["kind":"deleteBill","id":id]);dismiss()}catch{store.message=error.localizedDescription}}}
    }}
}
struct Budget:View {
    @EnvironmentObject var store:Store
    @EnvironmentObject var nav:Router
    var body:some View {let month=store.model.child("month"),cash=store.model.child("cash")
        Page{Card{Figure("Net cash flow · "+month["name"],month.number("net"));Drill(title:"Money in",rows:month.rows("incoming"));Divider();Drill(title:"Money out",rows:month.rows("outgoing"));NavigationLink("Monthly breakdown"){Reports(initialPeriod:"month")}}
            HStack{Button{nav.show("income")}label:{Label("Income",systemImage:"plus.circle.fill").frame(maxWidth:.infinity)}.tint(Style.income);Button{nav.show("expense")}label:{Label("Expense",systemImage:"minus.circle.fill").frame(maxWidth:.infinity)}.tint(Style.expense)}.buttonStyle(.bordered).controlSize(.large)
            Card{Figure("Cash after bills",cash.raw["left"] is NSNumber ? cash.number("left"):nil);LabeledContent("Unpaid through month end"){Money(cash.number("reserve"))}}
            Card{HStack{Text("Bills").font(.title3.bold());Spacer();Button("Add bill"){nav.show("bill")}}
                if store.model.rows("bills").isEmpty{Text("No bills scheduled").foregroundStyle(.secondary)}
                ForEach(store.model.rows("bills")){b in Divider();NavigationLink{BillDetail(id:b.id)}label:{HStack{VStack(alignment:.leading){Text(b["name"]).bold();Text(b.raw["paid"] as? Bool == true ? "Paid":dateText(b["due"])).font(.caption)};Spacer();Money(b.number("amount"))}}.buttonStyle(.plain)}
            }
            Payday()
            Card{Text("Recent expenses").font(.headline);Entries(rows:Array(month.rows("spending").sorted{$0["date"]>$1["date"]}.prefix(3)));Drill(title:"All expenses",rows:month.rows("spending"))}
            Card{HStack{Text("Distributions").font(.headline);Spacer();if store.model.rows("accounts").contains(where:{$0.number("available")>0}){Button("Split Flex"){nav.show("distribute")}}}
                ForEach(store.records.rows("plans").reversed()){p in Divider();NavigationLink{PlanDetail(id:p.id)}label:{HStack{Text(p["source"]);Spacer();Money(p.number("amount"))}}}
            }
        }.navigationTitle("Budget")
    }
}
struct PlanDetail:View {
    let id:String
    @EnvironmentObject var store:Store
    @Environment(\.dismiss) var dismiss
    @State private var remove=false
    var body:some View {if let p=store.records.rows("plans").first(where:{$0.id==id}){
        Page{Card{Figure(p["source"],p.number("amount"));Text(dateText(p["date"]));ForEach(p.rows("parts"),id:\.rawDestination){part in
            Divider();LabeledContent(store.model.rows("accounts").first{$0.id==part["to"]}?["name"] ?? "Account"){Money(part.number("amount"))}
            if p.raw["direct"] as? Bool != true && p.raw["recordedOnSave"] as? Bool != true {Button(part["moved"].isEmpty ? "Mark moved":"Undo move"){do{try store.edit(["kind":"move","id":id,"to":part["to"],"date":dayKey()])}catch{store.message=error.localizedDescription}}}
        };Button("Remove entry",role:.destructive){remove=true}}}.navigationTitle("Distribution").confirmationDialog("Remove this entry from the ledger?",isPresented:$remove){Button("Remove",role:.destructive){do{try store.edit(["kind":"removePlan","id":id]);dismiss()}catch{store.message=error.localizedDescription}}}
    }}
}
extension Row {var rawDestination:String{self["to"]}}
struct Reports:View {
    @AppStorage("hideAmounts") private var hidden=false
    var initialPeriod="week"
    @EnvironmentObject var store:Store
    @State private var detail=false
    var body:some View {let z=store.model.child("report")
        Page{Card{Picker("Report",selection:$detail){Text("Overview").tag(false);Text("Income").tag(true)}.pickerStyle(.segmented)
            Picker("Period",selection:Binding(get:{store.period},set:{store.report($0,0)})){ForEach(["week","month","quarter","year"],id:\.self){Text($0.capitalized).tag($0)}}.pickerStyle(.segmented)
            HStack{Button{store.report(store.period,store.offset-1)}label:{Image(systemName:"chevron.left")};Spacer();Text(z["name"]).bold();Spacer();Button{store.report(store.period,store.offset+1)}label:{Image(systemName:"chevron.right")}.disabled(store.offset==0)}
            Figure(detail ? "Total income":"Net income",detail ? total(z.rows("incoming")):z.number("net"))
        }
        Card{Text("Cash flow history").font(.headline);Chart(store.model.rows("history")){r in
            BarMark(x:.value("Period",r["name"]),y:.value("Income",hidden ? 0:r.number("up"))).position(by:.value("Series","Income")).foregroundStyle(Style.income)
            if !detail {BarMark(x:.value("Period",r["name"]),y:.value("Spending",hidden ? 0:r.number("down"))).position(by:.value("Series","Spending")).foregroundStyle(Style.expense)}
        }.frame(height:140);HStack{Label("Income",systemImage:"circle.fill").foregroundStyle(Style.income);if !detail{Label("Spending",systemImage:"circle.fill").foregroundStyle(Style.expense)}}.font(.caption)}
        Card{Text("Income sources").font(.headline);Drill(title:"Amazon Flex",rows:z.rows("flex"));Divider();Drill(title:"Other income",rows:z.rows("other"))}
        if !detail {Card{Text("Spending").font(.headline);Drill(title:"Bills paid",rows:z.rows("bill"));Divider();Drill(title:"Other spending",rows:z.rows("spending"))};Card{Drill(title:"Bills still due in period",rows:store.model.rows("unpaid"))};AccountList(period:z)}
        Card{Text("Flex blocks").font(.headline);RouteStats(rows:store.records.rows("routes").filter{$0["date"]>=z["a"] && $0["date"]<=z["finish"]})}
    }.navigationTitle("Analytics").onAppear{if store.period != initialPeriod{store.report(initialPeriod,0)}}}
}
