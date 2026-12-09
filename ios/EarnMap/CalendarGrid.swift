import SwiftUI
import UIKit

struct CalendarGrid:UIViewRepresentable {
    @Binding var selected:Date
    let days:Set<String>
    let start:Date,end:Date
    func makeCoordinator()->Coordinator {Coordinator(self)}
    func makeUIView(context:Context)->UICalendarView{
        let view=UICalendarView()
        view.calendar=Calendar(identifier:.gregorian);view.delegate=context.coordinator
        view.selectionBehavior=UICalendarSelectionSingleDate(delegate:context.coordinator)
        view.tintColor=UIColor(Style.olive)
        view.setContentCompressionResistancePriority(.defaultLow,for:.horizontal)
        return view
    }
    func updateUIView(_ view:UICalendarView,context:Context){
        let coordinator=context.coordinator, previous=coordinator.parent.days
        coordinator.parent=self
        let range=DateInterval(start:start,end:end)
        if view.availableDateRange != range {view.availableDateRange=range}
        let components=view.calendar.dateComponents([.year,.month,.day],from:selected)
        if let selection=view.selectionBehavior as? UICalendarSelectionSingleDate,
           selection.selectedDate?.day != components.day || selection.selectedDate?.month != components.month || selection.selectedDate?.year != components.year {
            selection.setSelected(components,animated:false)
            view.setVisibleDateComponents(components,animated:false)
        }
        let changed=previous.symmetricDifference(days)
        if !changed.isEmpty {view.reloadDecorations(forDateComponents:changed.map{view.calendar.dateComponents([.year,.month,.day],from:parseDay($0))},animated:!UIAccessibility.isReduceMotionEnabled)}
    }
    final class Coordinator:NSObject,UICalendarViewDelegate,UICalendarSelectionSingleDateDelegate{
        var parent:CalendarGrid
        init(_ parent:CalendarGrid){self.parent=parent}
        func calendarView(_ calendarView:UICalendarView,decorationFor dateComponents:DateComponents)->UICalendarView.Decoration?{
            guard let d=calendarView.calendar.date(from:dateComponents),parent.days.contains(dayKey(d)) else{return nil}
            return .default(color:UIColor(Style.olive),size:.small)
        }
        func dateSelection(_ selection:UICalendarSelectionSingleDate,didSelectDate components:DateComponents?){
            guard let components,let date=Calendar(identifier:.gregorian).date(from:components) else{return}
            parent.selected=date
            if UserDefaults.standard.object(forKey:"haptics") as? Bool ?? true {UISelectionFeedbackGenerator().selectionChanged()}
        }
    }
}
