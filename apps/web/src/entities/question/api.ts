import { fromApi } from "@/shared/api";
import { MOCK_QUESTIONS, MOCK_SESSION, type Question } from "./model";

export const getQuestions = () => fromApi("/questions", () => MOCK_QUESTIONS);
export const getPracticeSession = () => fromApi("/me/practice/current", () => MOCK_SESSION);
export const getQuestion = (id: string) => fromApi<Question | null>(`/questions/${id}`, () => MOCK_QUESTIONS.find((q) => q.id === id) ?? null);
