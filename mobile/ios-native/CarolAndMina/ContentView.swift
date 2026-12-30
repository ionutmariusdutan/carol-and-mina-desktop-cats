import SwiftUI
struct ContentView: View {
    @State private var frame = 0
    let timer = Timer.publish(every: 0.14, on: .main, in: .common).autoconnect()
    var body: some View {
        ZStack {
            LinearGradient(colors: [.indigo, .purple], startPoint: .top, endPoint: .bottom)
                .ignoresSafeArea()
            VStack {
                Text("Carol & Mina").font(.title).foregroundStyle(.white)
                HStack {
                    Image("carol_walk_\(frame)").resizable().scaledToFit().frame(width: 150)
                    Image("mina_walk_\(frame)").resizable().scaledToFit().frame(width: 150)
                }
            }
        }
        .onReceive(timer) { _ in frame = (frame + 1) % 8 }
    }
}
