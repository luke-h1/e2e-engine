import SwiftUI

@main
struct ChecklistApp: App {
  var body: some Scene {
    WindowGroup {
      RootView()
    }
  }
}

struct Item: Identifiable {
  let id = UUID()
  var title: String
  var done = false
}

struct RootView: View {
  @State private var user: String?

  var body: some View {
    if let user {
      ChecklistView(user: user, onSignOut: { self.user = nil })
    } else {
      SignInView(onSignIn: { user = $0 })
    }
  }
}

struct SignInView: View {
  var onSignIn: (String) -> Void
  @State private var email = ""
  @State private var password = ""
  @State private var error: String?
  @State private var checking = false

  var body: some View {
    Form {
      Section("Sign in") {
        TextField("Email", text: $email)
          #if os(iOS)
            .textInputAutocapitalization(.never)
            .keyboardType(.emailAddress)
          #endif
          .accessibilityIdentifier("email")
        SecureField("Password", text: $password)
          .accessibilityIdentifier("password")
      }
      if let error {
        Text(error)
          .foregroundStyle(.red)
          .accessibilityIdentifier("error")
      }
      Button(checking ? "Signing in…" : "Sign in") {
        Task { await signIn() }
      }
      .disabled(email.isEmpty || password.isEmpty || checking)
      .accessibilityIdentifier("sign-in")
    }
  }
  private func signIn() async {
    checking = true
    defer { checking = false }
    try? await Task.sleep(for: .milliseconds(800))
    if password == "correct horse" {
      error = nil
      onSignIn(email)
    } else {
      error = "Wrong email or password"
    }
  }
}

struct ChecklistView: View {
  let user: String
  var onSignOut: () -> Void
  @State private var items: [Item] = []
  @State private var draft = ""

  var body: some View {
    NavigationStack {
      List {
        Section {
          HStack {
            TextField("New item", text: $draft)
              .accessibilityIdentifier("new-item")
            Button("Add") {
              items.append(Item(title: draft))
              draft = ""
            }
            .disabled(draft.trimmingCharacters(in: .whitespaces).isEmpty)
            .accessibilityIdentifier("add")
          }
        }
        Section {
          ForEach($items) { $item in
            Button {
              item.done.toggle()
            } label: {
              Label(item.title, systemImage: item.done ? "checkmark.circle.fill" : "circle")
            }
            .accessibilityIdentifier("item-\(item.title)")
            .accessibilityValue(item.done ? "done" : "open")
          }
        }
        Text("\(items.filter(\.done).count) of \(items.count) done")
          .accessibilityIdentifier("summary")
      }
      .navigationTitle("Hi, \(user)")
      .toolbar {
        Button("Sign out", action: onSignOut).accessibilityIdentifier("sign-out")
      }
    }
  }
}
