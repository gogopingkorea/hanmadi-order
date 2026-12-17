import "server-only";
import OpenAI from "openai";

// OpenAI 키는 .env의 OPENAI_API_KEY에서만 읽는다. 이 파일은 서버에서만 실행돼서 키가 손님 휴대폰으로 가지 않는다.
let client: OpenAI | null = null;

export function getOpenAI(): OpenAI {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY가 .env에 설정되어 있지 않습니다.");
  }
  client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 15_000, maxRetries: 1 });
  return client;
}

/** 중간 등급 모델 (PLAN: 성능과 비용의 균형) */
export const CHAT_MODEL = "gpt-6.1-sol";
