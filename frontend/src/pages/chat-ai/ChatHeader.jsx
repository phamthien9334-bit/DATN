import { useTranslation } from "react-i18next";
import PageHeader from "../../components/common/PageHeader";

export default function ChatHeader() {
  const { t } = useTranslation();
  return <PageHeader compact title={t("chat_ai.title_1")} accent={t("chat_ai.title_2")} description={t("chat_ai.subtitle")} />;
}
