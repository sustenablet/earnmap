import SwiftUI
import PhotosUI
import LocalAuthentication
import UniformTypeIdentifiers

struct Backup:FileDocument {
    static var readableContentTypes:[UTType]{[.json]}
    var data:Data
    init(_ data:Data){self.data=data}
    init(configuration:ReadConfiguration)throws{guard let bytes=configuration.file.regularFileContents else{throw "Missing file."};data=bytes}
    func fileWrapper(configuration:WriteConfiguration)throws->FileWrapper{FileWrapper(regularFileWithContents:data)}
}
struct Avatar:View {
    let profile:Row
    var body:some View {Group{if let data=Data(base64Encoded:profile["photo"].components(separatedBy:",").last ?? ""),let image=UIImage(data:data){Image(uiImage:image).resizable().scaledToFill()}else{Image(systemName:"person.crop.circle.fill").resizable().foregroundStyle(Style.olive)}}.frame(width:44,height:44).clipShape(Circle())}
}
struct Wallet:View {
    @EnvironmentObject var store:Store
    @State private var name=""
    @State private var mode="signin"
    @State private var username=""
    @State private var password=""
    @State private var recovery=""
    @State private var notice=""
    @State private var preview=""
    @State private var key=""
    @State private var importing=false
    @State private var exporting=false
    @State private var backup:Backup?
    @State private var incoming:Object?
    @State private var photo:PhotosPickerItem?
    @AppStorage("hideAmounts") private var hide=false
    @AppStorage("haptics") private var haptics=true
    @AppStorage("deviceLock") private var lock=false
    @AppStorage("reminders") private var reminders=false
    var body:some View {Form{
        Section("Profile"){PhotosPicker(selection:$photo,matching:.images){HStack{Avatar(profile:store.records.child("profile"));Text("Choose photo")}}
            TextField("Display name",text:$name);Button("Save name"){run{try store.edit(["kind":"profile","name":name])}}}
        Section("EarnMap account"){
            if !store.user.isEmpty{LabeledContent("Signed in as",value:store.user)}
            Text(store.status).font(.footnote);Button("Sync now"){Task{await store.sync()}}.disabled(store.user.isEmpty || store.busy)
            DisclosureGroup(store.user.isEmpty ? "Connect account":"Account settings"){
                Picker("Action",selection:$mode){Text("Sign in").tag("signin");Text("Create").tag("signup");Text("Recover").tag("recover")}.pickerStyle(.segmented)
                TextField("Username",text:$username).textInputAutocapitalization(.never).autocorrectionDisabled()
                SecureField(mode=="recover" ? "New password":"Password",text:$password)
                if mode=="recover"{SecureField("Recovery key",text:$recovery)}
                Button(mode=="signup" ? "Create account":mode=="recover" ? "Recover account":"Sign in"){Task{do{key=try await store.connect(mode,["username":username,"password":password,"recovery":recovery]);password="";recovery="";name=store.records.child("profile")["name"];await store.sync()}catch{notice=error.localizedDescription}}}.disabled(store.busy)
                if !store.user.isEmpty{Button("Sign out"){Task{do{try await store.signOut();name=store.records.child("profile")["name"]}catch{notice=error.localizedDescription}}}}
            }
            if !key.isEmpty{Text("Save this recovery key").bold();Text(key).textSelection(.enabled);Button("Saved recovery key"){key=""}}
        }
        Section("Accounts"){NavigationLink("Balances and activity"){Page{AccountList()}.navigationTitle("Accounts")}}
        Section("Preferences"){
            Toggle("Require Face ID or passcode",isOn:Binding(get:{lock},set:{v in
                if !v{lock=false;return}
                var e:NSError?
                if LAContext().canEvaluatePolicy(.deviceOwnerAuthentication,error:&e){lock=true}else{notice=e?.localizedDescription ?? "Set a device passcode first."}
            }))
            Toggle("Bill and payday reminders at 9 AM",isOn:Binding(get:{reminders},set:{v in Task{do{
                let allowed=v ? try await Reminders.authorize():false;reminders=allowed
                if v && !allowed{notice="Allow notifications for EarnMap in Settings."}
                Reminders.update(model:store.model,enabled:allowed)
            }catch{notice=error.localizedDescription}}}))
            Toggle("Hide amounts",isOn:$hide);Toggle("Haptic feedback",isOn:$haptics)}
        Section("Backup"){Button("Export JSON"){run{backup=Backup(try JSONSerialization.data(withJSONObject:store.state,options:[.prettyPrinted,.sortedKeys]));exporting=true}}
            Button("Import JSON"){importing=true}
            if let incoming{Text(preview);Button("Confirm import"){run{try store.edit(["kind":"import","backup":incoming]);self.incoming=nil}};Button("Cancel"){self.incoming=nil}}
        }
        if !notice.isEmpty{Section{Text(notice)}}
    }.navigationTitle("Wallet").onAppear{name=store.records.child("profile")["name"]}
     .fileExporter(isPresented:$exporting,document:backup,contentType:.json,defaultFilename:"EarnMap-backup"){r in if case .failure(let e)=r{notice=e.localizedDescription}}
     .fileImporter(isPresented:$importing,allowedContentTypes:[.json]){result in run{let url=try result.get();let scoped=url.startAccessingSecurityScopedResource();defer{if scoped{url.stopAccessingSecurityScopedResource()}}
        let (s,summary)=try store.preview(Data(contentsOf:url));incoming=s;preview=summary}}
     .onChange(of:photo){_,item in Task{do{guard let bytes=try await item?.loadTransferable(type:Data.self),let ui=UIImage(data:bytes) else{return}
        let size=CGSize(width:144,height:144),image=UIGraphicsImageRenderer(size:size,format:{let f=UIGraphicsImageRendererFormat();f.scale=1;return f}()).image{_ in
            let ratio=max(size.width/ui.size.width,size.height/ui.size.height),w=ui.size.width*ratio,h=ui.size.height*ratio
            ui.draw(in:CGRect(x:(144-w)/2,y:(144-h)/2,width:w,height:h))}
        guard let jpg=image.jpegData(compressionQuality:0.72) else{return}
        try store.edit(["kind":"profile","name":name,"photo":"data:image/jpeg;base64,"+jpg.base64EncodedString()])
     }catch{notice=error.localizedDescription}}}
    }
    func run(_ work:()throws->Void){do{try work();notice=""}catch{notice=error.localizedDescription}}
}
