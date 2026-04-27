import { SingleChatClient } from "@/app/chat/single-chat-client";

export default function ChatPage() {
  return (
    <main className="app-shell">
      <nav className="side-nav">
        <a href="/compare">Compare</a>
        <a aria-current="page" href="/chat">
          Single chat
        </a>
        <a href="/conversations">History</a>
        <a href="/settings">Settings</a>
        <a href="/admin">Admin</a>
      </nav>
      <section className="content-surface">
        <header className="page-header">
          <p className="eyebrow">Single model</p>
          <h1>Chat</h1>
        </header>
        <SingleChatClient />
      </section>
    </main>
  );
}
