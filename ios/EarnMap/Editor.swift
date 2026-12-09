import SwiftUI
import UIKit

struct Editor:View {
    let kind:String,row:Row
    @EnvironmentObject private var store:Store
    @EnvironmentObject private var nav:Router
    @Environment(\.dismiss) private var dismiss
    @State private var name=""
    @State private var amount=""
    @State private var duration=""
    @State private var account=""
    @State private var to=""
    @State private var type="Checking"
    @State private var frequency=""
    @State private var error=""
    @State private var occ=""
    @State private var date=Date.now
    @State private var split=false
    @State private var initialized=false
    @State private var remove=false
    @State private var parts:[String:String]=[:]
    @State private var reserved:Set<String>=[]
    @AppStorage("haptics") private var haptics=true
    var title:String {switch kind{
    case "account":return row.id.isEmpty ? "Add account":"Rename account"
    case "route":return row.id.isEmpty ? "Log a block":"Edit block"
    case "income":return "Add income"
    case "expense":return "Add expense"
    case "transfer":return "Transfer money"
    case "balance":return "Correct balance"
    case "bill":return row.id.isEmpty ? "Add bill":"Edit bill"
    case "payment":return "Record payment"
    case "paycheck":return "Paycheck schedule"
    case "receive":return "Confirm paycheck"
    default:return "Distribute Flex pay"
    }}
    var accounts:[Row]{store.model.rows("accounts")}
    var needsAccount:Bool{["income","expense","route","transfer","payment","receive","distribute"].contains(kind)}
    var isSplit:Bool{["income","receive","distribute"].contains(kind)}
    var nameField:Bool{["account","income","expense","bill","paycheck"].contains(kind)}
    var nameTitle:String{switch kind{case "income","paycheck":return "Income source";case "expense":return "Expense name";case "bill":return "Bill name";default:return "Account name"}}
    var body:some View {Form{
        if needsAccount && (accounts.isEmpty || kind=="transfer" && accounts.count<2){
            Section{Text(kind=="transfer" ? "Choose two accounts for a transfer.":"Add an account to record this entry.");NavigationLink("Add account"){Editor(kind:"account",row:Row())}}
        }
        Section{
            if nameField{TextField(nameTitle,text:$name)}
            if kind=="account" && row.id.isEmpty{Picker("Type",selection:$type){ForEach(["Checking","Savings","Cash","Investments","Other"],id:\.self){Text($0)}}}
            if !(kind=="account" && !row.id.isEmpty){LabeledContent(kind=="account" || kind=="balance" ? "Current balance":"Amount ($)"){TextField("0.00",text:$amount).keyboardType(["account","balance"].contains(kind) ? .numbersAndPunctuation:.decimalPad).multilineTextAlignment(.trailing)}}
            if kind=="route"{LabeledContent("Hours worked"){TextField("1.5",text:$duration).keyboardType(.decimalPad).multilineTextAlignment(.trailing)}}
            if !["account","balance"].contains(kind){DatePicker(kind=="bill" ? "Due date":kind=="paycheck" ? "First payday":"Date",selection:$date,displayedComponents:.date)}
            if kind=="bill"{Picker("Repeat",selection:$frequency){Text("Once").tag("once");Text("Monthly").tag("monthly")}}
            if kind=="paycheck"{Menu{ForEach(["weekly","biweekly","monthly"],id:\.self){v in Button(v.capitalized){frequency=v}}}label:{LabeledContent{Text(frequency.isEmpty ? "Choose":frequency.capitalized)}label:{Label("Repeat",systemImage:"repeat")}}}
        }
        if needsAccount && !(kind=="route" && !row.id.isEmpty){
            Section{Picker(kind=="expense" || kind=="payment" ? "Paid from":kind=="income" || kind=="receive" || kind=="route" ? "Deposit into":"From",selection:$account){
                Text("Choose account").tag("");ForEach(accounts){a in Text(a["name"]).tag(a.id)}}
                if kind=="transfer"{Picker("To",selection:$to){Text("Choose account").tag("");ForEach(accounts.filter{$0.id != account}){a in Text(a["name"]).tag(a.id)}}}
            }
        }
        if kind=="receive"{
            Section("Reserve for bills"){ForEach(store.model.rows("coverage")){b in Toggle(isOn:Binding(get:{reserved.contains(b.id)},set:{v in if v{reserved.insert(b.id)}else{reserved.remove(b.id)}})){LabeledContent(b["name"]){Money(b.number("amount"))}}}
                LabeledContent("Available to distribute"){Money(Double((cents(amount) ?? 0)-reservedTotal))}
            }
        }
        if isSplit && accounts.count>1{
            Section{if kind != "distribute"{Toggle("Split across accounts",isOn:$split)}
                if split || kind=="distribute"{ForEach(accounts.filter{$0.id != account}){a in LabeledContent(a["name"]){TextField("0.00",text:Binding(get:{parts[a.id] ?? ""},set:{parts[a.id]=$0})).multilineTextAlignment(.trailing).keyboardType(.decimalPad)}}}
            }
        }
        if !error.isEmpty{Text(error).foregroundStyle(Style.expense)}
        Section{Button{save()} label:{Text(kind=="receive" ? "Confirm received":"Save").bold().frame(maxWidth:.infinity)}}
        if kind=="route" && !row.id.isEmpty{Button("Delete block",role:.destructive){remove=true}}
    }.navigationTitle(title).navigationBarTitleDisplayMode(.inline)
     .onAppear{if !initialized{initialize();initialized=true}else if account.isEmpty{account=accounts.first?.id ?? ""}}
     .confirmationDialog("Delete this block?",isPresented:$remove){Button("Delete block",role:.destructive){do{try store.edit(["kind":"deleteRoute","id":row.id]);finish()}catch{self.error=error.localizedDescription}}}
    }
    var reservedTotal:Int{Int(total(store.model.rows("coverage").filter{reserved.contains($0.id)}))}
    func cents(_ input:String)->Int? {
        let text=input.trimmingCharacters(in:.whitespacesAndNewlines).replacingOccurrences(of:",",with:".")
        guard text.range(of:"^-?[0-9]+([.][0-9]{1,2})?$",options:.regularExpression) != nil, let n=Decimal(string:text,locale:Locale(identifier:"en_US_POSIX")),abs(NSDecimalNumber(decimal:n).doubleValue)<=100_000_000 else{return nil}
        return NSDecimalNumber(decimal:n*100).intValue
    }
    func initialize(){
        name=row["name"];account=accounts.first(where:{$0["type"]=="Checking"})?.id ?? accounts.first?.id ?? ""
        if kind=="route"{account=store.records["flex"].isEmpty ? account:store.records["flex"]}
        if ["expense","balance","transfer"].contains(kind),accounts.contains(where:{$0.id==row.id}){account=row.id}
        if kind=="distribute"{account=accounts.first(where:{$0.number("available")>0})?.id ?? ""}
        to=accounts.first(where:{$0.id != account})?.id ?? ""
        if kind=="bill"{frequency=row["repeat"].isEmpty ? "once":row["repeat"]}
        if kind=="paycheck"{frequency=row.id.isEmpty ? "":(row["frequency"].isEmpty ? "biweekly":row["frequency"])}
        if kind=="payment"{occ=row["due"]}
        if kind=="receive"{occ=store.model["due"];reserved=Set(store.model.rows("coverage").map(\.id))}
        if ["route","bill","paycheck"].contains(kind),!row.id.isEmpty{date=parseDay(kind=="paycheck" ? row["first"]:row["date"])}
        let field=["route":"pay","bill":"amount","payment":"amount","receive":"estimate","paycheck":"estimate","balance":"balance"][kind]
        if let field,!row.id.isEmpty{amount=String(format:"%.2f",row.number(field)/100)}
        if kind=="route",!row.id.isEmpty{duration=String(format:"%.2f",row.number("minutes")/60)}
    }
    func finish(){if haptics{UINotificationFeedbackGenerator().notificationOccurred(.success)}
        if kind=="account" && nav.sheet?.kind != "account"{dismiss()}else{nav.sheet=nil}
    }
    func save(){
        do {
            let rename=kind=="account" && !row.id.isEmpty
            guard rename || cents(amount) != nil else{throw "Enter an amount with up to two decimal places."}
            if kind=="paycheck" && frequency.isEmpty{throw "Choose a repeat frequency."}
            var allocations:[String:Int]=[:]
            if split || kind=="distribute"{for (id,value) in parts where id != account && !value.isEmpty{
                guard let n=cents(value),n>=0 else{throw "Check each split amount."};allocations[id]=n
            }}
            if kind=="receive",allocations.values.reduce(0,+)+reservedTotal>(cents(amount) ?? 0){throw "Adjust the reserved bills or split amounts."}
            var f:Object=["kind":kind,"id":row.id,"name":name,"account":account,"to":to,"date":dayKey(date),"type":type,"amount":cents(amount) ?? 0,"frequency":frequency,"occ":occ,"parts":allocations]
            if kind=="route"{guard let h=Double(duration.replacingOccurrences(of:",",with:".")),h>0,h<=24 else{throw "Enter hours between 0.01 and 24."};f["minutes"]=(h*6000).rounded()/100}
            try store.edit(f);finish()
        }catch{self.error=error.localizedDescription}
    }
}
