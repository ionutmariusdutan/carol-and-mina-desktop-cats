import WidgetKit
import SwiftUI
struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> SimpleEntry { SimpleEntry(date: .now) }
    func getSnapshot(in context: Context, completion: @escaping (SimpleEntry) -> Void) {
        completion(SimpleEntry(date: .now))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<SimpleEntry>) -> Void) {
        let entries = (0..<12).map { SimpleEntry(date: .now.addingTimeInterval(Double($0) * 300)) }
        completion(Timeline(entries: entries, policy: .atEnd))
    }
}
struct SimpleEntry: TimelineEntry { let date: Date }
struct CarolAndMinaWidgetEntryView: View {
    var entry: Provider.Entry
    var body: some View {
        VStack { Image("carol_idle_0").resizable().scaledToFit(); Text("Carol & Mina") }
    }
}
@main
struct CarolAndMinaWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "CarolAndMinaWidget", provider: Provider()) { entry in
            CarolAndMinaWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("Carol & Mina")
        .description("Your desktop cats, on your home screen.")
    }
}
