import { fromApi } from "@/shared/api";
import { MOCK_APPLICATIONS, MOCK_MY_APPLICATION, type InstructorApplication } from "./model";

export const getApplications = () => fromApi("/admin/instructor-applications", () => MOCK_APPLICATIONS);
export const getApplication = (id: string) =>
  fromApi<InstructorApplication | null>(`/admin/instructor-applications/${id}`, () => MOCK_APPLICATIONS.find((a) => a.id === id) ?? null);

/** `state` só existe no modo de exemplo, para mostrar os dois desfechos do protótipo. */
export const getMyApplication = (state: "review" | "rejected" = "review") =>
  fromApi("/me/instructor-application", () => MOCK_MY_APPLICATION[state]);
