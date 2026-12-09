import type { LlmProvider, LlmRequest, Usage } from '../types.js';

type ScriptHandler = (req: LlmRequest) => string;

export class FakeLlmProvider implements LlmProvider {
  readonly name: string;
  private calls = 0;
  private readonly handler: ScriptHandler;

  constructor(name: string, handler: ScriptHandler) {
    this.name = name;
    this.handler = handler;
  }

  get callCount(): number {
    return this.calls;
  }

  async generate(req: LlmRequest, _model: string): Promise<{ text: string; usage: Usage }> {
    this.calls += 1;
    const text = this.handler(req);
    return {
      text,
      usage: { inputTokens: 10, outputTokens: 20 },
    };
  }
}