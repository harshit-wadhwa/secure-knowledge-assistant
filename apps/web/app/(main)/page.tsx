import { ChatPanel } from '../../components/ChatPanel';

export default function ChatPage() {
  return (
    <section className="page chat-page">
      <h1 className="page__title">Ask your documents</h1>
      <ChatPanel />
    </section>
  );
}