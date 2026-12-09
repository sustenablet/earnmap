import WidgetKit
import SwiftUI

struct ShortcutEntry:TimelineEntry {let date:Date}
struct ShortcutProvider:TimelineProvider{
    func placeholder(in context:Context)->ShortcutEntry{.init(date:.now)}
    func getSnapshot(in context:Context,completion:@escaping(ShortcutEntry)->Void){completion(.init(date:.now))}
    func getTimeline(in context:Context,completion:@escaping(Timeline<ShortcutEntry>)->Void){completion(.init(entries:[.init(date:.now)],policy:.never))}
}
struct WidgetFace:View {
    @Environment(\.widgetFamily) var family
    var body:some View {
        if family == .accessoryCircular {Image(systemName:"point.topleft.down.to.point.bottomright.curvepath").widgetURL(URL(string:"earnmap://route")).accessibilityLabel("Log a Flex block")}
        else if family == .accessoryRectangular{Label("Log a block",systemImage:"plus.circle.fill").font(.headline).widgetURL(URL(string:"earnmap://route"))}
        else {VStack(alignment:.leading,spacing:10){Label("EarnMap",systemImage:"point.topleft.down.to.point.bottomright.curvepath").font(.headline);Spacer();Link(destination:URL(string:"earnmap://route")!){Label("Log a block",systemImage:"plus.circle.fill").font(.headline)}
            if family == .systemMedium{HStack{Link("Add income",destination:URL(string:"earnmap://income")!);Spacer();Link("Add expense",destination:URL(string:"earnmap://expense")!)}}}.frame(maxWidth:.infinity,alignment:.leading).widgetURL(URL(string:"earnmap://route"))}
    }
}
@main struct QuickLogWidget:Widget {
    var body:some WidgetConfiguration {StaticConfiguration(kind:"EarnMapQuickLog",provider:ShortcutProvider()){_ in
        WidgetFace().containerBackground(for:.widget){Color(red:0.29,green:0.34,blue:0.21).gradient}.foregroundStyle(.white)
    }.configurationDisplayName("Quick log").description("Open EarnMap to record a block, income or expense.").supportedFamilies([.systemSmall,.systemMedium,.accessoryCircular,.accessoryRectangular])}
}
