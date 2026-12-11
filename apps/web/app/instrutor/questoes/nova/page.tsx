import { QuestionForm } from "@/features/question-form";
import { Container } from "@/shared/ui";

export default function NewInstructorQuestion() {
  return <Container className="py-10"><QuestionForm returnHref="/questoes" /></Container>;
}
